import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type express from 'express';
import ExcelJS from 'exceljs';
import { db } from './db.js';

const execFileAsync = promisify(execFile);

export interface CountryPreset {
  code: string;
  gl: string;
  name_cn: string;
  name_en: string;
  lang: 'en' | 'fr' | 'es';
  utc_offset: number;
  calling_code: string;
  mobile_prefixes: string[];
  cities: string[];
  port_of_discharge: string;
  domain_tld: string;
  default_maps_keywords: string[];
  default_web_queries: string[];
}

export const COUNTRY_PRESETS: CountryPreset[] = [
  {
    code: 'GH',
    gl: 'gh',
    name_cn: '加纳',
    name_en: 'Ghana',
    lang: 'en',
    utc_offset: 0,
    calling_code: '233',
    mobile_prefixes: ['20', '23', '24', '25', '26', '27', '28', '50', '53', '54', '55', '56', '57', '59'],
    cities: ['Accra', 'Tema', 'Kumasi', 'Takoradi', 'Tamale'],
    port_of_discharge: 'Tema Port, Ghana',
    domain_tld: '.com.gh',
    default_maps_keywords: [
      'diesel generator supplier',
      'generator dealer',
      'power generator sales',
      'generator rental',
    ],
    default_web_queries: [
      'diesel generator dealer Ghana whatsapp',
      'diesel generator distributor Accra Tema Ghana contact',
      'cummins perkins diesel generator supplier Ghana',
    ],
  },
  {
    code: 'NG',
    gl: 'ng',
    name_cn: '尼日利亚',
    name_en: 'Nigeria',
    lang: 'en',
    utc_offset: 1,
    calling_code: '234',
    mobile_prefixes: ['70', '80', '81', '90', '91'],
    cities: ['Lagos', 'Abuja', 'Port Harcourt', 'Kano', 'Ibadan'],
    port_of_discharge: 'Apapa / Tin Can Port, Lagos, Nigeria',
    domain_tld: '.com.ng',
    default_maps_keywords: ['diesel generator supplier', 'generator dealer', 'industrial generator', 'generator rental'],
    default_web_queries: [
      'diesel generator dealer Lagos Nigeria whatsapp',
      'diesel generator distributor Nigeria contact email',
    ],
  },
  {
    code: 'CI',
    gl: 'ci',
    name_cn: '科特迪瓦',
    name_en: "Cote d'Ivoire",
    lang: 'fr',
    utc_offset: 0,
    calling_code: '225',
    mobile_prefixes: ['01', '05', '07'],
    cities: ['Abidjan', 'San-Pedro', 'Bouake'],
    port_of_discharge: "Abidjan Port, Cote d'Ivoire",
    domain_tld: '.ci',
    default_maps_keywords: ['groupe electrogene', 'vente groupe electrogene', 'diesel generator supplier'],
    default_web_queries: [
      'groupe electrogene diesel Abidjan contact email',
      'fournisseur groupe electrogene Cote d Ivoire whatsapp',
    ],
  },
  {
    code: 'TG',
    gl: 'tg',
    name_cn: '多哥',
    name_en: 'Togo',
    lang: 'fr',
    utc_offset: 0,
    calling_code: '228',
    mobile_prefixes: ['70', '79', '90', '91', '92', '93', '96', '97', '98', '99'],
    cities: ['Lome', 'Kara', 'Sokode'],
    port_of_discharge: 'Lome Port, Togo',
    domain_tld: '.tg',
    default_maps_keywords: ['groupe electrogene', 'vente groupe electrogene', 'diesel generator supplier'],
    default_web_queries: [
      'groupe electrogene Lome Togo contact email',
      'diesel generator supplier Lome Togo',
    ],
  },
  {
    code: 'BJ',
    gl: 'bj',
    name_cn: '贝宁',
    name_en: 'Benin',
    lang: 'fr',
    utc_offset: 1,
    calling_code: '229',
    mobile_prefixes: ['01', '40', '41', '50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '62', '63', '64', '65', '66', '67', '68', '69', '90', '91', '94', '95', '96', '97', '98', '99'],
    cities: ['Cotonou', 'Porto-Novo', 'Parakou'],
    port_of_discharge: 'Cotonou Port, Benin',
    domain_tld: '.bj',
    default_maps_keywords: ['groupe electrogene', 'vente groupe electrogene', 'diesel generator supplier'],
    default_web_queries: [
      'groupe electrogene Cotonou Benin contact email',
      'diesel generator supplier Cotonou Benin',
    ],
  },
  {
    code: 'CM',
    gl: 'cm',
    name_cn: '喀麦隆',
    name_en: 'Cameroon',
    lang: 'fr',
    utc_offset: 1,
    calling_code: '237',
    mobile_prefixes: ['6'],
    cities: ['Douala', 'Yaounde', 'Bafoussam', 'Limbe'],
    port_of_discharge: 'Douala Port, Cameroon',
    domain_tld: '.cm',
    default_maps_keywords: ['groupe electrogene', 'diesel generator supplier', 'vente groupe electrogene'],
    default_web_queries: [
      'groupe electrogene Douala Cameroun contact email',
      'diesel generator supplier Douala Yaounde Cameroon',
    ],
  },
  {
    code: 'SN',
    gl: 'sn',
    name_cn: '塞内加尔',
    name_en: 'Senegal',
    lang: 'fr',
    utc_offset: 0,
    calling_code: '221',
    mobile_prefixes: ['70', '75', '76', '77', '78'],
    cities: ['Dakar', 'Thies', 'Touba'],
    port_of_discharge: 'Dakar Port, Senegal',
    domain_tld: '.sn',
    default_maps_keywords: ['groupe electrogene', 'vente groupe electrogene', 'diesel generator supplier'],
    default_web_queries: [
      'groupe electrogene Dakar Senegal contact email',
      'fournisseur groupe electrogene Dakar Senegal',
    ],
  },
  {
    code: 'KE',
    gl: 'ke',
    name_cn: '肯尼亚',
    name_en: 'Kenya',
    lang: 'en',
    utc_offset: 3,
    calling_code: '254',
    mobile_prefixes: ['7', '1'],
    cities: ['Nairobi', 'Mombasa', 'Kisumu', 'Eldoret'],
    port_of_discharge: 'Mombasa Port, Kenya',
    domain_tld: '.co.ke',
    default_maps_keywords: ['diesel generator supplier', 'generator dealer', 'power generator'],
    default_web_queries: [
      'diesel generator dealer Nairobi Kenya whatsapp',
      'diesel generator supplier Kenya contact',
    ],
  },
  {
    code: 'ZA',
    gl: 'za',
    name_cn: '南非',
    name_en: 'South Africa',
    lang: 'en',
    utc_offset: 2,
    calling_code: '27',
    mobile_prefixes: ['6', '7', '8'],
    cities: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria'],
    port_of_discharge: 'Durban Port, South Africa',
    domain_tld: '.co.za',
    default_maps_keywords: ['diesel generator supplier', 'industrial generator dealer'],
    default_web_queries: [
      'diesel generator dealer South Africa whatsapp',
      'silent diesel generator supplier Johannesburg contact',
    ],
  },
  {
    code: 'TZ',
    gl: 'tz',
    name_cn: '坦桑尼亚',
    name_en: 'Tanzania',
    lang: 'en',
    utc_offset: 3,
    calling_code: '255',
    mobile_prefixes: ['6', '7'],
    cities: ['Dar es Salaam', 'Arusha', 'Mwanza'],
    port_of_discharge: 'Dar es Salaam Port, Tanzania',
    domain_tld: '.co.tz',
    default_maps_keywords: ['diesel generator supplier', 'generator dealer'],
    default_web_queries: ['diesel generator dealer Dar es Salaam Tanzania whatsapp'],
  },
  {
    code: 'PH',
    gl: 'ph',
    name_cn: '菲律宾',
    name_en: 'Philippines',
    lang: 'en',
    utc_offset: 8,
    calling_code: '63',
    mobile_prefixes: ['9'],
    cities: ['Manila', 'Cebu', 'Davao', 'Quezon City'],
    port_of_discharge: 'Manila Port, Philippines',
    domain_tld: '.com.ph',
    default_maps_keywords: ['diesel generator supplier', 'generator set dealer'],
    default_web_queries: ['diesel generator dealer Manila Philippines contact'],
  },
  {
    code: 'ID',
    gl: 'id',
    name_cn: '印度尼西亚',
    name_en: 'Indonesia',
    lang: 'en',
    utc_offset: 7,
    calling_code: '62',
    mobile_prefixes: ['8'],
    cities: ['Jakarta', 'Surabaya', 'Medan', 'Balikpapan'],
    port_of_discharge: 'Tanjung Priok Port, Jakarta, Indonesia',
    domain_tld: '.co.id',
    default_maps_keywords: ['jual genset diesel', 'distributor genset'],
    default_web_queries: ['distributor genset diesel Jakarta whatsapp'],
  },
  {
    code: 'AE',
    gl: 'ae',
    name_cn: '阿联酋',
    name_en: 'UAE',
    lang: 'en',
    utc_offset: 4,
    calling_code: '971',
    mobile_prefixes: ['5'],
    cities: ['Dubai', 'Sharjah', 'Abu Dhabi'],
    port_of_discharge: 'Jebel Ali Port, Dubai, UAE',
    domain_tld: '.ae',
    default_maps_keywords: ['diesel generator supplier', 'generator trading'],
    default_web_queries: ['diesel generator trading Dubai UAE whatsapp'],
  },
  {
    code: 'SA',
    gl: 'sa',
    name_cn: '沙特阿拉伯',
    name_en: 'Saudi Arabia',
    lang: 'en',
    utc_offset: 3,
    calling_code: '966',
    mobile_prefixes: ['5'],
    cities: ['Riyadh', 'Jeddah', 'Dammam'],
    port_of_discharge: 'Jeddah / Dammam Port, Saudi Arabia',
    domain_tld: '.com.sa',
    default_maps_keywords: ['diesel generator supplier', 'power generator dealer'],
    default_web_queries: ['diesel generator supplier Riyadh Jeddah Saudi Arabia contact'],
  },
  {
    code: 'PE',
    gl: 'pe',
    name_cn: '秘鲁',
    name_en: 'Peru',
    lang: 'es',
    utc_offset: -5,
    calling_code: '51',
    mobile_prefixes: ['9'],
    cities: ['Lima', 'Arequipa', 'Trujillo'],
    port_of_discharge: 'Callao Port, Peru',
    domain_tld: '.com.pe',
    default_maps_keywords: ['grupos electrogenos diesel', 'venta de generadores electricos'],
    default_web_queries: ['venta grupos electrogenos diesel Lima Peru whatsapp'],
  },
];

export function getCountryPreset(code?: string): CountryPreset {
  const up = String(code || 'GH').toUpperCase();
  return COUNTRY_PRESETS.find((c) => c.code === up) || COUNTRY_PRESETS[0];
}

// Domains that are global marketplaces / encyclopedias / Chinese exporters / non-target noise
const EXCLUDED_DOMAIN_PARTS = [
  'alibaba.com',
  'made-in-china.com',
  'aliexpress.com',
  'amazon.',
  'ebay.',
  'wikipedia.org',
  'wikimedia.org',
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'pinterest.',
  'reddit.com',
  'quora.com',
  'indiamart.com',
  'globalsources.com',
  'tradewheel.com',
  'exporthub.com',
  'dhgate.com',
  '1688.com',
  'taobao.com',
  'baidu.com',
  'zhihu.com',
  'dinggangpower.com',
  'indeed.com',
  'glassdoor.',
  'jobberman.',
  'zoominfo.com',
  'dnb.com',
  'yellowpages.',
  'instagram.com',
  'facebook.com',
  'fb.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'jiji.',
  'tonaton.com',
  'jumia.',
  'konga.com',
  'expat-dakar.com',
  'coinafrique.com',
  'goafricaonline.com',
];

const GENERATOR_BRAND_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: 'Cummins', re: /\bcummins\b/i },
  { label: 'Perkins', re: /\bperkins\b/i },
  { label: 'FG Wilson', re: /\bfg\s*wilson\b/i },
  { label: 'CAT', re: /\b(caterpillar|cat\s+generator|cat\s+genset)\b/i },
  { label: 'Weichai', re: /\bweichai\b/i },
  { label: 'Yuchai', re: /\byuchai\b/i },
  { label: 'Shangchai', re: /\b(shangchai|sdec)\b/i },
  { label: 'Volvo', re: /\bvolvo\s*penta\b/i },
  { label: 'Denyo', re: /\bdenyo\b/i },
  { label: 'Doosan', re: /\bdoosan\b/i },
  { label: 'Baudouin', re: /\bbaudouin\b/i },
  { label: 'Lister Petter', re: /\blister\s*petter\b/i },
  { label: 'SDMO/Kohler', re: /\b(sdmo|kohler)\b/i },
  { label: 'Deutz', re: /\bdeutz\b/i },
  { label: 'Ricardo/Weifang', re: /\b(ricardo|weifang)\b/i },
  { label: 'Mikano', re: /\bmikano\b/i },
  { label: 'Jubaili', re: /\bjubaili\b/i },
  { label: 'Stamford', re: /\bstamford\b/i },
  { label: 'Leroy-Somer', re: /\bleroy[-\s]?somer\b/i },
  { label: 'Olympian', re: /\bolympian\b/i },
];

