import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
export const uploadsDir = path.join(dataDir, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
export const kbFilesDir = path.join(dataDir, 'kb_files');
fs.mkdirSync(kbFilesDir, { recursive: true });

export const dbPath = path.join(dataDir, 'trade.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS company_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name_en TEXT NOT NULL DEFAULT '',
    name_cn TEXT NOT NULL DEFAULT '',
    address_en TEXT NOT NULL DEFAULT '',
    address_cn TEXT NOT NULL DEFAULT '',
    contact_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    tax_id TEXT NOT NULL DEFAULT '',
    customs_code TEXT NOT NULL DEFAULT '',
    bank_beneficiary TEXT NOT NULL DEFAULT '',
    bank_name TEXT NOT NULL DEFAULT '',
    bank_address TEXT NOT NULL DEFAULT '',
    bank_account TEXT NOT NULL DEFAULT '',
    bank_swift TEXT NOT NULL DEFAULT '',
    default_warranty TEXT NOT NULL DEFAULT '',
    default_terms TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    stamp_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL DEFAULT 'Admin',
    role TEXT NOT NULL DEFAULT 'admin',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_name TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT '',
    contact_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    whatsapp TEXT NOT NULL DEFAULT '',
    tax_id TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    port_of_discharge TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    level TEXT NOT NULL DEFAULT 'B',
    source TEXT NOT NULL DEFAULT 'Alibaba',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS customer_followups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    next_action TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_cn TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Silent Generator',
    power_kva TEXT NOT NULL DEFAULT '',
    power_kw TEXT NOT NULL DEFAULT '',
    engine_brand TEXT NOT NULL DEFAULT '',
    alternator_brand TEXT NOT NULL DEFAULT '',
    voltage_freq TEXT NOT NULL DEFAULT '400/230V, 50Hz',
    unit TEXT NOT NULL DEFAULT 'SET',
    unit_price REAL NOT NULL DEFAULT 0,
    hs_code TEXT NOT NULL DEFAULT '8502110000',
    customs_elements TEXT NOT NULL DEFAULT '',
    packing_type TEXT NOT NULL DEFAULT 'Plywood Case',
    dimension_mm TEXT NOT NULL DEFAULT '',
    cbm REAL NOT NULL DEFAULT 0,
    net_weight REAL NOT NULL DEFAULT 0,
    gross_weight REAL NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL DEFAULT '',
    specs TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_no TEXT NOT NULL UNIQUE,
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    buyer_company TEXT NOT NULL DEFAULT '',
    buyer_contact TEXT NOT NULL DEFAULT '',
    buyer_email TEXT NOT NULL DEFAULT '',
    buyer_phone TEXT NOT NULL DEFAULT '',
    buyer_address TEXT NOT NULL DEFAULT '',
    buyer_country TEXT NOT NULL DEFAULT '',
    buyer_tax_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'quoted',
    incoterm TEXT NOT NULL DEFAULT 'FOB',
    currency TEXT NOT NULL DEFAULT 'USD',
    port_of_loading TEXT NOT NULL DEFAULT 'Shanghai, China',
    port_of_discharge TEXT NOT NULL DEFAULT '',
    transport_mode TEXT NOT NULL DEFAULT 'By Sea',
    payment_terms TEXT NOT NULL DEFAULT '50% T/T deposit in advance, 50% balance before shipment',
    delivery_time TEXT NOT NULL DEFAULT '7-15 days after receiving 50% deposit',
    validity_days INTEGER NOT NULL DEFAULT 30,
    shipping_marks TEXT NOT NULL DEFAULT 'N/M',
    bl_no TEXT NOT NULL DEFAULT '',
    vessel_voyage TEXT NOT NULL DEFAULT '',
    etd TEXT NOT NULL DEFAULT '',
    eta TEXT NOT NULL DEFAULT '',
    freight_cost REAL NOT NULL DEFAULT 0,
    insurance_cost REAL NOT NULL DEFAULT 0,
    discount REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    deposit_paid REAL NOT NULL DEFAULT 0,
    balance_paid REAL NOT NULL DEFAULT 0,
    theme_id TEXT NOT NULL DEFAULT 'classic-blue',
    doc_lang TEXT NOT NULL DEFAULT 'en',
    contract_template TEXT NOT NULL DEFAULT 'full-en',
    contract_clauses TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    sku TEXT NOT NULL DEFAULT '',
    name_en TEXT NOT NULL DEFAULT '',
    name_cn TEXT NOT NULL DEFAULT '',
    specs TEXT NOT NULL DEFAULT '',
    hs_code TEXT NOT NULL DEFAULT '',
    customs_elements TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'SET',
    unit_price REAL NOT NULL DEFAULT 0,
    amount REAL NOT NULL DEFAULT 0,
    packing_type TEXT NOT NULL DEFAULT 'Plywood Case',
    packages INTEGER NOT NULL DEFAULT 1,
    cbm_unit REAL NOT NULL DEFAULT 0,
    nw_unit REAL NOT NULL DEFAULT 0,
    gw_unit REAL NOT NULL DEFAULT 0,
    cost_cny REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS order_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    pay_type TEXT NOT NULL DEFAULT 'deposit',
    pay_date TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    amount REAL NOT NULL DEFAULT 0,
    exchange_rate REAL NOT NULL DEFAULT 7.25,
    bank_fee REAL NOT NULL DEFAULT 0,
    reference_no TEXT NOT NULL DEFAULT '',
    receipt_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS order_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    category TEXT NOT NULL DEFAULT 'Other',
    file_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    file_size INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS kb_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL DEFAULT '',
    stored_name TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    file_size INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'other',
    visibility TEXT NOT NULL DEFAULT 'internal',
    tags TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    content_text TEXT NOT NULL DEFAULT '',
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_kb_documents_category ON kb_documents(category);
  CREATE INDEX IF NOT EXISTS idx_kb_documents_visibility ON kb_documents(visibility);

  CREATE TABLE IF NOT EXISTS site_sync_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    direction TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ok',
    summary TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS alternator_pricing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id TEXT NOT NULL,
    power_tier TEXT NOT NULL,
    delta_cny REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(brand_id, power_tier)
  );

  CREATE TABLE IF NOT EXISTS lead_prospects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dedup_key TEXT NOT NULL UNIQUE,
    company_name TEXT NOT NULL,
    country_code TEXT NOT NULL DEFAULT 'GH',
    country_name TEXT NOT NULL DEFAULT 'Ghana',
    city TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    domain TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    whatsapp TEXT NOT NULL DEFAULT '',
    emails TEXT NOT NULL DEFAULT '',
    brands_detected TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    rating REAL NOT NULL DEFAULT 0,
    review_count INTEGER NOT NULL DEFAULT 0,
    source_type TEXT NOT NULL DEFAULT 'maps',
    source_query TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    snippet TEXT NOT NULL DEFAULT '',
    quality_grade TEXT NOT NULL DEFAULT 'B',
    quality_score INTEGER NOT NULL DEFAULT 0,
    enrich_status TEXT NOT NULL DEFAULT 'pending',
    outreach_status TEXT NOT NULL DEFAULT 'new',
    contacted_at TEXT NOT NULL DEFAULT '',
    crm_customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    notes TEXT NOT NULL DEFAULT '',
    owner_id INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_lead_prospects_country ON lead_prospects(country_code, quality_score DESC);
  CREATE INDEX IF NOT EXISTS idx_lead_prospects_status ON lead_prospects(outreach_status);

  CREATE TABLE IF NOT EXISTS lead_search_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_code TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    query TEXT NOT NULL,
    engine TEXT NOT NULL DEFAULT 'both',
    credits_used INTEGER NOT NULL DEFAULT 0,
    raw_count INTEGER NOT NULL DEFAULT 0,
    saved_count INTEGER NOT NULL DEFAULT 0,
    user_id INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_sales_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 1,
    persona_name TEXT NOT NULL DEFAULT 'Leo',
    provider TEXT NOT NULL DEFAULT 'deepseek',
    api_base TEXT NOT NULL DEFAULT 'https://api.deepseek.com/v1',
    model_name TEXT NOT NULL DEFAULT 'deepseek-chat',
    api_key TEXT NOT NULL DEFAULT '',
    daily_limit INTEGER NOT NULL DEFAULT 300,
    max_turns_per_session INTEGER NOT NULL DEFAULT 25,
    custom_prompt TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS ai_sales_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key TEXT NOT NULL UNIQUE,
    channel TEXT NOT NULL DEFAULT 'web_chat',
    status TEXT NOT NULL DEFAULT 'active',
    visitor_ip TEXT NOT NULL DEFAULT '',
    visitor_lang TEXT NOT NULL DEFAULT 'en',
    source_page TEXT NOT NULL DEFAULT '/',
    buyer_name TEXT NOT NULL DEFAULT '',
    buyer_company TEXT NOT NULL DEFAULT '',
    buyer_email TEXT NOT NULL DEFAULT '',
    buyer_whatsapp TEXT NOT NULL DEFAULT '',
    buyer_country TEXT NOT NULL DEFAULT '',
    intent_score INTEGER NOT NULL DEFAULT 0,
    is_spam INTEGER NOT NULL DEFAULT 0,
    spam_reason TEXT NOT NULL DEFAULT '',
    slots_json TEXT NOT NULL DEFAULT '{}',
    matched_skus_json TEXT NOT NULL DEFAULT '[]',
    ai_summary_zh TEXT NOT NULL DEFAULT '',
    ai_next_action_zh TEXT NOT NULL DEFAULT '',
    background_check_zh TEXT NOT NULL DEFAULT '',
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    turn_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_ai_sales_sessions_status ON ai_sales_sessions(status, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_ai_sales_sessions_updated ON ai_sales_sessions(updated_at DESC);

  CREATE TABLE IF NOT EXISTS ai_sales_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES ai_sales_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user',
    content TEXT NOT NULL DEFAULT '',
    content_zh TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_ai_sales_messages_session ON ai_sales_messages(session_id, id ASC);

  CREATE TABLE IF NOT EXISTS email_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 1,
    provider TEXT NOT NULL DEFAULT 'gmail',
    from_name TEXT NOT NULL DEFAULT 'Leo | Dinggang Power',
    from_email TEXT NOT NULL DEFAULT 'dinggang4500@gmail.com',
    reply_to TEXT NOT NULL DEFAULT 'dinggang4500@gmail.com',
    bcc_self INTEGER NOT NULL DEFAULT 0,
    gmail_user TEXT NOT NULL DEFAULT 'dinggang4500@gmail.com',
    gmail_app_password TEXT NOT NULL DEFAULT '',
    resend_api_key TEXT NOT NULL DEFAULT '',
    brevo_api_key TEXT NOT NULL DEFAULT '',
    smtp_host TEXT NOT NULL DEFAULT 'smtp.qiye.aliyun.com',
    smtp_port INTEGER NOT NULL DEFAULT 465,
    smtp_user TEXT NOT NULL DEFAULT '',
    smtp_pass TEXT NOT NULL DEFAULT '',
    smtp_use_relay INTEGER NOT NULL DEFAULT 0,
    daily_limit INTEGER NOT NULL DEFAULT 35,
    min_interval_sec INTEGER NOT NULL DEFAULT 15,
    signature_text TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS email_send_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL DEFAULT 'gmail',
    from_email TEXT NOT NULL DEFAULT '',
    to_emails TEXT NOT NULL DEFAULT '',
    cc_emails TEXT NOT NULL DEFAULT '',
    reply_to TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    body_text TEXT NOT NULL DEFAULT '',
    attachments_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'sent',
    message_id TEXT NOT NULL DEFAULT '',
    error_message TEXT NOT NULL DEFAULT '',
    lead_id INTEGER REFERENCES lead_prospects(id) ON DELETE SET NULL,
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    user_id INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_email_logs_created ON email_send_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_email_logs_lead ON email_send_logs(lead_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS email_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'intro',
    lang TEXT NOT NULL DEFAULT 'en',
    target_countries TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_email_tpl_default ON email_templates(is_default DESC, id ASC);

  CREATE TABLE IF NOT EXISTS email_scheduler_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    warmup_enabled INTEGER NOT NULL DEFAULT 1,
    warmup_start_date TEXT NOT NULL DEFAULT '',
    warmup_day1_limit INTEGER NOT NULL DEFAULT 15,
    warmup_day8_limit INTEGER NOT NULL DEFAULT 25,
    daily_cap INTEGER NOT NULL DEFAULT 30,
    min_interval_min INTEGER NOT NULL DEFAULT 3,
    max_interval_min INTEGER NOT NULL DEFAULT 8,
    workdays_only INTEGER NOT NULL DEFAULT 1,
    local_start_hhmm TEXT NOT NULL DEFAULT '08:30',
    local_end_hhmm TEXT NOT NULL DEFAULT '11:30',
    target_countries TEXT NOT NULL DEFAULT 'GH,NG,CI,TG,BJ,CM',
    allowed_priorities TEXT NOT NULL DEFAULT 'S-高优目标,A-常规开发',
    skip_official_oem INTEGER NOT NULL DEFAULT 1,
    followup_enabled INTEGER NOT NULL DEFAULT 1,
    followup_delay_days INTEGER NOT NULL DEFAULT 5,
    followup_max_times INTEGER NOT NULL DEFAULT 1,
    imap_sync_enabled INTEGER NOT NULL DEFAULT 1,
    imap_sync_interval_min INTEGER NOT NULL DEFAULT 15,
    next_send_at TEXT NOT NULL DEFAULT '',
    last_run_at TEXT NOT NULL DEFAULT '',
    last_imap_sync_at TEXT NOT NULL DEFAULT '',
    last_status_note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS email_replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imap_uid TEXT NOT NULL DEFAULT '',
    message_id TEXT NOT NULL UNIQUE,
    in_reply_to TEXT NOT NULL DEFAULT '',
    from_name TEXT NOT NULL DEFAULT '',
    from_email TEXT NOT NULL DEFAULT '',
    to_emails TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    body_text TEXT NOT NULL DEFAULT '',
    received_at TEXT NOT NULL DEFAULT '',
    reply_type TEXT NOT NULL DEFAULT 'reply',
    bounced_email TEXT NOT NULL DEFAULT '',
    lead_id INTEGER REFERENCES lead_prospects(id) ON DELETE SET NULL,
    send_log_id INTEGER REFERENCES email_send_logs(id) ON DELETE SET NULL,
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    handled_status TEXT NOT NULL DEFAULT 'unread',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_email_replies_received ON email_replies(received_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_email_replies_lead ON email_replies(lead_id, id DESC);
`);

try {
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS kb_fts USING fts5(
      title,
      file_name,
      tags,
      summary,
      content_text,
      content='kb_documents',
      content_rowid='id'
    );
    CREATE TRIGGER IF NOT EXISTS kb_documents_ai AFTER INSERT ON kb_documents BEGIN
      INSERT INTO kb_fts(rowid, title, file_name, tags, summary, content_text)
      VALUES (new.id, new.title, new.file_name, new.tags, new.summary, new.content_text);
    END;
    CREATE TRIGGER IF NOT EXISTS kb_documents_ad AFTER DELETE ON kb_documents BEGIN
      INSERT INTO kb_fts(kb_fts, rowid, title, file_name, tags, summary, content_text)
      VALUES ('delete', old.id, old.title, old.file_name, old.tags, old.summary, old.content_text);
    END;
    CREATE TRIGGER IF NOT EXISTS kb_documents_au AFTER UPDATE ON kb_documents BEGIN
      INSERT INTO kb_fts(kb_fts, rowid, title, file_name, tags, summary, content_text)
      VALUES ('delete', old.id, old.title, old.file_name, old.tags, old.summary, old.content_text);
      INSERT INTO kb_fts(rowid, title, file_name, tags, summary, content_text)
      VALUES (new.id, new.title, new.file_name, new.tags, new.summary, new.content_text);
    END;
  `);
} catch (err) {
  console.warn('[KB] FTS5 unavailable, falling back to LIKE search:', err);
}

function ensureColumn(table: string, col: string, ddl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
  }
}

export function seedInitialData() {
  // Safe migrations for existing SQLite databases
  ensureColumn('orders', 'contract_template', "TEXT NOT NULL DEFAULT 'standard-tt'");
  ensureColumn('orders', 'contract_clauses', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('orders', 'exchange_rate', 'REAL NOT NULL DEFAULT 7.25');
  ensureColumn('orders', 'domestic_cost_cny', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('orders', 'fee_breakdown_json', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('orders', 'rebate_rate', 'REAL NOT NULL DEFAULT 13');
  ensureColumn('orders', 'owner_id', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('order_items', 'cost_cny', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('order_items', 'config_json', "TEXT NOT NULL DEFAULT ''");

  ensureColumn('products', 'cost_cny', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('products', 'rebate_rate', 'REAL NOT NULL DEFAULT 13');
  ensureColumn('products', 'publish_to_site', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('products', 'power_tier', "TEXT NOT NULL DEFAULT 'standard_80'");
  ensureColumn('products', 'markup_pct', 'REAL NOT NULL DEFAULT 18');
  ensureColumn('products', 'fx_rate_used', 'REAL NOT NULL DEFAULT 6.7017');

  ensureColumn('customers', 'owner_id', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'admin'");
  ensureColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('company_profile', 'stamp_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('company_profile', 'show_logo', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('company_profile', 'default_markup_pct', 'REAL');
  ensureColumn('company_profile', 'serper_api_key', "TEXT NOT NULL DEFAULT ''");

  // Smart lead tagging, primary email selection & reply/follow-up tracking
  ensureColumn('lead_prospects', 'tags', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lead_prospects', 'primary_email', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lead_prospects', 'auto_send_excluded', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('lead_prospects', 'exclude_reason', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lead_prospects', 'last_reply_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lead_prospects', 'followup_count', 'INTEGER NOT NULL DEFAULT 0');

  // Rich email analytics & language routing metadata
  ensureColumn('email_send_logs', 'template_id', 'INTEGER');
  ensureColumn('email_send_logs', 'country_code', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('email_send_logs', 'lead_tags', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('email_send_logs', 'send_mode', "TEXT NOT NULL DEFAULT 'manual'");
  ensureColumn('email_send_logs', 'replied_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('email_send_logs', 'bounced_at', "TEXT NOT NULL DEFAULT ''");

  ensureColumn('email_templates', 'lang', "TEXT NOT NULL DEFAULT 'en'");
  ensureColumn('email_templates', 'target_countries', "TEXT NOT NULL DEFAULT ''");

  // Backfill system default_markup_pct from active products (mode) if not yet recorded
  try {
    const cpMarkup = db.prepare('SELECT default_markup_pct FROM company_profile WHERE id = 1').get() as
      | { default_markup_pct?: number | null }
      | undefined;
    if (cpMarkup && (cpMarkup.default_markup_pct === null || cpMarkup.default_markup_pct === undefined)) {
      const modeRow = db
        .prepare(`
          SELECT markup_pct, COUNT(*) as cnt
          FROM products
          WHERE cost_cny > 0 AND markup_pct IS NOT NULL
          GROUP BY markup_pct
          ORDER BY cnt DESC, markup_pct ASC
          LIMIT 1
        `)
        .get() as { markup_pct?: number } | undefined;
      const initMarkup =
        modeRow && modeRow.markup_pct !== undefined && Number.isFinite(Number(modeRow.markup_pct))
          ? Number(modeRow.markup_pct)
          : 18;
      db.prepare('UPDATE company_profile SET default_markup_pct = ? WHERE id = 1').run(initMarkup);
    }
  } catch {
    // ignore if table not yet seeded
  }

  // Backfill demo cost_cny for initial generator products if still 0
  const demoCosts: Record<string, number> = {
    'PM-30S': 24500,
    'PM-50SC': 42000,
    'PM-100SP': 78000,
    'PM-250SC': 132000,
    'ACC-ATS100': 2100,
    'ACC-SPKIT': 850,
  };
  for (const [sku, cost] of Object.entries(demoCosts)) {
    db.prepare('UPDATE products SET cost_cny = ? WHERE sku = ? AND cost_cny = 0').run(cost, sku);
    db.prepare('UPDATE order_items SET cost_cny = ? WHERE sku = ? AND cost_cny = 0').run(cost, sku);
  }

  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const defaultPwd = process.env.DEFAULT_ADMIN_PASSWORD || 'GenTrade@2026';
    db.prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)').run(
      'admin',
      hashPassword(defaultPwd),
      '管理员'
    );
  }

  const companyExists = db.prepare('SELECT id, name_en, name_cn, logo_url, address_cn FROM company_profile WHERE id = 1').get() as any;
  if (!companyExists) {
    db.prepare(`
      INSERT INTO company_profile (
        id, name_en, name_cn, address_en, address_cn, contact_name, phone, email, website,
        tax_id, customs_code, bank_beneficiary, bank_name, bank_address, bank_account, bank_swift,
        default_warranty, default_terms, logo_url
      ) VALUES (
        1,
        'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.',
        '成都鼎钢卓越科技有限公司',
        'Chengdu, Sichuan Province, China',
        '中国四川省成都市',
        'Sales Director',
        '+86 17711023885',
        'dinggang4500@gmail.com',
        'https://www.dinggangpower.com',
        '91510100MA1XXXXXX8',
        '5101960088',
        'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.',
        'BANK OF CHINA CHENGDU BRANCH',
        'Chengdu, Sichuan, China',
        '5123 7890 1234 5678',
        'BKCHCNBJ570',
        '12 months from commissioning, 18 months from B/L date, or 1,000 running hours (whichever occurs first) against manufacturing defects.',
        '1. Standard export plywood case / shrink film packing.\n2. All units 100% load-bank tested (0%, 25%, 50%, 75%, 100%, 110%) before shipment.\n3. Standard accessories: Operation manual, wiring diagram, tool kit, maintenance-free battery.',
        './company-logo.jpg'
      )
    `).run();
  } else {
    db.prepare(`
      UPDATE company_profile SET
        name_en = CASE
          WHEN name_en IN ('POWERMAX GENERATOR EXPORT CO., LTD.', 'DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.')
          THEN 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.' ELSE name_en END,
        name_cn = CASE
          WHEN name_cn IN ('帕沃迈克斯发电机出口有限公司', '鼎钢卓越有限公司')
          THEN '成都鼎钢卓越科技有限公司' ELSE name_cn END,
        bank_beneficiary = CASE
          WHEN bank_beneficiary IN ('POWERMAX GENERATOR EXPORT CO., LTD.', 'DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.')
          THEN 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.' ELSE bank_beneficiary END,
        address_en = CASE
          WHEN address_en LIKE '%Taizhou%' OR address_en = 'No. 88 Industrial Park Avenue, High-Tech Zone, China'
          THEN 'Chengdu, Sichuan Province, China' ELSE address_en END,
        address_cn = CASE
          WHEN address_cn LIKE '%泰州%' OR address_cn = '中国高新技术产业开发区工业园大道88号'
          THEN '中国四川省成都市' ELSE address_cn END,
        bank_name = CASE
          WHEN bank_name LIKE '%TAIZHOU%' OR bank_name = 'BANK OF CHINA'
          THEN 'BANK OF CHINA CHENGDU BRANCH' ELSE bank_name END,
        bank_address = CASE
          WHEN bank_address LIKE '%Taizhou%' OR bank_address = 'China Branch'
          THEN 'Chengdu, Sichuan, China' ELSE bank_address END,
        phone = CASE
          WHEN phone = '+86-138-0000-8888' THEN '+86 17711023885' ELSE phone END,
        email = CASE
          WHEN email IN ('sales@powermax-gen.com', 'sales@dinggang-power.com') THEN 'dinggang4500@gmail.com' ELSE email END,
        website = CASE
          WHEN website IN ('www.powermax-gen.com', 'www.dinggang-power.com') THEN 'https://www.dinggangpower.com' ELSE website END,
        logo_url = CASE WHEN logo_url IN ('', '/company-logo.jpg') THEN './company-logo.jpg' ELSE logo_url END
      WHERE id = 1
    `).run();
  }

  const emailCfgExists = db.prepare('SELECT id FROM email_config WHERE id = 1').get();
  if (!emailCfgExists) {
    db.prepare(`
      INSERT INTO email_config (
        id, enabled, provider, from_name, from_email, reply_to, gmail_user, daily_limit, min_interval_sec
      ) VALUES (
        1, 1, 'gmail', 'Leo | Dinggang Power', 'dinggang4500@gmail.com', 'dinggang4500@gmail.com',
        'dinggang4500@gmail.com', 35, 15
      )
    `).run();
  }

  const schedExists = db.prepare('SELECT id FROM email_scheduler_config WHERE id = 1').get();
  if (!schedExists) {
    db.prepare(`
      INSERT INTO email_scheduler_config (
        id, enabled, warmup_enabled, warmup_day1_limit, warmup_day8_limit, daily_cap,
        min_interval_min, max_interval_min, workdays_only, local_start_hhmm, local_end_hhmm,
        target_countries, allowed_priorities, skip_official_oem,
        followup_enabled, followup_delay_days, followup_max_times,
        imap_sync_enabled, imap_sync_interval_min
      ) VALUES (
        1, 0, 1, 15, 25, 30,
        3, 8, 1, '08:30', '11:30',
        'GH,NG,CI,TG,BJ,CM', 'S-高优目标,A-常规开发', 1,
        1, 5, 1,
        1, 15
      )
    `).run();
  }

}

seedInitialData();
