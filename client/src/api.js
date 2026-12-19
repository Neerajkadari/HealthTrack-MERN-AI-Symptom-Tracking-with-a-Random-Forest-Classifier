/**
 * api.js
 * -----------------------------------------------------------------------------
 * Purpose: one small wrapper around fetch, used by every page.
 *
 * It does four things so no component has to:
 *   1. adds the JSON headers and the saved login token
 *   2. turns a non-2xx response into a thrown ApiError with the server's message
 *      and per-field messages, which the forms display next to the input
 *   3. handles a 401 by clearing the stored session, so an expired token sends
 *      the user back to the sign-in page instead of showing broken pages
 *   4. parses JSON once, in one place
 */

// Where the token lives in the browser. localStorage survives a page reload.
const TOKEN_KEY = 'healthtrack.token';

/** The error type every page catches. Carries the HTTP status and field messages. */
export class ApiError extends Error {
  constructor(message, { status, code, fields } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

/** Read the saved token (null when signed out). */
export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

/** Save or clear the token. */
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/**
 * Call the API.
 * @param {string} path e.g. "/api/patients/me/symptoms"
 * @param {{method?: string, body?: object, signal?: AbortSignal}} [options]
 * @returns {Promise<any>} the parsed JSON body
 */
export async function api(path, { method = 'GET', body, signal } = {}) {
  const token = getToken();

  const response = await fetch(path, {
    method,
    signal,
    headers: {
      // Only declare a JSON body when there is one.
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  // 204 has no body to parse.
  if (response.status === 204) return null;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = payload?.error || {};
    // A dead session clears itself so the next render sends the user to /login.
    if (response.status === 401) setToken(null);
    throw new ApiError(error.message || `Request failed (${response.status}).`, {
      status: response.status,
      code: error.code,
      fields: error.fields,
    });
  }

  return payload;
}

// The endpoints this app uses, named so a typo in a path is caught in one place.
export const endpoints = {
  register: (body) => api('/api/auth/register', { method: 'POST', body }),
  login: (body) => api('/api/auth/login', { method: 'POST', body }),
  me: () => api('/api/auth/me'),
  logout: () => api('/api/auth/logout', { method: 'POST' }),

  profile: () => api('/api/patients/me'),
  updateProfile: (body) => api('/api/patients/me', { method: 'PATCH', body }),
  createEntry: (body) => api('/api/patients/me/symptoms', { method: 'POST', body }),
  entries: (query = '') => api(`/api/patients/me/symptoms${query}`),
  analytics: (section) => api(`/api/patients/me/analytics/${section}`),
  runAssessment: (body = {}) => api('/api/patients/me/assessments', { method: 'POST', body }),
  assessments: () => api('/api/patients/me/assessments'),

  doctorOverview: () => api('/api/doctor/overview'),
  doctorPatients: (query = '') => api(`/api/doctor/patients${query}`),
  doctorPatient: (code) => api(`/api/doctor/patients/${code}`),
  doctorPatientEntries: (code, query = '') => api(`/api/doctor/patients/${code}/symptoms${query}`),
  doctorPatientAnalytics: (code, section) => api(`/api/doctor/patients/${code}/analytics/${section}`),
  doctorRunAssessment: (code, body = {}) => api(`/api/doctor/patients/${code}/assessments`, { method: 'POST', body }),

  adminOverview: () => api('/api/admin/overview'),
  adminAccounts: (query = '') => api(`/api/admin/accounts${query}`),
  adminCreateAccount: (body) => api('/api/admin/accounts', { method: 'POST', body }),
  adminUpdateAccount: (role, id, body) => api(`/api/admin/accounts/${role}/${id}`, { method: 'PATCH', body }),
  adminChangeRole: (role, id, newRole) => api(`/api/admin/accounts/${role}/${id}/role`, { method: 'POST', body: { newRole } }),
  adminAudit: (query = '') => api(`/api/admin/audit${query}`),

  modelInfo: () => api('/api/ml/info'),
  modelSymptoms: () => api('/api/ml/symptoms'),
};
