self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "KEEP_ALIVE") {
    if (event.source && event.source.postMessage) {
      event.source.postMessage({ type: "ALIVE_ACK", ts: Date.now() });
    }
  }
});
