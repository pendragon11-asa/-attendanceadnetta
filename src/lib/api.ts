export const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';

// Held strictly in JS memory (never localStorage or sessionStorage)
let authBearerToken: string | null = null;
let unauthorizedHandler: ((message: string) => void) | null = null;

export function setAuthToken(token: string | null) {
  authBearerToken = token;
}

export function getAuthToken(): string | null {
  return authBearerToken;
}

export function setUnauthorizedHandler(handler: ((message: string) => void) | null) {
  unauthorizedHandler = handler;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const hadAuthToken = Boolean(authBearerToken);
  if (authBearerToken) {
    headers.set('Authorization', `Bearer ${authBearerToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const message =
      (typeof data.error === 'string' && data.error) ||
      (res.status === 404
        ? 'API endpoint unavailable (404). Ensure the Express backend server is running.'
        : `Request failed (${res.status})`);
    if (res.status === 401 && hadAuthToken) {
      authBearerToken = null;
      unauthorizedHandler?.(message);
    }
    const err = new Error(message) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data as T;
}
