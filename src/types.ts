export interface CompanyProfile {
  id?: number;
  name_en: string;
  name_cn: string;
  address_en: string;
  address_cn: string;
  contact_name: string;
  phone: string;
  email: string;
  website: string;
  tax_id: string;
  customs_code: string;
  bank_beneficiary: string;
  bank_name: string;
  bank_address: string;
  bank_account: string;
  bank_swift: string;
  default_warranty: string;
  default_terms: string;
  logo_url: string;
  stamp_url?: string;
  show_logo?: number;
  default_markup_pct?: number;
}

export interface AuthUser {
  id?: number;
  uid?: number;
  username: string;
  display_name: string;
  role?: 'admin' | 'sales' | 'operator';
  active?: number;
  created_at?: string;
}

export interface Customer {
  id: number;
  company_name: string;
  country: string;
  contact_name: string;
  email: string;
  phone: string;
  whatsapp: string;
  tax_id: string;
  address: string;
  port_of_discharge: string;
  currency: string;
  level: string;
  source: string;
  notes: string;
  order_count?: number;
  total_order_amount?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CustomerFollowup {
  id: number;
  customer_id: number;
  content: string;
  next_action: string;
  created_at: string;
}

export interface Product {
  id: number;
  sku: string;
  name_en: string;
  name_cn: string;
  category: string;
  power_kva: string;
  power_kw: string;
  engine_brand: string;
  alternator_brand: string;
  voltage_freq: string;
  unit: string;
  unit_price: number;
  cost_cny?: number;
  rebate_rate?: number;
  hs_code: string;
  customs_elements: string;
  packing_type: string;
  dimension_mm: string;
  cbm: number;
  net_weight: number;
  gross_weight: number;
  image_url: string;
  specs: string;
  publish_to_site?: number;
  power_tier?: 'standard_80' | 'prime_100' | 'portable' | string;
  markup_pct?: number;
  fx_rate_used?: number;
}

export interface ItemEnclosureConfig {
  power_tier: string;
  enclosure: 'open' | 'rainproof' | 'silent';
  thickness: '1' | '1.2' | '1.5' | '2';
  canopy_style: 'standard' | 'forklift' | 'export';
  trailer: boolean;
  rainproof_ctrl_box: boolean;
  // Alternator / Generator head selection (default Wuxi Weineng; Wuxi Faraday for Cummins & Perkins)
  default_alternator_id?: string;
  alternator_brand_id?: string;
  alternator_suffix?: string;
  alternator_manual_delta_cny?: number;
  alternator_cost_cny?: number;
  alternator_unit_price?: number;
  base_unit_price: number;
  base_cost_cny: number;
  base_cbm_unit: number;
  base_nw_unit?: number;
  base_gw_unit?: number;
  base_packing_type: string;
  addon_cost_cny: number;
  addon_unit_price: number;
  addon_weight_kg?: number;
  fx_rate_used: number;
  markup_pct: number;
}

export interface OrderItem {
  id?: number;
  order_id?: number;
  product_id?: number | null;
  sku: string;
  name_en: string;
  name_cn: string;
  specs: string;
  hs_code: string;
  customs_elements: string;
  image_url: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount: number;
  packing_type: string;
  packages: number;
  cbm_unit: number;
  nw_unit: number;
  gw_unit: number;
  cost_cny?: number;
  config_json?: string;
}

export type OrderStatus = 'draft' | 'quoted' | 'pi_confirmed' | 'in_production' | 'shipped' | 'completed';

export interface Order {
  id: number;
  doc_no: string;
  customer_id: number | null;
  buyer_company: string;
  buyer_contact: string;
  buyer_email: string;
  buyer_phone: string;
  buyer_address: string;
  buyer_country: string;
  buyer_tax_id: string;
  status: OrderStatus;
  incoterm: string;
  currency: string;
  port_of_loading: string;
  port_of_discharge: string;
  transport_mode: string;
  payment_terms: string;
  delivery_time: string;
  validity_days: number;
  shipping_marks: string;
  bl_no: string;
  vessel_voyage: string;
  etd: string;
  eta: string;
  freight_cost: number;
  insurance_cost: number;
  fee_breakdown_json?: string;
  discount: number;
  total_amount: number;
  deposit_paid: number;
  balance_paid: number;
  theme_id: string;
  doc_lang: string;
  contract_template?: string;
  contract_clauses?: string;
  exchange_rate?: number;
  domestic_cost_cny?: number;
  rebate_rate?: number;
  owner_id?: number;
  notes: string;
  items?: OrderItem[];
  item_count?: number;
  total_qty?: number;
  total_cbm?: number;
  total_gw?: number;
  total_cost_cny?: number;
  est_profit_cny?: number;
  created_at?: string;
  updated_at?: string;
}

export interface OrderPayment {
  id: number;
  order_id: number;
  pay_type: 'deposit' | 'balance' | 'other';
  pay_date: string;
  currency: string;
  amount: number;
  exchange_rate: number;
  bank_fee: number;
  reference_no: string;
  receipt_url: string;
  notes: string;
  created_at: string;
}

export interface OrderAttachment {
  id: number;
  order_id: number;
  category: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  notes: string;
  created_at: string;
}

export interface LeadCountryPreset {
  code: string;
  gl: string;
  name_cn: string;
  name_en: string;
  calling_code: string;
  mobile_prefixes: string[];
  cities: string[];
  port_of_discharge: string;
  domain_tld: string;
  default_maps_keywords: string[];
  default_web_queries: string[];
}

export interface LeadProspect {
  id: number;
  dedup_key: string;
  company_name: string;
  country_code: string;
  country_name: string;
  city: string;
  address: string;
  website: string;
  domain: string;
  phone: string;
  whatsapp: string;
  emails: string;
  primary_email?: string;
  tags?: string;
  auto_send_excluded?: number;
  exclude_reason?: string;
  last_reply_at?: string;
  followup_count?: number;
  brands_detected: string;
  category: string;
  rating: number;
  review_count: number;
  source_type: string;
  source_query: string;
  source_url: string;
  snippet: string;
  quality_grade: 'A' | 'B' | 'C' | string;
  quality_score: number;
  enrich_status: 'pending' | 'done' | 'failed' | 'skipped' | string;
  outreach_status: 'new' | 'contacted' | 'replied' | 'qualified' | 'ignored' | string;
  contacted_at: string;
  crm_customer_id: number | null;
  notes: string;
  owner_id: number;
  created_at: string;
  updated_at: string;
}

export interface LeadSearchLog {
  id: number;
  country_code: string;
  city: string;
  query: string;
  engine: string;
  credits_used: number;
  raw_count: number;
  saved_count: number;
  created_at: string;
}

export interface DashboardData {
  customerCount: number;
  productCount: number;
  orderStats: {
    total_orders: number;
    active_orders: number;
    total_amount: number;
    total_received: number;
    pending_balance: number;
  };
  recentOrders: Order[];
}

export interface AiDeliverySlots {
  power_kw: string;
  voltage_freq: string;
  enclosure_duty: string;
  qty_brand: string;
  destination_contact: string;
}

export interface AiSalesMessage {
  id: number;
  session_id: number;
  role: 'user' | 'assistant';
  content: string;
  content_zh: string;
  created_at: string;
}

export interface AiSalesMatchedProduct {
  id: number;
  sku: string;
  name_en: string;
  name_cn: string;
  category: string;
  power_kw: string;
  power_kva: string;
  engine_brand: string;
  unit_price: number;
  image_url: string;
}

export interface AiSalesSession {
  id: number;
  session_key: string;
  channel: 'web_chat' | 'web_form' | 'erp_sim' | string;
  status: 'active' | 'handoff' | 'blocked' | 'converted' | 'archived' | string;
  visitor_ip: string;
  visitor_lang: string;
  source_page: string;
  buyer_name: string;
  buyer_company: string;
  buyer_email: string;
  buyer_whatsapp: string;
  buyer_country: string;
  intent_score: number;
  is_spam: number;
  spam_reason: string;
  slots: AiDeliverySlots;
  confirmed_count: number;
  matched_skus: string[];
  matched_products?: AiSalesMatchedProduct[];
  messages?: AiSalesMessage[];
  ai_summary_zh: string;
  ai_next_action_zh: string;
  background_check_zh: string;
  customer_id: number | null;
  order_id: number | null;
  turn_count: number;
  created_at: string;
  updated_at: string;
}

export interface AiSalesSummary {
  kpi: {
    total: number;
    blocked: number;
    active: number;
    handoff: number;
    converted: number;
    today_turns: number;
    daily_limit: number;
  };
  sessions: AiSalesSession[];
}

export interface AiSalesProviderPreset {
  label: string;
  api_base: string;
  model_name: string;
}

export interface AiSalesConfig {
  enabled: boolean;
  persona_name: string;
  provider: string;
  api_base: string;
  model_name: string;
  daily_limit: number;
  max_turns_per_session: number;
  custom_prompt: string;
  has_api_key: boolean;
  key_source: string;
  presets?: Record<string, AiSalesProviderPreset>;
}

export interface AiChatTurnResult {
  session_id: number;
  session_key: string;
  reply: string;
  status: string;
  is_spam: boolean;
  intent_score: number;
  slots: AiDeliverySlots;
  confirmed_count: number;
  matched_models: {
    sku: string;
    name_en: string;
    power_kw: string;
    power_kva: string;
    engine_brand: string;
    url: string;
  }[];
  handoff: boolean;
}

export type EmailProvider = 'gmail' | 'resend' | 'brevo' | 'smtp';

export interface EmailConfig {
  enabled: boolean;
  configured: boolean;
  unconfigured_reason: string;
  provider: EmailProvider;
  from_name: string;
  from_email: string;
  reply_to: string;
  bcc_self: boolean;
  gmail_user: string;
  has_gmail_password: boolean;
  masked_gmail_password: string;
  has_resend_key: boolean;
  masked_resend_key: string;
  has_brevo_key: boolean;
  masked_brevo_key: string;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  has_smtp_pass: boolean;
  masked_smtp_pass: string;
  smtp_use_relay: boolean;
  daily_limit: number;
  min_interval_sec: number;
  signature_text: string;
  today_sent: number;
  remaining_today: number;
  relay_ready: boolean;
  relay_host: string;
  updated_at: string;
}

export interface EmailSendLog {
  id: number;
  provider: EmailProvider | string;
  from_email: string;
  to_emails: string;
  cc_emails: string;
  reply_to: string;
  subject: string;
  body_text: string;
  attachments: { filename: string; size: number; mime_type: string }[];
  status: 'sent' | 'failed' | string;
  message_id: string;
  error_message: string;
  lead_id: number | null;
  customer_id: number | null;
  order_id: number | null;
  lead_company?: string | null;
  created_at: string;
}

export interface EmailTemplate {
  id: number;
  name: string;
  category: string;
  lang?: string;
  target_countries?: string;
  subject: string;
  body: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailSchedulerConfig {
  enabled: boolean;
  warmup_enabled: boolean;
  warmup_start_date: string;
  warmup_day1_limit: number;
  warmup_day8_limit: number;
  daily_cap: number;
  min_interval_min: number;
  max_interval_min: number;
  workdays_only: boolean;
  local_start_hhmm: string;
  local_end_hhmm: string;
  target_countries: string;
  allowed_priorities: string;
  skip_official_oem: boolean;
  followup_enabled: boolean;
  followup_delay_days: number;
  followup_max_times: number;
  imap_sync_enabled: boolean;
  imap_sync_interval_min: number;
  next_send_at: string;
  last_run_at: string;
  last_imap_sync_at: string;
  last_status_note: string;
  updated_at: string;
}

export interface EmailSchedulerState {
  config: EmailSchedulerConfig;
  quota: {
    warmup_day: number;
    effective_limit: number;
    stage_label: string;
    today_sent: number;
    today_auto_sent: number;
    remaining_today: number;
  };
  email_ready: { configured: boolean; reason: string };
  imap_ready: { ok: boolean; reason?: string; host?: string };
  country_windows: {
    country_code: string;
    country_name: string;
    lang: string;
    utc_offset: number;
    local_time: string;
    weekday: string;
    is_workday: boolean;
    in_window: boolean;
  }[];
  queue_preview: {
    lead_id: number;
    company_name: string;
    country_code: string;
    country_name: string;
    city: string;
    primary_email: string;
    tags: string;
    send_type: 'intro' | 'followup';
    template_id: number;
    template_name: string;
    template_lang: string;
    in_window_now: boolean;
    local_time: string;
  }[];
}

export interface EmailReplyItem {
  id: number;
  imap_uid: string;
  message_id: string;
  in_reply_to: string;
  from_name: string;
  from_email: string;
  to_emails: string;
  subject: string;
  body_text: string;
  received_at: string;
  reply_type: 'reply' | 'bounce' | 'inquiry' | string;
  bounced_email: string;
  lead_id: number | null;
  send_log_id: number | null;
  customer_id: number | null;
  is_read: number;
  handled_status: 'unread' | 'read' | 'replied' | 'ignored' | string;
  lead_company?: string | null;
  lead_country_code?: string | null;
  lead_country_name?: string | null;
  lead_tags?: string | null;
  lead_status?: string | null;
  lead_crm_customer_id?: number | null;
  orig_subject?: string | null;
  orig_sent_at?: string | null;
}

export interface EmailAnalyticsData {
  funnel: {
    total_leads: number;
    with_email: number;
    eligible_auto: number;
    excluded_leads: number;
    contacted_leads: number;
    replied_leads: number;
    crm_converted: number;
    total_sent: number;
    auto_sent: number;
    total_failed: number;
    bounced_count: number;
    delivered_count: number;
    replied_emails: number;
    reply_rate_pct: number;
  };
  by_country: {
    country_code: string;
    country_name: string;
    lang: string;
    total_leads: number;
    with_email: number;
    eligible_auto: number;
    contacted: number;
    sent_emails: number;
    bounced: number;
    replied: number;
    in_crm: number;
    reply_rate_pct: number;
  }[];
  by_role: {
    tag: string;
    total: number;
    with_email: number;
    contacted: number;
    replied: number;
    in_crm: number;
    reply_rate_pct: number;
  }[];
  by_priority: {
    tag: string;
    total: number;
    with_email: number;
    contacted: number;
    replied: number;
    in_crm: number;
    reply_rate_pct: number;
  }[];
  by_template: {
    id: number;
    name: string;
    category: string;
    lang: string;
    sent_cnt: number;
    bounce_cnt: number;
    reply_cnt: number;
    reply_rate_pct: number;
  }[];
  daily_trend: {
    day: string;
    sent: number;
    failed: number;
    replied: number;
  }[];
}
