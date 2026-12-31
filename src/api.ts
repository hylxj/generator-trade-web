import type {
  AiChatTurnResult,
  AiSalesConfig,
  AiSalesSession,
  AiSalesSummary,
  AuthUser,
  CompanyProfile,
  Customer,
  CustomerFollowup,
  DashboardData,
  EmailConfig,
  EmailProvider,
  EmailSendLog,
  EmailTemplate,
  EmailSchedulerConfig,
  EmailSchedulerState,
  EmailReplyItem,
  EmailAnalyticsData,
  LeadCountryPreset,
  LeadProspect,
  LeadSearchLog,
  Order,
  OrderAttachment,
  OrderPayment,
  Product,
} from './types';

const TOKEN_KEY = 'gentrade_auth_token';
const API_BASE = typeof window !== 'undefined' && window.location.pathname.startsWith('/erp') ? '/erp' : '';

function apiUrl(url: string): string {
  return url.startsWith('/api/') ? `${API_BASE}${url}` : url;
}

export function resolveAssetUrl(url?: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (
    API_BASE &&
    s.startsWith('/') &&
    !s.startsWith('//') &&
    !s.startsWith(`${API_BASE}/`) &&
    !s.startsWith('/studio/') &&
    !s.startsWith('/kb/')
  ) {
    return `${API_BASE}${s}`;
  }
  return s;
}

export interface StudioLibraryItem {
  name: string;
  rel_path: string;
  folder: string;
  type: 'image' | 'video';
  orientation: 'portrait' | 'landscape' | 'square';
  width: number;
  height: number;
  seconds?: number;
  size_mb: number;
  url: string;
  thumb_url: string;
}

