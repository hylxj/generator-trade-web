import type { ItemEnclosureConfig, OrderItem, Product } from '../types';
import { detectAlternatorBrandId, extractAlternatorSuffix } from './alternatorConfig';

export type EnclosureType = 'open' | 'rainproof' | 'silent';
export type CanopyThickness = '1' | '1.2' | '1.5' | '2';
export type CanopyStyle = 'standard' | 'forklift' | 'export';

export interface CanopyThicknessPrices {
  standard?: number; // 常规样式-不带叉车孔 (含税 CNY)
  forklift?: number; // 带叉车孔价格 (含税 CNY)
  export?: number; // 出口型：叉车孔 + 外置加油口 (含税 CNY)
}

export interface EnclosureTierRow {
  id: string;
  label: string;
  minKw: number;
  maxKw: number;
  dimStandard: string; // mm L*W*H
  fuelStandardL: number;
  dimExport?: string;
  fuelExportL?: number;
  noForklift?: boolean; // 500kW+ 槽钢底座不做叉车孔
  canopy: Partial<Record<CanopyThickness, CanopyThicknessPrices>>;
  trailer: {
    tierLabel: string;
    rainproofCny: number; // 单防雨罩不带底部油箱
    rainproofCtrlBoxCny: number; // 防雨罩另加控制箱（400kW+ 为静音式 0）
    trailerOnlyCny: number; // 单拖车价格
    trailerRainproofCny: number; // 拖车防雨罩价格
    trailerSilentCny: number; // 拖车静音箱价格（基础套价）
  };
}

export const ENCLOSURE_PRICE_VERSION = '2026.11.1 含税价';

export const THICKNESS_OPTIONS: { value: CanopyThickness; label: string }[] = [
  { value: '1', label: '1.0mm' },
  { value: '1.2', label: '1.2mm' },
  { value: '1.5', label: '1.5mm（默认）' },
  { value: '2', label: '2.0mm（加厚）' },
];

export const CANOPY_STYLE_OPTIONS: { value: CanopyStyle; label: string; en: string }[] = [
  { value: 'standard', label: '常规样式（不带叉车孔）', en: 'Standard' },
  { value: 'forklift', label: '带叉车孔', en: 'With Forklift Pockets' },
  { value: 'export', label: '出口型（叉车孔+外置加油口）', en: 'Export Type, Forklift Pockets & External Fuel Fill' },
];

