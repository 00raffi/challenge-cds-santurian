export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  priceCents: number;
  imageUrl: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProducts {
  items: Product[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CartItem {
  productId: number;
  name: string;
  imageUrl: string;
  unitPriceCents: number;
  quantity: number;
  subtotalCents: number;
  active: boolean;
}

export interface Cart {
  items: CartItem[];
  totalItems: number;
  totalCents: number;
  currency: 'usd';
  hasUnavailableItems: boolean;
}

export interface OrderItem {
  id: number;
  productId: number;
  productName: string;
  unitPriceCents: number;
  quantity: number;
  subtotalCents: number;
}

export interface Order {
  id: number;
  status: 'PAID';
  totalCents: number;
  currency: string;
  totalItems: number;
  createdAt: string;
  items: OrderItem[];
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)} USD`;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-UY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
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

  listProducts: (params: { search?: string; page?: number; pageSize?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return apiFetch<PaginatedProducts>(`/api/products${qs ? `?${qs}` : ''}`);
  },

  getProduct: (id: number) => apiFetch<{ product: Product }>(`/api/products/${id}`),

  getCart: () => apiFetch<Cart>('/api/cart'),

  addToCart: (productId: number, quantity = 1) =>
    apiFetch<Cart>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    }),

  updateCartItem: (productId: number, quantity: number) =>
    apiFetch<Cart>(`/api/cart/items/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (productId: number) =>
    apiFetch<Cart>(`/api/cart/items/${productId}`, {
      method: 'DELETE',
    }),

  createCheckout: () =>
    apiFetch<{ url: string; orderId: number }>('/api/checkout', {
      method: 'POST',
    }),

  cancelCheckout: (sessionId: string) =>
    apiFetch<{ ok: boolean }>('/api/checkout/cancel', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  listOrders: (sessionId?: string) => {
    const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    return apiFetch<{ orders: Order[]; pending?: boolean }>(`/api/orders${qs}`);
  },

  getOrder: (id: number) => apiFetch<{ order: Order }>(`/api/orders/${id}`),

  adminListProducts: () => apiFetch<{ products: Product[] }>('/api/admin/products'),

  adminCreateProduct: (formData: FormData) =>
    apiFetch<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: formData,
    }),

  adminUpdateProduct: (id: number, formData: FormData) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${id}`, {
      method: 'PUT',
      body: formData,
    }),

  adminArchiveProduct: (id: number) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${id}`, {
      method: 'DELETE',
    }),
};
