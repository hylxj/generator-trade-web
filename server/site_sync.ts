import express from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { db, uploadsDir } from './db.js';
import type { TokenPayload } from './auth.js';
import { ingestFormInquiryToAiSales } from './ai_sales.js';

const SITE_PUBLIC_URL = process.env.SITE_PUBLIC_URL || 'https://www.dinggangpower.com';
const SITE_SSH_HOST = process.env.SITE_SSH_HOST || 'root@8.220.89.60';
const SITE_SSH_KEY = process.env.SITE_SSH_KEY || '/etc/promo-relay/id_ed25519';
const SITE_SSH_KNOWN_HOSTS = process.env.SITE_SSH_KNOWN_HOSTS || '/etc/promo-relay/known_hosts';
const SITE_REMOTE_DIR = process.env.SITE_REMOTE_DIR || '/opt/dinggang_site';

function verifyWebhookSecret(req: express.Request): boolean {
  const expected = String(process.env.SITE_SYNC_SECRET || '').trim();
  const provided = String(req.headers['x-site-secret'] || '').trim();
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function runCmd(bin: string, args: string[], timeoutMs = 25000): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error((stderr || stdout || err.message).trim()));
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function safeSlug(raw: string): string {
  return String(raw || 'item')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'item';
}

export function registerSiteSyncRoutes(
  app: express.Express,
  deps: {
    extractAuthPayload: (req: express.Request) => TokenPayload | null;
  }
) {
  // Public webhook from overseas independent site (dinggangpower.com) -> ERP CRM
  // Protected by constant-time X-Site-Secret verification (NOT browser cookie)
  app.post('/api/webhook/site-inquiry', (req, res) => {
    if (!verifyWebhookSecret(req)) {
      return res.status(401).json({ error: 'invalid webhook secret' });
    }

    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 80);
    const email = String(b.email || '').trim().slice(0, 120);
    if (!name || !email) {
      return res.status(400).json({ error: 'name and email required' });
    }

    const company = String(b.company || '').trim().slice(0, 120);
    const whatsapp = String(b.whatsapp || '').trim().slice(0, 80);
    const country = String(b.country || '').trim().slice(0, 80);
    const category = String(b.category || '').trim().slice(0, 40);
    const power = String(b.power || '').trim().slice(0, 80);
    const qty = String(b.qty || '').trim().slice(0, 40);
    const application = String(b.application || '').trim().slice(0, 500);
    const message = String(b.message || '').trim().slice(0, 1000);
    const lang = String(b.lang || '').trim().slice(0, 12);
    const page = String(b.page || '').trim().slice(0, 80);
    const inquiryTime = String(b.time || '').trim().slice(0, 32);

    const existing = db
      .prepare('SELECT id, company_name, country, whatsapp, notes FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1')
      .get(email) as any;

    let customerId: number;
    let isNew = false;

    if (existing) {
      customerId = Number(existing.id);
      db.prepare(`
        UPDATE customers SET
          company_name = CASE WHEN company_name = '' THEN ? ELSE company_name END,
          country = CASE WHEN country = '' THEN ? ELSE country END,
          whatsapp = CASE WHEN whatsapp = '' THEN ? ELSE whatsapp END,
          updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(company || name, country, whatsapp, customerId);
    } else {
      isNew = true;
      const summaryNote = [
        power ? `意向型号/功率: ${power}` : '',
        qty ? `意向数量: ${qty}` : '',
        category ? `品类: ${category}` : '',
        lang ? `语言: ${lang}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const info = db
        .prepare(`
          INSERT INTO customers (
            company_name, country, contact_name, email, phone, whatsapp, tax_id,
            address, port_of_discharge, currency, level, source, notes, owner_id
          ) VALUES (?, ?, ?, ?, '', ?, '', '', '', 'USD', 'A', 'Website (dinggangpower.com)', ?, 1)
        `)
        .run(company || name, country, name, email, whatsapp, summaryNote);
      customerId = Number(info.lastInsertRowid);
    }

    const followupLines = [
      `【官网询盘自动回流】${inquiryTime ? `时间: ${inquiryTime}` : ''}`.trim(),
      `联系人: ${name}${company ? ` (${company})` : ''}${country ? ` · ${country}` : ''}`,
      power || qty || category ? `需求: ${[category, power, qty ? `数量 ${qty}` : ''].filter(Boolean).join(' / ')}` : '',
      whatsapp ? `WhatsApp: ${whatsapp}` : '',
      application ? `应用场景: ${application}` : '',
      message ? `客户留言: ${message}` : '',
      page ? `来源页: ${SITE_PUBLIC_URL}${page}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    db.prepare('INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)').run(
      customerId,
      followupLines,
      '官网新询盘：尽快通过邮件或 WhatsApp 发送报价与画册'
    );

    db.prepare('INSERT INTO site_sync_logs (direction, status, summary, detail) VALUES (?, ?, ?, ?)').run(
      'inquiry',
      'ok',
      `${isNew ? '新增官网客户' : '已有客户新询盘'}: ${company || name} <${email}>${power ? ` (${power})` : ''}`,
      JSON.stringify({ customer_id: customerId, is_new: isNew, power, qty, country })
    );

    // Mirror form inquiry into the unified AI Sales Desk for spam filtering & 5/5 delivery card tracking
    ingestFormInquiryToAiSales({
      customerId,
      name,
      company,
      email,
      whatsapp,
      country,
      category,
      power,
      qty,
      application,
      message,
      lang,
      page,
    });

    return res.status(201).json({ ok: true, customer_id: customerId, is_new: isNew });
  });

  // Authenticated site sync APIs
  const requireUser: express.RequestHandler = (req, res, next) => {
    const payload = deps.extractAuthPayload(req);
    if (!payload) return res.status(401).json({ error: '未登录或登录已过期，请重新登录' });
    req.user = payload;
    next();
  };

  app.get('/api/site/status', requireUser, (_req, res) => {
    const totalProducts = Number((db.prepare('SELECT COUNT(*) AS c FROM products').get() as any)?.c || 0);
    const publishedCount = Number(
      (db.prepare('SELECT COUNT(*) AS c FROM products WHERE publish_to_site = 1').get() as any)?.c || 0
    );
    const websiteCustomers = Number(
      (db.prepare("SELECT COUNT(*) AS c FROM customers WHERE source LIKE 'Website%'").get() as any)?.c || 0
    );
    const lastPublish = db
      .prepare("SELECT id, status, summary, created_at FROM site_sync_logs WHERE direction = 'publish' ORDER BY id DESC LIMIT 1")
      .get();
    const recentLogs = db
      .prepare('SELECT id, direction, status, summary, created_at FROM site_sync_logs ORDER BY id DESC LIMIT 10')
      .all();
    res.json({
      site_url: SITE_PUBLIC_URL,
      total_products: totalProducts,
      published_count: publishedCount,
      website_customers: websiteCustomers,
      last_publish: lastPublish || null,
      recent_logs: recentLogs,
    });
  });

  app.patch('/api/products/:id/publish', requireUser, (req, res) => {
    if (req.user!.role !== 'admin') return res.status(403).json({ error: '仅管理员可调整独立站上下架' });
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, publish_to_site FROM products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '机型不存在' });
    const nextVal = req.body?.publish_to_site !== undefined ? (req.body.publish_to_site ? 1 : 0) : existing.publish_to_site ? 0 : 1;
    db.prepare("UPDATE products SET publish_to_site = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(nextVal, id);
    res.json({ id, publish_to_site: nextVal });
  });

  app.post('/api/site/publish', requireUser, async (req, res) => {
    if (req.user!.role !== 'admin') return res.status(403).json({ error: '仅管理员可执行发布到独立站' });

    const rows = db
      .prepare(`
        SELECT id, sku, name_en, name_cn, category, power_kva, power_kw,
               engine_brand, alternator_brand, voltage_freq, packing_type,
               dimension_mm, cbm, net_weight, gross_weight, image_url, specs, updated_at
        FROM products
        WHERE publish_to_site = 1
        ORDER BY id ASC
      `)
      .all() as any[];

    const company = (db
      .prepare('SELECT name_en, name_cn, phone, email, website, address_en, default_warranty FROM company_profile WHERE id = 1')
      .get() as any) || {};

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-site-pub-'));
    const imgDir = path.join(tmpDir, 'images');
    fs.mkdirSync(imgDir, { recursive: true });

    try {
      const uploadedImages: string[] = [];
      const publicProducts = rows.map((p) => {
        let publicImg = '';
        const rawImg = String(p.image_url || '').trim();
        const m = rawImg.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
        if (m) {
          const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
          const fname = `${safeSlug(p.sku || String(p.id))}.${ext}`;
          fs.writeFileSync(path.join(imgDir, fname), Buffer.from(m[2], 'base64'));
          uploadedImages.push(fname);
          publicImg = `assets/erp/${fname}`;
        } else if (rawImg.startsWith('./uploads/products/') || rawImg.startsWith('/uploads/products/')) {
          const baseName = path.basename(rawImg);
          const diskFile = path.join(uploadsDir, 'products', baseName);
          if (fs.existsSync(diskFile)) {
            fs.copyFileSync(diskFile, path.join(imgDir, baseName));
            uploadedImages.push(baseName);
            publicImg = `assets/erp/${baseName}`;
          }
        } else if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) {
          publicImg = rawImg;
        }

        // Strictly public fields ONLY (never cost_cny, rebate_rate, or unit_price)
        return {
          sku: p.sku || '',
          name_en: p.name_en || '',
          name_cn: p.name_cn || '',
          category: p.category || 'Diesel Generator',
          power_kva: p.power_kva || '',
          power_kw: p.power_kw || '',
          engine_brand: p.engine_brand || '',
          alternator_brand: p.alternator_brand || '',
          voltage_freq: p.voltage_freq || '400/230V, 50Hz',
          packing_type: p.packing_type || '',
          dimension_mm: p.dimension_mm || '',
          cbm: Number(p.cbm || 0),
          net_weight: Number(p.net_weight || 0),
          gross_weight: Number(p.gross_weight || 0),
          image_url: publicImg,
          specs: p.specs || '',
        };
      });

      const publishedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const payload = {
        published_at: publishedAt,
        count: publicProducts.length,
        company: {
          name_en: company.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.',
          name_cn: company.name_cn || '成都鼎钢卓越科技有限公司',
          phone: company.phone || '',
          email: company.email || '',
          website: company.website || SITE_PUBLIC_URL,
          address_en: company.address_en || '',
          default_warranty: company.default_warranty || '',
        },
        products: publicProducts,
      };

      const catalogLocal = path.join(tmpDir, 'catalog.json');
      fs.writeFileSync(catalogLocal, JSON.stringify(payload, null, 2), 'utf8');

      const sshOpts = [
        '-i', SITE_SSH_KEY,
        '-o', `UserKnownHostsFile=${SITE_SSH_KNOWN_HOSTS}`,
        '-o', 'StrictHostKeyChecking=yes',
        '-o', 'BatchMode=yes',
        '-o', 'LogLevel=ERROR',
        '-o', 'ConnectTimeout=10',
      ];
      const sshCmdStr = `ssh ${sshOpts.join(' ')}`;

      await runCmd('ssh', [
        ...sshOpts,
        SITE_SSH_HOST,
        `mkdir -p ${SITE_REMOTE_DIR}/data ${SITE_REMOTE_DIR}/assets/erp`,
      ]);

      await runCmd('scp', [
        ...sshOpts,
        catalogLocal,
        `${SITE_SSH_HOST}:${SITE_REMOTE_DIR}/data/catalog.json`,
      ], 30000);

      if (uploadedImages.length > 0) {
        // Incremental rsync: only transfers new/changed photos (sub-second on subsequent publishes!)
        await runCmd('rsync', [
          '-a',
          '--checksum',
          '-e', sshCmdStr,
          `${imgDir}/`,
          `${SITE_SSH_HOST}:${SITE_REMOTE_DIR}/assets/erp/`,
        ], 180000);
      }

      // Regenerate static SEO product/series/power pages & sitemap.xml automatically
      try {
        await runCmd('ssh', [
          ...sshOpts,
          SITE_SSH_HOST,
          `if [ -f ${SITE_REMOTE_DIR}/build_seo.py ]; then /usr/bin/python3.11 ${SITE_REMOTE_DIR}/build_seo.py; fi`,
        ], 30000);
      } catch (seoErr: any) {
        console.warn('[site_sync] SEO rebuild skipped:', seoErr?.message || seoErr);
      }

      const summary = `已同步 ${publicProducts.length} 款公开机型（含 ${uploadedImages.length} 张产品图）并刷新 SEO 静态页与 sitemap 到 ${SITE_PUBLIC_URL}`;
      db.prepare('INSERT INTO site_sync_logs (direction, status, summary, detail, created_by) VALUES (?, ?, ?, ?, ?)').run(
        'publish',
        'ok',
        summary,
        JSON.stringify({ count: publicProducts.length, images: uploadedImages.length, published_at: publishedAt }),
        req.user!.uid
      );

      res.json({
        ok: true,
        published_count: publicProducts.length,
        images_count: uploadedImages.length,
        published_at: publishedAt,
        summary,
        site_url: `${SITE_PUBLIC_URL}/diesel.html`,
      });
    } catch (err: any) {
      const msg = err?.message || '同步失败';
      db.prepare('INSERT INTO site_sync_logs (direction, status, summary, detail, created_by) VALUES (?, ?, ?, ?, ?)').run(
        'publish',
        'error',
        `发布失败: ${msg.slice(0, 200)}`,
        msg,
        req.user!.uid
      );
      res.status(500).json({ error: `同步到独立站失败: ${msg}` });
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  });
}
