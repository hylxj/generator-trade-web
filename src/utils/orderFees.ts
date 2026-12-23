import type { Order } from '../types';

export type FeeKey = 'packing' | 'trucking' | 'port' | 'ocean_freight' | 'insurance';
export type FeeInputCurrency = 'CNY' | 'SETTLE';
export type FeePrintMode = 'merged' | 'itemized';
export type FeeCostMode = 'auto' | 'manual';

export interface FeeLine {
  amount: number;
  input_currency: FeeInputCurrency;
}

export interface OrderFeeBreakdown {
  packing: FeeLine;
  trucking: FeeLine;
  port: FeeLine;
  ocean_freight: FeeLine;
  insurance: FeeLine;
  print_mode: FeePrintMode;
  cost_mode: FeeCostMode;
}

export interface ComputedFeeItem {
  key: FeeKey;
  raw: number;
  input_currency: FeeInputCurrency;
  billed: number;
  costCny: number;
  showConverted: boolean;
}

export interface ComputedOrderFees {
  activeKeys: FeeKey[];
  items: Record<FeeKey, ComputedFeeItem>;
  freightCost: number;
  insuranceCost: number;
  totalBilled: number;
  totalCostCny: number;
}

export interface FeePrintRow {
  key: string;
  label: string;
  amount: number;
}