export async function fetchStudioLibraryImages(): Promise<{ folders: string[]; files: StudioLibraryItem[] }> {
  const res = await fetch('/studio/api/library?kind=image&limit=1000', { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error('暂无法读取共享素材库（请确认视频工作台服务已启动）');
  }
  const data = await res.json();
  const files: StudioLibraryItem[] = (data.files || [])
    .filter((f: any) => f.type === 'image')
    .map((f: any) => ({
      ...f,
      url: typeof f.url === 'string' && f.url.startsWith('/api/') ? `/studio${f.url}` : f.url,
      thumb_url: typeof f.thumb_url === 'string' && f.thumb_url.startsWith('/api/') ? `/studio${f.thumb_url}` : (f.thumb_url || f.url),
    }));
  const folders: string[] = [...new Set(files.map((f) => f.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  return { folders, files };
}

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

  const res = await fetch(apiUrl(url), { credentials: 'same-origin', ...options, headers });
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

  getFxRate: (currency: string, force = false) =>
    request<{ currency: string; rate: number; updated_at: string; source: string; fallback: boolean }>(
      `/api/fx/rate?currency=${encodeURIComponent(currency)}${force ? '&force=1' : ''}`
    ),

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
  toggleProductPublish: (id: number, publish_to_site: number) =>
    request<{ id: number; publish_to_site: number }>(`/api/products/${id}/publish`, {
      method: 'PATCH',
      body: JSON.stringify({ publish_to_site }),
    }),
  repriceProducts: (data: { markup_pct: number; use_live_fx?: boolean; fx_rate?: number }) =>
    request<{ ok: boolean; updated: number; fx_rate: number; markup_pct: number; source: string }>('/api/products/reprice', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getSiteStatus: () =>
    request<{
      site_url: string;
      total_products: number;
      published_count: number;
      website_customers: number;
      last_publish: { id: number; status: string; summary: string; created_at: string } | null;
      recent_logs: Array<{ id: number; direction: string; status: string; summary: string; created_at: string }>;
    }>('/api/site/status'),
  publishToSite: () =>
    request<{
      ok: boolean;
      published_count: number;
      images_count: number;
      published_at: string;
      summary: string;
      site_url: string;
    }>('/api/site/publish', { method: 'POST' }),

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

  // Team users (admin)
  getUsers: () => request<AuthUser[]>('/api/users'),
  createUser: (data: { username: string; password: string; display_name: string; role: 'admin' | 'sales' | 'operator' }) =>
    request<AuthUser>('/api/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: number, data: { display_name?: string; role?: 'admin' | 'sales' | 'operator'; active?: number; new_password?: string }) =>
    request<AuthUser>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  // Order payments
  getOrderPayments: (orderId: number) => request<OrderPayment[]>(`/api/orders/${orderId}/payments`),
  addOrderPayment: (orderId: number, data: Partial<OrderPayment>) =>
    request<OrderPayment>(`/api/orders/${orderId}/payments`, { method: 'POST', body: JSON.stringify(data) }),
  deleteOrderPayment: (orderId: number, paymentId: number) =>
    request<{ ok: boolean }>(`/api/orders/${orderId}/payments/${paymentId}`, { method: 'DELETE' }),

  // Order attachments
  getOrderAttachments: (orderId: number) => request<OrderAttachment[]>(`/api/orders/${orderId}/attachments`),
  uploadOrderAttachment: (
    orderId: number,
    data: { category: string; file_name: string; mime_type: string; data_base64: string; notes?: string }
  ) =>
    request<OrderAttachment>(`/api/orders/${orderId}/attachments`, { method: 'POST', body: JSON.stringify(data) }),
  deleteOrderAttachment: (orderId: number, attId: number) =>
    request<{ ok: boolean }>(`/api/orders/${orderId}/attachments/${attId}`, { method: 'DELETE' }),
  getAttachmentDownloadUrl: (attId: number) => apiUrl(`/api/attachments/${attId}/download?token=${encodeURIComponent(getAuthToken())}`),

  // Alternator brand price-diff matrix (relative to default Wuxi Weineng)
  getAlternatorPricing: (currency = 'USD') =>
    request<{
      currency: string;
      fx_rate: number;
      items: {
        brand_id: string;
        power_tier: string;
        delta_cny?: number;
        delta_sell: number;
        configured: boolean;
        notes?: string;
        updated_at?: string;
      }[];
    }>(`/api/alternators/pricing?currency=${encodeURIComponent(currency)}`),
  saveAlternatorPricing: (items: { brand_id: string; power_tier: string; delta_cny: number; notes?: string }[]) =>
    request<{ ok: boolean; saved: number }>('/api/alternators/pricing', {
      method: 'PUT',
      body: JSON.stringify({ items }),
    }),

  // Standalone multi-power Excel (.xlsx) quotation export
  exportExcelQuote: async (payload: Record<string, any>) => {
    const token = getAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl('/api/excel-quote/export'), {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `导出失败 (${res.status})`);
    }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : `Dinggang_Quote_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Direct server-rendered vector HD PDF export (no browser print dialog)
  exportDocumentPdf: async (payload: { html: string; css?: string; dir?: 'ltr' | 'rtl'; filename: string }) => {
    const token = getAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl('/api/pdf/render'), {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `PDF 导出失败 (${res.status})`);
    }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : payload.filename;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { filename };
  },

  // Overseas Dealer / Distributor Lead Finder (Serper Google Maps + Search + Website Contact Extractor)
  getLeadsConfig: () =>
    request<{
      configured: boolean;
      masked_key: string;
      total_credits_used: number;
      country_presets: LeadCountryPreset[];
      recent_logs: LeadSearchLog[];
    }>('/api/leads/config'),
  saveLeadsConfig: (serper_api_key: string) =>
    request<{ ok: boolean; configured: boolean; masked_key: string }>('/api/leads/config', {
      method: 'PUT',
      body: JSON.stringify({ serper_api_key }),
    }),
  testLeadsKey: (serper_api_key?: string) =>
    request<{ ok: boolean; sample_count: number; message: string }>('/api/leads/test-key', {
      method: 'POST',
      body: JSON.stringify({ serper_api_key }),
    }),
  getLeads: (params?: { country?: string; grade?: string; status?: string; contact?: string; tag?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.country && params.country !== 'ALL') sp.set('country', params.country);
    if (params?.grade && params.grade !== 'ALL') sp.set('grade', params.grade);
    if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
    if (params?.contact && params.contact !== 'ALL') sp.set('contact', params.contact);
    if (params?.tag && params.tag !== 'ALL') sp.set('tag', params.tag);
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return request<{
      items: LeadProspect[];
      stats: {
        total: number;
        grade_a: number;
        with_whatsapp: number;
        with_email: number;
        in_crm: number;
        contacted: number;
        replied?: number;
        pending_enrich: number;
        eligible_auto?: number;
        excluded_count?: number;
      };
      countries: { country_code: string; country_name: string; cnt: number }[];
      tag_counts?: Record<string, number>;
    }>(`/api/leads${qs ? `?${qs}` : ''}`);
  },
  retagAllLeads: (country_code?: string) =>
    request<{ ok: boolean; processed: number; s_tier: number; a_tier: number; excluded: number }>('/api/leads/retag-all', {
      method: 'POST',
      body: JSON.stringify({ country_code: country_code || 'ALL' }),
    }),
  searchLeads: (data: {
    country_code: string;
    city?: string;
    keyword: string;
    engine: 'maps' | 'search' | 'both';
    auto_enrich?: boolean;
  }) =>
    request<{
      ok: boolean;
      credits_used: number;
      raw_count: number;
      new_count: number;
      updated_count: number;
      enriched_count: number;
      lead_ids: number[];
    }>('/api/leads/search', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  enrichLeads: (data: { ids?: number[]; country_code?: string }) =>
    request<{ ok: boolean; processed: number; enriched: number; failed: number }>('/api/leads/enrich', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  parseLeadUrl: (data: { url: string; country_code: string; city?: string; company_name?: string }) =>
    request<{ ok: boolean; lead: LeadProspect }>('/api/leads/parse-url', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateLead: (
    id: number,
    data: Partial<
      Pick<
        LeadProspect,
        | 'whatsapp'
        | 'phone'
        | 'emails'
        | 'primary_email'
        | 'tags'
        | 'auto_send_excluded'
        | 'exclude_reason'
        | 'outreach_status'
        | 'notes'
        | 'quality_grade'
      >
    >
  ) =>
    request<LeadProspect>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteLead: (id: number) => request<{ ok: boolean }>(`/api/leads/${id}`, { method: 'DELETE' }),
  importLeadToCrm: (id: number) =>
    request<{ ok: boolean; customer: Customer; existed: boolean }>(`/api/leads/${id}/import-crm`, {
      method: 'POST',
    }),
  batchImportLeadsToCrm: (ids: number[]) =>
    request<{ ok: boolean; created: number; existed: number }>('/api/leads/batch-import-crm', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  exportLeadsExcel: async (payload: { ids?: number[]; country?: string }) => {
    const token = getAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl('/api/leads/export-xlsx'), {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `导出失败 (${res.status})`);
    }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : `Dinggang_Leads_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { filename };
  },

  // 24/7 AI Sales Agent Workbench
  getAiSalesSummary: (params?: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return request<AiSalesSummary>(`/api/ai-sales/summary${qs ? `?${qs}` : ''}`);
  },
  getAiSalesSession: (id: number) => request<AiSalesSession>(`/api/ai-sales/sessions/${id}`),
  runAiSalesBackgroundCheck: (id: number) =>
    request<{ ok: boolean; background_check_zh: string }>(`/api/ai-sales/sessions/${id}/background-check`, {
      method: 'POST',
    }),
  updateAiSalesStatus: (id: number, status: string) =>
    request<{ ok: boolean; status: string }>(`/api/ai-sales/sessions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteAiSalesSession: (id: number) =>
    request<{ ok: boolean }>(`/api/ai-sales/sessions/${id}`, {
      method: 'DELETE',
    }),
  convertAiSalesToOrder: (id: number, sku?: string) =>
    request<{ ok: boolean; order_id: number; doc_no: string; site_url: string }>(
      `/api/ai-sales/sessions/${id}/convert-order`,
      {
        method: 'POST',
        body: JSON.stringify({ sku: sku || '' }),
      }
    ),
  testAiSalesChat: (data: { session_key: string; message: string; lang?: string }) =>
    request<AiChatTurnResult>('/api/ai-sales/test-chat', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getAiSalesConfig: () => request<AiSalesConfig>('/api/ai-sales/config'),
  updateAiSalesConfig: (data: {
    enabled?: boolean;
    persona_name?: string;
    provider?: string;
    api_base?: string;
    model_name?: string;
    api_key?: string;
    clear_api_key?: boolean;
    daily_limit?: number;
    max_turns_per_session?: number;
    custom_prompt?: string;
  }) =>
    request<AiSalesConfig & { ok: boolean }>('/api/ai-sales/config', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Direct API / SMTP Email Sending (Gmail App Password via overseas relay, Resend, Brevo, Enterprise SMTP)
  getEmailConfig: () => request<EmailConfig>('/api/email/config'),
  updateEmailConfig: (data: {
    enabled?: boolean;
    provider?: EmailProvider;
    from_name?: string;
    from_email?: string;
    reply_to?: string;
    bcc_self?: boolean;
    gmail_user?: string;
    gmail_app_password?: string;
    clear_gmail_password?: boolean;
    resend_api_key?: string;
    clear_resend_key?: boolean;
    brevo_api_key?: string;
    clear_brevo_key?: boolean;
    smtp_host?: string;
    smtp_port?: number;
    smtp_user?: string;
    smtp_pass?: string;
    clear_smtp_pass?: boolean;
    smtp_use_relay?: boolean;
    daily_limit?: number;
    min_interval_sec?: number;
    signature_text?: string;
  }) =>
    request<EmailConfig & { ok: boolean }>('/api/email/config', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  testEmailConfig: (data: {
    verify_only?: boolean;
    test_to?: string;
    provider?: EmailProvider;
    from_name?: string;
    from_email?: string;
    reply_to?: string;
    gmail_user?: string;
    gmail_app_password?: string;
    resend_api_key?: string;
    brevo_api_key?: string;
    smtp_host?: string;
    smtp_port?: number;
    smtp_user?: string;
    smtp_pass?: string;
    smtp_use_relay?: boolean;
  }) =>
    request<{
      ok: boolean;
      verified_only?: boolean;
      provider?: string;
      from_email?: string;
      to?: string;
      message_id?: string;
      message: string;
    }>('/api/email/test', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  sendDirectEmail: async (data: {
    to: string[];
    cc?: string[];
    subject: string;
    body: string;
    lead_id?: number;
    customer_id?: number;
    order_id?: number;
    template_id?: number;
    send_mode?: string;
    force_resend?: boolean;
    attachments?: { filename: string; content_base64: string; mime_type?: string }[];
  }) => {
    const token = getAuthToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl('/api/email/send'), {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(data),
    });
    const json = await res.json().catch(() => ({ error: res.statusText }));
    if (!res.ok) {
      const err: any = new Error(json.error || '发送失败');
      err.status = res.status;
      err.code = json.code;
      err.last_sent_at = json.last_sent_at;
      throw err;
    }
    return json as {
      ok: boolean;
      log_id: number;
      provider: string;
      from_email: string;
      to: string[];
      cc: string[];
      message_id: string;
      today_sent: number;
      daily_limit: number;
      remaining_today: number;
    };
  },
  getEmailLogs: (params?: { lead_id?: number; customer_id?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.lead_id) sp.set('lead_id', String(params.lead_id));
    if (params?.customer_id) sp.set('customer_id', String(params.customer_id));
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request<{ items: EmailSendLog[]; today_sent: number }>(`/api/email/logs${qs ? `?${qs}` : ''}`);
  },
  getEmailTemplates: () => request<{ items: EmailTemplate[] }>('/api/email/templates'),
  createEmailTemplate: (data: {
    name: string;
    category?: string;
    subject: string;
    body: string;
    is_default?: boolean;
  }) =>
    request<{ ok: boolean; item: EmailTemplate; items: EmailTemplate[] }>('/api/email/templates', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEmailTemplate: (
    id: number,
    data: {
      name?: string;
      category?: string;
      subject?: string;
      body?: string;
      is_default?: boolean;
    }
  ) =>
    request<{ ok: boolean; item: EmailTemplate; items: EmailTemplate[] }>(`/api/email/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteEmailTemplate: (id: number) =>
    request<{ ok: boolean; items: EmailTemplate[] }>(`/api/email/templates/${id}`, {
      method: 'DELETE',
    }),

  // Automated Email Scheduler, IMAP Reply Inbox & Analytics
  getEmailScheduler: () => request<EmailSchedulerState>('/api/email/scheduler'),
  updateEmailScheduler: (data: Partial<EmailSchedulerConfig>) =>
    request<{ ok: boolean; enabled: boolean }>('/api/email/scheduler', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getEmailReplies: (type: 'all' | 'reply' | 'bounce' = 'all') =>
    request<{
      items: EmailReplyItem[];
      counts: { total: number; unread_replies: number; reply_count: number; bounce_count: number };
      last_imap_sync_at: string;
      imap_ready: { ok: boolean; reason?: string };
    }>(`/api/email/replies?type=${encodeURIComponent(type)}`),
  syncEmailReplies: (since_days = 14) =>
    request<{ ok: boolean; fetched: number; new_replies: number; new_bounces: number; synced_at: string; error?: string }>(
      '/api/email/replies/sync',
      { method: 'POST', body: JSON.stringify({ since_days }) }
    ),
  updateEmailReply: (id: number, data: { is_read?: boolean; handled_status?: string }) =>
    request<{ ok: boolean }>(`/api/email/replies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  replyToCustomerEmail: (id: number, data: { subject?: string; body: string }) =>
    request<{ ok: boolean; message_id: string }>(`/api/email/replies/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getEmailAnalytics: () => request<EmailAnalyticsData>('/api/email/analytics'),
};
