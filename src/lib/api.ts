export const SUPER_ADMIN_EMAIL = 'anuarisaidi11@gmail.com';

// Held strictly in JS memory (never localStorage or sessionStorage)
let authBearerToken: string | null = null;

export function setAuthToken(token: string | null) {
  authBearerToken = token;
}

export function getAuthToken(): string | null {
  return authBearerToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authBearerToken) {
    headers.set('Authorization', `Bearer ${authBearerToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`) as Error & {
      status?: number;
      data?: unknown;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data as T;
}
