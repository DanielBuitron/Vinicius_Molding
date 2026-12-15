const fieldAppLaunch = new URLSearchParams(location.search).get("app") === "rutas";
const fieldAppApple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let fieldInstallPrompt;
let fieldPushUser;

function fieldPushControl() {
  const active = fieldPushUser === VM.user?.id && pushSupported() && Notification.permission === "granted";
  return `<div class="field-install">
    ${active ? "" : '<button class="btn ghost" type="button" data-field-push>Activar avisos en este dispositivo</button>'}
    <p role="status" data-field-push-status>${active ? "Avisos activados según tu rol." : ""}</p></div>`;
}

const pushSupported = () => window.isSecureContext && "serviceWorker" in navigator &&
  "PushManager" in window && "Notification" in window;

async function fieldRegisterPush(user, allowNew) {
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription && allowNew && VM.user?.id === user) {
    const { publicKey } = await api("/api/staff/push");
    const padded = (publicKey + "=".repeat((4 - publicKey.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const applicationServerKey = Uint8Array.from(atob(padded), char => char.charCodeAt(0));
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  }
  if (!subscription || VM.user?.id !== user) return;
  await api("/api/staff/push", { method: "POST", body: { subscription: subscription.toJSON() } });
  if (VM.user?.id !== user) return;
  fieldPushUser = user;
  for (const button of document.querySelectorAll("[data-field-push]")) {
    button.parentElement.querySelector("[data-field-push-status]").textContent = "Avisos activados según tu rol.";
    button.remove();
  }
}

async function fieldKeepPushRegistration() {
  const user = VM.user?.id;
  if (!user || fieldPushUser === user || !pushSupported() || Notification.permission !== "granted") return;
  await fieldRegisterPush(user, fieldAppInstalled());
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-field-push]");
  if (!button) return;
  const user = VM.user?.id;
  if (!user) return;
  const status = button.parentElement.querySelector("[data-field-push-status]");
  if (!pushSupported()) {
    status.textContent = fieldAppApple ? "Instala la app en la pantalla de inicio y ábrela para activar los avisos." :
      "Este navegador no admite notificaciones de Vinicius.";
    return;
  }
  button.disabled = true;
  try {
    if (await Notification.requestPermission() !== "granted") {
      status.textContent = "Autoriza las notificaciones de Vinicius en los ajustes de tu dispositivo.";
      return;
    }
    await fieldRegisterPush(user, true);
  } catch (error) {
    status.textContent = error.message || "No pudimos activar los avisos.";
  } finally {
    button.disabled = false;
  }
});

function fieldAppInstalled() {
  return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}

function fieldAppMobile() {
  return fieldAppApple || navigator.userAgentData?.mobile === true || /Android|Mobile/i.test(navigator.userAgent);
}

function fieldInstallControl() {
  if (fieldAppInstalled()) return "";
  if (/Android/i.test(navigator.userAgent)) {
    return `<div class="field-install" data-field-install>
      <a class="btn ghost" href="/descargas/vinicius-movil.apk" download>Descargar aplicación para celular</a>
      <p>Descarga oficial de Vinicius Molding. Android te pedirá confirmar la instalación.</p>
    </div>`;
  }
  return `<div class="field-install" data-field-install>
    <button type="button" class="btn ghost" data-field-install-button aria-expanded="false">${websiteHtml("nav.install")}</button>
    <p data-field-install-help role="status" hidden></p>
  </div>`;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  fieldInstallPrompt = event;
});

window.addEventListener("appinstalled", () => {
  fieldInstallPrompt = undefined;
  document.querySelectorAll("[data-field-install]").forEach((element) => {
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