export function round2(n: number): number {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function makeDefaultFeeBreakdown(): OrderFeeBreakdown {
  return {
    packing: { amount: 0, input_currency: 'CNY' },
    trucking: { amount: 0, input_currency: 'CNY' },
    port: { amount: 0, input_currency: 'CNY' },
    ocean_freight: { amount: 0, input_currency: 'SETTLE' },
    insurance: { amount: 0, input_currency: 'SETTLE' },
    print_mode: 'merged',
    cost_mode: 'auto',
  };
}

export function getActiveFeeKeys(incoterm: string): FeeKey[] {
  const t = String(incoterm || 'EXW').toUpperCase();
  if (t === 'EXW') return ['packing'];
  if (t === 'FOB') return ['trucking', 'port', 'insurance', 'packing'];
  return ['trucking', 'port', 'ocean_freight', 'insurance', 'packing'];
}

export function getFeeMeta(key: FeeKey, incoterm: string): { labelCn: string; hintCn: string } {
  const isExw = String(incoterm || 'EXW').toUpperCase() === 'EXW';
  switch (key) {
    case 'packing':
      return isExw
        ? { labelCn: '木箱 / 包装 / 杂费', hintCn: '出口木箱、厂内装卸或打包杂费' }
        : { labelCn: '木箱 / 包装费（可选）', hintCn: '出口木箱或特殊包装费' };
    case 'trucking':
      return { labelCn: '国内拖车费', hintCn: '工厂至起运港陆运拖车' };
    case 'port':
      return { labelCn: '港杂 / 报关费', hintCn: '装船港杂、报关、商检费' };
    case 'ocean_freight':
      return { labelCn: '海运费 / 国际运费', hintCn: '起运港至目的港海运费' };
    case 'insurance':
      return { labelCn: '保险费', hintCn: '货运保险费' };
  }
}

function normalizeLine(raw: any, fallbackCurrency: FeeInputCurrency): FeeLine {
  const amount = Number(raw?.amount || 0);
  const ic = raw?.input_currency === 'CNY' || raw?.input_currency === 'SETTLE' ? raw.input_currency : fallbackCurrency;
  return { amount: Number.isFinite(amount) && amount >= 0 ? amount : 0, input_currency: ic };
}

export function parseOrderFeeBreakdown(order: Partial<Order>): OrderFeeBreakdown {
  const def = makeDefaultFeeBreakdown();
  if (order.fee_breakdown_json) {
    try {
      const parsed = JSON.parse(order.fee_breakdown_json);
      if (parsed && typeof parsed === 'object') {
        return {
          packing: normalizeLine(parsed.packing, 'CNY'),
          trucking: normalizeLine(parsed.trucking, 'CNY'),
          port: normalizeLine(parsed.port, 'CNY'),
          ocean_freight: normalizeLine(parsed.ocean_freight, 'SETTLE'),
          insurance: normalizeLine(parsed.insurance, 'SETTLE'),
          print_mode: parsed.print_mode === 'itemized' ? 'itemized' : 'merged',
          cost_mode: parsed.cost_mode === 'manual' ? 'manual' : 'auto',
        };
      }
    } catch {
      // fall through to legacy migration
    }
  }

  // Backward compatibility for historical orders created before fee_breakdown_json existed
  const term = String(order.incoterm || 'EXW').toUpperCase();
  const legacyFreight = Number(order.freight_cost || 0);
  const legacyIns = Number(order.insurance_cost || 0);
  const legacyDom = Number(order.domestic_cost_cny || 0);

  if (legacyFreight > 0) {
    if (term === 'EXW') {
      def.packing = { amount: legacyFreight, input_currency: 'SETTLE' };
    } else if (term === 'FOB') {
      def.port = { amount: legacyFreight, input_currency: 'SETTLE' };
    } else {
      def.ocean_freight = { amount: legacyFreight, input_currency: 'SETTLE' };
    }
  }
  if (legacyIns > 0) {
    def.insurance = { amount: legacyIns, input_currency: 'SETTLE' };
  }
  if (legacyDom > 0 && legacyFreight === 0 && legacyIns === 0) {
    def.cost_mode = 'manual';
  }
  return def;
}

export function computeOrderFees(
  breakdown: OrderFeeBreakdown,
  incoterm: string,
  orderCurrency: string,
  fxRate: number
): ComputedOrderFees {
  const activeKeys = getActiveFeeKeys(incoterm);
  const activeSet = new Set(activeKeys);
  const cur = String(orderCurrency || 'USD').toUpperCase();
  const safeRate = cur === 'CNY' ? 1 : fxRate > 0 ? fxRate : 6.7;

  const allKeys: FeeKey[] = ['packing', 'trucking', 'port', 'ocean_freight', 'insurance'];
  const items = {} as Record<FeeKey, ComputedFeeItem>;

  for (const k of allKeys) {
    const line = breakdown[k];
    const active = activeSet.has(k);
    const raw = active ? Math.max(0, Number(line?.amount || 0)) : 0;
    const ic: FeeInputCurrency = line?.input_currency || (k === 'ocean_freight' || k === 'insurance' ? 'SETTLE' : 'CNY');

    let billed = 0;
    let costCny = 0;
    let showConverted = false;

    if (cur === 'CNY') {
      billed = round2(raw);
      costCny = round2(raw);
      showConverted = false;
    } else if (ic === 'CNY') {
      billed = round2(raw / safeRate);
      costCny = round2(raw);
      showConverted = true;
    } else {
      billed = round2(raw);
      costCny = round2(raw * safeRate);
      showConverted = false;
    }

    items[k] = { key: k, raw, input_currency: ic, billed, costCny, showConverted };
  }

  const freightCost = round2(
    items.packing.billed + items.trucking.billed + items.port.billed + items.ocean_freight.billed
  );
  const insuranceCost = round2(items.insurance.billed);
  const totalBilled = round2(freightCost + insuranceCost);
  const totalCostCny = round2(
    items.packing.costCny +
      items.trucking.costCny +
      items.port.costCny +
      items.ocean_freight.costCny +
      items.insurance.costCny
  );

  return { activeKeys, items, freightCost, insuranceCost, totalBilled, totalCostCny };
}

export function cleanBreakdownForIncoterm(breakdown: OrderFeeBreakdown, nextIncoterm: string): OrderFeeBreakdown {
  const activeSet = new Set(getActiveFeeKeys(nextIncoterm));
  const next: OrderFeeBreakdown = {
    packing: { ...breakdown.packing },
    trucking: { ...breakdown.trucking },
    port: { ...breakdown.port },
    ocean_freight: { ...breakdown.ocean_freight },
    insurance: { ...breakdown.insurance },
    print_mode: breakdown.print_mode,
    cost_mode: breakdown.cost_mode,
  };
  const allKeys: FeeKey[] = ['packing', 'trucking', 'port', 'ocean_freight', 'insurance'];
  for (const k of allKeys) {
    if (!activeSet.has(k)) {
      next[k] = { ...next[k], amount: 0 };
    }
  }
  return next;
}

export function buildFeePatch(
  order: Order,
  breakdown: OrderFeeBreakdown,
  fxRate: number,
  overrideIncoterm?: string,
  overrideCurrency?: string
): Partial<Order> {
  const incoterm = overrideIncoterm ?? order.incoterm;
  const currency = overrideCurrency ?? order.currency;
  const computed = computeOrderFees(breakdown, incoterm, currency, fxRate);
  const patch: Partial<Order> = {
    fee_breakdown_json: JSON.stringify(breakdown),
    freight_cost: computed.freightCost,
    insurance_cost: computed.insuranceCost,
  };
  if (breakdown.cost_mode === 'auto') {
    patch.domestic_cost_cny = computed.totalCostCny;
  }
  return patch;
}

export function buildDocumentFeePrintLines(
  breakdown: OrderFeeBreakdown,
  computed: ComputedOrderFees,
  incoterm: string,
  docLang: string,
  langFields: { freight: string; insurance: string }
): FeePrintRow[] {
  const isZh = docLang === 'zh';
  const term = String(incoterm || 'EXW').toUpperCase();
  const rows: FeePrintRow[] = [];

  if (breakdown.print_mode === 'itemized') {
    if (computed.items.packing.billed > 0) {
      rows.push({
        key: 'packing',
        label: isZh ? '出口木箱及包装费' : 'Packing & Wooden Crate',
        amount: computed.items.packing.billed,
      });
    }
    if (computed.items.trucking.billed > 0) {
      rows.push({
        key: 'trucking',
        label: isZh ? '国内拖车费' : 'Inland Trucking',
        amount: computed.items.trucking.billed,
      });
    }
    if (computed.items.port.billed > 0) {
      rows.push({
        key: 'port',
        label: isZh ? '港杂及报关费' : 'Port & Customs Charges',
        amount: computed.items.port.billed,
      });
    }
    if (computed.items.ocean_freight.billed > 0) {
      rows.push({
        key: 'ocean_freight',
        label: isZh ? '国际海运费' : langFields.freight,
        amount: computed.items.ocean_freight.billed,
      });
    }
    if (computed.items.insurance.billed > 0) {
      rows.push({
        key: 'insurance',
        label: isZh ? '保险费' : langFields.insurance,
        amount: computed.items.insurance.billed,
      });
    }
    return rows;
  }

  // Default: merged mode (clean international B2B presentation)
  const shippingSum = round2(
    computed.items.trucking.billed + computed.items.port.billed + computed.items.ocean_freight.billed
  );
  if (shippingSum > 0) {
    let shippingLabel = langFields.freight;
    if (term === 'FOB') {
      shippingLabel = isZh ? '国内拖车及港杂报关费 (FOB)' : 'Inland & Port Charges (FOB)';
    } else if (computed.items.ocean_freight.billed > 0 && (computed.items.trucking.billed > 0 || computed.items.port.billed > 0)) {
      shippingLabel = isZh ? '国际海运及港杂拖车费' : 'Ocean Freight & Port Charges';
    } else if (computed.items.ocean_freight.billed === 0) {
      shippingLabel = isZh ? '国内拖车及港杂费' : 'Inland & Port Charges';
    }
    rows.push({ key: 'shipping_merged', label: shippingLabel, amount: shippingSum });
  }
  if (computed.items.insurance.billed > 0) {
    rows.push({
      key: 'insurance',
      label: isZh ? '保险费' : langFields.insurance,
      amount: computed.items.insurance.billed,
    });
  }
  if (computed.items.packing.billed > 0) {
    rows.push({
      key: 'packing',
      label: isZh ? '出口木箱及包装费' : 'Packing & Wooden Crate',
      amount: computed.items.packing.billed,
    });
  }
  return rows;
}