// 2026.11.1 常规+出口静音箱 & 防雨罩拖车 含税价格表（CNY）
export const ENCLOSURE_TIERS: EnclosureTierRow[] = [
  {
    id: '30-50kw',
    label: '30–50kW',
    minKw: 0,
    maxKw: 50,
    dimStandard: '2200*940*1290',
    fuelStandardL: 65,
    dimExport: '2200*960*1250',
    fuelExportL: 60,
    canopy: {
      '1': { standard: 3240, forklift: 3564 },
      '1.2': { standard: 3456, forklift: 3780, export: 4320 },
      '1.5': { standard: 3780, forklift: 3996, export: 4644 },
      '2': { standard: 4104, forklift: 4320, export: 4968 },
    },
    trailer: {
      tierLabel: '30-50kW',
      rainproofCny: 1620,
      rainproofCtrlBoxCny: 200,
      trailerOnlyCny: 3780,
      trailerRainproofCny: 5400,
      trailerSilentCny: 7236,
    },
  },
  {
    id: 'big50kw',
    label: '大50kW（足功率/60–75kW）',
    minKw: 51,
    maxKw: 75,
    dimStandard: '2380*1040*1470',
    fuelStandardL: 100,
    dimExport: '2380*1040*1530',
    fuelExportL: 100,
    canopy: {
      '1': { standard: 3564, forklift: 3888 },
      '1.2': { standard: 3780, forklift: 4104, export: 4644 },
      '1.5': { standard: 4104, forklift: 4428, export: 4968 },
      '2': { standard: 4536, forklift: 4860, export: 5400 },
    },
    trailer: {
      tierLabel: '大50kW',
      rainproofCny: 1620,
      rainproofCtrlBoxCny: 200,
      trailerOnlyCny: 3780,
      trailerRainproofCny: 5400,
      trailerSilentCny: 7776,
    },
  },
  {
    id: '90kw',
    label: '90kW（75–100kW）',
    minKw: 76,
    maxKw: 100,
    dimStandard: '2800*1140*1600',
    fuelStandardL: 120,
    canopy: {
      '1.2': { standard: 4644, forklift: 4860 },
      '1.5': { standard: 4968, forklift: 5184 },
      '2': { standard: 5400, forklift: 5616 },
    },
    trailer: {
      tierLabel: '75-120kW',
      rainproofCny: 1944,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 4320,
      trailerRainproofCny: 6264,
      trailerSilentCny: 9180,
    },
  },
  {
    id: '120kw',
    label: '120kW',
    minKw: 101,
    maxKw: 125,
    dimStandard: '2950*1140*1600',
    fuelStandardL: 140,
    dimExport: '2950*1140*1600',
    fuelExportL: 140,
    canopy: {
      '1.2': { standard: 4860, forklift: 5076, export: 5508 },
      '1.5': { standard: 5184, forklift: 5400, export: 6048 },
      '2': { standard: 5724, forklift: 5940, export: 6696 },
    },
    trailer: {
      tierLabel: '75-120kW',
      rainproofCny: 1944,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 4320,
      trailerRainproofCny: 6264,
      trailerSilentCny: 9180,
    },
  },
  {
    id: '150kw',
    label: '150kW',
    minKw: 126,
    maxKw: 160,
    dimStandard: '3050*1240*1600',
    fuelStandardL: 150,
    dimExport: '3050*1240*1600',
    fuelExportL: 150,
    canopy: {
      '1.2': { standard: 5184, forklift: 5400, export: 5940 },
      '1.5': { standard: 5508, forklift: 5724, export: 6480 },
      '2': { standard: 6048, forklift: 6264, export: 7128 },
    },
    trailer: {
      tierLabel: '150kW',
      rainproofCny: 1944,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 4320,
      trailerRainproofCny: 6264,
      trailerSilentCny: 9288,
    },
  },
  {
    id: '180kw',
    label: '180kW',
    minKw: 161,
    maxKw: 185,
    dimStandard: '3500*1240*1810',
    fuelStandardL: 240,
    canopy: {
      '1.5': { standard: 7560, forklift: 7992 },
      '2': { standard: 8208, forklift: 8640 },
    },
    trailer: {
      tierLabel: '200kW',
      rainproofCny: 2808,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 5724,
      trailerRainproofCny: 8532,
      trailerSilentCny: 12960,
    },
  },
  {
    id: '200kw',
    label: '200kW',
    minKw: 186,
    maxKw: 230,
    dimStandard: '3700*1240*1910',
    fuelStandardL: 250,
    dimExport: '3700*1240*1950',
    fuelExportL: 280,
    canopy: {
      '1.5': { standard: 7776, forklift: 8208, export: 8748 },
      '2': { standard: 8424, forklift: 8856, export: 9504 },
    },
    trailer: {
      tierLabel: '200kW',
      rainproofCny: 2808,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 5724,
      trailerRainproofCny: 8532,
      trailerSilentCny: 12960,
    },
  },
  {
    id: '300kw',
    label: '300kW（250–300kW）',
    minKw: 231,
    maxKw: 320,
    dimStandard: '3980*1340*1910',
    fuelStandardL: 340,
    dimExport: '3980*1340*1950',
    fuelExportL: 340,
    canopy: {
      '1.5': { standard: 8100, forklift: 8532, export: 9072 },
      '2': { standard: 8748, forklift: 9288, export: 9828 },
    },
    trailer: {
      tierLabel: '300kW',
      rainproofCny: 2808,
      rainproofCtrlBoxCny: 300,
      trailerOnlyCny: 5724,
      trailerRainproofCny: 8532,
      trailerSilentCny: 13500,
    },
  },
  {
    id: '350kw',
    label: '350kW',
    minKw: 321,
    maxKw: 365,
    dimStandard: '4000*1440*2150',
    fuelStandardL: 360,
    dimExport: '4000*1440*2150',
    fuelExportL: 360,
    canopy: {
      '1.5': { standard: 10260, forklift: 10800, export: 11556 },
      '2': { standard: 11124, forklift: 11664, export: 12420 },
    },
    trailer: {
      tierLabel: '400kW',
      rainproofCny: 4320,
      rainproofCtrlBoxCny: 0,
      trailerOnlyCny: 9720,
      trailerRainproofCny: 14040,
      trailerSilentCny: 16740,
    },
  },
  {
    id: '400kw',
    label: '400kW',
    minKw: 366,
    maxKw: 430,
    dimStandard: '4300*1540*2300',
    fuelStandardL: 385,
    dimExport: '4300*1540*2300',
    fuelExportL: 385,
    canopy: {
      '1.5': { standard: 11880, forklift: 12420, export: 13176 },
      '2': { standard: 12852, forklift: 13392, export: 14256 },
    },
    trailer: {
      tierLabel: '400kW',
      rainproofCny: 4320,
      rainproofCtrlBoxCny: 0,
      trailerOnlyCny: 9720,
      trailerRainproofCny: 14040,
      trailerSilentCny: 16740,
    },
  },
  {
    id: '500kw',
    label: '500kW（450–600kW）',
    minKw: 431,
    maxKw: 650,
    dimStandard: '4850*1940*2465',
    fuelStandardL: 700,
    dimExport: '4900*2040*2500',
    fuelExportL: 700,
    noForklift: true,
    canopy: {
      '1.5': { standard: 15120, export: 16416 },
      '2': { standard: 16200, export: 17496 },
    },
    trailer: {
      tierLabel: '500kW',
      rainproofCny: 5940,
      rainproofCtrlBoxCny: 0,
      trailerOnlyCny: 15120,
      trailerRainproofCny: 21060,
      trailerSilentCny: 27000,
    },
  },
  {
    id: '800kw',
    label: '800kW（仅2.0mm）',
    minKw: 651,
    maxKw: 880,
    dimStandard: '5300*2240*2550',
    fuelStandardL: 720,
    dimExport: '5300*2240*2550',
    fuelExportL: 720,
    noForklift: true,
    canopy: {
      '2': { standard: 22680, export: 24084 },
    },
    trailer: {
      tierLabel: '800kW',
      rainproofCny: 11880,
      rainproofCtrlBoxCny: 0,
      trailerOnlyCny: 25380,
      trailerRainproofCny: 37260,
      trailerSilentCny: 46440,
    },
  },
  {
    id: '1000kw',
    label: '1000kW（仅2.0mm）',
    minKw: 881,
    maxKw: 9999,
    dimStandard: '5610*2440*3000',
    fuelStandardL: 1070,
    dimExport: '5610*2440*3000',
    fuelExportL: 1070,
    noForklift: true,
    canopy: {
      '2': { standard: 25380, export: 26784 },
    },
    trailer: {
      tierLabel: '1000kW',
      rainproofCny: 11880,
      rainproofCtrlBoxCny: 0,
      trailerOnlyCny: 25380,
      trailerRainproofCny: 37260,
      trailerSilentCny: 46440,
    },
  },
];

