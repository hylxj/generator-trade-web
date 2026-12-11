import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { db, dbPath } from './db.js';
import { hashPassword, signToken, verifyPassword, verifyToken, type TokenPayload } from './auth.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

const app = express();
const PORT = Number(process.env.PORT || 8602);
const HOST = process.env.HOST || '127.0.0.1';

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check (public)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Login (public)
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT id, username, password_hash, display_name FROM users WHERE username = ?').get(String(username || '').trim()) as any;
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  const token = signToken(user);
  res.json({
    token,
    user: { id: user.id, username: user.username, display_name: user.display_name },
  });
});

// Auth guard for all remaining /api/* endpoints
app.use('/api', (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const payload = verifyToken(bearer || queryToken);
  if (!payload) {
    return res.status(401).json({ error: '未登录或登录已过期，请重新登录' });
  }
  req.user = payload;
  next();
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', (req, res) => {
  const { old_password, new_password } = req.body || {};
  if (!new_password || String(new_password).length < 6) {
    return res.status(400).json({ error: '新密码长度不能少于 6 位' });
  }
  const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user!.uid) as any;
  if (!user || !verifyPassword(String(old_password || ''), user.password_hash)) {
    return res.status(400).json({ error: '原密码不正确' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(new_password)), user.id);
  res.json({ ok: true });
});

// Database backup (.db binary & readable .json)
app.get('/api/system/backup', (_req, res) => {
  try {
    db.exec('PRAGMA wal_checkpoint(FULL)');
  } catch {
    // ignore checkpoint warning
  }
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  res.download(dbPath, `gentrade-backup-${ts}.db`);
});

app.get('/api/system/export-json', (_req, res) => {
  const payload = {
    exported_at: new Date().toISOString(),
    company: db.prepare('SELECT * FROM company_profile WHERE id = 1').get(),
    customers: db.prepare('SELECT * FROM customers ORDER BY id ASC').all(),
    followups: db.prepare('SELECT * FROM customer_followups ORDER BY id ASC').all(),
    products: db.prepare('SELECT * FROM products ORDER BY id ASC').all(),
    orders: db.prepare('SELECT * FROM orders ORDER BY id ASC').all(),
    order_items: db.prepare('SELECT * FROM order_items ORDER BY id ASC').all(),
  };
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  res.setHeader('Content-Disposition', `attachment; filename="gentrade-data-${ts}.json"`);
  res.json(payload);
});

// Dashboard stats
app.get('/api/dashboard', (_req, res) => {
  const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  const orderStats = db.prepare(`
    SELECT
      COUNT(*) as total_orders,
      SUM(CASE WHEN status IN ('pi_confirmed','in_production','shipped') THEN 1 ELSE 0 END) as active_orders,
      COALESCE(SUM(total_amount), 0) as total_amount,
      COALESCE(SUM(deposit_paid + balance_paid), 0) as total_received,
      COALESCE(SUM(CASE WHEN status IN ('pi_confirmed','in_production','shipped') THEN (total_amount - deposit_paid - balance_paid) ELSE 0 END), 0) as pending_balance
    FROM orders
  `).get();

  const recentOrders = db.prepare(`
    SELECT * FROM orders ORDER BY updated_at DESC, id DESC LIMIT 6
  `).all();

  res.json({ customerCount, productCount, orderStats, recentOrders });
});

// Company profile
app.get('/api/company', (_req, res) => {
  const row = db.prepare('SELECT * FROM company_profile WHERE id = 1').get();
  res.json(row || {});
});

app.put('/api/company', (req, res) => {
  const b = req.body;
  db.prepare(`
    UPDATE company_profile SET
      name_en = ?, name_cn = ?, address_en = ?, address_cn = ?, contact_name = ?,
      phone = ?, email = ?, website = ?, tax_id = ?, customs_code = ?,
      bank_beneficiary = ?, bank_name = ?, bank_address = ?, bank_account = ?, bank_swift = ?,
      default_warranty = ?, default_terms = ?, logo_url = ?, stamp_url = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = 1
  `).run(
    b.name_en || '', b.name_cn || '', b.address_en || '', b.address_cn || '', b.contact_name || '',
    b.phone || '', b.email || '', b.website || '', b.tax_id || '', b.customs_code || '',
    b.bank_beneficiary || '', b.bank_name || '', b.bank_address || '', b.bank_account || '', b.bank_swift || '',
    b.default_warranty || '', b.default_terms || '', b.logo_url || '', b.stamp_url || ''
  );
  res.json(db.prepare('SELECT * FROM company_profile WHERE id = 1').get());
});

