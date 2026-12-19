import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth";
import { session, type User } from "../api";

export type Handler = (url: string, init?: RequestInit) => { status?: number; body?: unknown } | undefined;

/** Replace fetch with a router. Returns the recorded calls. */
export function mockApi(handlers: Handler[]) {
  const calls: { url: string; method: string; body: any }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method || "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    for (const h of handlers) {
      const r = h(url, init);
      if (r) return new Response(r.status === 204 ? null : JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ detail: `unmocked ${url}` }), { status: 500 });
  }));
  return calls;
}

export const signedIn = (user: User) => session.save("tok", user);
export const patientUser: User = { id: "u1", role: "patient", full_name: "Asha Demo", email: "a@x.com", patient_id: "HT-P-2026-00042" };
export const doctorUser: User = { id: "d1", role: "doctor", full_name: "Dr Demo", email: "d@x.com", patient_id: null };

export function renderApp(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>);
}

export const me = (u: User): Handler => (url) => (url === "/api/auth/me" ? { body: u } : undefined);

export const summary = { total_entries: 3, latest_entry_at: "2026-11-01T10:00:00Z", latest_severity: 6, latest_description: "Headache", entries_last_7_days: 2, average_severity_last_7_days: 5.5, average_severity_all: 5, high_severity_entries: 1, red_flag_entries: 0, high_severity_threshold: 7 };
export const sym = (id: string, d: string, s: number, t = "2026-11-01T10:00:00Z") => ({ id, patient_id: "HT-P-2026-00042", description: d, severity: s, duration: null, notes: null, created_at: t, safety_flags: [] });
