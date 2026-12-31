import { spawn } from 'node:child_process';
import type express from 'express';
import { db } from './db.js';

export type EmailProvider = 'gmail' | 'resend' | 'brevo' | 'smtp';

export interface EmailAttachmentInput {
  filename: string;
  content_base64: string;
  mime_type?: string;
}

export interface EmailConfigRow {
  id: number;
  enabled: number;
  provider: EmailProvider;
  from_name: string;
  from_email: string;
  reply_to: string;
  bcc_self: number;
  gmail_user: string;
  gmail_app_password: string;
  resend_api_key: string;
  brevo_api_key: string;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_pass: string;
  smtp_use_relay: number;
  daily_limit: number;
  min_interval_sec: number;
  signature_text: string;
  updated_at: string;
}

export const SITE_PUBLIC_URL = (process.env.SITE_PUBLIC_URL || 'https://www.dinggangpower.com').replace(/\/+$/, '');
export const SITE_SYNC_SECRET = () => String(process.env.SITE_SYNC_SECRET || '').trim();
const EMAIL_RE = /^[^@\s<>"']+@[^@\s<>"']+\.[^@\s<>"']{2,}$/;

const OVERSEAS_SMTP_HOSTS = new Set([
  'smtp.gmail.com',
  'smtp.office365.com',
  'smtp-mail.outlook.com',
  'smtp.mail.me.com',
  'smtp.zoho.com',
  'smtp.zoho.eu',
  'smtp.mailgun.org',
  'smtp-relay.brevo.com',
  'smtp.sendgrid.net',
]);

const ALLOWED_SMTP_HOSTS = new Set([
  ...OVERSEAS_SMTP_HOSTS,
  'smtp.zoho.com.cn',
  'smtp.qiye.aliyun.com',
  'smtp.mxhichina.com',
  'smtp.exmail.qq.com',
  'smtp.qq.com',
  'smtp.163.com',
  'smtp.feishu.cn',
]);

function maskSecret(val: string): string {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `${s.slice(0, 3)}••••••${s.slice(-4)}`;
}

function cleanEmailList(input: unknown, maxCount = 5): string[] {
  let parts: string[] = [];
  if (Array.isArray(input)) {
    parts = input.map((x) => String(x || '').trim());
  } else if (typeof input === 'string') {
    parts = input
      .split(/[,;\n\r]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const addr of parts) {
    const low = addr.toLowerCase();
    if (EMAIL_RE.test(addr) && !seen.has(low)) {
      seen.add(low);
      out.push(addr);
      if (out.length >= maxCount) break;
    }
  }
  return out;
}

function stripBase64Prefix(raw: string): string {
  const s = String(raw || '').trim();
  if (s.startsWith('data:') && s.includes(',')) {
    return s.split(',', 2)[1].trim();
  }
  return s;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function textToCleanBusinessHtml(plainText: string): string {
  const normalized = String(plainText || '').replace(/\r\n/g, '\n').trim();
  const paragraphs = normalized.split(/\n{2,}/).map((para) => {
    const escaped = escapeHtml(para)
      .replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#1d4ed8;text-decoration:underline;" target="_blank" rel="noopener">$1</a>'
      )
      .replace(
        /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
        '<a href="mailto:$1" style="color:#1d4ed8;text-decoration:none;">$1</a>'
      )
      .replace(/\n/g, '<br/>');
    return `<p style="margin:0 0 12px 0;">${escaped}</p>`;
  });
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#1e293b;">${paragraphs.join('')}</body></html>`;
}

export function getEmailConfigRow(): EmailConfigRow {
  const row = db.prepare('SELECT * FROM email_config WHERE id = 1').get() as unknown as EmailConfigRow | undefined;
  if (row) return row;
  db.prepare(`
    INSERT OR IGNORE INTO email_config (
      id, enabled, provider, from_name, from_email, reply_to, gmail_user, daily_limit, min_interval_sec
    ) VALUES (
      1, 1, 'gmail', 'Leo | Dinggang Power', 'dinggang4500@gmail.com', 'dinggang4500@gmail.com',
      'dinggang4500@gmail.com', 35, 15
    )
  `).run();
  return db.prepare('SELECT * FROM email_config WHERE id = 1').get() as unknown as EmailConfigRow;
}

export function getTodaySentCount(): number {
  const r = db
    .prepare("SELECT COUNT(*) as c FROM email_send_logs WHERE status = 'sent' AND date(created_at) = date('now', 'localtime')")
    .get() as { c: number } | undefined;
  return Number(r?.c || 0);
}

export function isProviderConfigured(cfg: EmailConfigRow): { configured: boolean; reason: string } {
  if (!cfg.enabled) return { configured: false, reason: '邮件发信功能当前已暂停启用' };
  if (cfg.provider === 'gmail') {
    if (!EMAIL_RE.test(cfg.gmail_user || '')) return { configured: false, reason: '请先填写有效的 Gmail 邮箱地址' };
    if (!String(cfg.gmail_app_password || '').trim()) return { configured: false, reason: '请先填入 16 位 Gmail 应用专用密码' };
    if (!SITE_SYNC_SECRET()) return { configured: false, reason: '服务器缺少海外中转密钥 SITE_SYNC_SECRET' };
    return { configured: true, reason: '' };
  }
  if (cfg.provider === 'resend') {
    if (!String(cfg.resend_api_key || '').trim()) return { configured: false, reason: '请先填写 Resend API Key' };
    if (!EMAIL_RE.test(cfg.from_email || '')) return { configured: false, reason: '请填写有效的 Resend 发件人邮箱' };
    return { configured: true, reason: '' };
  }
  if (cfg.provider === 'brevo') {
    if (!String(cfg.brevo_api_key || '').trim()) return { configured: false, reason: '请先填写 Brevo API Key' };
    if (!EMAIL_RE.test(cfg.from_email || '')) return { configured: false, reason: '请填写有效的 Brevo 发件人邮箱' };
    return { configured: true, reason: '' };
  }
  if (cfg.provider === 'smtp') {
    if (!ALLOWED_SMTP_HOSTS.has(String(cfg.smtp_host || '').trim().toLowerCase())) {
      return { configured: false, reason: '请填写受支持的 SMTP 服务器域名' };
    }
    if (!String(cfg.smtp_user || '').trim() || !String(cfg.smtp_pass || '').trim()) {
      return { configured: false, reason: '请填写完整的 SMTP 账号与授权密码' };
    }
    return { configured: true, reason: '' };
  }
  return { configured: false, reason: '未知发信通道' };
}

function buildPublicConfig(cfg: EmailConfigRow) {
  const todaySent = getTodaySentCount();
  const status = isProviderConfigured(cfg);
  const dailyLimit = Math.max(1, Number(cfg.daily_limit || 35));
  return {
    enabled: cfg.enabled !== 0,
    configured: status.configured,
    unconfigured_reason: status.reason,
    provider: cfg.provider || 'gmail',
    from_name: cfg.from_name || '',
    from_email: cfg.provider === 'gmail' ? cfg.gmail_user || cfg.from_email : cfg.from_email || '',
    reply_to: cfg.reply_to || '',
    bcc_self: cfg.bcc_self === 1,
    gmail_user: cfg.gmail_user || '',
    has_gmail_password: Boolean(String(cfg.gmail_app_password || '').trim()),
    masked_gmail_password: maskSecret(cfg.gmail_app_password),
    has_resend_key: Boolean(String(cfg.resend_api_key || '').trim()),
    masked_resend_key: maskSecret(cfg.resend_api_key),
    has_brevo_key: Boolean(String(cfg.brevo_api_key || '').trim()),
    masked_brevo_key: maskSecret(cfg.brevo_api_key),
    smtp_host: cfg.smtp_host || 'smtp.qiye.aliyun.com',
    smtp_port: Number(cfg.smtp_port || 465),
    smtp_user: cfg.smtp_user || '',
    has_smtp_pass: Boolean(String(cfg.smtp_pass || '').trim()),
    masked_smtp_pass: maskSecret(cfg.smtp_pass),
    smtp_use_relay: cfg.smtp_use_relay === 1,
    daily_limit: dailyLimit,
    min_interval_sec: Math.max(0, Number(cfg.min_interval_sec ?? 15)),
    signature_text: cfg.signature_text || '',
    today_sent: todaySent,
    remaining_today: Math.max(0, dailyLimit - todaySent),
    relay_ready: Boolean(SITE_SYNC_SECRET()),
    relay_host: SITE_PUBLIC_URL,
    updated_at: cfg.updated_at || '',
  };
}

async function sendViaOverseasRelay(payload: Record<string, any>): Promise<{ message_id: string }> {
  const secret = SITE_SYNC_SECRET();
  if (!secret) {
    throw new Error('服务器未配置海外中转密钥 SITE_SYNC_SECRET');
  }
  const resp = await fetch(`${SITE_PUBLIC_URL}/api/internal/smtp-relay`, {
    method: 'POST',
    signal: AbortSignal.timeout(40_000),
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Site-Secret': secret,
    },
    body: JSON.stringify(payload),
  });
  const text = await resp.text();
  let json: any = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text.slice(0, 200) };
  }
  if (!resp.ok || !json?.ok) {
    throw new Error(json?.error || `海外邮件中转异常 (HTTP ${resp.status})`);
  }
  return { message_id: String(json.message_id || '') };
}

