import { db } from './db.js';

interface CatalogRow {
  sku: string;
  name_en: string;
  name_cn: string;
  category: string;
  power_kva: string;
  power_kw: string;
  engine_brand: string;
  alternator_brand: string;
  voltage_freq: string;
  unit: string;
  hs_code: string;
  customs_elements: string;
  packing_type: string;
  dimension_mm: string;
  cbm: number;
  net_weight: number;
  gross_weight: number;
  specs: string;
}

function hsByKva(kva: number): string {
  if (kva <= 75) return '8502110000';
  if (kva <= 375) return '8502120000';
  if (kva <= 2000) return '8502131000';
  return '8502132000';
}

function calcCbm(dim: string): number {
  const parts = dim.split(/[xX*×]/).map((s) => Number(s.trim()));
  if (parts.length === 3 && parts.every((n) => n > 0)) {
    return Number(((parts[0] * parts[1] * parts[2]) / 1e9).toFixed(3));
  }
  return 0;
}

function makeGenset(
  prefix: string,
  seriesCn: string,
  seriesEn: string,
  category: string,
  model: string,
  primeKw: number,
  primeKva: number,
  standbyKw: number,
  standbyKva: number,
  engineModel: string,
  engineKw: number,
  altModel: string,
  dim: string,
  weight: number
): CatalogRow {
  const cleanDim = dim.replace(/\*/g, 'x');
  const sku = `${prefix}-${model}`;
  return {
    sku,
    name_en: `${primeKw}kW/${primeKva}kVA ${seriesEn} Diesel Generator Set (${model})`,
    name_cn: `${primeKw}kW/${primeKva}kVA ${seriesCn}柴油发电机组 (${model})`,
    category,
    power_kva: `${primeKva}kVA`,
    power_kw: `${primeKw}kW`,
    engine_brand: `${seriesEn} ${engineModel} (${engineKw}kW)`,
    alternator_brand: altModel,
    voltage_freq: '400/230V, 50Hz, 3P 4W (60Hz Optional)',
    unit: 'SET',
    hs_code: hsByKva(primeKva),
    customs_elements: `4|3|柴油发电用|${primeKva}kVA|${seriesEn.toUpperCase()}|${model}`,
    packing_type: 'Export Standard Packing',
    dimension_mm: cleanDim,
    cbm: calcCbm(cleanDim),
    net_weight: weight,
    gross_weight: weight,
    specs: `Prime: ${primeKw}kW/${primeKva}kVA, Standby: ${standbyKw}kW/${standbyKva}kVA, Engine: ${seriesEn} ${engineModel} (${engineKw}kW), Alternator: ${altModel}, 50Hz, COSφ=0.8, 400/230V 3P 4W (Open/Silent/Trailer/Container optional)`,
  };
}

