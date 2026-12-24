import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Plus,
  Trash2,
  Copy,
  Check,
  Search,
  RefreshCw,
  Truck,
  Volume2,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  FileText,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api';
import type { CompanyProfile, OrderItem, Product } from '../types';
import {
  CANOPY_STYLE_OPTIONS,
  ENCLOSURE_TIERS,
  THICKNESS_OPTIONS,
  applyEnclosureToSpecs,
  calcEnclosurePricing,
  detectPowerTierFromText,
  getAvailableStyles,
  getAvailableThicknesses,
  getDefaultThicknessForTier,
  getEnclosureTier,
  isFullPowerProduct,
  normalizeEnclosureConfig,
  type CanopyStyle,
  type CanopyThickness,
  type EnclosureType,
} from '../data/enclosurePricing';
import { EnclosurePriceModal } from './EnclosurePriceModal';
import {
  ALTERNATOR_BRANDS,
  applyAlternatorToSpecs,
  detectAlternatorBrandId,
  extractAlternatorSuffix,
  getAlternatorBrand,
  lookupAlternatorDeltaCny,
  type AlternatorBrandId,
  type AlternatorPriceEntry,
} from '../data/alternatorConfig';

interface QuoteDraftRow {
  uid: string;
  product: Product;
  power_tier: string;
  enclosure: EnclosureType;
  thickness: CanopyThickness;
  canopy_style: CanopyStyle;
  trailer: boolean;
  rainproof_ctrl_box: boolean;
  default_alternator_id: AlternatorBrandId;
  alternator_brand_id: AlternatorBrandId;
  alternator_manual_delta_cny: number;
  qty: number;
  extra_cost_cny: number;
  remarks: string;
  custom_markup_pct?: number | null;
}

interface ExcelQuoteBuilderProps {
  isAdmin: boolean;
  onOpenOrder: (orderId: number) => void;
}

const BRAND_FILTERS = [
  { id: 'ALL', label: '全部品牌' },
  { id: 'Cummins', label: '康明斯' },
  { id: 'Perkins', label: '帕金斯' },
  { id: 'Shangchai', label: '上柴' },
  { id: 'Yuchai', label: '玉柴' },
  { id: 'Weichai', label: '潍柴' },
  { id: 'Leiteng', label: '雷腾/潍坊' },
];

const QUICK_REMARK_CHIPS = [
  '带ATS双电源切换柜',
  '1000L外置油箱',
  '集装箱式静音箱',
  '带空调',
  '出口熏蒸木箱',
  '赠送随机三滤备件',
  'SmartGen智能控制器',
];

function extractNumericKw(p: Product): number {
  const s = `${p.sku || ''} ${p.power_kw || ''} ${p.name_cn || ''} ${p.name_en || ''}`;
  const m =
    String(p.sku || '').match(/(\d+(?:\.\d+)?)\s*KW/i) ||
    String(p.power_kw || '').match(/标称\s*(\d+(?:\.\d+)?)\s*KW/i) ||
    s.match(/(\d+(?:\.\d+)?)\s*KW/i);
  return m ? Number(m[1]) : 0;
}

function cleanKvaDisplay(p: Product): string {
  const raw = String(p.power_kva || '').trim();
  const m = raw.match(/(\d+(?:\.\d+)?)\s*kVA/i);
  if (m) return `${m[1]} kVA`;
  const kw = extractNumericKw(p);
  if (kw > 0) {
    const isFull = isFullPowerProduct(p);
    const kva = isFull ? Math.round(kw / 0.8) : kw;
    return `${kva} kVA`;
  }
  return p.sku;
}

function cleanKwDisplay(p: Product): string {
  const raw = String(p.power_kw || '').trim();
  const m = raw.match(/(\d+(?:\.\d+)?)\s*kW/i);
  if (m) return `${m[1]} kW`;
  const kw = extractNumericKw(p);
  return kw > 0 ? `${kw} kW` : '-';
}

function engineBrandPair(p: Product): { cn: string; en: string } {
  const txt = `${p.category || ''} ${p.engine_brand || ''} ${p.sku || ''} ${p.name_cn || ''}`.toLowerCase();
  if (txt.includes('cummins') || txt.includes('康明斯') || txt.includes('cum-')) return { cn: '康明斯', en: 'Cummins' };
  if (txt.includes('perkins') || txt.includes('帕金斯') || txt.includes('铂金斯') || txt.includes('pk-')) return { cn: '帕金斯', en: 'Perkins' };
  if (txt.includes('shangchai') || txt.includes('上柴') || txt.includes('sc-')) return { cn: '上柴动力', en: 'Shangchai' };
  if (txt.includes('yuchai') || txt.includes('玉柴') || txt.includes('yc-')) return { cn: '玉柴动力', en: 'Yuchai' };
  if (txt.includes('weichai') || txt.includes('潍柴') || txt.includes('wc-')) return { cn: '潍柴动力', en: 'Weichai' };
  if (txt.includes('leiteng') || txt.includes('雷腾') || txt.includes('潍坊') || txt.includes('lt-')) return { cn: '潍坊雷腾', en: 'Weifang Leiteng' };
  return { cn: p.engine_brand || '柴油机', en: p.engine_brand || 'Diesel Engine' };
}

function matchBrandFilter(p: Product, filterId: string): boolean {
  if (filterId === 'ALL') return true;
  const txt = `${p.category || ''} ${p.engine_brand || ''} ${p.sku || ''} ${p.name_cn || ''}`.toLowerCase();
  return txt.includes(filterId.toLowerCase());
}

function roundPrice(val: number, step: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (step <= 1) return Math.round(val);
  return Math.round(val / step) * step;
}

