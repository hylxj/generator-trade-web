import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { db } from './db.js';
import type { TokenPayload } from './auth.js';

const PROMO_CONFIG_PATH = process.env.PROMO_CONFIG_PATH || '/opt/promo/config.toml';
const SITE_PUBLIC_URL = process.env.SITE_PUBLIC_URL || 'https://www.dinggangpower.com';

export interface AiSalesConfigRow {
  id: number;
  enabled: number;
  persona_name: string;
  provider: string;
  api_base: string;
  model_name: string;
  api_key: string;
  daily_limit: number;
  max_turns_per_session: number;
  custom_prompt: string;
  updated_at: string;
}

export interface DeliverySlots {
  power_kw: string;
  voltage_freq: string;
  enclosure_duty: string;
  qty_brand: string;
  destination_contact: string;
}

export const PROVIDER_PRESETS: Record<string, { label: string; api_base: string; model_name: string }> = {
  deepseek: {
    label: 'DeepSeek (推荐·性价比极高)',
    api_base: 'https://api.deepseek.com/v1',
    model_name: 'deepseek-chat',
  },
  gemini: {
    label: 'Google Gemini (海外小语种最快)',
    api_base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model_name: 'gemini-2.5-flash',
  },
  qwen: {
    label: '通义千问 Qwen (阿里云极稳)',
    api_base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model_name: 'qwen-plus',
  },
  minimax: {
    label: 'MiniMax 文本模型',
    api_base: 'https://api.minimaxi.com/v1',
    model_name: 'MiniMax-M1',
  },
  openai_compat: {
    label: '自定义 OpenAI 兼容接口',
    api_base: 'https://api.openai.com/v1',
    model_name: 'gpt-4o-mini',
  },
};

