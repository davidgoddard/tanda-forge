import { dedupeAudioOutputs,getOutputCandidateIds,resolveStoredOutputDevice,type AudioOutputDevice } from "../../shared/audio-outputs.js";



interface AudioDeviceSettingsDependencies {
  audioOutputs: AudioOutputDevice[];
  audioOutputRouteCandidates: Map<string, string[]>;
  headphoneAvailable: boolean;
  readonly DEFAULT_OUTPUT_ID: string;
  readonly persistOutputDeviceSelection: (channel: "main" | "headphone", deviceId: string | null) => void;
  readonly mainOutputSelect: HTMLSelectElement | null;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly headphoneOutputSelect: HTMLSelectElement | null;
}

export const createAudioDeviceSettings = (deps: AudioDeviceSettingsDependencies) => {
  const mainOutputSelect = deps.mainOutputSelect;
  const headphoneOutputSelect = deps.headphoneOutputSelect;
  const ensureAudioOutputs = async () => {
    try {
      let devices = await navigator.mediaDevices.enumerateDevices();
      if (devices.every((device) => device.kind !== "audiooutput" || !device.label)) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((track) => track.stop());
          devices = await navigator.mediaDevices.enumerateDevices();
        } catch {}
      }
      const outputs = devices
        .filter((device) => device.kind === "audiooutput")
        .map(
          (device) =>
            ({
              deviceId: device.deviceId,
              groupId: device.groupId,
              label: device.label,
            }) satisfies AudioOutputDevice,
        );
      deps.audioOutputs = dedupeAudioOutputs(outputs);
      deps.audioOutputRouteCandidates = new Map(
        deps.audioOutputs.map((device) => [
          device.deviceId,
          getOutputCandidateIds(outputs, device),
        ]),
      );
    } catch {
      deps.audioOutputs = [];
      deps.audioOutputRouteCandidates = new Map();
    }
    const hasSecondaryOutput = deps.audioOutputs.length > 1;
    deps.headphoneAvailable = hasSecondaryOutput;
    document.body.classList.toggle("no-headphones", !deps.headphoneAvailable);

    if (!deps.headphoneAvailable) {
      localStorage.removeItem("tanda-headphone-output");
      localStorage.removeItem("tanda-headphone-output-label");
      localStorage.removeItem("tanda-headphone-output-group");
    }

    const storedMain = localStorage.getItem("tanda-main-output");
    const storedMainLabel = localStorage.getItem("tanda-main-output-label");
    const storedMainGroup = localStorage.getItem("tanda-main-output-group");
    const storedHeadphone = localStorage.getItem("tanda-headphone-output");
    const storedHeadphoneLabel = localStorage.getItem("tanda-headphone-output-label");
    const storedHeadphoneGroup = localStorage.getItem("tanda-headphone-output-group");

    const preferredMain = resolveStoredOutputDevice(
      storedMain,
      storedMainLabel,
      storedMainGroup,
      deps.audioOutputs,
    );
    const preferredHeadphone = resolveStoredOutputDevice(
      storedHeadphone,
      storedHeadphoneLabel,
      storedHeadphoneGroup,
      deps.audioOutputs,
    );
    const hasStoredMain = Boolean(storedMain || storedMainLabel || storedMainGroup);
    const hasStoredHeadphone = Boolean(
      storedHeadphone || storedHeadphoneLabel || storedHeadphoneGroup,
    );
    const mainId =
      preferredMain ??
      (storedMain === deps.DEFAULT_OUTPUT_ID || !hasStoredMain ? deps.DEFAULT_OUTPUT_ID : null);
    let headphoneId =
      preferredHeadphone ??
      (!hasStoredHeadphone && hasSecondaryOutput
        ? deps.audioOutputs[1]?.deviceId ?? null
        : hasSecondaryOutput
          ? deps.audioOutputs[1]?.deviceId ?? null
          : null);

    if (headphoneId && mainId && headphoneId === mainId) {
      headphoneId = null;
    }

    if (mainId !== null) {
      if (mainId !== storedMain || !hasStoredMain) {
        deps.persistOutputDeviceSelection("main", mainId);
      }
    }
    if (headphoneId) {
      if (headphoneId !== storedHeadphone || !hasStoredHeadphone) {
        deps.persistOutputDeviceSelection("headphone", headphoneId);
      }
    } else {
      deps.persistOutputDeviceSelection("headphone", null);
    }

    if (mainOutputSelect) {
      mainOutputSelect.innerHTML = "";
      const defaultOption = document.createElement("option");
      defaultOption.value = deps.DEFAULT_OUTPUT_ID;
      defaultOption.textContent = deps.t("outputDefault");
      mainOutputSelect.appendChild(defaultOption);
      deps.audioOutputs.forEach((device) => {
        const option = document.createElement("option");
        option.value = device.deviceId;
        option.textContent = device.label || deps.t("outputDefault");
        mainOutputSelect.appendChild(option);
      });
      mainOutputSelect.value = mainId ?? deps.DEFAULT_OUTPUT_ID;
    }

    if (headphoneOutputSelect) {
      headphoneOutputSelect.innerHTML = "";
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = hasSecondaryOutput
        ? deps.t("outputSelectHeadphones")
        : deps.t("outputNoSecondary");
      headphoneOutputSelect.appendChild(placeholder);
      deps.audioOutputs.forEach((device) => {
        const option = document.createElement("option");
        option.value = device.deviceId;
        option.textContent = device.label || deps.t("outputDefault");
        headphoneOutputSelect.appendChild(option);
      });
      headphoneOutputSelect.value = headphoneId ?? "";
      headphoneOutputSelect.disabled = !hasSecondaryOutput;
    }
  };

  return { ensureAudioOutputs };
};