const CUMMINS_RAW: [string, number, number, number, number, string, number, string, string, number][] = [
  ['BC-16KW', 16, 20, 18, 22, '4B3.9-G1', 24, 'PI144D', '1800x760x1430', 780],
  ['BC-20KW', 20, 25, 22, 28, '4B3.9-G1', 24, 'PI144E', '1800x760x1430', 800],
  ['BC-22KW', 22, 28, 24, 30, '4B3.9-G1', 24, 'PI144F', '1800x760x1430', 830],
  ['BC-24KW', 24, 30, 26, 33, '4BT3.9-G1/G2', 36, 'PI144G', '1800x760x1430', 846],
  ['BC-28KW', 28, 35, 31, 39, '4BT3.9-G1', 36, 'PI144H', '1800x760x1430', 880],
  ['BC-32KW', 32, 40, 35, 44, '4BT3.9-G1', 36, 'PI144J', '1800x760x1430', 896],
  ['BC-34KW', 34, 43, 37, 47, '4BT3.9-G1', 36, 'PI144K', '1800x760x1430', 906],
  ['BC-40KW', 40, 50, 44, 55, '4BTA3.9-G2', 50, 'UCI224D', '1900x760x1430', 1030],
  ['BC-48KW', 48, 60, 53, 66, '4BTA3.9-G2', 50, 'UCI224E', '1900x760x1430', 1050],
  ['BC-80KW', 80, 100, 88, 110, '6BT5.9-G1', 92, 'UCI274C', '2150x830x1496', 1300],
  ['BC-110KW', 96, 120, 106, 132, '6BTA5.9-G2', 110, 'UCI274D', '2150x830x1496', 1335],
  ['BC-120KW', 112, 140, 123, 154, '6BTAA5.9-G2', 120, 'UCI274E', '2150x830x1496', 1425],
  ['BC-160KW', 160, 200, 176, 220, '6CTAA8.3-G2', 183, 'UCI274H', '2540x945x1550', 1874],
  ['BC-184KW', 184, 230, 202, 253, '6LTAA8.9-G2', 220, 'UCI274J', '2540x945x1550', 2020],
  ['BC-200KW', 200, 250, 220, 275, '6LTAA8.9-G2', 220, 'UCI274K', '2540x945x1550', 2080],
  ['BC-240KW', 240, 300, 264, 330, 'NTA855-G1A', 261, 'HCI444D', '3150x1120x1630', 2970],
  ['BC-260KW', 260, 325, 286, 358, 'NTA855-G1B', 283, 'HCE444ES', '3100x1100x1635', 3198],
  ['BC-280KW', 280, 350, 308, 385, 'NTA855-G2A', 313, 'HCI444E', '3100x1100x1635', 3198],
  ['BC-304KW', 304, 380, 334, 418, 'NTAA855-G7', 343, 'HCI444FS', '3250x1190x1700', 3200],
  ['BC-320KW', 320, 400, 352, 440, 'NTAA855-G7A', 370, 'HCI444F', '3300x1150x1700', 3260],
  ['BC-400KW', 400, 500, 440, 550, 'KTA19-G4', 457, 'HCI544C', '3500x1375x1980', 3950],
  ['BC-450KW', 450, 563, 495, 619, 'KTAA19-G5', 470, 'HCI544D', '3700x1750x2030', 4200],
  ['BC-500KW', 500, 625, 550, 688, 'KTAA19-G6A', 554, 'HCI544FS', '3700x1750x2030', 4200],
  ['BC-600KW', 600, 750, 660, 825, 'KTA38-G2', 664, 'LVI634B', '4490x1630x2430', 7800],
  ['BC-640KW', 640, 800, 704, 880, 'KTA38-G2', 664, 'HCI634G', '4490x1630x2430', 8500],
  ['BC-720KW', 720, 900, 792, 990, 'KTA38-G2A', 813, 'HCI634H', '4490x1630x2430', 8560],
  ['BC-800KW', 800, 1000, 880, 1100, 'KTA38-G5', 880, 'HCI634J', '4510x1850x2500', 9120],
  ['BC-900KW', 900, 1125, 990, 1238, 'KTA38-G9', 990, 'HCI634K', '4850x1850x2500', 9400],
  ['BC-1000KW', 1000, 1250, 1100, 1375, 'KTA50-G3', 1115, 'PI734A', '4950x2080x2560', 10120],
  ['BC-1200KW', 1200, 1500, 1320, 1650, 'KTA50-G8', 1299, 'PI734C', '5400x2195x2560', 10600],
];

