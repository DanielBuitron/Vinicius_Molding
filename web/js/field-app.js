const fieldAppLaunch = new URLSearchParams(location.search).get("app") === "rutas";
const fieldAppApple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let fieldInstallPrompt;

function fieldAppInstalled() {
  return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}

function fieldAppMobile() {
  return fieldAppApple || navigator.userAgentData?.mobile === true || /Android|Mobile/i.test(navigator.userAgent);
}

function fieldInstallControl() {
  if (fieldAppInstalled()) return "";
  return `<div class="field-install" data-field-install>
    <button type="button" class="btn ghost" data-field-install-button aria-expanded="false">${t("nav.install")}</button>
    <p data-field-install-help role="status" hidden></p>
  </div>`;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  fieldInstallPrompt = event;
});

window.addEventListener("appinstalled", () => {
  fieldInstallPrompt = undefined;
  document.querySelectorAll("[data-field-install], [data-field-install-link]").forEach((element) => {
    element.hidden = true;
  });
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-field-install-button]");
  if (!button) return;
  const help = button.parentElement.querySelector("[data-field-install-help]");
  if (fieldInstallPrompt) {
    const prompt = fieldInstallPrompt;
    fieldInstallPrompt = undefined;
    button.disabled = true;
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") {
        button.parentElement.hidden = true;
        return;
      }
    } catch (_) { /* The browser may require manual installation. */ }
    finally { button.disabled = false; }
  }
  const hint = fieldAppApple ? "install.apple" : fieldAppMobile() ? "install.android" : "install.desktop";
  help.textContent = t(hint);
  help.hidden = false;
  button.setAttribute("aria-expanded", "true");
});

if (window.isSecureContext && "serviceWorker" in navigator) {
  const worker = new URL("../rutas-sw.js", document.currentScript.src);
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(worker).catch(() => {});
  }, { once: true });
}