export function getEnclosureTier(tierId?: string): EnclosureTierRow {
  return ENCLOSURE_TIERS.find((t) => t.id === tierId) || ENCLOSURE_TIERS[0];
}

export function getAvailableThicknesses(tier: EnclosureTierRow): CanopyThickness[] {
  return (['1', '1.2', '1.5', '2'] as CanopyThickness[]).filter((th) => Boolean(tier.canopy[th]));
}

export function getAvailableStyles(tier: EnclosureTierRow, thickness: CanopyThickness): CanopyStyle[] {
  const row = tier.canopy[thickness];
  if (!row) return ['standard'];
  const list: CanopyStyle[] = [];
  if (row.standard) list.push('standard');
  if (row.forklift && !tier.noForklift) list.push('forklift');
  if (row.export) list.push('export');
  return list.length > 0 ? list : ['standard'];
}

export function getDefaultThicknessForTier(tier: EnclosureTierRow): CanopyThickness {
  // User requirement: default to 1.5mm whenever silent canopy is selected; fall back to 2.0mm for 800kW/1000kW
  if (tier.canopy['1.5']) return '1.5';
  if (tier.canopy['2']) return '2';
  const avail = getAvailableThicknesses(tier);
  return avail[0] || '1.5';
}

export function detectPowerTierFromText(input: {
  sku?: string;
  power_kw?: string;
  name_cn?: string;
  name_en?: string;
  power_tier?: string;
}): string {
  const sku = String(input.sku || '').toUpperCase();
  const nameCn = String(input.name_cn || '');
  const powerKw = String(input.power_kw || '');
  const nameEn = String(input.name_en || '');

  // Check nominal kW from SKU (e.g. CUM-100KW, LT-50KW-L, WC-300KW) or "标称XXXkW"
  let kw = 0;
  const skuM = sku.match(/(\d+(?:\.\d+)?)\s*KW/i);
  const nomM = powerKw.match(/标称\s*(\d+(?:\.\d+)?)\s*KW/i);
  const cnM = nameCn.match(/(\d+(?:\.\d+)?)\s*KW/i);
  const enM = nameEn.match(/(\d+(?:\.\d+)?)\s*KW/i);
  const rawM = powerKw.match(/(\d+(?:\.\d+)?)/);

  if (skuM) kw = Number(skuM[1]);
  else if (nomM) kw = Number(nomM[1]);
  else if (cnM) kw = Number(cnM[1]);
  else if (enM) kw = Number(enM[1]);
  else if (rawM) kw = Number(rawM[1]);

  if (!kw || kw <= 0) return '30-50kw';

  // Distinguish "大50kW" (50kW full-power / heavy frame / 60-75kW) from standard 30-50kW
  const isFullPower50 =
    kw === 50 &&
    (sku.includes('-L') ||
      sku.includes('-FP') ||
      input.power_tier === 'prime_100' ||
      /足功率|加强|大50/i.test(nameCn + powerKw));
  if (isFullPower50) return 'big50kw';

  for (const t of ENCLOSURE_TIERS) {
    if (kw >= t.minKw && kw <= t.maxKw) return t.id;
  }
  return kw > 880 ? '1000kw' : '30-50kw';
}

