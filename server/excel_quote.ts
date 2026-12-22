import type express from 'express';
import ExcelJS from 'exceljs';
import { db } from './db.js';

export interface ExcelQuoteRow {
  sku: string;
  name_cn: string;
  name_en: string;
  power_kva: string;
  power_kw: string;
  power_grade_cn: string;
  power_grade_en: string;
  engine_brand_cn: string;
  engine_brand_en: string;
  alternator_brand_cn: string;
  alternator_brand_en: string;
  enclosure_cn: string;
  enclosure_en: string;
  voltage_freq: string;
  dimension_mm?: string;
  fuel_tank_l?: number;
  qty: number;
  unit_price: number;
  amount: number;
  remarks?: string;
  // Admin-only cost breakdown fields
  base_cost_cny?: number;
  enclosure_cost_cny?: number;
  alternator_cost_cny?: number;
  extra_cost_cny?: number;
  freight_per_unit_cny?: number;
  total_cost_cny?: number;
  markup_pct?: number;
  profit_cny?: number;
}

export interface ExcelQuotePayload {
  title?: string;
  layout?: 'vertical' | 'horizontal' | 'both';
  lang?: 'en' | 'zh' | 'bi';
  incoterm?: string;
  port?: string;
  currency?: 'USD' | 'CNY';
  fx_rate?: number;
  markup_pct?: number;
  validity_days?: number;
  payment_terms?: string;
  delivery_time?: string;
  buyer_company?: string;
  buyer_contact?: string;
  footer_note?: string;
  include_internal_sheet?: boolean;
  rows: ExcelQuoteRow[];
}

const BORDER_THIN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const BORDER_BOTTOM_MED: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

function currencyFmt(currency: string): string {
  return currency === 'CNY' ? '"¥"#,##0' : '"$"#,##0';
}

function pickLang(lang: 'en' | 'zh' | 'bi', en: string, zh: string): string {
  const e = String(en || '').trim();
  const z = String(zh || '').trim();
  if (lang === 'en') return e || z;
  if (lang === 'zh') return z || e;
  if (e && z && e.toLowerCase() !== z.toLowerCase()) return `${z}\n${e}`;
  return z || e;
}

function formatColHeaderKva(r: ExcelQuoteRow): string {
  const kva = String(r.power_kva || '').trim();
  if (kva && /kva/i.test(kva)) return kva.toUpperCase().replace(/\s+/g, ' ');
  const kw = String(r.power_kw || '').trim();
  if (kw) return kw.toUpperCase();
  return r.sku || 'MODEL';
}