const YUCHAI_RAW: [string, number, number, number, number, string, number, string, string, number][] = [
  ['BC-30KW', 30, 37.5, 33, 41.2, 'YC4D60-D21', 40, 'PI144J', '1800x750x1200', 920],
  ['BC-40KW', 40, 50, 44, 55, 'YC4D85Z-D20', 55, 'UCI224D', '1800x750x1200', 950],
  ['BC-50KW', 50, 62.5, 55, 68.75, 'YC4D85Z-D20', 55, 'UCI224E', '1800x700x1200', 980],
  ['BC-60KW', 60, 75, 66, 82.5, 'YCA4100Z-D20', 70, 'UCI224F', '1800x700x1200', 1000],
  ['BC-80KW', 80, 100, 88, 110, 'YC6B135Z-D20', 90, 'UCI274C', '2250x800x1300', 1250],
  ['BC-100KW', 100, 125, 110, 137.5, 'YC6B155L-D21', 103, 'UCI274D', '2300x800x1300', 1500],
  ['BC-120KW', 120, 150, 132, 165, 'YC6B180L-D20', 120, 'UCI274F', '2300x830x1300', 1600],
  ['BC-150KW', 150, 187.5, 165, 206.25, 'YC6A230L-D20', 155, 'UCI274G', '2400x970x1500', 2100],
  ['BC-200KW', 200, 250, 220, 275, 'YC6M350L-D20', 235, 'UCD274K', '3100x1050x1750', 2750],
  ['BC-250KW', 250, 312.5, 275, 343.75, 'YC6MK420L-D20', 281, 'HCI444ES', '3200x1150x1750', 3000],
  ['BC-300KW', 300, 375, 330, 412.5, 'YC6MJ480L-D20', 321, 'HCI444FS', '3200x1200x1750', 3100],
  ['BC-360KW', 360, 450, 396, 495, 'YC6T600L-D22', 401, 'HCI544C', '3400x1500x1970', 3900],
  ['BC-400KW', 400, 500, 440, 550, 'YC6T660L-D20', 485, 'HCI544C', '3500x1500x1970', 4000],
  ['BC-500KW', 500, 625, 550, 687.5, 'YC6TD780L-D20', 572, 'HCI544FS', '3500x1500x1970', 4500],
  ['BC-600KW', 600, 750, 660, 825, 'YC6C1020L-D20', 680, 'LVI634B', '4500x1800x2500', 7500],
  ['BC-640KW', 640, 800, 704, 880, 'YC6C1020L-D20', 680, 'LVI634C', '4500x1800x2500', 7500],
  ['BC-800KW', 800, 1000, 880, 1100, 'YC6C1320L-D20', 880, 'LVI634E', '4800x1900x2500', 7500],
  ['BC-1000KW', 1000, 1250, 1100, 1375, 'YC12VC1680L-D20', 1120, 'LVI634G', '5000x2000x2500', 9800],
  ['BC-1200KW', 1200, 1500, 1320, 1650, 'YC12VC2070L-D20', 1380, 'PI734C', '5300x2080x2500', 10000],
  ['BC-1320KW', 1320, 1650, 1452, 1815, 'YC12VC2270L-D20', 1520, 'PI734D', '5500x2180x2550', 11000],
  ['BC-1500KW', 1500, 1875, 1650, 2062.5, 'YC12VC2510L-D20', 1680, 'PI734E', '5600x2280x2600', 12000],
];

const SHANGCHAI_RAW: [string, number, number, number, number, string, number, string, string, number][] = [
  ['BC-200KW', 200, 250, 220, 275, 'SC9D340D2', 228, 'UCD274K', '2860x1100x1760', 2700],
  ['BC-250KW', 250, 312.5, 275, 343.7, 'G128ZLD11', 308, 'UCI444ES', '2860x1140x1760', 3400],
  ['BC-300KW', 300, 375, 330, 412.5, 'SC12E460D2', 338, 'HCI444FS', '3140x1360x1960', 3850],
  ['BC-360KW', 360, 450, 396, 495, 'SC15G500D2', 373, 'HCI544C', '3420x1600x1900', 4600],
  ['BC-400KW', 400, 500, 440, 550, '12V135BZLD', 445, 'HCI544C', '3420x1600x1900', 4700],
  ['BC-500KW', 500, 625, 550, 688, '12V135BZLD-1', 555, 'HCI544FS', '3510x1650x1960', 5000],
  ['BC-600KW', 600, 750, 660, 825, 'SC33W990D2', 660, 'LVI634B', '3510x1650x1960', 5000],
  ['BC-800KW', 800, 1000, 880, 1100, 'SC33W1150D2', 860, 'LVI634E', '3600x1700x2050', 5200],
];

