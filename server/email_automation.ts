import type express from 'express';
import { db } from './db.js';
import { COUNTRY_PRESETS, classifyAndTagLead, detectLeadLanguage, getCountryPreset } from './lead_finder.js';
import {
  SITE_PUBLIC_URL,
  SITE_SYNC_SECRET,
  dispatchEmail,
  getEmailConfigRow,
  getTodaySentCount,
  isProviderConfigured,
} from './email_sender.js';

export interface SchedulerConfigRow {
  id: number;
  enabled: number;
  warmup_enabled: number;
  warmup_start_date: string;
  warmup_day1_limit: number;
  warmup_day8_limit: number;
  daily_cap: number;
  min_interval_min: number;
  max_interval_min: number;
  workdays_only: number;
  local_start_hhmm: string;
  local_end_hhmm: string;
  target_countries: string;
  allowed_priorities: string;
  skip_official_oem: number;
  followup_enabled: number;
  followup_delay_days: number;
  followup_max_times: number;
  imap_sync_enabled: number;
  imap_sync_interval_min: number;
  next_send_at: string;
  last_run_at: string;
  last_imap_sync_at: string;
  last_status_note: string;
  updated_at: string;
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function nowSqlLocal(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  // Server runs in Asia/Shanghai (UTC+8); format consistently in UTC+8
  const cn = new Date(date.getTime() + 8 * 3600 * 1000);
  return `${cn.getUTCFullYear()}-${pad(cn.getUTCMonth() + 1)}-${pad(cn.getUTCDate())} ${pad(cn.getUTCHours())}:${pad(cn.getUTCMinutes())}:${pad(cn.getUTCSeconds())}`;
}

function todayDateCn(date = new Date()): string {
  return nowSqlLocal(date).slice(0, 10);
}

function parseHhmmToMin(hhmm: string, fallbackMin: number): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMin;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return h * 60 + mm;
}

export function getCountryLocalWindowStatus(
  countryCode: string,
  sched: Pick<SchedulerConfigRow, 'workdays_only' | 'local_start_hhmm' | 'local_end_hhmm'>,
  now = new Date()
): {
  country_code: string;
  country_name: string;
  lang: string;
  utc_offset: number;
  local_time: string;
  weekday: string;
  is_workday: boolean;
  in_window: boolean;
} {
  const preset = getCountryPreset(countryCode);
  const localMs = now.getTime() + preset.utc_offset * 3600 * 1000;
  const localDt = new Date(localMs);
  const dow = localDt.getUTCDay(); // 0=Sun, 6=Sat
  const h = localDt.getUTCHours();
  const m = localDt.getUTCMinutes();
  const curMin = h * 60 + m;
  const startMin = parseHhmmToMin(sched.local_start_hhmm, 8 * 60 + 30);
  const endMin = parseHhmmToMin(sched.local_end_hhmm, 11 * 60 + 30);
  const isWorkday = dow >= 1 && dow <= 5;
  const inTime = startMin <= endMin ? curMin >= startMin && curMin <= endMin : curMin >= startMin || curMin <= endMin;
  const inWindow = (sched.workdays_only ? isWorkday : true) && inTime;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    country_code: preset.code,
    country_name: preset.name_cn,
    lang: preset.lang,
    utc_offset: preset.utc_offset,
    local_time: `${pad(h)}:${pad(m)}`,
    weekday: WEEKDAY_NAMES[dow] || '',
    is_workday: isWorkday,
    in_window: inWindow,
  };
}

export function getSchedulerConfigRow(): SchedulerConfigRow {
  const row = db.prepare('SELECT * FROM email_scheduler_config WHERE id = 1').get() as unknown as SchedulerConfigRow | undefined;
  if (row) return row;
  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT OR IGNORE INTO email_scheduler_config (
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
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch {}
    throw e;
  }
  return db.prepare('SELECT * FROM email_scheduler_config WHERE id = 1').get() as unknown as SchedulerConfigRow;
}

export function computeEffectiveDailyLimit(sched: SchedulerConfigRow, emailDailyLimit: number): {
  warmup_day: number;
  effective_limit: number;
  stage_label: string;
} {
  const cap = Math.min(Math.max(1, Number(sched.daily_cap || 30)), Math.max(1, Number(emailDailyLimit || 35)));
  if (!sched.warmup_enabled) {
    return { warmup_day: 0, effective_limit: cap, stage_label: `稳态直发 (${cap}封/天)` };
  }
  const startStr = String(sched.warmup_start_date || '').trim();
  let dayNum = 1;
  if (startStr) {
    const startMs = Date.parse(`${startStr}T00:00:00+08:00`);
    const todayMs = Date.parse(`${todayDateCn()}T00:00:00+08:00`);
    if (Number.isFinite(startMs) && Number.isFinite(todayMs)) {
      dayNum = Math.max(1, Math.floor((todayMs - startMs) / 86400000) + 1);
    }
  }
  if (dayNum <= 7) {
    const lim = Math.min(cap, Math.max(5, Number(sched.warmup_day1_limit || 15)));
    return { warmup_day: dayNum, effective_limit: lim, stage_label: `预热第 1 周 (第${dayNum}天 · ${lim}封/天)` };
  }
  if (dayNum <= 14) {
    const lim = Math.min(cap, Math.max(5, Number(sched.warmup_day8_limit || 25)));
    return { warmup_day: dayNum, effective_limit: lim, stage_label: `预热第 2 周 (第${dayNum}天 · ${lim}封/天)` };
  }
  return { warmup_day: dayNum, effective_limit: cap, stage_label: `稳态发信 (第${dayNum}天 · ${cap}封/天)` };
}

