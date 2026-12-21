// Session token is held strictly in JS memory (never localStorage/sessionStorage).
let authToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(path, { ...options, headers });

  if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/change-password') {
    if (authToken && onUnauthorizedHandler) {
      authToken = null;
      onUnauthorizedHandler();
    }
  }

  if (!res.ok) {
    let errMsg = `Erreur ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) errMsg = body.error;
    } catch {
      // Ignore parse error
    }
    throw new ApiError(errMsg, res.status);
  }

  return (await res.json()) as T;
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(path, { headers });
  if (res.status === 401 && onUnauthorizedHandler) {
    authToken = null;
    onUnauthorizedHandler();
  }
  if (!res.ok) {
    throw new ApiError(`Impossible de charger le fichier (${res.status})`, res.status);
  }
  return await res.blob();
}
