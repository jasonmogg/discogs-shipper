const DEFAULTS = {
  phone: "", clearEmail: true, confirmAddress: true,
  length: "13", width: "13", height: "1", weightLb: "2", weightOz: "0",
  service: "Media Mail", checkboxKeywords: "qr, media mail, certify, eligible, qualif",
  autoRun: true, panelVisible: false
};
chrome.storage.sync.get(DEFAULTS, (s) => {
  for (const [k, v] of Object.entries(s)) {
    const el = document.getElementById(k);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = v; else el.value = v;
  }
});
document.getElementById("save").onclick = () => {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    const el = document.getElementById(k);
    out[k] = el.type === "checkbox" ? el.checked : el.value.trim();
  }
  chrome.storage.sync.set(out, () => {
    const s = document.getElementById("saved");
    s.textContent = "Saved";
    setTimeout(() => (s.textContent = ""), 1500);
  });
};

document.getElementById("runNow").onclick = () => {
  const msg = document.getElementById("runMsg");
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab) return (msg.textContent = "No active tab");
    chrome.tabs.sendMessage(tab.id, { type: "dsa-run" }, (res) => {
      if (chrome.runtime.lastError) msg.textContent = "Extension not loaded on this page. Reload the page.";
      else msg.textContent = res && res.ok ? "Running…" : "No label form found on this page";
    });
  });
};