function resolveEffectiveLeadLang(lead: any): 'en' | 'fr' | 'es' {
  // Level 1: Respect explicit tag if present (supports manual override in ERP!)
  const tagList = String(lead.tags || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (tagList.includes('英语区') && !tagList.includes('法语区')) return 'en';
  if (tagList.includes('法语区') && !tagList.includes('英语区')) return 'fr';
  // Level 2 & 3: Company/snippet/email cues + country preset fallback
  return detectLeadLanguage(lead);
}

function pickTemplateForLead(lead: any, mode: 'intro' | 'followup'): any | null {
  const preset = getCountryPreset(lead.country_code);
  const desiredLang = resolveEffectiveLeadLang(lead);
  const templates = db.prepare('SELECT * FROM email_templates ORDER BY is_default DESC, id ASC').all() as any[];
  const byCat = templates.filter((t) => String(t.category || 'intro') === mode);

  // 1. Exact language + country match
  const exactBoth = byCat.find(
    (t) =>
      String(t.lang || 'en').toLowerCase() === desiredLang &&
      String(t.target_countries || '')
        .toUpperCase()
        .split(/[,;\s]+/)
        .includes(preset.code)
  );
  if (exactBoth) return exactBoth;

  // 2. Language match (respects bilingual/English-in-CM overrides!)
  const byLang = byCat.find((t) => String(t.lang || 'en').toLowerCase() === desiredLang);
  if (byLang) return byLang;

  // 3. Fallback within category or default template
  if (byCat.length > 0) return byCat[0];
  return templates.find((t) => Number(t.is_default) === 1) || templates[0] || null;
}

function renderTemplateForLeadServer(tpl: { subject: string; body: string }, lead: any): { subject: string; body: string } {
  const preset = getCountryPreset(lead.country_code);
  const company = String(lead.company_name || 'your team').trim();
  const countryEn = preset.name_en || String(lead.country_name || 'Ghana');
  const city = String(lead.city || '').trim() || countryEn;
  const port = preset.port_of_discharge || `main port in ${countryEn}`;
  const brandsArr = String(lead.brands_detected || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const brandsText = brandsArr.length > 0 ? brandsArr.slice(0, 3).join(' / ') : 'diesel generator';
  const brandsNote =
    brandsArr.length > 0 ? `, and noticed your focus on ${brandsArr.slice(0, 3).join(' / ')} equipment` : '';
  const brandsNoteFr =
    brandsArr.length > 0 ? `, notamment votre activité autour des équipements ${brandsArr.slice(0, 3).join(' / ')}` : '';

  const products = db
    .prepare("SELECT sku, power_kw, power_kva, engine_brand, category, unit_price FROM products WHERE unit_price > 0 AND category != 'Portable Series' ORDER BY id ASC LIMIT 20")
    .all() as any[];
  const preferredSkus = ['CUM-50KW-FP', 'CUM-100KW', 'CUM-200KW', 'PK-100KW', 'WC-100KW', 'YC-100KW'];
  const picks: any[] = [];
  for (const sku of preferredSkus) {
    const hit = products.find((p) => p.sku === sku);
    if (hit && picks.length < 4) picks.push(hit);
  }
  for (const p of products) {
    if (picks.length >= 4) break;
    if (!picks.some((x) => x.sku === p.sku)) picks.push(p);
  }
  const priceLines =
    picks.length > 0
      ? picks
          .map(
            (p) =>
              `- ${p.power_kw || p.power_kva} (${p.sku} · ${p.engine_brand || p.category}): FOB China reference USD ${Math.round(
                Number(p.unit_price)
              ).toLocaleString()}`
          )
          .join('\n')
      : '- 50kVA / 100kVA / 250kVA Cummins, Perkins & Weichai sets: wholesale quotation on request';

  const replaceVars = (raw: string) =>
    String(raw || '')
      .replace(/\{\{\s*company\s*\}\}/gi, company)
      .replace(/\{\{\s*city\s*\}\}/gi, city)
      .replace(/\{\{\s*country\s*\}\}/gi, countryEn)
      .replace(/\{\{\s*port\s*\}\}/gi, port)
      .replace(/\{\{\s*brands_note_fr\s*\}\}/gi, brandsNoteFr)
      .replace(/\{\{\s*brands_note\s*\}\}/gi, brandsNote)
      .replace(/\{\{\s*brands\s*\}\}/gi, brandsText)
      .replace(/\{\{\s*price_lines\s*\}\}/gi, priceLines);

  return {
    subject: replaceVars(tpl.subject).replace(/[\r\n]+/g, ' ').trim().slice(0, 240),
    body: replaceVars(tpl.body).trim(),
  };
}

export interface QueuedCandidate {
  lead: any;
  send_type: 'intro' | 'followup';
  template: any;
  window_status: ReturnType<typeof getCountryLocalWindowStatus>;
}

export function buildCandidateQueue(sched: SchedulerConfigRow, limit = 15, onlyInWindow = false): QueuedCandidate[] {
  const targetCountries = String(sched.target_countries || '')
    .toUpperCase()
    .split(/[,;\s]+/)
    .filter(Boolean);
  const allowedPriorities = String(sched.allowed_priorities || '')
    .split(/[,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const now = new Date();
  const windowCache = new Map<string, ReturnType<typeof getCountryLocalWindowStatus>>();
  const getWin = (cc: string) => {
    const up = String(cc || 'GH').toUpperCase();
    if (!windowCache.has(up)) windowCache.set(up, getCountryLocalWindowStatus(up, sched, now));
    return windowCache.get(up)!;
  };

  const results: QueuedCandidate[] = [];
  const seenLeadIds = new Set<number>();

  // 1. Fresh intro candidates
  const introLeads = db
    .prepare(`
      SELECT * FROM lead_prospects
      WHERE outreach_status = 'new'
        AND auto_send_excluded = 0
        AND coalesce(primary_email, '') != ''
      ORDER BY
        CASE WHEN (',' || tags || ',') LIKE '%,S-高优目标,%' THEN 0 ELSE 1 END ASC,
        quality_score DESC,
        id ASC
      LIMIT 200
    `)
    .all() as any[];

  for (const lead of introLeads) {
    if (results.length >= limit) break;
    const cc = String(lead.country_code || 'GH').toUpperCase();
    if (targetCountries.length > 0 && !targetCountries.includes(cc)) continue;
    const tagList = String(lead.tags || '').split(',').map((s) => s.trim());
    if (sched.skip_official_oem && (tagList.includes('品牌官方代理/原厂') || tagList.includes('社媒噪点'))) continue;
    if (tagList.includes('邮箱退信')) continue;
    if (allowedPriorities.length > 0 && !allowedPriorities.some((p) => tagList.includes(p))) continue;

    // Never re-send intro if this email or lead already received a sent email in last 30 days
    const alreadySent = db
      .prepare(`
        SELECT id FROM email_send_logs
        WHERE status = 'sent'
          AND (lead_id = ? OR LOWER(to_emails) LIKE ?)
          AND datetime(created_at) >= datetime('now', 'localtime', '-30 days')
        LIMIT 1
      `)
      .get(lead.id, `%${String(lead.primary_email).toLowerCase()}%`);
    if (alreadySent) continue;

    const win = getWin(cc);
    if (onlyInWindow && !win.in_window) continue;

    const tpl = pickTemplateForLead(lead, 'intro');
    if (!tpl) continue;

    seenLeadIds.add(lead.id);
    results.push({ lead, send_type: 'intro', template: tpl, window_status: win });
  }

  // 2. 5-day gentle follow-up candidates (only when enabled)
  if (sched.followup_enabled && results.length < limit) {
    const delayDays = Math.max(2, Number(sched.followup_delay_days || 5));
    const maxTimes = Math.max(1, Number(sched.followup_max_times || 1));
    const followLeads = db
      .prepare(`
        SELECT l.*,
          (SELECT MAX(created_at) FROM email_send_logs s WHERE s.lead_id = l.id AND s.status = 'sent') AS last_sent_at,
          (SELECT COUNT(*) FROM email_send_logs s WHERE s.lead_id = l.id AND s.bounced_at != '') AS bounce_cnt,
          (SELECT COUNT(*) FROM email_replies r WHERE r.lead_id = l.id AND r.reply_type = 'reply') AS reply_cnt
        FROM lead_prospects l
        WHERE l.outreach_status = 'contacted'
          AND l.auto_send_excluded = 0
          AND coalesce(l.primary_email, '') != ''
          AND coalesce(l.last_reply_at, '') = ''
          AND l.followup_count < ?
        ORDER BY l.contacted_at ASC, l.id ASC
        LIMIT 100
      `)
      .all(maxTimes) as any[];

    const cutoffMs = Date.now() - delayDays * 86400 * 1000;
    for (const lead of followLeads) {
      if (results.length >= limit) break;
      if (seenLeadIds.has(lead.id)) continue;
      if (Number(lead.bounce_cnt || 0) > 0 || Number(lead.reply_cnt || 0) > 0) continue;
      const lastSentStr = String(lead.last_sent_at || lead.contacted_at || '').trim();
      if (!lastSentStr) continue;
      const lastMs = Date.parse(lastSentStr.replace(' ', 'T') + '+08:00');
      if (!Number.isFinite(lastMs) || lastMs > cutoffMs) continue;

      const cc = String(lead.country_code || 'GH').toUpperCase();
      if (targetCountries.length > 0 && !targetCountries.includes(cc)) continue;
      const win = getWin(cc);
      if (onlyInWindow && !win.in_window) continue;

      const tpl = pickTemplateForLead(lead, 'followup');
      if (!tpl) continue;
      results.push({ lead, send_type: 'followup', template: tpl, window_status: win });
    }
  }

  return results;
}

function resolveImapSettings(cfg: ReturnType<typeof getEmailConfigRow>): {
  ok: boolean;
  reason?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
} {
  if (cfg.provider === 'gmail') {
    const user = String(cfg.gmail_user || '').trim();
    const pass = String(cfg.gmail_app_password || '').replace(/\s+/g, '');
    if (!user || !pass) return { ok: false, reason: '请先在邮件设置中配置 Gmail 账号与 16 位应用专用密码' };
    return { ok: true, host: 'imap.gmail.com', port: 993, username: user, password: pass };
  }
  if (cfg.provider === 'smtp') {
    const smtpHost = String(cfg.smtp_host || '').toLowerCase();
    const map: Record<string, string> = {
      'smtp.gmail.com': 'imap.gmail.com',
      'smtp.office365.com': 'outlook.office365.com',
      'smtp.zoho.com': 'imap.zoho.com',
      'smtp.zoho.eu': 'imap.zoho.eu',
      'smtp.zoho.com.cn': 'imap.zoho.com.cn',
      'smtp.qiye.aliyun.com': 'imap.qiye.aliyun.com',
      'smtp.exmail.qq.com': 'imap.exmail.qq.com',
      'smtp.qq.com': 'imap.qq.com',
      'smtp.163.com': 'imap.163.com',
      'smtp.feishu.cn': 'imap.feishu.cn',
    };
    const imapHost = map[smtpHost];
    if (!imapHost || !cfg.smtp_user || !cfg.smtp_pass) {
      return { ok: false, reason: '当前 SMTP 通道暂未映射 IMAP 主机或缺少账号密码' };
    }
    return { ok: true, host: imapHost, port: 993, username: cfg.smtp_user, password: cfg.smtp_pass };
  }
  return { ok: false, reason: '当前发信通道为纯发件 API（Resend/Brevo），需切换或同时配置 Gmail 才能同步收件箱回信' };
}

const IGNORE_SYSTEM_SENDER_RE =
  /^(no-?reply|donotreply|do-not-reply|notifications?|updates?|billing|receipts?|news(letter)?|promo|marketing|security|alert)@/i;
const IGNORE_SYSTEM_DOMAINS = [
  'facebook.com',
  'facebookmail.com',
  'business-updates.facebook.com',
  'meta.com',
  'accounts.google.com',
  'google.com',
  'github.com',
  'linkedin.com',
  'serper.dev',
  'aliyun.com',
];

const INQUIRY_HINT_RE = /\b(generator|genset|kva|kw|cummins|perkins|weichai|yuchai|quote|quotation|price|pricing|fob|cif|proforma|groupe\s+[eé]lectrog[eè]ne|devis|tarif|catalogue)\b/i;

export async function syncImapReplies(sinceDays = 14): Promise<{
  ok: boolean;
  fetched: number;
  new_replies: number;
  new_bounces: number;
  synced_at: string;
  error?: string;
}> {
  const secret = SITE_SYNC_SECRET();
  const cfg = getEmailConfigRow();
  const syncedAt = nowSqlLocal();

  if (!secret) {
    return { ok: false, fetched: 0, new_replies: 0, new_bounces: 0, synced_at: syncedAt, error: '服务器缺少海外中转密钥 SITE_SYNC_SECRET' };
  }
  const imapCfg = resolveImapSettings(cfg);
  if (!imapCfg.ok) {
    return { ok: false, fetched: 0, new_replies: 0, new_bounces: 0, synced_at: syncedAt, error: imapCfg.reason };
  }

  const resp = await fetch(`${SITE_PUBLIC_URL}/api/internal/imap-sync`, {
    method: 'POST',
    signal: AbortSignal.timeout(45_000),
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Site-Secret': secret,
    },
    body: JSON.stringify({
      host: imapCfg.host,
      port: imapCfg.port,
      username: imapCfg.username,
      password: imapCfg.password,
      since_days: sinceDays,
      max_messages: 60,
    }),
  });
  const raw = await resp.text();
  let json: any = {};
  try {
    json = JSON.parse(raw);
  } catch {
    json = { error: raw.slice(0, 200) };
  }
  if (!resp.ok || !json?.ok) {
    throw new Error(json?.error || `IMAP 收信中转异常 (HTTP ${resp.status})`);
  }

  const items: any[] = Array.isArray(json.items) ? json.items : [];
  const selfEmail = String(imapCfg.username || '').toLowerCase();
  let newReplies = 0;
  let newBounces = 0;

  db.exec('BEGIN');
  try {
    for (const msg of items) {
      const msgId = String(msg.message_id || '').trim();
      const fromEmail = String(msg.from_email || '').trim().toLowerCase();
      if (!msgId || !fromEmail) continue;
      if (fromEmail === selfEmail && !msg.is_bounce) continue;
      const fromDom = fromEmail.split('@')[1] || '';
      if (
        !msg.is_bounce &&
        (IGNORE_SYSTEM_SENDER_RE.test(fromEmail) ||
          IGNORE_SYSTEM_DOMAINS.some((d) => fromDom === d || fromDom.endsWith(`.${d}`)))
      ) {
        continue;
      }

      const exists = db.prepare('SELECT id FROM email_replies WHERE message_id = ?').get(msgId);
      if (exists) continue;

      const inReplyTo = String(msg.in_reply_to || '').trim();
      const references = String(msg.references || '').trim();
      const subject = String(msg.subject || '').trim();
      const bodyText = String(msg.body_text || '').trim();
      const receivedAt = String(msg.received_at || syncedAt);
      const isBounce = Boolean(msg.is_bounce);
      const bouncedEmail = String(msg.bounced_email || '').trim().toLowerCase();

      let matchedLog: any = null;
      let matchedLead: any = null;
      let matchedCustomer: any = null;

      if (isBounce && bouncedEmail) {
        matchedLog = db
          .prepare("SELECT * FROM email_send_logs WHERE status = 'sent' AND LOWER(to_emails) LIKE ? ORDER BY id DESC LIMIT 1")
          .get(`%${bouncedEmail}%`);
        matchedLead = db
          .prepare('SELECT * FROM lead_prospects WHERE LOWER(primary_email) = ? OR LOWER(emails) LIKE ? ORDER BY id DESC LIMIT 1')
          .get(bouncedEmail, `%${bouncedEmail}%`);
      } else {
        // 1. Match by Message-ID threading (In-Reply-To / References)
        const refIds = `${inReplyTo} ${references}`
          .split(/\s+/)
          .map((x) => x.trim())
          .filter((x) => x.startsWith('<') && x.endsWith('>'));
        for (const rid of refIds) {
          matchedLog = db.prepare('SELECT * FROM email_send_logs WHERE message_id = ? ORDER BY id DESC LIMIT 1').get(rid);
          if (matchedLog) break;
        }
        // 2. Match by sender email against sent logs / leads / CRM customers
        if (!matchedLog) {
          matchedLog = db
            .prepare("SELECT * FROM email_send_logs WHERE status = 'sent' AND LOWER(to_emails) LIKE ? ORDER BY id DESC LIMIT 1")
            .get(`%${fromEmail}%`);
        }
        if (matchedLog?.lead_id) {
          matchedLead = db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(matchedLog.lead_id);
        }
        if (!matchedLead) {
          matchedLead = db
            .prepare('SELECT * FROM lead_prospects WHERE LOWER(primary_email) = ? OR LOWER(emails) LIKE ? ORDER BY id DESC LIMIT 1')
            .get(fromEmail, `%${fromEmail}%`);
        }
        // Also match by sender's corporate domain to any lead with same domain
        if (!matchedLead) {
          const dom = fromEmail.split('@')[1] || '';
          if (dom && !['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'qq.com', '163.com'].includes(dom)) {
            matchedLead = db.prepare('SELECT * FROM lead_prospects WHERE LOWER(domain) = ? ORDER BY id DESC LIMIT 1').get(dom);
          }
        }
        if (matchedLead?.crm_customer_id) {
          matchedCustomer = db.prepare('SELECT * FROM customers WHERE id = ?').get(matchedLead.crm_customer_id);
        } else {
          matchedCustomer = db.prepare('SELECT * FROM customers WHERE LOWER(email) = ? ORDER BY id DESC LIMIT 1').get(fromEmail);
        }
      }

      // Filter out unrelated personal newsletters / promos unless matched to a lead/sent email/CRM customer OR clearly a business inquiry
      const isDirectBizInquiry = INQUIRY_HINT_RE.test(`${subject} ${bodyText.slice(0, 600)}`);
      if (!isBounce && !matchedLog && !matchedLead && !matchedCustomer && !isDirectBizInquiry) {
        continue;
      }

      const replyType = isBounce ? 'bounce' : matchedLog || matchedLead || matchedCustomer ? 'reply' : 'inquiry';
      const leadId = matchedLead?.id || matchedLog?.lead_id || null;
      const sendLogId = matchedLog?.id || null;
      const customerId = matchedCustomer?.id || matchedLog?.customer_id || null;

      db.prepare(`
        INSERT INTO email_replies (
          imap_uid, message_id, in_reply_to, from_name, from_email, to_emails,
          subject, body_text, received_at, reply_type, bounced_email,
          lead_id, send_log_id, customer_id, is_read, handled_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'unread')
      `).run(
        String(msg.uid || ''),
        msgId,
        inReplyTo,
        String(msg.from_name || fromEmail).slice(0, 120),
        fromEmail,
        String(msg.to_emails || '').slice(0, 300),
        subject.slice(0, 300),
        bodyText.slice(0, 6000),
        receivedAt,
        replyType,
        bouncedEmail,
        leadId,
        sendLogId,
        customerId
      );

      if (isBounce) {
        newBounces += 1;
        if (sendLogId) {
          db.prepare("UPDATE email_send_logs SET bounced_at = CASE WHEN bounced_at = '' THEN ? ELSE bounced_at END WHERE id = ?").run(
            receivedAt,
            sendLogId
          );
        }
        if (matchedLead) {
          const updatedTagInfo = classifyAndTagLead({
            ...matchedLead,
            tags: matchedLead.tags ? `${matchedLead.tags},邮箱退信` : '邮箱退信',
            auto_send_excluded: 1,
            exclude_reason: '邮箱退信/无效',
          });
          db.prepare(`
            UPDATE lead_prospects SET
              tags = ?, auto_send_excluded = 1, exclude_reason = '邮箱退信/无效',
              updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(updatedTagInfo.tags, matchedLead.id);
        }
      } else {
        newReplies += 1;
        if (sendLogId) {
          db.prepare("UPDATE email_send_logs SET replied_at = CASE WHEN replied_at = '' THEN ? ELSE replied_at END WHERE id = ?").run(
            receivedAt,
            sendLogId
          );
        }
        if (matchedLead) {
          db.prepare(`
            UPDATE lead_prospects SET
              outreach_status = CASE WHEN outreach_status IN ('new', 'contacted') THEN 'replied' ELSE outreach_status END,
              last_reply_at = ?,
              updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(receivedAt, matchedLead.id);
        }
        if (customerId) {
          db.prepare('INSERT INTO customer_followups (customer_id, content, next_action) VALUES (?, ?, ?)').run(
            customerId,
            `【收到客户回信】发件人: ${fromEmail} | 主题: ${subject}`,
            '尽快在 ERP「回信中心」查看客户需求并发送精准报价单'
          );
        }
      }
    }

    db.prepare("UPDATE email_scheduler_config SET last_imap_sync_at = ?, updated_at = datetime('now', 'localtime') WHERE id = 1").run(
      syncedAt
    );
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }

  return { ok: true, fetched: items.length, new_replies: newReplies, new_bounces: newBounces, synced_at: syncedAt };
}

let schedulerRunningTick = false;

async function runAutomationTick() {
  if (schedulerRunningTick) return;
  schedulerRunningTick = true;
  try {
    const sched = getSchedulerConfigRow();
    const cfg = getEmailConfigRow();
    const nowStr = nowSqlLocal();

    // 1. Periodic IMAP Reply & Bounce Sync (runs even while auto-sending is paused!)
    if (sched.imap_sync_enabled && cfg.enabled && resolveImapSettings(cfg).ok && SITE_SYNC_SECRET()) {
      const intervalMs = Math.max(5, Number(sched.imap_sync_interval_min || 15)) * 60 * 1000;
      const lastSyncMs = sched.last_imap_sync_at ? Date.parse(sched.last_imap_sync_at.replace(' ', 'T') + '+08:00') : 0;
      if (!lastSyncMs || Date.now() - lastSyncMs >= intervalMs) {
        try {
          const syncRes = await syncImapReplies(14);
          if (syncRes.new_replies > 0 || syncRes.new_bounces > 0) {
            console.log(`[EmailAuto] IMAP synced: +${syncRes.new_replies} replies, +${syncRes.new_bounces} bounces`);
          }
        } catch (err: any) {
          console.warn('[EmailAuto] IMAP sync skipped/failed:', err?.message || err);
        }
      }
    }

    // 2. Scheduled Smart Auto-Send (STRICTLY only when user explicitly enables scheduler!)
    if (!sched.enabled) return;

    const status = isProviderConfigured(cfg);
    if (!status.configured) {
      db.prepare("UPDATE email_scheduler_config SET last_run_at = ?, last_status_note = ? WHERE id = 1").run(
        nowStr,
        `发信通道未就绪：${status.reason}`
      );
      return;
    }

    // Respect randomized send interval
    if (sched.next_send_at) {
      const nextMs = Date.parse(sched.next_send_at.replace(' ', 'T') + '+08:00');
      if (Number.isFinite(nextMs) && Date.now() < nextMs) return;
    }

    const todaySent = getTodaySentCount();
    const quota = computeEffectiveDailyLimit(sched, cfg.daily_limit);
    if (todaySent >= quota.effective_limit) {
      db.prepare("UPDATE email_scheduler_config SET last_run_at = ?, last_status_note = ? WHERE id = 1").run(
        nowStr,
        `今日已达安全限额 (${todaySent}/${quota.effective_limit})，明日自动继续`
      );
      return;
    }

    const candidates = buildCandidateQueue(sched, 1, true);
    if (candidates.length === 0) {
      db.prepare("UPDATE email_scheduler_config SET last_run_at = ?, last_status_note = ? WHERE id = 1").run(
        nowStr,
        '当前不在目标国工作日发送时段，或待发队列为空'
      );
      return;
    }

    const pick = candidates[0];
    const lead = pick.lead;
    const tpl = pick.template;
    const rendered = renderTemplateForLeadServer(tpl, lead);
    let bodyText = rendered.body;
    const sig = String(cfg.signature_text || '').trim();
    if (sig && !bodyText.includes(sig.slice(0, 24))) {
      bodyText = `${bodyText}\n\n--\n${sig}`;
    }

    const sendMode = pick.send_type === 'followup' ? 'auto_followup' : 'auto_intro';
    const minM = Math.max(1, Number(sched.min_interval_min || 3));
    const maxM = Math.max(minM, Number(sched.max_interval_min || 8));
    const jitterMin = minM + Math.random() * (maxM - minM);
    const nextSendStr = nowSqlLocal(new Date(Date.now() + Math.round(jitterMin * 60 * 1000)));

    try {
      const sent = await dispatchEmail(cfg, {
        to: [lead.primary_email],
        cc: [],
        bcc: [],
        subject: rendered.subject,
        text: bodyText,
        attachments: [],
      });

      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO email_send_logs (
            provider, from_email, to_emails, cc_emails, reply_to, subject, body_text,
            attachments_json, status, message_id, error_message, lead_id, customer_id, order_id, user_id,
            template_id, country_code, lead_tags, send_mode
          ) VALUES (?, ?, ?, '', ?, ?, ?, '[]', 'sent', ?, '', ?, ?, NULL, 1, ?, ?, ?, ?)
        `).run(
          sent.provider,
          sent.from_email,
          lead.primary_email,
          cfg.reply_to || sent.from_email,
          rendered.subject,
          bodyText,
          sent.message_id,
          lead.id,
          lead.crm_customer_id || null,
          tpl.id,
          lead.country_code,
          lead.tags || '',
          sendMode
        );

        if (pick.send_type === 'followup') {
          db.prepare(`
            UPDATE lead_prospects SET
              followup_count = followup_count + 1,
              updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(lead.id);
        } else {
          db.prepare(`
            UPDATE lead_prospects SET
              outreach_status = 'contacted',
              contacted_at = datetime('now', 'localtime'),
              updated_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(lead.id);
        }

        db.prepare(`
          UPDATE email_scheduler_config SET
            last_run_at = ?,
            next_send_at = ?,
            last_status_note = ?,
            updated_at = datetime('now', 'localtime')
          WHERE id = 1
        `).run(
          nowStr,
          nextSendStr,
          `已自动发送(${sendMode === 'auto_followup' ? '二次跟进' : '首封介绍信'})至 ${lead.company_name} <${lead.primary_email}>`
        );
        db.exec('COMMIT');
      } catch (dbErr) {
        try { db.exec('ROLLBACK'); } catch {}
        throw dbErr;
      }
      console.log(`[EmailAuto] Sent ${sendMode} -> ${lead.primary_email} (${lead.country_code}), next at ${nextSendStr}`);
    } catch (sendErr: any) {
      const errMsg = String(sendErr?.message || '自动发信失败').slice(0, 400);
      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO email_send_logs (
            provider, from_email, to_emails, cc_emails, reply_to, subject, body_text,
            attachments_json, status, message_id, error_message, lead_id, customer_id, order_id, user_id,
            template_id, country_code, lead_tags, send_mode
          ) VALUES (?, ?, ?, '', ?, ?, ?, '[]', 'failed', '', ?, ?, ?, NULL, 1, ?, ?, ?, ?)
        `).run(
          cfg.provider,
          cfg.provider === 'gmail' ? cfg.gmail_user : cfg.from_email,
          lead.primary_email,
          cfg.reply_to || cfg.gmail_user || cfg.from_email,
          rendered.subject,
          bodyText,
          errMsg,
          lead.id,
          lead.crm_customer_id || null,
          tpl.id,
          lead.country_code,
          lead.tags || '',
          sendMode
        );
        db.prepare("UPDATE email_scheduler_config SET last_run_at = ?, next_send_at = ?, last_status_note = ? WHERE id = 1").run(
          nowStr,
          nextSendStr,
          `发送失败：${errMsg}`
        );
        db.exec('COMMIT');
      } catch {
        try { db.exec('ROLLBACK'); } catch {}
      }
    }
  } finally {
    schedulerRunningTick = false;
  }
}

export function startEmailAutomationLoop() {
  // Run first lightweight check 20s after boot, then every 60s
  setTimeout(() => {
    runAutomationTick().catch(() => {});
  }, 20_000);
  setInterval(() => {
    runAutomationTick().catch(() => {});
  }, 60_000);
}

export function registerEmailAutomationRoutes(
  app: express.Express,
  requireSalesOrAdmin: express.RequestHandler
) {
  // 1. Scheduler status + settings + next 15 queued preview
  app.get('/api/email/scheduler', requireSalesOrAdmin, (_req, res) => {
    const sched = getSchedulerConfigRow();
    const cfg = getEmailConfigRow();
    const todaySent = getTodaySentCount();
    const todayAuto = Number(
      (
        db
          .prepare("SELECT COUNT(*) AS c FROM email_send_logs WHERE status = 'sent' AND send_mode IN ('auto_intro', 'auto_followup') AND date(created_at) = date('now', 'localtime')")
          .get() as any
      )?.c || 0
    );
    const quota = computeEffectiveDailyLimit(sched, cfg.daily_limit);
    const targetList = String(sched.target_countries || '')
      .toUpperCase()
      .split(/[,;\s]+/)
      .filter(Boolean);
    const countryWindows = (targetList.length ? targetList : ['GH', 'NG', 'CI', 'TG', 'BJ', 'CM']).map((cc) =>
      getCountryLocalWindowStatus(cc, sched)
    );
    const queue = buildCandidateQueue(sched, 15, false).map((q) => ({
      lead_id: q.lead.id,
      company_name: q.lead.company_name,
      country_code: q.lead.country_code,
      country_name: q.lead.country_name,
      city: q.lead.city,
      primary_email: q.lead.primary_email,
      tags: q.lead.tags,
      send_type: q.send_type,
      template_id: q.template.id,
      template_name: q.template.name,
      template_lang: q.template.lang || 'en',
      in_window_now: q.window_status.in_window,
      local_time: q.window_status.local_time,
    }));

    res.json({
      config: {
        ...sched,
        enabled: sched.enabled === 1,
        warmup_enabled: sched.warmup_enabled === 1,
        workdays_only: sched.workdays_only === 1,
        skip_official_oem: sched.skip_official_oem === 1,
        followup_enabled: sched.followup_enabled === 1,
        imap_sync_enabled: sched.imap_sync_enabled === 1,
      },
      quota: {
        ...quota,
        today_sent: todaySent,
        today_auto_sent: todayAuto,
        remaining_today: Math.max(0, quota.effective_limit - todaySent),
      },
      email_ready: isProviderConfigured(cfg),
      imap_ready: resolveImapSettings(cfg),
      country_windows: countryWindows,
      queue_preview: queue,
    });
  });

  app.put('/api/email/scheduler', requireSalesOrAdmin, (req, res) => {
    const cur = getSchedulerConfigRow();
    const b = req.body || {};

    const enabled = b.enabled === undefined ? cur.enabled : b.enabled ? 1 : 0;
    const warmupEnabled = b.warmup_enabled === undefined ? cur.warmup_enabled : b.warmup_enabled ? 1 : 0;
    let warmupStartDate = cur.warmup_start_date;
    if (enabled === 1 && !warmupStartDate) {
      warmupStartDate = todayDateCn();
    }
    const day1 = Math.min(50, Math.max(5, Number(b.warmup_day1_limit ?? cur.warmup_day1_limit ?? 15) || 15));
    const day8 = Math.min(60, Math.max(day1, Number(b.warmup_day8_limit ?? cur.warmup_day8_limit ?? 25) || 25));
    const dailyCap = Math.min(100, Math.max(5, Number(b.daily_cap ?? cur.daily_cap ?? 30) || 30));
    const minInt = Math.min(60, Math.max(1, Number(b.min_interval_min ?? cur.min_interval_min ?? 3) || 3));
    const maxInt = Math.min(120, Math.max(minInt, Number(b.max_interval_min ?? cur.max_interval_min ?? 8) || 8));
    const workdaysOnly = b.workdays_only === undefined ? cur.workdays_only : b.workdays_only ? 1 : 0;
    const localStart = /^\d{1,2}:\d{2}$/.test(String(b.local_start_hhmm || '')) ? String(b.local_start_hhmm) : cur.local_start_hhmm;
    const localEnd = /^\d{1,2}:\d{2}$/.test(String(b.local_end_hhmm || '')) ? String(b.local_end_hhmm) : cur.local_end_hhmm;
    const targetCountries =
      b.target_countries !== undefined
        ? String(b.target_countries)
            .toUpperCase()
            .split(/[,;\s]+/)
            .filter(Boolean)
            .join(',')
        : cur.target_countries;
    const allowedPriorities =
      b.allowed_priorities !== undefined
        ? String(b.allowed_priorities)
            .split(/[,，]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(',')
        : cur.allowed_priorities;
    const skipOem = b.skip_official_oem === undefined ? cur.skip_official_oem : b.skip_official_oem ? 1 : 0;
    const followupEnabled = b.followup_enabled === undefined ? cur.followup_enabled : b.followup_enabled ? 1 : 0;
    const followupDelay = Math.min(30, Math.max(2, Number(b.followup_delay_days ?? cur.followup_delay_days ?? 5) || 5));
    const followupMax = Math.min(3, Math.max(1, Number(b.followup_max_times ?? cur.followup_max_times ?? 1) || 1));
    const imapEnabled = b.imap_sync_enabled === undefined ? cur.imap_sync_enabled : b.imap_sync_enabled ? 1 : 0;
    const imapInterval = Math.min(120, Math.max(5, Number(b.imap_sync_interval_min ?? cur.imap_sync_interval_min ?? 15) || 15));

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE email_scheduler_config SET
          enabled = ?, warmup_enabled = ?, warmup_start_date = ?,
          warmup_day1_limit = ?, warmup_day8_limit = ?, daily_cap = ?,
          min_interval_min = ?, max_interval_min = ?, workdays_only = ?,
          local_start_hhmm = ?, local_end_hhmm = ?,
          target_countries = ?, allowed_priorities = ?, skip_official_oem = ?,
          followup_enabled = ?, followup_delay_days = ?, followup_max_times = ?,
          imap_sync_enabled = ?, imap_sync_interval_min = ?,
          last_status_note = ?,
          updated_at = datetime('now', 'localtime')
        WHERE id = 1
      `).run(
        enabled,
        warmupEnabled,
        warmupStartDate,
        day1,
        day8,
        dailyCap,
        minInt,
        maxInt,
        workdaysOnly,
        localStart,
        localEnd,
        targetCountries,
        allowedPriorities,
        skipOem,
        followupEnabled,
        followupDelay,
        followupMax,
        imapEnabled,
        imapInterval,
        enabled ? '已开启智能定时发送，等待目标国工作时间窗口触发' : '已暂停自动发送',
      );
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    res.json({ ok: true, enabled: enabled === 1 });
  });

  // 2. IMAP Replies Center
  app.get('/api/email/replies', requireSalesOrAdmin, (req, res) => {
    const type = String(req.query.type || 'all').trim();
    const where: string[] = [];
    const args: any[] = [];
    if (type === 'reply') where.push("r.reply_type IN ('reply', 'inquiry')");
    else if (type === 'bounce') where.push("r.reply_type = 'bounce'");
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const items = db
      .prepare(`
        SELECT r.*,
          l.company_name AS lead_company,
          l.country_code AS lead_country_code,
          l.country_name AS lead_country_name,
          l.tags AS lead_tags,
          l.outreach_status AS lead_status,
          l.crm_customer_id AS lead_crm_customer_id,
          s.subject AS orig_subject,
          s.created_at AS orig_sent_at
        FROM email_replies r
        LEFT JOIN lead_prospects l ON l.id = r.lead_id
        LEFT JOIN email_send_logs s ON s.id = r.send_log_id
        ${whereSql}
        ORDER BY r.received_at DESC, r.id DESC
        LIMIT 100
      `)
      .all(...args);

    const counts = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN is_read = 0 AND reply_type != 'bounce' THEN 1 ELSE 0 END) AS unread_replies,
          SUM(CASE WHEN reply_type != 'bounce' THEN 1 ELSE 0 END) AS reply_count,
          SUM(CASE WHEN reply_type = 'bounce' THEN 1 ELSE 0 END) AS bounce_count
        FROM email_replies
      `)
      .get() as any;

    const sched = getSchedulerConfigRow();
    res.json({
      items,
      counts: {
        total: Number(counts?.total || 0),
        unread_replies: Number(counts?.unread_replies || 0),
        reply_count: Number(counts?.reply_count || 0),
        bounce_count: Number(counts?.bounce_count || 0),
      },
      last_imap_sync_at: sched.last_imap_sync_at || '',
      imap_ready: resolveImapSettings(getEmailConfigRow()),
    });
  });

  app.post('/api/email/replies/sync', requireSalesOrAdmin, async (req, res) => {
    const days = Math.min(60, Math.max(1, Number(req.body?.since_days || 14) || 14));
    try {
      const result = await syncImapReplies(days);
      res.json(result);
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || '同步 Gmail 收件箱失败' });
    }
  });

  app.patch('/api/email/replies/:id', requireSalesOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM email_replies WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '回信记录不存在' });
    const b = req.body || {};
    const isRead = b.is_read !== undefined ? (b.is_read ? 1 : 0) : 1;
    const handledStatus = b.handled_status ? String(b.handled_status) : isRead ? 'read' : existing.handled_status;
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE email_replies SET is_read = ?, handled_status = ? WHERE id = ?').run(isRead, handledStatus, id);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }
    res.json({ ok: true });
  });

  app.post('/api/email/replies/:id/reply', requireSalesOrAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const replyRow = db.prepare('SELECT * FROM email_replies WHERE id = ?').get(id) as any;
    if (!replyRow) return res.status(404).json({ error: '回信记录不存在' });

    const cfg = getEmailConfigRow();
    const status = isProviderConfigured(cfg);
    if (!status.configured) return res.status(400).json({ error: status.reason });

    const b = req.body || {};
    const subject =
      String(b.subject || '').trim() ||
      (String(replyRow.subject || '').toLowerCase().startsWith('re:') ? replyRow.subject : `Re: ${replyRow.subject}`);
    const bodyText = String(b.body || '').trim();
    if (!bodyText) return res.status(400).json({ error: '回复内容不能为空' });

    try {
      const sent = await dispatchEmail(cfg, {
        to: [replyRow.from_email],
        cc: [],
        bcc: [],
        subject,
        text: bodyText,
        attachments: [],
      });

      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO email_send_logs (
            provider, from_email, to_emails, cc_emails, reply_to, subject, body_text,
            attachments_json, status, message_id, error_message, lead_id, customer_id, order_id, user_id,
            template_id, country_code, lead_tags, send_mode
          ) VALUES (?, ?, ?, '', ?, ?, ?, '[]', 'sent', ?, '', ?, ?, NULL, ?, NULL, '', '', 'reply')
        `).run(
          sent.provider,
          sent.from_email,
          replyRow.from_email,
          cfg.reply_to || sent.from_email,
          subject,
          bodyText,
          sent.message_id,
          replyRow.lead_id || null,
          replyRow.customer_id || null,
          req.user!.uid
        );
        db.prepare("UPDATE email_replies SET is_read = 1, handled_status = 'replied' WHERE id = ?").run(id);
        if (replyRow.lead_id) {
          db.prepare("UPDATE lead_prospects SET outreach_status = 'qualified', updated_at = datetime('now', 'localtime') WHERE id = ?").run(
            replyRow.lead_id
          );
        }
        db.exec('COMMIT');
      } catch (e) {
        try { db.exec('ROLLBACK'); } catch {}
        throw e;
      }

      res.json({ ok: true, message_id: sent.message_id });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || '回复发送失败' });
    }
  });

  // 3. Multi-Dimensional Email & Lead Analytics Dashboard
  app.get('/api/email/analytics', requireSalesOrAdmin, (_req, res) => {
    const leadFunnel = db
      .prepare(`
        SELECT
          COUNT(*) AS total_leads,
          SUM(CASE WHEN coalesce(primary_email, '') != '' THEN 1 ELSE 0 END) AS with_email,
          SUM(CASE WHEN auto_send_excluded = 0 AND coalesce(primary_email, '') != '' THEN 1 ELSE 0 END) AS eligible_auto,
          SUM(CASE WHEN auto_send_excluded = 1 THEN 1 ELSE 0 END) AS excluded_leads,
          SUM(CASE WHEN outreach_status IN ('contacted', 'replied', 'qualified') THEN 1 ELSE 0 END) AS contacted_leads,
          SUM(CASE WHEN outreach_status IN ('replied', 'qualified') OR coalesce(last_reply_at, '') != '' THEN 1 ELSE 0 END) AS replied_leads,
          SUM(CASE WHEN crm_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS crm_converted
        FROM lead_prospects
      `)
      .get() as any;

    const emailFunnel = db
      .prepare(`
        SELECT
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS total_sent,
          SUM(CASE WHEN status = 'sent' AND send_mode IN ('auto_intro', 'auto_followup') THEN 1 ELSE 0 END) AS auto_sent,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS total_failed,
          SUM(CASE WHEN status = 'sent' AND coalesce(bounced_at, '') != '' THEN 1 ELSE 0 END) AS bounced_count,
          SUM(CASE WHEN status = 'sent' AND coalesce(replied_at, '') != '' THEN 1 ELSE 0 END) AS replied_emails
        FROM email_send_logs
      `)
      .get() as any;

    const totalSent = Number(emailFunnel?.total_sent || 0);
    const bounced = Number(emailFunnel?.bounced_count || 0);
    const delivered = Math.max(0, totalSent - bounced);
    const repliedEmails = Number(emailFunnel?.replied_emails || 0);

    // By country
    const byCountry = db
      .prepare(`
        SELECT
          l.country_code,
          l.country_name,
          COUNT(*) AS total_leads,
          SUM(CASE WHEN coalesce(l.primary_email, '') != '' THEN 1 ELSE 0 END) AS with_email,
          SUM(CASE WHEN l.auto_send_excluded = 0 AND coalesce(l.primary_email, '') != '' THEN 1 ELSE 0 END) AS eligible_auto,
          SUM(CASE WHEN l.outreach_status IN ('contacted', 'replied', 'qualified') THEN 1 ELSE 0 END) AS contacted,
          SUM(CASE WHEN l.outreach_status IN ('replied', 'qualified') OR coalesce(l.last_reply_at, '') != '' THEN 1 ELSE 0 END) AS replied,
          SUM(CASE WHEN l.crm_customer_id IS NOT NULL THEN 1 ELSE 0 END) AS in_crm
        FROM lead_prospects l
        GROUP BY l.country_code, l.country_name
        ORDER BY total_leads DESC
      `)
      .all() as any[];

    const sentByCountryRows = db
      .prepare(`
        SELECT country_code,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent_cnt,
          SUM(CASE WHEN status = 'sent' AND coalesce(bounced_at, '') != '' THEN 1 ELSE 0 END) AS bounce_cnt
        FROM email_send_logs
        WHERE country_code != ''
        GROUP BY country_code
      `)
      .all() as any[];
    const sentByCountryMap = new Map(sentByCountryRows.map((r) => [r.country_code, r]));

    const countryStats = byCountry.map((c) => {
      const sc = sentByCountryMap.get(c.country_code);
      const sentCnt = Number(sc?.sent_cnt || 0);
      const bounceCnt = Number(sc?.bounce_cnt || 0);
      const repliedCnt = Number(c.replied || 0);
      const denom = Math.max(sentCnt - bounceCnt, Number(c.contacted || 0));
      const preset = COUNTRY_PRESETS.find((p) => p.code === c.country_code);
      return {
        ...c,
        lang: preset?.lang || 'en',
        sent_emails: sentCnt,
        bounced: bounceCnt,
        reply_rate_pct: denom > 0 ? Number(((repliedCnt / denom) * 100).toFixed(1)) : 0,
      };
    });

    // By role tag & priority tag
    const allLeads = db.prepare('SELECT tags, primary_email, auto_send_excluded, outreach_status, last_reply_at, crm_customer_id FROM lead_prospects').all() as any[];
    const roleList = ['独立经销商', '机电工程商', '设备租赁商', '维保配件商', '品牌官方代理/原厂', '社媒噪点'];
    const priorityList = ['S-高优目标', 'A-常规开发', 'B-仅WA/待补邮箱', 'X-暂不群发'];

    const aggregateTag = (tagNames: string[]) =>
      tagNames.map((tag) => {
        let total = 0;
        let withEmail = 0;
        let contacted = 0;
        let replied = 0;
        let inCrm = 0;
        for (const l of allLeads) {
          const tlist = String(l.tags || '').split(',').map((s) => s.trim());
          if (!tlist.includes(tag)) continue;
          total += 1;
          if (l.primary_email) withEmail += 1;
          if (['contacted', 'replied', 'qualified'].includes(l.outreach_status)) contacted += 1;
          if (['replied', 'qualified'].includes(l.outreach_status) || l.last_reply_at) replied += 1;
          if (l.crm_customer_id) inCrm += 1;
        }
        return {
          tag,
          total,
          with_email: withEmail,
          contacted,
          replied,
          in_crm: inCrm,
          reply_rate_pct: contacted > 0 ? Number(((replied / contacted) * 100).toFixed(1)) : 0,
        };
      });

    // By template
    const byTemplate = db
      .prepare(`
        SELECT
          t.id, t.name, t.category, t.lang,
          COUNT(s.id) AS sent_cnt,
          SUM(CASE WHEN coalesce(s.bounced_at, '') != '' THEN 1 ELSE 0 END) AS bounce_cnt,
          SUM(CASE WHEN coalesce(s.replied_at, '') != '' THEN 1 ELSE 0 END) AS reply_cnt
        FROM email_templates t
        LEFT JOIN email_send_logs s ON s.template_id = t.id AND s.status = 'sent'
        GROUP BY t.id
        ORDER BY sent_cnt DESC, t.id ASC
      `)
      .all() as any[];

    const templateStats = byTemplate.map((t) => {
      const sentCnt = Number(t.sent_cnt || 0);
      const bounceCnt = Number(t.bounce_cnt || 0);
      const replyCnt = Number(t.reply_cnt || 0);
      const deliv = Math.max(0, sentCnt - bounceCnt);
      return {
        ...t,
        sent_cnt: sentCnt,
        bounce_cnt: bounceCnt,
        reply_cnt: replyCnt,
        reply_rate_pct: deliv > 0 ? Number(((replyCnt / deliv) * 100).toFixed(1)) : 0,
      };
    });

    // Last 14 days daily trend
    const dailyRows = db
      .prepare(`
        SELECT
          date(created_at) AS day,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN status = 'sent' AND coalesce(replied_at, '') != '' THEN 1 ELSE 0 END) AS replied
        FROM email_send_logs
        WHERE date(created_at) >= date('now', 'localtime', '-13 days')
        GROUP BY date(created_at)
        ORDER BY day ASC
      `)
      .all() as any[];

    res.json({
      funnel: {
        total_leads: Number(leadFunnel?.total_leads || 0),
        with_email: Number(leadFunnel?.with_email || 0),
        eligible_auto: Number(leadFunnel?.eligible_auto || 0),
        excluded_leads: Number(leadFunnel?.excluded_leads || 0),
        contacted_leads: Number(leadFunnel?.contacted_leads || 0),
        replied_leads: Number(leadFunnel?.replied_leads || 0),
        crm_converted: Number(leadFunnel?.crm_converted || 0),
        total_sent: totalSent,
        auto_sent: Number(emailFunnel?.auto_sent || 0),
        total_failed: Number(emailFunnel?.total_failed || 0),
        bounced_count: bounced,
        delivered_count: delivered,
        replied_emails: repliedEmails,
        reply_rate_pct: delivered > 0 ? Number(((repliedEmails / delivered) * 100).toFixed(1)) : 0,
      },
      by_country: countryStats,
      by_role: aggregateTag(roleList),
      by_priority: aggregateTag(priorityList),
      by_template: templateStats,
      daily_trend: dailyRows,
    });
  });
}
