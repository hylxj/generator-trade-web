import type { CompanyProfile, Order, OrderItem, Product } from '../types';

export interface ContainerCheckResult {
  recommendation: string;
  isOverweight: boolean;
  warning: string;
  cbmUtilization: number;
  weightUtilization: number;
}

// Dual volume (CBM) + payload weight (kg) container check tailored for heavy diesel generators
export function evaluateContainer(totalCbm: number, totalGwKg: number): ContainerCheckResult {
  if (totalCbm <= 0 && totalGwKg <= 0) {
    return { recommendation: '-', isOverweight: false, warning: '', cbmUtilization: 0, weightUtilization: 0 };
  }

  // Standard safe maritime limits: 20GP (28 CBM, 21800 kg), 40GP (58 CBM, 26500 kg), 40HQ (68 CBM, 26500 kg)
  if (totalCbm <= 12 && totalGwKg <= 8000) {
    return {
      recommendation: 'LCL 拼箱 或 1×20GP',
      isOverweight: false,
      warning: '',
      cbmUtilization: Math.round((totalCbm / 28) * 100),
      weightUtilization: Math.round((totalGwKg / 21800) * 100),
    };
  }

  if (totalCbm <= 28 && totalGwKg <= 21800) {
    return {
      recommendation: '1 × 20GP',
      isOverweight: false,
      warning: totalGwKg > 18000 ? '接近 20GP 重货限重（21.8t），订舱前请向船司确认重柜附加费' : '',
      cbmUtilization: Math.round((totalCbm / 28) * 100),
      weightUtilization: Math.round((totalGwKg / 21800) * 100),
    };
  }

  if (totalCbm <= 28 && totalGwKg > 21800 && totalGwKg <= 26500) {
    return {
      recommendation: '1 × 40GP（因超重升级）',
      isOverweight: true,
      warning: `体积仅 ${totalCbm.toFixed(1)} CBM 但毛重达 ${(totalGwKg / 1000).toFixed(1)}t，已超 20GP 限重(21.8t)，建议改用 40GP 或分柜！`,
      cbmUtilization: Math.round((totalCbm / 58) * 100),
      weightUtilization: Math.round((totalGwKg / 26500) * 100),
    };
  }

  if (totalCbm <= 58 && totalGwKg <= 26500) {
    return {
      recommendation: '1 × 40GP',
      isOverweight: false,
      warning: totalGwKg > 23000 ? '接近 40GP 限重（26.5t），请注意目的港道路限重' : '',
      cbmUtilization: Math.round((totalCbm / 58) * 100),
      weightUtilization: Math.round((totalGwKg / 26500) * 100),
    };
  }

  if (totalCbm <= 68 && totalGwKg <= 26500) {
    return {
      recommendation: '1 × 40HQ',
      isOverweight: false,
      warning: '',
      cbmUtilization: Math.round((totalCbm / 68) * 100),
      weightUtilization: Math.round((totalGwKg / 26500) * 100),
    };
  }

  const byVol = Math.ceil(totalCbm / 68);
  const byWeight = Math.ceil(totalGwKg / 26500);
  const count = Math.max(byVol, byWeight);
  const weightDriven = byWeight > byVol;
  return {
    recommendation: `${count} × ${weightDriven ? '20GP/40GP（限重主导）' : '40HQ'}`,
    isOverweight: weightDriven,
    warning: weightDriven
      ? `总毛重 ${(totalGwKg / 1000).toFixed(1)}t 属于重货，需按单柜限重拆分为至少 ${count} 个柜！`
      : '',
    cbmUtilization: Math.min(100, Math.round((totalCbm / (count * 68)) * 100)),
    weightUtilization: Math.min(100, Math.round((totalGwKg / (count * 26500)) * 100)),
  };
}

