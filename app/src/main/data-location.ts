import { app } from "electron";
import fs from "fs";
import path from "path";

type DataLocationConfig = {
  dataRoot?: string;
  tangoAudioEngine?: string;
};

const CONFIG_FILE = "tanda-player-config.json";
const LEGACY_APP_NAME = "Tanda Player 2";
let cachedDataRoot: string | null = null;

const getConfigPath = () =>
  path.join(app.getPath("userData"), CONFIG_FILE);

const readConfigAt = (configPath: string): DataLocationConfig => {
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(raw) as DataLocationConfig;
  } catch {
    return {};
  }
};

const readConfig = (): DataLocationConfig => readConfigAt(getConfigPath());

const writeConfig = (config: DataLocationConfig) => {
  try {
    fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2));
  } catch {}
};

// Executable trust is local to the app profile. Library restores cannot set it.
export const getTangoAudioEnginePath = () => {
  const filename = readConfig()?.tangoAudioEngine;
  return typeof filename === "string" && path.isAbsolute(filename) ? filename : null;
};

export const setTangoAudioEnginePath = (filename: string) => {
  fs.writeFileSync(getConfigPath(), JSON.stringify({ ...readConfig(), tangoAudioEngine: filename }, null, 2));
};

const getDefaultDataRoot = () => app.getPath("userData");

const resolveForcedDataRoot = () => {
  const forced = process.env.TANDA_DATA_ROOT?.trim();
  if (!forced) {
    return null;
  }
  return path.resolve(forced);
};

const resolveStoredDataRoot = () => {
  const config = readConfig();
  if (!config.dataRoot) {
    return null;
  }
  if (!fs.existsSync(config.dataRoot)) {
    return null;
  }
  return config.dataRoot;
};

export const resolveLegacyDataRoot = (appDataPath: string) => {
  const legacyUserData = path.join(appDataPath, LEGACY_APP_NAME);
  const legacyConfigPath = path.join(legacyUserData, CONFIG_FILE);
  const legacyConfig = readConfigAt(legacyConfigPath);
  if (legacyConfig.dataRoot && fs.existsSync(legacyConfig.dataRoot)) {
    return legacyConfig.dataRoot;
  }
  const legacyDbPath = path.join(legacyUserData, "tanda-player.db");
  if (fs.existsSync(legacyDbPath)) {
    return legacyUserData;
  }
  return null;
};

export const getDataRoot = () => {
  const forced = resolveForcedDataRoot();
  if (forced) {
    cachedDataRoot = forced;
    fs.mkdirSync(cachedDataRoot, { recursive: true });
    return cachedDataRoot;
  }
  if (cachedDataRoot) {
    return cachedDataRoot;
  }
  const stored = resolveStoredDataRoot();
  if (stored) {
    cachedDataRoot = stored;
  } else {
    const legacyRoot = resolveLegacyDataRoot(app.getPath("appData"));
    if (legacyRoot) {
      cachedDataRoot = legacyRoot;
      writeConfig({ ...readConfig(), dataRoot: legacyRoot });
    } else {
      cachedDataRoot = getDefaultDataRoot();
    }
  }
  fs.mkdirSync(cachedDataRoot, { recursive: true });
  return cachedDataRoot;
};

export const getDefaultDataPath = () => getDefaultDataRoot();

export const setDataRoot = (selectedPath: string | null) => {
  const defaultRoot = getDefaultDataRoot();
  if (!selectedPath) {
    cachedDataRoot = defaultRoot;
    writeConfig({ ...readConfig(), dataRoot: undefined });
    fs.mkdirSync(cachedDataRoot, { recursive: true });
    return cachedDataRoot;
  }
  let target = path.resolve(selectedPath);
  if (path.basename(target) !== "_tp_data") {
    target = path.join(target, "_tp_data");
  }
  fs.mkdirSync(target, { recursive: true });
  cachedDataRoot = target;
  writeConfig({ ...readConfig(), dataRoot: target });
  return target;
};

export const restoreDataRoot = (dataRoot: string) => {
  cachedDataRoot = path.resolve(dataRoot);
  const defaultRoot = path.resolve(getDefaultDataRoot());
  writeConfig({
    ...readConfig(),
    dataRoot: cachedDataRoot === defaultRoot ? undefined : cachedDataRoot,
  });
  return cachedDataRoot;
};

export const getDataPaths = () => {
  const root = getDataRoot();
  return {
    root,
    dbPath: path.join(root, "tanda-player.db"),
    waveformsDir: path.join(root, "waveforms"),
    compressedCacheDir: path.join(root, "compressed-audio-cache"),
    playableCacheDir: path.join(root, "playable-audio-cache"),
    logDir: root,
  };
};
