import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, dbPath, uploadsDir } from './db.js';
import { hashPassword, normalizeRole, parseCookie, signToken, verifyPassword, verifyToken, type TokenPayload } from './auth.js';
import { getKbVisibleCount, registerKbRoutes } from './kb.js';
import { registerSiteSyncRoutes } from './site_sync.js';
import { registerAiSalesRoutes } from './ai_sales.js';
import { registerExcelQuoteRoutes } from './excel_quote.js';
import { registerPdfExportRoutes } from './pdf_export.js';
import { registerLeadFinderRoutes } from './lead_finder.js';
import { registerEmailSenderRoutes } from './email_sender.js';
import { registerEmailAutomationRoutes, startEmailAutomationLoop } from './email_automation.js';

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
app.use(express.json({ limit: '25mb' }));

// Serve only public product catalog photos (never order attachments)
const productPhotosDir = path.join(uploadsDir, 'products');
fs.mkdirSync(productPhotosDir, { recursive: true });
app.use('/uploads/products', express.static(productPhotosDir, { maxAge: '7d' }));

function isAdmin(req: express.Request): boolean {
  return req.user?.role === 'admin';
}

function isOperator(req: express.Request): boolean {
  return req.user?.role === 'operator';
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!isAdmin(req)) {
    return res.status(403).json({ error: '仅管理员可执行此操作' });
  }
  next();
}

function requireSalesOrAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (isOperator(req)) {
    return res.status(403).json({ error: '运营角色无权访问客户与订单数据' });
  }
  next();
}

function canAccessCustomer(req: express.Request, customerId: number): { ok: boolean; status?: number; error?: string } {
  if (isOperator(req)) return { ok: false, status: 403, error: '运营角色无权访问客户数据' };
  const row = db.prepare('SELECT owner_id FROM customers WHERE id = ?').get(customerId) as any;
  if (!row) return { ok: false, status: 404, error: '客户不存在' };
  if (!isAdmin(req) && row.owner_id !== req.user!.uid) return { ok: false, status: 403, error: '无权访问他人客户' };
  return { ok: true };
}

function canAccessOrder(req: express.Request, orderId: number): { ok: boolean; status?: number; error?: string } {
  if (isOperator(req)) return { ok: false, status: 403, error: '运营角色无权访问订单数据' };
  const row = db.prepare('SELECT owner_id FROM orders WHERE id = ?').get(orderId) as any;
  if (!row) return { ok: false, status: 404, error: 'Order not found' };
  if (!isAdmin(req) && row.owner_id !== req.user!.uid) return { ok: false, status: 403, error: '无权访问他人订单' };
  return { ok: true };
}

// Health check (public)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Live FX rate cache (15 minutes per currency)
const fxCache = new Map<string, { rate: number; updated_at: string; source: string; fetchedAt: number }>();
const FX_TTL_MS = 15 * 60 * 1000;
const FALLBACK_RATES: Record<string, number> = { USD: 6.70, EUR: 7.45, GBP: 8.70, CNY: 1 };

