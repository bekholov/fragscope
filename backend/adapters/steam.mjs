// What the Steam client on this computer is doing. Windows only.
import { spawn } from "node:child_process";

function read(command, args) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      shell: false, windowsHide: true, stdio: ["ignore", "pipe", "ignore"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.once("error", () => resolvePromise(null));
    child.once("close", (code) => resolvePromise(code === 0 ? output : null));
  });
}

/** Steam writes the id of the signed-in account here, and 0 when nobody is. */
export function isSignedIn(registryOutput) {
  const value = /ActiveUser\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(registryOutput ?? "");
  return value !== null && Number.parseInt(value[1], 16) !== 0;
}

/** Null when Steam is ready, otherwise the error code of what is missing. */
export async function steamProblem() {
  const running = await read("tasklist.exe", [
    "/FI", "IMAGENAME eq steam.exe", "/FO", "CSV", "/NH",
  ]);
  if (running === null) return "steam_check_failed";
  if (!/steam\.exe/i.test(running)) return "steam_not_running";
  const account = await read("reg.exe", [
    "query", "HKCU\\Software\\Valve\\Steam\\ActiveProcess", "/v", "ActiveUser",
  ]);
  return isSignedIn(account) ? null : "steam_not_signed_in";
}

/** Where Steam is installed, or null when it is not. */
export async function steamExecutable() {
  const output = await read("reg.exe", [
    "query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamExe",
  ]);
  return /SteamExe\s+REG_SZ\s+(.+?)\s*$/im.exec(output ?? "")?.[1] ?? null;
}
