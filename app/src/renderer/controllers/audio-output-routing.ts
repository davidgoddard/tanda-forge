import type { OutputChannel,OutputRoutingResult } from "../playback-types.js";
import { createCalibrationClickWav,createCalibrationPulseLoop } from "../modules/av-lag-calibration.js";
import { createLightingNotifier,createLightingPlaybackNotifier } from "../../shared/lighting-notifier.js";
import { resolveRequestedOutputDeviceId,type AudioOutputDevice } from "../../shared/audio-outputs.js";

interface AudioOutputRoutingDependencies {
  readonly setStatus: (message: string) => void;
  readonly t: (key: string, params?: Record<string, string | number>) => string;
  readonly audioOutputRouteCandidates: Map<string, string[]>;
  readonly mainOutputSelect: HTMLSelectElement | null;
  readonly headphoneOutputSelect: HTMLSelectElement | null;
  readonly audioOutputs: AudioOutputDevice[];
  readonly displayLagFlash: HTMLElement | null;
  readonly displayLagStatus: HTMLElement | null;
  readonly getDisplayLagSeconds: () => number;
  readonly displayLagToggle: HTMLButtonElement | null;
  readonly displayLagModal: HTMLElement | null;
  readonly displayLagModalInput: HTMLInputElement | null;
  readonly displayLagModalValue: HTMLOutputElement | null;
  readonly DEFAULT_OUTPUT_ID: string;
  readonly diagnosticsPlaybackLogResult: HTMLPreElement | null;
  readonly renderPlaybackDiagnosticsLog: () => Promise<void>;
}