async function fetchLiveCnyRate(currency: string, force = false) {
  const code = (currency || 'USD').toUpperCase();
  if (code === 'CNY') {
    return { currency: 'CNY', rate: 1, updated_at: new Date().toISOString(), source: 'CNY', fallback: false };
  }
  const cached = fxCache.get(code);
  if (!force && cached && Date.now() - cached.fetchedAt < FX_TTL_MS) {
    return { currency: code, rate: cached.rate, updated_at: cached.updated_at, source: cached.source, fallback: false };
  }

  // Primary: open.er-api.com
  try {
    const resp = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json: any = await resp.json();
      const cny = Number(json?.rates?.CNY);
      if (cny > 0) {
        const entry = {
          rate: Number(cny.toFixed(4)),
          updated_at: json.time_last_update_utc || new Date().toISOString(),
          source: 'ExchangeRate-API',
          fetchedAt: Date.now(),
        };
        fxCache.set(code, entry);
        return { currency: code, ...entry, fallback: false };
      }
    }
  } catch {
    // try backup source
  }

  // Backup: frankfurter.app (ECB)
  try {
    const resp = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(code)}&to=CNY`, {
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json: any = await resp.json();
      const cny = Number(json?.rates?.CNY);
      if (cny > 0) {
        const entry = {
          rate: Number(cny.toFixed(4)),
          updated_at: json.date || new Date().toISOString(),
          source: 'ECB/Frankfurter',
          fetchedAt: Date.now(),
        };
        fxCache.set(code, entry);
        return { currency: code, ...entry, fallback: false };
      }
    }
  } catch {
    // fallback
  }

  return {
    currency: code,
    rate: cached?.rate || FALLBACK_RATES[code] || 7.25,
    updated_at: cached?.updated_at || '',
    source: 'fallback',
    fallback: true,
  };
}

const SSO_COOKIE = 'dg_session';

function extractAuthPayload(req: express.Request): TokenPayload | null {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const cookieToken = parseCookie(req.headers.cookie, SSO_COOKIE);
  const payload = verifyToken(bearer || cookieToken || queryToken);
  if (!payload) return null;
  const row = db.prepare('SELECT id, username, display_name, role, active FROM users WHERE id = ?').get(payload.uid) as any;
  if (!row || !row.active) return null;
  return {
    uid: row.id,
    username: row.username,
    display_name: row.display_name,
    role: normalizeRole(row.role),
    exp: payload.exp,
  };
}

function isLocalRequest(req: express.Request): boolean {
  const ip = String(req.ip || req.socket.remoteAddress || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

// Internal localhost-only read-only data bridge (for Promo Studio & KB on the same server)
app.get('/api/internal/company', (req, res) => {
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'internal only' });
  const row = db.prepare('SELECT * FROM company_profile WHERE id = 1').get() as any;
  res.json(row || {});
});

app.get('/api/internal/products', (req, res) => {
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'internal only' });
  const rows = db
    .prepare(
      'SELECT id, sku, name_en, name_cn, category, power_kva, power_kw, engine_brand, alternator_brand, voltage_freq, unit, unit_price, dimension_mm, cbm, net_weight, gross_weight, image_url, specs, updated_at FROM products ORDER BY id DESC'
    )
    .all();
  res.json({ count: rows.length, products: rows });
});

// Knowledge Base APIs (/api/internal/kb/search, /api/kb/*, /kb/api/*)
registerKbRoutes(app, { extractAuthPayload, isLocalRequest });

// Independent Website bidirectional sync (/api/webhook/site-inquiry, /api/site/*, /api/products/:id/publish)
registerSiteSyncRoutes(app, { extractAuthPayload });

// 24/7 AI Sales Agent (/api/webhook/ai-chat, /api/ai-sales/*)
registerAiSalesRoutes(app, { extractAuthPayload, generateDocNo });

// Nginx auth_request SSO verifier (returns 200 + user headers or 401)
app.get('/api/auth/verify', (req, res) => {
  const payload = extractAuthPayload(req);
  if (!payload) return res.status(401).end();
  res.setHeader('X-Auth-Uid', String(payload.uid));
  res.setHeader('X-Auth-User', payload.username);
  res.setHeader('X-Auth-Role', payload.role);
  res.setHeader('X-Auth-Name', encodeURIComponent(payload.display_name || payload.username));
  return res.status(200).end();
});

// Login (public) — issues both Bearer token and HttpOnly SSO cookie across /, /erp, /studio, /kb
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db
    .prepare('SELECT id, username, password_hash, display_name, role, active FROM users WHERE username = ?')
    .get(String(username || '').trim()) as any;
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  if (!user.active) {
    return res.status(403).json({ error: '该账号已被停用，请联系管理员' });
  }
  const token = signToken(user);
  res.setHeader('Set-Cookie', `${SSO_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
  res.json({
    token,
    user: { id: user.id, username: user.username, display_name: user.display_name, role: normalizeRole(user.role) },
  });
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${SSO_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

// Auth guard for all remaining /api/* endpoints
app.use('/api', (req, res, next) => {
  const payload = extractAuthPayload(req);
  if (!payload) {
    return res.status(401).json({ error: '未登录或登录已过期，请重新登录' });
  }
  req.user = payload;
  next();
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/portal/summary', (req, res) => {
  const admin = isAdmin(req);
  const op = isOperator(req);
  const uid = req.user!.uid;
  const products = Number((db.prepare('SELECT COUNT(*) AS c FROM products').get() as any)?.c || 0);
  const customers = op
    ? 0
    : Number(
        (
          (admin
            ? db.prepare('SELECT COUNT(*) AS c FROM customers').get()
            : db.prepare('SELECT COUNT(*) AS c FROM customers WHERE owner_id = ?').get(uid)) as any
        )?.c || 0
      );
  const orders = op
    ? 0
    : Number(
        (
          (admin
            ? db.prepare('SELECT COUNT(*) AS c FROM orders').get()
            : db.prepare('SELECT COUNT(*) AS c FROM orders WHERE owner_id = ?').get(uid)) as any
        )?.c || 0
      );
  const users = Number((db.prepare('SELECT COUNT(*) AS c FROM users WHERE active = 1').get() as any)?.c || 0);
  const kb_docs = getKbVisibleCount(admin);
  const company = (db.prepare('SELECT name_cn, name_en, website, phone, email FROM company_profile WHERE id = 1').get() as any) || {};
  res.json({ user: req.user, counts: { products, customers, orders, users, kb_docs }, company });
});

// Live FX rate to CNY
app.get('/api/fx/rate', async (req, res) => {
  const currency = String(req.query.currency || 'USD').toUpperCase();
  const force = req.query.force === '1' || req.query.force === 'true';
  const result = await fetchLiveCnyRate(currency, force);
  res.json(result);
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

// Team Users Management (Admin only)
app.get('/api/users', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT id, username, display_name, role, active, created_at FROM users ORDER BY id ASC').all();
  res.json(rows);
});

app.post('/api/users', requireAdmin, (req, res) => {
  const { username, password, display_name, role } = req.body || {};
  const uname = String(username || '').trim();
  if (!uname || !password || String(password).length < 6) {
    return res.status(400).json({ error: '用户名不能为空且密码不少于 6 位' });
  }
  try {
    const info = db
      .prepare('INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(uname, hashPassword(String(password)), String(display_name || uname), normalizeRole(role));
    res.status(201).json(db.prepare('SELECT id, username, display_name, role, active, created_at FROM users WHERE id = ?').get(info.lastInsertRowid));
  } catch (err: any) {
    res.status(400).json({ error: err?.message?.includes('UNIQUE') ? '用户名已存在' : err?.message || '创建失败' });
  }
});

app.put('/api/users/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { display_name, role, active, new_password } = req.body || {};
  if (id === req.user!.uid && active === 0) {
    return res.status(400).json({ error: '不能停用当前登录的管理员账号' });
  }
  if (display_name !== undefined || role !== undefined || active !== undefined) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '用户不存在' });
    db.prepare('UPDATE users SET display_name = ?, role = ?, active = ? WHERE id = ?').run(
      display_name !== undefined ? String(display_name) : existing.display_name,
      role !== undefined ? normalizeRole(role) : existing.role,
      active !== undefined ? (active ? 1 : 0) : existing.active,
      id
    );
  }
  if (new_password && String(new_password).length >= 6) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(new_password)), id);
  }
  res.json(db.prepare('SELECT id, username, display_name, role, active, created_at FROM users WHERE id = ?').get(id));
});

