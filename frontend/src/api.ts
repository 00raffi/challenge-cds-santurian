export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

interface ApiErrorResponse {
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Helper único para todas las llamadas al backend.
 * Envía siempre la cookie httpOnly (`credentials: 'include'`) y extrae el mensaje de error uniforme.
 */
async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = (await response.json().catch(() => null)) as (T & ApiErrorResponse) | null;

  if (!response.ok) {
    throw new Error(data?.error?.message || 'Error al comunicarse con el servidor');
  }

  return data as T;
}

export const api = {
  getMe: () => apiFetch<{ user: User }>('/api/auth/me'),

  login: (username: string, password: string) =>
    apiFetch<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  register: (name: string, username: string, password: string) =>
    apiFetch<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, username, password }),
    }),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),
};
