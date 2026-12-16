/** Small yes/no settings remembered on this device. Never throws: storage can be blocked. */
const PREFIX = "kupa.pref.";

export function getFlag(name: string): boolean {
  try {
    return globalThis.localStorage?.getItem(PREFIX + name) === "1";
  } catch {
    return false;
  }
}

export function setFlag(name: string, value: boolean): void {
  try {
    if (value) globalThis.localStorage?.setItem(PREFIX + name, "1");
    else globalThis.localStorage?.removeItem(PREFIX + name);
  } catch {
    // Not remembered; the site keeps working.
  }
}