// Database backup (Admin only)
app.get('/api/system/backup', requireAdmin, (_req, res) => {
  try {
    db.exec('PRAGMA wal_checkpoint(FULL)');
  } catch {
    // ignore
  }
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  res.download(dbPath, `gentrade-backup-${ts}.db`);
});

app.get('/api/system/export-json', requireAdmin, (_req, res) => {
  const payload = {
    exported_at: new Date().toISOString(),
    company: db.prepare('SELECT * FROM company_profile WHERE id = 1').get(),
    customers: db.prepare('SELECT * FROM customers ORDER BY id ASC').all(),
    followups: db.prepare('SELECT * FROM customer_followups ORDER BY id ASC').all(),
    products: db.prepare('SELECT * FROM products ORDER BY id ASC').all(),
    orders: db.prepare('SELECT * FROM orders ORDER BY id ASC').all(),
    order_items: db.prepare('SELECT * FROM order_items ORDER BY id ASC').all(),
    order_payments: db.prepare('SELECT * FROM order_payments ORDER BY id ASC').all(),
    alternator_pricing: db.prepare('SELECT * FROM alternator_pricing ORDER BY id ASC').all(),
  };
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  res.setHeader('Content-Disposition', `attachment; filename="gentrade-data-${ts}.json"`);
  res.json(payload);
});

// Dashboard stats (scoped by role)
app.get('/api/dashboard', (req, res) => {
  const admin = isAdmin(req);
  const uid = req.user!.uid;

  const customerCount = (
    admin
      ? db.prepare('SELECT COUNT(*) as c FROM customers').get()
      : db.prepare('SELECT COUNT(*) as c FROM customers WHERE owner_id = ?').get(uid)
  ) as { c: number };

  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;

  const orderWhere = admin ? '' : 'WHERE owner_id = ?';
  const orderParams = admin ? [] : [uid];

  const orderStats = db
    .prepare(`
      SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN status IN ('pi_confirmed','in_production','shipped') THEN 1 ELSE 0 END) as active_orders,
        COALESCE(SUM(total_amount), 0) as total_amount,
        COALESCE(SUM(deposit_paid + balance_paid), 0) as total_received,
        COALESCE(SUM(CASE WHEN status IN ('pi_confirmed','in_production','shipped') THEN (total_amount - deposit_paid - balance_paid) ELSE 0 END), 0) as pending_balance
      FROM orders ${orderWhere}
    `)
    .get(...orderParams);

  const recentOrders = db
    .prepare(`SELECT * FROM orders ${orderWhere} ORDER BY updated_at DESC, id DESC LIMIT 6`)
    .all(...orderParams);

  res.json({ customerCount: customerCount.c, productCount, orderStats, recentOrders });
});

function getSystemDefaultMarkupPct(): number {
  const row = db.prepare('SELECT default_markup_pct FROM company_profile WHERE id = 1').get() as
    | { default_markup_pct?: number | null }
    | undefined;
  if (
    row &&
    row.default_markup_pct !== null &&
    row.default_markup_pct !== undefined &&
    Number.isFinite(Number(row.default_markup_pct))
  ) {
    return Number(row.default_markup_pct);
  }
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
  if (modeRow && modeRow.markup_pct !== undefined && Number.isFinite(Number(modeRow.markup_pct))) {
    return Number(modeRow.markup_pct);
  }
  return 18;
}

// Company profile
app.get('/api/company', (req, res) => {
  const row = (db.prepare('SELECT * FROM company_profile WHERE id = 1').get() || {}) as Record<string, any>;
  const { serper_api_key: _sk, ...publicRow } = row;
  if (!isAdmin(req)) {
    const { default_markup_pct: _dm, ...safeRow } = publicRow;
    return res.json(safeRow);
  }
  res.json({ ...publicRow, default_markup_pct: getSystemDefaultMarkupPct() });
});

app.put('/api/company', requireAdmin, (req, res) => {
  const b = req.body;
  db.prepare(`
    UPDATE company_profile SET
      name_en = ?, name_cn = ?, address_en = ?, address_cn = ?, contact_name = ?,
      phone = ?, email = ?, website = ?, tax_id = ?, customs_code = ?,
      bank_beneficiary = ?, bank_name = ?, bank_address = ?, bank_account = ?, bank_swift = ?,
      default_warranty = ?, default_terms = ?, logo_url = ?, stamp_url = ?, show_logo = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = 1
  `).run(
    b.name_en || '', b.name_cn || '', b.address_en || '', b.address_cn || '', b.contact_name || '',
    b.phone || '', b.email || '', b.website || '', b.tax_id || '', b.customs_code || '',
    b.bank_beneficiary || '', b.bank_name || '', b.bank_address || '', b.bank_account || '', b.bank_swift || '',
    b.default_warranty || '', b.default_terms || '', b.logo_url || '', b.stamp_url || '',
    b.show_logo === undefined ? 1 : (b.show_logo ? 1 : 0)
  );
  res.json(db.prepare('SELECT * FROM company_profile WHERE id = 1').get());
});