export const createAudioOutputRouting = (deps: AudioOutputRoutingDependencies) => {
  const displayLagFlash = deps.displayLagFlash;
  const applyOutputDevice = async (
    element: HTMLAudioElement,
    deviceId: string | null,
  ): Promise<OutputRoutingResult> => {
    if (!deviceId) {
      return {
        requestedDeviceId: null,
        appliedDeviceId: null,
        method: "default",
        error: null,
        attemptedDeviceIds: [],
      };
    }
    const setSink = element.setSinkId as
      | ((sinkId: string) => Promise<void>)
      | undefined;
    if (!setSink) {
      const message = "setSinkId unsupported";
      deps.setStatus(deps.t("outputSelectionFailedDetail", { message }));
      return {
        requestedDeviceId: deviceId,
        appliedDeviceId: null,
        method: "unsupported",
        error: message,
        attemptedDeviceIds: [deviceId],
      };
    }
    try {
      const candidateIds = Array.from(
        new Set([
          deviceId,
          ...(deps.audioOutputRouteCandidates.get(deviceId) ?? []),
        ]),
      );
      const attemptedDeviceIds: string[] = [];
      const orderedCandidates = Array.from(new Set(candidateIds));
      const wait = (ms: number) =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), ms);
        });
      let lastSetSinkMessage: string | null = null;
      for (const candidateId of orderedCandidates) {
        attemptedDeviceIds.push(candidateId);
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            await setSink.call(element, candidateId);
            return {
              requestedDeviceId: deviceId,
              appliedDeviceId: candidateId,
              method: "setSinkId",
              error: null,
              attemptedDeviceIds,
            };
          } catch (error) {
            lastSetSinkMessage =
              error instanceof Error ? error.message : String(error);
            if (attempt < 2) {
              await wait(120);
            }
          }
        }
      }
      const setSinkMessage = lastSetSinkMessage ?? "setSinkId failed";
      deps.setStatus(deps.t("outputSelectionFailedDetail", { message: setSinkMessage }));
      return {
        requestedDeviceId: deviceId,
        appliedDeviceId: null,
        method: "failed",
        error: setSinkMessage,
        attemptedDeviceIds,
      };
    } catch {
      return {
        requestedDeviceId: deviceId,
        appliedDeviceId: null,
        method: "failed",
        error: "setSinkId failed",
        attemptedDeviceIds: [deviceId],
      };
    }
  };

  const resolveOutputDeviceIdForChannel = (
    channel: OutputChannel,
  ): string | null => {
    const selectedId =
      channel === "main"
        ? deps.mainOutputSelect?.value ?? null
        : deps.headphoneOutputSelect?.value ?? null;
    const rawId =
      channel === "main"
        ? localStorage.getItem("tanda-main-output")
        : localStorage.getItem("tanda-headphone-output");
    const rawLabel =
      channel === "main"
        ? localStorage.getItem("tanda-main-output-label")
        : localStorage.getItem("tanda-headphone-output-label");
    const rawGroup =
      channel === "main"
        ? localStorage.getItem("tanda-main-output-group")
        : localStorage.getItem("tanda-headphone-output-group");
    const resolved = resolveRequestedOutputDeviceId(deps.audioOutputs, {
      selectedId,
      storedId: rawId,
      storedLabel: rawLabel,
      storedGroup: rawGroup,
    });
    if (resolved) {
      persistOutputDeviceSelection(channel, resolved);
    }
    return resolved;
  };

  const getOutputChannelLabel = (channel: OutputChannel) =>
    channel === "headphone" ? deps.t("nowPlayingHeadphone") : deps.t("nowPlayingMain");

  let calibrationAudio: HTMLAudioElement | null = null;
  let calibrationAudioUrl: string | null = null;
  const calibrationFlashTimers = new Set<number>();

  const clearCalibrationFlashTimers = () => {
    calibrationFlashTimers.forEach((timer) => window.clearTimeout(timer));
    calibrationFlashTimers.clear();
    displayLagFlash?.classList.remove("active");
  };

  const pulseAvLagCalibration = () => {
    if (!calibrationAudio || !displayLagFlash) {
      return;
    }
    calibrationAudio.currentTime = 0;
    void calibrationAudio.play().catch(() => {
      if (deps.displayLagStatus) {
        deps.displayLagStatus.textContent = deps.t("displayAvLagPlaybackError");
      }
    });
    const flashTimer = window.setTimeout(() => {
      calibrationFlashTimers.delete(flashTimer);
      displayLagFlash.classList.add("active");
      const offTimer = window.setTimeout(() => {
        calibrationFlashTimers.delete(offTimer);
        displayLagFlash.classList.remove("active");
      }, 140);
      calibrationFlashTimers.add(offTimer);
    }, deps.getDisplayLagSeconds() * 1000);
    calibrationFlashTimers.add(flashTimer);
  };

  const avLagCalibrationLoop = createCalibrationPulseLoop(pulseAvLagCalibration);

  const setAvLagCalibrationRunningUi = (running: boolean) => {
    if (deps.displayLagToggle) {
      deps.displayLagToggle.textContent = deps.t(running ? "displayAvLagStop" : "displayAvLagStart");
      deps.displayLagToggle.dataset.running = running ? "true" : "false";
    }
    if (deps.displayLagStatus) {
      deps.displayLagStatus.textContent = deps.t(running ? "displayAvLagRunning" : "displayAvLagStopped");
    }
  };

  const stopAvLagCalibration = () => {
    avLagCalibrationLoop.stop();
    calibrationAudio?.pause();
    clearCalibrationFlashTimers();
    setAvLagCalibrationRunningUi(false);
  };

  const closeAvLagCalibration = () => {
    stopAvLagCalibration();
    deps.displayLagModal?.classList.remove("open");
    deps.displayLagModal?.setAttribute("aria-hidden", "true");
  };

  const openAvLagCalibration = () => {
    const value = deps.getDisplayLagSeconds().toFixed(3);
    if (deps.displayLagModalInput) {
      deps.displayLagModalInput.value = value;
    }
    if (deps.displayLagModalValue) {
      deps.displayLagModalValue.value = value;
      deps.displayLagModalValue.textContent = value;
    }
    setAvLagCalibrationRunningUi(false);
    deps.displayLagModal?.classList.add("open");
    deps.displayLagModal?.setAttribute("aria-hidden", "false");
  };

  const startAvLagCalibration = async () => {
    if (!calibrationAudio) {
      calibrationAudioUrl = URL.createObjectURL(createCalibrationClickWav());
      calibrationAudio = new Audio(calibrationAudioUrl);
      calibrationAudio.preload = "auto";
      calibrationAudio.load();
    }
    const requestedOutputDeviceId = resolveOutputDeviceIdForChannel("main");
    const routing = await applyOutputDevice(calibrationAudio, requestedOutputDeviceId);
    if (routing.method === "failed" || routing.method === "unsupported") {
      if (deps.displayLagStatus) {
        deps.displayLagStatus.textContent = deps.t("displayAvLagRoutingError");
      }
      return;
    }
    if (calibrationAudio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await new Promise<void>((resolve, reject) => {
        let timeout = 0;
        const ready = () => {
          cleanup();
          resolve();
        };
        const failed = () => {
          cleanup();
          reject(new Error("Calibration audio failed to load"));
        };
        const cleanup = () => {
          window.clearTimeout(timeout);
          calibrationAudio?.removeEventListener("loadeddata", ready);
          calibrationAudio?.removeEventListener("error", failed);
        };
        calibrationAudio?.addEventListener("loadeddata", ready, { once: true });
        calibrationAudio?.addEventListener("error", failed, { once: true });
        timeout = window.setTimeout(failed, 2000);
      }).catch(() => undefined);
    }
    if (calibrationAudio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (deps.displayLagStatus) {
        deps.displayLagStatus.textContent = deps.t("displayAvLagPlaybackError");
      }
      return;
    }
    avLagCalibrationLoop.start();
    setAvLagCalibrationRunningUi(true);
  };

  const getOutputDeviceLabel = (deviceId: string | null) => {
    if (!deviceId || deviceId === deps.DEFAULT_OUTPUT_ID) {
      return deps.t("outputDefault");
    }
    return (
      deps.audioOutputs.find((output) => output.deviceId === deviceId)?.label ??
      deviceId
    );
  };

  const getOutputDeviceById = (deviceId: string | null) => {
    if (!deviceId || deviceId === deps.DEFAULT_OUTPUT_ID) {
      return null;
    }
    return deps.audioOutputs.find((output) => output.deviceId === deviceId) ?? null;
  };

  const getOutputChannelStorageSnapshot = (channel: OutputChannel) => ({
    selectedOutputDeviceId:
      channel === "main"
        ? deps.mainOutputSelect?.value ?? null
        : deps.headphoneOutputSelect?.value ?? null,
    storedOutputDeviceId:
      channel === "main"
        ? localStorage.getItem("tanda-main-output")
        : localStorage.getItem("tanda-headphone-output"),
    storedOutputDeviceLabel:
      channel === "main"
        ? localStorage.getItem("tanda-main-output-label")
        : localStorage.getItem("tanda-headphone-output-label"),
    storedOutputDeviceGroup:
      channel === "main"
        ? localStorage.getItem("tanda-main-output-group")
        : localStorage.getItem("tanda-headphone-output-group"),
  });

  const buildOutputDiagnostics = (
    channel: OutputChannel,
    requestedDeviceId: string | null,
    appliedDeviceId: string | null,
  ) => {
    const snapshot = getOutputChannelStorageSnapshot(channel);
    const selectedDevice = getOutputDeviceById(snapshot.selectedOutputDeviceId);
    const requestedDevice = getOutputDeviceById(requestedDeviceId);
    const appliedDevice = getOutputDeviceById(appliedDeviceId);
    return {
      selectedOutputDeviceId: snapshot.selectedOutputDeviceId,
      selectedOutputDeviceLabel:
        snapshot.selectedOutputDeviceId === deps.DEFAULT_OUTPUT_ID
          ? deps.t("outputDefault")
          : selectedDevice?.label ?? null,
      selectedOutputDeviceGroup: selectedDevice?.groupId ?? null,
      storedOutputDeviceId: snapshot.storedOutputDeviceId,
      storedOutputDeviceLabel: snapshot.storedOutputDeviceLabel,
      storedOutputDeviceGroup: snapshot.storedOutputDeviceGroup,
      requestedOutputDeviceId: requestedDeviceId,
      requestedOutputDeviceLabel:
        requestedDeviceId === deps.DEFAULT_OUTPUT_ID
          ? deps.t("outputDefault")
          : requestedDevice?.label ?? null,
      requestedOutputDeviceGroup: requestedDevice?.groupId ?? null,
      appliedOutputDeviceId: appliedDeviceId,
      appliedOutputDeviceLabel:
        appliedDeviceId === deps.DEFAULT_OUTPUT_ID
          ? deps.t("outputDefault")
          : appliedDevice?.label ?? null,
      appliedOutputDeviceGroup: appliedDevice?.groupId ?? null,
      availableOutputDevices: deps.audioOutputs.map((device) => ({
        deviceId: device.deviceId,
        label: device.label,
        groupId: device.groupId,
      })),
    };
  };

  const logPlaybackDiagnostic = (
    payload: Parameters<
      NonNullable<typeof window.tanda>["logPlaybackDiagnostic"]
    >[0],
  ) => {
    const pending = window.tanda?.logPlaybackDiagnostic?.(payload);
    if (!pending) {
      return;
    }
    void pending.finally(() => {
      if (!deps.diagnosticsPlaybackLogResult) {
        return;
      }
      void deps.renderPlaybackDiagnosticsLog();
    });
  };

  const formatOutputRoutingFailure = (
    channel: OutputChannel,
    requestedDeviceId: string | null,
    error: string | null,
  ) =>
    deps.t("outputRoutingFailedDetail", {
      channel: getOutputChannelLabel(channel),
      device: getOutputDeviceLabel(requestedDeviceId),
      message:
        error ??
        (channel === "headphone"
          ? "headphone routing unavailable"
          : "main output routing unavailable"),
    });

  const persistOutputDeviceSelection = (
    channel: "main" | "headphone",
    deviceId: string | null,
  ) => {
    const keyPrefix = `tanda-${channel}-output`;
    if (!deviceId || deviceId === deps.DEFAULT_OUTPUT_ID) {
      if (channel === "main") {
        localStorage.setItem(keyPrefix, deps.DEFAULT_OUTPUT_ID);
        localStorage.setItem(`${keyPrefix}-label`, deps.t("outputDefault"));
        localStorage.removeItem(`${keyPrefix}-group`);
        return;
      }
      localStorage.removeItem(keyPrefix);
      localStorage.removeItem(`${keyPrefix}-label`);
      localStorage.removeItem(`${keyPrefix}-group`);
      return;
    }
    const device = deps.audioOutputs.find((output) => output.deviceId === deviceId);
    localStorage.setItem(keyPrefix, deviceId);
    if (device?.label) {
      localStorage.setItem(`${keyPrefix}-label`, device.label);
    }
    if (device?.groupId) {
      localStorage.setItem(`${keyPrefix}-group`, device.groupId);
    }
  };

  const verifyOutputSelection = async (
    channel: "main" | "headphone",
    deviceId: string | null,
  ) => {
    if (!deviceId || deviceId === deps.DEFAULT_OUTPUT_ID) {
      persistOutputDeviceSelection(channel, deviceId);
      return true;
    }
    let verifiedDeviceId = deviceId;
    const selectAudioOutput = (
      navigator.mediaDevices as MediaDevices & {
        selectAudioOutput?: (options?: { deviceId?: string }) => Promise<{
          deviceId: string;
        }>;
      }
    ).selectAudioOutput;
    if (typeof selectAudioOutput === "function") {
      try {
        const granted = await selectAudioOutput({ deviceId });
        if (granted?.deviceId) {
          verifiedDeviceId = granted.deviceId;
        }
      } catch (error) {
        deps.setStatus(
          deps.t("outputSelectionFailedDetail", {
            message: error instanceof Error ? error.message : String(error),
          }),
        );
        return false;
      }
    }
    const probe = new Audio();
    const routing = await applyOutputDevice(probe, verifiedDeviceId);
    probe.pause();
    probe.src = "";
    if (!routing.appliedDeviceId) {
      return false;
    }
    persistOutputDeviceSelection(channel, routing.appliedDeviceId);
    return true;
  };

  type PlayOptions = {
    allowToggle?: boolean;
    startAtSeconds?: number;
    maxDurationSeconds?: number;
    isCortinaPlayback?: boolean;
    autoStopFadeMs?: number;
    fromPlaylist?: boolean;
    transitionFadeMs?: number;
  };

  const notifyLighting = createLightingNotifier((input, init) => fetch(input, init));
  const notifyLightingPlayback = createLightingPlaybackNotifier((input, init) => fetch(input, init));

  return {
    logPlaybackDiagnostic,
    applyOutputDevice,
    resolveOutputDeviceIdForChannel,
    notifyLighting,
    notifyLightingPlayback,
    buildOutputDiagnostics,
    formatOutputRoutingFailure,
    persistOutputDeviceSelection,
    closeAvLagCalibration,
    clearCalibrationFlashTimers,
    verifyOutputSelection,
    openAvLagCalibration,
    avLagCalibrationLoop,
    stopAvLagCalibration,
    startAvLagCalibration,
  };
};