function verifyWebhookSecret(req: express.Request): boolean {
  const expected = String(process.env.SITE_SYNC_SECRET || '').trim();
  const provided = String(req.headers['x-site-secret'] || '').trim();
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readPromoTomlKey(keyName: string): string {
  try {
    if (!fs.existsSync(PROMO_CONFIG_PATH)) return '';
    const txt = fs.readFileSync(PROMO_CONFIG_PATH, 'utf8');
    const re = new RegExp(`^\\s*${keyName}\\s*=\\s*["']([^"']+)["']`, 'm');
    const m = txt.match(re);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

export function ensureAiSalesConfig(): AiSalesConfigRow {
  let row = db.prepare('SELECT * FROM ai_sales_config WHERE id = 1').get() as unknown as AiSalesConfigRow | undefined;
  if (!row) {
    db.prepare(`
      INSERT INTO ai_sales_config (
        id, enabled, persona_name, provider, api_base, model_name, api_key, daily_limit, max_turns_per_session, custom_prompt
      ) VALUES (1, 1, 'Leo', 'deepseek', 'https://api.deepseek.com/v1', 'deepseek-chat', '', 300, 25, '')
    `).run();
    row = db.prepare('SELECT * FROM ai_sales_config WHERE id = 1').get() as unknown as AiSalesConfigRow;
  }
  return row;
}

function resolveRuntimeLlm(cfg: AiSalesConfigRow): { apiBase: string; modelName: string; apiKey: string; keySource: string } {
  const preset = PROVIDER_PRESETS[cfg.provider] || PROVIDER_PRESETS.deepseek;
  const apiBase = (cfg.api_base || preset.api_base).replace(/\/+$/, '');
  const modelName = (cfg.model_name || preset.model_name).trim();

  if (cfg.api_key && cfg.api_key.trim().length > 6) {
    return { apiBase, modelName, apiKey: cfg.api_key.trim(), keySource: 'custom_db' };
  }
  if (cfg.provider === 'deepseek') {
    const envK = String(process.env.DEEPSEEK_API_KEY || '').trim();
    if (envK.length > 6) return { apiBase, modelName, apiKey: envK, keySource: 'env' };
    const promoK = readPromoTomlKey('deepseek_api_key');
    if (promoK.length > 6) return { apiBase, modelName, apiKey: promoK, keySource: 'promo_config' };
  }
  if (cfg.provider === 'gemini') {
    const k = String(process.env.GEMINI_API_KEY || '').trim() || readPromoTomlKey('gemini_api_key');
    if (k.length > 6) return { apiBase, modelName, apiKey: k, keySource: 'env_or_promo' };
  }
  if (cfg.provider === 'qwen') {
    const k = String(process.env.DASHSCOPE_API_KEY || '').trim() || readPromoTomlKey('qwen_api_key');
    if (k.length > 6) return { apiBase, modelName, apiKey: k, keySource: 'env_or_promo' };
  }
  if (cfg.provider === 'minimax') {
    const k = String(process.env.MINIMAX_API_KEY || '').trim() || readPromoTomlKey('minimax_api_key');
    if (k.length > 6) return { apiBase, modelName, apiKey: k, keySource: 'env_or_promo' };
  }
  return { apiBase, modelName, apiKey: '', keySource: 'none' };
}

function parseSlots(raw?: string): DeliverySlots {
  const def: DeliverySlots = {
    power_kw: '',
    voltage_freq: '',
    enclosure_duty: '',
    qty_brand: '',
    destination_contact: '',
  };
  if (!raw) return def;
  try {
    const o = JSON.parse(raw);
    return {
      power_kw: String(o?.power_kw || '').trim(),
      voltage_freq: String(o?.voltage_freq || '').trim(),
      enclosure_duty: String(o?.enclosure_duty || '').trim(),
      qty_brand: String(o?.qty_brand || '').trim(),
      destination_contact: String(o?.destination_contact || '').trim(),
    };
  } catch {
    return def;
  }
}

function countConfirmedSlots(slots: DeliverySlots): number {
  return [slots.power_kw, slots.voltage_freq, slots.enclosure_duty, slots.qty_brand, slots.destination_contact].filter(
    (v) => v && v.trim().length > 0
  ).length;
}

function cleanPowerEn(s: string): string {
  return String(s || '')
    .replace(/\(100%足功率\)/g, '(Full Prime)')
    .replace(/\(标称([^)]+)\)/g, '(Standby $1)');
}

function skuSlug(sku: string): string {
  return String(sku || 'model')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractMaxKw(s: string): number {
  const nums = String(s || '').match(/\d+(?:\.\d+)?/g);
  if (!nums || !nums.length) return 0;
  return Math.max(...nums.map(Number));
}

function quickSpamCheck(text: string): { isSpam: boolean; reason: string } {
  const low = text.toLowerCase();
  const spamPatterns: [RegExp, string][] = [
    [/(seo\s*service|backlink|google\s*ranking|guest\s*post|web\s*design\s*agency|digital\s*marketing\s*agency)/i, '推销 SEO / 建站 / 外链推广广告'],
    [/(we\s+are\s+a\s+freight\s+forwarder|shipping\s+agent\s+in\s+china|air\s+freight\s+rate\s+from\s+china|we\s+offer\s+logistics)/i, '货代 / 物流同行推销广告'],
    [/(crypto|usdt\s+investment|forex\s+signal|casino|viagra|adult\s+dating)/i, '垃圾推广 / 违规广告'],
    [/(做外贸建站|推广引流|海关数据软件|货代庄家|双清包税广告|谷歌代投)/i, '国内推广 / 货代同行广告'],
  ];
  for (const [re, reason] of spamPatterns) {
    if (re.test(low) || re.test(text)) {
      return { isSpam: true, reason };
    }
  }
  return { isSpam: false, reason: '' };
}

function findRelevantPublicProducts(queryText: string): any[] {
  // STRICTLY select public technical fields ONLY — NEVER select cost_cny, markup_pct, or RMB底价!
  const all = db
    .prepare(`
      SELECT id, sku, name_en, category, power_kw, power_kva, engine_brand, alternator_brand,
             voltage_freq, packing_type, dimension_mm, cbm, net_weight, gross_weight
      FROM products
      WHERE publish_to_site = 1
      ORDER BY id ASC
    `)
    .all() as any[];
  if (!all.length) return [];

  const q = queryText.toLowerCase();
  const kwMatches = q.match(/(\d+(?:\.\d+)?)\s*(kw|kva)/gi) || [];
  let targetKw = 0;
  for (const m of kwMatches) {
    const num = parseFloat(m);
    if (!Number.isFinite(num)) continue;
    targetKw = /kva/i.test(m) ? num * 0.8 : num;
    break;
  }

  const brandHints = [
    ['cummins', 'Cummins Series'],
    ['康明斯', 'Cummins Series'],
    ['perkins', 'Perkins Series'],
    ['帕金斯', 'Perkins Series'],
    ['weichai', 'Weichai Series'],
    ['潍柴', 'Weichai Series'],
    ['yuchai', 'Yuchai Series'],
    ['玉柴', 'Yuchai Series'],
    ['shangchai', 'Shangchai Series'],
    ['sdec', 'Shangchai Series'],
    ['上柴', 'Shangchai Series'],
    ['leiteng', 'Leiteng Series'],
    ['ricardo', 'Leiteng Series'],
    ['雷腾', 'Leiteng Series'],
    ['portable', 'Portable Series'],
    ['风冷', 'Portable Series'],
  ];
  const matchedBrand = brandHints.find(([kw]) => q.includes(kw))?.[1] || '';

  let pool = matchedBrand ? all.filter((p) => p.category === matchedBrand) : all;
  if (!pool.length) pool = all;

  if (targetKw > 0) {
    pool = [...pool].sort((a, b) => Math.abs(extractMaxKw(a.power_kw) - targetKw) - Math.abs(extractMaxKw(b.power_kw) - targetKw));
    return pool.slice(0, 8);
  }

  // Default representative spread across popular ratings & brands
  const picks: any[] = [];
  const seen = new Set<string>();
  const preferred = ['CUM-50KW-FP', 'CUM-100KW', 'CUM-200KW', 'CUM-500KW', 'PK-100KW', 'PK-500KW', 'WC-100KW', 'WC-300KW', 'YC-100KW', 'SC-200KW'];
  for (const sku of preferred) {
    const hit = pool.find((p) => p.sku === sku);
    if (hit && !seen.has(hit.sku)) {
      picks.push(hit);
      seen.add(hit.sku);
    }
  }
  for (const p of pool) {
    if (picks.length >= 10) break;
    if (!seen.has(p.sku)) {
      picks.push(p);
      seen.add(p.sku);
    }
  }
  return picks;
}

function searchPublicKbSnippets(queryText: string): string {
  try {
    const words = (queryText.match(/[a-zA-Z0-9\u4e00-\u9fa5]{2,}/g) || []).slice(0, 4);
    if (!words.length) return '';
    const like = `%${words[0]}%`;
    // Exclude sensitive internal pricing/cost docs from public chat context
    const rows = db
      .prepare(`
        SELECT title, summary FROM kb_documents
        WHERE (title LIKE ? OR tags LIKE ? OR summary LIKE ?)
          AND title NOT LIKE '%价格%' AND title NOT LIKE '%底价%' AND title NOT LIKE '%会议纪要%'
        LIMIT 2
      `)
      .all(like, like, like) as { title: string; summary: string }[];
    if (!rows.length) return '';
    return rows.map((r) => `- ${r.title}: ${String(r.summary || '').slice(0, 180)}`).join('\n');
  } catch {
    return '';
  }
}

async function callChatLlm(
  cfg: AiSalesConfigRow,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  expectJson = true
): Promise<{ content: string; model: string; provider: string }> {
  const rt = resolveRuntimeLlm(cfg);
  if (!rt.apiKey) {
    throw new Error(`未配置 ${cfg.provider} API Key，请在「AI 智能销售 → 模型设置」中填写`);
  }

  const body: any = {
    model: rt.modelName,
    messages,
    temperature: expectJson ? 0.3 : 0.4,
    max_tokens: 1100,
  };
  if (expectJson && cfg.provider !== 'minimax') {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 32000);
  try {
    const res = await fetch(`${rt.apiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rt.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await res.text();
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${raw.slice(0, 220)}`);
    }
    const parsed = JSON.parse(raw);
    const content = String(parsed?.choices?.[0]?.message?.content || '').trim();
    if (!content) throw new Error('LLM returned empty response');
    return { content, model: rt.modelName, provider: cfg.provider };
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonSafe(raw: string): any | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function syncBuyerToCrm(sessionId: number, session: any, slots: DeliverySlots, summaryZh: string): number | null {
  const email = String(session.buyer_email || '').trim();
  const whatsapp = String(session.buyer_whatsapp || '').trim();
  const name = String(session.buyer_name || '').trim();
  const company = String(session.buyer_company || '').trim();
  const country = String(session.buyer_country || '').trim();
  if (!email && !whatsapp) return session.customer_id || null;

  let customerId: number | null = session.customer_id ? Number(session.customer_id) : null;
  if (!customerId && email) {
    const hit = db.prepare('SELECT id FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1').get(email) as any;
    if (hit) customerId = Number(hit.id);
  }
  if (!customerId && whatsapp) {
    const hit = db.prepare('SELECT id FROM customers WHERE whatsapp = ? AND whatsapp != "" LIMIT 1').get(whatsapp) as any;
    if (hit) customerId = Number(hit.id);
  }

  const noteStr = [
    slots.power_kw ? `功率: ${slots.power_kw}` : '',
    slots.voltage_freq ? `电压频率: ${slots.voltage_freq}` : '',
    slots.enclosure_duty ? `箱体工况: ${slots.enclosure_duty}` : '',
    slots.qty_brand ? `数量品牌: ${slots.qty_brand}` : '',
    summaryZh ? `AI摘要: ${summaryZh}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  if (customerId) {
    db.prepare(`
      UPDATE customers SET
        company_name = CASE WHEN company_name = '' AND ? != '' THEN ? ELSE company_name END,
        contact_name = CASE WHEN contact_name = '' AND ? != '' THEN ? ELSE contact_name END,
        country = CASE WHEN country = '' AND ? != '' THEN ? ELSE country END,
        whatsapp = CASE WHEN whatsapp = '' AND ? != '' THEN ? ELSE whatsapp END,
        email = CASE WHEN email = '' AND ? != '' THEN ? ELSE email END,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(company, company, name, name, country, country, whatsapp, whatsapp, email, email, customerId);
  } else {
    const info = db
      .prepare(`
        INSERT INTO customers (
          company_name, country, contact_name, email, phone, whatsapp, tax_id,
          address, port_of_discharge, currency, level, source, notes, owner_id
        ) VALUES (?, ?, ?, ?, '', ?, '', '', '', 'USD', 'A', 'Website AI Sales (dinggangpower.com)', ?, 1)
      `)
      .run(company || name || email || whatsapp, country, name || company || 'Website Buyer', email, whatsapp, noteStr);
    customerId = Number(info.lastInsertRowid);
  }

  db.prepare('UPDATE ai_sales_sessions SET customer_id = ? WHERE id = ?').run(customerId, sessionId);
  return customerId;
}

export async function processAiChatTurn(input: {
  session_key: string;
  message: string;
  lang?: string;
  page?: string;
  ip?: string;
  channel?: 'web_chat' | 'web_form' | 'erp_sim';
}): Promise<{
  session_id: number;
  session_key: string;
  reply: string;
  status: string;
  is_spam: boolean;
  intent_score: number;
  slots: DeliverySlots;
  confirmed_count: number;
  matched_models: { sku: string; name_en: string; power_kw: string; power_kva: string; engine_brand: string; url: string }[];
  handoff: boolean;
}> {
  const cfg = ensureAiSalesConfig();
  const sessionKey = String(input.session_key || crypto.randomUUID()).trim().slice(0, 80);
  const userMsg = String(input.message || '').trim().slice(0, 1500);
  if (!userMsg) throw new Error('message required');

  // Check daily budget fuse
  const todayCount = Number(
    (
      db
        .prepare("SELECT COUNT(*) as c FROM ai_sales_messages WHERE role = 'assistant' AND date(created_at) = date('now', 'localtime')")
        .get() as any
    )?.c || 0
  );

  // Get or create session
  let session = db.prepare('SELECT * FROM ai_sales_sessions WHERE session_key = ?').get(sessionKey) as any;
  if (!session) {
    const info = db
      .prepare(`
        INSERT INTO ai_sales_sessions (session_key, channel, status, visitor_ip, visitor_lang, source_page)
        VALUES (?, ?, 'active', ?, ?, ?)
      `)
      .run(sessionKey, input.channel || 'web_chat', String(input.ip || '').slice(0, 64), String(input.lang || 'en').slice(0, 12), String(input.page || '/').slice(0, 120));
    session = db.prepare('SELECT * FROM ai_sales_sessions WHERE id = ?').get(Number(info.lastInsertRowid));
  }

  // Save user message first
  const userMsgInfo = db
    .prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)')
    .run(session.id, 'user', userMsg, '');
  const userMsgId = Number(userMsgInfo.lastInsertRowid);

  // Enforce enabled flag, daily fuse, and per-session turn limit
  if (!cfg.enabled || todayCount >= cfg.daily_limit || Number(session.turn_count || 0) >= cfg.max_turns_per_session) {
    const fallbackReply =
      String(input.lang || '').startsWith('zh')
        ? '感谢您的咨询！我们的高级外贸工程师已准备为您出正式报价，请直接联系 WhatsApp / 电话 +86 17711023885 或发送需求至 dinggang4500@gmail.com。'
        : 'Thank you for your inquiry! Our export engineer is ready to send your formal FOB/CIF quotation directly. Please message us on WhatsApp +86 17711023885 or email dinggang4500@gmail.com.';
    db.prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)').run(
      session.id,
      'assistant',
      fallbackReply,
      '达到单会话/每日保护阈值，已引导转接人工 WhatsApp/邮箱'
    );
    const curSlots = parseSlots(session.slots_json);
    return {
      session_id: session.id,
      session_key: sessionKey,
      reply: fallbackReply,
      status: session.status,
      is_spam: Boolean(session.is_spam),
      intent_score: Number(session.intent_score || 0),
      slots: curSlots,
      confirmed_count: countConfirmedSlots(curSlots),
      matched_models: [],
      handoff: session.status === 'handoff',
    };
  }

  // Fast pre-filter for obvious spam / SEO / freight ads (saves tokens!)
  const preSpam = quickSpamCheck(userMsg);
  if (preSpam.isSpam) {
    const politeDecline =
      'Thank you for reaching out. This desk exclusively handles diesel, gas and portable generator set purchase inquiries for DINGGANG Power.';
    db.prepare('UPDATE ai_sales_messages SET content_zh = ? WHERE id = ?').run(`[已拦截] ${userMsg}`, userMsgId);
    db.prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)').run(
      session.id,
      'assistant',
      politeDecline,
      '系统自动拦截非目标推广/同行消息，已礼貌拒接。'
    );
    db.prepare(`
      UPDATE ai_sales_sessions SET
        status = 'blocked', is_spam = 1, spam_reason = ?, intent_score = 0,
        ai_summary_zh = ?, ai_next_action_zh = '已自动拦截，无需人工跟进',
        turn_count = turn_count + 1, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(preSpam.reason, `拦截非目标消息：${preSpam.reason}`, session.id);

    return {
      session_id: session.id,
      session_key: sessionKey,
      reply: politeDecline,
      status: 'blocked',
      is_spam: true,
      intent_score: 0,
      slots: parseSlots(session.slots_json),
      confirmed_count: 0,
      matched_models: [],
      handoff: false,
    };
  }

  // Gather conversation history (last 12 messages) + relevant public ERP catalog models + KB snippets
  const historyRows = db
    .prepare('SELECT role, content FROM ai_sales_messages WHERE session_id = ? ORDER BY id DESC LIMIT 12')
    .all(session.id) as { role: 'user' | 'assistant'; content: string }[];
  historyRows.reverse();

  const combinedText = historyRows.map((h) => h.content).join(' ');
  const relevantProducts = findRelevantPublicProducts(combinedText);
  const catalogContext = relevantProducts
    .map(
      (p) =>
        `- SKU: ${p.sku} | ${p.name_en} | Power: ${cleanPowerEn(p.power_kw)} / ${p.power_kva} | Engine: ${p.engine_brand} | Alt: ${p.alternator_brand} | Volt: ${p.voltage_freq} | Size: ${p.dimension_mm}mm, ${p.cbm}m³, NW ${p.net_weight}kg`
    )
    .join('\n');
  const kbSnippets = searchPublicKbSnippets(userMsg);
  const existingSlots = parseSlots(session.slots_json);

  const systemPrompt = `You are ${cfg.persona_name || 'Leo'}, Factory Sizing & Quote Advisor at DINGGANG Power (Chengdu Dinggang Zhuoyue Technology Co., Ltd., China — https://www.dinggangpower.com, WhatsApp/Tel: +86 17711023885, Email: dinggang4500@gmail.com).

MISSION:
1. Reply warmly, concisely, and professionally in the EXACT SAME LANGUAGE as the buyer (English, Spanish, French, Portuguese, Arabic, Russian, Chinese, etc.). Never introduce yourself as an "AI" or "bot" unprompted; however, if a buyer directly asks whether you are an AI/bot, answer honestly and politely (state that you are DINGGANG's instant sizing assistant helping match specs immediately, while our senior export engineer personally reviews every formal PI and is available directly on WhatsApp +86 17711023885).
2. Answer technical diesel/gas/portable generator questions accurately using ONLY the verified catalog below (3kW–2000kW, PF 0.8: kW = kVA × 0.8, 50Hz 400/230V or 60Hz 440/254V/480/277V, 100% copper brushless alternators, Open-Frame / Silent Canopy 68-75dBA / ISO 20ft-40ft Container / ATS auto-start / 50°C tropical radiator).
3. Guide the buyer step-by-step (asking at most 1–2 friendly, natural questions per turn — NEVER interrogate with a long checklist) to collect 5 core quotation slots:
   - power_kw: required kW or kVA (Prime vs Standby)
   - voltage_freq: 50Hz or 60Hz & voltage
   - enclosure_duty: Open / Silent Canopy / Trailer / Containerized & application
   - qty_brand: quantity & preferred engine brand (Cummins, Perkins, Weichai, Yuchai, Shangchai, Leiteng)
   - destination_contact: destination country/port + buyer's Email or WhatsApp to send formal FOB/CIF quotation & datasheet
4. STRICT COMMERCIAL GUARDRAILS:
   - NEVER invent factory prices, NEVER disclose RMB costs, NEVER fabricate ISO/CE certificates (state verified docs accompany formal PI).
   - If the user asks for price, recommend 1–3 matching SKUs from the catalog below and politely ask for their destination port + Email/WhatsApp so our export engineer sends a formal FOB/CIF quotation within 24h (or invite direct WhatsApp +86 17711023885).
5. SPAM / PEER DETECTION:
   - Flag is_spam=true ONLY for obvious marketing ads (SEO, logistics promotion, irrelevant spam, spam bots). Genuine short buyer questions like "100kw price?" are NOT spam!

CURRENT KNOWN SLOTS (merge and keep previously confirmed info unless updated):
${JSON.stringify(existingSlots)}

MATCHING PUBLIC DINGGANG CATALOG MODELS (verified specs only):
${catalogContext}
${kbSnippets ? `\nPUBLIC TECHNICAL NOTES:\n${kbSnippets}` : ''}
${cfg.custom_prompt ? `\nEXTRA COMPANY SALES RULES:\n${cfg.custom_prompt}` : ''}

OUTPUT STRICT JSON ONLY (no markdown fences) with this exact schema:
{
  "reply": "Your helpful, concise reply in the buyer's language (max 140 words).",
  "reply_zh": "Concise Chinese translation of your reply for internal CRM review.",
  "user_zh": "Concise Chinese translation of the buyer's latest message.",
  "detected_lang": "en|zh|es|fr|pt|ar|ru|other",
  "is_spam": false,
  "spam_reason": "",
  "intent_score": 0-100,
  "ready_for_handoff": false,
  "buyer": { "name": "", "company": "", "email": "", "whatsapp": "", "country": "" },
  "slots": {
    "power_kw": "",
    "voltage_freq": "",
    "enclosure_duty": "",
    "qty_brand": "",
    "destination_contact": ""
  },
  "matched_skus": ["SKU1", "SKU2"],
  "summary_zh": "1-sentence Chinese summary of buyer need for sales manager.",
  "next_action_zh": "1-sentence Chinese recommended next step for human sales."
}`;

  const llmMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...historyRows.map((h) => ({ role: h.role, content: h.content })),
  ];

  let parsed: any = null;
  try {
    const llmRes = await callChatLlm(cfg, llmMessages, true);
    parsed = parseJsonSafe(llmRes.content);
  } catch (err: any) {
    console.error('[ai_sales] LLM error:', err?.message || err);
  }

  // Graceful fallback if LLM temporarily errors
  if (!parsed || typeof parsed.reply !== 'string') {
    const topSkus = relevantProducts.slice(0, 3);
    const fbReply =
      String(input.lang || '').startsWith('zh')
        ? `您好！我是鼎钢发电机选型顾问 ${cfg.persona_name}。我们供应 3kW–2000kW 康明斯、帕金斯、潍柴、玉柴、上柴柴油发电机组（支持 50/60Hz、静音箱、集装箱与 ATS 自启）。方便告知您需要的功率（kW/kVA）、目的港以及您的邮箱或 WhatsApp 吗？您也可以直接联系 +86 17711023885。`
        : `Hello! I'm ${cfg.persona_name} from DINGGANG Power. We supply 3kW–2000kW Cummins, Perkins, Weichai, Yuchai & Shangchai diesel generator sets (50/60Hz, open/silent/containerized). Could you share your required kW/kVA, voltage/frequency, and destination port (plus your Email or WhatsApp for a formal FOB/CIF quote)? You can also reach us directly on WhatsApp +86 17711023885.`;
    db.prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)').run(
      session.id,
      'assistant',
      fbReply,
      'AI 暂忙，已发送标准兜底回复并引导留资。'
    );
    db.prepare("UPDATE ai_sales_sessions SET turn_count = turn_count + 1, updated_at = datetime('now', 'localtime') WHERE id = ?").run(session.id);
    return {
      session_id: session.id,
      session_key: sessionKey,
      reply: fbReply,
      status: session.status,
      is_spam: false,
      intent_score: Number(session.intent_score || 25),
      slots: existingSlots,
      confirmed_count: countConfirmedSlots(existingSlots),
      matched_models: topSkus.map((p) => ({
        sku: p.sku,
        name_en: p.name_en,
        power_kw: cleanPowerEn(p.power_kw),
        power_kva: p.power_kva,
        engine_brand: p.engine_brand,
        url: `/models/${skuSlug(p.sku)}.html`,
      })),
      handoff: false,
    };
  }

  // Merge extracted slots & buyer details (never lose previously captured info!)
  const mergedSlots: DeliverySlots = {
    power_kw: String(parsed?.slots?.power_kw || '').trim() || existingSlots.power_kw,
    voltage_freq: String(parsed?.slots?.voltage_freq || '').trim() || existingSlots.voltage_freq,
    enclosure_duty: String(parsed?.slots?.enclosure_duty || '').trim() || existingSlots.enclosure_duty,
    qty_brand: String(parsed?.slots?.qty_brand || '').trim() || existingSlots.qty_brand,
    destination_contact: String(parsed?.slots?.destination_contact || '').trim() || existingSlots.destination_contact,
  };

  // Regex fallback for email / phone if buyer typed them in message
  const emailMatch = userMsg.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const waMatch = userMsg.match(/(?:\+?\d[\d\s\-()]{7,18}\d)/);
  const buyerName = String(parsed?.buyer?.name || '').trim() || session.buyer_name;
  const buyerCompany = String(parsed?.buyer?.company || '').trim() || session.buyer_company;
  const buyerEmail = String(parsed?.buyer?.email || '').trim() || (emailMatch ? emailMatch[0] : '') || session.buyer_email;
  const buyerWhatsapp = String(parsed?.buyer?.whatsapp || '').trim() || (waMatch ? waMatch[0].trim() : '') || session.buyer_whatsapp;
  const buyerCountry = String(parsed?.buyer?.country || '').trim() || session.buyer_country;

  if (!mergedSlots.destination_contact && (buyerCountry || buyerEmail || buyerWhatsapp)) {
    mergedSlots.destination_contact = [buyerCountry, buyerEmail || buyerWhatsapp].filter(Boolean).join(' · ');
  }

  const confirmedCount = countConfirmedSlots(mergedSlots);
  const isSpam = Boolean(parsed.is_spam);
  const intentScore = isSpam
    ? 0
    : Math.min(100, Math.max(Number(parsed.intent_score || 0), confirmedCount * 18 + (buyerEmail || buyerWhatsapp ? 20 : 0)));

  const hasContact = Boolean(buyerEmail || buyerWhatsapp);
  const shouldHandoff = !isSpam && (Boolean(parsed.ready_for_handoff) || (confirmedCount >= 3 && hasContact) || intentScore >= 75);
  const nextStatus =
    session.status === 'converted'
      ? 'converted'
      : isSpam
      ? 'blocked'
      : shouldHandoff
      ? 'handoff'
      : 'active';

  // Validate matched SKUs against real DB
  const skuListRaw: string[] = Array.isArray(parsed.matched_skus) ? parsed.matched_skus.map(String) : [];
  const validSkuSet = new Set(relevantProducts.map((p) => p.sku));
  let matchedProducts = relevantProducts.filter((p) => skuListRaw.includes(p.sku)).slice(0, 3);
  if (!matchedProducts.length && mergedSlots.power_kw) {
    matchedProducts = relevantProducts.slice(0, 3);
  }
  const matchedSkus = matchedProducts.map((p) => p.sku).filter((s) => validSkuSet.has(s));

  const replyText = String(parsed.reply || '').trim();
  const replyZh = String(parsed.reply_zh || replyText).trim();
  const userZh = String(parsed.user_zh || userMsg).trim();
  const summaryZh = String(parsed.summary_zh || session.ai_summary_zh || '').trim();
  const nextActionZh = String(parsed.next_action_zh || session.ai_next_action_zh || '').trim();
  const detectedLang = String(parsed.detected_lang || session.visitor_lang || input.lang || 'en').slice(0, 12);

  db.prepare('UPDATE ai_sales_messages SET content_zh = ? WHERE id = ?').run(userZh, userMsgId);
  db.prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)').run(
    session.id,
    'assistant',
    replyText,
    replyZh
  );

  db.prepare(`
    UPDATE ai_sales_sessions SET
      status = ?, visitor_lang = ?, buyer_name = ?, buyer_company = ?, buyer_email = ?, buyer_whatsapp = ?, buyer_country = ?,
      intent_score = ?, is_spam = ?, spam_reason = ?, slots_json = ?, matched_skus_json = ?,
      ai_summary_zh = ?, ai_next_action_zh = ?, turn_count = turn_count + 1,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    nextStatus,
    detectedLang,
    buyerName,
    buyerCompany,
    buyerEmail,
    buyerWhatsapp,
    buyerCountry,
    intentScore,
    isSpam ? 1 : 0,
    String(parsed.spam_reason || ''),
    JSON.stringify(mergedSlots),
    JSON.stringify(matchedSkus),
    summaryZh,
    nextActionZh,
    session.id
  );

  // Auto-sync high-intent or contact-captured leads into ERP CRM customers table
  if (!isSpam && (buyerEmail || buyerWhatsapp)) {
    const refreshed = db.prepare('SELECT * FROM ai_sales_sessions WHERE id = ?').get(session.id);
    syncBuyerToCrm(session.id, refreshed, mergedSlots, summaryZh);
  }

  return {
    session_id: session.id,
    session_key: sessionKey,
    reply: replyText,
    status: nextStatus,
    is_spam: isSpam,
    intent_score: intentScore,
    slots: mergedSlots,
    confirmed_count: confirmedCount,
    matched_models: matchedProducts.map((p) => ({
      sku: p.sku,
      name_en: p.name_en,
      power_kw: cleanPowerEn(p.power_kw),
      power_kva: p.power_kva,
      engine_brand: p.engine_brand,
      url: `/models/${skuSlug(p.sku)}.html`,
    })),
    handoff: nextStatus === 'handoff',
  };
}

/** Ingest classic independent-site contact form submissions into the unified AI Sales Desk (non-blocking). */
export function ingestFormInquiryToAiSales(rec: {
  customerId: number;
  name: string;
  company: string;
  email: string;
  whatsapp: string;
  country: string;
  category: string;
  power: string;
  qty: string;
  application: string;
  message: string;
  lang: string;
  page: string;
}) {
  try {
    const sessionKey = `form-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const fullText = [rec.power, rec.qty, rec.application, rec.message].filter(Boolean).join(' | ');
    const spam = quickSpamCheck(fullText);
    const slots: DeliverySlots = {
      power_kw: rec.power || '',
      voltage_freq: '',
      enclosure_duty: rec.application || '',
      qty_brand: [rec.qty ? `${rec.qty} units` : '', rec.category].filter(Boolean).join(' · '),
      destination_contact: [rec.country, rec.email || rec.whatsapp].filter(Boolean).join(' · '),
    };
    const matched = findRelevantPublicProducts(`${rec.power} ${rec.application} ${rec.message}`).slice(0, 3);
    const confirmed = countConfirmedSlots(slots);
    const status = spam.isSpam ? 'blocked' : confirmed >= 2 ? 'handoff' : 'active';
    const score = spam.isSpam ? 0 : Math.min(95, 45 + confirmed * 12);

    const summaryZh = spam.isSpam
      ? `拦截表单垃圾推广：${spam.reason}`
      : `官网表单询盘：${rec.company || rec.name}（${rec.country || '海外'}）咨询 ${rec.power || rec.category || '发电机组'}${rec.qty ? ` × ${rec.qty}` : ''}`;
    const nextAction = spam.isSpam
      ? '疑似广告/非目标询盘，已自动隔离'
      : '建议立即点击「AI背调」并一键生成 ERP 正式报价单通过邮件/WhatsApp 发送';

    const info = db
      .prepare(`
        INSERT INTO ai_sales_sessions (
          session_key, channel, status, visitor_lang, source_page,
          buyer_name, buyer_company, buyer_email, buyer_whatsapp, buyer_country,
          intent_score, is_spam, spam_reason, slots_json, matched_skus_json,
          ai_summary_zh, ai_next_action_zh, customer_id, turn_count
        ) VALUES (?, 'web_form', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `)
      .run(
        sessionKey,
        status,
        rec.lang || 'en',
        rec.page || '/contact.html',
        rec.name,
        rec.company,
        rec.email,
        rec.whatsapp,
        rec.country,
        score,
        spam.isSpam ? 1 : 0,
        spam.reason,
        JSON.stringify(slots),
        JSON.stringify(matched.map((p) => p.sku)),
        summaryZh,
        nextAction,
        rec.customerId
      );
    const sid = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO ai_sales_messages (session_id, role, content, content_zh) VALUES (?, ?, ?, ?)').run(
      sid,
      'user',
      `[Website Form] Power: ${rec.power || '-'} | Qty: ${rec.qty || '-'} | App: ${rec.application || '-'} | Msg: ${rec.message || '-'}`,
      summaryZh
    );
  } catch (err) {
    console.warn('[ai_sales] ingestFormInquiry error:', err);
  }
}

