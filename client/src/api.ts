const TOKEN_KEY = "healthtrack.token";
const USER_KEY = "healthtrack.user";

// Optional explicit API origin, set with VITE_API_BASE (for example http://127.0.0.1:8000).
// Empty means same origin: the normal case, where the Vite dev server proxies /api to the backend.
const BASE = ((import.meta.env.VITE_API_BASE as string | undefined) || "").replace(/\/+$/, "");

export type Role = "patient" | "doctor" | "admin";
export interface User { id: string; role: Role; full_name: string; email: string; patient_id: string | null }

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: { field: string; message: string }[] = []) { super(message); }
}

export const session = {
  token: () => localStorage.getItem(TOKEN_KEY),
  user: (): User | null => { try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; } },
  save: (token: string, user: User) => { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); },
  clear: () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); },
};

let onExpired: ((msg: string) => void) | null = null;
export const setExpiredHandler = (fn: (msg: string) => void) => { onExpired = fn; };

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const token = session.token();
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: opts.method || "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiError(0, "Cannot reach the HealthTrack server. Check that the backend is running and try again.");
  }
  if (res.status === 204) return undefined as T;
  let data: any = null;
  try { data = await res.json(); } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const msg = typeof data?.detail === "string" ? data.detail : `Request failed (${res.status}).`;
    if (res.status === 401 && token && opts.auth !== false) {
      session.clear();
      onExpired?.(msg);
    }
    throw new ApiError(res.status, msg, data?.errors || []);
  }
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