export function parseDimToCbm(dimMm?: string): number {
  const parts = String(dimMm || '')
    .split(/[xX*×]/)
    .map((s) => Number(s.trim()));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n > 0)) {
    return Number(((parts[0] * parts[1] * parts[2]) / 1e9).toFixed(3));
  }
  return 0;
}

export function normalizeEnclosureConfig(
  cfg: Partial<ItemEnclosureConfig>,
  prevEnclosure?: EnclosureType
): ItemEnclosureConfig {
  const tier = getEnclosureTier(cfg.power_tier);
  const enclosure: EnclosureType = cfg.enclosure || 'open';

  let thickness: CanopyThickness = (cfg.thickness as CanopyThickness) || getDefaultThicknessForTier(tier);
  // Whenever switching INTO silent canopy, default to 1.5mm (or 2.0mm if 1.5mm unsupported on 800/1000kW)
  if (enclosure === 'silent' && prevEnclosure && prevEnclosure !== 'silent') {
    thickness = getDefaultThicknessForTier(tier);
  }
  if (!tier.canopy[thickness]) {
    thickness = getDefaultThicknessForTier(tier);
  }

  let canopyStyle: CanopyStyle = (cfg.canopy_style as CanopyStyle) || 'standard';
  const availStyles = getAvailableStyles(tier, thickness);
  if (!availStyles.includes(canopyStyle)) {
    canopyStyle = availStyles[0] || 'standard';
  }

  const rainproofCtrlBox = tier.trailer.rainproofCtrlBoxCny > 0 ? Boolean(cfg.rainproof_ctrl_box) : false;

  return {
    power_tier: tier.id,
    enclosure,
    thickness,
    canopy_style: canopyStyle,
    trailer: Boolean(cfg.trailer),
    rainproof_ctrl_box: rainproofCtrlBox,
    default_alternator_id: cfg.default_alternator_id || 'weineng',
    alternator_brand_id: cfg.alternator_brand_id || cfg.default_alternator_id || 'weineng',
    alternator_suffix: cfg.alternator_suffix || '',
    alternator_manual_delta_cny: Number(cfg.alternator_manual_delta_cny ?? 0),
    alternator_cost_cny: Number(cfg.alternator_cost_cny ?? 0),
    alternator_unit_price: Number(cfg.alternator_unit_price ?? 0),
    base_unit_price: Number(cfg.base_unit_price ?? 0),
    base_cost_cny: Number(cfg.base_cost_cny ?? 0),
    base_cbm_unit: Number(cfg.base_cbm_unit ?? 0),
    base_packing_type: cfg.base_packing_type || 'Plywood Case',
    addon_cost_cny: Number(cfg.addon_cost_cny ?? 0),
    addon_unit_price: Number(cfg.addon_unit_price ?? 0),
    fx_rate_used: Number(cfg.fx_rate_used ?? 7.25),
    markup_pct: Number(cfg.markup_pct ?? 18),
  };
}

