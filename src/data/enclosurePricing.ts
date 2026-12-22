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

export interface CanopyPhysicalSpec {
  dimOverall: string; // 整体尺寸（空，含防撞柱/吊环，海运装柜以此为准）
  dimNet: string; // 净尺寸（壳体加底盘）
  dimInner?: string; // 内装机尺寸（包含烟管）
  bumperNote: string; // 门防撞柱余量，如 "宽度+40"
  liftingHookNote: string; // 壳体吊环余量，如 "无吊环" / "高度+50" / "高度+100"
  stdThicknessLabel: string; // 资料表常规板厚，如 "1.0" / "1.2" / "1.5" / "2.0"
  weightKg: number; // 箱体自重 (kg)
  weightEstimated?: boolean;
  exportDimOverall?: string; // 出口型整体外廓尺寸
  exportDimNet?: string; // 出口型净尺寸
  exportDimInner?: string;
  exportWeightKg?: number;
  oilRefL?: number; // 资料表参考油量（仅作对照，对外以 2026.11.1 价目表为准）
}

export interface RainproofSpecRow {
  model: string;
  dimOverall: string; // 整体尺寸（空，含导水槽/门把手/吊环）
  dimNet: string; // 净尺寸（壳体不含底盘）
  gutterNote: string; // 导水槽
  handleNote: string; // 门把手/宽余量
  liftingHookNote: string; // 壳体吊环
  thicknessMm: string; // 箱体板厚
  weightKg: number; // 单防雨罩自重 (kg)
  weightWithCtrlBoxKg?: number; // 含配套控制箱自重 (kg)
  customNote?: string;
}

export interface TrailerSpecRow {
  model: string;
  dimOverall: string; // 整体尺寸（空）不含拖杆
  frameDim: string; // 框架尺寸不含拖杆
  bumperNote: string; // 吊装防撞柱
  weightKg?: number; // 拖车自重 (kg)，400kW 厂表为空
  estimatedWeightKg?: number; // 若厂表为空的保守估算值
  fuelL?: number; // 油量 (L)
  customNote?: string;
}

export interface SilentTrailerSpecRow {
  model: string;
  dimOverall: string; // 整体尺寸（空）不含拖杆
  dimNet: string; // 净尺寸（箱体）不含拖杆
  pillarNote: string; // 吊装柱
  liftingHookNote: string; // 壳体吊环
  towBarMm: number; // 可拆卸拖杆长度 (mm)
  fuelL?: number; // 油量 (L)
  customNote?: string;
}

export interface SpecialSilentCanopyRow {
  model: string;
  dimOverall: string;
  dimNet: string;
  dimInner: string;
  bumperNote: string;
  liftingHookNote: string;
  thicknessMm: string;
  weightKg: number;
  fuelL: number;
  remark: string;
}

