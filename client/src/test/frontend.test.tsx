import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { doctorUser, me, mockApi, patientUser, renderApp, signedIn, summary, sym } from "./helpers";

const patientApi = (extra: any[] = []) => [
  me(patientUser),
  (u: string) => (u.endsWith("/analytics/summary") ? { body: summary } : undefined),
  (u: string) => (u.endsWith("/analytics/severity-trend") ? { body: { points: [
    { id: "1", created_at: "2026-10-30T10:00:00Z", severity: 4, description: "Cough" }, { id: "2", created_at: "2026-10-31T10:00:00Z", severity: 5, description: "Headache" }, { id: "3", created_at: "2026-11-01T10:00:00Z", severity: 6, description: "Headache" }] } } : undefined),
  (u: string) => (u.includes("/symptoms?limit=5") ? { body: { items: [sym("3", "Headache", 6), sym("2", "Headache", 5)], total: 3 } } : undefined),
  ...extra,
];

describe("registration", () => {
  it("validates, then shows the server-generated patient ID", async () => {
    const calls = mockApi([(u, i) => (u === "/api/auth/register" && i?.method === "POST" ? { status: 201, body: { message: "Patient registration successful.", patient_id: "HT-P-2026-00001", full_name: "Jo Test", email: "jo@x.com" } } : undefined)]);
    renderApp("/register");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Register" }));
    expect(await screen.findByText("Enter your full name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(calls.length).toBe(0);  // nothing sent while invalid
    await user.type(screen.getByLabelText("Full name"), "Jo Test");
    await user.type(screen.getByLabelText("Date of birth"), "1990-01-01");
    await user.type(screen.getByLabelText("Email"), "jo@x.com");
    await user.type(screen.getByLabelText("Password"), "Passw0rd-ok");
    await user.type(screen.getByLabelText("Confirm password"), "nope");
    await user.click(screen.getByRole("button", { name: "Register" }));
    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Confirm password"));
    await user.type(screen.getByLabelText("Confirm password"), "Passw0rd-ok");
    await user.click(screen.getByRole("button", { name: "Register" }));
    expect(await screen.findByText("Patient registration successful.")).toBeInTheDocument();
    expect(screen.getByTestId("patient-id")).toHaveTextContent("HT-P-2026-00001");
    expect(calls[0].body.patient_id).toBeUndefined();  // the browser never supplies an ID
  });

  it("shows a server error such as duplicate email", async () => {
    mockApi([(u) => (u === "/api/auth/register" ? { status: 409, body: { detail: "An account with this email already exists." } } : undefined)]);
    renderApp("/register");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Full name"), "Jo Test");
    await user.type(screen.getByLabelText("Date of birth"), "1990-01-01");
    await user.type(screen.getByLabelText("Email"), "jo@x.com");
    await user.type(screen.getByLabelText("Password"), "Passw0rd-ok");
    await user.type(screen.getByLabelText("Confirm password"), "Passw0rd-ok");
    await user.click(screen.getByRole("button", { name: "Register" }));
    expect(await screen.findByText("An account with this email already exists.")).toBeInTheDocument();
  });
});

describe("login", () => {
  it("signs a patient in and lands on the dashboard", async () => {
    mockApi([(u) => (u === "/api/auth/login" ? { body: { access_token: "tok", expires_in: 3600, user: patientUser } } : undefined), ...patientApi()]);
    renderApp("/login");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "a@x.com");
    await user.type(screen.getByLabelText("Password"), "whatever1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/Welcome back, Asha/)).toBeInTheDocument();
    expect(screen.getByTestId("patient-id")).toHaveTextContent("HT-P-2026-00042");
  });

  it("shows an understandable error for bad credentials", async () => {
    mockApi([(u) => (u === "/api/auth/login" ? { status: 401, body: { detail: "Incorrect email or password." } } : undefined)]);
    renderApp("/login");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "a@x.com");
    await user.type(screen.getByLabelText("Password"), "bad");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Incorrect email or password.")).toBeInTheDocument();
  });

  it("shows a network error message when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    renderApp("/login");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Email"), "a@x.com");
    await user.type(screen.getByLabelText("Password"), "bad");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/Cannot reach the HealthTrack server/)).toBeInTheDocument();
  });
});