const BAD_EMAIL_DOMAINS = [
  'example.com',
  'domain.com',
  'yourdomain.com',
  'sentry.io',
  'wixpress.com',
  'w3.org',
  'schema.org',
  'wordpress.org',
  'wordpress.com',
  'gravatar.com',
  'facebook.com',
  'twitter.com',
  'instagram.com',
  'google.com',
  'gstatic.com',
  'cloudflare.com',
  'wa.link',
  'linktr.ee',
  'freshdesk.com',
  'zendesk.com',
  'wix.com',
  'shopify.com',
  'squarespace.com',
  'godaddy.com',
  'mailchimp.com',
];

const BAD_EMAIL_EXTS = /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2|ttf|pdf|mp4|zip)$/i;

export function getSerperApiKey(): string {
  const envKey = String(process.env.SERPER_API_KEY || '').trim();
  try {
    const row = db.prepare('SELECT serper_api_key FROM company_profile WHERE id = 1').get() as
      | { serper_api_key?: string }
      | undefined;
    const dbKey = String(row?.serper_api_key || '').trim();
    return dbKey || envKey;
  } catch {
    return envKey;
  }
}

export function maskSecretKey(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

export function extractDomain(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeUrl(rawUrl: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function isExcludedDomain(domain: string): boolean {
  const d = String(domain || '').toLowerCase();
  if (!d) return false;
  return EXCLUDED_DOMAIN_PARTS.some((bad) => d === bad || d.endsWith(`.${bad}`) || d.includes(bad));
}

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('[')) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

export function normalizePhoneE164(raw: string, preset: CountryPreset): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  let digits = s.replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);

  if (digits.startsWith('+')) {
    let clean = digits.slice(1).replace(/\D/g, '');
    // Handle common "+233 (0) 24..." mistake -> remove leading 0 after calling code
    if (clean.startsWith(`${preset.calling_code}0`)) {
      clean = preset.calling_code + clean.slice(preset.calling_code.length + 1);
    }
    if (clean.length >= 8 && clean.length <= 15) return `+${clean}`;
    return '';
  }

  const onlyDigits = digits.replace(/\D/g, '');
  if (!onlyDigits) return '';
  if (onlyDigits.startsWith(preset.calling_code) && onlyDigits.length >= preset.calling_code.length + 7 && onlyDigits.length <= 15) {
    let clean = onlyDigits;
    if (clean.startsWith(`${preset.calling_code}0`)) {
      clean = preset.calling_code + clean.slice(preset.calling_code.length + 1);
    }
    return `+${clean}`;
  }
  // Local format like 024 412 3456 in Ghana (10 digits starting with 0)
  if (onlyDigits.startsWith('0') && onlyDigits.length >= 9 && onlyDigits.length <= 11) {
    return `+${preset.calling_code}${onlyDigits.slice(1)}`;
  }
  if (onlyDigits.length >= 9 && onlyDigits.length <= 15) {
    return `+${onlyDigits}`;
  }
  return '';
}

export function looksLikeMobileForPreset(e164: string, preset: CountryPreset): boolean {
  const digits = String(e164 || '').replace(/\D/g, '');
  if (!digits.startsWith(preset.calling_code)) return false;
  const local = digits.slice(preset.calling_code.length);
  if (local.length < 7 || local.length > 10) return false;
  if (!preset.mobile_prefixes.length) return true;
  return preset.mobile_prefixes.some((pre) => local.startsWith(pre));
}

export function detectBrands(text: string): string[] {
  const s = String(text || '');
  const found: string[] = [];
  for (const item of GENERATOR_BRAND_PATTERNS) {
    if (item.re.test(s)) found.push(item.label);
  }
  return found;
}

export function extractEmailsFromText(text: string): string[] {
  const cleaned = String(text || '')
    .replace(/&#64;|\[at\]|\(at\)/gi, '@')
    .replace(/&#46;|\[dot\]|\(dot\)/gi, '.');
  const matches = cleaned.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,10}/g) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const email = m.toLowerCase().trim().replace(/^[.\-]+|[.\-]+$/g, '');
    if (!email || email.length > 90 || BAD_EMAIL_EXTS.test(email)) continue;
    const domain = email.split('@')[1] || '';
    if (!domain || BAD_EMAIL_DOMAINS.some((b) => domain === b || domain.endsWith(`.${b}`))) continue;
    if (email.startsWith('noreply@') || email.startsWith('no-reply@') || email.startsWith('donotreply@')) continue;
    if (!seen.has(email)) {
      seen.add(email);
      out.push(email);
    }
  }
  // Sort business contact emails first
  const scoreEmail = (e: string) => {
    const local = e.split('@')[0];
    if (/^(sales|export|quote|quotes|rfq|procurement|order|orders|business)/.test(local)) return 0;
    if (/^(info|contact|enquir|inquir|hello|support|general)/.test(local)) return 1;
    if (/^(admin|office|manager|director|ceo|md)/.test(local)) return 2;
    return 3;
  };
  return out.sort((a, b) => scoreEmail(a) - scoreEmail(b)).slice(0, 6);
}