export interface EnclosureTierRow {
  id: string;
  label: string;
  minKw: number;
  maxKw: number;
  // 2026.11.1 价格表主尺寸与油箱（含出口型）
  dimStandard: string; // mm L*W*H (2026.11.1 价目表尺寸)
  fuelStandardL: number;
  dimExport?: string;
  fuelExportL?: number;
  noForklift?: boolean; // 500kW+ 槽钢底座不做叉车孔
  // 拖车静音箱整套含税价对应的基准板厚（≤150kW 为 1.2mm，200-500kW 为 1.5mm，800-1000kW 为 2.0mm）
  trailerSilentBaseThickness: CanopyThickness;
  // 常规静音箱类产品资料（整体外廓 / 净尺寸 / 内装机 / 自重 / 余量）
  canopySpec: CanopyPhysicalSpec;
  rainproofSpec: RainproofSpecRow;
  trailerSpec: TrailerSpecRow;
  silentTrailerSpec: SilentTrailerSpecRow;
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

export const ENCLOSURE_PRICE_VERSION = '2026.11.1 含税价 + 常规箱体资料表';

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

// 图 1《常规静音箱类产品资料》中 4 款专用/特殊静音箱规格（供查表参考）
export const SPECIAL_SILENT_CANOPIES: SpecialSilentCanopyRow[] = [
  {
    model: '30kw瑞动力',
    dimOverall: '1450*890*1250',
    dimNet: '1450*850*1200',
    dimInner: '1350*720*950',
    bumperNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.2',
    weightKg: 210,
    fuelL: 42,
    remark: '瑞动力紧凑型专用静音箱',
  },
  {
    model: '30kw瑞动力含消音器',
    dimOverall: '2000*890*1250',
    dimNet: '2000*880*1200',
    dimInner: '1600*720*1150',
    bumperNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.2',
    weightKg: 265,
    fuelL: 42,
    remark: '瑞动力加长含内置消音器款',
  },
  {
    model: '30kw瑞动力-1',
    dimOverall: '1750*890*1450',
    dimNet: '1750*850*1400',
    dimInner: '1650*720*1150',
    bumperNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.2',
    weightKg: 237,
    fuelL: 42,
    remark: '瑞动力加高款静音箱',
  },
  {
    model: '50kw-2',
    dimOverall: '1900*980*1520',
    dimNet: '1900*940*1470',
    dimInner: '1630*720*1200',
    bumperNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.5',
    weightKg: 320,
    fuelL: 130,
    remark: '短身加高 50kW-2 专用静音箱（1.5mm）',
  },
];

// 图 1 防雨罩标准资料表（去重展示用）
export const RAINPROOF_SPECS_TABLE: RainproofSpecRow[] = [
  {
    model: '50kw (30–大50kW)',
    dimOverall: '2050*980*1180',
    dimNet: '2000*900*1130',
    gutterNote: '长度+50',
    handleNote: '宽度+80',
    liftingHookNote: '高度+50',
    thicknessMm: '1.0',
    weightKg: 136,
    weightWithCtrlBoxKg: 145,
  },
  {
    model: '100kw (75–150kW)',
    dimOverall: '2750*1180*1335',
    dimNet: '2700*1100*1285',
    gutterNote: '长度+50',
    handleNote: '宽度+80',
    liftingHookNote: '高度+50',
    thicknessMm: '1.2',
    weightKg: 155,
    weightWithCtrlBoxKg: 170,
  },
  {
    model: '200–300kw (180–300kW)',
    dimOverall: '3250*1280*1550',
    dimNet: '3200*1200*1500',
    gutterNote: '长度+50',
    handleNote: '宽度+80',
    liftingHookNote: '高度+50',
    thicknessMm: '1.5',
    weightKg: 255,
    weightWithCtrlBoxKg: 270,
  },
  {
    model: '400kw (350–400kW)',
    dimOverall: '3600*1440*1950',
    dimNet: '3600*1400*1900',
    gutterNote: '—',
    handleNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.5',
    weightKg: 425,
  },
  {
    model: '500kw',
    dimOverall: '4150*1940*2150',
    dimNet: '4150*1900*2100',
    gutterNote: '—',
    handleNote: '宽度+40',
    liftingHookNote: '高度+50',
    thicknessMm: '1.5',
    weightKg: 600,
  },
  {
    model: '1000kw (800–1000kW)',
    dimOverall: '5600*2440*2600',
    dimNet: '5600*2400*2500',
    gutterNote: '—',
    handleNote: '宽度+40',
    liftingHookNote: '高度+100',
    thicknessMm: '2.0',
    weightKg: 1750,
    customNote: '一般根据机型定制尺寸',
  },
];

// 图 1 拖车标准资料表（去重展示用）
export const TRAILER_SPECS_TABLE: TrailerSpecRow[] = [
  {
    model: '30–50kw (含大50kW)',
    dimOverall: '2100*1400*800',
    frameDim: '2000*1400*800',
    bumperNote: '长度+100',
    weightKg: 295,
    fuelL: 60,
  },
  {
    model: '75–150kw',
    dimOverall: '2800*1600*900',
    frameDim: '2700*1600*900',
    bumperNote: '长度+100',
    weightKg: 320,
    fuelL: 60,
  },
  {
    model: '200–300kw',
    dimOverall: '3300*1700*950',
    frameDim: '3200*1700*950',
    bumperNote: '长度+100',
    weightKg: 408,
    fuelL: 200,
  },
  {
    model: '400kw (350–400kW)',
    dimOverall: '3750*1860*1000',
    frameDim: '3600*1860*1000',
    bumperNote: '长度+150',
    estimatedWeightKg: 750,
    fuelL: 200,
  },
  {
    model: '500kw',
    dimOverall: '4350*2380*1100',
    frameDim: '4150*2380*1100',
    bumperNote: '长度+200',
    weightKg: 1200,
    fuelL: 400,
  },
  {
    model: '1000kw (800–1000kW)',
    dimOverall: '5000*2400*1150',
    frameDim: '4700*2400*1150',
    bumperNote: '长度+200',
    weightKg: 2000,
    customNote: '一般根据机型定制尺寸',
  },
];

// 图 1 静音拖车标准资料表（去重展示用）
export const SILENT_TRAILER_SPECS_TABLE: SilentTrailerSpecRow[] = [
  {
    model: '50kw (30–大50kW)',
    dimOverall: '2550*1500*2170',
    dimNet: '2450*1500*2120',
    pillarNote: '长度+100',
    liftingHookNote: '高度+50',
    towBarMm: 1200,
    fuelL: 130,
  },
  {
    model: '120kw (75–120kW)',
    dimOverall: '3050*1700*2390',
    dimNet: '2950*1700*2340',
    pillarNote: '长度+100',
    liftingHookNote: '高度+50',
    towBarMm: 1200,
    fuelL: 145,
  },
  {
    model: '150kw',
    dimOverall: '3250*1700*2390',
    dimNet: '3150*1700*2340',
    pillarNote: '长度+100',
    liftingHookNote: '高度+50',
    towBarMm: 1200,
    fuelL: 160,
  },
  {
    model: '200kw (180–200kW)',
    dimOverall: '3700*1700*2800',
    dimNet: '3700*1700*2750',
    pillarNote: '—',
    liftingHookNote: '高度+50',
    towBarMm: 1250,
    fuelL: 280,
  },
  {
    model: '300kw',
    dimOverall: '3980*1800*2800',
    dimNet: '3980*1800*2750',
    pillarNote: '—',
    liftingHookNote: '高度+50',
    towBarMm: 1250,
    fuelL: 340,
  },
  {
    model: '400kw (350–400kW)',
    dimOverall: '4450*1860*2950',
    dimNet: '4300*1860*2900',
    pillarNote: '长度+150',
    liftingHookNote: '高度+50',
    towBarMm: 1250,
    fuelL: 340,
  },
  {
    model: '500kw',
    dimOverall: '5050*2400*3300',
    dimNet: '4850*2400*3250',
    pillarNote: '长度+200',
    liftingHookNote: '高度+50',
    towBarMm: 1300,
    fuelL: 400,
  },
  {
    model: '1000kw (800–1000kW)',
    dimOverall: '5800*2400*3900',
    dimNet: '5600*2400*3800',
    pillarNote: '长度+200',
    liftingHookNote: '高度+100',
    towBarMm: 1300,
    customNote: '一般根据机型定制尺寸',
  },
];

// 2026.11.1 常规+出口静音箱 & 防雨罩拖车 含税价格表（CNY）+ 常规静音箱类产品资料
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
    trailerSilentBaseThickness: '1.2',
    canopySpec: {
      dimOverall: '2200*980*1290',
      dimNet: '2200*940*1290',
      dimInner: '1750*810*1050',
      bumperNote: '宽度+40',
      liftingHookNote: '无吊环',
      stdThicknessLabel: '1.0 / 出口1.2',
      weightKg: 225,
      exportDimOverall: '2200*980*1240',
      exportDimNet: '2200*940*1240',
      exportDimInner: '1750*810*1000',
      exportWeightKg: 250,
      oilRefL: 85,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[0],
    trailerSpec: TRAILER_SPECS_TABLE[0],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[0],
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
    label: '大50kW（50足功率/60kW）',
    minKw: 51,
    maxKw: 74,
    dimStandard: '2380*1040*1470',
    fuelStandardL: 100,
    dimExport: '2380*1040*1530',
    fuelExportL: 100,
    trailerSilentBaseThickness: '1.2',
    canopySpec: {
      dimOverall: '2450*1040*1520',
      dimNet: '2450*1000*1470',
      dimInner: '1950*870*1230',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.0+1.2',
      weightKg: 321,
      exportDimOverall: '2380*1040*1580',
      exportDimNet: '2380*1040*1530',
      exportWeightKg: 335,
      oilRefL: 130,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[0],
    trailerSpec: TRAILER_SPECS_TABLE[0],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[0],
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
    label: '90kW（75–100kW标配）',
    minKw: 75,
    maxKw: 100,
    dimStandard: '2800*1140*1600',
    fuelStandardL: 120,
    trailerSilentBaseThickness: '1.2',
    canopySpec: {
      dimOverall: '2800*1140*1650',
      dimNet: '2800*1100*1600',
      dimInner: '2300*970*1370',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.2',
      weightKg: 400,
      weightEstimated: true,
      oilRefL: 120,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[1],
    trailerSpec: TRAILER_SPECS_TABLE[1],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[1],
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
    label: '120kW（100足功率–125kW）',
    minKw: 101,
    maxKw: 125,
    dimStandard: '2950*1140*1600',
    fuelStandardL: 140,
    dimExport: '2950*1140*1600',
    fuelExportL: 140,
    trailerSilentBaseThickness: '1.2',
    canopySpec: {
      dimOverall: '2950*1140*1650',
      dimNet: '2950*1100*1600',
      dimInner: '2450*970*1370',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.2',
      weightKg: 420,
      oilRefL: 145,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[1],
    trailerSpec: TRAILER_SPECS_TABLE[1],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[1],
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
    trailerSilentBaseThickness: '1.2',
    canopySpec: {
      dimOverall: '3050*1240*1650',
      dimNet: '3050*1200*1600',
      dimInner: '2550*1070*1370',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.2',
      weightKg: 443,
      oilRefL: 160,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[1],
    trailerSpec: TRAILER_SPECS_TABLE[1],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[2],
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
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '3500*1240*1860',
      dimNet: '3500*1200*1810',
      dimInner: '2850*1060*1500',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 760,
      weightEstimated: true,
      oilRefL: 240,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[2],
    trailerSpec: TRAILER_SPECS_TABLE[2],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[3],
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
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '3700*1240*1960',
      dimNet: '3700*1200*1910',
      dimInner: '3040*1060*1600',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 830,
      exportDimOverall: '3700*1240*2000',
      exportDimNet: '3700*1200*1950',
      oilRefL: 280,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[2],
    trailerSpec: TRAILER_SPECS_TABLE[2],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[3],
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
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '3980*1340*1960',
      dimNet: '3980*1300*1910',
      dimInner: '3200*1160*1600',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 900,
      exportDimOverall: '3980*1340*2000',
      exportDimNet: '3980*1300*1950',
      oilRefL: 340,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[2],
    trailerSpec: TRAILER_SPECS_TABLE[2],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[4],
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
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '4000*1440*2200',
      dimNet: '4000*1400*2150',
      dimInner: '3300*1260*1800',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 1080,
      weightEstimated: true,
      oilRefL: 360,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[3],
    trailerSpec: TRAILER_SPECS_TABLE[3],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[5],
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
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '4300*1540*2260',
      dimNet: '4300*1500*2210',
      dimInner: '3450*1320*1860',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 1200,
      oilRefL: 385,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[3],
    trailerSpec: TRAILER_SPECS_TABLE[3],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[5],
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
    label: '500kW（450–600kW标配）',
    minKw: 431,
    maxKw: 650,
    dimStandard: '4850*1940*2465',
    fuelStandardL: 700,
    dimExport: '4900*2040*2500',
    fuelExportL: 700,
    noForklift: true,
    trailerSilentBaseThickness: '1.5',
    canopySpec: {
      dimOverall: '4850*1940*2465',
      dimNet: '4850*1900*2405',
      dimInner: '3750*1760*2070',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      stdThicknessLabel: '1.5',
      weightKg: 1500,
      exportDimOverall: '4900*2040*2500',
      exportDimNet: '4900*2000*2450',
      oilRefL: 700,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[4],
    trailerSpec: TRAILER_SPECS_TABLE[4],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[6],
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
    trailerSilentBaseThickness: '2',
    canopySpec: {
      dimOverall: '5310*2240*2650',
      dimNet: '5310*2200*2570',
      dimInner: '4050*2050*2220',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+100',
      stdThicknessLabel: '2.0',
      weightKg: 2540,
      oilRefL: 720,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[5],
    trailerSpec: TRAILER_SPECS_TABLE[5],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[7],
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
    trailerSilentBaseThickness: '2',
    canopySpec: {
      dimOverall: '5610*2440*3000',
      dimNet: '5610*2400*2900',
      dimInner: '4570*2200*2550',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+100',
      stdThicknessLabel: '2.0',
      weightKg: 2900,
      oilRefL: 1070,
    },
    rainproofSpec: RAINPROOF_SPECS_TABLE[5],
    trailerSpec: TRAILER_SPECS_TABLE[5],
    silentTrailerSpec: SILENT_TRAILER_SPECS_TABLE[7],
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

/**
 * Accurately identify whether a product is 100% full-power (prime_100) vs 80% standard (standard_80).
 * Fixes false positives on standard_80 models whose Chinese names mention "实发足功率40kW" etc.
 */
export function isFullPowerProduct(input: {
  sku?: string;
  power_kw?: string;
  name_cn?: string;
  power_tier?: string;
}): boolean {
  if (input.power_tier === 'prime_100') return true;
  if (input.power_tier === 'standard_80' || input.power_tier === 'portable') return false;
  const sku = String(input.sku || '').toUpperCase();
  if (sku.includes('-FP') || sku.includes('-HD') || sku.endsWith('-L')) return true;
  const txt = `${input.power_kw || ''} ${input.name_cn || ''}`;
  if (/80%标配|标称\s*\d+/i.test(txt)) return false;
  return /100%足功率|加强足功率|大50/i.test(txt);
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

  const isFull = isFullPowerProduct(input);

  // 1) Distinguish "大50kW" (50kW 100% full-power / 62.5kVA) from standard 30-50kW (40kW prime / 50kVA)
  if (kw === 50 && isFull) return 'big50kw';

  // 2) 100kW 100% full-power (125kVA, e.g. PK-100KW) fits 120kW tier (supports export style + larger frame)
  if (kw === 100 && isFull) return '120kw';

  // 3) 600kW 100% full-power (750kVA, e.g. WC-600KW 4350mm long) exceeds 500kW inner length (3750mm) -> 800kW
  if (kw >= 600 && isFull) return '800kw';

  for (const t of ENCLOSURE_TIERS) {
    if (kw >= t.minKw && kw <= t.maxKw) return t.id;
  }
  return kw > 880 ? '1000kw' : '30-50kw';
}

export function parseDimTriplet(dimMm?: string): [number, number, number] | null {
  const parts = String(dimMm || '')
    .split(/[xX*×]/)
    .map((s) => Number(s.trim()));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n > 0)) {
    return [parts[0], parts[1], parts[2]];
  }
  return null;
}

export function parseDimToCbm(dimMm?: string): number {
  const tri = parseDimTriplet(dimMm);
  if (!tri) return 0;
  return Number(((tri[0] * tri[1] * tri[2]) / 1e9).toFixed(3));
}

/**
 * Check standard sea container door clearances (20GP/40GP: W 2340mm, H 2280mm; 40HQ: W 2340mm, H 2585mm).
 */
export function evaluateDimensionContainerWarning(dimMm?: string, isTrailer = false): string {
  const tri = parseDimTriplet(dimMm);
  if (!tri) return '';
  const [, w, h] = tri;
  const warnings: string[] = [];
  if (w > 2340) {
    warnings.push(`宽${w}mm超标柜门宽(2340mm)，需框架柜(FR)`);
  }
  if (h > 2585) {
    warnings.push(
      isTrailer
        ? `高${h}mm超40HQ门高(2585mm)，装柜需拆车轮/开顶柜`
        : `高${h}mm超40HQ门高(2585mm)，需拆吊环或走开顶/框架柜`
    );
  } else if (h > 2280) {
    warnings.push(`高${h}mm超20GP/40GP门高(2280mm)，请订40HQ高柜`);
  }
  return warnings.join('；');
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
    base_nw_unit: cfg.base_nw_unit !== undefined ? Number(cfg.base_nw_unit) : undefined,
    base_gw_unit: cfg.base_gw_unit !== undefined ? Number(cfg.base_gw_unit) : undefined,
    base_packing_type: cfg.base_packing_type || 'Plywood Case',
    addon_cost_cny: Number(cfg.addon_cost_cny ?? 0),
    addon_unit_price: Number(cfg.addon_unit_price ?? 0),
    addon_weight_kg: Number(cfg.addon_weight_kg ?? 0),
    fx_rate_used: Number(cfg.fx_rate_used ?? 6.71),
    markup_pct: Number(cfg.markup_pct ?? 18),
  };
}

export interface ComputedEnclosureResult {
  config: ItemEnclosureConfig;
  tier: EnclosureTierRow;
  addonCostCny: number;
  addonUnitPrice: number;
  addonWeightKg: number;
  weightEstimated: boolean;
  canopyDimMm: string; // 对外/装柜主尺寸（优先整体外廓尺寸）
  canopyDimNetMm: string; // 净尺寸
  canopyDimInnerMm: string; // 内装机尺寸（仅静音箱）
  towBarMm: number; // 静音拖车可拆卸拖杆长度
  fuelTankL: number;
  suggestedCbm: number;
  packingType: string;
  specLineEn: string;
  summaryCn: string;
  noteCn: string;
  containerWarningCn: string;
}

export function calcEnclosurePricing(
  rawCfg: Partial<ItemEnclosureConfig>,
  opts: { currency: string; fxRate: number; markupPct?: number },
  prevEnclosure?: EnclosureType
): ComputedEnclosureResult {
  const cfg = normalizeEnclosureConfig(rawCfg, prevEnclosure);
  const tier = getEnclosureTier(cfg.power_tier);
  const markupPct = Number(opts.markupPct ?? cfg.markup_pct ?? 18);
  const fxRate = Number(opts.fxRate > 0 ? opts.fxRate : cfg.fx_rate_used || 6.71);
  const currency = String(opts.currency || 'USD').toUpperCase();

  let addonCostCny = 0;
  let addonWeightKg = 0;
  let weightEstimated = false;
  let canopyDimMm = '';
  let canopyDimNetMm = '';
  let canopyDimInnerMm = '';
  let towBarMm = 0;
  let fuelTankL = 0;
  let suggestedCbm = cfg.base_cbm_unit;
  let packingType = cfg.base_packing_type || 'Plywood Case';
  let specLineEn = '';
  let summaryCn = '开架式（标配）';
  let noteCn = '';
  let containerWarningCn = '';

  const isExportStyle = cfg.canopy_style === 'export';
  const styleMeta = CANOPY_STYLE_OPTIONS.find((s) => s.value === cfg.canopy_style) || CANOPY_STYLE_OPTIONS[0];
  const trailerWt = tier.trailerSpec.weightKg ?? tier.trailerSpec.estimatedWeightKg ?? 0;
  const trailerWtEst = !tier.trailerSpec.weightKg && Boolean(tier.trailerSpec.estimatedWeightKg);

  if (cfg.enclosure === 'open') {
    if (cfg.trailer) {
      addonCostCny = tier.trailer.trailerOnlyCny;
      addonWeightKg = trailerWt;
      weightEstimated = trailerWtEst;
      canopyDimMm = tier.trailerSpec.dimOverall;
      canopyDimNetMm = tier.trailerSpec.frameDim;
      fuelTankL = tier.trailerSpec.fuelL || 0;
      // Open generator sits on top of trailer chassis: overall height ≈ trailer + genset height, approximate via trailer chassis volume + base genset volume or max envelope
      const chassisCbm = parseDimToCbm(tier.trailerSpec.dimOverall);
      suggestedCbm =
        cfg.base_cbm_unit > 0
          ? Number(Math.max(chassisCbm + cfg.base_cbm_unit * 0.85, cfg.base_cbm_unit * 1.25).toFixed(3))
          : chassisCbm;
      packingType = 'Mobile Trailer (Open Type)';
      specLineEn = `Enclosure: Open Type with Mobile Trailer Chassis (${canopyDimMm}mm excl. tow bar${fuelTankL ? `, ${fuelTankL}L Tank` : ''})`;
      summaryCn = '开架 + 移动拖车';
      if (tier.trailerSpec.customNote) noteCn = tier.trailerSpec.customNote;
    }
  } else if (cfg.enclosure === 'rainproof') {
    const ctrlExtra = cfg.rainproof_ctrl_box ? tier.trailer.rainproofCtrlBoxCny : 0;
    const rp = tier.rainproofSpec;
    const rpWt = cfg.rainproof_ctrl_box && rp.weightWithCtrlBoxKg ? rp.weightWithCtrlBoxKg : rp.weightKg;
    const rpCbm = parseDimToCbm(rp.dimOverall);

    if (cfg.trailer) {
      addonCostCny = tier.trailer.trailerRainproofCny + ctrlExtra;
      addonWeightKg = rpWt + trailerWt;
      weightEstimated = trailerWtEst;
      // Combine trailer footprint (L/W from max of trailer & rainproof) and stacked height (trailer chassis + rainproof shell)
      const tTri = parseDimTriplet(tier.trailerSpec.dimOverall);
      const rTri = parseDimTriplet(rp.dimOverall);
      if (tTri && rTri) {
        const L = Math.max(tTri[0], rTri[0]);
        const W = Math.max(tTri[1], rTri[1]);
        const H = tTri[2] + rTri[2];
        canopyDimMm = `${L}*${W}*${H}`;
        suggestedCbm = parseDimToCbm(canopyDimMm);
      } else {
        canopyDimMm = rp.dimOverall;
        suggestedCbm = Math.max(rpCbm, cfg.base_cbm_unit);
      }
      canopyDimNetMm = rp.dimNet;
      fuelTankL = tier.trailerSpec.fuelL || 0;
      packingType = 'Mobile Trailer + Rainproof Canopy';
      specLineEn = `Enclosure: Mobile Trailer + Rainproof Canopy (${rp.thicknessMm}mm Steel${ctrlExtra > 0 ? ', External Control Box' : ''}, approx. ${canopyDimMm}mm excl. tow bar${fuelTankL ? `, ${fuelTankL}L Tank` : ''})`;
      summaryCn = `拖车 + 防雨罩${ctrlExtra > 0 ? ' + 控制箱' : ''}`;
      containerWarningCn = evaluateDimensionContainerWarning(canopyDimMm, true);
    } else {
      addonCostCny = tier.trailer.rainproofCny + ctrlExtra;
      addonWeightKg = rpWt;
      canopyDimMm = rp.dimOverall;
      canopyDimNetMm = rp.dimNet;
      // Rainproof shell excludes base frame; take larger of shell overall CBM or bare unit CBM * 1.05
      suggestedCbm = Number(Math.max(rpCbm, cfg.base_cbm_unit * 1.05).toFixed(3));
      packingType = 'Rainproof Canopy';
      specLineEn = `Enclosure: Rainproof Canopy (${rp.thicknessMm}mm Steel, No Base Tank, Shell ${canopyDimMm}mm${ctrlExtra > 0 ? ' + External Control Box' : ''})`;
      summaryCn = `单防雨罩${ctrlExtra > 0 ? ' + 控制箱' : ''}`;
      containerWarningCn = evaluateDimensionContainerWarning(canopyDimMm, false);
    }
    if (tier.trailer.rainproofCtrlBoxCny === 0) {
      noteCn = '400kW 及以上防雨罩为静音式集成结构，无需另加控制箱';
    }
    if (rp.customNote) {
      noteCn = noteCn ? `${noteCn}；${rp.customNote}` : rp.customNote;
    }
  } else if (cfg.enclosure === 'silent') {
    const thPrices = tier.canopy[cfg.thickness] || {};
    const selectedCanopyCny = Number(thPrices[cfg.canopy_style] || thPrices.standard || 0);
    // CRITICAL FIX: Use tier.trailerSilentBaseThickness (1.2mm for ≤150kW, 1.5mm for 180–500kW, 2.0mm for 800–1000kW)
    // as the true factory bundle thickness baseline from Table 2 (2026.11.1 防雨罩拖车含税价)!
    const bundleBaseTh = tier.trailerSilentBaseThickness;
    const bundleBaseCanopyCny = Number(
      tier.canopy[bundleBaseTh]?.standard || tier.canopy[getDefaultThicknessForTier(tier)]?.standard || selectedCanopyCny
    );

    const cs = tier.canopySpec;
    const canopyOverall = isExportStyle && cs.exportDimOverall ? cs.exportDimOverall : cs.dimOverall;
    const canopyNet = isExportStyle && cs.exportDimNet ? cs.exportDimNet : cs.dimNet;
    const canopyWt = isExportStyle && cs.exportWeightKg ? cs.exportWeightKg : cs.weightKg;
    canopyDimInnerMm = (isExportStyle && cs.exportDimInner) ? cs.exportDimInner : (cs.dimInner || '');

    if (cfg.trailer) {
      const st = tier.silentTrailerSpec;
      const deltaCny = selectedCanopyCny - bundleBaseCanopyCny;
      addonCostCny = Math.max(0, tier.trailer.trailerSilentCny + deltaCny);
      // Silent trailer replaces canopy base with trailer chassis; conservative shipping weight = canopy + trailer * 0.85
      addonWeightKg = Math.round(canopyWt + trailerWt * 0.85);
      weightEstimated = true;
      canopyDimMm = st.dimOverall;
      canopyDimNetMm = st.dimNet;
      towBarMm = st.towBarMm;
      fuelTankL = st.fuelL || ((isExportStyle && tier.fuelExportL) ? tier.fuelExportL : tier.fuelStandardL);
      suggestedCbm = parseDimToCbm(st.dimOverall) || cfg.base_cbm_unit;
      packingType = `Mobile Trailer + Silent Canopy (${cfg.thickness}mm)`;
      specLineEn = `Enclosure: Mobile Trailer + Silent Canopy (${cfg.thickness}mm Steel, ${styleMeta.en}, ${st.dimOverall}mm excl. ${st.towBarMm}mm detachable tow bar, ${fuelTankL}L Tank)`;
      summaryCn = `拖车 + 静音箱 ${cfg.thickness}mm（${styleMeta.label.split('（')[0]}）`;
      if (deltaCny !== 0) {
        noteCn = `按拖车静音箱套价 ¥${tier.trailer.trailerSilentCny.toLocaleString()}(基准${bundleBaseTh}mm) ${deltaCny > 0 ? '+' : ''}¥${deltaCny}（升级${cfg.thickness}mm/${styleMeta.label.split('（')[0]}差价）`;
      } else {
        noteCn = `按拖车静音箱原套价 ¥${tier.trailer.trailerSilentCny.toLocaleString()}（基准${bundleBaseTh}mm常规）`;
      }
      if (st.customNote) noteCn = `${noteCn}；${st.customNote}`;
      containerWarningCn = evaluateDimensionContainerWarning(st.dimOverall, true);
    } else {
      addonCostCny = selectedCanopyCny;
      addonWeightKg = canopyWt;
      weightEstimated = Boolean(cs.weightEstimated);
      canopyDimMm = canopyOverall;
      canopyDimNetMm = canopyNet;
      fuelTankL = (isExportStyle && tier.fuelExportL) ? tier.fuelExportL : tier.fuelStandardL;
      // Use overall dimension (incl. door bumper +40 & lifting hook +50/+100) for accurate sea freight CBM!
      const overallCbm = parseDimToCbm(canopyOverall);
      suggestedCbm = overallCbm > 0 ? overallCbm : parseDimToCbm(tier.dimStandard) || cfg.base_cbm_unit;
      packingType = isExportStyle
        ? `Export Silent Canopy (${cfg.thickness}mm)`
        : `Silent Canopy (${cfg.thickness}mm)`;
      specLineEn = `Enclosure: ${isExportStyle ? 'Export ' : ''}Silent Canopy (${cfg.thickness}mm Steel, ${styleMeta.en}, Overall ${canopyOverall}mm / Net ${canopyNet}mm, ${fuelTankL}L Base Tank)`;
      summaryCn = `静音箱 ${cfg.thickness}mm · ${styleMeta.label.split('（')[0]}`;
      containerWarningCn = evaluateDimensionContainerWarning(canopyOverall, false);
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
      addon_weight_kg: addonWeightKg,
      fx_rate_used: fxRate,
      markup_pct: markupPct,
    },
    tier,
    addonCostCny,
    addonUnitPrice,
    addonWeightKg,
    weightEstimated,
    canopyDimMm,
    canopyDimNetMm,
    canopyDimInnerMm,
    towBarMm,
    fuelTankL,
    suggestedCbm,
    packingType,
    specLineEn,
    summaryCn,
    noteCn,
    containerWarningCn,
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
  fxRate = 6.71,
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
  const fallbackNw = Number(product?.net_weight ?? item.nw_unit ?? 0);
  const fallbackGw = Number(product?.gross_weight ?? item.gw_unit ?? 0);

  if (item.config_json) {
    try {
      const parsed = JSON.parse(item.config_json);
      if (parsed && typeof parsed === 'object') {
        return normalizeEnclosureConfig({
          default_alternator_id: parsed.default_alternator_id || defaultAltId,
          alternator_brand_id: parsed.alternator_brand_id || parsed.default_alternator_id || defaultAltId,
          alternator_suffix: parsed.alternator_suffix ?? altSuffix,
          base_nw_unit: parsed.base_nw_unit !== undefined ? Number(parsed.base_nw_unit) : fallbackNw,
          base_gw_unit: parsed.base_gw_unit !== undefined ? Number(parsed.base_gw_unit) : fallbackGw,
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
    base_nw_unit: fallbackNw,
    base_gw_unit: fallbackGw,
    base_packing_type: item.packing_type || product?.packing_type || 'Plywood Case',
    addon_cost_cny: 0,
    addon_unit_price: 0,
    addon_weight_kg: 0,
    fx_rate_used: fxRate,
    markup_pct: markupPct,
  });
}