function sendViaLocalPythonSmtp(payload: Record<string, any>): Promise<{ message_id: string }> {
  const pyCode = `
import base64, json, re, smtplib, ssl, sys
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

d = json.loads(sys.stdin.read())
host = d["host"]
port = int(d["port"])
username = d["username"]
password = d["password"]
verify_only = bool(d.get("verify_only"))

msg = EmailMessage()
msg_id = ""
if not verify_only:
    from_email = d["from_email"]
    from_name = d.get("from_name") or ""
    domain = from_email.split("@", 1)[1] if "@" in from_email else "dinggangpower.com"
    msg_id = make_msgid(domain=domain)
    msg["From"] = formataddr((from_name, from_email)) if from_name else from_email
    msg["To"] = ", ".join(d["to"])
    if d.get("cc"):
        msg["Cc"] = ", ".join(d["cc"])
    if d.get("reply_to"):
        msg["Reply-To"] = d["reply_to"]
    msg["Subject"] = d["subject"]
    msg["Message-ID"] = msg_id
    msg.set_content(d.get("text") or " ", charset="utf-8")
    if d.get("html"):
        msg.add_alternative(d["html"], subtype="html", charset="utf-8")
    for att in d.get("attachments") or []:
        blob = base64.b64decode(att["content_base64"])
        mime = (att.get("mime_type") or "application/octet-stream").lower()
        mt, st = mime.split("/", 1) if "/" in mime else ("application", "octet-stream")
        msg.add_attachment(blob, maintype=re.sub(r"[^a-z0-9.+-]", "", mt) or "application", subtype=re.sub(r"[^a-z0-9.+-]", "", st) or "octet-stream", filename=att["filename"])

ctx = ssl.create_default_context()
srv = None
try:
    if port == 465:
        srv = smtplib.SMTP_SSL(host, port, timeout=25, context=ctx)
        srv.ehlo()
    else:
        srv = smtplib.SMTP(host, port, timeout=25)
        srv.ehlo()
        srv.starttls(context=ctx)
        srv.ehlo()
    srv.login(username, password)
    if verify_only:
        srv.noop()
        print(json.dumps({"ok": True, "verified": True}))
    else:
        rcpts = list(dict.fromkeys(d["to"] + (d.get("cc") or []) + (d.get("bcc") or [])))
        srv.send_message(msg, from_addr=d["from_email"], to_addrs=rcpts)
        print(json.dumps({"ok": True, "message_id": msg_id}))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
    sys.exit(1)
finally:
    if srv:
        try: srv.quit()
        except Exception: pass
`.trim();

  return new Promise((resolve, reject) => {
    const bin = process.platform === 'win32' ? 'python' : 'python3';
    const child = spawn(bin, ['-c', pyCode], { timeout: 35_000 });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += String(d);
    });
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    child.on('error', (err) => reject(new Error(`本地 SMTP 执行失败: ${err.message}`)));
    child.on('close', (code) => {
      try {
        const parsed = JSON.parse(stdout.trim() || '{}');
        if (code === 0 && parsed.ok) {
          return resolve({ message_id: String(parsed.message_id || '') });
        }
        return reject(new Error(parsed.error || stderr.trim() || `SMTP 发送失败 (code=${code})`));
      } catch {
        return reject(new Error(stderr.trim() || stdout.trim() || `SMTP 发送失败 (code=${code})`));
      }
    });
    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

async function sendViaResend(params: {
  apiKey: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string;
  subject: string;
  text: string;
  html: string;
  attachments: EmailAttachmentInput[];
}): Promise<{ message_id: string }> {
  const fromHeader = params.fromName
    ? `${params.fromName.replace(/["<>]/g, '').trim()} <${params.fromEmail}>`
    : params.fromEmail;
  const body: Record<string, any> = {
    from: fromHeader,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  };
  if (params.cc.length) body.cc = params.cc;
  if (params.bcc.length) body.bcc = params.bcc;
  if (params.replyTo) body.reply_to = params.replyTo;
  if (params.attachments.length) {
    body.attachments = params.attachments.map((a) => ({
      filename: a.filename,
      content: a.content_base64,
    }));
  }
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(25_000),
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const raw = await resp.text();
  let json: any = {};
  try {
    json = JSON.parse(raw);
  } catch {
    json = { message: raw.slice(0, 200) };
  }
  if (!resp.ok) {
    const msg = String(json?.message || json?.error || `Resend HTTP ${resp.status}`);
    if (msg.toLowerCase().includes('domain') && msg.toLowerCase().includes('not verified')) {
      throw new Error(`Resend 发件域名尚未验证：请先在 Resend 后台为 ${params.fromEmail.split('@')[1]} 添加 SPF/DKIM DNS 解析。（${msg}）`);
    }
    throw new Error(`Resend API 发送失败：${msg}`);
  }
  return { message_id: String(json?.id || '') };
}

async function sendViaBrevo(params: {
  apiKey: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string;
  subject: string;
  text: string;
  html: string;
  attachments: EmailAttachmentInput[];
}): Promise<{ message_id: string }> {
  const body: Record<string, any> = {
    sender: { name: params.fromName || params.fromEmail, email: params.fromEmail },
    to: params.to.map((email) => ({ email })),
    subject: params.subject,
    textContent: params.text,
    htmlContent: params.html,
  };
  if (params.cc.length) body.cc = params.cc.map((email) => ({ email }));
  if (params.bcc.length) body.bcc = params.bcc.map((email) => ({ email }));
  if (params.replyTo) body.replyTo = { email: params.replyTo };
  if (params.attachments.length) {
    body.attachment = params.attachments.map((a) => ({
      name: a.filename,
      content: a.content_base64,
    }));
  }
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    signal: AbortSignal.timeout(25_000),
    headers: {
      'api-key': params.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const raw = await resp.text();
  let json: any = {};
  try {
    json = JSON.parse(raw);
  } catch {
    json = { message: raw.slice(0, 200) };
  }
  if (!resp.ok) {
    throw new Error(`Brevo API 发送失败：${json?.message || json?.code || `HTTP ${resp.status}`}`);
  }
  return { message_id: String(json?.messageId || '') };
}

export async function dispatchEmail(
  cfg: EmailConfigRow,
  msg: {
    to: string[];
    cc: string[];
    bcc: string[];
    subject: string;
    text: string;
    attachments: EmailAttachmentInput[];
    verifyOnly?: boolean;
  }
): Promise<{ message_id: string; from_email: string; provider: EmailProvider }> {
  const provider = cfg.provider || 'gmail';
  const fromName = String(cfg.from_name || 'Leo | Dinggang Power').trim();
  const replyTo = EMAIL_RE.test(cfg.reply_to || '') ? cfg.reply_to.trim() : '';
  const html = textToCleanBusinessHtml(msg.text);

  if (provider === 'gmail') {
    const gmailUser = String(cfg.gmail_user || '').trim();
    const gmailPass = String(cfg.gmail_app_password || '').replace(/\s+/g, '');
    if (!EMAIL_RE.test(gmailUser) || !gmailPass) {
      throw new Error('请先在「公司与系统设置」配置 Gmail 邮箱与 16 位应用专用密码');
    }
    const res = await sendViaOverseasRelay({
      host: 'smtp.gmail.com',
      port: 465,
      username: gmailUser,
      password: gmailPass,
      verify_only: Boolean(msg.verifyOnly),
      from_name: fromName,
      from_email: gmailUser,
      reply_to: replyTo || gmailUser,
      to: msg.to,
      cc: msg.cc,
      bcc: msg.bcc,
      subject: msg.subject,
      text: msg.text,
      html,
      attachments: msg.attachments,
    });
    return { message_id: res.message_id, from_email: gmailUser, provider };
  }

  if (provider === 'resend') {
    const apiKey = String(cfg.resend_api_key || '').trim();
    const fromEmail = String(cfg.from_email || '').trim();
    if (!apiKey || !EMAIL_RE.test(fromEmail)) {
      throw new Error('请先配置有效的 Resend API Key 与发件邮箱');
    }
    const res = await sendViaResend({
      apiKey,
      fromName,
      fromEmail,
      to: msg.to,
      cc: msg.cc,
      bcc: msg.bcc,
      replyTo: replyTo || fromEmail,
      subject: msg.subject,
      text: msg.text,
      html,
      attachments: msg.attachments,
    });
    return { message_id: res.message_id, from_email: fromEmail, provider };
  }

  if (provider === 'brevo') {
    const apiKey = String(cfg.brevo_api_key || '').trim();
    const fromEmail = String(cfg.from_email || '').trim();
    if (!apiKey || !EMAIL_RE.test(fromEmail)) {
      throw new Error('请先配置有效的 Brevo API Key 与发件邮箱');
    }
    const res = await sendViaBrevo({
      apiKey,
      fromName,
      fromEmail,
      to: msg.to,
      cc: msg.cc,
      bcc: msg.bcc,
      replyTo: replyTo || fromEmail,
      subject: msg.subject,
      text: msg.text,
      html,
      attachments: msg.attachments,
    });
    return { message_id: res.message_id, from_email: fromEmail, provider };
  }

  // Generic SMTP
  const host = String(cfg.smtp_host || '').trim().toLowerCase();
  const port = Number(cfg.smtp_port || 465);
  const user = String(cfg.smtp_user || '').trim();
  const pass = String(cfg.smtp_pass || '').trim();
  const fromEmail = EMAIL_RE.test(cfg.from_email || '') ? cfg.from_email.trim() : user;
  if (!ALLOWED_SMTP_HOSTS.has(host)) {
    throw new Error(`暂不支持该 SMTP 主机：${host}`);
  }
  if (!user || !pass) {
    throw new Error('请先填写完整的 SMTP 账号与授权密码');
  }
  const relayPayload = {
    host,
    port: port === 587 ? 587 : 465,
    username: user,
    password: pass,
    verify_only: Boolean(msg.verifyOnly),
    from_name: fromName,
    from_email: fromEmail,
    reply_to: replyTo || fromEmail,
    to: msg.to,
    cc: msg.cc,
    bcc: msg.bcc,
    subject: msg.subject,
    text: msg.text,
    html,
    attachments: msg.attachments,
  };
  const useRelay = cfg.smtp_use_relay === 1 || OVERSEAS_SMTP_HOSTS.has(host);
  const res = useRelay ? await sendViaOverseasRelay(relayPayload) : await sendViaLocalPythonSmtp(relayPayload);
  return { message_id: res.message_id, from_email: fromEmail, provider: 'smtp' };
}

function parseAttachments(rawList: unknown): {
  items: EmailAttachmentInput[];
  meta: { filename: string; size: number; mime_type: string }[];
} {
  if (!Array.isArray(rawList) || rawList.length === 0) return { items: [], meta: [] };
  if (rawList.length > 3) {
    throw new Error('单封邮件最多添加 3 个附件');
  }
  const items: EmailAttachmentInput[] = [];
  const meta: { filename: string; size: number; mime_type: string }[] = [];
  let totalBytes = 0;
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const filename = String((raw as any).filename || 'attachment')
      .replace(/[\r\n/\\<>:"|?*]+/g, '_')
      .trim()
      .slice(0, 140);
    const b64 = stripBase64Prefix(String((raw as any).content_base64 || ''));
    if (!filename || !b64) continue;
    const buf = Buffer.from(b64, 'base64');
    totalBytes += buf.length;
    if (totalBytes > 10 * 1024 * 1024) {
      throw new Error('附件总大小不能超过 10MB');
    }
    const mime_type = String((raw as any).mime_type || 'application/octet-stream').trim().slice(0, 100);
    items.push({ filename, content_base64: b64, mime_type });
    meta.push({ filename, size: buf.length, mime_type });
  }
  return { items, meta };
}

export function registerEmailSenderRoutes(
  app: express.Express,
  requireSalesOrAdmin: express.RequestHandler,
  requireAdmin: express.RequestHandler,
  isAdmin: (req: express.Request) => boolean
) {
  // Read safe email config & today's quota status
  app.get('/api/email/config', requireSalesOrAdmin, (_req, res) => {
    const cfg = getEmailConfigRow();
    res.json(buildPublicConfig(cfg));
  });

  // Update email config (Admin only)
  app.put('/api/email/config', requireAdmin, (req, res) => {
    const cur = getEmailConfigRow();
    const b = req.body || {};

    const providerRaw = String(b.provider ?? cur.provider ?? 'gmail').trim().toLowerCase();
    const provider: EmailProvider =
      providerRaw === 'resend' || providerRaw === 'brevo' || providerRaw === 'smtp' ? providerRaw : 'gmail';

    const enabled = b.enabled === undefined ? cur.enabled : b.enabled ? 1 : 0;
    const fromName = String(b.from_name ?? cur.from_name ?? '').trim().slice(0, 100);
    const fromEmail = String(b.from_email ?? cur.from_email ?? '').trim().slice(0, 120);
    const replyTo = String(b.reply_to ?? cur.reply_to ?? '').trim().slice(0, 120);
    const bccSelf = b.bcc_self === undefined ? cur.bcc_self : b.bcc_self ? 1 : 0;

    const gmailUser = String(b.gmail_user ?? cur.gmail_user ?? '').trim().slice(0, 120);
    // Strip spaces Google inserts in 16-char App Passwords (e.g. "abcd efgh ijkl mnop")
    let gmailAppPassword = cur.gmail_app_password;
    if (b.clear_gmail_password) {
      gmailAppPassword = '';
    } else if (typeof b.gmail_app_password === 'string' && b.gmail_app_password.trim()) {
      gmailAppPassword = b.gmail_app_password.replace(/\s+/g, '').slice(0, 120);
    }

    let resendApiKey = cur.resend_api_key;
    if (b.clear_resend_key) {
      resendApiKey = '';
    } else if (typeof b.resend_api_key === 'string' && b.resend_api_key.trim()) {
      resendApiKey = b.resend_api_key.trim().slice(0, 200);
    }

    let brevoApiKey = cur.brevo_api_key;
    if (b.clear_brevo_key) {
      brevoApiKey = '';
    } else if (typeof b.brevo_api_key === 'string' && b.brevo_api_key.trim()) {
      brevoApiKey = b.brevo_api_key.trim().slice(0, 200);
    }

    const smtpHost = String(b.smtp_host ?? cur.smtp_host ?? 'smtp.qiye.aliyun.com').trim().toLowerCase().slice(0, 120);
    const smtpPort = Number(b.smtp_port ?? cur.smtp_port ?? 465) === 587 ? 587 : 465;
    const smtpUser = String(b.smtp_user ?? cur.smtp_user ?? '').trim().slice(0, 120);
    let smtpPass = cur.smtp_pass;
    if (b.clear_smtp_pass) {
      smtpPass = '';
    } else if (typeof b.smtp_pass === 'string' && b.smtp_pass.trim()) {
      smtpPass = b.smtp_pass.trim().slice(0, 200);
    }
    const smtpUseRelay = b.smtp_use_relay === undefined ? cur.smtp_use_relay : b.smtp_use_relay ? 1 : 0;

    const dailyLimit = Math.min(300, Math.max(5, Number(b.daily_limit ?? cur.daily_limit ?? 35) || 35));
    const minIntervalSec = Math.min(300, Math.max(0, Number(b.min_interval_sec ?? cur.min_interval_sec ?? 15) || 0));
    const signatureText = String(b.signature_text ?? cur.signature_text ?? '').slice(0, 1500);

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE email_config SET
          enabled = ?,
          provider = ?,
          from_name = ?,
          from_email = ?,
          reply_to = ?,
          bcc_self = ?,
          gmail_user = ?,
          gmail_app_password = ?,
          resend_api_key = ?,
          brevo_api_key = ?,
          smtp_host = ?,
          smtp_port = ?,
          smtp_user = ?,
          smtp_pass = ?,
          smtp_use_relay = ?,
          daily_limit = ?,
          min_interval_sec = ?,
          signature_text = ?,
          updated_at = datetime('now', 'localtime')
        WHERE id = 1
      `).run(
        enabled,
        provider,
        fromName,
        fromEmail,
        replyTo,
        bccSelf,
        gmailUser,
        gmailAppPassword,
        resendApiKey,
        brevoApiKey,
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        smtpUseRelay,
        dailyLimit,
        minIntervalSec,
        signatureText
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true, ...buildPublicConfig(getEmailConfigRow()) });
  });

  // Test connection or send a real test email (Admin only)
  app.post('/api/email/test', requireAdmin, async (req, res) => {
    const saved = getEmailConfigRow();
    const b = req.body || {};

    // Allow testing unsaved form overrides without persisting yet
    const effective: EmailConfigRow = {
      ...saved,
      enabled: 1,
      provider: (['gmail', 'resend', 'brevo', 'smtp'].includes(String(b.provider || '').toLowerCase())
        ? String(b.provider).toLowerCase()
        : saved.provider) as EmailProvider,
      from_name: typeof b.from_name === 'string' && b.from_name.trim() ? b.from_name.trim() : saved.from_name,
      from_email: typeof b.from_email === 'string' && b.from_email.trim() ? b.from_email.trim() : saved.from_email,
      reply_to: typeof b.reply_to === 'string' && b.reply_to.trim() ? b.reply_to.trim() : saved.reply_to,
      gmail_user: typeof b.gmail_user === 'string' && b.gmail_user.trim() ? b.gmail_user.trim() : saved.gmail_user,
      gmail_app_password:
        typeof b.gmail_app_password === 'string' && b.gmail_app_password.trim()
          ? b.gmail_app_password.replace(/\s+/g, '')
          : saved.gmail_app_password,
      resend_api_key:
        typeof b.resend_api_key === 'string' && b.resend_api_key.trim()
          ? b.resend_api_key.trim()
          : saved.resend_api_key,
      brevo_api_key:
        typeof b.brevo_api_key === 'string' && b.brevo_api_key.trim()
          ? b.brevo_api_key.trim()
          : saved.brevo_api_key,
      smtp_host: typeof b.smtp_host === 'string' && b.smtp_host.trim() ? b.smtp_host.trim().toLowerCase() : saved.smtp_host,
      smtp_port: b.smtp_port ? (Number(b.smtp_port) === 587 ? 587 : 465) : saved.smtp_port,
      smtp_user: typeof b.smtp_user === 'string' && b.smtp_user.trim() ? b.smtp_user.trim() : saved.smtp_user,
      smtp_pass: typeof b.smtp_pass === 'string' && b.smtp_pass.trim() ? b.smtp_pass.trim() : saved.smtp_pass,
      smtp_use_relay: b.smtp_use_relay === undefined ? saved.smtp_use_relay : b.smtp_use_relay ? 1 : 0,
    };

    const verifyOnly = Boolean(b.verify_only) && (effective.provider === 'gmail' || effective.provider === 'smtp');
    const defaultTo = effective.provider === 'gmail' ? effective.gmail_user : effective.reply_to || effective.from_email;
    const toList = cleanEmailList(b.test_to || defaultTo, 1);

    if (!verifyOnly && !toList.length) {
      return res.status(400).json({ ok: false, error: '请填写有效的测试收件人邮箱' });
    }

    const nowStr = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
    const subject = `[Dinggang ERP Test] 邮件 API 发信通道测试成功 (${effective.provider.toUpperCase()})`;
    const text = [
      '您好！这是一封来自「鼎钢卓越外贸 ERP 系统」的自动测试邮件。',
      '',
      `• 发信通道：${effective.provider.toUpperCase()}${effective.provider === 'gmail' ? ' (海外服务器安全中转 -> smtp.gmail.com:465)' : ''}`,
      `• 发件人：${effective.from_name || 'Dinggang Power'} <${effective.provider === 'gmail' ? effective.gmail_user : effective.from_email}>`,
      `• 回复邮箱 (Reply-To)：${effective.reply_to || effective.gmail_user || effective.from_email}`,
      `• 发送时间：${nowStr} (UTC+8)`,
      '',
      '看到这封邮件说明 ERP 的「海外找客」模块已可以直接免客户端一键发出开发信，且发出记录会自动沉淀进系统！',
      '',
      '— Chengdu Dinggang Zhuoyue Technology Co., Ltd. | https://www.dinggangpower.com',
    ].join('\n');

    try {
      const result = await dispatchEmail(effective, {
        to: toList,
        cc: [],
        bcc: [],
        subject,
        text,
        attachments: [],
        verifyOnly,
      });
      res.json({
        ok: true,
        verified_only: verifyOnly,
        provider: result.provider,
        from_email: result.from_email,
        to: toList[0] || '',
        message_id: result.message_id,
        message: verifyOnly
          ? `连接认证成功！（${effective.provider.toUpperCase()} 账号密码验证通过）`
          : `测试邮件已成功发送至 ${toList[0]}，请检查收件箱！`,
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || '测试发信失败' });
    }
  });

  // Send outreach / business email directly from ERP (no local mail client!)
  app.post('/api/email/send', requireSalesOrAdmin, async (req, res) => {
    const cfg = getEmailConfigRow();
    const status = isProviderConfigured(cfg);
    if (!status.configured) {
      return res.status(400).json({ error: status.reason || '尚未配置发信邮箱，请联系管理员在「公司与系统设置」中配置' });
    }

    const b = req.body || {};
    const toList = cleanEmailList(b.to, 5);
    const ccList = cleanEmailList(b.cc, 5);
    const subject = String(b.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
    let bodyText = String(b.body || b.text || '').trim();
    const leadId = b.lead_id ? Number(b.lead_id) : null;
    const customerIdInput = b.customer_id ? Number(b.customer_id) : null;
    const orderId = b.order_id ? Number(b.order_id) : null;
    const templateId = b.template_id ? Number(b.template_id) : null;
    const sendMode = String(b.send_mode || 'manual').trim().slice(0, 32) || 'manual';
    const forceResend = Boolean(b.force_resend);

    if (!toList.length) {
      return res.status(400).json({ error: '请至少选择一个有效的收件人邮箱' });
    }
    if (!subject || !bodyText) {
      return res.status(400).json({ error: '邮件主题与正文不能为空' });
    }

    // Verify lead access if lead_id specified
    let leadRow: any = null;
    if (leadId) {
      leadRow = db.prepare('SELECT id, company_name, country_code, tags, outreach_status, crm_customer_id, owner_id FROM lead_prospects WHERE id = ?').get(leadId);
      if (!leadRow) return res.status(404).json({ error: '线索不存在' });
      if (!isAdmin(req) && Number(leadRow.owner_id) !== req.user!.uid) {
        return res.status(403).json({ error: '无权操作他人线索' });
      }
    }

    // 1. Daily anti-ban quota check
    const todaySent = getTodaySentCount();
    const dailyLimit = Math.max(1, Number(cfg.daily_limit || 35));
    if (todaySent >= dailyLimit) {
      return res.status(429).json({
        error: `已达到今日安全发信上限（${todaySent}/${dailyLimit} 封），为保护发件邮箱信誉今日暂停发送，可在「公司与系统设置」调整限额。`,
      });
    }

    // 2. Minimum send interval guard (anti-double-click & anti-spam)
    const minInterval = Math.max(0, Number(cfg.min_interval_sec ?? 15));
    if (minInterval > 0) {
      const lastRow = db
        .prepare("SELECT created_at, CAST((julianday('now', 'localtime') - julianday(created_at)) * 86400 AS INTEGER) AS diff_sec FROM email_send_logs WHERE user_id = ? AND status = 'sent' ORDER BY id DESC LIMIT 1")
        .get(req.user!.uid) as { diff_sec?: number } | undefined;
      if (lastRow && typeof lastRow.diff_sec === 'number' && lastRow.diff_sec >= 0 && lastRow.diff_sec < minInterval) {
        const wait = minInterval - lastRow.diff_sec;
        return res.status(429).json({
          error: `发送过于频繁，为防触发邮箱风控请等待 ${wait} 秒后再发送下一封`,
          retry_after_sec: wait,
        });
      }
    }

    // 3. Duplicate send protection within 24 hours for same recipient
    if (!forceResend) {
      const primaryTo = toList[0].toLowerCase();
      const dup = db
        .prepare(`
          SELECT id, subject, created_at
          FROM email_send_logs
          WHERE status = 'sent'
            AND LOWER(to_emails) LIKE ?
            AND datetime(created_at) >= datetime('now', 'localtime', '-24 hours')
          ORDER BY id DESC
          LIMIT 1
        `)
        .get(`%${primaryTo}%`) as { id: number; subject: string; created_at: string } | undefined;
      if (dup) {
        return res.status(409).json({
          code: 'DUPLICATE_RECENT',
          error: `24 小时内（${dup.created_at}）已向 ${toList[0]} 发送过邮件「${dup.subject.slice(0, 50)}」，为免重复打扰客户，如确需重发请点击确认重发。`,
          last_sent_at: dup.created_at,
        });
      }
    }

    // 4. Parse attachments (up to 3 files, total <= 10MB)
    let attachments: EmailAttachmentInput[] = [];
    let attMeta: { filename: string; size: number; mime_type: string }[] = [];
    try {
      const parsed = parseAttachments(b.attachments);
      attachments = parsed.items;
      attMeta = parsed.meta;
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || '附件处理失败' });
    }

    // Append custom signature if configured and not already in body
    const sig = String(cfg.signature_text || '').trim();
    if (sig && !bodyText.includes(sig.slice(0, 24))) {
      bodyText = `${bodyText}\n\n--\n${sig}`;
    }

    // Optional BCC self (helpful for Resend/Brevo so Gmail inbox keeps a record; skip for Gmail since Sent folder already saves it)
    const bccList: string[] = [];
    if (cfg.bcc_self === 1 && cfg.provider !== 'gmail') {
      const selfAddr = EMAIL_RE.test(cfg.reply_to || '') ? cfg.reply_to.trim() : cfg.gmail_user.trim();
      if (selfAddr && !toList.some((x) => x.toLowerCase() === selfAddr.toLowerCase())) {
        bccList.push(selfAddr);
      }
    }

    const effectiveCustomerId = customerIdInput || (leadRow?.crm_customer_id ? Number(leadRow.crm_customer_id) : null);
    const fromEmailLog = cfg.provider === 'gmail' ? cfg.gmail_user : cfg.from_email;

    try {
      const sent = await dispatchEmail(cfg, {
        to: toList,
        cc: ccList,
        bcc: bccList,
        subject,
        text: bodyText,
        attachments,
      });

      let logId = 0;
      db.exec('BEGIN');
      try {
        const info = db
          .prepare(`
            INSERT INTO email_send_logs (
              provider, from_email, to_emails, cc_emails, reply_to, subject, body_text,
              attachments_json, status, message_id, error_message, lead_id, customer_id, order_id, user_id,
              template_id, country_code, lead_tags, send_mode
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, '', ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            sent.provider,
            sent.from_email,
            toList.join(', '),
            ccList.join(', '),
            cfg.reply_to || sent.from_email,
            subject,
            bodyText,
            JSON.stringify(attMeta),
            sent.message_id,
            leadId,
            effectiveCustomerId,
            orderId,
            req.user!.uid,
            templateId,
            leadRow?.country_code || '',
            leadRow?.tags || '',
            sendMode
          );
        logId = Number(info.lastInsertRowid);

        if (leadId && leadRow) {
          db.prepare(`
            UPDATE lead_prospects SET
              outreach_status = CASE WHEN outreach_status = 'new' THEN 'contacted' ELSE outreach_status END,
              contacted_at = datetime('now', 'localtime'),
              updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(leadId);
        }

        if (effectiveCustomerId) {
          const attDesc = attMeta.length ? ` | 附件: ${attMeta.map((a) => a.filename).join(', ')}` : '';
          db.prepare('INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)').run(
            effectiveCustomerId,
            `【ERP直发邮件/${sent.provider.toUpperCase()}】收件人: ${toList.join(', ')} | 主题: ${subject}${attDesc}`,
            '关注客户邮件回复，3 天未复可在 WhatsApp 轻度跟进'
          );
        }
        db.exec('COMMIT');
      } catch (dbErr) {
        db.exec('ROLLBACK');
        throw dbErr;
      }

      const newTodaySent = todaySent + 1;
      res.json({
        ok: true,
        log_id: logId,
        provider: sent.provider,
        from_email: sent.from_email,
        to: toList,
        cc: ccList,
        message_id: sent.message_id,
        today_sent: newTodaySent,
        daily_limit: dailyLimit,
        remaining_today: Math.max(0, dailyLimit - newTodaySent),
      });
    } catch (err: any) {
      const errMsg = String(err?.message || '邮件发送失败').slice(0, 500);
      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO email_send_logs (
            provider, from_email, to_emails, cc_emails, reply_to, subject, body_text,
            attachments_json, status, message_id, error_message, lead_id, customer_id, order_id, user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'failed', '', ?, ?, ?, ?, ?)
        `).run(
          cfg.provider,
          fromEmailLog,
          toList.join(', '),
          ccList.join(', '),
          cfg.reply_to || fromEmailLog,
          subject,
          bodyText,
          JSON.stringify(attMeta),
          errMsg,
          leadId,
          effectiveCustomerId,
          orderId,
          req.user!.uid
        );
        db.exec('COMMIT');
      } catch {
        db.exec('ROLLBACK');
      }
      res.status(502).json({ error: errMsg });
    }
  });

  // Query sent email history (scoped by lead/customer or recent global)
  app.get('/api/email/logs', requireSalesOrAdmin, (req, res) => {
    const leadId = req.query.lead_id ? Number(req.query.lead_id) : null;
    const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
    const limit = Math.min(100, Math.max(5, Number(req.query.limit || 30) || 30));

    const where: string[] = [];
    const args: any[] = [];
    if (!isAdmin(req)) {
      where.push('l.user_id = ?');
      args.push(req.user!.uid);
    }
    if (leadId) {
      where.push('l.lead_id = ?');
      args.push(leadId);
    }
    if (customerId) {
      where.push('l.customer_id = ?');
      args.push(customerId);
    }

    const sql = `
      SELECT
        l.id, l.provider, l.from_email, l.to_emails, l.cc_emails, l.reply_to,
        l.subject, l.body_text, l.attachments_json, l.status, l.message_id, l.error_message,
        l.lead_id, l.customer_id, l.order_id, l.user_id, l.created_at,
        p.company_name AS lead_company
      FROM email_send_logs l
      LEFT JOIN lead_prospects p ON p.id = l.lead_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY l.id DESC
      LIMIT ?
    `;
    const rows = db.prepare(sql).all(...args, limit) as any[];
    const items = rows.map((r) => {
      let attachments: any[] = [];
      try {
        attachments = JSON.parse(r.attachments_json || '[]');
      } catch {
        attachments = [];
      }
      return {
        ...r,
        attachments,
      };
    });
    res.json({ items, today_sent: getTodaySentCount() });
  });

  // ------------------------------------------------------------------
  // Editable Email Templates (Company Intro Letter & Outreach Templates)
  // ------------------------------------------------------------------
  const DEFAULT_EMAIL_TEMPLATES = [
    {
      name: '公司正式介绍信（海外经销商合作 · 默认推荐）',
      category: 'intro',
      lang: 'en',
      target_countries: 'GH,NG,KE,ZA,TZ,PH,ID,AE,SA',
      is_default: 1,
      subject: 'Factory-direct diesel generator supply for {{company}} ({{country}})',
      body: `Hello {{company}} Team,

I came across {{company}} while looking at power equipment suppliers in {{city}}, {{country}}{{brands_note}}. I am reaching out from Chengdu Dinggang Zhuoyue Technology Co., Ltd. (Dinggang Power) in China to introduce ourselves as a direct diesel generator assembly and export partner.

We work primarily with local equipment dealers, wholesalers, and project contractors, focusing on reliable, easy-to-service generator sets built for demanding field conditions:

- Power Range: 15kVA to 2500kVA (50Hz / 60Hz, 400/230V)
- Engine Options: Genuine Cummins (DCEC/CCEC), Perkins, Weichai, Yuchai, Shangchai (SDEC), and economical 4-cylinder series
- Alternators & Build: Brushless alternators matched to your market tier — from 100% pure copper options (Wuxi Faraday / Stamford / Leroy-Somer) to budget-friendly commercial builds, always clearly specified on every quote; paired with digital auto-start & protection control panels, available in open-frame, rainproof silent canopy, mobile trailer, and containerized types
- Factory Quality Control: Pre-shipment running inspection and load-bank test video (up to 110% load) provided before shipping to {{port}}

We are not asking to replace your current suppliers—many of our dealer partners first keep us as a backup source to compare wholesale FOB/CIF {{port}} pricing and delivery lead times (typically 12–18 days for standard models).

If you share 2 or 3 kVA ratings that move fastest for you in {{country}}, I would be glad to send a clean side-by-side wholesale price sheet and spec catalog for your reference.

Best regards,

Leo
Export Sales | Dinggang Power
Chengdu Dinggang Zhuoyue Technology Co., Ltd.
WhatsApp / Tel: +86 17711023885
Email: dinggang4500@gmail.com
Website: https://www.dinggangpower.com`,
    },
    {
      name: '主流机型参考价对比开发信（适合询价跟进）',
      category: 'price_compare',
      lang: 'en',
      target_countries: '',
      is_default: 0,
      subject: 'Wholesale dealer price reference — Cummins / Perkins / Weichai gensets ({{port}})',
      body: `Hello {{company}} Team,

Following up from Dinggang Power (Chengdu, China){{brands_note}}. For quick dealer margin comparison in {{country}}, here are a few standard factory-direct reference configurations (50Hz 400/230V, brushless alternator tiers clearly specified per quote):

{{price_lines}}

All sets are available in open-frame or 1.5mm/2.0mm weatherproof silent canopy with digital auto-start control panel, optional ATS auto-transfer switch, and 50°C tropical radiator. Pre-shipment running inspection and load-bank test video (up to 110% load) are available before shipping to {{port}}.

Let me know which kVA ratings you move most regularly and I will send an updated FOB / CIF {{port}} wholesale sheet within 24 hours.

Best regards,

Leo
Export Sales | Dinggang Power
WhatsApp / Tel: +86 17711023885
Email: dinggang4500@gmail.com
Website: https://www.dinggangpower.com`,
    },
    {
      name: '公司正式介绍信（法语 · 西非法语邻国 CI/TG/BJ/CM 自动匹配）',
      category: 'intro',
      lang: 'fr',
      target_countries: 'CI,TG,BJ,CM,SN',
      is_default: 0,
      subject: 'Partenaire usine pour groupes électrogènes diesel — {{company}} ({{country}})',
      body: `Bonjour l'équipe {{company}},

En recherchant des spécialistes d'équipements électriques à {{city}}, {{country}}, j'ai découvert votre entreprise{{brands_note_fr}}. Je vous écris de la part de Chengdu Dinggang Zhuoyue Technology Co., Ltd. (Dinggang Power) en Chine, assembleur et exportateur direct de groupes électrogènes diesel.

Nous collaborons principalement avec des distributeurs locaux, revendeurs et entreprises d'ingénierie en Afrique de l'Ouest, avec des machines fiables et faciles à entretenir :

- Gamme de puissance : 15 kVA à 2500 kVA (50 Hz / 60 Hz, 400/230V)
- Motorisations disponibles : Cummins d'origine (DCEC/CCEC), Perkins, Weichai, Yuchai, Shangchai (SDEC) ainsi que notre gamme économique 4 cylindres
- Alternateurs & configurations : Alternateurs sans balais (brushless) adaptés à votre positionnement marché — des modèles 100 % cuivre pur (Wuxi Faraday / Stamford / Leroy-Somer) aux versions commerciales économiques, toujours clairement détaillés sur chaque devis ; coffret de commande numérique avec démarrage automatique et protections, versions ouvertes, insonorisées étanches, sur remorque ou conteneurisées
- Contrôle qualité usine : Essai de fonctionnement et vidéo de test en charge (jusqu'à 110 %) fournis avant expédition vers {{port}}

Nous ne cherchons pas à remplacer immédiatement vos fournisseurs actuels : beaucoup de nos partenaires distributeurs nous utilisent d'abord comme source secondaire pour comparer les tarifs grossistes FOB/CIF {{port}} et nos délais de livraison (généralement 12 à 18 jours pour les modèles standards).

Si vous pouvez m'indiquer les 2 ou 3 puissances (kVA) qui tournent le plus vite chez vous en {{country}}, je serais ravi de vous envoyer un tableau comparatif clair de nos prix usine et notre catalogue technique.

Cordialement,

Leo
Export Sales | Dinggang Power
Chengdu Dinggang Zhuoyue Technology Co., Ltd.
WhatsApp / Tél. : +86 17711023885
E-mail : dinggang4500@gmail.com
Site web : https://www.dinggangpower.com`,
    },
    {
      name: '5 天未回二次轻跟进（英文 · 自动轻提醒）',
      category: 'followup',
      lang: 'en',
      target_countries: 'GH,NG,KE,ZA,TZ,PH,ID,AE,SA',
      is_default: 0,
      subject: 'Re: Factory-direct diesel generator supply for {{company}} ({{country}})',
      body: `Hello {{company}} Team,

Just following up briefly on my note from last week regarding factory-direct diesel generator supply (15kVA–2500kVA) to {{port}}.

No rush at all—if you have 2 or 3 fast-moving kVA sizes you'd like to benchmark for {{country}}, simply reply with the kVA numbers (or message me on WhatsApp at +86 17711023885) and I will send a clean FOB/CIF comparison sheet for your file.

Best regards,

Leo
Dinggang Power | https://www.dinggangpower.com
WhatsApp: +86 17711023885`,
    },
    {
      name: '5 天未回二次轻跟进（法语 · 西非法语国自动轻提醒）',
      category: 'followup',
      lang: 'fr',
      target_countries: 'CI,TG,BJ,CM,SN',
      is_default: 0,
      subject: 'Re: Partenaire usine pour groupes électrogènes diesel — {{company}} ({{country}})',
      body: `Bonjour l'équipe {{company}},

Je me permets une courte relance suite à mon message de la semaine dernière concernant nos groupes électrogènes diesel en prix direct usine (15 kVA – 2500 kVA) vers {{port}}.

Sans aucune urgence : si vous souhaitez comparer nos prix FOB/CIF sur 2 ou 3 puissances (kVA) très demandées en {{country}}, répondez-moi simplement avec les kVA souhaités (ou sur WhatsApp au +86 17711023885) et je vous enverrai une fiche tarifaire claire.

Cordialement,

Leo
Dinggang Power | https://www.dinggangpower.com
WhatsApp : +86 17711023885`,
    },
  ];

  function ensureSeedEmailTemplates() {
    const existing = db.prepare('SELECT id, category, lang FROM email_templates').all() as { id: number; category: string; lang: string }[];
    db.exec('BEGIN');
    try {
      const ins = db.prepare(
        'INSERT INTO email_templates (name, category, lang, target_countries, subject, body, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      if (existing.length === 0) {
        for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
          ins.run(tpl.name, tpl.category, tpl.lang, tpl.target_countries, tpl.subject, tpl.body, tpl.is_default);
        }
      } else {
        // Non-destructively backfill newly introduced language / follow-up templates if missing
        for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
          const alreadyHas = existing.some(
            (e) => e.category === tpl.category && (e.lang || 'en') === tpl.lang
          );
          if (!alreadyHas) {
            ins.run(tpl.name, tpl.category, tpl.lang, tpl.target_countries, tpl.subject, tpl.body, 0);
          }
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw e;
    }
  }

  function listEmailTemplates() {
    ensureSeedEmailTemplates();
    const rows = db
      .prepare('SELECT * FROM email_templates ORDER BY is_default DESC, id ASC')
      .all() as any[];
    return rows.map((r) => ({
      ...r,
      is_default: Boolean(r.is_default),
    }));
  }

  // Ensure built-in EN/FR intro & follow-up templates exist immediately on boot
  ensureSeedEmailTemplates();

  app.get('/api/email/templates', requireSalesOrAdmin, (_req, res) => {
    res.json({ items: listEmailTemplates() });
  });

  app.post('/api/email/templates', requireSalesOrAdmin, (req, res) => {
    ensureSeedEmailTemplates();
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const category = String(b.category || 'intro').trim() || 'intro';
    const lang = String(b.lang || 'en').trim().toLowerCase() || 'en';
    const targetCountries = String(b.target_countries || '').trim().toUpperCase();
    const subject = String(b.subject || '').trim();
    const bodyText = String(b.body || '').trim();
    const isDefault = b.is_default ? 1 : 0;

    if (!name) return res.status(400).json({ error: '模板名称不能为空' });
    if (!subject) return res.status(400).json({ error: '邮件主题不能为空' });
    if (!bodyText) return res.status(400).json({ error: '邮件正文不能为空' });

    db.exec('BEGIN');
    try {
      if (isDefault) {
        db.prepare('UPDATE email_templates SET is_default = 0').run();
      }
      const info = db
        .prepare(
          "INSERT INTO email_templates (name, category, lang, target_countries, subject, body, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))"
        )
        .run(name, category, lang, targetCountries, subject, bodyText, isDefault);
      db.exec('COMMIT');
      const created = db.prepare('SELECT * FROM email_templates WHERE id = ?').get(Number(info.lastInsertRowid)) as any;
      res.json({ ok: true, item: { ...created, is_default: Boolean(created.is_default) }, items: listEmailTemplates() });
    } catch (err: any) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({ error: err?.message || '保存模板失败' });
    }
  });

  app.put('/api/email/templates/:id', requireSalesOrAdmin, (req, res) => {
    ensureSeedEmailTemplates();
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: '无效的模板 ID' });
    const existing = db.prepare('SELECT * FROM email_templates WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '模板不存在' });

    const b = req.body || {};
    const name = b.name !== undefined ? String(b.name).trim() : existing.name;
    const category = b.category !== undefined ? String(b.category).trim() || 'intro' : existing.category;
    const lang = b.lang !== undefined ? String(b.lang).trim().toLowerCase() || 'en' : existing.lang || 'en';
    const targetCountries =
      b.target_countries !== undefined
        ? String(b.target_countries).trim().toUpperCase()
        : existing.target_countries || '';
    const subject = b.subject !== undefined ? String(b.subject).trim() : existing.subject;
    const bodyText = b.body !== undefined ? String(b.body).trim() : existing.body;
    const isDefault = b.is_default !== undefined ? (b.is_default ? 1 : 0) : existing.is_default;

    if (!name || !subject || !bodyText) {
      return res.status(400).json({ error: '模板名称、主题和正文均不能为空' });
    }

    db.exec('BEGIN');
    try {
      if (isDefault) {
        db.prepare('UPDATE email_templates SET is_default = 0 WHERE id != ?').run(id);
      }
      db.prepare(
        "UPDATE email_templates SET name = ?, category = ?, lang = ?, target_countries = ?, subject = ?, body = ?, is_default = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      ).run(name, category, lang, targetCountries, subject, bodyText, isDefault, id);
      db.exec('COMMIT');
      const updated = db.prepare('SELECT * FROM email_templates WHERE id = ?').get(id) as any;
      res.json({ ok: true, item: { ...updated, is_default: Boolean(updated.is_default) }, items: listEmailTemplates() });
    } catch (err: any) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({ error: err?.message || '更新模板失败' });
    }
  });

  app.delete('/api/email/templates/:id', requireSalesOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: '无效的模板 ID' });
    const existing = db.prepare('SELECT * FROM email_templates WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '模板不存在' });
    const total = Number((db.prepare('SELECT COUNT(*) AS c FROM email_templates').get() as any)?.c || 0);
    if (total <= 1) {
      return res.status(400).json({ error: '至少保留 1 个邮件模板，如需更换可直接编辑现有模板' });
    }

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM email_templates WHERE id = ?').run(id);
      if (existing.is_default) {
        db.prepare('UPDATE email_templates SET is_default = 1 WHERE id = (SELECT id FROM email_templates ORDER BY id ASC LIMIT 1)').run();
      }
      db.exec('COMMIT');
      res.json({ ok: true, items: listEmailTemplates() });
    } catch (err: any) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      res.status(500).json({ error: err?.message || '删除模板失败' });
    }
  });
}
