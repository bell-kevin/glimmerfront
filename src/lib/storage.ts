// Small wrappers around localStorage that never throw (private browsing,
// storage turned off, or a full disk just mean nothing is saved).

export function load(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the game still works, it just won't remember.
  }
}