const PERKINS_RAW: [string, number, number, number, number, string, number, string, string, number][] = [
  ['BC-8KW', 8, 10, 8.8, 11, '403A-11G1', 8, 'PI044E', '1580x810x930', 380],
  ['BC-10KW', 10, 12.5, 11, 13.8, '403A-15G1', 12, 'PI044F', '1580x810x930', 500],
  ['BC-16KW', 16, 20, 18, 22.5, '404A-22G1', 18, 'PI144D', '1580x810x990', 540],
  ['BC-28KW', 28, 35, 30.8, 38.5, '1103A-33G', 28, 'PI144H', '1595x810x1150', 660],
  ['BC-34KW', 34, 42.5, 37.4, 46.8, '1103A-33TG1', 41, 'PI144K', '1595x810x1150', 730],
  ['BC-40KW', 40, 50, 44, 55, '1103A-33TG1', 41, 'UCI224D', '1580x810x1165', 730],
  ['BC-48KW', 48, 60, 52, 65, '1103A-33TG2', 54, 'UCI224E', '1580x810x1166', 780],
  ['BC-58KW', 58, 72.5, 63.8, 80, '1104A-44TG1', 58, 'UCI224F', '1760x810x1165', 780],
  ['BC-68KW', 68, 85, 74.8, 93.5, '1104A-44TG2', 72, 'UCI224G', '1760x810x1165', 800],
  ['BC-80KW', 80, 100, 88, 110, '1104C-44TAG2', 90, 'UCI274C', '2240x960x1315', 1030],
  ['BC-96KW', 96, 120, 105.6, 132, '1106A-70TG1', 119, 'UCI274E', '2240x960x1315', 1030],
  ['BC-112KW', 112, 140, 123.2, 154, '1106A-70TG1', 119, 'UCI274E', '2240x960x1315', 1250],
  ['BC-144KW', 144, 180, 158, 198, '1106A-70TAG3', 157, 'UCI274G', '2345x810x1365', 1300],
  ['BC-160KW', 160, 200, 176, 220, '1106A-70TAG4', 174, 'UCI274H', '2240x960x1590', 1300],
  ['BC-200KW', 200, 250, 220, 275, '1506A-E88TAG3', 228, 'UCD274K', '2430x960x1590', 2170],
  ['BC-240KW', 240, 300, 264, 330, '1506A-E88TAG5', 273, 'UCI44D', '3030x1120x1800', 2500],
  ['BC-300KW', 300, 375, 330, 412.5, '2206C-E13TAG3', 349, 'UCI444F', '3280x1130x1950', 3300],
  ['BC-400KW', 400, 500, 440, 550, '2506C-E15TAG2', 435, 'UCI544C', '3310x1180x1950', 3940],
  ['BC-500KW', 500, 625, 550, 690, '2806A-E18TAG1A', 555, 'HCI544FS', '3380x1500x2100', 4706],
  ['BC-600KW', 600, 750, 660, 825, '4006-23TAG2A', 695, 'LVI1634B', '4450x1750x2350', 4706],
  ['BC-720KW', 720, 900, 792, 990, '4008TAG1A', 767, 'LVI1634D', '4850x1870x2350', 7611],
  ['BC-800KW', 800, 1000, 880, 1100, '4008TAG2A', 899, 'HCI634J', '4760x1995x2330', 7611],
  ['BC-1000KW', 1000, 1250, 1100, 1375, '4012-46TWG2A', 1055, 'PI734A', '4900x1860x2350', 9154],
  ['BC-1200KW', 1200, 1500, 1320, 1650, '4012-46TAG2A', 1267, 'PI734C', '4900x1860x2350', 11580],
  ['BC-1320KW', 1320, 1650, 1452, 1815, '4012-46TAG3A', 1440, 'PI734D', '4900x1860x2350', 11580],
  ['BC-1500KW', 1500, 1875, 1650, 2062, '4016TAG1A', 1537, 'PI734E', '6800x2780x3500', 12000],
  ['BC-1600KW', 1600, 2000, 1760, 2200, '4016TAG2A', 1766, 'PI734F', '6800x2780x3500', 12000],
  ['BC-1800KW', 1800, 2250, 1980, 2475, '4016-61TRG3', 1975, 'PI734G', '8000x3120x4400', 13400],
];