export interface ComputedEnclosureResult {
  config: ItemEnclosureConfig;
  tier: EnclosureTierRow;
  addonCostCny: number;
  addonUnitPrice: number;
  canopyDimMm: string;
  fuelTankL: number;
  suggestedCbm: number;
  packingType: string;
  specLineEn: string;
  summaryCn: string;
  noteCn: string;
}

export function calcEnclosurePricing(
  rawCfg: Partial<ItemEnclosureConfig>,
  opts: { currency: string; fxRate: number; markupPct?: number },
  prevEnclosure?: EnclosureType
): ComputedEnclosureResult {
  const cfg = normalizeEnclosureConfig(rawCfg, prevEnclosure);
  const tier = getEnclosureTier(cfg.power_tier);
  const markupPct = Number(opts.markupPct ?? cfg.markup_pct ?? 18);
  const fxRate = Number(opts.fxRate > 0 ? opts.fxRate : cfg.fx_rate_used || 7.25);
  const currency = String(opts.currency || 'USD').toUpperCase();

  let addonCostCny = 0;
  let canopyDimMm = '';
  let fuelTankL = 0;
  let suggestedCbm = cfg.base_cbm_unit;
  let packingType = cfg.base_packing_type || 'Plywood Case';
  let specLineEn = '';
  let summaryCn = '开架式（标配）';
  let noteCn = '';

  const isExportStyle = cfg.canopy_style === 'export';
  const styleMeta = CANOPY_STYLE_OPTIONS.find((s) => s.value === cfg.canopy_style) || CANOPY_STYLE_OPTIONS[0];

  if (cfg.enclosure === 'open') {
    if (cfg.trailer) {
      addonCostCny = tier.trailer.trailerOnlyCny;
      packingType = 'Mobile Trailer (Open Type)';
      suggestedCbm = cfg.base_cbm_unit > 0 ? Number((cfg.base_cbm_unit * 1.25).toFixed(2)) : 0;
      specLineEn = `Enclosure: Open Type with Mobile Trailer Chassis (${tier.label} Frame)`;
      summaryCn = '开架 + 移动拖车';
    }
  } else if (cfg.enclosure === 'rainproof') {
    const ctrlExtra = cfg.rainproof_ctrl_box ? tier.trailer.rainproofCtrlBoxCny : 0;
    if (cfg.trailer) {
      addonCostCny = tier.trailer.trailerRainproofCny + ctrlExtra;
      packingType = 'Mobile Trailer + Rainproof Canopy';
      suggestedCbm = cfg.base_cbm_unit > 0 ? Number((cfg.base_cbm_unit * 1.25).toFixed(2)) : 0;
      specLineEn = `Enclosure: Mobile Trailer + Rainproof Canopy${ctrlExtra > 0 ? ' + External Control Box' : ''}`;
      summaryCn = `拖车 + 防雨罩${ctrlExtra > 0 ? ' + 控制箱' : ''}`;
    } else {
      addonCostCny = tier.trailer.rainproofCny + ctrlExtra;
      packingType = 'Rainproof Canopy';
      suggestedCbm = cfg.base_cbm_unit > 0 ? Number((cfg.base_cbm_unit * 1.08).toFixed(2)) : 0;
      specLineEn = `Enclosure: Rainproof Canopy (No Base Fuel Tank)${ctrlExtra > 0 ? ' + External Control Box' : ''}`;
      summaryCn = `单防雨罩${ctrlExtra > 0 ? ' + 控制箱' : ''}`;
    }
    if (tier.trailer.rainproofCtrlBoxCny === 0) {
      noteCn = '400kW 及以上防雨罩为静音式集成结构，无需另加控制箱';
    }
  } else if (cfg.enclosure === 'silent') {
    const thPrices = tier.canopy[cfg.thickness] || {};
    const selectedCanopyCny = Number(thPrices[cfg.canopy_style] || thPrices.standard || 0);
    const defaultTh = getDefaultThicknessForTier(tier);
    const defaultCanopyCny = Number(tier.canopy[defaultTh]?.standard || selectedCanopyCny);

    canopyDimMm = (isExportStyle && tier.dimExport) ? tier.dimExport : tier.dimStandard;
    fuelTankL = (isExportStyle && tier.fuelExportL) ? tier.fuelExportL : tier.fuelStandardL;
    const canopyCbm = parseDimToCbm(canopyDimMm);

    if (cfg.trailer) {
      // Base trailer-silent bundle price from Table 2 + thickness/style upgrade delta from Table 1
      const deltaCny = selectedCanopyCny - defaultCanopyCny;
      addonCostCny = Math.max(0, tier.trailer.trailerSilentCny + deltaCny);
      packingType = `Mobile Trailer + Silent Canopy (${cfg.thickness}mm)`;
      suggestedCbm = canopyCbm > 0 ? Number((canopyCbm * 1.18).toFixed(2)) : cfg.base_cbm_unit;
      specLineEn = `Enclosure: Mobile Trailer + Silent Canopy (${cfg.thickness}mm Steel, ${styleMeta.en}, ${canopyDimMm}mm, ${fuelTankL}L Tank)`;
      summaryCn = `拖车 + 静音箱 ${cfg.thickness}mm（${styleMeta.label.split('（')[0]}）`;
      if (deltaCny !== 0) {
        noteCn = `按拖车静音箱套价 ¥${tier.trailer.trailerSilentCny.toLocaleString()} ${deltaCny > 0 ? '+' : ''}${deltaCny}（板厚/样式差价）核算`;
      }
    } else {
      addonCostCny = selectedCanopyCny;
      packingType = isExportStyle
        ? `Export Silent Canopy (${cfg.thickness}mm)`
        : `Silent Canopy (${cfg.thickness}mm)`;
      suggestedCbm = canopyCbm > 0 ? canopyCbm : cfg.base_cbm_unit;
      specLineEn = `Enclosure: ${isExportStyle ? 'Export ' : ''}Silent Canopy (${cfg.thickness}mm Steel, ${styleMeta.en}, ${canopyDimMm}mm, ${fuelTankL}L Base Tank)`;
      summaryCn = `静音箱 ${cfg.thickness}mm · ${styleMeta.label.split('（')[0]}`;
    }
    if (tier.noForklift) {
      noteCn = noteCn ? `${noteCn}；500kW+槽钢底座不做叉车孔` : '500kW及以上槽钢底座不做叉车孔（防变形及影响装柜）';
    }
  }

  const mult = 1 + markupPct / 100;
  let addonUnitPrice = 0;
  if (addonCostCny > 0) {
    if (currency === 'CNY') {
      addonUnitPrice = Math.round(addonCostCny * mult);
    } else {
      addonUnitPrice = Math.round((addonCostCny / fxRate) * mult);
    }
  }

  return {
    config: {
      ...cfg,
      addon_cost_cny: addonCostCny,
      addon_unit_price: addonUnitPrice,
      fx_rate_used: fxRate,
      markup_pct: markupPct,
    },
    tier,
    addonCostCny,
    addonUnitPrice,
    canopyDimMm,
    fuelTankL,
    suggestedCbm,
    packingType,
    specLineEn,
    summaryCn,
    noteCn,
  };
}

