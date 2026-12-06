export const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';

// Session Bearer token kept strictly in JS memory
let bearerToken = null;
let currentUser = null;

export function setSession(token, user) {
  bearerToken = token;
  currentUser = user;
}

export function clearSession() {
  bearerToken = null;
  currentUser = null;
}

export function getSessionUser() {
  return currentUser;
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (bearerToken) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const raw = await res.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const message =
      data.error ||
      (res.status === 404
        ? 'API endpoint unavailable (404). Ensure the backend server is running.'
        : `Request failed (${res.status})`);
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}