export function ExcelQuoteBuilder({ isAdmin, onOpenOrder }: ExcelQuoteBuilderProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [altRows, setAltRows] = useState<
    { brand_id: string; power_tier: string; delta_cny?: number; delta_sell: number; configured: boolean }[]
  >([]);
  const [loading, setLoading] = useState(true);

  // Product picker filters
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [powerGradeFilter, setPowerGradeFilter] = useState<'ALL' | 'prime_100' | 'standard_80'>('ALL');
  const [searchQ, setSearchQ] = useState('');
  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());

  // Quote rows
  const [rows, setRows] = useState<QuoteDraftRow[]>([]);

  // Global Quote Settings
  const [title, setTitle] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [layout, setLayout] = useState<'both' | 'vertical' | 'horizontal'>('both');
  const [lang, setLang] = useState<'en' | 'zh' | 'bi'>('en');
  const [incoterm, setIncoterm] = useState<'EXW' | 'FOB' | 'CIF' | 'CFR' | 'DDP'>('EXW');
  const [port, setPort] = useState('China Factory');
  const [currency, setCurrency] = useState<'USD' | 'CNY'>('USD');
  const [fxRate, setFxRate] = useState<number>(6.71);
  const [fxLoading, setFxLoading] = useState(false);
  const [sysDefaultMarkup, setSysDefaultMarkup] = useState<number>(15);
  const [markupPct, setMarkupPct] = useState<number>(15);
  const [roundStep, setRoundStep] = useState<number>(10);
  const [freightPerUnitCny, setFreightPerUnitCny] = useState<number>(0);
  const [validityDays, setValidityDays] = useState<number>(15);
  const [paymentTerms, setPaymentTerms] = useState('50% T/T advance deposit, 50% balance before shipment');
  const [deliveryTime, setDeliveryTime] = useState('10-15 working days after deposit');
  const [footerNote, setFooterNote] = useState('');
  const [includeInternalSheet, setIncludeInternalSheet] = useState(false);

  // Batch config bar
  const [batchEnclosure, setBatchEnclosure] = useState<EnclosureType>('silent');
  const [batchThickness, setBatchThickness] = useState<CanopyThickness>('1.5');
  const [batchStyle, setBatchStyle] = useState<CanopyStyle>('standard');
  const [batchTrailer, setBatchTrailer] = useState(false);
  const [batchRainproofCtrlBox, setBatchRainproofCtrlBox] = useState(false);
  const [batchAlt, setBatchAlt] = useState<'default' | AlternatorBrandId>('default');
  const [batchRemark, setBatchRemark] = useState('');
  const [enclosureModalOpen, setEnclosureModalOpen] = useState(false);

  // Action states
  const [exporting, setExporting] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [previewTab, setPreviewTab] = useState<'horizontal' | 'vertical'>('horizontal');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 3200);
  };

  useEffect(() => {
    Promise.all([
      api.getProducts(),
      api.getCompany().catch(() => null),
      api.getFxRate('USD').catch(() => ({ rate: 6.71 })),
      api.getAlternatorPricing('USD').catch(() => ({ items: [] })),
    ])
      .then(([prods, comp, fx, alt]) => {
        const list = prods || [];
        setProducts(list);
        setCompany(comp);
        if (fx?.rate && Number(fx.rate) > 0) setFxRate(Number(fx.rate));
        setAltRows(alt?.items || []);
        // Sync initial markup with active system default markup
        let resolvedMarkup: number | null = null;
        if (
          comp?.default_markup_pct !== undefined &&
          comp?.default_markup_pct !== null &&
          Number.isFinite(Number(comp.default_markup_pct))
        ) {
          resolvedMarkup = Number(comp.default_markup_pct);
        } else {
          const counts = new Map<number, number>();
          for (const p of list) {
            if (Number(p.cost_cny || 0) > 0 && p.markup_pct !== undefined && p.markup_pct !== null && Number.isFinite(Number(p.markup_pct))) {
              const m = Number(p.markup_pct);
              counts.set(m, (counts.get(m) || 0) + 1);
            }
          }
          let bestCnt = -1;
          for (const [m, cnt] of counts.entries()) {
            if (cnt > bestCnt) {
              resolvedMarkup = m;
              bestCnt = cnt;
            }
          }
        }
        if (resolvedMarkup !== null) {
          setSysDefaultMarkup(resolvedMarkup);
          setMarkupPct(resolvedMarkup);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    api
      .getAlternatorPricing(currency)
      .then((res) => setAltRows(res.items || []))
      .catch(() => {});
  }, [currency]);

  const handleRefreshFx = async () => {
    setFxLoading(true);
    try {
      const res = await api.getFxRate('USD', true);
      if (res?.rate > 0) {
        setFxRate(Number(res.rate));
        showToast(`已刷新实时汇率：1 USD = ¥${res.rate}`);
      }
    } catch {
      showToast('汇率刷新失败，继续使用当前汇率');
    } finally {
      setFxLoading(false);
    }
  };

  const handleChangeIncoterm = (next: 'EXW' | 'FOB' | 'CIF' | 'CFR' | 'DDP') => {
    setIncoterm(next);
    if (next === 'EXW') {
      setPort('China Factory');
      setFreightPerUnitCny(0);
    } else if (next === 'FOB') {
      if (!port || port === 'China Factory') setPort('Shanghai Port');
    } else {
      if (!port || port === 'China Factory' || port === 'Shanghai Port') setPort('Destination Seaport');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return products
      .filter((p) => p.category !== 'Portable Series')
      .filter((p) => matchBrandFilter(p, brandFilter))
      .filter((p) => {
        if (powerGradeFilter === 'ALL') return true;
        const isFull = isFullPowerProduct(p);
        return powerGradeFilter === 'prime_100' ? isFull : !isFull;
      })
      .filter((p) => {
        if (!q) return true;
        return `${p.sku} ${p.name_cn} ${p.name_en} ${p.power_kw} ${p.power_kva} ${p.engine_brand}`.toLowerCase().includes(q);
      })
      .sort((a, b) => extractNumericKw(a) - extractNumericKw(b));
  }, [products, brandFilter, powerGradeFilter, searchQ]);

  const makeDraftRow = (p: Product): QuoteDraftRow => {
    const tierId = detectPowerTierFromText({
      sku: p.sku,
      power_kw: p.power_kw,
      name_cn: p.name_cn,
      name_en: p.name_en,
      power_tier: p.power_tier,
    });
    const tier = getEnclosureTier(tierId);
    const norm = normalizeEnclosureConfig(
      {
        power_tier: tierId,
        enclosure: batchEnclosure,
        thickness: batchEnclosure === 'silent' ? batchThickness : getDefaultThicknessForTier(tier),
        canopy_style: batchStyle,
        trailer: batchTrailer,
        rainproof_ctrl_box: batchEnclosure === 'rainproof' ? batchRainproofCtrlBox : false,
      },
      'open'
    );
    const defAlt = detectAlternatorBrandId(p);
    return {
      uid: `${p.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      product: p,
      power_tier: norm.power_tier,
      enclosure: norm.enclosure,
      thickness: norm.thickness,
      canopy_style: norm.canopy_style,
      trailer: norm.trailer,
      rainproof_ctrl_box: norm.rainproof_ctrl_box,
      default_alternator_id: defAlt,
      alternator_brand_id: batchAlt === 'default' ? defAlt : batchAlt,
      alternator_manual_delta_cny: 0,
      qty: 1,
      extra_cost_cny: 0,
      remarks: batchRemark.trim(),
      custom_markup_pct: null,
    };
  };

  const addProductsToQuote = (list: Product[]) => {
    if (!list.length) return;
    setRows((prev) => [...prev, ...list.map(makeDraftRow)]);
    showToast(`已添加 ${list.length} 款机型到 Excel 报价清单`);
  };

  const handleQuickAddRange = (minKw: number, maxKw: number) => {
    const picked = filteredProducts.filter((p) => {
      const kw = extractNumericKw(p);
      return kw >= minKw && kw <= maxKw;
    });
    if (!picked.length) {
      showToast(`当前筛选下暂无 ${minKw}–${maxKw}kW 机型`);
      return;
    }
    // Deduplicate same kW+brand+tier already in rows
    const existSkus = new Set(rows.map((r) => r.product.sku));
    const fresh = picked.filter((p) => !existSkus.has(p.sku));
    addProductsToQuote(fresh.length ? fresh : picked);
  };

  const handleApplyBatchToAll = () => {
    if (!rows.length) {
      showToast('请先在上方添加至少 1 款机型');
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        const norm = normalizeEnclosureConfig(
          {
            power_tier: r.power_tier,
            enclosure: batchEnclosure,
            thickness: batchThickness,
            canopy_style: batchStyle,
            trailer: batchTrailer,
            rainproof_ctrl_box: batchEnclosure === 'rainproof' ? batchRainproofCtrlBox : r.rainproof_ctrl_box,
          },
          r.enclosure
        );
        return {
          ...r,
          enclosure: norm.enclosure,
          thickness: norm.thickness,
          canopy_style: norm.canopy_style,
          trailer: norm.trailer,
          rainproof_ctrl_box: norm.rainproof_ctrl_box,
          alternator_brand_id: batchAlt === 'default' ? r.default_alternator_id : batchAlt,
          remarks: batchRemark.trim() ? batchRemark.trim() : r.remarks,
        };
      })
    );
    showToast(`已将箱体/拖车/电球配置批量应用到全部 ${rows.length} 款机型`);
  };

  const updateRow = (uid: string, patch: Partial<QuoteDraftRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.uid !== uid) return r;
        const merged = { ...r, ...patch };
        const norm = normalizeEnclosureConfig(
          {
            power_tier: merged.power_tier,
            enclosure: merged.enclosure,
            thickness: merged.thickness,
            canopy_style: merged.canopy_style,
            trailer: merged.trailer,
            rainproof_ctrl_box: merged.rainproof_ctrl_box,
          },
          r.enclosure
        );
        return {
          ...merged,
          power_tier: norm.power_tier,
          enclosure: norm.enclosure,
          thickness: norm.thickness,
          canopy_style: norm.canopy_style,
          trailer: norm.trailer,
          rainproof_ctrl_box: norm.rainproof_ctrl_box,
        };
      })
    );
  };

  const moveRow = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= rows.length) return;
    setRows((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[j];
      next[j] = tmp;
      return next;
    });
  };

  // Compute full comprehensive quote data for EVERY row (real-time!)
  const computedRows = useMemo(() => {
    const rate = fxRate > 0 ? fxRate : 6.71;
    const altTable: AlternatorPriceEntry[] = altRows.map((a) => ({
      brand_id: a.brand_id as AlternatorBrandId,
      power_tier: a.power_tier,
      delta_cny: Number(a.delta_cny || 0),
    }));

    return rows.map((r) => {
      const p = r.product;
      const effMarkup = r.custom_markup_pct != null ? Number(r.custom_markup_pct) : markupPct;
      const mult = 1 + effMarkup / 100;

      const encCalc = calcEnclosurePricing(
        {
          power_tier: r.power_tier,
          enclosure: r.enclosure,
          thickness: r.thickness,
          canopy_style: r.canopy_style,
          trailer: r.trailer,
          rainproof_ctrl_box: r.rainproof_ctrl_box,
          base_unit_price: Number(p.unit_price || 0),
          base_cost_cny: Number(p.cost_cny || 0),
          base_cbm_unit: Number(p.cbm || 0),
          base_packing_type: p.packing_type || 'Plywood Case',
          addon_cost_cny: 0,
          addon_unit_price: 0,
          fx_rate_used: rate,
          markup_pct: effMarkup,
        },
        { currency, fxRate: rate, markupPct: effMarkup }
      );

      // Alternator delta
      let altCostCny = 0;
      let altUnitSell = 0;
      let altMissing = false;
      if (r.alternator_brand_id !== r.default_alternator_id) {
        if (isAdmin) {
          const res = lookupAlternatorDeltaCny({
            powerTier: r.power_tier,
            defaultBrandId: r.default_alternator_id,
            selectedBrandId: r.alternator_brand_id,
            table: altTable,
            manualDeltaCny: r.alternator_manual_delta_cny,
          });
          altCostCny = res.deltaCny;
          altMissing = !res.isTableConfigured && !res.isManual;
          altUnitSell = currency === 'CNY' ? altCostCny * mult : (altCostCny / rate) * mult;
        } else {
          const getSell = (bid: AlternatorBrandId): number | null => {
            if (bid === 'weineng') return 0;
            const hit = altRows.find((a) => a.brand_id === bid && a.power_tier === r.power_tier);
            if (!hit || !hit.configured) return null;
            return Number(hit.delta_sell || 0);
          };
          const s1 = getSell(r.alternator_brand_id);
          const s0 = getSell(r.default_alternator_id);
          if (s1 === null || s0 === null) {
            altMissing = true;
          } else {
            altUnitSell = s1 - s0;
          }
        }
      }

      const extraCny = Number(r.extra_cost_cny || 0);
      const freightCny = incoterm === 'EXW' ? 0 : Number(freightPerUnitCny || 0);
      const baseCostCny = Number(p.cost_cny || 0);

      let unitPrice = 0;
      let totalCostCny = 0;
      let profitCny = 0;

      if (isAdmin && baseCostCny > 0) {
        totalCostCny = baseCostCny + encCalc.addonCostCny + altCostCny + extraCny + freightCny;
        // Freight/port cost is passed through cleanly (or with markup if included in EXW/FOB; pass-through freight + marked-up product+addons is standard, here apply markup cleanly on hardware + pass-through freight)
        const hardwareCost = baseCostCny + encCalc.addonCostCny + altCostCny + extraCny;
        const rawCny = hardwareCost * mult + freightCny;
        const rawPrice = currency === 'CNY' ? rawCny : rawCny / rate;
        unitPrice = roundPrice(rawPrice, roundStep);
        const sellCny = currency === 'CNY' ? unitPrice : unitPrice * rate;
        profitCny = Math.round(sellCny - totalCostCny);
      } else {
        // Sales role or product without CNY cost: derive safely from catalog unit_price (USD)
        const defMarkup =
          p.markup_pct !== undefined && p.markup_pct !== null && Number.isFinite(Number(p.markup_pct))
            ? Number(p.markup_pct)
            : sysDefaultMarkup;
        const baseUsdAtMarkup = Number(p.unit_price || 0) * (mult / (1 + defMarkup / 100));
        const baseInCur = currency === 'CNY' ? baseUsdAtMarkup * rate : baseUsdAtMarkup;
        const extraInCur = currency === 'CNY' ? extraCny * mult + freightCny : (extraCny * mult + freightCny) / rate;
        unitPrice = roundPrice(baseInCur + encCalc.addonUnitPrice + altUnitSell + extraInCur, roundStep);
      }

      const qty = Math.max(1, Number(r.qty || 1));
      const amount = Number((qty * unitPrice).toFixed(2));
      const eng = engineBrandPair(p);
      const altDef = getAlternatorBrand(r.alternator_brand_id);
      const isFull = isFullPowerProduct(p);
      const encEnShort =
        r.enclosure === 'open'
          ? r.trailer
            ? 'Open + Mobile Trailer'
            : 'Open Type'
          : r.enclosure === 'rainproof'
          ? r.trailer
            ? 'Trailer + Rainproof'
            : 'Rainproof Canopy'
          : r.trailer
          ? `Trailer + Silent (${r.thickness}mm)`
          : `Silent (${r.thickness}mm)`;

      const autoTier = detectPowerTierFromText({
        sku: p.sku,
        power_kw: p.power_kw,
        name_cn: p.name_cn,
        name_en: p.name_en,
        power_tier: p.power_tier,
      });

      return {
        raw: r,
        encCalc,
        altMissing,
        autoTier,
        tierMismatch: autoTier !== r.power_tier,
        exportRow: {
          sku: p.sku,
          name_cn: p.name_cn,
          name_en: p.name_en,
          power_kva: cleanKvaDisplay(p),
          power_kw: cleanKwDisplay(p),
          power_grade_cn: isFull ? '100%足功率' : '80%标配',
          power_grade_en: isFull ? 'Prime 100%' : 'Standard 80%',
          engine_brand_cn: eng.cn,
          engine_brand_en: eng.en,
          alternator_brand_cn: altDef.name_cn,
          alternator_brand_en: altDef.name_en,
          enclosure_cn: encCalc.summaryCn,
          enclosure_en: encEnShort,
          voltage_freq: p.voltage_freq || '400/230V 50Hz',
          dimension_mm: encCalc.canopyDimMm || p.dimension_mm,
          fuel_tank_l: encCalc.fuelTankL,
          qty,
          unit_price: unitPrice,
          amount,
          remarks: r.remarks,
          ...(isAdmin
            ? {
                base_cost_cny: baseCostCny,
                enclosure_cost_cny: encCalc.addonCostCny,
                alternator_cost_cny: altCostCny,
                extra_cost_cny: extraCny,
                freight_per_unit_cny: freightCny,
                total_cost_cny: totalCostCny,
                markup_pct: effMarkup,
                profit_cny: profitCny,
              }
            : {}),
        },
      };
    });
  }, [rows, fxRate, markupPct, currency, roundStep, incoterm, freightPerUnitCny, altRows, isAdmin, sysDefaultMarkup]);

  const handleExportXlsx = async () => {
    if (!computedRows.length) {
      showToast('请先添加至少 1 款机型再导出');
      return;
    }
    setExporting(true);
    try {
      await api.exportExcelQuote({
        title: title.trim() || undefined,
        layout,
        lang,
        incoterm,
        port,
        currency,
        fx_rate: fxRate,
        markup_pct: markupPct,
        validity_days: validityDays,
        payment_terms: paymentTerms,
        delivery_time: deliveryTime,
        buyer_company: buyerCompany.trim() || undefined,
        footer_note: footerNote.trim() || undefined,
        include_internal_sheet: isAdmin && includeInternalSheet,
        rows: computedRows.map((c) => c.exportRow),
      });
      showToast('正式 Excel (.xlsx) 报价表已生成并开始下载！');
    } catch (err: any) {
      showToast(`导出失败：${err?.message || err}`);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyTextQuote = async () => {
    if (!computedRows.length) return;
    const sym = currency === 'CNY' ? '¥' : '$';
    const lines =
      lang === 'zh'
        ? [
            `【${company?.name_cn || '成都鼎钢卓越科技'} 柴油发电机组报价清单】`,
            `贸易方式：${incoterm} ${port} | 币种：${currency} | 有效期：${validityDays} 天`,
            '',
            ...computedRows.map(
              (c, i) =>
                `${i + 1}. ${c.exportRow.power_kva} (${c.exportRow.power_kw} · ${c.exportRow.power_grade_cn}) | ${c.exportRow.engine_brand_cn} + ${c.exportRow.alternator_brand_cn} | ${c.exportRow.enclosure_cn} → ${sym}${c.exportRow.unit_price.toLocaleString()}/台${c.exportRow.remarks ? `（${c.exportRow.remarks}）` : ''}`
            ),
            '',
            `付款：${paymentTerms} | 交期：${deliveryTime}`,
            `联系 / WhatsApp：${company?.phone || '+86 17711023885'}`,
          ]
        : [
            `DIESEL GENERATOR PRICE LIST (${incoterm} ${port})`,
            `${company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.'}`,
            '',
            ...computedRows.map(
              (c, i) =>
                `${i + 1}. ${c.exportRow.power_kva} (${c.exportRow.power_kw}) | ${c.exportRow.engine_brand_en} + ${c.exportRow.alternator_brand_en} | ${c.exportRow.enclosure_en} — ${sym}${c.exportRow.unit_price.toLocaleString()} ${currency}${c.exportRow.remarks ? ` (${c.exportRow.remarks})` : ''}`
            ),
            '',
            `Payment: ${paymentTerms} | Delivery: ${deliveryTime} | Validity: ${validityDays} days`,
            incoterm === 'EXW'
              ? 'Note: Above prices are EXW China Factory. Share your seaport anytime for FOB/CIF freight calculation.'
              : '',
            `WhatsApp / Tel: ${company?.phone || '+86 17711023885'}`,
          ].filter((x) => x !== '');

    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
    showToast('已复制精简报价文本，可直接粘贴发给客户 WhatsApp / 邮件！');
  };

  const handleCreateFormalOrder = async () => {
    if (!computedRows.length) return;
    setCreatingOrder(true);
    try {
      const orderItems: OrderItem[] = computedRows.map((c) => {
        const p = c.raw.product;
        const altSuffix = extractAlternatorSuffix(p.alternator_brand || p.specs);
        let nextSpecs = applyEnclosureToSpecs(p.specs || '', c.encCalc.specLineEn);
        nextSpecs = applyAlternatorToSpecs(nextSpecs, c.raw.alternator_brand_id, altSuffix);
        if (c.raw.remarks) nextSpecs = `${nextSpecs}\nNote: ${c.raw.remarks}`;

        const cfg = {
          ...c.encCalc.config,
          base_nw_unit: Number(p.net_weight || 0),
          base_gw_unit: Number(p.gross_weight || 0),
          default_alternator_id: c.raw.default_alternator_id,
          alternator_brand_id: c.raw.alternator_brand_id,
          alternator_suffix: altSuffix,
          alternator_manual_delta_cny: c.raw.alternator_manual_delta_cny,
          alternator_cost_cny: c.exportRow.alternator_cost_cny || 0,
        };
        const addWt = Number(c.encCalc.addonWeightKg || 0);
        return {
          product_id: p.id,
          sku: p.sku,
          name_en: p.name_en,
          name_cn: p.name_cn,
          specs: nextSpecs,
          hs_code: p.hs_code || '8502110000',
          customs_elements: p.customs_elements || '',
          image_url: p.image_url || '',
          quantity: c.exportRow.qty,
          unit: p.unit || 'SET',
          unit_price: c.exportRow.unit_price,
          amount: c.exportRow.amount,
          packing_type: c.encCalc.packingType,
          packages: c.exportRow.qty,
          cbm_unit: c.encCalc.suggestedCbm || p.cbm || 0,
          nw_unit: p.net_weight ? Math.round(p.net_weight + addWt) : 0,
          gw_unit: p.gross_weight ? Math.round(p.gross_weight + addWt) : 0,
          ...(isAdmin ? { cost_cny: c.exportRow.total_cost_cny || p.cost_cny || 0 } : {}),
          config_json: JSON.stringify(cfg),
        };
      });

      const created = await api.createOrder({
        buyer_company: buyerCompany.trim() || 'Multi-Power Inquiry Client',
        incoterm,
        currency,
        port_of_loading: incoterm === 'EXW' ? 'China Factory' : port,
        port_of_discharge: incoterm === 'CIF' || incoterm === 'CFR' ? port : '',
        payment_terms: paymentTerms,
        delivery_time: deliveryTime,
        validity_days: validityDays,
        notes: footerNote || `由 Excel 批量多功率报价一键转化（加价 ${markupPct}%，${incoterm}）`,
        items: orderItems,
      });
      showToast(`已生成正式订单草稿 ${created.doc_no}，正在打开单证中心…`);
      onOpenOrder(created.id);
    } catch (err: any) {
      showToast(`转正式订单失败：${err?.message || err}`);
    } finally {
      setCreatingOrder(false);
    }
  };

  const curSym = currency === 'CNY' ? '¥' : '$';
  const sumAmount = computedRows.reduce((acc, c) => acc + c.exportRow.amount, 0);
  const sumProfitCny = isAdmin ? computedRows.reduce((acc, c) => acc + (c.exportRow.profit_cny || 0) * c.exportRow.qty, 0) : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            Excel 多功率批量报价表
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              真 .xlsx 原生格式 · 支持横向对比 &amp; 纵向明细
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            专门应对客户一次询问多个功率段报价的场景：批量选机型 → 统一配静音箱/拖车/电球/EXW·FOB·CIF/加价率 → 实时预览并一键导出专业 Excel 或复制发 WhatsApp。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEnclosureModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            箱体尺寸与价格表
          </button>
          <button
            type="button"
            onClick={handleCopyTextQuote}
            disabled={!computedRows.length}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedText ? '已复制文本' : '复制 WhatsApp 报价'}
          </button>
          <button
            type="button"
            onClick={handleCreateFormalOrder}
            disabled={!computedRows.length || creatingOrder}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {creatingOrder ? '转化中…' : '转为正式订单/PI'}
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={!computedRows.length || exporting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? '正在生成 Excel…' : '一键导出正式 Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg border border-slate-700">
          {toastMsg}
        </div>
      )}

      {/* Step 1: Quick Multi-Power Product Selector */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">1</span>
            批量挑选不同功率机型
            <span className="text-xs font-normal text-slate-400">（当前筛选命中 {filteredProducts.length} 款）</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400">快捷功率组：</span>
            <button
              type="button"
              onClick={() => handleQuickAddRange(15, 100)}
              className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-medium cursor-pointer"
            >
              + 20–100kW 常用档
            </button>
            <button
              type="button"
              onClick={() => handleQuickAddRange(100, 300)}
              className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-medium cursor-pointer"
            >
              + 100–300kW 中功率
            </button>
            <button
              type="button"
              onClick={() => handleQuickAddRange(200, 600)}
              className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-medium cursor-pointer"
            >
              + 200–600kW 大功率
            </button>
            {checkedIds.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  const picked = filteredProducts.filter((p) => checkedIds.has(p.id));
                  addProductsToQuote(picked);
                  setCheckedIds(new Set());
                }}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
              >
                + 加入已勾选 ({checkedIds.size})
              </button>
            )}
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {BRAND_FILTERS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBrandFilter(b.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition ${
                  brandFilter === b.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <div className="h-4 w-px bg-slate-200 hidden sm:block" />
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            {[
              { id: 'ALL', label: '全部功率' },
              { id: 'prime_100', label: '100%足功率' },
              { id: 'standard_80', label: '80%标配' },
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setPowerGradeFilter(g.id as any)}
                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                  powerGradeFilter === g.id ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="搜索功率或型号，如 20、50、200、PK..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Compact selectable product chips grid */}
        {loading ? (
          <div className="text-xs text-slate-400 py-4 text-center">正在加载机型库…</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-2 max-h-52 overflow-y-auto pr-1">
            {filteredProducts.map((p) => {
              const checked = checkedIds.has(p.id);
              const inListCount = rows.filter((r) => r.product.id === p.id).length;
              const isFull = isFullPowerProduct(p);
              return (
                <div
                  key={p.id}
                  className={`border rounded-lg p-2 flex flex-col justify-between gap-1.5 transition ${
                    checked
                      ? 'border-emerald-500 bg-emerald-50/60'
                      : inListCount > 0
                      ? 'border-blue-300 bg-blue-50/30'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <label className="flex items-center gap-1.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = new Set(checkedIds);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          setCheckedIds(next);
                        }}
                        className="accent-emerald-600 shrink-0"
                      />
                      <span className="text-xs font-bold text-slate-800 truncate" title={p.sku}>
                        {p.sku}
                      </span>
                    </label>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                        isFull ? 'bg-amber-100 text-amber-800 font-medium' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {isFull ? '足功' : '标配'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate" title={p.name_cn}>
                    {cleanKwDisplay(p)} / {cleanKvaDisplay(p)} · {engineBrandPair(p).cn}
                  </div>
                  <div className="flex items-center justify-between pt-0.5 border-t border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {isAdmin && p.cost_cny ? `底¥${Number(p.cost_cny).toLocaleString()}` : `$${Number(p.unit_price).toLocaleString()}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => addProductsToQuote([p])}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {inListCount > 0 ? `再加(${inListCount})` : '添加'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2: Comprehensive Pricing Controls (Trade Terms + Markup + Batch Enclosure/Trailer/Alternator) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
          <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">2</span>
          <SlidersHorizontal className="w-4 h-4 text-blue-600" />
          综合报价参数与批量配置（修改后全表实时重算）
        </div>

        {/* Row A: Trade Terms, Currency, FX, Markup, Rounding */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">报价方式（贸易条款）</label>
            <div className="flex gap-1">
              {(['EXW', 'FOB', 'CIF', 'CFR', 'DDP'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleChangeIncoterm(t)}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                    incoterm === t
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={port}
              onChange={(e) => setPort(e.target.value)}
              placeholder="交货地 / 港口（如 China Factory / Shanghai）"
              className="mt-1.5 w-full px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">报价币种 &amp; 实时汇率</label>
            <div className="flex gap-1.5">
              {(['USD', 'CNY'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    currency === c
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {c === 'USD' ? '美元 USD ($)' : '人民币 RMB (¥)'}
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <span className="text-[11px] text-slate-500 shrink-0">汇率:</span>
              <input
                type="number"
                step="0.01"
                value={fxRate}
                onChange={(e) => setFxRate(Number(e.target.value) || 6.71)}
                className="w-20 px-2 py-1 text-xs border border-slate-200 rounded-md bg-white font-mono"
              />
              <button
                type="button"
                onClick={handleRefreshFx}
                disabled={fxLoading}
                className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="刷新实时汇率"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fxLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">加价百分比 (%)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="1"
                min="0"
                max="200"
                value={markupPct}
                onChange={(e) => setMarkupPct(Number(e.target.value) || 0)}
                className="w-20 px-2 py-1.5 text-sm font-bold text-blue-700 border border-blue-300 rounded-md bg-white"
              />
              <span className="text-xs font-semibold text-slate-500">%</span>
            </div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {Array.from(new Set([sysDefaultMarkup, 10, 15, 18, 20, 25]))
                .sort((a, b) => a - b)
                .map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setMarkupPct(pct)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                      markupPct === pct ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {pct}%{pct === sysDefaultMarkup ? '·系统' : ''}
                  </button>
                ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {incoterm === 'EXW' ? '单价取整方式' : `${incoterm} 运杂/保费分摊 (¥/台)`}
            </label>
            {incoterm !== 'EXW' && (
              <input
                type="number"
                step="100"
                min="0"
                value={freightPerUnitCny}
                onChange={(e) => setFreightPerUnitCny(Number(e.target.value) || 0)}
                placeholder="例如国内港杂/海运分摊(元/台)"
                className="mb-1.5 w-full px-2 py-1 text-xs border border-amber-300 rounded-md bg-amber-50/40 font-mono"
              />
            )}
            <select
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value={1}>精确到整数 ({curSym}1)</option>
              <option value={10}>凑整十 ({curSym}10 · 推荐外贸)</option>
              <option value={50}>凑整五十 ({curSym}50)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">导出表格样式 &amp; 语言</label>
            <select
              value={layout}
              onChange={(e) => {
                const v = e.target.value as any;
                setLayout(v);
                if (v === 'vertical' || v === 'horizontal') setPreviewTab(v);
              }}
              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-medium"
            >
              <option value="both">双 Sheet 全含（纵向明细 + 横向对比）</option>
              <option value="horizontal">仅横向多功率对比价目表（如图 2）</option>
              <option value="vertical">仅纵向明细报价表（如图 1）</option>
            </select>
            <div className="flex gap-1 mt-1.5">
              {[
                { id: 'en', label: '英文外贸' },
                { id: 'zh', label: '中文国内' },
                { id: 'bi', label: '中英双语' },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLang(l.id as any)}
                  className={`flex-1 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                    lang === l.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row B: Batch Enclosure / Trailer / Alternator / Remarks */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-amber-900">批量箱体 / 拖车 / 电球统一配：</span>
              <div className="inline-flex bg-white border border-amber-200 rounded-lg p-0.5">
                {[
                  { id: 'open', label: '开架' },
                  { id: 'rainproof', label: '防雨罩' },
                  { id: 'silent', label: '静音箱' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBatchEnclosure(opt.id as EnclosureType)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      batchEnclosure === opt.id ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {batchEnclosure === 'silent' && (
                <>
                  <div className="inline-flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-amber-700" />
                    {THICKNESS_OPTIONS.map((th) => (
                      <button
                        key={th.value}
                        type="button"
                        onClick={() => setBatchThickness(th.value)}
                        className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                          batchThickness === th.value
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                  <select
                    value={batchStyle}
                    onChange={(e) => setBatchStyle(e.target.value as CanopyStyle)}
                    className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {CANOPY_STYLE_OPTIONS.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {batchEnclosure === 'rainproof' && (
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 text-sky-800 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchRainproofCtrlBox}
                    onChange={(e) => setBatchRainproofCtrlBox(e.target.checked)}
                    className="accent-sky-600"
                  />
                  另加控制箱 (+¥200/300)
                </label>
              )}

              <label
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                  batchTrailer ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={batchTrailer}
                  onChange={(e) => setBatchTrailer(e.target.checked)}
                  className="accent-indigo-600"
                />
                <Truck className="w-3.5 h-3.5" />
                加配移动拖车
              </label>

              <select
                value={batchAlt}
                onChange={(e) => setBatchAlt(e.target.value as any)}
                className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="default">发电机(电球)：按各机型默认标配</option>
                {ALTERNATOR_BRANDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    全切：{b.name_cn} ({b.name_en})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleApplyBatchToAll}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              批量应用到全部已选 ({rows.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-600">批量备注：</span>
            <input
              value={batchRemark}
              onChange={(e) => setBatchRemark(e.target.value)}
              placeholder="如：带空调、集装箱、1000L油箱（可点击右侧快捷标签累加）"
              className="flex-1 min-w-[220px] px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
            />
            {QUICK_REMARK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setBatchRemark((prev) => (prev ? `${prev}、${chip}` : chip))}
                className="px-2 py-0.5 rounded-full bg-white hover:bg-amber-100 border border-amber-200 text-[11px] text-amber-900 cursor-pointer"
              >
                +{chip}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Step 3: Selected Rows Fine-Tuning Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center">3</span>
            已选报价机型明细（支持单行独立微调箱体/电球/附加费/备注）
            <span className="text-xs font-normal text-slate-500">共 {computedRows.length} 行</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-600">
              清单合计：<strong className="text-blue-700 text-sm">{curSym}{sumAmount.toLocaleString()}</strong>
            </span>
            {isAdmin && computedRows.length > 0 && (
              <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-semibold">
                预估总毛利：¥{sumProfitCny.toLocaleString()}
              </span>
            )}
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => setRows([])}
                className="text-red-500 hover:text-red-700 text-xs cursor-pointer"
              >
                清空清单
              </button>
            )}
          </div>
        </div>

        {computedRows.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">
            请先在「第 1 步」勾选或点击添加需要报价的多个功率机型（例如点击「+ 20–100kW 常用档」立刻体验！）
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2 text-center w-10">#</th>
                  <th className="py-2 px-2 text-left min-w-[160px]">机型 / 功率</th>
                  <th className="py-2 px-2 text-left min-w-[230px]">箱体 / 拖车 / 档位</th>
                  <th className="py-2 px-2 text-left min-w-[165px]">发电机 (电球)</th>
                  {isAdmin && <th className="py-2 px-2 text-right min-w-[110px]">附加选配(¥)</th>}
                  <th className="py-2 px-2 text-center w-16">台数</th>
                  <th className="py-2 px-2 text-left min-w-[160px]">单行备注</th>
                  <th className="py-2 px-2 text-right min-w-[125px]">综合单价 ({currency})</th>
                  <th className="py-2 px-2 text-center w-24">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {computedRows.map((c, idx) => {
                  const r = c.raw;
                  const tier = getEnclosureTier(r.power_tier);
                  const availTh = getAvailableThicknesses(tier);
                  const availSt = getAvailableStyles(tier, r.thickness);
                  return (
                    <tr key={r.uid} className="hover:bg-slate-50/70 align-top">
                      <td className="py-2.5 px-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2.5 px-2">
                        <div className="font-bold text-slate-900">{r.product.sku}</div>
                        <div className="text-[11px] text-slate-600">
                          {c.exportRow.power_kw} / {c.exportRow.power_kva} · {c.exportRow.engine_brand_cn}
                        </div>
                        <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                          {c.exportRow.power_grade_cn}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <select
                            value={r.enclosure}
                            onChange={(e) => updateRow(r.uid, { enclosure: e.target.value as EnclosureType })}
                            className="border border-slate-200 rounded px-1.5 py-0.5 text-[11px] bg-white font-medium"
                          >
                            <option value="open">开架</option>
                            <option value="rainproof">防雨罩</option>
                            <option value="silent">静音箱</option>
                          </select>
                          {r.enclosure === 'silent' && (
                            <>
                              <select
                                value={r.thickness}
                                onChange={(e) => updateRow(r.uid, { thickness: e.target.value as CanopyThickness })}
                                className="border border-amber-200 rounded px-1 py-0.5 text-[11px] bg-amber-50/50"
                              >
                                {availTh.map((th) => (
                                  <option key={th} value={th}>
                                    {th}mm
                                  </option>
                                ))}
                              </select>
                              <select
                                value={r.canopy_style}
                                onChange={(e) => updateRow(r.uid, { canopy_style: e.target.value as CanopyStyle })}
                                className="border border-slate-200 rounded px-1 py-0.5 text-[11px] bg-white"
                              >
                                {availSt.map((st) => (
                                  <option key={st} value={st}>
                                    {CANOPY_STYLE_OPTIONS.find((x) => x.value === st)?.label.split('（')[0] || st}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                          {r.enclosure === 'rainproof' && tier.trailer.rainproofCtrlBoxCny > 0 && (
                            <label className="inline-flex items-center gap-0.5 text-[11px] text-sky-700 cursor-pointer ml-1">
                              <input
                                type="checkbox"
                                checked={r.rainproof_ctrl_box}
                                onChange={(e) => updateRow(r.uid, { rainproof_ctrl_box: e.target.checked })}
                                className="accent-sky-600"
                              />
                              +控制箱
                            </label>
                          )}
                          <label className="inline-flex items-center gap-0.5 text-[11px] text-indigo-700 cursor-pointer ml-1">
                            <input
                              type="checkbox"
                              checked={r.trailer}
                              onChange={(e) => updateRow(r.uid, { trailer: e.target.checked })}
                              className="accent-indigo-600"
                            />
                            拖车
                          </label>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-400 flex-wrap">
                          <span>档位:</span>
                          <select
                            value={r.power_tier}
                            onChange={(e) => updateRow(r.uid, { power_tier: e.target.value })}
                            className={`border rounded px-1 py-0.2 text-[10px] bg-white ${
                              c.tierMismatch ? 'border-amber-500 text-amber-700 font-bold' : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            {ENCLOSURE_TIERS.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                          {c.tierMismatch && (
                            <button
                              type="button"
                              onClick={() => updateRow(r.uid, { power_tier: c.autoTier })}
                              className="text-amber-600 hover:underline font-semibold cursor-pointer"
                            >
                              重置({getEnclosureTier(c.autoTier).label})
                            </button>
                          )}
                          {isAdmin && c.encCalc.addonCostCny > 0 && (
                            <span className="text-amber-700 ml-1">+¥{c.encCalc.addonCostCny.toLocaleString()}</span>
                          )}
                        </div>
                        {(c.encCalc.canopyDimMm || c.encCalc.containerWarningCn) && (
                          <div className="text-[10px] text-slate-500 font-mono leading-tight">
                            {c.encCalc.canopyDimMm && (
                              <span>
                                {c.encCalc.canopyDimMm}mm · {c.encCalc.suggestedCbm}CBM
                                {c.encCalc.addonWeightKg > 0 ? ` · +${c.encCalc.weightEstimated ? '约' : ''}${c.encCalc.addonWeightKg}kg` : ''}
                              </span>
                            )}
                            {c.encCalc.containerWarningCn && (
                              <div className="text-rose-600 font-sans font-medium mt-0.5">
                                ⚠ {c.encCalc.containerWarningCn}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 space-y-1">
                        <select
                          value={r.alternator_brand_id}
                          onChange={(e) =>
                            updateRow(r.uid, {
                              alternator_brand_id: e.target.value as AlternatorBrandId,
                              alternator_manual_delta_cny: 0,
                            })
                          }
                          className="w-full border border-slate-200 rounded px-1.5 py-0.5 text-[11px] bg-white"
                        >
                          {ALTERNATOR_BRANDS.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name_cn}
                              {b.id === r.default_alternator_id ? ' (标配)' : ''}
                            </option>
                          ))}
                        </select>
                        {c.altMissing && isAdmin && (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-amber-600">手填差价¥:</span>
                            <input
                              type="number"
                              value={r.alternator_manual_delta_cny || ''}
                              onChange={(e) => updateRow(r.uid, { alternator_manual_delta_cny: Number(e.target.value) || 0 })}
                              placeholder="±元"
                              className="w-16 border border-amber-300 rounded px-1 py-0.2 text-[10px]"
                            />
                          </div>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-2 text-right">
                          <input
                            type="number"
                            step="100"
                            value={r.extra_cost_cny || ''}
                            onChange={(e) => updateRow(r.uid, { extra_cost_cny: Number(e.target.value) || 0 })}
                            placeholder="0"
                            className="w-20 text-right border border-slate-200 rounded px-1.5 py-0.5 text-[11px] font-mono"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min="1"
                          value={r.qty}
                          onChange={(e) => updateRow(r.uid, { qty: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-12 text-center border border-slate-200 rounded py-0.5 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          value={r.remarks}
                          onChange={(e) => updateRow(r.uid, { remarks: e.target.value })}
                          placeholder="如：带ATS、1000L油箱"
                          className="w-full border border-slate-200 rounded px-1.5 py-0.5 text-[11px]"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <div className="text-sm font-bold text-blue-700 font-mono">
                          {curSym}
                          {c.exportRow.unit_price.toLocaleString()}
                        </div>
                        {isAdmin && c.exportRow.total_cost_cny ? (
                          <div className="text-[10px] text-slate-500">
                            底¥{Math.round(c.exportRow.total_cost_cny).toLocaleString()} · 利
                            <span className="text-emerald-700 font-semibold">¥{(c.exportRow.profit_cny || 0).toLocaleString()}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveRow(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="上移"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRow(idx, 1)}
                            disabled={idx === computedRows.length - 1}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="下移"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => addProductsToQuote([r.product])}
                            className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                            title="复制此行做不同配置对比"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((x) => x.uid !== r.uid))}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="删除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Step 4: Live WYSIWYG Preview + Sheet Metadata + Export */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center">4</span>
            所见即所得 Excel 效果预览与导出设置
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreviewTab('horizontal')}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                previewTab === 'horizontal' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
              }`}
            >
              横向多功率对比预览（如图 2）
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('vertical')}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                previewTab === 'vertical' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
              }`}
            >
              纵向明细报价预览（如图 1）
            </button>
          </div>
        </div>

        {/* Extra header/terms inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="表头标题（留空自动生成：DIESEL GENERATOR PRICE LIST）"
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
          <input
            value={buyerCompany}
            onChange={(e) => setBuyerCompany(e.target.value)}
            placeholder="客户公司名（可选）"
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
          <input
            value={paymentTerms}
            onChange={(e) => setPaymentTerms(e.target.value)}
            placeholder="付款方式"
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
          <input
            value={deliveryTime}
            onChange={(e) => setDeliveryTime(e.target.value)}
            placeholder="交货周期"
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              有效期(天):
              <input
                type="number"
                value={validityDays}
                onChange={(e) => setValidityDays(Number(e.target.value) || 15)}
                className="w-14 px-1.5 py-0.5 border border-slate-200 rounded"
              />
            </label>
            <input
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              placeholder="底部补充说明（可选）"
              className="w-64 px-2 py-1 border border-slate-200 rounded"
            />
            {isAdmin && (
              <label className="inline-flex items-center gap-1.5 text-red-700 font-medium cursor-pointer bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                <input
                  type="checkbox"
                  checked={includeInternalSheet}
                  onChange={(e) => setIncludeInternalSheet(e.target.checked)}
                  className="accent-red-600"
                />
                <AlertTriangle className="w-3.5 h-3.5" />
                附带 Sheet「内部底价与利润核算」（发客户时请勿勾选）
              </label>
            )}
          </div>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={!computedRows.length || exporting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? '正在生成 .xlsx…' : '导出正式 Excel (.xlsx)'}
          </button>
        </div>

        {/* Live Table Preview */}
        {computedRows.length > 0 && (
          <div className="border border-slate-200 rounded-xl p-4 bg-white overflow-x-auto">
            <div className="text-base font-bold text-slate-900 mb-1">
              {title.trim() || (lang === 'zh' ? '柴油发电机组综合报价表' : 'DIESEL GENERATOR PRICE LIST')}
            </div>
            <div className="text-xs text-slate-500 mb-3">
              {incoterm} {port} · {currency === 'CNY' ? 'Chinese Yuan (RMB)' : 'US Dollars (USD)'}
              {buyerCompany ? ` · Buyer: ${buyerCompany}` : ''}
            </div>

            {previewTab === 'horizontal' ? (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-blue-900 bg-blue-900 text-white">
                    <th className="py-2 px-3 text-left font-bold min-w-[140px]">
                      {lang === 'zh' ? '参数项' : 'Specification'}
                    </th>
                    {computedRows.map((c) => (
                      <th key={c.raw.uid} className="py-2 px-3 text-center font-bold min-w-[125px]">
                        {c.exportRow.power_kva}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-600">{lang === 'zh' ? '输出功率' : 'Output Power'}</td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2 px-3 text-center text-slate-900">
                        {c.exportRow.power_kw}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-600">{lang === 'zh' ? '发动机品牌' : 'Engine Brand'}</td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2 px-3 text-center text-slate-900">
                        {lang === 'zh' ? c.exportRow.engine_brand_cn : c.exportRow.engine_brand_en}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-600">{lang === 'zh' ? '发电机品牌' : 'Alternator Brand'}</td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2 px-3 text-center text-slate-900">
                        {lang === 'zh' ? c.exportRow.alternator_brand_cn : c.exportRow.alternator_brand_en}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-600">{lang === 'zh' ? '箱体 / 配置' : 'Enclosure'}</td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2 px-3 text-center text-slate-900">
                        {lang === 'zh' ? c.exportRow.enclosure_cn : c.exportRow.enclosure_en}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-slate-600">{lang === 'zh' ? '贸易条款' : 'Trade Terms'}</td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2 px-3 text-center text-slate-700">
                        {incoterm} {port}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-amber-50 border-t-2 border-amber-300">
                    <td className="py-2.5 px-3 font-bold text-amber-900">
                      {lang === 'zh' ? `单价 (${currency})` : `Total Price (${currency})`}
                    </td>
                    {computedRows.map((c) => (
                      <td key={c.raw.uid} className="py-2.5 px-3 text-center font-bold text-sm text-blue-900 font-mono">
                        {curSym}
                        {c.exportRow.unit_price.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs border border-slate-300 border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-2.5 border border-slate-700 text-left">{lang === 'zh' ? '产品名称' : 'Product / Model'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-center">{lang === 'zh' ? '功率' : 'Power'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-center">{lang === 'zh' ? '发动机品牌' : 'Engine'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-center">{lang === 'zh' ? '发电机品牌' : 'Alternator'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-center">{lang === 'zh' ? '箱体/拖车配置' : 'Enclosure'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-right">{lang === 'zh' ? `单价(${currency}/台)` : `Unit Price (${currency})`}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-center">{lang === 'zh' ? '台数' : 'Qty'}</th>
                    <th className="py-2 px-2.5 border border-slate-700 text-left">{lang === 'zh' ? '备注' : 'Remarks'}</th>
                  </tr>
                </thead>
                <tbody>
                  {computedRows.map((c, idx) => (
                    <tr key={c.raw.uid} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="py-2 px-2.5 border border-slate-200 font-medium text-slate-900">
                        <div>{lang === 'zh' ? c.exportRow.name_cn : c.exportRow.name_en}</div>
                        <div className="text-[11px] text-slate-500">{c.exportRow.sku}</div>
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-center">
                        {c.exportRow.power_kw} / {c.exportRow.power_kva}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-center">
                        {lang === 'zh' ? c.exportRow.engine_brand_cn : c.exportRow.engine_brand_en}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-center">
                        {lang === 'zh' ? c.exportRow.alternator_brand_cn : c.exportRow.alternator_brand_en}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-center">
                        {lang === 'zh' ? c.exportRow.enclosure_cn : c.exportRow.enclosure_en}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-right font-bold text-blue-800 font-mono">
                        {curSym}
                        {c.exportRow.unit_price.toLocaleString()}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-200 text-center">{c.exportRow.qty}</td>
                      <td className="py-2 px-2.5 border border-slate-200 text-slate-600">{c.exportRow.remarks || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      <EnclosurePriceModal
        open={enclosureModalOpen}
        onClose={() => setEnclosureModalOpen(false)}
        isAdmin={isAdmin}
        currency={currency}
        fxRate={fxRate}
        markupPct={markupPct}
      />
    </div>
  );
}