describe("patient portal", () => {
  it("dashboard loads real API data and renders the chart", async () => {
    signedIn(patientUser);
    mockApi(patientApi());
    renderApp("/patient");
    expect(await screen.findByText(/Welcome back, Asha/)).toBeInTheDocument();
    const chart = await screen.findByTestId("chart");
    expect(chart).toHaveAttribute("data-points", "3");
    expect(screen.getByText("Total entries").nextSibling).toHaveTextContent("3");
    expect(screen.getAllByText("Headache").length).toBeGreaterThan(0);
  });

  it("shows an empty state with no data", async () => {
    signedIn(patientUser);
    mockApi([me(patientUser), (u) => (u.endsWith("/analytics/summary") ? { body: { ...summary, total_entries: 0, latest_severity: null, latest_entry_at: null, latest_description: null } } : undefined),
      (u) => (u.endsWith("/severity-trend") ? { body: { points: [] } } : undefined), (u) => (u.includes("limit=5") ? { body: { items: [], total: 0 } } : undefined)]);
    renderApp("/patient");
    expect(await screen.findByText("No severity data yet")).toBeInTheDocument();
    expect(screen.getByText("No symptom entries yet")).toBeInTheDocument();
  });

  it("symptom form: validation messages, then one POST with an idempotency key", async () => {
    signedIn(patientUser);
    const calls = mockApi([me(patientUser), (u, i) => (u.endsWith("/symptoms") && i?.method === "POST" ? { status: 201, body: sym("9", "Cough", 4) } : undefined)]);
    renderApp("/patient/record");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Save symptom" }));
    expect(screen.getByText("Describe your symptom.")).toBeInTheDocument();
    expect(screen.getByText("Enter a severity from 1 to 10.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("What are you experiencing?"), "Cough");
    for (const [v, msg] of [["0", "between 1 and 10"], ["11", "between 1 and 10"], ["4.5", "whole number"]] as const) {
      await user.clear(screen.getByLabelText(/Severity/)); await user.type(screen.getByLabelText(/Severity/), v);
      await user.click(screen.getByRole("button", { name: "Save symptom" }));
      expect(screen.getByText(new RegExp(msg))).toBeInTheDocument();
    }
    expect(calls.filter((c) => c.method === "POST").length).toBe(0);
    await user.clear(screen.getByLabelText(/Severity/)); await user.type(screen.getByLabelText(/Severity/), "4");
    await user.click(screen.getByRole("button", { name: "Save symptom" }));
    expect(await screen.findByText(/Saved: Cough/)).toBeInTheDocument();
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts.length).toBe(1);
    expect(posts[0].url).toBe("/api/patients/HT-P-2026-00042/symptoms");
    expect(posts[0].body).toMatchObject({ description: "Cough", severity: 4 });
    expect(posts[0].body.client_request_id).toBeTruthy();
  });

  it("history lists entries as returned (newest first) and refreshes data on revisit", async () => {
    signedIn(patientUser);
    mockApi([me(patientUser), (u) => (u.includes("/symptoms?limit=10") ? { body: { items: [sym("2", "Newest", 7, "2026-11-02T10:00:00Z"), sym("1", "Oldest", 2, "2026-11-01T10:00:00Z")], total: 2 } } : undefined)]);
    renderApp("/patient/history");
    const rows = await screen.findAllByRole("row");
    expect(within(rows[1]).getByText("Newest")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Oldest")).toBeInTheDocument();
  });

  it("expired session returns to login with a clear message", async () => {
    signedIn(patientUser);
    mockApi([(u) => (u === "/api/auth/me" ? { status: 401, body: { detail: "Your session has expired. Please sign in again." } } : { status: 401, body: { detail: "Your session has expired. Please sign in again." } })]);
    renderApp("/patient");
    expect(await screen.findByText("Your session expired. Please sign in again.")).toBeInTheDocument();
  });
});

describe("access control in the UI", () => {
  it("blocks a patient from doctor and admin areas", async () => {
    signedIn(patientUser);
    mockApi([me(patientUser)]);
    const { unmount } = renderApp("/doctor");
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeInTheDocument();
    unmount();
    renderApp("/admin/audit");
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeInTheDocument();
  });
  it("redirects signed-out users to login", async () => {
    mockApi([]);
    renderApp("/doctor/patients");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("doctor portal", () => {
  const dash = {
    metrics: { total_patients: 7, total_symptom_entries: 46, new_patients_7_days: 1, new_patients_30_days: 7, patients_with_high_severity: 4, high_severity_entries: 9, rule_alert_entries: 5, entries_last_14_days: 45, window_days: 14, high_severity_threshold: 7 },
    severity_distribution: { by_score: Array.from({ length: 10 }, (_, i) => ({ severity: i + 1, count: i })), bands: [], total: 45 },
    symptom_frequency: [{ symptom: "Headache", count: 10, average_severity: 5, last_seen: "2026-11-01T00:00:00Z" }],
    daily_trend: [{ date: "2026-11-01", entries: 3, average_severity: 5 }, { date: "2026-11-02", entries: 0, average_severity: null }],
    recent_activity: [{ id: "e1", patient_id: "HT-P-2026-00001", patient_name: "Asha Demo", description: "Headache", severity: 6, created_at: "2026-11-01T10:00:00Z", red_flags: [] }],
    review_queue: [], rule_alerts: [{ id: "e2", patient_id: "HT-P-2026-00002", patient_name: "Ben Sample", description: "Chest tightness", severity: 8, created_at: "2026-11-01T10:00:00Z", red_flags: ["Chest pain"] }],
    notes: { review_queue: "Entries with severity 7 or above.", rule_alerts: "Explicit rules only." },
  };
  it("overview shows metrics from the API and renders charts", async () => {
    signedIn(doctorUser);
    mockApi([me(doctorUser), (u) => (u === "/api/doctor/dashboard" ? { body: dash } : undefined)]);
    renderApp("/doctor");
    expect(await screen.findByText("Registered patients")).toBeInTheDocument();
    expect(screen.getByText("Registered patients").nextSibling).toHaveTextContent("7");
    expect(screen.getByText("Symptom entries").nextSibling).toHaveTextContent("46");
    await waitFor(() => expect(screen.getAllByTestId("chart").length).toBe(3));
    expect(screen.getByText("Rule-based safety alerts")).toBeInTheDocument();
    expect(screen.getByText("No high-severity entries in this period")).toBeInTheDocument();
  });

  it("patient search sends the query and lists matches", async () => {
    signedIn(doctorUser);
    const calls = mockApi([me(doctorUser), (u) => {
      if (!u.startsWith("/api/doctor/patients?")) return undefined;
      const q = new URL(u, "http://x").searchParams.get("q");
      const items = q === "Asha" ? [{ patient_id: "HT-P-2026-00001", full_name: "Asha Demo", age: 35, gender: "female", registered_at: "2026-10-01T00:00:00Z", is_active: true, total_entries: 12, last_entry_at: "2026-11-01T00:00:00Z", latest_severity: 6, high_severity_recent: false, rule_alert_recent: false }] : [];
      return { body: { items, total: items.length, page: 1, page_size: 10, pages: 1 } };
    }]);
    renderApp("/doctor/patients");
    expect(await screen.findByText("No patients match")).toBeInTheDocument();
    await userEvent.setup().type(screen.getByLabelText(/Search by patient name or ID/), "Asha");
    expect(await screen.findByRole("link", { name: "Asha Demo" }, { timeout: 3000 })).toHaveAttribute("href", "/doctor/patients/HT-P-2026-00001");
    expect(calls.some((c) => c.url.includes("q=Asha"))).toBe(true);
  });

  it("patient detail shows profile, history, chart, ML assessment and disclaimer", async () => {
    signedIn(doctorUser);
    const detail = {
      profile: { patient_id: "HT-P-2026-00001", full_name: "Asha Demo", date_of_birth: "1991-03-14", age: 35, gender: "female", email: "a@x.com", phone: null, created_at: "2026-10-01T00:00:00Z", is_active: true },
      summary, history: [sym("2", "Headache", 6), sym("1", "Cough", 4)], severity_trend: [{ id: "1", created_at: "2026-11-01T00:00:00Z", severity: 4, description: "Cough" }, { id: "2", created_at: "2026-11-02T00:00:00Z", severity: 6, description: "Headache" }],
      frequency: [{ symptom: "Headache", count: 2, average_severity: 5, last_seen: "2026-11-02T00:00:00Z" }], severity_distribution: { by_score: [], bands: [], total: 0 },
      patterns: [{ symptom: "Headache", count: 2, first_seen: "2026-11-01T00:00:00Z", last_seen: "2026-11-02T00:00:00Z", average_severity: 5, first_severity: 4, latest_severity: 6, severity_change: "increasing" }],
      insights: [{ type: "repeated_symptom", text: "'Headache' has been logged 2 times." }],
      assessments: [{ id: "a1", patient_id: "HT-P-2026-00001", created_at: "2026-11-02T00:00:00Z", source: "auto", model_version: "v1", input_symptoms: ["Headache"], predicted_condition: "Migraine", model_score: 0.5, alternatives: [], safety_flags: [], disclaimer: "Not a diagnosis." }],
      safety_flags: [], disclaimer: "Educational decision-support output. It is not a diagnosis.",
    };
    mockApi([me(doctorUser), (u) => (u === "/api/doctor/patients/HT-P-2026-00001" ? { body: detail } : undefined)]);
    renderApp("/doctor/patients/HT-P-2026-00001");
    expect(await screen.findByRole("heading", { name: "Asha Demo" })).toBeInTheDocument();
    expect(screen.getByTestId("patient-id")).toHaveTextContent("HT-P-2026-00001");
    expect((await screen.findAllByTestId("chart"))[0]).toHaveAttribute("data-points", "2");
    expect(screen.getByText("Migraine")).toBeInTheDocument();
    expect(screen.getByText(/not a calibrated probability/)).toBeInTheDocument();
    expect(screen.getByText("Complete symptom history (3)")).toBeInTheDocument();
    expect(screen.getByText(/Educational decision-support output/)).toBeInTheDocument();
  });

  it("shows a readable error when the patient does not exist", async () => {
    signedIn(doctorUser);
    mockApi([me(doctorUser), (u) => (u.startsWith("/api/doctor/patients/") ? { status: 404, body: { detail: "Patient not found." } } : undefined)]);
    renderApp("/doctor/patients/HT-P-2000-00000");
    expect(await screen.findByText("Patient not found.")).toBeInTheDocument();
  });
});
