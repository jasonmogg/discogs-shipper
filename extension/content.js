// Label Autofill for Discogs — content script
// Targets the Discogs "Purchase a Label" dialog (ShipEngine form).
// Uses the form's stable field names first, and falls back to label text.
// It never buys a label: it stops after Media Mail and the checkboxes.

(() => {
  "use strict";
  if (window.__dsaLoaded) return;
  window.__dsaLoaded = true;

  const DEFAULTS = {
    phone: "",
    clearEmail: true,
    confirmAddress: true,
    length: "13",
    width: "13",
    height: "1",
    weightLb: "2",
    weightOz: "0",
    service: "Media Mail",
    checkboxKeywords: "qr, media mail, certify, eligible, qualif",
    autoRun: true,
    panelVisible: false
  };
  // Add-on toggles in the form that must never be switched on automatically.
  const NEVER_TICK = /insuranceEnabled|confirmationEnabled|returnToAddressIsDifferent/;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();

  let settings = { ...DEFAULTS };
  let running = false;
  let handledForm = null; // the form element auto-run already handled
  let panel, logEl;

  // ---------- settings ----------
  function loadSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(DEFAULTS, (s) => {
          settings = { ...DEFAULTS, ...(s || {}) };
          resolve(settings);
        });
      } catch (e) {
        resolve(settings);
      }
    });
  }
  try { chrome.storage.onChanged.addListener(() => loadSettings()); } catch (e) {}
  try {
    chrome.runtime.onMessage.addListener((msg, _s, reply) => {
      if (msg && msg.type === "dsa-run") {
        if (findForm()) { run("from toolbar"); reply({ ok: true }); }
        else reply({ ok: false });
      }
    });
  } catch (e) {}

  // ---------- DOM helpers (pierce open shadow roots) ----------
  function roots() {
    const out = [document];
    const walk = (root) => {
      root.querySelectorAll("*").forEach((el) => {
        if (el.shadowRoot) { out.push(el.shadowRoot); walk(el.shadowRoot); }
      });
    };
    walk(document);
    return out;
  }
  function qa(sel) {
    const res = [];
    for (const r of roots()) r.querySelectorAll(sel).forEach((e) => res.push(e));
    return res;
  }
  function q(sel) { return document.querySelector(sel) || qa(sel)[0] || null; }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }
  const isOurs = (el) => panel && panel.contains(el);
  const isOn = (el) => el.checked || el.getAttribute("aria-checked") === "true";

  function labelFor(el) {
    if (el.id) {
      const root = el.getRootNode();
      try { const l = root.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return l; } catch (e) {}
    }
    return el.closest("label");
  }

  // React-friendly value set
  function setValue(el, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    el.focus();
    setter.call(el, String(value));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }

  function realClick(el) {
    try { el.scrollIntoView({ block: "center" }); } catch (e) {}
    ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach((t) =>
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }))
    );
    el.click();
  }
  function clickTarget(el) { return visible(el) ? el : labelFor(el) || el; }

  function buttons(scope) {
    const sel = 'button, a[role="button"], [role="button"], input[type="submit"], input[type="button"]';
    const list = scope ? [...scope.querySelectorAll(sel)] : qa(sel);
    return list.filter((el) => visible(el) && !isOurs(el) && !el.disabled);
  }
  function btnText(el) { return norm(el.innerText || el.value || el.getAttribute("aria-label")); }
  function findButton(regex, scope) {
    const m = buttons(scope).filter((el) => regex.test(btnText(el)));
    m.sort((a, b) => btnText(a).length - btnText(b).length);
    return m[0] || null;
  }

  // Text around a radio/checkbox, scoped so it describes only that option.
  function optionText(el) {
    const parts = [el.getAttribute("aria-label"), el.name, el.id, labelFor(el)?.innerText];
    let p = el.parentElement, best = "";
    for (let i = 0; i < 6 && p; i++, p = p.parentElement) {
      const t = norm(p.innerText);
      if (t.length > 300) break;
      if (p.querySelectorAll('input[type="radio"], input[type="checkbox"], [role="radio"], [role="checkbox"]').length > 1) break;
      best = t;
    }
    parts.push(best);
    return norm(parts.filter(Boolean).join(" | "));
  }

  async function waitFor(fn, timeout = 15000, interval = 250) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(interval);
    }
    return null;
  }

  // ---------- the form ----------
  function findForm() {
    const f = q("form#shipment-form") || q('[name="packages.0.dimensions.length"]')?.closest("form");
    return f && visible(f) ? f : null;
  }
  function field(name) {
    const el = q(`[name="${name}"]`);
    return el && visible(el) ? el : null;
  }

  // ---------- steps ----------
  function formatPhone(raw) {
    const d = (raw || "").replace(/\D/g, "");
    if (d.length === 10) return `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length === 11 && d[0] === "1") return `+1 ${d.slice(1, 4)}-${d.slice(4, 7)}-${d.slice(7)}`;
    return raw;
  }

  async function stepPhone() {
    if (!settings.phone) return log("Phone: no number saved in settings (click the extension icon)", "warn");
    const els = qa('input[name$=".phone"]').filter(visible);
    if (!els.length) return log("Phone: field not found", "warn");
    const v = formatPhone(settings.phone);
    els.forEach((el) => setValue(el, v));
    log(`Phone: filled (${els.length} field${els.length > 1 ? "s" : ""})`);
  }

  async function stepEmail() {
    if (!settings.clearEmail) return;
    const els = qa('input[name$=".email"]').filter(visible);
    if (!els.length) return log("Email: field not found", "warn");
    els.forEach((el) => setValue(el, ""));
    log(`Email: cleared (${els.length} field${els.length > 1 ? "s" : ""})`);
  }

  async function stepReturnSame() {
    const cb = q('input[name="returnToAddressIsDifferent"]');
    if (!cb) return;
    if (isOn(cb)) {
      realClick(clickTarget(cb));
      await sleep(400);
      log(isOn(cb) ? "Return address box: couldn't uncheck" : "Return address is different: unchecked", isOn(cb) ? "warn" : "");
    }
  }

  // Ship From is an inline edit form with its own Save button.
  async function stepSaveShipFrom() {
    const save = q('[data-testid="warehouseFormSubmitButton"]');
    if (!save || !visible(save)) return;
    await sleep(300);
    realClick(save);
    log("Ship From: saved");
    await waitFor(() => !visible(save) || q('[role="dialog"] [role="radio"], [role="dialog"] input[type="radio"]'), 6000);
    await sleep(500);
  }

  async function stepAddress() {
    if (!settings.confirmAddress) return;
    const good = /(use|confirm|accept|keep|select)\b.*\b(validated|verified|recommended|suggested|corrected)|(validated|verified|recommended|suggested|corrected) address|confirm(ed)? address|^confirm$|^use this address$/i;
    const bad = /original|as entered|entered|edit|cancel|purchase|close|paste/i;

    // A radio for the validated/recommended address, if offered
    const radio = qa('input[type="radio"], [role="radio"]').find((el) => {
      if (!(visible(el) || visible(labelFor(el)))) return false;
      const t = optionText(el);
      return /validated|verified|recommended|suggested|corrected/i.test(t) && !/original|as entered/i.test(t);
    });
    if (radio) {
      if (!isOn(radio)) realClick(clickTarget(radio));
      log("Address: validated address selected");
      await sleep(300);
    }
    const btn = buttons().find((el) => good.test(btnText(el)) && !bad.test(btnText(el)));
    if (btn) {
      realClick(btn);
      log(`Address: clicked "${btnText(btn).slice(0, 40)}"`);
      await sleep(800);
      return;
    }
    if (!radio) {
      const shipTo = q('[data-testid="purchase-label:fields.shipTo"]');
      if (shipTo && /validated/i.test(shipTo.innerText)) log("Address: Ship To already validated");
      else log("Address: no validation prompt found", "warn");
    }
  }

  async function stepPackage() {
    const map = [
      ["packages.0.dimensions.length", settings.length, "Length"],
      ["packages.0.dimensions.width", settings.width, "Width"],
      ["packages.0.dimensions.height", settings.height, "Height"],
      ["packages.0.weight.whole", settings.weightLb, "Pounds"],
      ["packages.0.weight.fractional", settings.weightOz, "Ounces"]
    ];
    for (const [name, val, label] of map) {
      const el = field(name) || qa(`input[aria-label="${label}"]`).find(visible);
      if (el) { setValue(el, val); log(`${label}: ${val}`); }
      else log(`${label}: field not found`, "warn");
      await sleep(100);
    }
  }

  async function stepRates() {
    const form = findForm();
    const btn = findButton(/^(calculate|search|get|see|view|show|refresh|update)\s+(shipping\s+)?rates?$/i, form) ||
      findButton(/(calculate|search|get)\s+(shipping\s+)?rates?/i);
    if (!btn) { log("Calculate Rates: button not found", "warn"); return false; }
    await sleep(300);
    realClick(btn);
    log("Calculate Rates: clicked, waiting for rates…");
    return true;
  }

  function ratesRoot() {
    return q('section[data-testid="rates"]') || q("form#rate-form") || document.body;
  }

  function rateError() {
    const r = q('section[data-testid="rates"]');
    const h = r && r.querySelector("h3");
    return h && /error/i.test(h.innerText) ? norm(r.innerText) : null;
  }

  function findServiceOption() {
    const re = new RegExp(settings.service.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const root = ratesRoot();
    const radio = [...root.querySelectorAll('input[type="radio"], [role="radio"]')].find(
      (el) => (visible(el) || visible(labelFor(el))) && re.test(optionText(el))
    );
    if (radio) return radio;
    const cand = [...root.querySelectorAll('label, button, [role="button"], [role="option"], [role="row"], tr, li, article, div')]
      .filter((el) => visible(el) && re.test(norm(el.innerText)) && norm(el.innerText).length < 250 &&
        !el.querySelector('input[type="checkbox"], [role="checkbox"]') &&
        !el.closest("label")?.querySelector('input[type="checkbox"]'));
    cand.sort((a, b) => norm(a.innerText).length - norm(b.innerText).length);
    // climb from the smallest match to the row that is clickable or holds the radio
    let el = cand[0];
    if (!el) return null;
    for (let i = 0; i < 4 && el.parentElement; i++) {
      if (el.matches('label, button, [role="button"], [role="option"], [role="row"], tr, li, article')) break;
      if (norm(el.parentElement.innerText).length > 250) break;
      el = el.parentElement;
    }
    return el;
  }

  const SHOW_MORE = /^(show|see|view)\s+(more|all)(\s+shipping)?\s+(rates|services|options)/i;
  function showMoreBtn() {
    return findButton(SHOW_MORE, q("form#rate-form") || undefined) || findButton(SHOW_MORE);
  }

  async function stepService(waitMs) {
    // wait for rates to load (a rate, the Show more button, or an error)
    const loaded = await waitFor(() => findServiceOption() || showMoreBtn() || (rateError() && "error"), waitMs);
    if (!loaded) return log("Rates: didn't load", "warn"), false;
    if (!findServiceOption()) {
      const more = showMoreBtn();
      if (more) {
        realClick(more);
        log("Show more rates: clicked");
      }
    }
    const opt = await waitFor(() => findServiceOption() || (rateError() && "error"), 8000);
    if (opt === "error") return log("Rates: " + rateError().slice(0, 140), "warn"), false;
    if (!opt) return log(`${settings.service}: not found in rates`, "warn"), false;
    if (!isOn(opt)) realClick(opt.matches("input") ? clickTarget(opt) : opt);
    log(`${settings.service}: selected`);
    await sleep(800);
    return true;
  }

  async function stepCheckboxes() {
    const keys = settings.checkboxKeywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (!keys.length) return;
    const boxes = () => qa('input[type="checkbox"], [role="checkbox"]').filter(
      (el) => !isOurs(el) && !NEVER_TICK.test(el.name || "") && (visible(el) || visible(labelFor(el)))
    );
    const matches = () => boxes().filter((el) => keys.some((k) => optionText(el).toLowerCase().includes(k)));
    await waitFor(() => matches().length, 5000);
    let n = 0;
    for (const el of matches()) {
      if (!isOn(el)) { realClick(clickTarget(el)); await sleep(250); }
      n++;
      log(`Checkbox: "${norm(labelFor(el)?.innerText || optionText(el)).slice(0, 50)}" ✓`);
    }
    if (!n) log("Checkboxes: none matched your keywords", "warn");
  }

  // ---------- main ----------
  async function run(trigger) {
    if (running) return;
    running = true;
    await loadSettings();
    ensurePanel();
    clearLog();
    log(`Running (${trigger})…`);
    try {
      await stepReturnSame();
      await stepPhone(); await sleep(200);
      await stepEmail(); await sleep(200);
      await stepSaveShipFrom();
      await stepAddress(); await sleep(300);
      await stepPackage(); await sleep(300);
      const clicked = await stepRates();
      if (clicked) await sleep(1000);
      if (await stepService(clicked ? 25000 : 3000)) {
        await stepCheckboxes();
        log("Done. Review it, then click Purchase yourself.", "ok");
      }
    } catch (e) {
      log("Error: " + e.message, "warn");
      console.error(e);
    } finally {
      running = false;
    }
  }

  // ---------- field report (for tuning) ----------
  function fieldReport() {
    const lines = [`URL: ${location.href}`, "", "INPUTS:"];
    qa("input, select, textarea").filter((el) => !isOurs(el) && el.type !== "hidden").forEach((el) =>
      lines.push(`- ${el.tagName.toLowerCase()} type=${el.type} name=${el.name} ${isOn(el) ? "[on]" : ""} :: ${optionText(el).slice(0, 120)}`)
    );
    lines.push("", "BUTTONS:");
    buttons().forEach((el) => lines.push(`- ${btnText(el).slice(0, 80)}`));
    const r = q('section[data-testid="rates"]');
    if (r) lines.push("", "RATES HTML:", r.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>").slice(0, 6000));
    return lines.join("\n");
  }

  // ---------- panel ----------
  function ensurePanel() {
    if (!settings.panelVisible || window.top !== window) return;
    if (panel && panel.isConnected) { panel.style.display = ""; return; }
    panel = document.createElement("div");
    panel.id = "dsa-panel";
    panel.innerHTML = `
      <div class="dsa-head"><strong>Label Autofill</strong><button class="dsa-x" title="Hide">×</button></div>
      <div class="dsa-btns">
        <button class="dsa-run">Run autofill</button>
        <button class="dsa-report" title="Copy the form's fields to the clipboard">Copy field report</button>
      </div>
      <div class="dsa-log"></div>`;
    document.body.appendChild(panel);
    logEl = panel.querySelector(".dsa-log");
    panel.querySelector(".dsa-run").onclick = () => run("manual");
    panel.querySelector(".dsa-x").onclick = () => (panel.style.display = "none");
    panel.querySelector(".dsa-report").onclick = async () => {
      const rep = fieldReport();
      try { await navigator.clipboard.writeText(rep); log("Field report copied to clipboard", "ok"); }
      catch (e) { console.log(rep); log("Couldn't copy; report printed to the console", "warn"); }
    };
  }
  function clearLog() { if (logEl) logEl.innerHTML = ""; }
  function log(msg, kind = "") {
    if (settings.panelVisible) console.log("[Label Autofill]", msg);
    if (!logEl) return;
    const d = document.createElement("div");
    d.className = "dsa-line " + kind;
    d.textContent = msg;
    logEl.appendChild(d);
    logEl.scrollTop = logEl.scrollHeight;
  }

  // ---------- watch for the dialog (polling, so a busy page can't starve it) ----------
  loadSettings().then(() => {
    setInterval(() => {
      if (running) return;
      const form = findForm();
      if (!form) {
        if (panel && panel.isConnected) panel.style.display = "none";
        return;
      }
      ensurePanel();
      if (settings.autoRun && handledForm !== form) {
        handledForm = form;
        log("Purchase a Label form detected");
        setTimeout(() => run("auto"), 800);
      }
    }, 1000);
  });
})();
