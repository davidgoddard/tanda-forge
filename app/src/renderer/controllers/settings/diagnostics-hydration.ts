export const hydrateSettingsDiagnostics = async (steps: {
  renderDiagnosticsPaths: () => Promise<void>;
  renderFfmpegToolsDir: () => Promise<void>;
  renderPlaybackDiagnosticsLog: () => Promise<void>;
  renderDiagnosticsDataReadiness: () => Promise<void>;
}) => {
  for (const [name, render] of Object.entries(steps)) {
    try {
      await render();
    } catch (error) {
      console.warn(`Could not refresh settings diagnostics (${name})`, error);
    }
  }
};