// Customers CRUD
app.get('/api/customers', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = q
    ? db.prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) as order_count,
          (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.customer_id = c.id) as total_order_amount
        FROM customers c
        WHERE c.company_name LIKE ? OR c.contact_name LIKE ? OR c.country LIKE ? OR c.email LIKE ?
        ORDER BY c.updated_at DESC, c.id DESC
      `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) as order_count,
          (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.customer_id = c.id) as total_order_amount
        FROM customers c
        ORDER BY c.updated_at DESC, c.id DESC
      `).all();
  res.json(rows);
});

app.post('/api/customers', (req, res) => {
  const b = req.body;
  const info = db.prepare(`
    INSERT INTO customers (
      company_name, country, contact_name, email, phone, whatsapp, tax_id,
      address, port_of_discharge, currency, level, source, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.company_name || '', b.country || '', b.contact_name || '', b.email || '', b.phone || '',
    b.whatsapp || '', b.tax_id || '', b.address || '', b.port_of_discharge || '',
    b.currency || 'USD', b.level || 'B', b.source || 'Alibaba', b.notes || ''
  );
  res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  db.prepare(`
    UPDATE customers SET
      company_name = ?, country = ?, contact_name = ?, email = ?, phone = ?, whatsapp = ?,
      tax_id = ?, address = ?, port_of_discharge = ?, currency = ?, level = ?, source = ?, notes = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    b.company_name || '', b.country || '', b.contact_name || '', b.email || '', b.phone || '',
    b.whatsapp || '', b.tax_id || '', b.address || '', b.port_of_discharge || '',
    b.currency || 'USD', b.level || 'B', b.source || 'Alibaba', b.notes || '', id
  );
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
});

