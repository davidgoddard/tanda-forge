import { spawn } from "node:child_process";

// Keep the registration alive only while Electron holds the stdin pipe.
// Closing the pipe also unregisters the service if Electron exits abruptly.
const registerUntilStdinCloses = `
exec 3<&0
/usr/bin/dns-sd -R "$@" &
registrar=$!
( IFS= read -r _; kill "$registrar" 2>/dev/null || : ) <&3 &
watcher=$!
wait "$registrar"
result=$?
kill "$watcher" 2>/dev/null || :
exit "$result"
`;

export function advertiseMacDisplayPairing(name: string, port: number, onFailure: () => void) {
  const child = spawn("/bin/sh", [
    "-c", registerUntilStdinCloses, "tanda-forge-discovery", name,
    "_tandaforge-pair._tcp", "local.", String(port),
  ], { stdio: ["pipe", "ignore", "ignore"] });
  let stopping = false;
  const failed = () => {
    if (stopping) return;
    stopping = true;
    onFailure();
  };
  child.on("error", failed);
  child.on("exit", failed);
  child.stdin.on("error", failed);
  return () => {
    stopping = true;
    child.stdin.end();
  };
}