// Customers CRUD (role scoped)
app.get('/api/customers', requireSalesOrAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const admin = isAdmin(req);
  const uid = req.user!.uid;
  const where: string[] = [];
  const params: any[] = [];
  if (!admin) {
    where.push('c.owner_id = ?');
    params.push(uid);
  }
  if (q) {
    where.push('(c.company_name LIKE ? OR c.contact_name LIKE ? OR c.country LIKE ? OR c.email LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) as order_count,
        (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.customer_id = c.id) as total_order_amount
      FROM customers c
      ${whereSql}
      ORDER BY c.updated_at DESC, c.id DESC
    `)
    .all(...params);
  res.json(rows);
});

app.post('/api/customers', requireSalesOrAdmin, (req, res) => {
  const b = req.body;
  const info = db.prepare(`
    INSERT INTO customers (
      company_name, country, contact_name, email, phone, whatsapp, tax_id,
      address, port_of_discharge, currency, level, source, notes, owner_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.company_name || '', b.country || '', b.contact_name || '', b.email || '', b.phone || '',
    b.whatsapp || '', b.tax_id || '', b.address || '', b.port_of_discharge || '',
    b.currency || 'USD', b.level || 'B', b.source || 'Alibaba', b.notes || '', req.user!.uid
  );
  res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/customers/:id', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT owner_id FROM customers WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: '客户不存在' });
  if (!isAdmin(req) && existing.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权修改他人客户' });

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

app.delete('/api/customers/:id', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT owner_id FROM customers WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: '客户不存在' });
  if (!isAdmin(req) && existing.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权删除他人客户' });
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/customers/:id/followups', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const access = canAccessCustomer(req, id);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const rows = db.prepare('SELECT * FROM customer_followups WHERE customer_id = ? ORDER BY created_at DESC, id DESC').all(id);
  res.json(rows);
});

app.post('/api/customers/:id/followups', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const access = canAccessCustomer(req, id);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const { content, next_action } = req.body;
  const info = db.prepare('INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)').run(id, content || '', next_action || '');
  db.prepare("UPDATE customers SET updated_at = datetime('now', 'localtime') WHERE id = ?").run(id);
  res.status(201).json(db.prepare('SELECT * FROM customer_followups WHERE id = ?').get(info.lastInsertRowid));
});

// Products CRUD (hide cost_cny for sales role)
app.get('/api/products', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = (
    q
      ? db.prepare(`
          SELECT * FROM products
          WHERE sku LIKE ? OR name_en LIKE ? OR name_cn LIKE ? OR engine_brand LIKE ? OR alternator_brand LIKE ? OR power_kva LIKE ? OR power_kw LIKE ? OR category LIKE ? OR specs LIKE ?
          ORDER BY id ASC
        `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
      : db.prepare('SELECT * FROM products ORDER BY id ASC').all()
  ) as any[];

  if (!isAdmin(req)) {
    return res.json(rows.map(({ cost_cny: _c, markup_pct: _m, fx_rate_used: _f, ...rest }) => rest));
  }
  res.json(rows);
});

// Alternator Brand Price-Diff Table (relative to default Wuxi Weineng in CNY; sales sees only converted USD delta)
app.get('/api/alternators/pricing', async (req, res) => {
  const admin = isAdmin(req);
  const currency = String(req.query.currency || 'USD').toUpperCase();
  let fxRate = 6.71;
  if (currency === 'CNY') {
    fxRate = 1;
  } else {
    try {
      const fx = await fetchLiveCnyRate(currency, false);
      if (fx?.rate > 0) fxRate = fx.rate;
    } catch {
      // keep fallback
    }
  }
  const rows = db
    .prepare('SELECT brand_id, power_tier, delta_cny, notes, updated_at FROM alternator_pricing ORDER BY brand_id, power_tier')
    .all() as any[];

  const sysMarkup = getSystemDefaultMarkupPct();
  const markupMult = 1 + sysMarkup / 100;
  const mapped = rows.map((r) => {
    const cny = Number(r.delta_cny || 0);
    const sell = cny > 0 ? Math.round((currency === 'CNY' ? cny : cny / fxRate) * markupMult) : 0;
    if (!admin) {
      return {
        brand_id: r.brand_id,
        power_tier: r.power_tier,
        delta_sell: sell,
        configured: cny > 0,
      };
    }
    return {
      brand_id: r.brand_id,
      power_tier: r.power_tier,
      delta_cny: cny,
      delta_sell: sell,
      configured: cny > 0,
      notes: r.notes || '',
      updated_at: r.updated_at || '',
    };
  });
  res.json({ currency, fx_rate: fxRate, items: mapped });
});

app.put('/api/alternators/pricing', requireAdmin, (req, res) => {
  const entries = Array.isArray(req.body?.items) ? req.body.items : [];
  try {
    db.exec('BEGIN');
    const stmt = db.prepare(`
      INSERT INTO alternator_pricing (brand_id, power_tier, delta_cny, notes, updated_at)
      VALUES (?, ?, ?, ?, datetime('now', 'localtime'))
      ON CONFLICT(brand_id, power_tier) DO UPDATE SET
        delta_cny = excluded.delta_cny,
        notes = excluded.notes,
        updated_at = datetime('now', 'localtime')
    `);
    let count = 0;
    for (const e of entries) {
      const bid = String(e.brand_id || '').trim();
      const tier = String(e.power_tier || '').trim();
      if (!bid || !tier || bid === 'weineng') continue;
      const val = Math.max(0, Number(e.delta_cny || 0));
      stmt.run(bid, tier, val, String(e.notes || ''));
      count += 1;
    }
    db.exec('COMMIT');
    res.json({ ok: true, saved: count });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || '保存发电机差价失败' });
  }
});

