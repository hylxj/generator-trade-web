import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
export const uploadsDir = path.join(dataDir, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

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
    payment_terms TEXT NOT NULL DEFAULT '30% T/T deposit in advance, 70% balance before shipment',
    delivery_time TEXT NOT NULL DEFAULT '25 days after receiving deposit',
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
`);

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
  ensureColumn('orders', 'rebate_rate', 'REAL NOT NULL DEFAULT 13');
  ensureColumn('orders', 'owner_id', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('order_items', 'cost_cny', 'REAL NOT NULL DEFAULT 0');

  ensureColumn('products', 'cost_cny', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('products', 'rebate_rate', 'REAL NOT NULL DEFAULT 13');

  ensureColumn('customers', 'owner_id', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'admin'");
  ensureColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');

  ensureColumn('company_profile', 'stamp_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('company_profile', 'show_logo', 'INTEGER NOT NULL DEFAULT 1');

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
        '+86-138-0000-8888',
        'sales@dinggang-power.com',
        'www.dinggang-power.com',
        '91510100MA1XXXXXX8',
        '5101960088',
        'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.',
        'BANK OF CHINA CHENGDU BRANCH',
        'Chengdu, Sichuan, China',
        '5123 7890 1234 5678',
        'BKCHCNBJ570',
        '12 months from commissioning, 18 months from B/L date, or 1,000 running hours (whichever occurs first) against manufacturing defects.',
        '1. Standard export plywood case / shrink film packing.\n2. All units 100% load-bank tested (0%, 25%, 50%, 75%, 100%, 110%) before shipment.\n3. Standard accessories: Operation manual, wiring diagram, tool kit, maintenance-free battery.',
        '/company-logo.jpg'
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
        email = CASE
          WHEN email = 'sales@powermax-gen.com' THEN 'sales@dinggang-power.com' ELSE email END,
        website = CASE
          WHEN website = 'www.powermax-gen.com' THEN 'www.dinggang-power.com' ELSE website END,
        logo_url = CASE WHEN logo_url = '' THEN '/company-logo.jpg' ELSE logo_url END
      WHERE id = 1
    `).run();
  }

  const custCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  if (custCount === 0) {
    const insertCust = db.prepare(`
      INSERT INTO customers (
        company_name, country, contact_name, email, phone, whatsapp, tax_id,
        address, port_of_discharge, currency, level, source, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const c1 = insertCust.run(
      'Global Power Solutions Pte. Ltd.',
      'Singapore',
      'Marcus Tan',
      'marcus.tan@globalpower.sg',
      '+65-6789-2211',
      '+65-9123-4567',
      '201912345K',
      '25 Tuas South Street 3, Singapore 638025',
      'Singapore',
      'USD',
      'VIP',
      'Exhibition',
      '长期采购 50-250kVA 康明斯/帕金斯静音发电机，要求出厂满载测试视频。'
    ).lastInsertRowid;

    const c2 = insertCust.run(
      'AfriTech Energy & Engineering Ltd.',
      'Nigeria',
      'Chinedu Okafor',
      'c.okafor@afritechenergy.ng',
      '+234-803-555-0192',
      '+234-803-555-0192',
      'NG-TIN-8841209',
      'Plot 14, Ikeja Industrial Estate, Lagos, Nigeria',
      'Lagos (Apapa), Nigeria',
      'USD',
      'A',
      'Alibaba',
      '重点需求 30-100kVA 静音型 + ATS 双电源柜，注重 20GP 拼装数量。'
    ).lastInsertRowid;

    insertCust.run(
      'Andes Minería y Energía SpA',
      'Chile',
      'Carlos Mendoza',
      'cmendoza@andesenergia.cl',
      '+56-2-2481-9900',
      '+56-9-8765-4321',
      '76.543.210-K',
      'Av. Apoquindo 4500, Las Condes, Santiago, Chile',
      'San Antonio, Chile',
      'USD',
      'A',
      'Google',
      '矿山项目需要 60Hz 440V 高原型柴油发电机，偏好西班牙语单据。'
    );

    const insertFollowup = db.prepare(`
      INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)
    `);
    insertFollowup.run(c1, '已发送 50kVA 和 100kVA 康明斯静音型最新 FOB 上海报价单，客户反馈价格可接受。', '确认 30% 定金水单后安排工厂排产');
    insertFollowup.run(c2, '客户询问 20GP 集装箱最多可装几台 30kVA 静音发电机，已核算可装 4 台 + 2 套 ATS。', '周五跟进 PI 签字回传');
  }

  const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (prodCount === 0) {
    const insertProd = db.prepare(`
      INSERT INTO products (
        sku, name_en, name_cn, category, power_kva, power_kw, engine_brand, alternator_brand,
        voltage_freq, unit, unit_price, hs_code, customs_elements, packing_type,
        dimension_mm, cbm, net_weight, gross_weight, specs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProd.run(
      'PM-30S', '30kVA Silent Diesel Generator Set', '30kVA 静音柴油发电机组', 'Silent Generator',
      '30kVA', '24kW', 'Yuchai YC4D60-D21', 'Stamford Copy (Brushless)', '400/230V, 50Hz',
      'SET', 4650, '8502110000', '4|3|柴油发电用|30kVA|无品牌|PM-30S', 'Shrink Film + Steel Base',
      '2100x950x1200', 2.4, 880, 930, 'Prime 30kVA/24kW, Standby 33kVA, DeepSea DSE6120 Controller, 8h Base Fuel Tank, Noise ≤68dB@7m'
    );

    insertProd.run(
      'PM-50SC', '50kVA Cummins Silent Diesel Generator Set', '50kVA 康明斯静音柴油发电机组', 'Silent Generator',
      '50kVA', '40kW', 'Cummins 4BTA3.9-G2', 'Stamford UCI224D', '400/230V, 50Hz',
      'SET', 7850, '8502110000', '4|3|柴油发电用|50kVA|CUMMINS|PM-50SC', 'Plywood Case',
      '2350x1050x1350', 3.33, 1180, 1260, 'Prime 50kVA/40kW, Standby 55kVA, Cummins 4BTA3.9-G2 + Stamford, DSE6120, 120L Tank'
    );

    insertProd.run(
      'PM-100SP', '100kVA Perkins Silent Diesel Generator Set', '100kVA 帕金斯静音柴油发电机组', 'Silent Generator',
      '100kVA', '80kW', 'Perkins 1104C-44TAG2', 'Stamford UCI274C', '400/230V, 50Hz',
      'SET', 14200, '8502120000', '4|3|柴油发电用|100kVA|PERKINS|PM-100SP', 'Plywood Case',
      '2800x1150x1650', 5.31, 1650, 1780, 'Prime 100kVA/80kW, Standby 110kVA, Perkins 1104C + Stamford, DSE7320, 220L Base Tank'
    );

    insertProd.run(
      'PM-250SC', '250kVA Cummins Silent Diesel Generator Set', '250kVA 康明斯静音柴油发电机组', 'Silent Generator',
      '250kVA', '200kW', 'Cummins 6LTAA8.9-G2', 'Stamford UCDI274K', '400/230V, 50Hz',
      'SET', 23900, '8502120000', '4|3|柴油发电用|250kVA|CUMMINS|PM-250SC', 'Steel Frame + Waterproof Film',
      '3600x1400x2050', 10.33, 2850, 2980, 'Prime 250kVA/200kW, Standby 275kVA, 6LTAA8.9-G2 + Stamford, DeepSea DSE7320, MCCB 400A'
    );

    insertProd.run(
      'ACC-ATS100', '100A Automatic Transfer Switch (ATS) Cabinet', '100A 双电源自动切换柜 (ATS)', 'Accessory',
      '-', '-', '-', '-', '400/230V, 50/60Hz',
      'SET', 420, '8537109090', '4|3|发电机市电自动切换|400V|无品牌|ATS-100A', 'Plywood Case',
      '600x500x300', 0.09, 28, 35, '4P 100A Motorized Changeover Switch, Wall-mounted IP54 Steel Cabinet, SmartGen HAT560N'
    );

    insertProd.run(
      'ACC-SPKIT', '2000-Hour Maintenance Spare Parts Kit', '2000小时易损件保养包', 'Accessory',
      '-', '-', '-', '-', '-',
      'KIT', 180, '8421230000', '4|3|柴油机滤清保养用|无型号|无品牌|SPKIT', 'Carton Box',
      '450x350x300', 0.05, 12, 14, 'Includes Fuel Filter x4, Oil Filter x4, Air Filter x2, Fan Belt x2'
    );
  }

  const orderCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  if (orderCount === 0) {
    const o1 = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, bl_no, vessel_voyage, etd, eta,
        freight_cost, insurance_cost, discount, total_amount, deposit_paid, balance_paid,
        theme_id, doc_lang, notes
      ) VALUES (
        'GT-20261209-001', 1, 'Global Power Solutions Pte. Ltd.', 'Marcus Tan',
        'marcus.tan@globalpower.sg', '+65-6789-2211',
        '25 Tuas South Street 3, Singapore 638025', 'Singapore', '201912345K',
        'in_production', 'FOB', 'USD', 'Shanghai, China', 'Singapore', 'By Sea',
        '30% T/T deposit in advance, 70% balance against copy of B/L',
        '25 days after receiving 30% deposit', 30,
        'GPS / SINGAPORE\nC/NO. 1-4\nMADE IN CHINA', 'COSU6391827410', 'COSCO SHIPPING STAR V.042S',
        '2026-12-28', '2027-01-05', 0, 0, 200, 30740, 9222, 0,
        'classic-blue', 'en', 'Include full load-bank test report and CE certificate.'
      )
    `).run().lastInsertRowid;

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, sku, name_en, name_cn, specs, hs_code, customs_elements,
        quantity, unit, unit_price, amount, packing_type, packages, cbm_unit, nw_unit, gw_unit, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertItem.run(
      o1, 2, 'PM-50SC', '50kVA Cummins Silent Diesel Generator Set', '50kVA 康明斯静音柴油发电机组',
      'Prime 50kVA/40kW, Cummins 4BTA3.9-G2 + Stamford, 400/230V 50Hz, DSE6120',
      '8502110000', '4|3|柴油发电用|50kVA|CUMMINS|PM-50SC',
      2, 'SET', 7850, 15700, 'Plywood Case', 2, 3.33, 1180, 1260, 1
    );
    insertItem.run(
      o1, 3, 'PM-100SP', '100kVA Perkins Silent Diesel Generator Set', '100kVA 帕金斯静音柴油发电机组',
      'Prime 100kVA/80kW, Perkins 1104C-44TAG2 + Stamford, 400/230V 50Hz, DSE7320',
      '8502120000', '4|3|柴油发电用|100kVA|PERKINS|PM-100SP',
      1, 'SET', 14200, 14200, 'Plywood Case', 1, 5.31, 1650, 1780, 2
    );
    insertItem.run(
      o1, 5, 'ACC-ATS100', '100A Automatic Transfer Switch (ATS) Cabinet', '100A 双电源自动切换柜 (ATS)',
      '4P 100A Motorized Changeover Switch, IP54, SmartGen HAT560N',
      '8537109090', '4|3|发电机市电自动切换|400V|无品牌|ATS-100A',
      2, 'SET', 420, 840, 'Plywood Case', 1, 0.09, 28, 35, 3
    );
    insertItem.run(
      o1, 6, 'ACC-SPKIT', '2000-Hour Maintenance Spare Parts Kit', '2000小时易损件保养包',
      'Fuel Filter x4, Oil Filter x4, Air Filter x2, Fan Belt x2',
      '8421230000', '4|3|柴油机滤清保养用|无型号|无品牌|SPKIT',
      1, 'KIT', 200, 200, 'Carton Box', 1, 0.05, 12, 14, 4
    );

    const o2 = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, freight_cost, insurance_cost, discount,
        total_amount, deposit_paid, balance_paid, theme_id, doc_lang, notes
      ) VALUES (
        'GT-20261208-002', 2, 'AfriTech Energy & Engineering Ltd.', 'Chinedu Okafor',
        'c.okafor@afritechenergy.ng', '+234-803-555-0192',
        'Plot 14, Ikeja Industrial Estate, Lagos, Nigeria', 'Nigeria', 'NG-TIN-8841209',
        'quoted', 'CIF', 'USD', 'Ningbo, China', 'Lagos (Apapa), Nigeria', 'By Sea',
        '30% T/T deposit, 70% before shipment', '20 days after deposit', 15,
        'AFRITECH / LAGOS\nMADE IN CHINA', 2450, 180, 0,
        22070, 0, 0, 'emerald-green', 'en', 'CIF Lagos including 1x20GP ocean freight and marine insurance.'
      )
    `).run().lastInsertRowid;

    insertItem.run(
      o2, 1, 'PM-30S', '30kVA Silent Diesel Generator Set', '30kVA 静音柴油发电机组',
      'Prime 30kVA/24kW, Yuchai YC4D60-D21, 400/230V 50Hz, DSE6120',
      '8502110000', '4|3|柴油发电用|30kVA|无品牌|PM-30S',
      4, 'SET', 4650, 18600, 'Shrink Film + Steel Base', 4, 2.4, 880, 930, 1
    );
    insertItem.run(
      o2, 5, 'ACC-ATS100', '100A Automatic Transfer Switch (ATS) Cabinet', '100A 双电源自动切换柜 (ATS)',
      '4P 100A Motorized Changeover Switch, IP54',
      '8537109090', '4|3|发电机市电自动切换|400V|无品牌|ATS-100A',
      2, 'SET', 420, 840, 'Plywood Case', 2, 0.09, 28, 35, 2
    );
  }
}

seedInitialData();