app.delete('/api/customers/:id', (req, res) => {
  db.prepare('DELETE FROM customers WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/customers/:id/followups', (req, res) => {
  const rows = db.prepare('SELECT * FROM customer_followups WHERE customer_id = ? ORDER BY created_at DESC, id DESC').all(Number(req.params.id));
  res.json(rows);
});

app.post('/api/customers/:id/followups', (req, res) => {
  const id = Number(req.params.id);
  const { content, next_action } = req.body;
  const info = db.prepare('INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)').run(id, content || '', next_action || '');
  db.prepare("UPDATE customers SET updated_at = datetime('now', 'localtime') WHERE id = ?").run(id);
  res.status(201).json(db.prepare('SELECT * FROM customer_followups WHERE id = ?').get(info.lastInsertRowid));
});

// Products CRUD
app.get('/api/products', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = q
    ? db.prepare(`
        SELECT * FROM products
        WHERE sku LIKE ? OR name_en LIKE ? OR name_cn LIKE ? OR engine_brand LIKE ? OR power_kva LIKE ?
        ORDER BY id DESC
      `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/products', (req, res) => {
  const b = req.body;
  try {
    const info = db.prepare(`
      INSERT INTO products (
        sku, name_en, name_cn, category, power_kva, power_kw, engine_brand, alternator_brand,
        voltage_freq, unit, unit_price, hs_code, customs_elements, packing_type,
        dimension_mm, cbm, net_weight, gross_weight, image_url, specs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      b.sku || `PM-${Date.now().toString().slice(-4)}`,
      b.name_en || '', b.name_cn || '', b.category || 'Silent Generator',
      b.power_kva || '', b.power_kw || '', b.engine_brand || '', b.alternator_brand || '',
      b.voltage_freq || '400/230V, 50Hz', b.unit || 'SET', Number(b.unit_price || 0),
      b.hs_code || '8502110000', b.customs_elements || '', b.packing_type || 'Plywood Case',
      b.dimension_mm || '', Number(b.cbm || 0), Number(b.net_weight || 0), Number(b.gross_weight || 0),
      b.image_url || '', b.specs || ''
    );
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create product' });
  }
});

app.put('/api/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  try {
    db.prepare(`
      UPDATE products SET
        sku = ?, name_en = ?, name_cn = ?, category = ?, power_kva = ?, power_kw = ?,
        engine_brand = ?, alternator_brand = ?, voltage_freq = ?, unit = ?, unit_price = ?,
        hs_code = ?, customs_elements = ?, packing_type = ?, dimension_mm = ?, cbm = ?,
        net_weight = ?, gross_weight = ?, image_url = ?, specs = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      b.sku || '', b.name_en || '', b.name_cn || '', b.category || 'Silent Generator',
      b.power_kva || '', b.power_kw || '', b.engine_brand || '', b.alternator_brand || '',
      b.voltage_freq || '400/230V, 50Hz', b.unit || 'SET', Number(b.unit_price || 0),
      b.hs_code || '', b.customs_elements || '', b.packing_type || 'Plywood Case',
      b.dimension_mm || '', Number(b.cbm || 0), Number(b.net_weight || 0), Number(b.gross_weight || 0),
      b.image_url || '', b.specs || '', id
    );
    res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update product' });
  }
});

app.delete('/api/products/:id', (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Orders & Documents CRUD
function generateDocNo(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const prefix = `GT-${ymd}-`;
  const existing = db.prepare('SELECT doc_no FROM orders WHERE doc_no LIKE ? ORDER BY doc_no DESC LIMIT 1').get(`${prefix}%`) as { doc_no: string } | undefined;
  const seq = existing ? Number(existing.doc_no.split('-').pop() || '0') + 1 : 1;
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

function getOrderWithItems(id: number) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY sort_order ASC, id ASC').all(id);
  return { ...order, items };
}

function saveOrderItems(orderId: number, items: any[]) {
  db.prepare('DELETE FROM order_items WHERE order_id = ?').run(orderId);
  const stmt = db.prepare(`
    INSERT INTO order_items (
      order_id, product_id, sku, name_en, name_cn, specs, hs_code, customs_elements, image_url,
      quantity, unit, unit_price, amount, packing_type, packages, cbm_unit, nw_unit, gw_unit, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  (items || []).forEach((it, idx) => {
    const qty = Number(it.quantity || 0);
    const price = Number(it.unit_price || 0);
    const amount = Number((qty * price).toFixed(2));
    stmt.run(
      orderId,
      it.product_id ? Number(it.product_id) : null,
      it.sku || '',
      it.name_en || '',
      it.name_cn || '',
      it.specs || '',
      it.hs_code || '',
      it.customs_elements || '',
      it.image_url || '',
      qty,
      it.unit || 'SET',
      price,
      amount,
      it.packing_type || 'Plywood Case',
      Number(it.packages ?? Math.max(1, Math.ceil(qty))),
      Number(it.cbm_unit || 0),
      Number(it.nw_unit || 0),
      Number(it.gw_unit || 0),
      idx + 1
    );
  });
}

function calcTotal(items: any[], freight: number, insurance: number, discount: number): number {
  const subtotal = (items || []).reduce((acc, it) => acc + Number(it.quantity || 0) * Number(it.unit_price || 0), 0);
  return Number((subtotal + Number(freight || 0) + Number(insurance || 0) - Number(discount || 0)).toFixed(2));
}

app.get('/api/orders', (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || '').trim();
  let sql = 'SELECT * FROM orders WHERE 1=1';
  const params: any[] = [];
  if (q) {
    sql += ' AND (doc_no LIKE ? OR buyer_company LIKE ? OR buyer_country LIKE ? OR bl_no LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (status && status !== 'all') {
    sql += ' AND status = ?';
    params.push(status);
  }
  sql += ' ORDER BY updated_at DESC, id DESC';
  const rows = db.prepare(sql).all(...params) as any[];
  const itemSummaryStmt = db.prepare(`
    SELECT COUNT(*) as item_count, COALESCE(SUM(quantity), 0) as total_qty, COALESCE(SUM(cbm_unit * quantity), 0) as total_cbm
    FROM order_items WHERE order_id = ?
  `);
  const enriched = rows.map((r) => ({ ...r, ...(itemSummaryStmt.get(r.id) as any) }));
  res.json(enriched);
});

app.get('/api/orders/:id', (req, res) => {
  const data = getOrderWithItems(Number(req.params.id));
  if (!data) return res.status(404).json({ error: 'Order not found' });
  res.json(data);
});

app.post('/api/orders', (req, res) => {
  const b = req.body;
  const docNo = b.doc_no?.trim() || generateDocNo();
  const items = Array.isArray(b.items) ? b.items : [];
  const totalAmount = calcTotal(items, b.freight_cost, b.insurance_cost, b.discount);

  try {
    db.exec('BEGIN');
    const info = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, bl_no, vessel_voyage, etd, eta,
        freight_cost, insurance_cost, discount, total_amount, deposit_paid, balance_paid,
        theme_id, doc_lang, contract_template, contract_clauses, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      docNo,
      b.customer_id ? Number(b.customer_id) : null,
      b.buyer_company || '', b.buyer_contact || '', b.buyer_email || '', b.buyer_phone || '',
      b.buyer_address || '', b.buyer_country || '', b.buyer_tax_id || '',
      b.status || 'quoted', b.incoterm || 'FOB', b.currency || 'USD',
      b.port_of_loading || 'Shanghai, China', b.port_of_discharge || '',
      b.transport_mode || 'By Sea',
      b.payment_terms || '30% T/T deposit in advance, 70% balance before shipment',
      b.delivery_time || '25 days after receiving deposit',
      Number(b.validity_days || 30), b.shipping_marks || 'N/M',
      b.bl_no || '', b.vessel_voyage || '', b.etd || '', b.eta || '',
      Number(b.freight_cost || 0), Number(b.insurance_cost || 0), Number(b.discount || 0),
      totalAmount, Number(b.deposit_paid || 0), Number(b.balance_paid || 0),
      b.theme_id || 'classic-blue', b.doc_lang || 'en',
      b.contract_template || 'standard-tt', b.contract_clauses || '', b.notes || ''
    );
    const orderId = Number(info.lastInsertRowid);
    saveOrderItems(orderId, items);
    db.exec('COMMIT');
    res.status(201).json(getOrderWithItems(orderId));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to create order' });
  }
});

app.put('/api/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const items = Array.isArray(b.items) ? b.items : [];
  const totalAmount = calcTotal(items, b.freight_cost, b.insurance_cost, b.discount);

  try {
    db.exec('BEGIN');
    db.prepare(`
      UPDATE orders SET
        doc_no = ?, customer_id = ?, buyer_company = ?, buyer_contact = ?, buyer_email = ?, buyer_phone = ?,
        buyer_address = ?, buyer_country = ?, buyer_tax_id = ?, status = ?, incoterm = ?, currency = ?,
        port_of_loading = ?, port_of_discharge = ?, transport_mode = ?, payment_terms = ?, delivery_time = ?,
        validity_days = ?, shipping_marks = ?, bl_no = ?, vessel_voyage = ?, etd = ?, eta = ?,
        freight_cost = ?, insurance_cost = ?, discount = ?, total_amount = ?, deposit_paid = ?, balance_paid = ?,
        theme_id = ?, doc_lang = ?, contract_template = ?, contract_clauses = ?, notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      b.doc_no || generateDocNo(),
      b.customer_id ? Number(b.customer_id) : null,
      b.buyer_company || '', b.buyer_contact || '', b.buyer_email || '', b.buyer_phone || '',
      b.buyer_address || '', b.buyer_country || '', b.buyer_tax_id || '',
      b.status || 'quoted', b.incoterm || 'FOB', b.currency || 'USD',
      b.port_of_loading || 'Shanghai, China', b.port_of_discharge || '',
      b.transport_mode || 'By Sea', b.payment_terms || '', b.delivery_time || '',
      Number(b.validity_days || 30), b.shipping_marks || 'N/M',
      b.bl_no || '', b.vessel_voyage || '', b.etd || '', b.eta || '',
      Number(b.freight_cost || 0), Number(b.insurance_cost || 0), Number(b.discount || 0),
      totalAmount, Number(b.deposit_paid || 0), Number(b.balance_paid || 0),
      b.theme_id || 'classic-blue', b.doc_lang || 'en',
      b.contract_template || 'standard-tt', b.contract_clauses || '', b.notes || '', id
    );
    saveOrderItems(id, items);
    db.exec('COMMIT');
    res.json(getOrderWithItems(id));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to update order' });
  }
});

app.post('/api/orders/:id/duplicate', (req, res) => {
  const src = getOrderWithItems(Number(req.params.id)) as any;
  if (!src) return res.status(404).json({ error: 'Order not found' });
  const newDocNo = generateDocNo();
  try {
    db.exec('BEGIN');
    const info = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, freight_cost, insurance_cost, discount,
        total_amount, deposit_paid, balance_paid, theme_id, doc_lang, contract_template, contract_clauses, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?)
    `).run(
      newDocNo, src.customer_id, src.buyer_company, src.buyer_contact, src.buyer_email, src.buyer_phone,
      src.buyer_address, src.buyer_country, src.buyer_tax_id, src.incoterm, src.currency,
      src.port_of_loading, src.port_of_discharge, src.transport_mode, src.payment_terms, src.delivery_time,
      src.validity_days, src.shipping_marks, src.freight_cost, src.insurance_cost, src.discount,
      src.total_amount, src.theme_id, src.doc_lang,
      src.contract_template || 'standard-tt', src.contract_clauses || '', src.notes
    );
    const newId = Number(info.lastInsertRowid);
    saveOrderItems(newId, src.items);
    db.exec('COMMIT');
    res.status(201).json(getOrderWithItems(newId));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Duplicate failed' });
  }
});

app.delete('/api/orders/:id', (req, res) => {
  db.prepare('DELETE FROM orders WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Serve built frontend in production
const webDist = path.resolve(process.cwd(), 'dist/web');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.listen(PORT, HOST, () => {
  console.log(`[GenTrade Pro] Server listening at http://${HOST}:${PORT}`);
});