// Batch reprice all products using live USD/CNY exchange rate + markup % (Admin only)
app.post('/api/products/reprice', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const markupPct = Math.max(0, Math.min(200, Number(b.markup_pct ?? 18)));
  const useLive = b.use_live_fx !== false;
  let rate = Number(b.fx_rate || 0);
  let source = 'manual';
  if (useLive || rate <= 0) {
    const fx = await fetchLiveCnyRate('USD', true);
    rate = fx.rate;
    source = fx.fallback ? 'fallback' : fx.source;
  }
  if (!(rate > 0)) return res.status(400).json({ error: '无效汇率' });

  const mult = 1 + markupPct / 100;
  const rows = db.prepare('SELECT id, cost_cny FROM products WHERE cost_cny > 0').all() as { id: number; cost_cny: number }[];
  try {
    db.exec('BEGIN');
    const stmt = db.prepare("UPDATE products SET unit_price = ?, markup_pct = ?, fx_rate_used = ?, updated_at = datetime('now', 'localtime') WHERE id = ?");
    for (const r of rows) {
      const rawUsd = (r.cost_cny / rate) * mult;
      const step = r.cost_cny >= 10000 ? 10 : 5;
      const rounded = Math.round(rawUsd / step) * step;
      stmt.run(rounded, markupPct, rate, r.id);
    }
    db.prepare(
      "UPDATE company_profile SET default_markup_pct = ?, updated_at = datetime('now', 'localtime') WHERE id = 1"
    ).run(markupPct);
    db.exec('COMMIT');
    res.json({ ok: true, updated: rows.length, fx_rate: rate, markup_pct: markupPct, source });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err?.message || '批量重算失败' });
  }
});

app.post('/api/products', requireAdmin, (req, res) => {
  const b = req.body;
  const defMarkup = getSystemDefaultMarkupPct();
  try {
    const info = db.prepare(`
      INSERT INTO products (
        sku, name_en, name_cn, category, power_kva, power_kw, engine_brand, alternator_brand,
        voltage_freq, unit, unit_price, cost_cny, rebate_rate, hs_code, customs_elements, packing_type,
        dimension_mm, cbm, net_weight, gross_weight, image_url, specs, power_tier, markup_pct, fx_rate_used
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      b.sku || `PM-${Date.now().toString().slice(-4)}`,
      b.name_en || '', b.name_cn || '', b.category || 'Silent Generator',
      b.power_kva || '', b.power_kw || '', b.engine_brand || '', b.alternator_brand || '',
      b.voltage_freq || '400/230V, 50Hz', b.unit || 'SET', Number(b.unit_price || 0),
      isAdmin(req) ? Number(b.cost_cny || 0) : 0,
      Number(b.rebate_rate ?? 13),
      b.hs_code || '8502110000', b.customs_elements || '', b.packing_type || 'Open Type (Plywood Case Optional)',
      b.dimension_mm || '', Number(b.cbm || 0), Number(b.net_weight || 0), Number(b.gross_weight || 0),
      b.image_url || '', b.specs || '',
      b.power_tier || 'standard_80',
      isAdmin(req) ? Number(b.markup_pct ?? defMarkup) : defMarkup,
      isAdmin(req) ? Number(b.fx_rate_used ?? 6.7017) : 6.7017
    );
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create product' });
  }
});

app.put('/api/products/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
    const existing = db.prepare('SELECT cost_cny, power_tier, markup_pct, fx_rate_used FROM products WHERE id = ?').get(id) as any;
  try {
    db.prepare(`
      UPDATE products SET
        sku = ?, name_en = ?, name_cn = ?, category = ?, power_kva = ?, power_kw = ?,
        engine_brand = ?, alternator_brand = ?, voltage_freq = ?, unit = ?, unit_price = ?,
        cost_cny = ?, rebate_rate = ?,
        hs_code = ?, customs_elements = ?, packing_type = ?, dimension_mm = ?, cbm = ?,
        net_weight = ?, gross_weight = ?, image_url = ?, specs = ?,
        power_tier = ?, markup_pct = ?, fx_rate_used = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      b.sku || '', b.name_en || '', b.name_cn || '', b.category || 'Silent Generator',
      b.power_kva || '', b.power_kw || '', b.engine_brand || '', b.alternator_brand || '',
      b.voltage_freq || '400/230V, 50Hz', b.unit || 'SET', Number(b.unit_price || 0),
      isAdmin(req) ? Number(b.cost_cny || 0) : Number(existing?.cost_cny || 0),
      Number(b.rebate_rate ?? 13),
      b.hs_code || '', b.customs_elements || '', b.packing_type || 'Open Type (Plywood Case Optional)',
      b.dimension_mm || '', Number(b.cbm || 0), Number(b.net_weight || 0), Number(b.gross_weight || 0),
      b.image_url || '', b.specs || '',
      b.power_tier || existing?.power_tier || 'standard_80',
      isAdmin(req)
        ? Number(b.markup_pct ?? existing?.markup_pct ?? getSystemDefaultMarkupPct())
        : Number(existing?.markup_pct ?? getSystemDefaultMarkupPct()),
      isAdmin(req) ? Number(b.fx_rate_used ?? existing?.fx_rate_used ?? 6.7017) : Number(existing?.fx_rate_used ?? 6.7017),
      id
    );
    res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update product' });
  }
});

app.delete('/api/products/:id', requireAdmin, (req, res) => {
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

function sanitizeConfigJson(raw: any, includeCost: boolean): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  if (includeCost) return s;
  try {
    const obj = JSON.parse(s);
    if (obj && typeof obj === 'object') {
      const {
        base_cost_cny: _bc,
        addon_cost_cny: _ac,
        alternator_cost_cny: _alc,
        alternator_manual_delta_cny: _amc,
        markup_pct: _mp,
        ...safe
      } = obj;
      return JSON.stringify(safe);
    }
  } catch {
    return '';
  }
  return '';
}

function getOrderWithItems(id: number, includeCost = true) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY sort_order ASC, id ASC').all(id) as any[];
  if (!includeCost) {
    const safeItems = items.map(({ cost_cny: _c, config_json, ...rest }) => ({
      ...rest,
      config_json: sanitizeConfigJson(config_json, false),
    }));
    const { domestic_cost_cny: _d, ...safeOrder } = order;
    return { ...safeOrder, items: safeItems };
  }
  return { ...order, items };
}