export function extractContactsFromHtml(html: string, preset: CountryPreset): {
  emails: string[];
  whatsapps: string[];
  phones: string[];
  brands: string[];
  contactLinks: string[];
} {
  const raw = String(html || '');
  // Extract contact-page links before stripping tags
  const contactLinks: string[] = [];
  const linkRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(raw)) !== null) {
    const href = (lm[1] || '').trim();
    const anchorText = (lm[2] || '').replace(/<[^>]+>/g, ' ').trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;
    if (/\b(contact|about|reach|get-in-touch|enquir|inquir|locations|branches)\b/i.test(`${href} ${anchorText}`)) {
      if (!contactLinks.includes(href)) contactLinks.push(href);
    }
  }

  // Extract explicit WhatsApp URLs from full HTML (including buttons/widgets)
  const waSet = new Set<string>();
  const addWa = (numRaw: string) => {
    const norm = normalizePhoneE164(numRaw, preset);
    if (norm) waSet.add(norm);
  };

  for (const m of raw.matchAll(/(?:wa\.me\/|api\.whatsapp\.com\/send\?[^"'\s>]*phone=|whatsapp\.com\/send\?[^"'\s>]*phone=)(\+?\d{8,15})/gi)) {
    addWa(m[1]);
  }
  for (const m of raw.matchAll(/mailto:([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,10})/gi)) {
    // captured in general email pass too, kept clean
    void m;
  }

  // Strip scripts/styles for cleaner visible text extraction
  const stripped = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ');

  const emails = extractEmailsFromText(`${raw.match(/mailto:[^\s"'<>]+/gi)?.join(' ') || ''} ${stripped}`);

  // Extract phone numbers near WhatsApp text
  for (const m of stripped.matchAll(/whatsapp[\s:：\-–/]*(?:us|at|on|number|no\.?)?[\s:：\-–]*(\+?\d[\d\s\-().]{7,18}\d)/gi)) {
    addWa(m[1]);
  }

  // Extract general target-country phones and tel: links
  const phoneSet = new Set<string>();
  const addPhone = (numRaw: string) => {
    const norm = normalizePhoneE164(numRaw, preset);
    if (norm) phoneSet.add(norm);
  };
  for (const m of raw.matchAll(/tel:(\+?[\d\s\-().]{8,20})/gi)) {
    addPhone(m[1]);
  }
  // Match calling-code phones e.g. +233 24 412 3456 or +233(0)244123456
  const ccRe = new RegExp(`(?:\\+|00)?${preset.calling_code}[\\s\\-().]*(?:\\(?0\\)?[\\s\\-]*)?\\d[\\d\\s\\-().]{6,12}\\d`, 'g');
  for (const m of stripped.matchAll(ccRe)) {
    addPhone(m[0]);
  }
  // Match local 10-digit mobile numbers near phone/call/tel/mob keywords (e.g. 024 412 3456 in Ghana)
  for (const m of stripped.matchAll(/(?:tel|phone|call|mob|mobile|office|hotline|contact)[\s:：.\-]*((?:0|\+)\d[\d\s\-().]{7,15}\d)/gi)) {
    addPhone(m[1]);
  }

  // If no explicit wa.me link found, promote local target-country mobile numbers as probable WhatsApp
  if (waSet.size === 0) {
    for (const ph of phoneSet) {
      if (looksLikeMobileForPreset(ph, preset)) {
        waSet.add(ph);
      }
    }
  }

  const brands = detectBrands(stripped);

  return {
    emails,
    whatsapps: Array.from(waSet).slice(0, 4),
    phones: Array.from(phoneSet).slice(0, 5),
    brands,
    contactLinks: contactLinks.slice(0, 6),
  };
}

export function scoreLead(data: {
  company_name?: string;
  website?: string;
  phone?: string;
  whatsapp?: string;
  emails?: string;
  brands_detected?: string;
  category?: string;
  snippet?: string;
  review_count?: number;
  country_code?: string;
}): { score: number; grade: 'A' | 'B' | 'C' } {
  const preset = getCountryPreset(data.country_code);
  let score = 0;
  if (String(data.whatsapp || '').trim()) score += 30;
  if (String(data.emails || '').trim()) score += 25;
  if (String(data.website || '').trim()) score += 15;

  const text = `${data.company_name || ''} ${data.category || ''} ${data.snippet || ''} ${data.brands_detected || ''}`;
  if (/\b(generator|genset|power\s+system|electro|cummins|perkins|weichai|yuchai|fg\s*wilson|caterpillar|denyo)\b/i.test(text)) {
    score += 15;
  }
  if (Number(data.review_count || 0) >= 3) score += 10;
  else if (Number(data.review_count || 0) >= 1) score += 5;

  const phDigits = String(data.phone || data.whatsapp || '').replace(/\D/g, '');
  if (phDigits.startsWith(preset.calling_code)) score += 5;

  const finalScore = Math.min(100, score);
  const grade: 'A' | 'B' | 'C' = finalScore >= 65 ? 'A' : finalScore >= 40 ? 'B' : 'C';
  return { score: finalScore, grade };
}

function mergeCsv(a: string, b: string, limit = 8): string {
  const items = [
    ...String(a || '').split(','),
    ...String(b || '').split(','),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const it of items) {
    const k = it.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(it);
    }
    if (out.length >= limit) break;
  }
  return out.join(', ');
}

function makeDedupKey(countryCode: string, domain: string, phone: string, companyName: string): string {
  const cc = String(countryCode || 'GH').toUpperCase();
  const d = String(domain || '').toLowerCase().trim();
  // Don't dedup by shared social/classifieds domains like facebook.com or jiji.com.gh
  const sharedPortal =
    !d ||
    ['facebook.com', 'm.facebook.com', 'instagram.com', 'linkedin.com', 'jiji.com.gh', 'jiji.ng', 'jiji.co.ke', 'tonaton.com', 'businessghana.com', 'ghanaweb.com'].some(
      (p) => d === p || d.endsWith(`.${p}`)
    );
  if (d && !sharedPortal) return `dom:${d}`;
  const phDigits = String(phone || '').replace(/\D/g, '');
  if (phDigits.length >= 8) return `ph:${phDigits}`;
  const normName = String(companyName || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '')
    .slice(0, 60);
  return `name:${cc}:${normName || Date.now()}`;
}

async function fetchPublicHtml(urlStr: string): Promise<string> {
  const safe = normalizeUrl(urlStr);
  if (!safe) return '';
  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return '';
  }
  if (isPrivateOrUnsafeHost(parsed.hostname)) return '';

  // 1. Direct Node fetch (fast path)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(safe, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DinggangExportBot/1.0; +https://www.dinggangpower.com)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (resp.ok) {
      const ct = String(resp.headers.get('content-type') || '').toLowerCase();
      if (!ct || ct.includes('text/') || ct.includes('html') || ct.includes('xml')) {
        const text = await resp.text();
        return text.slice(0, 450_000);
      }
    }
    return '';
  } catch {
    // 2. Optional SOCKS5 relay fallback if running on Linux server with local tunnel 127.0.0.1:10808
    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync(
          'curl',
          [
            '-sSL',
            '--max-time',
            '8',
            '--max-filesize',
            '450000',
            '--socks5-hostname',
            '127.0.0.1:10808',
            '-A',
            'Mozilla/5.0 (compatible; DinggangExportBot/1.0; +https://www.dinggangpower.com)',
            safe,
          ],
          { timeout: 10000, maxBuffer: 600_000 }
        );
        return String(stdout || '').slice(0, 450_000);
      } catch {
        return '';
      }
    }
    return '';
  } finally {
    clearTimeout(timer);
  }
}

