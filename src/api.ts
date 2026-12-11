import type { AuthUser, CompanyProfile, Customer, CustomerFollowup, DashboardData, Order, Product } from './types';

const TOKEN_KEY = 'gentrade_auth_token';

let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorized(cb: () => void) {
  onUnauthorizedCallback = cb;
}

export function getAuthToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token: string) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    setAuthToken('');
    if (onUnauthorizedCallback && !url.includes('/api/auth/login')) {
      onUnauthorizedCallback();
    }
    const err = await res.json().catch(() => ({ error: '未登录或登录已过期' }));
    throw new Error(err.error || 'Unauthorized');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),
  changePassword: (old_password: string, new_password: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ old_password, new_password }),
    }),

  getBackupDownloadUrl: (type: 'db' | 'json') => {
    const token = encodeURIComponent(getAuthToken());
    return type === 'db' ? `/api/system/backup?token=${token}` : `/api/system/export-json?token=${token}`;
  },

  getDashboard: () => request<DashboardData>('/api/dashboard'),

  getCompany: () => request<CompanyProfile>('/api/company'),
  updateCompany: (data: CompanyProfile) =>
    request<CompanyProfile>('/api/company', { method: 'PUT', body: JSON.stringify(data) }),

  getCustomers: (q = '') => request<Customer[]>(`/api/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createCustomer: (data: Partial<Customer>) =>
    request<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(data) }),
  updateCustomer: (id: number, data: Partial<Customer>) =>
    request<Customer>(`/api/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCustomer: (id: number) =>
    request<{ ok: boolean }>(`/api/customers/${id}`, { method: 'DELETE' }),
  getFollowups: (customerId: number) => request<CustomerFollowup[]>(`/api/customers/${customerId}/followups`),
  addFollowup: (customerId: number, data: { content: string; next_action: string }) =>
    request<CustomerFollowup>(`/api/customers/${customerId}/followups`, { method: 'POST', body: JSON.stringify(data) }),

  getProducts: (q = '') => request<Product[]>(`/api/products${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createProduct: (data: Partial<Product>) =>
    request<Product>('/api/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id: number, data: Partial<Product>) =>
    request<Product>(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id: number) =>
    request<{ ok: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),

  getOrders: (q = '', status = 'all') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status && status !== 'all') params.set('status', status);
    const qs = params.toString();
    return request<Order[]>(`/api/orders${qs ? `?${qs}` : ''}`);
  },
  getOrder: (id: number) => request<Order>(`/api/orders/${id}`),
  createOrder: (data: Partial<Order>) =>
    request<Order>('/api/orders', { method: 'POST', body: JSON.stringify(data) }),
  updateOrder: (id: number, data: Partial<Order>) =>
    request<Order>(`/api/orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  duplicateOrder: (id: number) =>
    request<Order>(`/api/orders/${id}/duplicate`, { method: 'POST' }),
  deleteOrder: (id: number) =>
    request<{ ok: boolean }>(`/api/orders/${id}`, { method: 'DELETE' }),
};