function saveOrderItems(orderId: number, items: any[], allowCost = true) {
  db.prepare('DELETE FROM order_items WHERE order_id = ?').run(orderId);
  const stmt = db.prepare(`
    INSERT INTO order_items (
      order_id, product_id, sku, name_en, name_cn, specs, hs_code, customs_elements, image_url,
      quantity, unit, unit_price, amount, packing_type, packages, cbm_unit, nw_unit, gw_unit, cost_cny, config_json, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      allowCost ? Number(it.cost_cny || 0) : 0,
      sanitizeConfigJson(it.config_json, allowCost),
      idx + 1
    );
  });
}

function calcTotal(items: any[], freight: number, insurance: number, discount: number): number {
  const subtotal = (items || []).reduce((acc, it) => acc + Number(it.quantity || 0) * Number(it.unit_price || 0), 0);
  return Number((subtotal + Number(freight || 0) + Number(insurance || 0) - Number(discount || 0)).toFixed(2));
}

function syncOrderPaymentsTotal(orderId: number) {
  const sums = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN pay_type = 'deposit' THEN amount ELSE 0 END), 0) as dep,
        COALESCE(SUM(CASE WHEN pay_type != 'deposit' THEN amount ELSE 0 END), 0) as bal
      FROM order_payments WHERE order_id = ?
    `)
    .get(orderId) as { dep: number; bal: number };
  db.prepare('UPDATE orders SET deposit_paid = ?, balance_paid = ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?').run(
    Number(sums.dep.toFixed(2)),
    Number(sums.bal.toFixed(2)),
    orderId
  );
}

