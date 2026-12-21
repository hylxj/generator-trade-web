import type { Product } from '../types';

export type AlternatorBrandId =
  | 'weineng'
  | 'faraday'
  | 'engga'
  | 'stamford'
  | 'leroy_somer'
  | 'marathon';

export interface AlternatorBrandDef {
  id: AlternatorBrandId;
  name_cn: string;
  name_en: string;
  tier_tag: string;
  price_hint: string;
  is_common: boolean;
}

export const ALTERNATOR_BRANDS: AlternatorBrandDef[] = [
  {
    id: 'weineng',
    name_cn: '无锡威能',
    name_en: 'Wuxi Weineng',
    tier_tag: '国产普通 · 默认标配',
    price_hint: '国产机型（上柴/玉柴/潍柴/潍坊机）默认标配，差价 ¥0',
    is_common: true,
  },
  {
    id: 'faraday',
    name_cn: '无锡法拉第',
    name_en: 'Wuxi Faraday',
    tier_tag: '康明斯 / 帕金斯默认',
    price_hint: '价格表中康明斯与帕金斯默认配此电球',
    is_common: true,
  },
  {
    id: 'engga',
    name_cn: '英格',
    name_en: 'ENGGA',
    tier_tag: '中高端常用',
    price_hint: '与无锡法拉第价格相差不大',
    is_common: true,
  },
  {
    id: 'stamford',
    name_cn: '无锡斯坦福',
    name_en: 'Wuxi Stamford',
    tier_tag: '国际一线',
    price_hint: '价格约为无锡法拉第的 2 倍（贵约 1 倍）',
    is_common: true,
  },
  {
    id: 'leroy_somer',
    name_cn: '利莱森玛',
    name_en: 'Leroy-Somer',
    tier_tag: '国际高端 · 选配',
    price_hint: '法资一线品牌（用的不多，按需询价）',
    is_common: false,
  },
  {
    id: 'marathon',
    name_cn: '上海马拉松',
    name_en: 'Shanghai Marathon',
    tier_tag: '合资品牌 · 选配',
    price_hint: '合资品牌（用的不多，按需询价）',
    is_common: false,
  },
];

export interface EngineBrandPreset {
  id: string;
  group: string;
  name_cn: string;
  name_en: string;
  category: string;
  default_alternator: AlternatorBrandId;
  note: string;
}

export const ENGINE_BRAND_PRESETS: EngineBrandPreset[] = [
  { id: 'dcec', group: '国际一线（常用）', name_cn: '东风康明斯', name_en: 'Dongfeng Cummins (DCEC)', category: 'Cummins Series', default_alternator: 'faraday', note: '当前价格表整理的康明斯为东风康明斯' },
  { id: 'ccec', group: '国际一线（常用）', name_cn: '重庆康明斯', name_en: 'Chongqing Cummins (CCEC)', category: 'Cummins Series', default_alternator: 'faraday', note: '大功率常用（重庆康明斯）' },
  { id: 'perkins', group: '国际一线（常用）', name_cn: '帕金斯', name_en: 'Perkins', category: 'Perkins Series', default_alternator: 'faraday', note: '价格表默认配无锡法拉第' },
  { id: 'shangchai', group: '国产一线', name_cn: '上柴动力', name_en: 'Shangchai (SDEC)', category: 'Shangchai Series', default_alternator: 'weineng', note: '国产一线 · 默认配无锡威能' },
  { id: 'yuchai', group: '国产一线', name_cn: '玉柴动力', name_en: 'Yuchai', category: 'Yuchai Series', default_alternator: 'weineng', note: '国产一线 · 默认配无锡威能' },
  { id: 'weichai', group: '国产一线', name_cn: '潍柴动力', name_en: 'Weichai', category: 'Weichai Series', default_alternator: 'weineng', note: '国产一线 · 默认配无锡威能' },
  { id: 'weifang', group: '国产性价比', name_cn: '原厂潍坊机（雷腾）', name_en: 'Weifang Leiteng', category: 'Leiteng Series', default_alternator: 'weineng', note: '原厂潍坊机 · 默认配无锡威能' },
  { id: 'volvo', group: '国际高端（用的不多）', name_cn: '沃尔沃遍达', name_en: 'Volvo Penta', category: 'Volvo Series', default_alternator: 'stamford', note: '国际高端选配（用的不多）' },
  { id: 'kubota', group: '国际高端（用的不多）', name_cn: '久保田', name_en: 'Kubota', category: 'Kubota Series', default_alternator: 'stamford', note: '小型高端选配（用的不多）' },
  { id: 'mitsubishi', group: '国际高端（用的不多）', name_cn: '三菱', name_en: 'Mitsubishi', category: 'Mitsubishi Series', default_alternator: 'stamford', note: '大功率日系选配（用的不多）' },
  { id: 'yamaha', group: '国际高端（用的不多）', name_cn: '雅马哈', name_en: 'Yamaha', category: 'Yamaha Series', default_alternator: 'weineng', note: '小型选配（用的不多）' },
];

export interface AlternatorPriceEntry {
  brand_id: AlternatorBrandId;
  power_tier: string;
  delta_cny: number; // 相对于默认「无锡威能」的含税差价 CNY（0=待补价/未配置）
  notes?: string;
}

export function getAlternatorBrand(id?: string): AlternatorBrandDef {
  return ALTERNATOR_BRANDS.find((b) => b.id === id) || ALTERNATOR_BRANDS[0];
}

