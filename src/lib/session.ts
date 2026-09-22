const STORAGE_KEY = 'icy_tower_session_token';

let cached: string | null | undefined;

/** The current session token, read from localStorage on first access and cached in memory. */
export function getSessionToken(): string | null {
  if (cached === undefined) {
    try {
      cached = localStorage.getItem(STORAGE_KEY);
    } catch {
      cached = null;
    }
  }
  return cached;
}

export function setSessionToken(token: string | null) {
  cached = token;
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable (private mode / quota); the in-memory cache still works for this tab.
  }
}
