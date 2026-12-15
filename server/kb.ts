import express from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, kbFilesDir } from './db.js';
import type { TokenPayload } from './auth.js';

const kbCacheDir = path.join(path.dirname(kbFilesDir), 'kb_cache');
fs.mkdirSync(kbCacheDir, { recursive: true });

function resolveKbPython(): string {
  if (process.env.KB_PYTHON) return process.env.KB_PYTHON;
  const venvPy = path.resolve(process.cwd(), '.kb_venv', 'bin', 'python');
  if (fs.existsSync(venvPy)) return venvPy;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function resolvePreviewScript(): string {
  return path.resolve(process.cwd(), 'server', 'kb_preview.py');
}

function runPreviewHelper(args: string[], timeoutMs = 45000): Promise<any> {
  return new Promise((resolve, reject) => {
    execFile(
      resolveKbPython(),
      [resolvePreviewScript(), ...args],
      { timeout: timeoutMs, maxBuffer: 24 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr?.trim() || err.message));
        try {
          resolve(JSON.parse(stdout));
        } catch (parseErr: any) {
          reject(new Error(`解析预览输出失败: ${parseErr?.message || ''}`));
        }
      }
    );
  });
}

export const KB_CATEGORIES = [
  { id: 'price_sheet', label: '报价底表' },
  { id: 'contract_template', label: '合同与PI模板' },
  { id: 'tech_spec', label: '技术参数' },
  { id: 'brochure', label: '宣传画册' },
  { id: 'product_image', label: '产品高清图' },
  { id: 'sop_meeting', label: '业务手册与纪要' },
  { id: 'other', label: '其他资料' },
] as const;

const VALID_CATEGORIES = new Set<string>(KB_CATEGORIES.map((c) => c.id));
const VALID_VISIBILITIES = new Set<string>(['public', 'internal', 'confidential']);

export function normalizeCategory(raw: unknown): string {
  const s = String(raw || '').trim();
  return VALID_CATEGORIES.has(s) ? s : 'other';
}

export function normalizeVisibility(raw: unknown, allowConfidential: boolean): string {
  const s = String(raw || '').trim();
  if (!VALID_VISIBILITIES.has(s)) return 'internal';
  if (s === 'confidential' && !allowConfidential) return 'internal';
  return s;
}

export function guessMimeType(fileName: string, fallback = 'application/octet-stream'): string {
  const ext = path.extname(fileName).toLowerCase();
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
  return map[ext] || fallback;
}

function isPlainTextFile(fileName: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  return ['.txt', '.md', '.csv', '.json'].includes(ext);
}

function extractSnippet(text: string, summary: string, query: string): string {
  const cleanSummary = (summary || '').trim();
  const body = (text || '').replace(/\s+/g, ' ').trim();
  if (!query) {
    return cleanSummary || body.slice(0, 160);
  }
  const terms = query
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const hay = body || cleanSummary;
  const hayLower = hay.toLowerCase();
  for (const term of terms) {
    const idx = hayLower.indexOf(term.toLowerCase());
    if (idx !== -1) {
      const start = Math.max(0, idx - 48);
      const end = Math.min(hay.length, idx + term.length + 112);
      return (start > 0 ? '...' : '') + hay.slice(start, end) + (end < hay.length ? '...' : '');
    }
  }
  return cleanSummary || body.slice(0, 160);
}