export function detectAlternatorBrandId(input: {
  alternator_brand?: string;
  category?: string;
  sku?: string;
  engine_brand?: string;
  name_cn?: string;
  name_en?: string;
  specs?: string;
}): AlternatorBrandId {
  const alt = `${input.alternator_brand || ''}`.toLowerCase();
  if (alt.includes('stamford') || alt.includes('斯坦福')) {
    if (!alt.includes('stamford tech')) return 'stamford';
  }
  if (alt.includes('faraday') || alt.includes('法拉第')) return 'faraday';
  if (alt.includes('engga') || alt.includes('英格')) return 'engga';
  if (alt.includes('leroy') || alt.includes('利莱森玛')) return 'leroy_somer';
  if (alt.includes('marathon') || alt.includes('马拉松')) return 'marathon';
  if (alt.includes('weineng') || alt.includes('威能')) return 'weineng';

  // Fallback by engine/series business rule:
  // Cummins & Perkins default to Wuxi Faraday; all others default to Wuxi Weineng
  const meta = `${input.category || ''} ${input.sku || ''} ${input.engine_brand || ''} ${input.name_cn || ''} ${input.name_en || ''}`.toLowerCase();
  if (
    meta.includes('cummins') ||
    meta.includes('康明斯') ||
    meta.includes('cum-') ||
    meta.includes('perkins') ||
    meta.includes('帕金斯') ||
    meta.includes('铂金斯') ||
    meta.includes('pk-')
  ) {
    return 'faraday';
  }
  return 'weineng';
}

export function formatAlternatorDisplay(brandId: AlternatorBrandId, modelSuffix = ''): string {
  const b = getAlternatorBrand(brandId);
  const suf = modelSuffix.trim();
  return suf
    ? `${b.name_en} (${b.name_cn}) 100% Copper Brushless (${suf})`
    : `${b.name_en} (${b.name_cn}) 100% Copper Brushless`;
}

export function formatAlternatorEnOnly(brandId: AlternatorBrandId, modelSuffix = ''): string {
  const b = getAlternatorBrand(brandId);
  const suf = modelSuffix.trim();
  return suf
    ? `${b.name_en} 100% Copper Brushless (${suf})`
    : `${b.name_en} 100% Copper Brushless`;
}

export function extractAlternatorSuffix(raw?: string): string {
  const s = String(raw || '');
  // Match model code like (PI144E), (UCI224D), (HCI444D) — skip Chinese brand parens
  const matches = [...s.matchAll(/\(([A-Za-z0-9\-/.,\s]+)\)/g)];
  for (let i = matches.length - 1; i >= 0; i--) {
    const inside = matches[i][1].trim();
    if (inside && !/stamford tech/i.test(inside) && inside.length <= 20) {
      return inside;
    }
  }
  return '';
}

export function getAlternatorBadgeCn(p: Partial<Product>): string {
  if (p.category === 'Portable Series') return '内置全铜 AVR';
  const id = detectAlternatorBrandId(p);
  return getAlternatorBrand(id).name_cn;
}

/**
 * Compute CNY price delta when switching from defaultBrandId -> selectedBrandId on a power tier.
 * Table stores delta relative to Wuxi Weineng (weineng = 0).
 * If manualDeltaCny !== 0, manual override takes precedence so admin can quote immediately even before table is filled.
 */
export function lookupAlternatorDeltaCny(params: {
  powerTier: string;
  defaultBrandId: AlternatorBrandId;
  selectedBrandId: AlternatorBrandId;
  table: AlternatorPriceEntry[];
  manualDeltaCny?: number;
}): { deltaCny: number; isTableConfigured: boolean; isManual: boolean } {
  const { powerTier, defaultBrandId, selectedBrandId, table, manualDeltaCny = 0 } = params;
  if (selectedBrandId === defaultBrandId) {
    return { deltaCny: 0, isTableConfigured: true, isManual: false };
  }
  if (Number(manualDeltaCny) !== 0) {
    return { deltaCny: Number(manualDeltaCny), isTableConfigured: true, isManual: true };
  }
  const getVal = (bid: AlternatorBrandId): number | null => {
    if (bid === 'weineng') return 0;
    const hit = table.find((r) => r.brand_id === bid && r.power_tier === powerTier);
    if (!hit || !Number(hit.delta_cny)) return null;
    return Number(hit.delta_cny);
  };
  const selVal = getVal(selectedBrandId);
  const defVal = getVal(defaultBrandId);
  if (selVal === null || defVal === null) {
    return { deltaCny: 0, isTableConfigured: false, isManual: false };
  }
  return { deltaCny: Number((selVal - defVal).toFixed(2)), isTableConfigured: true, isManual: false };
}

export function applyAlternatorToSpecs(specs: string, brandId: AlternatorBrandId, suffix = ''): string {
  const enLine = `Alternator: ${formatAlternatorEnOnly(brandId, suffix)}`;
  const lines = String(specs || '').split('\n');
  let replaced = false;
  const next = lines.map((ln) => {
    if (/^Alternator:\s*/i.test(ln.trim())) {
      replaced = true;
      return enLine;
    }
    return ln;
  });
  if (replaced) return next.join('\n').trim();
  const base = next.join('\n').trim();
  return base ? `${base}\n${enLine}` : enLine;
}
