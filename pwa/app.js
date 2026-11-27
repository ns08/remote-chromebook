const AUTH_URL = "https://ss752723.stars.ne.jp/remote_auth/auth_api.php";
const RELAY_URL = "https://ss752723.stars.ne.jp/remote_auth/relay_api.php";
const STORE_KEY = "cb_daemon_cfg_v1";

let lastMsgId = 0;
let sharing = false;
let stream = null;

const $ = (id) => document.getElementById(id);
const logLine = (msg) => {
  $("log").textContent += `[${new Date().toLocaleTimeString()}] ${msg}\n`;
};

function loadCfg() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveCfg(obj) {
  localStorage.setItem(STORE_KEY, JSON.stringify(obj));
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function ensureAuth() {
  const cfg = loadCfg();
  if (!cfg.loginId || !cfg.password || !cfg.connectKey || !cfg.secretAnswer) return null;
  try {
    const res = await postJson(AUTH_URL, {
      action: "login_local_connect",
      login_id: cfg.loginId,
      password: cfg.password,
      connect_key: cfg.connectKey,
      secret_answer: cfg.secretAnswer,
      role: "target",
    });
    if (res.ok) {
      cfg.channelId = res.channel_id;
      cfg.sessionToken = res.session_token;
      cfg.assignedPort = res.assigned_port || 24001;
      saveCfg(cfg);
      $("status").textContent = `状態: バックグラウンド常時稼働中 (Port=${cfg.assignedPort})`;
      return cfg;
    }
  } catch {}
  return null;
}

async function daemonTick() {
  if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "KEEP_ALIVE" });
  }
  let cfg = loadCfg();
  if (!cfg.channelId || !cfg.sessionToken) {
    cfg = await ensureAuth();
    if (!cfg) return;
  }
  try {
    const res = await postJson(RELAY_URL, {
      action: "poll",
      role: "target",
      channel_id: cfg.channelId,
      session_token: cfg.sessionToken,
      after_id: lastMsgId,
    });
    if (res.ok) {
      lastMsgId = res.after_id || lastMsgId;
      for (const item of res.messages || []) {
        const cmd = typeof item.payload === "string" ? JSON.parse(item.payload) : (item.payload || {});
        if (cmd.type === "request_screen_share" && !sharing) {
          try {
            stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
            sharing = true;
            logLine("画面共有を開始しました");
          } catch {}
        } else if (cmd.type === "stop_screen_share" && sharing) {
          stream?.getTracks().forEach((t) => t.stop());
          stream = null;
          sharing = false;
          logLine("画面共有を停止しました");
        }
      }
    } else if (res.error === "unauthorized" || res.error === "invalid_session") {
      cfg.channelId = "";
      cfg.sessionToken = "";
      saveCfg(cfg);
    }
  } catch {}
}

$("saveStartBtn").addEventListener("click", async () => {
  const cfg = {
    loginId: $("loginId").value.trim(),
    password: $("password").value,
    connectKey: $("connectKey").value.trim(),
    secretAnswer: $("secretAnswer").value,
  };
  saveCfg(cfg);
  $("keyLabel").textContent = `接続キー: ${cfg.connectKey || "未設定"}`;
  logLine("認証情報を保存しバックグラウンド常時稼働を開始しました");
  await ensureAuth();
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

const init = loadCfg();
$("loginId").value = init.loginId || "";
$("password").value = init.password || "";
$("connectKey").value = init.connectKey || "";
$("secretAnswer").value = init.secretAnswer || "";
$("keyLabel").textContent = `接続キー: ${init.connectKey || "未設定"}`;

setInterval(daemonTick, 700);
daemonTick();