const JICHAI_RAW: [string, number, number, number, number, string, number, string, string, number][] = [
  ['BC-500KW-G6', 500, 625, 550, 687.5, 'G6190ZL', 540, 'HCI544FS', '4300x1600x2900', 8000],
  ['BC-500KW-Z8', 500, 625, 550, 687.5, 'Z8V190D2', 588, 'HCI544FS', '5200x1750x2900', 9500],
  ['BC-640KW', 640, 800, 704, 880, 'Z12V190BD2', 882, 'LVI634C', '5800x1750x2900', 11000],
  ['BC-720KW', 720, 900, 792, 990, 'Z12V190BD2', 882, 'LVI634D', '5800x1750x2900', 11000],
  ['BC-800KW', 800, 1000, 880, 1100, 'Z12V190BD', 882, 'LVI634E', '5800x1750x2900', 11000],
  ['BC-900KW', 900, 1125, 990, 1237.5, 'Z12V190BD7', 992, 'LVI634F', '5800x1750x2900', 12000],
  ['BC-1000KW', 1000, 1250, 1100, 1375, 'A12V190ZL', 1200, 'LVI634G', '5900x1900x2900', 13000],
  ['BC-1200KW', 1200, 1500, 1320, 1650, 'B12V190PZL', 1360, 'PI734C', '5400x2000x2800', 14000],
  ['BC-1500KW', 1500, 1875, 1650, 2062.5, 'H12V190ZL', 1740, 'PI734E', '5900x1900x2900', 15000],
  ['BC-1600KW', 1600, 2000, 1760, 2200, 'H12V190PZL', 1740, 'PI734F', '7880x2800x3175', 19000],
  ['BC-2000KW', 2000, 2500, 2200, 2750, 'H16V190ZL', 2400, 'XN7K', '8800x3500x4200', 21500],
];

// [model, capacity m3/h, head m, motorPower kW, speed rpm, efficiency %, npsh m]
const WATER_PUMP_RAW: [string, number, number, number, number, number, number][] = [
  ['125-80-315', 80, 32, 7.5, 1450, 67, 2.1],
  ['125-80-400', 80, 50, 36, 1450, 69, 3.0],
  ['125-80-400A', 75.1, 44, 38, 1450, 75.5, 3.6],
  ['125-100-400', 100, 50, 30, 1450, 65, 2.5],
  ['125-100-400A', 93.9, 44.1, 17.4, 1450, 65, 2.5],
  ['125-100-400B', 87.1, 37.9, 18.5, 1450, 64.7, 2.5],
  ['150-125-250', 200, 20, 18.5, 1450, 81, 3.0],
  ['150-125-250A', 187, 17.4, 15, 1450, 77, 3.0],
  ['150-125-315', 200, 32, 30, 1450, 79, 2.5],
  ['150-125-315A', 186, 27.8, 22, 1450, 78.7, 2.5],
  ['150-125-400', 200, 50, 45, 1450, 75, 2.5],
  ['150-125-400A', 186, 43.5, 45, 1450, 74.5, 2.65],
  ['150-125-400B', 174, 38, 37, 1450, 74, 2.5],
  ['150-125-400C', 161, 44.7, 30, 1450, 72.8, 2.35],
  ['200-150-250', 400, 22, 37, 1450, 82.5, 3.5],
  ['200-150-250A', 371, 18.9, 30, 1450, 80, 3.4],
  ['200-150-250B', 345, 16.4, 30, 1450, 77.5, 3.3],
  ['200-150-250C', 317, 13.8, 22, 1450, 74, 3.2],
  ['200-150-315', 400, 32, 55, 1450, 82, 3.5],
  ['200-150-315A', 366, 26.7, 45, 1450, 76.2, 3.35],
  ['200-150-315B', 330, 21.8, 37, 1450, 69.3, 3.2],
  ['200-150-315C', 303, 18.3, 30, 1450, 64, 3.1],
  ['200-150-400', 400, 50, 90, 1450, 81, 3.8],
  ['200-150-400A', 373, 43.4, 75, 1450, 79.8, 3.6],
];