export function applyEnclosureToSpecs(specs: string, enclosureLineEn: string): string {
  const cleaned = String(specs || '')
    .split('\n')
    .filter((ln) => !/^Enclosure:\s*/i.test(ln.trim()))
    .join('\n')
    .trim();
  if (!enclosureLineEn) return cleaned;
  return cleaned ? `${cleaned}\n${enclosureLineEn}` : enclosureLineEn;
}

export function parseItemEnclosureConfig(
  item: OrderItem,
  product?: Product | null,
  fxRate = 7.25,
  markupPct = 18
): ItemEnclosureConfig {
  const defaultAltId = detectAlternatorBrandId({
    alternator_brand: product?.alternator_brand,
    category: product?.category,
    sku: item.sku || product?.sku,
    engine_brand: product?.engine_brand,
    name_cn: item.name_cn || product?.name_cn,
    name_en: item.name_en || product?.name_en,
    specs: item.specs || product?.specs,
  });
  const altSuffix = extractAlternatorSuffix(product?.alternator_brand || item.specs);

  if (item.config_json) {
    try {
      const parsed = JSON.parse(item.config_json);
      if (parsed && typeof parsed === 'object') {
        return normalizeEnclosureConfig({
          default_alternator_id: parsed.default_alternator_id || defaultAltId,
          alternator_brand_id: parsed.alternator_brand_id || parsed.default_alternator_id || defaultAltId,
          alternator_suffix: parsed.alternator_suffix ?? altSuffix,
          ...parsed,
        });
      }
    } catch {
      // ignore malformed JSON
    }
  }
  const tierId = detectPowerTierFromText({
    sku: item.sku || product?.sku,
    power_kw: product?.power_kw,
    name_cn: item.name_cn || product?.name_cn,
    name_en: item.name_en || product?.name_en,
    power_tier: product?.power_tier,
  });
  return normalizeEnclosureConfig({
    power_tier: tierId,
    enclosure: 'open',
    thickness: getDefaultThicknessForTier(getEnclosureTier(tierId)),
    canopy_style: 'standard',
    trailer: false,
    rainproof_ctrl_box: false,
    default_alternator_id: defaultAltId,
    alternator_brand_id: defaultAltId,
    alternator_suffix: altSuffix,
    alternator_manual_delta_cny: 0,
    alternator_cost_cny: 0,
    alternator_unit_price: 0,
    base_unit_price: Number(item.unit_price || 0),
    base_cost_cny: Number(item.cost_cny ?? product?.cost_cny ?? 0),
    base_cbm_unit: Number(item.cbm_unit || product?.cbm || 0),
    base_packing_type: item.packing_type || product?.packing_type || 'Plywood Case',
    addon_cost_cny: 0,
    addon_unit_price: 0,
    fx_rate_used: fxRate,
    markup_pct: markupPct,
  });
}