export async function callSerper(
  endpoint: 'maps' | 'search',
  payload: Record<string, any>,
  apiKey: string
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(`https://google.serper.dev/${endpoint}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    let json: any = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text.slice(0, 200) };
    }
    if (!resp.ok) {
      const msg = json?.message || json?.error || `Serper HTTP ${resp.status}`;
      throw new Error(msg);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export interface LeadCandidate {
  company_name: string;
  country_code: string;
  country_name: string;
  city: string;
  address: string;
  website: string;
  domain: string;
  phone: string;
  whatsapp: string;
  emails: string;
  brands_detected: string;
  category: string;
  rating: number;
  review_count: number;
  source_type: string;
  source_query: string;
  source_url: string;
  snippet: string;
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.fr',
  'yahoo.co.uk',
  'hotmail.com',
  'hotmail.fr',
  'outlook.com',
  'live.com',
  'icloud.com',
  'aol.com',
  'protonmail.com',
  'ymail.com',
]);

const OFFICIAL_OEM_PATTERNS = [
  /\bcummins\s+(ghana|nigeria|west\s+africa|africa|south\s+africa|kenya|limited|ltd)\b/i,
  /\bmantrac\b/i,
  /\btractafric\b/i,
  /\bcfao\s+(equipment|motors|mobility)\b/i,
  /\bjmg\b.*\b(official|fg\s*wilson|perkins)\b/i,
  /\bmikano\s+international\b/i,
  /\bjubaili\s+bros\b/i,
  /\bcaterpillar\b/i,
  /\bperkins\s+(engines|africa)\b/i,
  /\bcat\s+dealer\b/i,
  /\baksa\s+generators?\b/i,
];

const OFFICIAL_OEM_DOMAINS = new Set([
  'cummins.com',
  'cat.com',
  'caterpillar.com',
  'perkins.com',
  'fgwilson.com',
  'kohler.com',
  'mantracgroup.com',
  'tractafric-equipment.com',
  'cfao-equipment.com',
  'jubailibros.com',
  'mikano-intl.com',
  'jmglimited.com',
  'jmgghana.com',
  'aksaghana.com',
  'aksausa.com',
  'aksa.com.tr',
  'baudouin.com',
]);

const COMPETITOR_EXPORTER_DOMAINS = [
  'hichaipower.com',
  'letonpower.com',
  'leadingpower-elec.com',
  'leading-power.cn',
  'starkgen.com',
  'ade-power.com',
  'deltronpowersystems.com',
  'deltapowersystems.net',
  'geniwatt.fr',
  'bahmanigt.com',
];

const NON_CORE_INDUSTRY_DOMAINS = [
  'pumaenergy.com',
  'totachi.com',
  'fluiconnecto.com',
  'takoradigas.com',
  'vanvliet-dist.com',
  'elsantransformer.com.ng',
];

export function detectLeadLanguage(lead: {
  country_code?: string;
  company_name?: string;
  snippet?: string;
  domain?: string;
  primary_email?: string;
  tags?: string;
}): 'en' | 'fr' | 'es' {
  const preset = getCountryPreset(lead.country_code);
  const text = `${lead.company_name || ''} ${lead.snippet || ''} ${lead.domain || ''} ${lead.primary_email || ''}`;
  const strongFrench =
    /(groupe[s]?\s+[eé]lectrog[eè]ne|vente\s+de|location\s+de|fournisseur|distributeur|\bsarl\b|\bs\.a\.r\.l\b|r[eé]paration|b[eé]nin|c[oô]te\s+d['’]ivoire|cameroun|bonjour@|commercial@|accueil|nos\s+offres|devis|\brue\s+\w+|\bbd\b|\.ci\b|\.fr\b|yahoo\.fr)/i.test(
      text
    );
  const strongEnglish =
    /(diesel\s+generator|genset|generator\s+supplier|your\s+trusted\s+source|find\s+top\s+generators|warranty\s+included|delivery\s+in\s+cameroon|\bcall\s*:|\blimited\b|\bltd\b|\.com\.ng\b|\.com\.gh\b)/i.test(
      text
    );

  // For bilingual countries (CM) or francophone countries with clearly English-only companies
  if (preset.lang === 'fr') {
    if (strongEnglish && !strongFrench) return 'en';
    return 'fr';
  }
  if (preset.lang === 'en') {
    if (strongFrench && !strongEnglish) return 'fr';
    return 'en';
  }
  return preset.lang;
}

const SOCIAL_NOISE_DOMAINS = ['instagram.com', 'facebook.com', 'fb.com', 'linkedin.com', 'tiktok.com', 'twitter.com', 'x.com', 'youtube.com', 'jiji.', 'tonaton.', 'jumia.', 'goafricaonline.'];

export function pickPrimaryEmail(lead: {
  emails?: string;
  domain?: string;
  website?: string;
  country_code?: string;
  company_name?: string;
}): string {
  const rawList = String(lead.emails || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(s));
  const unique = Array.from(new Set(rawList)).filter((addr) => {
    const dom = addr.split('@')[1] || '';
    if (BAD_EMAIL_DOMAINS.some((b) => dom === b || dom.endsWith(`.${b}`))) return false;
    if (/^(no-?reply|donotreply|bounce|mailer-daemon|postmaster|abuse|privacy|legal|careers|hr|jobs)@/i.test(addr)) return false;
    return true;
  });
  if (unique.length === 0) return '';

  const siteDom = String(lead.domain || extractDomain(lead.website || '')).toLowerCase().replace(/^www\./, '');
  const countryHint = getCountryPreset(lead.country_code).name_en.toLowerCase().replace(/[^a-z]/g, '');
  const compTokens = String(lead.company_name || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !['limited', 'company', 'power', 'generator', 'generators', 'diesel', 'energy', 'solutions', 'services', 'ghana', 'nigeria', 'group', 'enterprise', 'trading'].includes(t));

  const scoreEmail = (addr: string): number => {
    const [local, dom] = addr.split('@');
    let score = 0;
    if (siteDom && (dom === siteDom || dom.endsWith(`.${siteDom}`) || siteDom.endsWith(`.${dom}`))) {
      score += 100;
    } else if (compTokens.some((tok) => dom.includes(tok))) {
      score += 65;
    }
    if (!FREE_EMAIL_DOMAINS.has(dom)) score += 25;
    if (countryHint && (dom.includes(countryHint) || local.includes(countryHint))) score += 15;
    if (/^(sales|export|info|contact|enquir|inquir|commercial|ventes|direction|admin|hello|ask|bonjour)/i.test(local)) score += 12;
    if (/^\d{2,}[a-z]/i.test(local)) score -= 80; // Penalize phone-digit glued emails like 25bonjour@...
    if (local.includes('support') || local.includes('billing')) score -= 5;
    return score;
  };

  unique.sort((a, b) => scoreEmail(b) - scoreEmail(a));
  return unique[0] || '';
}

export function classifyAndTagLead(lead: {
  company_name?: string;
  country_code?: string;
  website?: string;
  domain?: string;
  phone?: string;
  whatsapp?: string;
  emails?: string;
  primary_email?: string;
  brands_detected?: string;
  category?: string;
  snippet?: string;
  quality_score?: number;
  tags?: string;
  auto_send_excluded?: number;
  exclude_reason?: string;
}): {
  primary_email: string;
  tags: string;
  auto_send_excluded: number;
  exclude_reason: string;
} {
  const preset = getCountryPreset(lead.country_code);
  const dom = String(lead.domain || extractDomain(lead.website || '')).toLowerCase().replace(/^www\./, '');
  const primaryEmail = pickPrimaryEmail(lead);
  const existingTags = String(lead.tags || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const wasBounced = existingTags.includes('邮箱退信') || String(lead.exclude_reason || '').includes('退信');
  const wasManualExcluded = String(lead.exclude_reason || '').includes('手动');

  const fullText = `${lead.company_name || ''} ${lead.category || ''} ${lead.snippet || ''} ${dom}`;
  const isSocialNoise =
    SOCIAL_NOISE_DOMAINS.some((s) => dom.includes(s)) ||
    /^no matter your location/i.test(String(lead.company_name || '').trim()) ||
    String(lead.company_name || '').trim().length > 90;

  const isOfficialOem =
    OFFICIAL_OEM_DOMAINS.has(dom) ||
    OFFICIAL_OEM_PATTERNS.some((re) => re.test(fullText));

  const isCompetitorExporter =
    primaryEmail.endsWith('.cn') ||
    COMPETITOR_EXPORTER_DOMAINS.some((c) => dom === c || dom.endsWith(`.${c}`)) ||
    /\boem\s+genset.*exporters?\b/i.test(fullText) ||
    /\bbuyer'?s\s+guide\b/i.test(fullText) ||
    String(lead.whatsapp || '').startsWith('+86') ||
    String(lead.whatsapp || '').startsWith('+90');

  const isNonCore = NON_CORE_INDUSTRY_DOMAINS.some((c) => dom === c || dom.endsWith(`.${c}`));

  const tags: string[] = [];
  let excluded = 0;
  let excludeReason = '';

  // 1. Role tag
  if (isSocialNoise) {
    tags.push('社媒噪点');
    excluded = 1;
    excludeReason = '社媒/目录噪点';
  } else if (isCompetitorExporter) {
    tags.push('同行/出口厂家');
    excluded = 1;
    excludeReason = '中国/海外同行出口厂家（自动排除群发）';
  } else if (isOfficialOem) {
    tags.push('品牌官方代理/原厂');
    excluded = 1;
    excludeReason = '品牌原厂/官方总代（暂排除自动群发）';
  } else if (isNonCore) {
    tags.push('非核心行业');
    excluded = 1;
    excludeReason = '非发电机主营行业（油气/液压/卡车等，自动排除）';
  } else if (/\b(rental|hire|leasing|location\s+de\s+groupes?|temporary\s+power|event\s+power)\b/i.test(fullText)) {
    tags.push('设备租赁商');
  } else if (/\b(engineering|contractor|contracting|mep|epc|electrical\s+services|solar|energy\s+solutions|power\s+solutions|g[eé]nie\s+[eé]lectrique|installation)\b/i.test(fullText)) {
    tags.push('机电工程商');
  } else if (/\b(spare\s+parts|repair|overhaul|rewind|service\s+center|parts\s+depot|maintenance\s+services|d[eé]pannage)\b/i.test(fullText)) {
    tags.push('维保配件商');
  } else {
    tags.push('独立经销商');
  }

  // 2. Brand inclination tag
  const brands = String(lead.brands_detected || '').toLowerCase();
  if (brands.includes('cummins')) tags.push('康明斯系');
  if (brands.includes('perkins')) tags.push('帕金斯系');
  if (/(weichai|yuchai|shangchai|ricardo|weifang)/.test(brands)) tags.push('国产主力');
  if (/(cat|fg wilson|sdmo|kohler|volvo|denyo)/.test(brands)) tags.push('欧美大牌');
  if (!brands) tags.push('多品牌/未标明');

  // 3. Language region tag (3-level: country + company/snippet/email content cues)
  const detectedLang = detectLeadLanguage({
    country_code: lead.country_code,
    company_name: lead.company_name,
    snippet: lead.snippet,
    domain: dom,
    primary_email: primaryEmail,
  });
  tags.push(detectedLang === 'fr' ? '法语区' : detectedLang === 'es' ? '西语区' : '英语区');

  // 4. Channel & email quality tag
  const hasWa = Boolean(String(lead.whatsapp || '').trim());
  const emailDom = primaryEmail.split('@')[1] || '';
  if (primaryEmail) {
    if (!FREE_EMAIL_DOMAINS.has(emailDom)) {
      tags.push('企业域名邮箱');
    } else {
      tags.push('免费邮箱');
    }
    tags.push(hasWa ? '双通道(邮箱+WA)' : '仅邮箱');
  } else if (hasWa) {
    tags.push('仅WhatsApp');
  } else {
    tags.push('待补联系方式');
  }

  if (wasBounced) {
    tags.push('邮箱退信');
    excluded = 1;
    excludeReason = '邮箱退信/无效';
  } else if (wasManualExcluded && lead.auto_send_excluded === 1) {
    excluded = 1;
    excludeReason = lead.exclude_reason || '手动排除';
  }

  // 5. Priority tier tag
  if (excluded) {
    tags.push('X-暂不群发');
  } else if (
    primaryEmail &&
    (tags.includes('独立经销商') || tags.includes('机电工程商') || tags.includes('设备租赁商')) &&
    (tags.includes('企业域名邮箱') || Number(lead.quality_score || 0) >= 80)
  ) {
    tags.push('S-高优目标');
  } else if (primaryEmail) {
    tags.push('A-常规开发');
  } else {
    tags.push('B-仅WA/待补邮箱');
  }

  // Keep any user-added custom tags that don't collide with managed auto tags
  const managedSet = new Set([
    '社媒噪点', '同行/出口厂家', '非核心行业', '品牌官方代理/原厂', '设备租赁商', '机电工程商', '维保配件商', '独立经销商',
    '康明斯系', '帕金斯系', '国产主力', '欧美大牌', '多品牌/未标明',
    '英语区', '法语区', '西语区',
    '企业域名邮箱', '免费邮箱', '双通道(邮箱+WA)', '仅邮箱', '仅WhatsApp', '待补联系方式', '邮箱退信',
    'X-暂不群发', 'S-高优目标', 'A-常规开发', 'B-仅WA/待补邮箱',
  ]);
  for (const t of existingTags) {
    if (!managedSet.has(t) && !tags.includes(t)) tags.push(t);
  }

  return {
    primary_email: primaryEmail,
    tags: Array.from(new Set(tags)).join(','),
    auto_send_excluded: excluded,
    exclude_reason: excludeReason,
  };
}

export function retagAllLeads(countryCode?: string): { processed: number; s_tier: number; a_tier: number; excluded: number } {
  const rows = (
    countryCode && countryCode !== 'ALL'
      ? db.prepare('SELECT * FROM lead_prospects WHERE country_code = ?').all(countryCode)
      : db.prepare('SELECT * FROM lead_prospects').all()
  ) as any[];
  let sTier = 0;
  let aTier = 0;
  let excluded = 0;

  db.exec('BEGIN');
  try {
    const upd = db.prepare(`
      UPDATE lead_prospects SET
        primary_email = ?, tags = ?, auto_send_excluded = ?, exclude_reason = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `);
    for (const row of rows) {
      const c = classifyAndTagLead(row);
      upd.run(c.primary_email, c.tags, c.auto_send_excluded, c.exclude_reason, row.id);
      if (c.auto_send_excluded) excluded += 1;
      else if (c.tags.includes('S-高优目标')) sTier += 1;
      else if (c.tags.includes('A-常规开发')) aTier += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
  return { processed: rows.length, s_tier: sTier, a_tier: aTier, excluded };
}

export function upsertLeadCandidate(cand: LeadCandidate, ownerId: number): { id: number; inserted: boolean } {
  const preset = getCountryPreset(cand.country_code);
  const website = normalizeUrl(cand.website);
  const domain = cand.domain || extractDomain(website);
  const phone = normalizePhoneE164(cand.phone, preset);
  let whatsapp = normalizePhoneE164(cand.whatsapp, preset);
  if (!whatsapp && phone && looksLikeMobileForPreset(phone, preset)) {
    whatsapp = phone;
  }
  const dedupKey = makeDedupKey(cand.country_code, domain, whatsapp || phone, cand.company_name);

  const existing = db.prepare('SELECT * FROM lead_prospects WHERE dedup_key = ?').get(dedupKey) as any;
  if (existing) {
    const nextWebsite = existing.website || website;
    const nextDomain = existing.domain || domain;
    const nextPhone = existing.phone || phone;
    const nextWa = existing.whatsapp || whatsapp;
    const nextEmails = mergeCsv(existing.emails, cand.emails, 6);
    const nextBrands = mergeCsv(existing.brands_detected, cand.brands_detected, 10);
    const nextRating = Math.max(Number(existing.rating || 0), Number(cand.rating || 0));
    const nextReviews = Math.max(Number(existing.review_count || 0), Number(cand.review_count || 0));
    const nextSourceType =
      existing.source_type === cand.source_type
        ? existing.source_type
        : existing.source_type.includes(cand.source_type)
        ? existing.source_type
        : `${existing.source_type}+${cand.source_type}`;

    const scored = scoreLead({
      company_name: existing.company_name || cand.company_name,
      website: nextWebsite,
      phone: nextPhone,
      whatsapp: nextWa,
      emails: nextEmails,
      brands_detected: nextBrands,
      category: existing.category || cand.category,
      snippet: existing.snippet || cand.snippet,
      review_count: nextReviews,
      country_code: existing.country_code || cand.country_code,
    });

    const tagged = classifyAndTagLead({
      ...existing,
      company_name: existing.company_name || cand.company_name,
      website: nextWebsite,
      domain: nextDomain,
      phone: nextPhone,
      whatsapp: nextWa,
      emails: nextEmails,
      brands_detected: nextBrands,
      category: existing.category || cand.category,
      snippet: existing.snippet || cand.snippet,
      quality_score: scored.score,
    });

    db.prepare(`
      UPDATE lead_prospects SET
        city = CASE WHEN city = '' THEN ? ELSE city END,
        address = CASE WHEN address = '' THEN ? ELSE address END,
        website = ?, domain = ?, phone = ?, whatsapp = ?, emails = ?, primary_email = ?, brands_detected = ?,
        category = CASE WHEN category = '' THEN ? ELSE category END,
        rating = ?, review_count = ?, source_type = ?,
        snippet = CASE WHEN length(?) > length(snippet) THEN ? ELSE snippet END,
        quality_grade = ?, quality_score = ?,
        tags = ?, auto_send_excluded = ?, exclude_reason = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      cand.city || '',
      cand.address || '',
      nextWebsite,
      nextDomain,
      nextPhone,
      nextWa,
      nextEmails,
      tagged.primary_email,
      nextBrands,
      cand.category || '',
      nextRating,
      nextReviews,
      nextSourceType,
      cand.snippet || '',
      cand.snippet || '',
      scored.grade,
      scored.score,
      tagged.tags,
      tagged.auto_send_excluded,
      tagged.exclude_reason,
      existing.id
    );
    return { id: existing.id, inserted: false };
  }

  const scored = scoreLead({
    company_name: cand.company_name,
    website,
    phone,
    whatsapp,
    emails: cand.emails,
    brands_detected: cand.brands_detected,
    category: cand.category,
    snippet: cand.snippet,
    review_count: cand.review_count,
    country_code: cand.country_code,
  });

  const tagged = classifyAndTagLead({
    company_name: cand.company_name,
    country_code: cand.country_code,
    website,
    domain,
    phone,
    whatsapp,
    emails: cand.emails,
    brands_detected: cand.brands_detected,
    category: cand.category,
    snippet: cand.snippet,
    quality_score: scored.score,
  });

  const enrichStatus = website ? 'pending' : 'skipped';
  const info = db
    .prepare(`
      INSERT INTO lead_prospects (
        dedup_key, company_name, country_code, country_name, city, address,
        website, domain, phone, whatsapp, emails, primary_email, brands_detected, category,
        rating, review_count, source_type, source_query, source_url, snippet,
        quality_grade, quality_score, tags, auto_send_excluded, exclude_reason, enrich_status, owner_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      dedupKey,
      cand.company_name.slice(0, 160),
      cand.country_code,
      cand.country_name,
      cand.city || '',
      cand.address || '',
      website,
      domain,
      phone,
      whatsapp,
      cand.emails || '',
      tagged.primary_email,
      cand.brands_detected || '',
      cand.category || '',
      Number(cand.rating || 0),
      Number(cand.review_count || 0),
      cand.source_type || 'maps',
      cand.source_query || '',
      cand.source_url || '',
      (cand.snippet || '').slice(0, 600),
      scored.grade,
      scored.score,
      tagged.tags,
      tagged.auto_send_excluded,
      tagged.exclude_reason,
      enrichStatus,
      ownerId
    );
  return { id: Number(info.lastInsertRowid), inserted: true };
}

export async function enrichSingleLead(leadId: number): Promise<any> {
  const lead = db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId) as any;
  if (!lead) return null;
  const preset = getCountryPreset(lead.country_code);
  const siteUrl = normalizeUrl(lead.website);
  if (!siteUrl) {
    db.prepare("UPDATE lead_prospects SET enrich_status = 'skipped', updated_at = datetime('now', 'localtime') WHERE id = ?").run(leadId);
    return db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId);
  }

  let baseOrigin = '';
  try {
    baseOrigin = new URL(siteUrl).origin;
  } catch {
    db.prepare("UPDATE lead_prospects SET enrich_status = 'failed', updated_at = datetime('now', 'localtime') WHERE id = ?").run(leadId);
    return db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId);
  }

  const homeHtml = await fetchPublicHtml(siteUrl);
  if (!homeHtml) {
    db.prepare("UPDATE lead_prospects SET enrich_status = 'failed', updated_at = datetime('now', 'localtime') WHERE id = ?").run(leadId);
    return db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId);
  }

  const homeRes = extractContactsFromHtml(homeHtml, preset);
  const allEmails = [...homeRes.emails];
  const allWa = [...homeRes.whatsapps];
  const allPhones = [...homeRes.phones];
  const allBrands = [...homeRes.brands];

  // Fetch up to 2 discovered contact/about pages if we still want emails or WhatsApp
  const candidateUrls: string[] = [];
  for (const href of homeRes.contactLinks) {
    try {
      const abs = new URL(href, siteUrl);
      if (abs.origin === baseOrigin && abs.href !== siteUrl && !candidateUrls.includes(abs.href)) {
        candidateUrls.push(abs.href);
      }
    } catch {
      // ignore invalid link
    }
  }
  // Fallback standard contact paths if homepage didn't expose one and we still miss email/whatsapp
  if (candidateUrls.length === 0 && (allEmails.length === 0 || allWa.length === 0)) {
    candidateUrls.push(`${baseOrigin}/contact`, `${baseOrigin}/contact-us`);
  }

  for (const subUrl of candidateUrls.slice(0, 2)) {
    const subHtml = await fetchPublicHtml(subUrl);
    if (!subHtml) continue;
    const subRes = extractContactsFromHtml(subHtml, preset);
    allEmails.push(...subRes.emails);
    allWa.push(...subRes.whatsapps);
    allPhones.push(...subRes.phones);
    allBrands.push(...subRes.brands);
  }

  const nextEmails = mergeCsv(lead.emails, allEmails.join(', '), 6);
  const nextWa = lead.whatsapp || allWa[0] || '';
  const nextPhone = lead.phone || allPhones[0] || nextWa;
  const nextBrands = mergeCsv(lead.brands_detected, allBrands.join(', '), 10);

  const scored = scoreLead({
    company_name: lead.company_name,
    website: lead.website,
    phone: nextPhone,
    whatsapp: nextWa,
    emails: nextEmails,
    brands_detected: nextBrands,
    category: lead.category,
    snippet: lead.snippet,
    review_count: lead.review_count,
    country_code: lead.country_code,
  });

  const tagged = classifyAndTagLead({
    ...lead,
    phone: nextPhone,
    whatsapp: nextWa,
    emails: nextEmails,
    brands_detected: nextBrands,
    quality_score: scored.score,
  });

  db.prepare(`
    UPDATE lead_prospects SET
      phone = ?, whatsapp = ?, emails = ?, primary_email = ?, brands_detected = ?,
      quality_grade = ?, quality_score = ?, tags = ?, auto_send_excluded = ?, exclude_reason = ?,
      enrich_status = 'done',
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    nextPhone,
    nextWa,
    nextEmails,
    tagged.primary_email,
    nextBrands,
    scored.grade,
    scored.score,
    tagged.tags,
    tagged.auto_send_excluded,
    tagged.exclude_reason,
    leadId
  );

  return db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId);
}