export function searchKbDocuments(opts: {
  q?: string;
  category?: string;
  visibility?: string;
  allowConfidential: boolean;
  limit?: number;
}) {
  const q = String(opts.q || '').trim();
  const category = String(opts.category || '').trim();
  const visibility = String(opts.visibility || '').trim();
  const limit = Math.min(200, Math.max(1, Number(opts.limit || 100)));

  const where: string[] = [];
  const params: any[] = [];

  if (!opts.allowConfidential) {
    where.push("d.visibility != 'confidential'");
  }
  if (category && category !== 'all') {
    where.push('d.category = ?');
    params.push(category);
  }
  if (visibility && visibility !== 'all') {
    if (visibility === 'confidential' && !opts.allowConfidential) {
      return [];
    }
    where.push('d.visibility = ?');
    params.push(visibility);
  }

  if (q) {
    const terms = q
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    for (const term of terms) {
      const like = `%${term}%`;
      where.push('(d.title LIKE ? OR d.file_name LIKE ? OR d.tags LIKE ? OR d.summary LIKE ? OR d.content_text LIKE ?)');
      params.push(like, like, like, like, like);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT
        d.id, d.title, d.file_name, d.mime_type, d.file_size,
        d.category, d.visibility, d.tags, d.summary, d.content_text,
        d.uploaded_by, d.created_at, d.updated_at,
        u.display_name AS uploader_name
      FROM kb_documents d
      LEFT JOIN users u ON u.id = d.uploaded_by
      ${whereSql}
      ORDER BY d.updated_at DESC, d.id DESC
      LIMIT ?
    `)
    .all(...params, limit) as any[];

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    file_name: r.file_name,
    mime_type: r.mime_type,
    file_size: r.file_size,
    category: r.category,
    visibility: r.visibility,
    tags: r.tags,
    summary: r.summary,
    snippet: extractSnippet(r.content_text, r.summary, q),
    has_text: Boolean(r.content_text && r.content_text.trim().length > 0),
    text_length: (r.content_text || '').length,
    uploaded_by: r.uploaded_by,
    uploader_name: r.uploader_name || '系统',
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export function getKbVisibleCount(allowConfidential: boolean): number {
  const sql = allowConfidential
    ? 'SELECT COUNT(*) AS c FROM kb_documents'
    : "SELECT COUNT(*) AS c FROM kb_documents WHERE visibility != 'confidential'";
  return Number((db.prepare(sql).get() as any)?.c || 0);
}

export function registerKbRoutes(
  app: express.Express,
  deps: {
    extractAuthPayload: (req: express.Request) => TokenPayload | null;
    isLocalRequest: (req: express.Request) => boolean;
  }
) {
  // Localhost-only read-only search bridge for Promo Studio (strictly excludes confidential docs)
  app.get('/api/internal/kb/search', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'internal only' });
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));
    const items = searchKbDocuments({ q, category, allowConfidential: false, limit });
    res.json({ count: items.length, documents: items });
  });

  const router = express.Router();

  // Require valid SSO/Bearer auth on all /api/kb/* and /kb/api/* routes
  router.use((req, res, next) => {
    const payload = deps.extractAuthPayload(req);
    if (!payload) {
      return res.status(401).json({ error: '未登录或登录已过期，请重新登录' });
    }
    req.user = payload;
    next();
  });

  router.get('/meta', (req, res) => {
    const admin = req.user!.role === 'admin';
    res.json({
      user: req.user,
      categories: KB_CATEGORIES,
      visibilities: admin
        ? [
            { id: 'public', label: '对外可发' },
            { id: 'internal', label: '内部参考' },
            { id: 'confidential', label: '仅管理员机密' },
          ]
        : [
            { id: 'public', label: '对外可发' },
            { id: 'internal', label: '内部参考' },
          ],
    });
  });

  router.get('/stats', (req, res) => {
    const admin = req.user!.role === 'admin';
    const visClause = admin ? '' : "WHERE visibility != 'confidential'";
    const byCategory = db
      .prepare(`SELECT category, COUNT(*) AS count, COALESCE(SUM(file_size), 0) AS total_size FROM kb_documents ${visClause} GROUP BY category`)
      .all() as any[];
    const byVisibility = db
      .prepare(`SELECT visibility, COUNT(*) AS count FROM kb_documents ${visClause} GROUP BY visibility`)
      .all() as any[];
    const totals = db
      .prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(file_size), 0) AS total_size FROM kb_documents ${visClause}`)
      .get() as any;
    res.json({
      total: Number(totals?.total || 0),
      total_size: Number(totals?.total_size || 0),
      by_category: byCategory,
      by_visibility: byVisibility,
    });
  });

  router.get('/documents', (req, res) => {
    const admin = req.user!.role === 'admin';
    const items = searchKbDocuments({
      q: String(req.query.q || ''),
      category: String(req.query.category || ''),
      visibility: String(req.query.visibility || ''),
      allowConfidential: admin,
      limit: Number(req.query.limit || 100),
    });
    res.json({ count: items.length, documents: items });
  });

  router.get('/documents/:id', (req, res) => {
    const id = Number(req.params.id);
    const doc = db
      .prepare(`
        SELECT d.*, u.display_name AS uploader_name
        FROM kb_documents d
        LEFT JOIN users u ON u.id = d.uploaded_by
        WHERE d.id = ?
      `)
      .get(id) as any;
    if (!doc) return res.status(404).json({ error: '资料不存在' });
    if (doc.visibility === 'confidential' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: '该资料为管理员机密文档，无权查看' });
    }
    res.json({
      ...doc,
      stored_name: undefined,
      uploader_name: doc.uploader_name || '系统',
    });
  });

  router.get('/documents/:id/file', (req, res) => {
    const id = Number(req.params.id);
    const doc = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(id) as any;
    if (!doc) return res.status(404).json({ error: '资料不存在' });
    if (doc.visibility === 'confidential' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: '该资料为管理员机密文档，无权下载或预览' });
    }
    if (!doc.stored_name) return res.status(404).json({ error: '该条目为纯文本知识卡片，无附件文件' });
    const filePath = path.join(kbFilesDir, doc.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: '文件在磁盘上不存在' });

    const mime = doc.mime_type || guessMimeType(doc.file_name);
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    const encodedName = encodeURIComponent(doc.file_name || doc.title);
    res.setHeader('Content-Type', mime);
    res.setHeader(
      'Content-Disposition',
      `${forceDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${encodedName}`
    );
    return res.sendFile(filePath);
  });

  // Structured online preview for Office files (.xlsx / .xls / .docx / .doc) with disk cache
  router.get('/documents/:id/preview', async (req, res) => {
    const id = Number(req.params.id);
    const doc = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(id) as any;
    if (!doc) return res.status(404).json({ error: '资料不存在' });
    if (doc.visibility === 'confidential' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: '该资料为管理员机密文档，无权预览' });
    }
    if (!doc.stored_name) {
      return res.json({ type: 'text', text: doc.content_text || '' });
    }
    const filePath = path.join(kbFilesDir, doc.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: '文件在磁盘上不存在' });

    const ext = path.extname(doc.file_name || doc.stored_name).toLowerCase();
    if (!['.xlsx', '.xls', '.docx', '.doc'].includes(ext)) {
      return res.json({ type: 'native', ext });
    }

    const sheetIdx = Math.max(0, Math.min(200, Number(req.query.sheet || 0) || 0));
    const stat = fs.statSync(filePath);
    const cacheFile = path.join(kbCacheDir, `${doc.stored_name}_s${sheetIdx}.json`);

    try {
      if (fs.existsSync(cacheFile)) {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.data) {
          return res.json(cached.data);
        }
      }
    } catch {
      // ignore corrupt cache
    }

    try {
      const data = await runPreviewHelper(['preview', filePath, ext, String(sheetIdx)]);
      try {
        fs.writeFileSync(cacheFile, JSON.stringify({ mtimeMs: stat.mtimeMs, data }), 'utf8');
      } catch {
        // ignore cache write error
      }
      return res.json(data);
    } catch (err: any) {
      return res.status(500).json({ error: `生成在线预览失败: ${err?.message || '未知错误'}` });
    }
  });

  // Streaming binary file upload (supports up to 250MB without base64 memory spike)
  router.post('/upload', (req, res) => {
    const admin = req.user!.role === 'admin';
    const decodeHeader = (name: string) => {
      const raw = req.headers[name];
      if (!raw) return '';
      const s = Array.isArray(raw) ? raw[0] : String(raw);
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    };

    const fileName = decodeHeader('x-file-name').trim();
    if (!fileName) {
      return res.status(400).json({ error: '缺少 X-File-Name 请求头' });
    }
    const title = decodeHeader('x-title').trim() || path.parse(fileName).name;
    const category = normalizeCategory(decodeHeader('x-category'));
    const visibility = normalizeVisibility(decodeHeader('x-visibility'), admin);
    const tags = decodeHeader('x-tags').trim();
    const summary = decodeHeader('x-summary').trim();

    const ext = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const storedName = `kb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const destPath = path.join(kbFilesDir, storedName);
    const MAX_BYTES = 250 * 1024 * 1024;

    let bytes = 0;
    let aborted = false;
    const ws = fs.createWriteStream(destPath);

    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > MAX_BYTES && !aborted) {
        aborted = true;
        ws.destroy();
        try {
          fs.unlinkSync(destPath);
        } catch {
          // ignore
        }
        res.status(413).json({ error: '单个文件不能超过 250MB' });
      }
    });

    req.on('error', () => {
      aborted = true;
      ws.destroy();
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // ignore
      }
    });

    ws.on('finish', () => {
      if (aborted) return;
      let contentText = '';
      if (isPlainTextFile(fileName) && bytes <= 2 * 1024 * 1024) {
        try {
          contentText = fs.readFileSync(destPath, 'utf8').slice(0, 200_000);
        } catch {
          contentText = '';
        }
      }
      const mimeType = guessMimeType(fileName, String(req.headers['x-mime-type'] || 'application/octet-stream'));
      const info = db
        .prepare(`
          INSERT INTO kb_documents (
            title, file_name, stored_name, mime_type, file_size,
            category, visibility, tags, summary, content_text, uploaded_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(title, fileName, storedName, mimeType, bytes, category, visibility, tags, summary, contentText, req.user!.uid);
      const created = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(info.lastInsertRowid) as any;
      res.status(201).json({ ...created, stored_name: undefined });

      // Async full-text indexing for newly uploaded PDF / Office documents
      const lowerExt = ext.toLowerCase();
      if (!contentText && ['.pdf', '.docx', '.doc', '.xlsx', '.xls'].includes(lowerExt)) {
        runPreviewHelper(['extract', destPath, lowerExt], 60000)
          .then((r) => {
            const extracted = String(r?.text || '').trim();
            if (extracted) {
              db.prepare("UPDATE kb_documents SET content_text = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
                extracted.slice(0, 200_000),
                created.id
              );
            }
          })
          .catch(() => {});
      }
    });

    req.pipe(ws);
  });

  // Create pure-text knowledge note (JSON)
  router.post('/documents', (req, res) => {
    const admin = req.user!.role === 'admin';
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ error: '标题不能为空' });
    const category = normalizeCategory(b.category);
    const visibility = normalizeVisibility(b.visibility, admin);
    const tags = String(b.tags || '').trim();
    const summary = String(b.summary || '').trim();
    const contentText = String(b.content_text || '').slice(0, 500_000);

    const info = db
      .prepare(`
        INSERT INTO kb_documents (
          title, file_name, stored_name, mime_type, file_size,
          category, visibility, tags, summary, content_text, uploaded_by
        ) VALUES (?, '', '', 'text/plain; charset=utf-8', ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(title, Buffer.byteLength(contentText, 'utf8'), category, visibility, tags, summary, contentText, req.user!.uid);
    const created = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(info.lastInsertRowid) as any;
    res.status(201).json({ ...created, stored_name: undefined });
  });

  router.patch('/documents/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '资料不存在' });

    const admin = req.user!.role === 'admin';
    if (!admin && existing.uploaded_by !== req.user!.uid) {
      return res.status(403).json({ error: '仅管理员或上传者可修改资料属性' });
    }
    if (existing.visibility === 'confidential' && !admin) {
      return res.status(403).json({ error: '无权修改机密文档' });
    }

    const b = req.body || {};
    const title = b.title !== undefined ? String(b.title).trim() || existing.title : existing.title;
    const category = b.category !== undefined ? normalizeCategory(b.category) : existing.category;
    const visibility = b.visibility !== undefined ? normalizeVisibility(b.visibility, admin) : existing.visibility;
    const tags = b.tags !== undefined ? String(b.tags).trim() : existing.tags;
    const summary = b.summary !== undefined ? String(b.summary).trim() : existing.summary;
    const contentText = b.content_text !== undefined ? String(b.content_text).slice(0, 500_000) : existing.content_text;

    db.prepare(`
      UPDATE kb_documents SET
        title = ?, category = ?, visibility = ?, tags = ?, summary = ?, content_text = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(title, category, visibility, tags, summary, contentText, id);

    const updated = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(id) as any;
    res.json({ ...updated, stored_name: undefined });
  });

  router.delete('/documents/:id', (req, res) => {
    if (req.user!.role !== 'admin') {
      return res.status(403).json({ error: '仅管理员可删除资料' });
    }
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM kb_documents WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '资料不存在' });
    if (existing.stored_name) {
      const filePath = path.join(kbFilesDir, existing.stored_name);
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
    }
    db.prepare('DELETE FROM kb_documents WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.use(['/api/kb', '/kb/api'], router);
}
