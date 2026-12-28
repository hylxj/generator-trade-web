import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH || '',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

function findChromeBinary(): string | null {
  for (const p of CHROME_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

let cachedCssText = '';
let cachedCssMtime = 0;

function loadBuiltWebCss(): string {
  try {
    const assetsDir = path.resolve(process.cwd(), 'dist/web/assets');
    if (!fs.existsSync(assetsDir)) return '';
    const cssFiles = fs
      .readdirSync(assetsDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => path.join(assetsDir, f));
    if (!cssFiles.length) return '';
    const latestMtime = Math.max(...cssFiles.map((f) => fs.statSync(f).mtimeMs));
    if (cachedCssText && latestMtime === cachedCssMtime) {
      return cachedCssText;
    }
    cachedCssText = cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    cachedCssMtime = latestMtime;
    return cachedCssText;
  } catch {
    return '';
  }
}

function sanitizeSheetHtml(raw: string): string {
  // Strip executable tags/handlers and disallow remote/file SSRF URLs (only inlined data:image/* allowed)
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(<img\b[^>]*\bsrc\s*=\s*)(["'])(?!data:image\/)([^"']*)\2/gi, '$1$2$2');
}

function sanitizeFilename(raw: string): string {
  const cleaned = String(raw || 'DINGGANG_Document')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  const base = cleaned || 'DINGGANG_Document';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

// Lightweight semaphore so simultaneous PDF clicks never spike memory
let activeRenders = 0;
const waitQueue: (() => void)[] = [];
const MAX_CONCURRENT_RENDERS = 2;

async function acquireRenderSlot(): Promise<void> {
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders += 1;
    return;
  }
  await new Promise<void>((resolve) => waitQueue.push(resolve));
  activeRenders += 1;
}

function releaseRenderSlot(): void {
  activeRenders = Math.max(0, activeRenders - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export function registerPdfExportRoutes(
  app: express.Express,
  requireSalesOrAdmin: express.RequestHandler
) {
  app.post('/api/pdf/render', requireSalesOrAdmin, async (req, res) => {
    const chromePath = findChromeBinary();
    if (!chromePath) {
      return res.status(503).json({ error: '服务器未检测到 Chrome/Chromium 引擎，暂时无法直出 PDF' });
    }

    const htmlRaw = String(req.body?.html || '').trim();
    const clientCss = String(req.body?.css || '').trim();
    const dir = req.body?.dir === 'rtl' ? 'rtl' : 'ltr';
    const filename = sanitizeFilename(String(req.body?.filename || 'DINGGANG_Document.pdf'));

    if (!htmlRaw || htmlRaw.length < 20) {
      return res.status(400).json({ error: '单证内容为空，无法生成 PDF' });
    }
    if (htmlRaw.length > 20 * 1024 * 1024) {
      return res.status(413).json({ error: '单证图片过大，请减少图片后重试' });
    }

    const builtCss = loadBuiltWebCss();
    const cssText = builtCss || clientCss;
    const safeHtml = sanitizeSheetHtml(htmlRaw);

    const fullDoc = `<!DOCTYPE html>
<html lang="en" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${filename.replace(/[<>&"]/g, '')}</title>
<style>
${cssText}
@page {
  size: A4 portrait;
  margin: 10mm;
}
html, body {
  background: #ffffff !important;
  margin: 0 !important;
  padding: 0 !important;
  font-family: "Liberation Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Heiti SC", "PingFang SC", "Microsoft YaHei", "Arabic", sans-serif !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
.no-print { display: none !important; }
.print-only-sheet {
  box-shadow: none !important;
  border: none !important;
  margin: 0 !important;
  padding: 0 !important;
  width: 100% !important;
  max-width: none !important;
  border-radius: 0 !important;
}
.print-avoid-break {
  break-inside: avoid !important;
  page-break-inside: avoid !important;
}
</style>
</head>
<body>
${safeHtml}
</body>
</html>`;

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `dg-pdf-${crypto.randomBytes(4).toString('hex')}-`));
    const htmlFile = path.join(tmpDir, 'doc.html');
    const pdfFile = path.join(tmpDir, 'doc.pdf');

    await acquireRenderSlot();
    try {
      fs.writeFileSync(htmlFile, fullDoc, 'utf8');
      const fileUrl = pathToFileURL(htmlFile).href;
      const args = [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--disable-extensions',
        '--no-first-run',
        '--no-pdf-header-footer',
        '--print-to-pdf-no-header',
        `--print-to-pdf=${pdfFile}`,
        fileUrl,
      ];

      await execFileAsync(chromePath, args, {
        timeout: 30000,
        maxBuffer: 4 * 1024 * 1024,
      });

      if (!fs.existsSync(pdfFile)) {
        throw new Error('Chrome 未生成 PDF 文件');
      }

      const pdfBuf = fs.readFileSync(pdfFile);
      if (pdfBuf.length < 100 || pdfBuf.subarray(0, 4).toString('ascii') !== '%PDF') {
        throw new Error('生成的 PDF 文件校验失败');
      }

      const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_') || 'document.pdf';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuf);
    } catch (err: any) {
      console.error('[pdf_export] render error:', err?.message || err);
      res.status(500).json({ error: `导出 PDF 失败：${err?.message || '渲染异常'}` });
    } finally {
      releaseRenderSlot();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  });
}