export async function enrichLeadsBatch(leadIds: number[], concurrency = 4): Promise<{ processed: number; enriched: number; failed: number }> {
  const queue = [...leadIds];
  let processed = 0;
  let enriched = 0;
  let failed = 0;

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, async () => {
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id) break;
      try {
        const updated = await enrichSingleLead(id);
        processed += 1;
        if (updated?.enrich_status === 'done') enriched += 1;
        else if (updated?.enrich_status === 'failed') failed += 1;
      } catch {
        processed += 1;
        failed += 1;
      }
    }
  });
  await Promise.all(workers);
  return { processed, enriched, failed };
}

export async function runLeadSearch(params: {
  country_code: string;
  city?: string;
  keyword: string;
  engine: 'maps' | 'search' | 'both';
  auto_enrich?: boolean;
  owner_id: number;
}): Promise<{
  credits_used: number;
  raw_count: number;
  new_count: number;
  updated_count: number;
  enriched_count: number;
  lead_ids: number[];
}> {
  const apiKey = getSerperApiKey();
  if (!apiKey) {
    throw new Error('尚未配置 Serper.dev API Key，请先在页面右上角「API 配置」中填入（免费注册即送 2,500 次搜索）');
  }

  const preset = getCountryPreset(params.country_code);
  const city = String(params.city || '').trim();
  const keyword = String(params.keyword || 'diesel generator supplier').trim();
  const engine = params.engine || 'both';

  let creditsUsed = 0;
  let rawCount = 0;
  let newCount = 0;
  let updatedCount = 0;
  const touchedIds: number[] = [];
  const toEnrichIds: number[] = [];

  const locationStr = city ? `${city}, ${preset.name_en}` : preset.name_en;

  // 1. Google Maps engine (highest accuracy for real local dealers!)
  if (engine === 'maps' || engine === 'both') {
    const mapsQuery = city ? `${keyword} ${city} ${preset.name_en}` : `${keyword} ${preset.name_en}`;
    const mapsData = await callSerper(
      'maps',
      { q: mapsQuery, gl: preset.gl, hl: 'en', num: 20 },
      apiKey
    );
    creditsUsed += 1;
    const places: any[] = Array.isArray(mapsData?.places) ? mapsData.places : [];
    rawCount += places.length;

    for (const pl of places) {
      const title = String(pl.title || '').trim();
      if (!title) continue;
      const website = normalizeUrl(pl.website || '');
      const domain = extractDomain(website);
      if (domain && isExcludedDomain(domain)) continue;

      const phone = normalizePhoneE164(pl.phoneNumber || '', preset);
      const whatsapp = phone && looksLikeMobileForPreset(phone, preset) ? phone : '';
      const combinedText = `${title} ${pl.category || ''} ${pl.address || ''}`;
      const res = upsertLeadCandidate(
        {
          company_name: title,
          country_code: preset.code,
          country_name: preset.name_cn,
          city: city || (String(pl.address || '').split(',')[0] || '').trim(),
          address: String(pl.address || ''),
          website,
          domain,
          phone,
          whatsapp,
          emails: '',
          brands_detected: detectBrands(combinedText).join(', '),
          category: String(pl.category || 'Generator Dealer'),
          rating: Number(pl.rating || 0),
          review_count: Number(pl.ratingCount || 0),
          source_type: 'maps',
          source_query: mapsQuery,
          source_url: pl.cid ? `https://www.google.com/maps?cid=${pl.cid}` : website,
          snippet: `${pl.category || ''}${pl.address ? ` · ${pl.address}` : ''}`.trim(),
        },
        params.owner_id
      );
      if (res.inserted) newCount += 1;
      else updatedCount += 1;
      touchedIds.push(res.id);
      if (website) toEnrichIds.push(res.id);
    }
  }

  // 2. Google Organic Search engine (Serper free-tier compatible plain queries; auto-fallback if dork blocked)
  if (engine === 'search' || engine === 'both') {
    const sanitizePlain = (raw: string) =>
      raw
        .replace(/\bsite:\S+/gi, ' ')
        .replace(/\b(OR|AND)\b/g, ' ')
        .replace(/["()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const lowerKw = keyword.toLowerCase();
    const hasCountry = lowerKw.includes(preset.name_en.toLowerCase()) || (city && lowerKw.includes(city.toLowerCase()));
    const hasContactWord = /\b(whatsapp|contact|dealer|distributor|supplier)\b/i.test(keyword);
    const searchQuery = sanitizePlain(
      `${keyword}${hasCountry ? '' : ` ${locationStr}`}${hasContactWord ? '' : ' dealer whatsapp'}`
    );

    let searchData: any = null;
    try {
      searchData = await callSerper('search', { q: searchQuery, gl: preset.gl, hl: 'en', num: 20 }, apiKey);
      creditsUsed += 1;
    } catch (err: any) {
      // If Maps already returned results in dual mode, don't fail the whole batch on a search error
      if (engine === 'search' || rawCount === 0) {
        throw err;
      }
    }
    const organic: any[] = Array.isArray(searchData?.organic) ? searchData.organic : [];
    rawCount += organic.length;

    for (const item of organic) {
      const link = normalizeUrl(item.link || '');
      const domain = extractDomain(link);
      if (!link || !domain || isExcludedDomain(domain)) continue;

      const title = String(item.title || domain).trim();
      const snippet = String(item.snippet || '').trim();
      const extracted = extractContactsFromHtml(`${title} ${snippet}`, preset);
      // Clean company name from page title (strip trailing " - Home", " | Diesel Generators", etc.)
      const companyName = title.split(/\s+[|\-–—•]\s+/)[0].trim() || domain;

      const res = upsertLeadCandidate(
        {
          company_name: companyName,
          country_code: preset.code,
          country_name: preset.name_cn,
          city: city || '',
          address: '',
          website: link,
          domain,
          phone: extracted.phones[0] || extracted.whatsapps[0] || '',
          whatsapp: extracted.whatsapps[0] || '',
          emails: extracted.emails.join(', '),
          brands_detected: extracted.brands.join(', '),
          category: 'Web Dealer / Supplier',
          rating: 0,
          review_count: 0,
          source_type: 'search',
          source_query: searchQuery,
          source_url: link,
          snippet,
        },
        params.owner_id
      );
      if (res.inserted) newCount += 1;
      else updatedCount += 1;
      touchedIds.push(res.id);
      toEnrichIds.push(res.id);
    }
  }

  db.prepare(`
    INSERT INTO lead_search_logs (country_code, city, query, engine, credits_used, raw_count, saved_count, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(preset.code, city, keyword, engine, creditsUsed, rawCount, newCount + updatedCount, params.owner_id);

  // Auto-enrich up to 12 discovered websites immediately so emails & WhatsApp show up right away
  let enrichedCount = 0;
  if (params.auto_enrich !== false && toEnrichIds.length > 0) {
    const uniqEnrich = Array.from(new Set(toEnrichIds)).slice(0, 12);
    const eRes = await enrichLeadsBatch(uniqEnrich, 4);
    enrichedCount = eRes.enriched;
  }

  return {
    credits_used: creditsUsed,
    raw_count: rawCount,
    new_count: newCount,
    updated_count: updatedCount,
    enriched_count: enrichedCount,
    lead_ids: Array.from(new Set(touchedIds)),
  };
}

export async function parseUrlAndSaveLead(params: {
  url: string;
  country_code: string;
  city?: string;
  company_name?: string;
  owner_id: number;
}): Promise<any> {
  const safeUrl = normalizeUrl(params.url);
  if (!safeUrl) throw new Error('请输入有效的 http/https 网址');
  const domain = extractDomain(safeUrl);
  const preset = getCountryPreset(params.country_code);
  const html = await fetchPublicHtml(safeUrl);
  if (!html) {
    throw new Error('暂无法打开该网址（可能对方服务器超时或屏蔽访问），你也可以手动添加或稍后重试');
  }
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : domain;
  const companyName =
    String(params.company_name || '').trim() || pageTitle.split(/\s+[|\-–—•]\s+/)[0].trim() || domain;

  const extracted = extractContactsFromHtml(html, preset);
  const res = upsertLeadCandidate(
    {
      company_name: companyName,
      country_code: preset.code,
      country_name: preset.name_cn,
      city: String(params.city || '').trim(),
      address: '',
      website: safeUrl,
      domain,
      phone: extracted.phones[0] || extracted.whatsapps[0] || '',
      whatsapp: extracted.whatsapps[0] || '',
      emails: extracted.emails.join(', '),
      brands_detected: extracted.brands.join(', '),
      category: '手动解析官网',
      rating: 0,
      review_count: 0,
      source_type: 'manual',
      source_query: safeUrl,
      source_url: safeUrl,
      snippet: pageTitle.slice(0, 300),
    },
    params.owner_id
  );
  return enrichSingleLead(res.id);
}

export function importLeadToCrm(leadId: number, ownerId: number): { customer: any; existed: boolean } {
  const lead = db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(leadId) as any;
  if (!lead) throw new Error('线索不存在');
  if (lead.crm_customer_id) {
    const existingById = db.prepare('SELECT * FROM customers WHERE id = ?').get(lead.crm_customer_id);
    if (existingById) return { customer: existingById, existed: true };
  }

  const preset = getCountryPreset(lead.country_code);
  const primaryEmail = String(lead.emails || '').split(',')[0]?.trim() || '';
  const wa = String(lead.whatsapp || '').trim();
  const phone = String(lead.phone || wa || '').trim();

  // Deduplicate against existing CRM customers
  const dup = db
    .prepare(`
      SELECT * FROM customers
      WHERE LOWER(TRIM(company_name)) = LOWER(TRIM(?))
         OR (? != '' AND LOWER(TRIM(email)) = LOWER(TRIM(?)))
         OR (? != '' AND REPLACE(REPLACE(whatsapp, ' ', ''), '-', '') = REPLACE(REPLACE(?, ' ', ''), '-', ''))
      LIMIT 1
    `)
    .get(lead.company_name, primaryEmail, primaryEmail, wa, wa) as any;

  if (dup) {
    db.prepare("UPDATE lead_prospects SET crm_customer_id = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
      dup.id,
      lead.id
    );
    return { customer: dup, existed: true };
  }

  const noteParts = [
    lead.website ? `官网: ${lead.website}` : '',
    lead.brands_detected ? `主营/提及品牌: ${lead.brands_detected}` : '',
    lead.rating > 0 ? `Google 评分: ${lead.rating} (${lead.review_count} 条评价)` : '',
    lead.emails && lead.emails.includes(',') ? `全部提取邮箱: ${lead.emails}` : '',
    lead.notes || '',
  ].filter(Boolean);

  const info = db
    .prepare(`
      INSERT INTO customers (
        company_name, country, contact_name, email, phone, whatsapp, tax_id,
        address, port_of_discharge, currency, level, source, notes, owner_id
      ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 'USD', ?, ?, ?, ?)
    `)
    .run(
      lead.company_name,
      `${preset.name_en} (${preset.name_cn})`,
      '',
      primaryEmail,
      phone,
      wa,
      lead.address || lead.city || '',
      preset.port_of_discharge,
      lead.quality_grade || 'B',
      `主动找客-${preset.name_cn}`,
      noteParts.join('\n'),
      ownerId
    );

  const customerId = Number(info.lastInsertRowid);
  db.prepare("UPDATE lead_prospects SET crm_customer_id = ?, updated_at = datetime('now', 'localtime') WHERE id = ?").run(
    customerId,
    lead.id
  );
  return { customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId), existed: false };
}

export async function buildLeadsWorkbookBuffer(rows: any[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DINGGANG Power ERP';
  wb.created = new Date();
  const ws = wb.addWorksheet('海外经销商线索表', { views: [{ state: 'frozen', ySplit: 2 }] });

  ws.mergeCells('A1:N1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `鼎钢外贸 · 海外发电机经销商主动开发线索表（共 ${rows.length} 家 · 导出时间 ${new Date().toLocaleString('zh-CN')}）`;
  titleCell.font = { name: 'Microsoft YaHei', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  const headers = [
    { header: '等级', key: 'grade', width: 8 },
    { header: '公司/经销商名称', key: 'company_name', width: 28 },
    { header: '国家', key: 'country_name', width: 10 },
    { header: '城市', key: 'city', width: 13 },
    { header: 'WhatsApp 号码', key: 'whatsapp', width: 18 },
    { header: '一键 WhatsApp 链接', key: 'wa_link', width: 28 },
    { header: '联系电话', key: 'phone', width: 18 },
    { header: '公开邮箱', key: 'emails', width: 28 },
    { header: '官网地址', key: 'website', width: 28 },
    { header: '主营/检测品牌', key: 'brands_detected', width: 22 },
    { header: 'Google 评分', key: 'rating', width: 13 },
    { header: '开发状态', key: 'outreach_status', width: 12 },
    { header: '已入 CRM', key: 'crm', width: 10 },
    { header: '地址 / 备注', key: 'notes', width: 32 },
  ];

  const headerRow = ws.getRow(2);
  headers.forEach((h, idx) => {
    ws.getColumn(idx + 1).width = h.width;
    const c = headerRow.getCell(idx + 1);
    c.value = h.header;
    c.font = { name: 'Microsoft YaHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  headerRow.height = 24;

  const statusMap: Record<string, string> = {
    new: '待联系',
    contacted: '已发开发信',
    replied: '已回复',
    qualified: '意向报价中',
    ignored: '已忽略',
  };

  rows.forEach((r, i) => {
    const waDigits = String(r.whatsapp || '').replace(/\D/g, '');
    const waLink = waDigits ? `https://wa.me/${waDigits}` : '';
    const row = ws.getRow(i + 3);
    row.values = [
      `${r.quality_grade || 'B'} (${r.quality_score || 0})`,
      r.company_name || '',
      r.country_name || r.country_code || '',
      r.city || '',
      r.whatsapp || '',
      waLink ? { text: waLink, hyperlink: waLink } : '',
      r.phone || '',
      r.emails || '',
      r.website ? { text: r.website, hyperlink: r.website } : '',
      r.brands_detected || '',
      r.rating > 0 ? `${r.rating} (${r.review_count || 0})` : '-',
      statusMap[r.outreach_status] || r.outreach_status || '待联系',
      r.crm_customer_id ? '已入库' : '未入库',
      [r.address, r.notes].filter(Boolean).join(' | '),
    ];
    row.height = 22;
    row.eachCell((cell, colNum) => {
      cell.font = { name: 'Microsoft YaHei', size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: colNum === 1 || colNum === 3 || colNum === 11 || colNum === 12 || colNum === 13 ? 'center' : 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colNum === 1) {
        const g = r.quality_grade || 'B';
        cell.font = {
          name: 'Microsoft YaHei',
          size: 10,
          bold: true,
          color: { argb: g === 'A' ? 'FF047857' : g === 'B' ? 'FFB45309' : 'FF475569' },
        };
      }
      if ((colNum === 6 && waLink) || (colNum === 9 && r.website)) {
        cell.font = { name: 'Microsoft YaHei', size: 10, color: { argb: 'FF2563EB' }, underline: true };
      }
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export function registerLeadFinderRoutes(
  app: express.Express,
  requireSalesOrAdmin: express.RequestHandler,
  requireAdmin: express.RequestHandler,
  isAdminFn: (req: express.Request) => boolean
) {
  // 1. Config & Presets
  app.get('/api/leads/config', requireSalesOrAdmin, (req, res) => {
    const key = getSerperApiKey();
    const recentLogs = db
      .prepare('SELECT * FROM lead_search_logs ORDER BY id DESC LIMIT 12')
      .all();
    const creditRow = db
      .prepare('SELECT COALESCE(SUM(credits_used), 0) as total FROM lead_search_logs')
      .get() as { total: number };
    res.json({
      configured: Boolean(key),
      masked_key: isAdminFn(req) ? maskSecretKey(key) : key ? '已配置' : '',
      total_credits_used: Number(creditRow?.total || 0),
      country_presets: COUNTRY_PRESETS,
      recent_logs: recentLogs,
    });
  });

  app.put('/api/leads/config', requireAdmin, (req, res) => {
    const rawKey = String(req.body?.serper_api_key ?? '').trim();
    db.prepare(
      "UPDATE company_profile SET serper_api_key = ?, updated_at = datetime('now', 'localtime') WHERE id = 1"
    ).run(rawKey);
    res.json({
      ok: true,
      configured: Boolean(rawKey),
      masked_key: maskSecretKey(rawKey),
    });
  });

  app.post('/api/leads/test-key', requireAdmin, async (req, res) => {
    const key = String(req.body?.serper_api_key || '').trim() || getSerperApiKey();
    if (!key) return res.status(400).json({ error: '请先输入 Serper.dev API Key' });
    try {
      const data = await callSerper('search', { q: 'diesel generator Ghana', gl: 'gh', hl: 'en', num: 3 }, key);
      const count = Array.isArray(data?.organic) ? data.organic.length : 0;
      res.json({ ok: true, sample_count: count, message: `连接成功！测试返回 ${count} 条加纳搜索结果。` });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'API Key 校验失败，请检查 Key 是否正确' });
    }
  });

  // 2. List & filter prospects + live stats
  app.get('/api/leads', requireSalesOrAdmin, (req, res) => {
    const q = String(req.query.q || '').trim();
    const country = String(req.query.country || 'ALL').trim().toUpperCase();
    const grade = String(req.query.grade || 'ALL').trim().toUpperCase();
    const status = String(req.query.status || 'ALL').trim();
    const contactFilter = String(req.query.contact || 'ALL').trim();
    const tagFilter = String(req.query.tag || 'ALL').trim();

    const where: string[] = [];
    const params: any[] = [];
    if (country && country !== 'ALL') {
      where.push('country_code = ?');
      params.push(country);
    }
    if (grade && grade !== 'ALL') {
      where.push('quality_grade = ?');
      params.push(grade);
    }
    if (status && status !== 'ALL') {
      where.push('outreach_status = ?');
      params.push(status);
    }
    if (tagFilter && tagFilter !== 'ALL') {
      if (tagFilter === '__ELIGIBLE__') {
        where.push("auto_send_excluded = 0 AND primary_email != ''");
      } else if (tagFilter === '__EXCLUDED__') {
        where.push('auto_send_excluded = 1');
      } else {
        where.push("(',' || tags || ',') LIKE ?");
        params.push(`%,${tagFilter},%`);
      }
    }
    if (contactFilter === 'whatsapp') {
      where.push("whatsapp != ''");
    } else if (contactFilter === 'email') {
      where.push("emails != ''");
    } else if (contactFilter === 'both') {
      where.push("whatsapp != '' AND emails != ''");
    } else if (contactFilter === 'pending_enrich') {
      where.push("website != '' AND enrich_status = 'pending'");
    }
    if (q) {
      where.push(
        '(company_name LIKE ? OR city LIKE ? OR website LIKE ? OR whatsapp LIKE ? OR phone LIKE ? OR emails LIKE ? OR primary_email LIKE ? OR brands_detected LIKE ? OR tags LIKE ? OR notes LIKE ?)'
      );
      const like = `%${q}%`;
      params.push(like, like, like, like, like, like, like, like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM lead_prospects ${whereSql} ORDER BY auto_send_excluded ASC, quality_score DESC, id DESC LIMIT 500`)
      .all(...params);

    const statsWhere = country && country !== 'ALL' ? 'WHERE country_code = ?' : '';
    const statsParams = country && country !== 'ALL' ? [country] : [];
    const stats = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN quality_grade = 'A' THEN 1 ELSE 0 END) as grade_a,
          SUM(CASE WHEN whatsapp != '' THEN 1 ELSE 0 END) as with_whatsapp,
          SUM(CASE WHEN emails != '' THEN 1 ELSE 0 END) as with_email,
          SUM(CASE WHEN crm_customer_id IS NOT NULL THEN 1 ELSE 0 END) as in_crm,
          SUM(CASE WHEN outreach_status IN ('contacted', 'replied', 'qualified') THEN 1 ELSE 0 END) as contacted,
          SUM(CASE WHEN outreach_status = 'replied' THEN 1 ELSE 0 END) as replied,
          SUM(CASE WHEN website != '' AND enrich_status = 'pending' THEN 1 ELSE 0 END) as pending_enrich,
          SUM(CASE WHEN auto_send_excluded = 0 AND primary_email != '' THEN 1 ELSE 0 END) as eligible_auto,
          SUM(CASE WHEN auto_send_excluded = 1 THEN 1 ELSE 0 END) as excluded_count
        FROM lead_prospects
        ${statsWhere}
      `)
      .get(...statsParams);

    const tagRows = db
      .prepare(`SELECT tags FROM lead_prospects ${statsWhere}`)
      .all(...statsParams) as { tags: string }[];
    const tagCounts: Record<string, number> = {};
    for (const tr of tagRows) {
      for (const t of String(tr.tags || '').split(',').map((x) => x.trim()).filter(Boolean)) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    }

    const countries = db
      .prepare('SELECT country_code, country_name, COUNT(*) as cnt FROM lead_prospects GROUP BY country_code, country_name ORDER BY cnt DESC')
      .all();

    res.json({ items: rows, stats, countries, tag_counts: tagCounts });
  });

  // 2b. Re-run smart tagging & primary email cleaning on all leads
  app.post('/api/leads/retag-all', requireSalesOrAdmin, (req, res) => {
    const country = String(req.body?.country_code || 'ALL').trim().toUpperCase();
    const result = retagAllLeads(country);
    res.json({ ok: true, ...result });
  });

  // 3. Run Serper Search (Google Maps + Google Search + auto website enrich)
  app.post('/api/leads/search', requireSalesOrAdmin, async (req, res) => {
    const b = req.body || {};
    try {
      const result = await runLeadSearch({
        country_code: String(b.country_code || 'GH'),
        city: String(b.city || ''),
        keyword: String(b.keyword || 'diesel generator supplier'),
        engine: b.engine === 'maps' || b.engine === 'search' ? b.engine : 'both',
        auto_enrich: b.auto_enrich !== false,
        owner_id: req.user!.uid,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || '搜索失败' });
    }
  });

  // 4. Batch Enrich Websites (extract WhatsApp + Email + Brands from public contact pages)
  app.post('/api/leads/enrich', requireSalesOrAdmin, async (req, res) => {
    const idsRaw = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter((n: number) => n > 0) : [];
    let ids = idsRaw;
    if (ids.length === 0) {
      const country = String(req.body?.country_code || '').trim().toUpperCase();
      const rows = (
        country && country !== 'ALL'
          ? db
              .prepare("SELECT id FROM lead_prospects WHERE country_code = ? AND website != '' AND enrich_status != 'done' ORDER BY id DESC LIMIT 20")
              .all(country)
          : db
              .prepare("SELECT id FROM lead_prospects WHERE website != '' AND enrich_status != 'done' ORDER BY id DESC LIMIT 20")
              .all()
      ) as { id: number }[];
      ids = rows.map((r) => r.id);
    }
    if (ids.length === 0) {
      return res.json({ ok: true, processed: 0, enriched: 0, failed: 0 });
    }
    const result = await enrichLeadsBatch(ids.slice(0, 30), 4);
    res.json({ ok: true, ...result });
  });

  // 5. Free Manual URL Parser / Add Lead (works even without Serper API key!)
  app.post('/api/leads/parse-url', requireSalesOrAdmin, async (req, res) => {
    const b = req.body || {};
    try {
      const lead = await parseUrlAndSaveLead({
        url: String(b.url || ''),
        country_code: String(b.country_code || 'GH'),
        city: String(b.city || ''),
        company_name: String(b.company_name || ''),
        owner_id: req.user!.uid,
      });
      res.json({ ok: true, lead });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || '解析官网失败' });
    }
  });

  // 6. Update lead status / contacts / notes
  app.patch('/api/leads/:id', requireSalesOrAdmin, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: '线索不存在' });

    const b = req.body || {};
    const preset = getCountryPreset(existing.country_code);
    const nextWa = b.whatsapp !== undefined ? normalizePhoneE164(b.whatsapp, preset) || String(b.whatsapp || '').trim() : existing.whatsapp;
    const nextPhone = b.phone !== undefined ? normalizePhoneE164(b.phone, preset) || String(b.phone || '').trim() : existing.phone;
    const nextEmails = b.emails !== undefined ? String(b.emails || '').trim() : existing.emails;
    const nextStatus = b.outreach_status !== undefined ? String(b.outreach_status) : existing.outreach_status;
    const nextNotes = b.notes !== undefined ? String(b.notes) : existing.notes;
    const nextContactedAt =
      nextStatus === 'contacted' && !existing.contacted_at
        ? new Date().toISOString().slice(0, 19).replace('T', ' ')
        : existing.contacted_at;

    const scored = scoreLead({
      ...existing,
      phone: nextPhone,
      whatsapp: nextWa,
      emails: nextEmails,
    });
    const nextGrade = b.quality_grade || scored.grade;

    const nextExcluded =
      b.auto_send_excluded !== undefined ? (b.auto_send_excluded ? 1 : 0) : Number(existing.auto_send_excluded || 0);
    const nextExcludeReason =
      b.exclude_reason !== undefined
        ? String(b.exclude_reason)
        : b.auto_send_excluded !== undefined
        ? nextExcluded
          ? '手动排除自动发信'
          : ''
        : existing.exclude_reason || '';

    const autoTagged = classifyAndTagLead({
      ...existing,
      phone: nextPhone,
      whatsapp: nextWa,
      emails: nextEmails,
      quality_score: scored.score,
      tags: b.tags !== undefined ? String(b.tags) : existing.tags,
      auto_send_excluded: nextExcluded,
      exclude_reason: nextExcludeReason,
    });

    const nextPrimaryEmail =
      b.primary_email !== undefined
        ? String(b.primary_email).trim().toLowerCase()
        : autoTagged.primary_email;
    const nextTags =
      b.tags !== undefined
        ? String(b.tags)
            .split(/[,，]+/)
            .map((x) => x.trim())
            .filter(Boolean)
            .join(',')
        : autoTagged.tags;

    db.prepare(`
      UPDATE lead_prospects SET
        whatsapp = ?, phone = ?, emails = ?, primary_email = ?, tags = ?,
        auto_send_excluded = ?, exclude_reason = ?,
        outreach_status = ?, contacted_at = ?,
        notes = ?, quality_grade = ?, quality_score = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      nextWa,
      nextPhone,
      nextEmails,
      nextPrimaryEmail,
      nextTags,
      nextExcluded,
      nextExcludeReason,
      nextStatus,
      nextContactedAt,
      nextNotes,
      nextGrade,
      scored.score,
      id
    );

    res.json(db.prepare('SELECT * FROM lead_prospects WHERE id = ?').get(id));
  });

  app.delete('/api/leads/:id', requireSalesOrAdmin, (req, res) => {
    db.prepare('DELETE FROM lead_prospects WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // 7. Import into CRM (single & batch, auto-deduplicated)
  app.post('/api/leads/:id/import-crm', requireSalesOrAdmin, (req, res) => {
    try {
      const result = importLeadToCrm(Number(req.params.id), req.user!.uid);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || '导入 CRM 失败' });
    }
  });

  app.post('/api/leads/batch-import-crm', requireSalesOrAdmin, (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter((n: number) => n > 0) : [];
    let created = 0;
    let existed = 0;
    for (const id of ids) {
      try {
        const r = importLeadToCrm(id, req.user!.uid);
        if (r.existed) existed += 1;
        else created += 1;
      } catch {
        // skip invalid
      }
    }
    res.json({ ok: true, created, existed });
  });

  // 8. Export leads to Excel (.xlsx)
  app.post('/api/leads/export-xlsx', requireSalesOrAdmin, async (req, res) => {
    const b = req.body || {};
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n: number) => n > 0) : [];
    let rows: any[] = [];
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      rows = db.prepare(`SELECT * FROM lead_prospects WHERE id IN (${placeholders}) ORDER BY quality_score DESC, id DESC`).all(...ids);
    } else {
      const country = String(b.country || 'ALL').toUpperCase();
      rows =
        country && country !== 'ALL'
          ? db.prepare('SELECT * FROM lead_prospects WHERE country_code = ? ORDER BY quality_score DESC, id DESC LIMIT 1000').all(country)
          : db.prepare('SELECT * FROM lead_prospects ORDER BY quality_score DESC, id DESC LIMIT 1000').all();
    }
    try {
      const buf = await buildLeadsWorkbookBuffer(rows);
      const dateStr = new Date().toISOString().slice(0, 10);
      const fname = `Dinggang_Leads_${String(b.country || 'ALL').toUpperCase()}_${dateStr}.xlsx`;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fname)}`);
      res.send(buf);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || '导出失败' });
    }
  });
}