app.get('/api/orders', requireSalesOrAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || '').trim();
  const admin = isAdmin(req);
  let sql = 'SELECT * FROM orders WHERE 1=1';
  const params: any[] = [];
  if (!admin) {
    sql += ' AND owner_id = ?';
    params.push(req.user!.uid);
  }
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
    SELECT
      COUNT(*) as item_count,
      COALESCE(SUM(quantity), 0) as total_qty,
      COALESCE(SUM(cbm_unit * quantity), 0) as total_cbm,
      COALESCE(SUM(gw_unit * quantity), 0) as total_gw,
      COALESCE(SUM(cost_cny * quantity), 0) as total_cost_cny
    FROM order_items WHERE order_id = ?
  `);

  const enriched = rows.map((r) => {
    const s = itemSummaryStmt.get(r.id) as any;
    const base = { ...r, item_count: s.item_count, total_qty: s.total_qty, total_cbm: s.total_cbm, total_gw: s.total_gw };
    if (admin) {
      const rate = Number(r.exchange_rate || 6.70);
      const isExw = String(r.incoterm || '').toUpperCase() === 'EXW';
      const rebateRate = isExw ? 0 : Number(r.rebate_rate ?? 13);
      const revCny = Number(r.total_amount || 0) * rate;
      const purchaseCny = Number(s.total_cost_cny || 0);
      const rebateCny = (purchaseCny / 1.13) * (rebateRate / 100);
      const profitCny = revCny - purchaseCny - Number(r.domestic_cost_cny || 0) + rebateCny;
      return { ...base, total_cost_cny: purchaseCny, est_profit_cny: Number(profitCny.toFixed(0)) };
    }
    return base;
  });
  res.json(enriched);
});

app.get('/api/orders/:id', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const data = getOrderWithItems(id, isAdmin(req));
  if (!data) return res.status(404).json({ error: 'Order not found' });
  if (!isAdmin(req) && data.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权访问他人订单' });
  res.json(data);
});

function resolveDomesticCostCny(b: any, existingDomestic: number, admin: boolean): number {
  const rawFeeJson = String(b.fee_breakdown_json || '').trim();
  let isManual = false;
  if (rawFeeJson) {
    try {
      const parsed = JSON.parse(rawFeeJson);
      isManual = parsed?.cost_mode === 'manual';
    } catch {
      // ignore
    }
  }
  if (admin) return Number(b.domestic_cost_cny || 0);
  if (!isManual && rawFeeJson) {
    // Pass-through customer fees auto-sync to logistics cost so admin margin stays exact
    return Number(b.domestic_cost_cny || 0);
  }
  return existingDomestic;
}

app.post('/api/orders', requireSalesOrAdmin, (req, res) => {
  const b = req.body;
  const docNo = b.doc_no?.trim() || generateDocNo();
  const items = Array.isArray(b.items) ? b.items : [];
  const totalAmount = calcTotal(items, b.freight_cost, b.insurance_cost, b.discount);
  const admin = isAdmin(req);
  const domesticCostCny = resolveDomesticCostCny(b, 0, admin);

  try {
    db.exec('BEGIN');
    const info = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, bl_no, vessel_voyage, etd, eta,
        freight_cost, insurance_cost, fee_breakdown_json, discount, total_amount, deposit_paid, balance_paid,
        theme_id, doc_lang, contract_template, contract_clauses,
        exchange_rate, domestic_cost_cny, rebate_rate, owner_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      docNo,
      b.customer_id ? Number(b.customer_id) : null,
      b.buyer_company || '', b.buyer_contact || '', b.buyer_email || '', b.buyer_phone || '',
      b.buyer_address || '', b.buyer_country || '', b.buyer_tax_id || '',
      b.status || 'quoted', b.incoterm || 'EXW', b.currency || 'USD',
      b.port_of_loading || (String(b.incoterm || 'EXW').toUpperCase() === 'EXW' ? 'China Factory (Ex Works)' : 'Shanghai, China'), b.port_of_discharge || '',
      b.transport_mode || 'By Sea',
      b.payment_terms || '50% T/T deposit in advance, 50% balance before shipment',
      b.delivery_time || '7-15 days after receiving 50% deposit',
      Number(b.validity_days || 30), b.shipping_marks || 'N/M',
      b.bl_no || '', b.vessel_voyage || '', b.etd || '', b.eta || '',
      Number(b.freight_cost || 0), Number(b.insurance_cost || 0), String(b.fee_breakdown_json || ''), Number(b.discount || 0),
      totalAmount, Number(b.deposit_paid || 0), Number(b.balance_paid || 0),
      b.theme_id || 'classic-blue', b.doc_lang || 'en',
      b.contract_template || 'standard-tt', b.contract_clauses || '',
      Number(b.exchange_rate || 7.25),
      domesticCostCny,
      Number(b.rebate_rate ?? 13),
      req.user!.uid,
      b.notes || ''
    );
    const orderId = Number(info.lastInsertRowid);
    saveOrderItems(orderId, items, admin);
    db.exec('COMMIT');
    res.status(201).json(getOrderWithItems(orderId, admin));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to create order' });
  }
});

app.put('/api/orders/:id', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT owner_id, domestic_cost_cny FROM orders WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Order not found' });
  const admin = isAdmin(req);
  if (!admin && existing.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权修改他人订单' });

  const b = req.body;
  const items = Array.isArray(b.items) ? b.items : [];
  const totalAmount = calcTotal(items, b.freight_cost, b.insurance_cost, b.discount);
  const domesticCostCny = resolveDomesticCostCny(b, Number(existing.domestic_cost_cny || 0), admin);

  try {
    db.exec('BEGIN');
    db.prepare(`
      UPDATE orders SET
        doc_no = ?, customer_id = ?, buyer_company = ?, buyer_contact = ?, buyer_email = ?, buyer_phone = ?,
        buyer_address = ?, buyer_country = ?, buyer_tax_id = ?, status = ?, incoterm = ?, currency = ?,
        port_of_loading = ?, port_of_discharge = ?, transport_mode = ?, payment_terms = ?, delivery_time = ?,
        validity_days = ?, shipping_marks = ?, bl_no = ?, vessel_voyage = ?, etd = ?, eta = ?,
        freight_cost = ?, insurance_cost = ?, fee_breakdown_json = ?, discount = ?, total_amount = ?, deposit_paid = ?, balance_paid = ?,
        theme_id = ?, doc_lang = ?, contract_template = ?, contract_clauses = ?,
        exchange_rate = ?, domestic_cost_cny = ?, rebate_rate = ?, notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      b.doc_no || generateDocNo(),
      b.customer_id ? Number(b.customer_id) : null,
      b.buyer_company || '', b.buyer_contact || '', b.buyer_email || '', b.buyer_phone || '',
      b.buyer_address || '', b.buyer_country || '', b.buyer_tax_id || '',
      b.status || 'quoted', b.incoterm || 'EXW', b.currency || 'USD',
      b.port_of_loading || (String(b.incoterm || 'EXW').toUpperCase() === 'EXW' ? 'China Factory (Ex Works)' : 'Shanghai, China'), b.port_of_discharge || '',
      b.transport_mode || 'By Sea', b.payment_terms || '', b.delivery_time || '',
      Number(b.validity_days || 30), b.shipping_marks || 'N/M',
      b.bl_no || '', b.vessel_voyage || '', b.etd || '', b.eta || '',
      Number(b.freight_cost || 0), Number(b.insurance_cost || 0), String(b.fee_breakdown_json || ''), Number(b.discount || 0),
      totalAmount, Number(b.deposit_paid || 0), Number(b.balance_paid || 0),
      b.theme_id || 'classic-blue', b.doc_lang || 'en',
      b.contract_template || 'standard-tt', b.contract_clauses || '',
      Number(b.exchange_rate || 7.25),
      domesticCostCny,
      Number(b.rebate_rate ?? 13),
      b.notes || '', id
    );
    saveOrderItems(id, items, admin);
    db.exec('COMMIT');
    res.json(getOrderWithItems(id, admin));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Failed to update order' });
  }
});