// Generate ready-to-send English trade email / WhatsApp message
export function buildOutreachTemplate(
  type: 'email_quote' | 'whatsapp_quote' | 'email_pi',
  order: Order,
  company: CompanyProfile | null,
  grandTotal: number
): string {
  const buyerName = order.buyer_contact || 'Sir/Madam';
  const sellerName = company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.';
  const items = order.items || [];
  const itemLines = items
    .map(
      (it, i) =>
        `${i + 1}. ${it.name_en} (${it.sku}) — Qty: ${it.quantity} ${it.unit}, Unit Price: ${order.currency} ${Number(it.unit_price).toLocaleString()}`
    )
    .join('\n');

  const totalStr = `${order.currency} ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const isExw = String(order.incoterm || '').toUpperCase() === 'EXW';
  const port = isExw
    ? order.port_of_loading || 'China Factory'
    : order.incoterm === 'FOB'
    ? order.port_of_loading || 'China Port'
    : order.port_of_discharge || order.port_of_loading || 'Destination Port';
  const exwFollowupEn = isExw
    ? '\n🚢 Note: Above prices are EXW China Factory. If the pricing works for you, please share your nearest seaport and we will immediately calculate the FOB or CIF shipping cost for you!'
    : '';

  if (type === 'whatsapp_quote') {
    return `Hi ${buyerName}, greetings from ${sellerName}! 👋

Thank you for your inquiry. Here is our quick quotation (${order.incoterm} ${port}):
${itemLines || '(Generator sets as discussed)'}

💰 Total (${order.incoterm}): ${totalStr}
⏱ Delivery: ${order.delivery_time}
💳 Payment: ${order.payment_terms}
🛡 Warranty: 12 months / 1000 running hours (100% factory load-bank test before shipment)${exwFollowupEn}

I have prepared the detailed PDF Quotation & Technical Specs. Shall I send it to your email (${order.buyer_email || 'your email'}) as well?`;
  }

  if (type === 'email_pi') {
    return `Subject: Proforma Invoice & Sales Contract ${order.doc_no} - ${sellerName}

Dear ${buyerName},

Thank you for confirming the order with ${sellerName}.

Please find attached the signed Proforma Invoice (PI) and Formal Sales Contract for your review and records:
- Reference No.: ${order.doc_no}
- Trade Terms: ${order.incoterm} ${port}
- Total Amount: ${totalStr}
- Payment Terms: ${order.payment_terms}
- Production Lead Time: ${order.delivery_time}

Once you arrange the advance deposit according to the beneficiary bank details on the PI/Contract, kindly share the T/T bank slip with us so we can immediately schedule factory production and reserve your engine & alternator stock.

Best regards,
${company?.contact_name || 'Sales Team'}
${sellerName}
Tel/WhatsApp: ${company?.phone || ''}
Email: ${company?.email || ''}`;
  }

  return `Subject: Official Quotation ${order.doc_no} - Diesel Generator Sets | ${sellerName}

Dear ${buyerName},

Hope this email finds you well. Thank you very much for your inquiry regarding diesel generator sets.

We are pleased to submit our competitive quotation (${order.incoterm} ${port}) as attached PDF. Below is a brief summary:

${itemLines || '(Please refer to the attached PDF quotation)'}

- Total Amount (${order.incoterm}): ${totalStr}
- Delivery Time: ${order.delivery_time}
- Payment Terms: ${order.payment_terms}
- Quotation Validity: ${order.validity_days} days
- Quality Assurance: All units undergo 100% ISO 8528 load-bank testing (0% to 110%) with test report and video provided prior to shipment.${
    isExw
      ? '\n- Shipping Options: Above prices are EXW China Factory (lowest factory-direct rate). Once you confirm the models & quantities, please let us know your destination seaport if you would also like us to quote FOB or CIF ocean freight.'
      : ''
  }

Please review the attached quotation and let us know if you need any adjustment on voltage/frequency, canopy type, or ATS configuration.

Looking forward to your kind feedback.

Best regards,
${company?.contact_name || 'Sales Team'}
${sellerName}
Tel/WhatsApp: ${company?.phone || ''}
Email: ${company?.email || ''}`;
}

// Export current order items to Excel-compatible .xls file (UTF-8, zero dependencies)
export function exportOrderToExcel(order: Order, mode: 'commercial' | 'packing') {
  const items = order.items || [];
  const esc = (s: unknown) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  let headers: string[];
  let rows: (string | number)[][];

  if (mode === 'packing') {
    headers = ['No.', 'Model/SKU', 'Description', 'Specs', 'Packing', 'Qty', 'Unit', 'Pkgs', 'N.W.(kg)', 'G.W.(kg)', 'CBM(m3)', 'HS Code'];
    rows = items.map((it, i) => [
      i + 1,
      it.sku,
      it.name_en,
      it.specs,
      it.packing_type,
      it.quantity,
      it.unit,
      it.packages,
      Number((it.nw_unit * it.quantity).toFixed(1)),
      Number((it.gw_unit * it.quantity).toFixed(1)),
      Number((it.cbm_unit * it.quantity).toFixed(2)),
      it.hs_code,
    ]);
  } else {
    headers = ['No.', 'Model/SKU', 'Description', 'Specs', 'HS Code', 'Qty', 'Unit', `Unit Price (${order.currency})`, `Amount (${order.currency})`];
    rows = items.map((it, i) => [
      i + 1,
      it.sku,
      it.name_en,
      it.specs,
      it.hs_code,
      it.quantity,
      it.unit,
      it.unit_price,
      Number((it.quantity * it.unit_price).toFixed(2)),
    ]);
  }

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8" /></head>
    <body>
      <table>
        <tr><td colspan="${headers.length}" style="font-size:16px;font-weight:bold;">${esc(order.doc_no)} - ${mode === 'packing' ? 'PACKING LIST' : 'QUOTATION / INVOICE'}</td></tr>
        <tr><td colspan="${headers.length}">Buyer: ${esc(order.buyer_company)} | Terms: ${esc(order.incoterm)} ${esc(order.port_of_discharge)} | Currency: ${esc(order.currency)}</td></tr>
        <tr>${headers.map((h) => `<th style="background:#1e3a8a;color:#fff;border:1px solid #ccc;padding:6px;">${esc(h)}</th>`).join('')}</tr>
        ${rows
          .map(
            (r) =>
              `<tr>${r.map((cell) => `<td style="border:1px solid #ccc;padding:5px;mso-number-format:'\\@';">${esc(cell)}</td>`).join('')}</tr>`
          )
          .join('')}
      </table>
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${order.doc_no || 'order'}_${mode === 'packing' ? 'PackingList' : 'Quotation'}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

// Local smart inquiry parser: extracts buyer, port, incoterm, power(kVA/kW), brand, qty from email/WhatsApp text
export interface ParsedInquiry {
  buyer_company: string;
  buyer_contact: string;
  buyer_email: string;
  buyer_phone: string;
  buyer_country: string;
  incoterm: string;
  port_of_discharge: string;
  matchedItems: OrderItem[];
  summary: string;
}

export function parseInquiryText(text: string, products: Product[]): ParsedInquiry {
  const raw = text || '';
  const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = raw.match(/(\+?\d[\d\s\-()]{7,18}\d)/);
  const incotermMatch = raw.match(/\b(FOB|CIF|CFR|EXW|DDP)\b/i);

  const portMatch = raw.match(/(?:CIF|CFR|to|port(?:\s+of\s+discharge)?)\s+([A-Z][a-zA-Z\s,]{2,28})/i);
  const companyMatch = raw.match(/(?:from|company[:\s]+)\s*([A-Z][A-Za-z0-9&.,\s]{2,45}?(?:Ltd\.?|LLC|Co\.?,?\s*Ltd\.?|Pte\.?\s*Ltd\.?|Inc\.?|SpA|Trading|Energy|Power|Group))/i);
  const nameMatch = raw.match(/(?:I'm|I am|My name is|Regards,?\s*\n|Contact[:\s]+)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);

  // Detect requested power(s) like "2 units of 100kVA" or "50kva"
  const powerMatches = [...raw.matchAll(/(?:(\d+)\s*(?:units?|sets?|pcs?)\s*(?:of)?\s*)?(\d{2,4})\s*(kVA|kW)/gi)];
  const matchedItems: OrderItem[] = [];
  const lower = raw.toLowerCase();

  for (const m of powerMatches) {
    const qty = Number(m[1] || 1);
    const num = m[2];
    const unitType = m[3].toLowerCase();

    // Try matching best product in catalog by power + brand hint
    const candidates = products.filter((p) => {
      const targetField = unitType === 'kva' ? p.power_kva : p.power_kw;
      return targetField && targetField.toLowerCase().includes(num);
    });

    let picked = candidates[0];
    if (candidates.length > 1) {
      const brandHit = candidates.find(
        (p) =>
          (lower.includes('cummins') && p.engine_brand.toLowerCase().includes('cummins')) ||
          (lower.includes('perkins') && p.engine_brand.toLowerCase().includes('perkins')) ||
          (lower.includes('yuchai') && p.engine_brand.toLowerCase().includes('yuchai'))
      );
      if (brandHit) picked = brandHit;
    }

    if (picked) {
      matchedItems.push({
        product_id: picked.id,
        sku: picked.sku,
        name_en: picked.name_en,
        name_cn: picked.name_cn,
        specs: picked.specs,
        hs_code: picked.hs_code,
        customs_elements: picked.customs_elements,
        image_url: picked.image_url,
        quantity: qty,
        unit: picked.unit || 'SET',
        unit_price: picked.unit_price,
        amount: Number((qty * picked.unit_price).toFixed(2)),
        packing_type: picked.packing_type,
        packages: qty,
        cbm_unit: picked.cbm,
        nw_unit: picked.net_weight,
        gw_unit: picked.gross_weight,
        cost_cny: picked.cost_cny,
      });
    } else {
      matchedItems.push({
        sku: `GEN-${num}${m[3].toUpperCase()}`,
        name_en: `${num}${m[3].toUpperCase()} Diesel Generator Set`,
        name_cn: `${num}${m[3].toUpperCase()} 柴油发电机组`,
        specs: lower.includes('60hz') ? '60Hz, Silent Type (Parsed from inquiry)' : '50Hz, Silent Type (Parsed from inquiry)',
        hs_code: Number(num) <= 75 ? '8502110000' : '8502120000',
        customs_elements: '',
        image_url: '',
        quantity: qty,
        unit: 'SET',
        unit_price: 0,
        amount: 0,
        packing_type: 'Plywood Case',
        packages: qty,
        cbm_unit: 3.5,
        nw_unit: 1200,
        gw_unit: 1300,
        cost_cny: 0,
      });
    }
  }

  if (lower.includes('ats')) {
    const ats = products.find((p) => p.sku.toLowerCase().includes('ats') || p.name_en.toLowerCase().includes('ats'));
    if (ats) {
      matchedItems.push({
        product_id: ats.id,
        sku: ats.sku,
        name_en: ats.name_en,
        name_cn: ats.name_cn,
        specs: ats.specs,
        hs_code: ats.hs_code,
        customs_elements: ats.customs_elements,
        image_url: ats.image_url,
        quantity: 1,
        unit: ats.unit || 'SET',
        unit_price: ats.unit_price,
        amount: ats.unit_price,
        packing_type: ats.packing_type,
        packages: 1,
        cbm_unit: ats.cbm,
        nw_unit: ats.net_weight,
        gw_unit: ats.gross_weight,
        cost_cny: ats.cost_cny,
      });
    }
  }

  return {
    buyer_company: companyMatch ? companyMatch[1].trim() : '',
    buyer_contact: nameMatch ? nameMatch[1].trim() : '',
    buyer_email: emailMatch ? emailMatch[0] : '',
    buyer_phone: phoneMatch ? phoneMatch[1].trim() : '',
    buyer_country: '',
    incoterm: incotermMatch ? incotermMatch[1].toUpperCase() : 'FOB',
    port_of_discharge: portMatch ? portMatch[1].replace(/[,.]+$/, '').trim() : '',
    matchedItems,
    summary: `识别到 ${matchedItems.length} 项机型/配件${incotermMatch ? ` · ${incotermMatch[1].toUpperCase()}` : ''}${emailMatch ? ` · ${emailMatch[0]}` : ''}`,
  };
}
