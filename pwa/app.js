const AUTH_URL = "https://ss752723.stars.ne.jp/remote_auth/auth_api.php";
const RELAY_URL = "https://ss752723.stars.ne.jp/remote_auth/relay_api.php";
const CACHE_KEY = "rt_chromebook_single_cache_v1";

let channelId = "";
let sessionToken = "";
let assignedPort = 24001;
let lastMsgId = 0;
let sharing = false;
let shareStream = null;
let pollTimer = null;

const $ = (id) => document.getElementById(id);
const appendLog = (msg) => {
  $("log").textContent += `[${new Date().toLocaleTimeString()}] ${msg}\n`;
};

function refreshKeyDisplay() {
  const k = ($("connectKey").value || "").trim() || "未設定";
  $("keyBanner").textContent = `接続キー: ${k}`;
  $("bigKeyBox").textContent = k;
}

function switchView(v) {
  $("panel-auth").classList.toggle("active", v === "auth");
  $("panel-key").classList.toggle("active", v === "key");
  $("panel-share").classList.toggle("active", v === "share");
}

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveCache(obj) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function loginWith(lid, pw, ck, sa) {
  $("status").textContent = "状態: 認証中...";
  try {
    const res = await postJson(AUTH_URL, {
      action: "login_local_connect",
      login_id: lid,
      password: pw,
      connect_key: ck,
      secret_answer: sa,
      role: "target",
    });
    if (!res.ok) {
      $("status").textContent = `状態: 接続失敗 (${res.error || "auth_error"})`;
      return;
    }
    channelId = res.channel_id;
    sessionToken = res.session_token;
    assignedPort = res.assigned_port || 24001;
    saveCache({
      hasConnectedOnce: true,
      loginId: lid,
      password: pw,
      connectKey: ck,
      secretAnswer: sa,
      channelId,
      sessionToken,
      assignedPort,
    });
    $("reconnectBtn").disabled = false;
    $("status").textContent = `状態: 接続済 (Port=${assignedPort})`;
    appendLog(`チャネル接続完了: ${channelId}`);
    startPollLoop();
  } catch (e) {
    $("status").textContent = `状態: 通信エラー (${e.message})`;
  }
}

function startPollLoop() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    if (!channelId || !sessionToken) return;
    try {
      const res = await postJson(RELAY_URL, {
        action: "poll",
        role: "target",
        channel_id: channelId,
        session_token: sessionToken,
        after_id: lastMsgId,
      });
      if (res.ok) {
        lastMsgId = res.after_id || lastMsgId;
      }
    } catch {}
  }, 600);
}

$("viewSelect").addEventListener("change", (e) => switchView(e.target.value));
$("connectKey").addEventListener("input", refreshKeyDisplay);
$("copyKeyBtn").addEventListener("click", () => navigator.clipboard?.writeText($("bigKeyBox").textContent));

$("connectBtn").addEventListener("click", () => {
  loginWith(
    $("loginId").value.trim(),
    $("password").value,
    $("connectKey").value.trim(),
    $("secretAnswer").value
  );
});

$("reconnectBtn").addEventListener("click", () => {
  const c = loadCache();
  if (c.hasConnectedOnce) {
    loginWith(c.loginId, c.password, c.connectKey, c.secretAnswer);
  }
});

$("shareBtn").addEventListener("click", async () => {
  if (!sharing) {
    try {
      shareStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      sharing = true;
      appendLog("Chromebook画面共有を開始しました");
    } catch (e) {
      appendLog(`画面共有キャンセル/失敗: ${e.message}`);
    }
  } else {
    shareStream?.getTracks().forEach((t) => t.stop());
    shareStream = null;
    sharing = false;
    appendLog("Chromebook画面共有を停止しました");
  }
});

const initialCache = loadCache();
if (initialCache.hasConnectedOnce) {
  $("loginId").value = initialCache.loginId || "";
  $("password").value = initialCache.password || "";
  $("connectKey").value = initialCache.connectKey || "";
  $("secretAnswer").value = initialCache.secretAnswer || "";
  $("reconnectBtn").disabled = false;
  refreshKeyDisplay();
  loginWith(initialCache.loginId, initialCache.password, initialCache.connectKey, initialCache.secretAnswer);
} else {
  refreshKeyDisplay();
}
