import type { CompanyProfile, Customer, CustomerFollowup, DashboardData, Order, Product } from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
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
