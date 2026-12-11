const { spawnSync } = require("node:child_process");
const { dirname, join } = require("node:path");
const electron = require("electron");
const vitestPackage = require("vitest/package.json");

const result = spawnSync(electron, [
  join(dirname(require.resolve("vitest/package.json")), vitestPackage.bin.vitest),
  "run",
  ...process.argv.slice(2),
], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  stdio: "inherit",
});

if (result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