const ALL_CATALOG: CatalogRow[] = [
  ...CUMMINS_RAW.map((r) => makeGenset('CUM', '康明斯', 'Cummins', 'Cummins Series', ...r)),
  ...YUCHAI_RAW.map((r) => makeGenset('YC', '玉柴', 'Yuchai', 'Yuchai Series', ...r)),
  ...PERKINS_RAW.map((r) => makeGenset('PK', '帕金斯', 'Perkins', 'Perkins Series', ...r)),
  ...SHANGCHAI_RAW.map((r) => makeGenset('SC', '上柴', 'Shangchai', 'Shangchai Series', ...r)),
  ...JICHAI_RAW.map((r) => makeGenset('JC', '济柴', 'Jichai', 'Jichai Series', ...r)),
  ...WATER_PUMP_RAW.map(([model, cap, head, kw, rpm, eff, npsh]): CatalogRow => ({
    sku: `WP-${model}`,
    name_en: `Diesel Water Pump Set ${model} (${cap}m³/h, Head ${head}m)`,
    name_cn: `柴油机水泵机组 ${model} (流量${cap}m³/h, 扬程${head}m)`,
    category: 'Water Pump Series',
    power_kva: '-',
    power_kw: `${kw}kW`,
    engine_brand: `Diesel Engine (${kw}kW, ${rpm}rpm)`,
    alternator_brand: `Centrifugal Pump ${model}`,
    voltage_freq: `${rpm} rpm`,
    unit: 'SET',
    hs_code: '8413709990',
    customs_elements: `4|3|柴油机驱动抽水用|离心式|${cap}m3/h|${head}m|${model}`,
    packing_type: 'Steel Skid / Plywood Case',
    dimension_mm: '',
    cbm: 0,
    net_weight: 0,
    gross_weight: 0,
    specs: `Capacity: ${cap} m³/h, Head: ${head} m, Matched Power: ${kw} kW, Speed: ${rpm} rpm, Efficiency: ${eff}%, NPSH: ${npsh} m (Trailer/Rainproof/Silent canopy optional)`,
  })),
];

export function resetAndImportCatalog() {
  db.exec('BEGIN');
  try {
    // Clear all demo/test business data while preserving users & company_profile
    db.exec('DELETE FROM order_attachments');
    db.exec('DELETE FROM order_payments');
    db.exec('DELETE FROM order_items');
    db.exec('DELETE FROM orders');
    db.exec('DELETE FROM customer_followups');
    db.exec('DELETE FROM customers');
    db.exec('DELETE FROM products');

    const insert = db.prepare(`
      INSERT INTO products (
        sku, name_en, name_cn, category, power_kva, power_kw, engine_brand, alternator_brand,
        voltage_freq, unit, unit_price, cost_cny, rebate_rate, hs_code, customs_elements,
        packing_type, dimension_mm, cbm, net_weight, gross_weight, image_url, specs
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 13, ?, ?, ?, ?, ?, ?, ?, '', ?)
    `);

    for (const p of ALL_CATALOG) {
      insert.run(
        p.sku,
        p.name_en,
        p.name_cn,
        p.category,
        p.power_kva,
        p.power_kw,
        p.engine_brand,
        p.alternator_brand,
        p.voltage_freq,
        p.unit,
        p.hs_code,
        p.customs_elements,
        p.packing_type,
        p.dimension_mm,
        p.cbm,
        p.net_weight,
        p.gross_weight,
        p.specs
      );
    }
    db.exec('COMMIT');
    console.log(`IMPORT_OK: ${ALL_CATALOG.length} products imported, demo customers/orders cleared.`);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Run directly when invoked as script
if (process.argv[1]?.includes('importCatalog')) {
  resetAndImportCatalog();
}