function buildVerticalSheet(
  wb: ExcelJS.Workbook,
  payload: ExcelQuotePayload,
  company: any
) {
  const lang = payload.lang || 'en';
  const cur = (payload.currency || 'USD').toUpperCase() === 'CNY' ? 'CNY' : 'USD';
  const curSymbol = cur === 'CNY' ? '¥' : '$';
  const incoterm = (payload.incoterm || 'EXW').toUpperCase();
  const port = payload.port || (incoterm === 'EXW' ? 'China Factory' : 'Shanghai Port');
  const today = new Date().toISOString().slice(0, 10);
  const rows = payload.rows || [];
  const hasQtyDiff = rows.some((r) => Number(r.qty || 1) > 1);

  const sheetName = lang === 'zh' ? '机型报价明细表' : 'Quotation List';
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const cols: { key: string; header: string; width: number; align: 'left' | 'center' | 'right' }[] = [
    { key: 'no', header: lang === 'zh' ? '序号' : lang === 'bi' ? '序号\nNo.' : 'No.', width: 7, align: 'center' },
    { key: 'product', header: lang === 'zh' ? '产品名称 / 型号' : lang === 'bi' ? '产品型号\nModel / Product' : 'Model / Product', width: 28, align: 'left' },
    { key: 'power', header: lang === 'zh' ? '功率规格' : lang === 'bi' ? '功率\nPower (kW/kVA)' : 'Power (kW / kVA)', width: 18, align: 'center' },
    { key: 'engine', header: lang === 'zh' ? '发动机品牌' : lang === 'bi' ? '发动机\nEngine' : 'Engine Brand', width: 17, align: 'center' },
    { key: 'alt', header: lang === 'zh' ? '发电机品牌' : lang === 'bi' ? '发电机(电球)\nAlternator' : 'Alternator Brand', width: 18, align: 'center' },
    { key: 'enc', header: lang === 'zh' ? '箱体 / 配置' : lang === 'bi' ? '箱体配置\nEnclosure & Config' : 'Enclosure / Config', width: 24, align: 'center' },
    { key: 'price', header: lang === 'zh' ? `单价 (${cur === 'CNY' ? '元/台' : 'USD/台'})` : lang === 'bi' ? `单价\nUnit Price (${cur})` : `Unit Price (${cur})`, width: 17, align: 'right' },
    { key: 'qty', header: lang === 'zh' ? '台数' : lang === 'bi' ? '台数\nQty' : 'Qty', width: 9, align: 'center' },
  ];
  if (hasQtyDiff) {
    cols.push({
      key: 'amount',
      header: lang === 'zh' ? `小计 (${cur})` : lang === 'bi' ? `小计\nAmount (${cur})` : `Amount (${cur})`,
      width: 17,
      align: 'right',
    });
  }
  cols.push({ key: 'remarks', header: lang === 'zh' ? '备注' : lang === 'bi' ? '备注\nRemarks' : 'Remarks', width: 28, align: 'left' });

  ws.columns = cols.map((c) => ({ key: c.key, width: c.width }));
  const lastCol = cols.length;

  // Row 1: Title Banner
  const titleText =
    payload.title?.trim() ||
    (lang === 'zh'
      ? `${company?.name_cn || '成都鼎钢卓越科技有限公司'} — 柴油发电机组综合报价表`
      : lang === 'bi'
      ? `DIESEL GENERATOR QUOTATION LIST / 柴油发电机组多功率报价表`
      : `DIESEL GENERATOR QUOTATION LIST`);
  ws.mergeCells(1, 1, 1, lastCol);
  const r1 = ws.getRow(1);
  r1.height = 36;
  const c1 = ws.getCell(1, 1);
  c1.value = titleText;
  c1.font = { name: 'Microsoft YaHei', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  c1.alignment = { vertical: 'middle', horizontal: 'center' };

  // Row 2: Meta / Trade Terms Bar
  ws.mergeCells(2, 1, 2, lastCol);
  const r2 = ws.getRow(2);
  r2.height = 24;
  const sellerLabel = lang === 'zh' ? company?.name_cn || '成都鼎钢卓越科技有限公司' : company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.';
  const buyerStr = payload.buyer_company ? (lang === 'zh' ? ` | 客户：${payload.buyer_company}` : ` | Buyer: ${payload.buyer_company}`) : '';
  const metaLine =
    lang === 'zh'
      ? `供方：${sellerLabel}${buyerStr} | 贸易方式：${incoterm} ${port} | 报价币种：${cur} (${curSymbol}) | 日期：${today}`
      : `Seller: ${sellerLabel}${buyerStr} | Trade Terms: ${incoterm} ${port} | Currency: ${cur} (${curSymbol}) | Date: ${today}`;
  const c2 = ws.getCell(2, 1);
  c2.value = metaLine;
  c2.font = { name: 'Microsoft YaHei', size: 10, color: { argb: 'FF1E293B' } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  c2.alignment = { vertical: 'middle', horizontal: 'center' };
  c2.border = BORDER_THIN;

  ws.getRow(3).height = 8;

  // Row 4: Table Headers
  const r4 = ws.getRow(4);
  r4.height = lang === 'bi' ? 34 : 26;
  cols.forEach((col, i) => {
    const cell = r4.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Microsoft YaHei', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDER_THIN;
  });

  // Data rows
  let sumQty = 0;
  let sumAmount = 0;
  rows.forEach((row, idx) => {
    const excelRow = ws.getRow(5 + idx);
    excelRow.height = lang === 'bi' ? 36 : 28;
    const isEven = idx % 2 === 1;
    const bgArgb = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

    const qty = Math.max(1, Number(row.qty || 1));
    const unitPrice = Number(row.unit_price || 0);
    const amount = Number((qty * unitPrice).toFixed(2));
    sumQty += qty;
    sumAmount += amount;

    const prodText =
      lang === 'zh'
        ? `${row.name_cn || row.name_en}\n${row.sku}`
        : lang === 'bi'
        ? `${row.sku} · ${row.name_cn}\n${row.name_en}`
        : `${row.sku} — ${row.name_en || row.name_cn}`;

    const powerText = [row.power_kw, row.power_kva].filter(Boolean).join(' / ');
    const gradeTag = pickLang(lang, row.power_grade_en, row.power_grade_cn);
    const powerFull = gradeTag ? `${powerText}\n(${gradeTag})` : powerText;

    const values: Record<string, any> = {
      no: idx + 1,
      product: prodText,
      power: powerFull,
      engine: pickLang(lang, row.engine_brand_en, row.engine_brand_cn),
      alt: pickLang(lang, row.alternator_brand_en, row.alternator_brand_cn),
      enc: pickLang(lang, row.enclosure_en, row.enclosure_cn),
      price: unitPrice,
      qty,
      amount,
      remarks: row.remarks || '',
    };

    cols.forEach((col, ci) => {
      const cell = excelRow.getCell(ci + 1);
      cell.value = values[col.key];
      cell.font = {
        name: 'Microsoft YaHei',
        size: col.key === 'price' || col.key === 'amount' ? 11 : 10,
        bold: col.key === 'price' || col.key === 'amount',
        color: { argb: col.key === 'price' ? 'FF1E3A8A' : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      cell.alignment = { vertical: 'middle', horizontal: col.align, wrapText: true };
      cell.border = BORDER_THIN;
      if (col.key === 'price' || col.key === 'amount') {
        cell.numFmt = currencyFmt(cur);
      }
    });
  });

  // Total row (if multiple qty or multi-unit inquiry)
  let nextRow = 5 + rows.length;
  if (hasQtyDiff && rows.length > 0) {
    const tr = ws.getRow(nextRow);
    tr.height = 28;
    const qtyColIdx = cols.findIndex((c) => c.key === 'qty') + 1;
    const amtColIdx = cols.findIndex((c) => c.key === 'amount') + 1;
    ws.mergeCells(nextRow, 1, nextRow, qtyColIdx - 1);
    const lblCell = tr.getCell(1);
    lblCell.value = lang === 'zh' ? `合计金额 (${incoterm} ${port})` : `TOTAL AMOUNT (${incoterm} ${port})`;
    lblCell.font = { name: 'Microsoft YaHei', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    lblCell.alignment = { vertical: 'middle', horizontal: 'right' };
    tr.getCell(qtyColIdx).value = sumQty;
    tr.getCell(qtyColIdx).alignment = { vertical: 'middle', horizontal: 'center' };
    tr.getCell(qtyColIdx).font = { name: 'Microsoft YaHei', size: 10.5, bold: true };
    const amtCell = tr.getCell(amtColIdx);
    amtCell.value = sumAmount;
    amtCell.numFmt = currencyFmt(cur);
    amtCell.font = { name: 'Microsoft YaHei', size: 11.5, bold: true, color: { argb: 'FFB45309' } };
    amtCell.alignment = { vertical: 'middle', horizontal: 'right' };
    for (let ci = 1; ci <= lastCol; ci++) {
      tr.getCell(ci).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      tr.getCell(ci).border = BORDER_THIN;
    }
    nextRow += 1;
  }

  // Commercial Terms Footer
  nextRow += 1;
  const termsLines =
    lang === 'zh'
      ? [
          `1. 报价条款：${incoterm} ${port}，结算币种：${cur === 'CNY' ? '人民币 (RMB)' : '美元 (USD)'}，报价有效期 ${payload.validity_days || 15} 天。`,
          `2. 付款方式：${payload.payment_terms || '50% T/T 定金安排排产，50% 尾款发货前付清'}；交货周期：${payload.delivery_time || '收到定金后 10–15 个工作日'}。`,
          `3. 质保与测试：每台机组出厂前 100% 满载带载试机验收（可视频连线验机），质保 12 个月或累计运行 1000 小时。`,
          `4. 联系我们：${company?.contact_name || 'Sales Team'} | Tel/WhatsApp: ${company?.phone || '+86 17711023885'} | Email: ${company?.email || ''}`,
        ]
      : [
          `1. Trade Terms: ${incoterm} ${port} | Currency: ${cur === 'CNY' ? 'Chinese Yuan (RMB)' : 'US Dollars (USD)'} | Validity: ${payload.validity_days || 15} days.${
            incoterm === 'EXW' ? ' (Share your destination seaport anytime for FOB/CIF ocean freight quotation.)' : ''
          }`,
          `2. Payment: ${payload.payment_terms || '50% T/T advance deposit, 50% balance before shipment'} | Lead Time: ${payload.delivery_time || '10–15 working days after deposit'}.`,
          `3. Quality & Warranty: 100% factory load-bank test (0%–110%) with test video prior to dispatch. Warranty: 12 months or 1,000 running hours.`,
          `4. Contact: ${company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.'} | WhatsApp/Tel: ${company?.phone || '+86 17711023885'} | Email: ${company?.email || ''}`,
        ];
  if (payload.footer_note?.trim()) {
    termsLines.push(`${lang === 'zh' ? '5. 特别说明：' : '5. Note: '}${payload.footer_note.trim()}`);
  }

  termsLines.forEach((ln) => {
    ws.mergeCells(nextRow, 1, nextRow, lastCol);
    const fr = ws.getRow(nextRow);
    fr.height = 20;
    const fc = ws.getCell(nextRow, 1);
    fc.value = ln;
    fc.font = { name: 'Microsoft YaHei', size: 9.5, color: { argb: 'FF475569' } };
    fc.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    nextRow += 1;
  });
}

function buildHorizontalSheet(
  wb: ExcelJS.Workbook,
  payload: ExcelQuotePayload,
  company: any
) {
  const lang = payload.lang || 'en';
  const cur = (payload.currency || 'USD').toUpperCase() === 'CNY' ? 'CNY' : 'USD';
  const curLabel = cur === 'CNY' ? (lang === 'zh' ? '人民币 (RMB)' : 'RMB') : 'USD';
  const incoterm = (payload.incoterm || 'EXW').toUpperCase();
  const port = payload.port || (incoterm === 'EXW' ? 'China Factory' : 'Shanghai Port');
  const today = new Date().toISOString().slice(0, 10);
  const rows = payload.rows || [];

  const sheetName = lang === 'zh' ? '多功率横向价目表' : 'Price List Matrix';
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });

  const totalCols = Math.max(2, rows.length + 1);
  ws.getColumn(1).width = 24;
  for (let i = 0; i < rows.length; i++) {
    ws.getColumn(i + 2).width = 18;
  }

  // Row 1: Clean bold heading matching Reference Image 2 ("DIESEL GENERATOR PRICE LIST")
  ws.mergeCells(1, 1, 1, totalCols);
  const r1 = ws.getRow(1);
  r1.height = 34;
  const c1 = ws.getCell(1, 1);
  c1.value =
    payload.title?.trim() ||
    (lang === 'zh' ? '柴油发电机组多功率横向价目表' : 'DIESEL GENERATOR PRICE LIST');
  c1.font = { name: 'Microsoft YaHei', size: 16, bold: true, color: { argb: 'FF0F172A' } };
  c1.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 2: Terms bar
  ws.mergeCells(2, 1, 2, totalCols);
  const r2 = ws.getRow(2);
  r2.height = 22;
  const c2 = ws.getCell(2, 1);
  const buyerStr = payload.buyer_company ? ` | ${lang === 'zh' ? '客户' : 'Buyer'}: ${payload.buyer_company}` : '';
  c2.value =
    lang === 'zh'
      ? `报价方式：${incoterm} ${port} | 币种：${curLabel} | 日期：${today}${buyerStr}`
      : `Trade Terms: ${incoterm} ${port} | Currency: ${curLabel} | Date: ${today}${buyerStr}`;
  c2.font = { name: 'Microsoft YaHei', size: 10, color: { argb: 'FF475569' } };
  c2.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.getRow(3).height = 8;

  // Row 4: Matrix Header ("Specification" | "15 KVA" | "20 KVA" | ...)
  const r4 = ws.getRow(4);
  r4.height = 28;
  const h0 = r4.getCell(1);
  h0.value = lang === 'zh' ? '参数项 / 功率档' : lang === 'bi' ? '参数 / Specification' : 'Specification';
  h0.font = { name: 'Microsoft YaHei', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  h0.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  h0.alignment = { vertical: 'middle', horizontal: 'left' };
  h0.border = BORDER_BOTTOM_MED;

  rows.forEach((item, idx) => {
    const cell = r4.getCell(idx + 2);
    cell.value = formatColHeaderKva(item);
    cell.font = { name: 'Microsoft YaHei', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = BORDER_BOTTOM_MED;
  });

  // Matrix rows (matching Reference Image 2 cleanly!)
  const hasRemarks = rows.some((r) => String(r.remarks || '').trim().length > 0);
  const hasQtyGt1 = rows.some((r) => Number(r.qty || 1) > 1);

  const specRows: { label: string; isPrice?: boolean; values: (string | number)[] }[] = [
    {
      label: lang === 'zh' ? '产品型号' : lang === 'bi' ? '型号 / Model' : 'Model / SKU',
      values: rows.map((r) => r.sku || '-'),
    },
    {
      label: lang === 'zh' ? '输出功率' : lang === 'bi' ? '输出功率 / Output Power' : 'Output Power',
      values: rows.map((r) => r.power_kw || '-'),
    },
    {
      label: lang === 'zh' ? '功率标准' : lang === 'bi' ? '功率标准 / Rating' : 'Power Rating',
      values: rows.map((r) => pickLang(lang, r.power_grade_en, r.power_grade_cn)),
    },
    {
      label: lang === 'zh' ? '发动机品牌' : lang === 'bi' ? '发动机 / Engine Brand' : 'Engine Brand',
      values: rows.map((r) => pickLang(lang, r.engine_brand_en, r.engine_brand_cn)),
    },
    {
      label: lang === 'zh' ? '发电机品牌' : lang === 'bi' ? '发电机 / Alternator' : 'Alternator Brand',
      values: rows.map((r) => pickLang(lang, r.alternator_brand_en, r.alternator_brand_cn)),
    },
    {
      label: lang === 'zh' ? '箱体 / 拖车配置' : lang === 'bi' ? '箱体配置 / Enclosure' : 'Enclosure',
      values: rows.map((r) => pickLang(lang, r.enclosure_en, r.enclosure_cn)),
    },
    {
      label: lang === 'zh' ? '电压 / 频率' : lang === 'bi' ? '电压频率 / Voltage' : 'Voltage / Freq',
      values: rows.map((r) => r.voltage_freq || '400/230V 50Hz'),
    },
    {
      label: lang === 'zh' ? '贸易条款' : lang === 'bi' ? '贸易条款 / Trade Terms' : 'Trade Terms',
      values: rows.map(() => `${incoterm} ${port}`),
    },
  ];
  if (hasQtyGt1) {
    specRows.push({
      label: lang === 'zh' ? '报价台数' : 'Quantity',
      values: rows.map((r) => Number(r.qty || 1)),
    });
  }
  specRows.push({
    label:
      lang === 'zh'
        ? `综合单价 (${cur === 'CNY' ? 'RMB' : 'USD'})`
        : lang === 'bi'
        ? `综合单价 / Unit Price (${curLabel})`
        : `Total Price (${curLabel})`,
    isPrice: true,
    values: rows.map((r) => Number(r.unit_price || 0)),
  });
  if (hasRemarks) {
    specRows.push({
      label: lang === 'zh' ? '备注' : 'Remarks',
      values: rows.map((r) => r.remarks || '-'),
    });
  }

  specRows.forEach((sr, idx) => {
    const er = ws.getRow(5 + idx);
    er.height = sr.isPrice ? 30 : lang === 'bi' ? 32 : 25;
    const bg = sr.isPrice ? 'FFFEF3C7' : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

    const lc = er.getCell(1);
    lc.value = sr.label;
    lc.font = {
      name: 'Microsoft YaHei',
      size: sr.isPrice ? 11 : 10,
      bold: Boolean(sr.isPrice) || idx === 0,
      color: { argb: sr.isPrice ? 'FF92400E' : 'FF1E293B' },
    };
    lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    lc.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    lc.border = BORDER_THIN;

    sr.values.forEach((val, ci) => {
      const cell = er.getCell(ci + 2);
      cell.value = val;
      cell.font = {
        name: 'Microsoft YaHei',
        size: sr.isPrice ? 12 : 10,
        bold: Boolean(sr.isPrice),
        color: { argb: sr.isPrice ? 'FF1E3A8A' : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = BORDER_THIN;
      if (sr.isPrice) {
        cell.numFmt = currencyFmt(cur);
      }
    });
  });

  // Footer note matching Image 2 ("Currency: Chinese Yuan (RMB) / US Dollars (USD)")
  let fRow = 6 + specRows.length;
  const footLines = [
    lang === 'zh'
      ? `币种说明：${cur === 'CNY' ? '人民币 (RMB)' : '美元 (USD)'} | 报价条款：${incoterm} ${port} | 有效期：${payload.validity_days || 15} 天`
      : `Currency: ${cur === 'CNY' ? 'Chinese Yuan (RMB)' : 'US Dollars (USD)'} | Terms: ${incoterm} ${port} | Validity: ${payload.validity_days || 15} days`,
    `${company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.'} | WhatsApp/Tel: ${company?.phone || '+86 17711023885'} | Email: ${company?.email || ''}`,
  ];
  if (payload.footer_note?.trim()) footLines.push(payload.footer_note.trim());

  footLines.forEach((ln, i) => {
    ws.mergeCells(fRow + i, 1, fRow + i, totalCols);
    const r = ws.getRow(fRow + i);
    r.height = 20;
    const c = ws.getCell(fRow + i, 1);
    c.value = ln;
    c.font = { name: 'Microsoft YaHei', size: i === 0 ? 10 : 9.5, bold: i === 0, color: { argb: i === 0 ? 'FF0F172A' : 'FF475569' } };
    c.alignment = { vertical: 'middle', horizontal: 'left' };
  });
}

function buildInternalCostSheet(wb: ExcelJS.Workbook, payload: ExcelQuotePayload) {
  const cur = (payload.currency || 'USD').toUpperCase() === 'CNY' ? 'CNY' : 'USD';
  const fx = Number(payload.fx_rate || 6.71);
  const ws = wb.addWorksheet('内部底价与利润核算(勿发客户)', {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const headers = [
    '序号', 'SKU', '机型名称', '功率', '配置说明',
    '裸机底价(¥)', '箱体/拖车底价(¥)', '电球差价(¥)', '附加/运杂分摊(¥)',
    '综合底价(¥)', '加价率(%)', `对外单价(${cur})`, '台数', '单台毛利(¥)', '合计毛利(¥)',
  ];
  const widths = [6, 15, 24, 15, 22, 13, 15, 13, 15, 14, 11, 14, 7, 14, 14];
  ws.columns = widths.map((w) => ({ width: w }));

  ws.mergeCells(1, 1, 1, headers.length);
  const r1 = ws.getRow(1);
  r1.height = 30;
  const c1 = ws.getCell(1, 1);
  c1.value = `内部成本底价与毛利核算表（严禁直接发给客户） | 汇率: ${fx} | 默认加价率: ${payload.markup_pct ?? 15}% | 贸易方式: ${payload.incoterm || 'EXW'}`;
  c1.font = { name: 'Microsoft YaHei', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
  c1.alignment = { vertical: 'middle', horizontal: 'center' };

  ws.getRow(2).height = 6;

  const r3 = ws.getRow(3);
  r3.height = 26;
  headers.forEach((h, i) => {
    const cell = r3.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Microsoft YaHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDER_THIN;
  });

  let sumProfit = 0;
  (payload.rows || []).forEach((row, idx) => {
    const er = ws.getRow(4 + idx);
    er.height = 24;
    const qty = Math.max(1, Number(row.qty || 1));
    const baseCny = Number(row.base_cost_cny || 0);
    const encCny = Number(row.enclosure_cost_cny || 0);
    const altCny = Number(row.alternator_cost_cny || 0);
    const extCny = Number(row.extra_cost_cny || 0) + Number(row.freight_per_unit_cny || 0);
    const totalCost = Number(row.total_cost_cny ?? (baseCny + encCny + altCny + extCny));
    const sellCny = cur === 'CNY' ? Number(row.unit_price || 0) : Number(row.unit_price || 0) * fx;
    const profitUnit = Number(row.profit_cny ?? Math.round(sellCny - totalCost));
    const profitTotal = Math.round(profitUnit * qty);
    sumProfit += profitTotal;

    const vals = [
      idx + 1,
      row.sku,
      row.name_cn || row.name_en,
      `${row.power_kw} / ${row.power_kva}`,
      row.enclosure_cn || row.enclosure_en,
      baseCny,
      encCny,
      altCny,
      extCny,
      totalCost,
      Number(row.markup_pct ?? payload.markup_pct ?? 15),
      Number(row.unit_price || 0),
      qty,
      profitUnit,
      profitTotal,
    ];
    vals.forEach((v, ci) => {
      const cell = er.getCell(ci + 1);
      cell.value = v;
      cell.font = {
        name: 'Microsoft YaHei',
        size: 10,
        bold: ci === 9 || ci === 11 || ci >= 13,
        color: { argb: ci >= 13 ? (Number(v) >= 0 ? 'FF047857' : 'FFDC2626') : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: ci >= 5 ? 'right' : ci === 0 ? 'center' : 'left', wrapText: true };
      cell.border = BORDER_THIN;
      if ([5, 6, 7, 8, 9, 13, 14].includes(ci)) cell.numFmt = '"¥"#,##0';
      if (ci === 11) cell.numFmt = currencyFmt(cur);
    });
  });

  const tr = ws.getRow(4 + (payload.rows || []).length);
  tr.height = 26;
  ws.mergeCells(tr.number, 1, tr.number, 14);
  const lc = tr.getCell(1);
  lc.value = '预估总毛利汇总（CNY）';
  lc.font = { name: 'Microsoft YaHei', size: 10.5, bold: true, color: { argb: 'FF065F46' } };
  lc.alignment = { vertical: 'middle', horizontal: 'right' };
  const sc = tr.getCell(15);
  sc.value = sumProfit;
  sc.numFmt = '"¥"#,##0';
  sc.font = { name: 'Microsoft YaHei', size: 11, bold: true, color: { argb: 'FF047857' } };
  sc.alignment = { vertical: 'middle', horizontal: 'right' };
  for (let i = 1; i <= 15; i++) {
    tr.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    tr.getCell(i).border = BORDER_THIN;
  }
}

export function registerExcelQuoteRoutes(
  app: express.Express,
  requireSalesOrAdmin: express.RequestHandler,
  isAdminFn: (req: express.Request) => boolean
) {
  app.post('/api/excel-quote/export', requireSalesOrAdmin, async (req, res) => {
    try {
      const payload = (req.body || {}) as ExcelQuotePayload;
      if (!Array.isArray(payload.rows) || payload.rows.length === 0) {
        return res.status(400).json({ error: '请至少选择 1 款发电机机型后再导出 Excel' });
      }
      const company = db.prepare('SELECT * FROM company_profile WHERE id = 1').get() as any;
      const wb = new ExcelJS.Workbook();
      wb.creator = company?.name_en || 'Dinggang Power ERP';
      wb.created = new Date();

      const layout = payload.layout || 'both';
      if (layout === 'vertical' || layout === 'both') {
        buildVerticalSheet(wb, payload, company);
      }
      if (layout === 'horizontal' || layout === 'both') {
        buildHorizontalSheet(wb, payload, company);
      }
      // Strictly gate internal cost breakdown sheet to admin role only
      if (payload.include_internal_sheet && isAdminFn(req)) {
        buildInternalCostSheet(wb, payload);
      }

      const buf = await wb.xlsx.writeBuffer();
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const safeTitle = String(payload.title || `Dinggang_Generator_Quote_${stamp}`)
        .replace(/[<>:"/\\|?*\r\n]+/g, '_')
        .slice(0, 50);
      const fileName = `${safeTitle}_${payload.incoterm || 'EXW'}_${payload.currency || 'USD'}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      res.send(Buffer.from(buf as ArrayBuffer));
    } catch (err: any) {
      console.error('[excel-quote/export] failed:', err);
      res.status(500).json({ error: `导出 Excel 失败：${err?.message || err}` });
    }
  });
}