app.post('/api/orders/:id/duplicate', requireSalesOrAdmin, (req, res) => {
  const src = getOrderWithItems(Number(req.params.id), true) as any;
  if (!src) return res.status(404).json({ error: 'Order not found' });
  if (!isAdmin(req) && src.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权复制他人订单' });
  const newDocNo = generateDocNo();
  try {
    db.exec('BEGIN');
    const info = db.prepare(`
      INSERT INTO orders (
        doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
        buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
        port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
        validity_days, shipping_marks, freight_cost, insurance_cost, fee_breakdown_json, discount,
        total_amount, deposit_paid, balance_paid, theme_id, doc_lang, contract_template, contract_clauses,
        exchange_rate, domestic_cost_cny, rebate_rate, owner_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newDocNo, src.customer_id, src.buyer_company, src.buyer_contact, src.buyer_email, src.buyer_phone,
      src.buyer_address, src.buyer_country, src.buyer_tax_id, src.incoterm, src.currency,
      src.port_of_loading, src.port_of_discharge, src.transport_mode, src.payment_terms, src.delivery_time,
      src.validity_days, src.shipping_marks, src.freight_cost, src.insurance_cost, src.fee_breakdown_json || '', src.discount,
      src.total_amount, src.theme_id, src.doc_lang,
      src.contract_template || 'standard-tt', src.contract_clauses || '',
      src.exchange_rate || 7.25, src.domestic_cost_cny || 0, src.rebate_rate ?? 13, req.user!.uid, src.notes
    );
    const newId = Number(info.lastInsertRowid);
    saveOrderItems(newId, src.items, true);
    db.exec('COMMIT');
    res.status(201).json(getOrderWithItems(newId, isAdmin(req)));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err?.message || 'Duplicate failed' });
  }
});

app.delete('/api/orders/:id', requireSalesOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT owner_id FROM orders WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Order not found' });
  if (!isAdmin(req) && existing.owner_id !== req.user!.uid) return res.status(403).json({ error: '无权删除他人订单' });
  db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Order Payments Ledger
app.get('/api/orders/:id/payments', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const rows = db.prepare('SELECT * FROM order_payments WHERE order_id = ? ORDER BY pay_date DESC, id DESC').all(orderId);
  res.json(rows);
});

app.post('/api/orders/:id/payments', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const b = req.body;
  const info = db.prepare(`
    INSERT INTO order_payments (order_id, pay_type, pay_date, currency, amount, exchange_rate, bank_fee, reference_no, receipt_url, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId,
    b.pay_type || 'deposit',
    b.pay_date || new Date().toISOString().slice(0, 10),
    b.currency || 'USD',
    Number(b.amount || 0),
    Number(b.exchange_rate || 7.25),
    Number(b.bank_fee || 0),
    b.reference_no || '',
    b.receipt_url || '',
    b.notes || ''
  );
  syncOrderPaymentsTotal(orderId);
  res.status(201).json(db.prepare('SELECT * FROM order_payments WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/orders/:id/payments/:pid', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  db.prepare('DELETE FROM order_payments WHERE id = ? AND order_id = ?').run(Number(req.params.pid), orderId);
  syncOrderPaymentsTotal(orderId);
  res.json({ ok: true });
});

// Order Attachments Archive
app.get('/api/orders/:id/attachments', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const rows = db
    .prepare('SELECT id, order_id, category, file_name, mime_type, file_size, notes, created_at FROM order_attachments WHERE order_id = ? ORDER BY id DESC')
    .all(orderId);
  res.json(rows);
});

app.post('/api/orders/:id/attachments', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const { category, file_name, mime_type, data_base64, notes } = req.body || {};
  if (!file_name || !data_base64) {
    return res.status(400).json({ error: '缺少文件内容' });
  }
  const cleanBase64 = String(data_base64).includes(',') ? String(data_base64).split(',').pop()! : String(data_base64);
  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.length > 15 * 1024 * 1024) {
    return res.status(400).json({ error: '单个附件不能超过 15MB' });
  }
  const ext = path.extname(String(file_name)).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
  const storedName = `${orderId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(uploadsDir, storedName), buf);

  const info = db
    .prepare('INSERT INTO order_attachments (order_id, category, file_name, stored_name, mime_type, file_size, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(orderId, category || 'Other', String(file_name), storedName, mime_type || 'application/octet-stream', buf.length, notes || '');

  res.status(201).json(
    db.prepare('SELECT id, order_id, category, file_name, mime_type, file_size, notes, created_at FROM order_attachments WHERE id = ?').get(info.lastInsertRowid)
  );
});

app.get('/api/attachments/:attId/download', requireSalesOrAdmin, (req, res) => {
  const att = db.prepare('SELECT * FROM order_attachments WHERE id = ?').get(Number(req.params.attId)) as any;
  if (!att) return res.status(404).json({ error: '附件不存在' });
  const access = canAccessOrder(req, Number(att.order_id));
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const filePath = path.join(uploadsDir, att.stored_name);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: '文件已丢失' });
  res.download(filePath, att.file_name);
});

app.delete('/api/orders/:id/attachments/:attId', requireSalesOrAdmin, (req, res) => {
  const orderId = Number(req.params.id);
  const access = canAccessOrder(req, orderId);
  if (!access.ok) return res.status(access.status!).json({ error: access.error });
  const att = db
    .prepare('SELECT * FROM order_attachments WHERE id = ? AND order_id = ?')
    .get(Number(req.params.attId), orderId) as any;
  if (att) {
    const filePath = path.join(uploadsDir, att.stored_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    db.prepare('DELETE FROM order_attachments WHERE id = ?').run(att.id);
  }
  res.json({ ok: true });
});

// Unified Portal & Login pages (used when mounted behind Nginx at /, /login, /kb)
registerExcelQuoteRoutes(app, requireSalesOrAdmin, isAdmin);
registerPdfExportRoutes(app, requireSalesOrAdmin);
registerLeadFinderRoutes(app, requireSalesOrAdmin, requireAdmin, isAdmin);
registerEmailSenderRoutes(app, requireSalesOrAdmin, requireAdmin, isAdmin);
registerEmailAutomationRoutes(app, requireSalesOrAdmin);
startEmailAutomationLoop();
const portalDir = path.resolve(process.cwd(), 'portal');
app.get('/login', (_req, res) => {
  const f = path.join(portalDir, 'login.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.status(404).send('login page not found');
});
app.get('/portal', (_req, res) => {
  const f = path.join(portalDir, 'index.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.status(404).send('portal page not found');
});
app.get(['/kb', '/kb/{*splat}'], (_req, res) => {
  const f = path.join(portalDir, 'kb.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.status(404).send('kb page not found');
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
