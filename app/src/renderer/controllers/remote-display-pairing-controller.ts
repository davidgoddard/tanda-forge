export const initializeRemoteDisplayPairing = (t: (key: string) => string) => {
  initializeBrowserDisplayLinks(t);
  const start = document.querySelector<HTMLButtonElement>("#display-pair-start");
  const controls = document.getElementById("display-pair-controls");
  const code = document.querySelector<HTMLInputElement>("#display-pair-code");
  const remember = document.querySelector<HTMLInputElement>("#display-pair-remember");
  const submit = document.querySelector<HTMLButtonElement>("#display-pair-submit");
  const revoke = document.querySelector<HTMLButtonElement>("#display-pair-revoke");
  const message = document.getElementById("display-pair-status");
  if (!start || !controls || !code || !remember || !submit || !revoke || !message) return;
  let generation = 0;

  const watch = async (request: number) => {
    try {
      const status = await window.tanda?.pairRemoteDisplay("status");
      if (request !== generation) return;
      if (status === "waiting") {
        window.setTimeout(() => void watch(request), 1000);
        return;
      }
      controls.hidden = true;
      code.value = "";
      message.textContent = t(status === "paired" ? "displayPairDone" : "displayPairExpired");
    } catch {
      if (request === generation) {
        controls.hidden = true;
        code.value = "";
        message.textContent = t("displayPairError");
      }
    }
  };

  start.addEventListener("click", async () => {
    const request = ++generation;
    start.disabled = true;
    try {
      await window.tanda?.pairRemoteDisplay("start");
      controls.hidden = false;
      code.value = "";
      code.focus();
      message.textContent = t("displayPairWaiting");
      void watch(request);
    } catch {
      message.textContent = t("displayPairError");
    } finally {
      start.disabled = false;
    }
  });

  submit.addEventListener("click", async () => {
    try {
      await window.tanda?.pairRemoteDisplay("submit", code.value, remember.checked);
      message.textContent = t("displayPairChecking");
    } catch {
      message.textContent = t("displayPairError");
    }
  });

  revoke.addEventListener("click", async () => {
    if (!window.confirm(t("displayPairConfirmRevoke"))) return;
    ++generation;
    try {
      await window.tanda?.pairRemoteDisplay("revoke");
      controls.hidden = true;
      code.value = "";
      message.textContent = t("displayPairForgotten");
    } catch {
      message.textContent = t("displayPairError");
    }
  });
};

const initializeBrowserDisplayLinks = (t: (key: string) => string) => {
  const button = document.querySelector<HTMLButtonElement>("#display-browser-invite");
  const panel = document.getElementById("display-browser-links");
  const address = document.querySelector<HTMLSelectElement>("#display-browser-address");
  const qr = document.querySelector<HTMLImageElement>("#display-browser-qr");
  const qrOption = document.querySelector<HTMLButtonElement>("#display-browser-qr-option");
  const code = document.getElementById("display-browser-code");
  const message = document.getElementById("display-pair-status");
  if (!button || !panel || !address || !qr || !qrOption || !code || !message) return;
  let addresses: Array<{ address: string; qr: string }> = [];
  let timeout: number | undefined;
  const setQrVisible = (visible: boolean) => {
    qr.hidden = !visible;
    qrOption.setAttribute("aria-expanded", String(visible));
  };
  const clear = () => {
    panel.hidden = true;
    address.replaceChildren();
    addresses = [];
    setQrVisible(false);
    qr.removeAttribute("src");
    code.textContent = "";
    window.clearTimeout(timeout);
  };
  qrOption.addEventListener("click", () => setQrVisible(qr.hidden));
  const showQr = () => {
    const selected = addresses[address.selectedIndex];
    if (selected) qr.src = selected.qr;
  };
  address.addEventListener("change", showQr);
  document.getElementById("display-remote-enabled")?.addEventListener("change", clear);
  document.getElementById("display-pair-revoke")?.addEventListener("click", clear);
  button.addEventListener("click", async () => {
    button.disabled = true;
    clear();
    try {
      const invitation = await window.tanda!.inviteBrowserDisplay();
      addresses = invitation.addresses;
      for (const item of addresses) {
        const option = document.createElement("option");
        option.textContent = item.address;
        address.append(option);
      }
      code.textContent = invitation.code;
      showQr();
      panel.hidden = false;
      address.focus();
      timeout = window.setTimeout(clear, 5 * 60_000);
    } catch {
      message.textContent = t("displayBrowserError");
    } finally {
      button.disabled = false;
    }
  });
};