async function generateBackgroundCheck(session: any): Promise<string> {
  const cfg = ensureAiSalesConfig();
  const email = String(session.buyer_email || '').trim();
  const domain = email.includes('@') ? email.split('@')[1].toLowerCase() : '';
  const freeDomains = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'qq.com', '163.com', 'proton.me', 'live.com']);

  let siteSnippet = '';
  if (domain && !freeDomains.has(domain) && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(`https://${domain}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DinggangResearch/1.0)' },
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (r.ok) {
        const html = (await r.text()).slice(0, 12000);
        const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descM = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
        const textClean = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 600);
        siteSnippet = `Corporate Website (${domain}):\nTitle: ${titleM ? titleM[1].trim() : '-'}\nMeta: ${descM ? descM[1].trim() : '-'}\nExcerpt: ${textClean}`;
      }
    } catch {
      // site unreachable, continue with LLM domain/country profiling
    }
  }

  const msgs = db
    .prepare('SELECT role, content FROM ai_sales_messages WHERE session_id = ? ORDER BY id ASC LIMIT 12')
    .all(session.id) as any[];
  const slots = parseSlots(session.slots_json);

  const prompt = `你是一位资深中国柴油发电机出口总监，请基于以下客户信息，用简洁清晰的中文输出一份《AI 客户背调与成交策略》（约 280-400 字，分 4 个小标题）：
1. 客户画像与真伪判断（是否真实终端买家/工程商/经销商，邮箱域名可信度）
2. 目标国家电网与工况标准（准确写出该国家/地区标准频率 50Hz 还是 60Hz、常见三相电压、气候温度是否需要 50℃ 热带水箱/防沙尘）
3. 推荐主推机型与加价/配置策略（静音箱/集装箱/ATS/品牌选择：康明斯、帕金斯、潍柴、玉柴、上柴）
4. 下一步破冰/促单话术建议（1-2 句可直接发给客户的英文要点）

客户信息：
- 姓名: ${session.buyer_name || '未知'}
- 公司: ${session.buyer_company || '未知'}
- 邮箱: ${email || '未留'}（域名: ${domain || '无'}）
- WhatsApp: ${session.buyer_whatsapp || '未留'}
- 国家/地区: ${session.buyer_country || '未知'}
- 需求槽位: ${JSON.stringify(slots)}
${siteSnippet ? `\n抓取到的客户官网公开信息：\n${siteSnippet}` : ''}
最近对话：
${msgs.map((m) => `${m.role}: ${m.content}`).join('\n')}`;

  const res = await callChatLlm(cfg, [{ role: 'user', content: prompt }], false);
  return res.content;
}

export function registerAiSalesRoutes(
  app: express.Express,
  deps: {
    extractAuthPayload: (req: express.Request) => TokenPayload | null;
    generateDocNo: () => string;
  }
) {
  ensureAiSalesConfig();

  const requireUser: express.RequestHandler = (req, res, next) => {
    const payload = deps.extractAuthPayload(req);
    if (!payload) return res.status(401).json({ error: '请先登录' });
    (req as any).user = payload;
    next();
  };

  // 1. Public webhook called by overseas dinggangpower.com/api/ai-chat (protected by X-Site-Secret)
  app.post('/api/webhook/ai-chat', async (req, res) => {
    if (!verifyWebhookSecret(req)) {
      return res.status(401).json({ error: 'invalid webhook secret' });
    }
    try {
      const b = req.body || {};
      const out = await processAiChatTurn({
        session_key: String(b.session_id || ''),
        message: String(b.message || ''),
        lang: String(b.lang || 'en'),
        page: String(b.page || '/'),
        ip: String(b.ip || req.ip || ''),
        channel: 'web_chat',
      });
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'AI chat failed' });
    }
  });

  // 2. Workbench Summary + Session List (KPI Funnel + Reception List)
  app.get('/api/ai-sales/summary', requireUser, (req, res) => {
    const status = String(req.query.status || 'all').trim();
    const q = String(req.query.q || '').trim();

    const kpi = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active,
          SUM(CASE WHEN status = 'handoff' THEN 1 ELSE 0 END) as handoff,
          SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) as converted
        FROM ai_sales_sessions
      `)
      .get() as any;

    const todayTurns = Number(
      (
        db
          .prepare("SELECT COUNT(*) as c FROM ai_sales_messages WHERE role = 'assistant' AND date(created_at) = date('now', 'localtime')")
          .get() as any
      )?.c || 0
    );
    const cfg = ensureAiSalesConfig();

    let sql = 'SELECT * FROM ai_sales_sessions WHERE 1=1';
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (q) {
      sql += ' AND (buyer_name LIKE ? OR buyer_company LIKE ? OR buyer_email LIKE ? OR buyer_country LIKE ? OR ai_summary_zh LIKE ? OR slots_json LIKE ?)';
      const pat = `%${q}%`;
      params.push(pat, pat, pat, pat, pat, pat);
    }
    sql += ' ORDER BY updated_at DESC, id DESC LIMIT 100';
    const rows = (db.prepare(sql).all(...params) as any[]).map((r) => {
      const slots = parseSlots(r.slots_json);
      let matchedSkus: string[] = [];
      try {
        matchedSkus = JSON.parse(r.matched_skus_json || '[]');
      } catch {
        matchedSkus = [];
      }
      return {
        ...r,
        slots,
        confirmed_count: countConfirmedSlots(slots),
        matched_skus: matchedSkus,
      };
    });

    res.json({
      kpi: {
        total: Number(kpi?.total || 0),
        blocked: Number(kpi?.blocked || 0),
        active: Number(kpi?.active || 0),
        handoff: Number(kpi?.handoff || 0),
        converted: Number(kpi?.converted || 0),
        today_turns: todayTurns,
        daily_limit: cfg.daily_limit,
      },
      sessions: rows,
    });
  });

  // 3. Single Session Detail (with Bilingual Messages + Matched Models)
  app.get('/api/ai-sales/sessions/:id', requireUser, (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM ai_sales_sessions WHERE id = ?').get(id) as any;
    if (!row) return res.status(404).json({ error: '会话不存在' });
    const messages = db.prepare('SELECT * FROM ai_sales_messages WHERE session_id = ? ORDER BY id ASC').all(id);
    const slots = parseSlots(row.slots_json);
    let matchedSkus: string[] = [];
    try {
      matchedSkus = JSON.parse(row.matched_skus_json || '[]');
    } catch {
      matchedSkus = [];
    }
    const matchedProducts = matchedSkus.length
      ? db
          .prepare(
            `SELECT id, sku, name_en, name_cn, category, power_kw, power_kva, engine_brand, unit_price, image_url FROM products WHERE sku IN (${matchedSkus
              .map(() => '?')
              .join(',')})`
          )
          .all(...matchedSkus)
      : [];

    res.json({
      ...row,
      slots,
      confirmed_count: countConfirmedSlots(slots),
      matched_skus: matchedSkus,
      matched_products: matchedProducts,
      messages,
    });
  });

  // 4. AI Background Check (一键背调)
  app.post('/api/ai-sales/sessions/:id/background-check', requireUser, async (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM ai_sales_sessions WHERE id = ?').get(id) as any;
    if (!row) return res.status(404).json({ error: '会话不存在' });
    try {
      const report = await generateBackgroundCheck(row);
      db.prepare("UPDATE ai_sales_sessions SET background_check_zh = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
        report,
        id
      );
      res.json({ ok: true, background_check_zh: report });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'AI 背调失败' });
    }
  });

  // 5. Update Session Status (manual handoff / block / archive)
  app.patch('/api/ai-sales/sessions/:id/status', requireUser, (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim();
    if (!['active', 'handoff', 'blocked', 'converted', 'archived'].includes(status)) {
      return res.status(400).json({ error: '无效状态' });
    }
    db.prepare("UPDATE ai_sales_sessions SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(status, id);
    res.json({ ok: true, status });
  });

  // 5b. Delete a session (Admin or simulator test sessions)
  app.delete('/api/ai-sales/sessions/:id', requireUser, (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT id, channel FROM ai_sales_sessions WHERE id = ?').get(id) as any;
    if (!row) return res.status(404).json({ error: '会话不存在' });
    if ((req as any).user?.role !== 'admin' && row.channel !== 'erp_sim') {
      return res.status(403).json({ error: '仅管理员可删除正式接待会话' });
    }
    db.prepare('DELETE FROM ai_sales_sessions WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // 6. One-Click Convert to ERP Draft Order / Formal Quotation!
  app.post('/api/ai-sales/sessions/:id/convert-order', requireUser, (req, res) => {
    if ((req as any).user?.role === 'operator') {
      return res.status(403).json({ error: '运营角色无权生成报价单' });
    }
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM ai_sales_sessions WHERE id = ?').get(id) as any;
    if (!row) return res.status(404).json({ error: '会话不存在' });
    const slots = parseSlots(row.slots_json);

    let matchedSkus: string[] = [];
    try {
      matchedSkus = JSON.parse(row.matched_skus_json || '[]');
    } catch {
      matchedSkus = [];
    }
    const skuPick = String(req.body?.sku || matchedSkus[0] || '').trim();
    const prod = skuPick
      ? (db.prepare('SELECT * FROM products WHERE sku = ? LIMIT 1').get(skuPick) as any)
      : (findRelevantPublicProducts(`${slots.power_kw} ${slots.qty_brand}`)[0] || null);

    // Ensure CRM customer exists
    const customerId = syncBuyerToCrm(id, row, slots, row.ai_summary_zh || '');

    const qtyMatch = String(slots.qty_brand || '').match(/\d+/);
    const qty = qtyMatch ? Math.max(1, Math.min(100, Number(qtyMatch[0]))) : 1;
    const docNo = deps.generateDocNo();
    const uid = (req as any).user?.uid || 1;
    const isSilent = /silent|soundproof|静音/i.test(slots.enclosure_duty);
    const isContainer = /container|集装箱/i.test(slots.enclosure_duty);
    const incoterm = /cif/i.test(`${row.ai_summary_zh} ${slots.destination_contact}`)
      ? 'CIF'
      : /fob/i.test(`${row.ai_summary_zh} ${slots.destination_contact}`)
      ? 'FOB'
      : 'EXW';

    const notes = [
      `[AI 智能销售转单] ${row.ai_summary_zh || ''}`.trim(),
      slots.power_kw ? `Power: ${slots.power_kw}` : '',
      slots.voltage_freq ? `Voltage/Freq: ${slots.voltage_freq}` : '',
      slots.enclosure_duty ? `Build/Use: ${slots.enclosure_duty}` : '',
      isSilent ? 'Requested: Soundproof Silent Canopy (please select canopy upgrade in item config).' : '',
      isContainer ? 'Requested: ISO Containerized Enclosure (please select container upgrade in item config).' : '',
    ]
      .filter(Boolean)
      .join('\n');

    const unitPrice = prod ? Number(prod.unit_price || 0) : 0;
    const totalAmount = Number((unitPrice * qty).toFixed(2));

    try {
      db.exec('BEGIN');
      const info = db
        .prepare(`
          INSERT INTO orders (
            doc_no, customer_id, buyer_company, buyer_contact, buyer_email, buyer_phone,
            buyer_address, buyer_country, buyer_tax_id, status, incoterm, currency,
            port_of_loading, port_of_discharge, transport_mode, payment_terms, delivery_time,
            validity_days, shipping_marks, freight_cost, insurance_cost, discount, total_amount,
            theme_id, doc_lang, contract_template, exchange_rate, rebate_rate, owner_id, notes
          ) VALUES (?, ?, ?, ?, ?, ?, '', ?, '', 'quoted', ?, 'USD', ?, ?, 'By Sea',
                    '50% T/T deposit in advance, 50% balance before shipment',
                    '10-20 days after receiving deposit', 30, 'N/M', 0, 0, 0, ?,
                    'classic-blue', 'en', 'standard-tt', 6.71, ?, ?, ?)
        `)
        .run(
          docNo,
          customerId,
          row.buyer_company || row.buyer_name || 'Overseas Buyer',
          row.buyer_name || '',
          row.buyer_email || '',
          row.buyer_whatsapp || '',
          row.buyer_country || '',
          incoterm,
          incoterm === 'EXW' ? 'China Factory (Ex Works)' : 'Qingdao / Shanghai, China',
          row.buyer_country || '',
          totalAmount,
          incoterm === 'EXW' ? 0 : 13,
          uid,
          notes
        );
      const orderId = Number(info.lastInsertRowid);
      if (prod) {
        db.prepare(`
          INSERT INTO order_items (
            order_id, product_id, sku, name_en, name_cn, specs, hs_code, customs_elements, image_url,
            quantity, unit, unit_price, amount, packing_type, packages, cbm_unit, nw_unit, gw_unit, cost_cny, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `).run(
          orderId,
          prod.id,
          prod.sku,
          prod.name_en,
          prod.name_cn || '',
          prod.specs || '',
          prod.hs_code || '8502110000',
          prod.customs_elements || '',
          prod.image_url || '',
          qty,
          prod.unit || 'SET',
          unitPrice,
          totalAmount,
          prod.packing_type || 'Plywood Case',
          qty,
          Number(prod.cbm || 0),
          Number(prod.net_weight || 0),
          Number(prod.gross_weight || 0),
          Number(prod.cost_cny || 0)
        );
      }
      db.prepare("UPDATE ai_sales_sessions SET status = 'converted', order_id = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
        orderId,
        id
      );
      db.exec('COMMIT');
      res.json({ ok: true, order_id: orderId, doc_no: docNo, site_url: SITE_PUBLIC_URL });
    } catch (err: any) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err?.message || '转单失败' });
    }
  });

  // 7. In-ERP AI Sales Simulator (for boss/sales testing)
  app.post('/api/ai-sales/test-chat', requireUser, async (req, res) => {
    try {
      const b = req.body || {};
      const out = await processAiChatTurn({
        session_key: String(b.session_key || `sim-${Date.now()}`),
        message: String(b.message || ''),
        lang: String(b.lang || 'en'),
        page: '/erp-simulator',
        ip: '127.0.0.1',
        channel: 'erp_sim',
      });
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || '模拟测试失败' });
    }
  });

  // 8. Get / Update Hot-Switchable LLM Model & Guardrail Config (Admin only for writes)
  app.get('/api/ai-sales/config', requireUser, (_req, res) => {
    const cfg = ensureAiSalesConfig();
    const rt = resolveRuntimeLlm(cfg);
    res.json({
      enabled: Boolean(cfg.enabled),
      persona_name: cfg.persona_name,
      provider: cfg.provider,
      api_base: cfg.api_base,
      model_name: cfg.model_name,
      daily_limit: cfg.daily_limit,
      max_turns_per_session: cfg.max_turns_per_session,
      custom_prompt: cfg.custom_prompt,
      has_api_key: Boolean(rt.apiKey),
      key_source: rt.keySource,
      presets: PROVIDER_PRESETS,
    });
  });

  app.put('/api/ai-sales/config', requireUser, (req, res) => {
    if ((req as any).user?.role !== 'admin') {
      return res.status(403).json({ error: '仅管理员可修改 AI 模型配置' });
    }
    const cur = ensureAiSalesConfig();
    const b = req.body || {};
    const provider = String(b.provider || cur.provider).trim();
    const preset = PROVIDER_PRESETS[provider] || PROVIDER_PRESETS.deepseek;
    const apiBase = String(b.api_base ?? preset.api_base).trim() || preset.api_base;
    const modelName = String(b.model_name ?? preset.model_name).trim() || preset.model_name;
    // Only overwrite stored api_key if user explicitly entered a new non-empty key or requested clearing it
    let nextKey = cur.api_key;
    if (b.clear_api_key) {
      nextKey = '';
    } else if (typeof b.api_key === 'string' && b.api_key.trim().length > 0) {
      nextKey = b.api_key.trim();
    }

    db.prepare(`
      UPDATE ai_sales_config SET
        enabled = ?, persona_name = ?, provider = ?, api_base = ?, model_name = ?,
        api_key = ?, daily_limit = ?, max_turns_per_session = ?, custom_prompt = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = 1
    `).run(
      b.enabled === false ? 0 : 1,
      String(b.persona_name || 'Leo').trim().slice(0, 40),
      provider,
      apiBase,
      modelName,
      nextKey,
      Math.max(10, Math.min(5000, Number(b.daily_limit || 300))),
      Math.max(5, Math.min(60, Number(b.max_turns_per_session || 25))),
      String(b.custom_prompt || '').slice(0, 2000)
    );
    const updated = ensureAiSalesConfig();
    const rt = resolveRuntimeLlm(updated);
    res.json({
      ok: true,
      enabled: Boolean(updated.enabled),
      persona_name: updated.persona_name,
      provider: updated.provider,
      api_base: updated.api_base,
      model_name: updated.model_name,
      daily_limit: updated.daily_limit,
      max_turns_per_session: updated.max_turns_per_session,
      custom_prompt: updated.custom_prompt,
      has_api_key: Boolean(rt.apiKey),
      key_source: rt.keySource,
    });
  });
}
