import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Save,
  Download,
  Loader2,
  Plus,
  Trash2,
  Palette,
  Globe,
  CheckCircle2,
  FileText,
  Edit3,
  Eye,
  Ship,
  Scale,
  RotateCcw,
  Mail,
  FileSpreadsheet,
  Sparkles,
  AlertTriangle,
  Copy,
  X,
  Image as ImageIcon,
  Building2,
  Zap,
  Volume2,
  Truck,
  SlidersHorizontal,
  Cpu,
} from 'lucide-react';
import { api, resolveAssetUrl } from '../api';
import { DOC_THEMES, getDocTheme } from '../data/themes';
import { DOC_LANGUAGES, getDocLang, numberToEnglishWords } from '../data/docI18n';
import { CONTRACT_TEMPLATES, getContractTemplate, parseCustomClauses, type ContractClause } from '../data/contractTemplates';
import {
  ENCLOSURE_TIERS,
  THICKNESS_OPTIONS,
  CANOPY_STYLE_OPTIONS,
  applyEnclosureToSpecs,
  calcEnclosurePricing,
  detectPowerTierFromText,
  getAvailableStyles,
  getAvailableThicknesses,
  parseItemEnclosureConfig,
  type CanopyStyle,
  type CanopyThickness,
  type EnclosureType,
} from '../data/enclosurePricing';
import { buildOutreachTemplate, evaluateContainer, exportOrderToExcel, parseInquiryText } from '../utils/tradeTools';
import { OrderExtrasPanel } from './OrderExtrasPanel';
import {
  parseOrderFeeBreakdown,
  computeOrderFees,
  cleanBreakdownForIncoterm,
  buildFeePatch,
  buildDocumentFeePrintLines,
  getFeeMeta,
  type FeeKey,
  type FeeInputCurrency,
  type OrderFeeBreakdown,
} from '../utils/orderFees';
import { ContractAnnexes } from './ContractAnnexes';
import { ProductPickerModal } from './ProductPickerModal';
import { LibraryImagePickerModal } from './LibraryImagePickerModal';
import { AutoTextarea } from './AutoTextarea';
import { CustomerPickerModal } from './CustomerPickerModal';
import { EnclosurePriceModal } from './EnclosurePriceModal';
import { AlternatorPriceModal } from './AlternatorPriceModal';
import {
  ALTERNATOR_BRANDS,
  applyAlternatorToSpecs,
  getAlternatorBrand,
  lookupAlternatorDeltaCny,
  type AlternatorBrandId,
  type AlternatorPriceEntry,
} from '../data/alternatorConfig';
import type { CompanyProfile, Customer, ItemEnclosureConfig, Order, OrderItem, OrderStatus, Product } from '../types';

type DocTab = 'quotation' | 'pi' | 'sc' | 'ci' | 'pl' | 'customs' | 'auth';

const DOC_TABS: { id: DocTab; label: string; prefix: string }[] = [
  { id: 'quotation', label: '报价单 QT', prefix: 'QT' },
  { id: 'pi', label: '形式发票 PI', prefix: 'PI' },
  { id: 'sc', label: '销售合同 SC', prefix: 'SC' },
  { id: 'ci', label: '商业发票 CI', prefix: 'CI' },
  { id: 'pl', label: '装箱单 PL', prefix: 'PL' },
  { id: 'customs', label: '报关单草单', prefix: 'CD' },
  { id: 'auth', label: '报关委托书', prefix: 'PA' },
];

interface Props {
  orderId: number | null;
  initialProduct?: Product | null;
  isAdmin: boolean;
  onBack: () => void;
  onSaved: (order: Order) => void;
}

function makeEmptyOrder(): Order {
  return {
    id: 0,
    doc_no: '',
    customer_id: null,
    buyer_company: '',
    buyer_contact: '',
    buyer_email: '',
    buyer_phone: '',
    buyer_address: '',
    buyer_country: '',
    buyer_tax_id: '',
    status: 'quoted',
    incoterm: 'EXW',
    currency: 'USD',
    port_of_loading: 'China Factory (Ex Works)',
    port_of_discharge: '',
    transport_mode: 'By Sea',
    payment_terms: '50% T/T deposit in advance, 50% balance before shipment',
    delivery_time: '7-15 days after receiving 50% deposit',
    validity_days: 30,
    shipping_marks: 'N/M',
    bl_no: '',
    vessel_voyage: '',
    etd: '',
    eta: '',
    freight_cost: 0,
    insurance_cost: 0,
    fee_breakdown_json: '',
    discount: 0,
    total_amount: 0,
    deposit_paid: 0,
    balance_paid: 0,
    theme_id: 'classic-blue',
    doc_lang: 'en',
    contract_template: 'full-en',
    contract_clauses: '',
    notes: '',
    items: [],
  };
}

export const DocumentStudio: React.FC<Props> = ({ orderId, initialProduct, isAdmin, onBack, onSaved }) => {
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [order, setOrder] = useState<Order>(makeEmptyOrder());
  const [activeDoc, setActiveDoc] = useState<DocTab>('quotation');
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [saving, setSaving] = useState(false);
  const [savedTip, setSavedTip] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [editingClauses, setEditingClauses] = useState(false);
  const [showLogo, setShowLogo] = useState(true);
  const [showStamp, setShowStamp] = useState(true);
  const [showPhotos, setShowPhotos] = useState(true);

  // Modals: Inquiry Parser & Email/WA Outreach
  const [inquiryModal, setInquiryModal] = useState(false);
  const [inquiryText, setInquiryText] = useState('');
  const [inquiryResultTip, setInquiryResultTip] = useState('');

  const [emailModal, setEmailModal] = useState(false);
  const [emailType, setEmailType] = useState<'email_quote' | 'whatsapp_quote' | 'email_pi'>('email_quote');
  const [copiedTip, setCopiedTip] = useState(false);

  // 4-step Export SOP Redline Check (internal helper, never printed unless user clicks apply)
  const [sopDuty, setSopDuty] = useState('Standby / Backup (<10h/day)');
  const [sopVolt, setSopVolt] = useState('400/230V');
  const [sopFreq, setSopFreq] = useState('50Hz / 1500RPM');
  const [sopCanopy, setSopCanopy] = useState('Open Type');
  const [prodPickerQuery, setProdPickerQuery] = useState('');
  const [prodPickerOpen, setProdPickerOpen] = useState(false);
  const [custPickerOpen, setCustPickerOpen] = useState(false);
  const [itemImgPickerIdx, setItemImgPickerIdx] = useState<number | null>(null);
  const [enclosureModalOpen, setEnclosureModalOpen] = useState(false);
  const [altPriceModalOpen, setAltPriceModalOpen] = useState(false);
  const [altPricingRows, setAltPricingRows] = useState<
    { brand_id: string; power_tier: string; delta_cny?: number; delta_sell: number; configured: boolean }[]
  >([]);
  const [liveFxRate, setLiveFxRate] = useState<number>(6.70);

  const loadAltPricing = (cur: string) => {
    api
      .getAlternatorPricing(cur)
      .then((res) => setAltPricingRows(res.items || []))
      .catch(() => {});
  };

  useEffect(() => {
    const cur = String(order.currency || 'USD').toUpperCase();
    loadAltPricing(cur);
    if (cur === 'CNY') {
      setLiveFxRate(1);
      return;
    }
    api
      .getFxRate(cur, false)
      .then((res) => {
        if (res && res.rate > 0) setLiveFxRate(res.rate);
      })
      .catch(() => {});
  }, [order.currency]);

  const effectiveFxRate = useMemo(() => {
    const cur = String(order.currency || 'USD').toUpperCase();
    if (cur === 'CNY') return 1;
    const ordRate = Number(order.exchange_rate || 0);
    if (ordRate > 0 && ordRate !== 7.25) return ordRate;
    return liveFxRate > 0 ? liveFxRate : 6.70;
  }, [order.currency, order.exchange_rate, liveFxRate]);

  const systemMarkupPct = useMemo(() => {
    if (
      company?.default_markup_pct !== undefined &&
      company?.default_markup_pct !== null &&
      Number.isFinite(Number(company.default_markup_pct))
    ) {
      return Number(company.default_markup_pct);
    }
    const priced = products.find(
      (p) => Number(p.cost_cny || 0) > 0 && p.markup_pct !== undefined && p.markup_pct !== null && Number.isFinite(Number(p.markup_pct))
    );
    if (priced) return Number(priced.markup_pct);
    return 18;
  }, [company?.default_markup_pct, products]);

  const addedCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const it of order.items || []) {
      if (it.product_id) {
        map[it.product_id] = (map[it.product_id] || 0) + Number(it.quantity || 1);
      }
    }
    return map;
  }, [order.items]);

  const applySopToNotes = () => {
    const line = `Confirmed Technical Baseline: Voltage ${sopVolt}, Frequency ${sopFreq}, Enclosure: ${sopCanopy}, Duty: ${sopDuty}, Radiator: 40°C Aluminum (standard).`;
    const prev = (order.notes || '').trim();
    const cleaned = prev.replace(/Confirmed Technical Baseline:[^\n]*/g, '').trim();
    setOrder({ ...order, notes: cleaned ? `${line}\n${cleaned}` : line });
  };

  const [fxRefreshing, setFxRefreshing] = useState(false);

  const handleRefreshFeeFx = async () => {
    const cur = String(order.currency || 'USD').toUpperCase();
    if (cur === 'CNY') return;
    setFxRefreshing(true);
    try {
      const res = await api.getFxRate(cur, true);
      if (res && res.rate > 0) {
        setLiveFxRate(res.rate);
        setOrder((prev) => {
          const bd = parseOrderFeeBreakdown(prev);
          return { ...prev, exchange_rate: res.rate, ...buildFeePatch(prev, bd, res.rate) };
        });
      }
    } catch {
      // ignore
    } finally {
      setFxRefreshing(false);
    }
  };

  const handleChangeIncoterm = (nextTerm: string) => {
    const term = nextTerm.toUpperCase();
    setOrder((prev) => {
      const curPort = (prev.port_of_loading || '').trim();
      const isFactoryText = !curPort || /factory|ex\s*works|工厂/i.test(curPort);
      const isDefaultPort = /shanghai|qingdao/i.test(curPort);
      const cleanedBd = cleanBreakdownForIncoterm(parseOrderFeeBreakdown(prev), term);
      const feePatch = buildFeePatch(prev, cleanedBd, effectiveFxRate, term);

      if (term === 'EXW') {
        return {
          ...prev,
          incoterm: 'EXW',
          port_of_loading: !curPort || isDefaultPort ? 'China Factory (Ex Works)' : curPort,
          ...feePatch,
        };
      }
      if (term === 'FOB') {
        return {
          ...prev,
          incoterm: 'FOB',
          port_of_loading: isFactoryText ? 'Shanghai, China' : curPort,
          ...feePatch,
        };
      }
      return {
        ...prev,
        incoterm: term,
        port_of_loading: isFactoryText ? 'Shanghai, China' : curPort,
        ...feePatch,
      };
    });
  };

  useEffect(() => {
    Promise.all([api.getCompany(), api.getCustomers(), api.getProducts()]).then(([comp, custs, prods]) => {
      setCompany(comp);
      setShowLogo(comp?.show_logo !== 0);
      setCustomers(custs);
      setProducts(prods);
    });
  }, []);

  useEffect(() => {
    if (orderId) {
      api.getOrder(orderId).then((data) => {
        setOrder({ ...data, items: data.items || [] });
      });
    } else if (initialProduct) {
      const p = initialProduct;
      const preItem: OrderItem = {
        product_id: p.id,
        sku: p.sku,
        name_en: p.name_en,
        name_cn: p.name_cn,
        specs: p.specs,
        hs_code: p.hs_code,
        customs_elements: p.customs_elements,
        image_url: p.image_url,
        quantity: 1,
        unit: p.unit || 'SET',
        unit_price: p.unit_price,
        amount: p.unit_price,
        packing_type: p.packing_type || 'Plywood Case',
        packages: 1,
        cbm_unit: p.cbm,
        nw_unit: p.net_weight,
        gw_unit: p.gross_weight,
        cost_cny: p.cost_cny || 0,
      };
      preItem.config_json = JSON.stringify(
        parseItemEnclosureConfig(preItem, p, effectiveFxRate, p.markup_pct ?? systemMarkupPct)
      );
      setOrder({ ...makeEmptyOrder(), items: [preItem], total_amount: p.unit_price });
    } else {
      setOrder(makeEmptyOrder());
    }
  }, [orderId, initialProduct]);

  const items = order.items || [];
  const hasAnyPhoto = useMemo(() => items.some((it) => Boolean(it.image_url?.trim())), [items]);

  const feeBreakdown = useMemo(
    () => parseOrderFeeBreakdown(order),
    [order.fee_breakdown_json, order.incoterm, order.freight_cost, order.insurance_cost, order.domestic_cost_cny]
  );

  const computedFees = useMemo(
    () => computeOrderFees(feeBreakdown, order.incoterm, order.currency, effectiveFxRate),
    [feeBreakdown, order.incoterm, order.currency, effectiveFxRate]
  );

  const updateFeeBreakdown = (updater: (prev: OrderFeeBreakdown) => OrderFeeBreakdown) => {
    setOrder((prev) => {
      const curBd = parseOrderFeeBreakdown(prev);
      const nextBd = updater(curBd);
      return { ...prev, ...buildFeePatch(prev, nextBd, effectiveFxRate) };
    });
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unit_price || 0), 0);
    const grandTotal = Math.max(
      0,
      Number((subtotal + computedFees.freightCost + computedFees.insuranceCost - Number(order.discount || 0)).toFixed(2))
    );
    const totalQty = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
    const totalPackages = items.reduce((s, it) => s + Number(it.packages || 0), 0);
    const totalCbm = items.reduce((s, it) => s + Number(it.cbm_unit || 0) * Number(it.quantity || 0), 0);
    const totalNw = items.reduce((s, it) => s + Number(it.nw_unit || 0) * Number(it.quantity || 0), 0);
    const totalGw = items.reduce((s, it) => s + Number(it.gw_unit || 0) * Number(it.quantity || 0), 0);
    return { subtotal, grandTotal, totalQty, totalPackages, totalCbm, totalNw, totalGw };
  }, [items, computedFees.freightCost, computedFees.insuranceCost, order.discount]);

  const theme = getDocTheme(order.theme_id);
  const lang = getDocLang(order.doc_lang);
  const contractTpl = getContractTemplate(order.contract_template);
  const customClauses = useMemo(() => parseCustomClauses(order.contract_clauses), [order.contract_clauses]);
  const activeClauses: ContractClause[] = useMemo(() => {
    if (contractTpl.id === 'compact') return [];
    return customClauses || contractTpl.buildClauses(order, company);
  }, [contractTpl, customClauses, order, company]);

  const handleSelectContractTemplate = (tplId: string) => {
    setOrder({ ...order, contract_template: tplId, contract_clauses: '' });
    setEditingClauses(false);
  };

  // Unified language switch controlling all 7 documents (including auto-switching SC full-zh <-> full-en)
  const handleChangeDocLang = (nextLang: string) => {
    setOrder((prev) => {
      let nextTpl = prev.contract_template || 'full-en';
      if (nextLang === 'zh' && (nextTpl === 'full-en' || nextTpl === 'standard-tt')) {
        nextTpl = 'full-zh';
      } else if (nextLang !== 'zh' && nextTpl === 'full-zh') {
        nextTpl = 'full-en';
      }
      return {
        ...prev,
        doc_lang: nextLang,
        contract_template: nextTpl,
        contract_clauses: nextTpl !== prev.contract_template ? '' : prev.contract_clauses,
      };
    });
  };

  const handleUpdateClause = (idx: number, patch: Partial<ContractClause>) => {
    const base = activeClauses.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    setOrder({ ...order, contract_clauses: JSON.stringify(base) });
  };

  const handleAddClause = () => {
    const base = [...activeClauses, { title: `Article ${activeClauses.length + 1}. Additional Terms`, body: '' }];
    setOrder({ ...order, contract_clauses: JSON.stringify(base) });
  };

  const handleRemoveClause = (idx: number) => {
    const base = activeClauses.filter((_, i) => i !== idx);
    setOrder({ ...order, contract_clauses: JSON.stringify(base) });
  };

  const handleResetClauses = () => {
    setOrder({ ...order, contract_clauses: '' });
  };

  const derivedDocNo = (tab: DocTab) => {
    const base = order.doc_no || 'GT-NEW';
    const prefix = DOC_TABS.find((t) => t.id === tab)?.prefix || 'GT';
    return base.startsWith('GT-') ? `${prefix}-${base.slice(3)}` : `${prefix}-${base}`;
  };

  const handleSelectCustomer = (custIdStr: string) => {
    if (!custIdStr) {
      setOrder({ ...order, customer_id: null });
      return;
    }
    const c = customers.find((x) => x.id === Number(custIdStr));
    if (!c) return;
    setOrder({
      ...order,
      customer_id: c.id,
      buyer_company: c.company_name,
      buyer_contact: c.contact_name,
      buyer_email: c.email,
      buyer_phone: c.phone || c.whatsapp,
      buyer_address: c.address,
      buyer_country: c.country,
      buyer_tax_id: c.tax_id,
      port_of_discharge: c.port_of_discharge || order.port_of_discharge,
      currency: c.currency || order.currency,
    });
  };

  const handleAddProductObj = (p: Product) => {
    setOrder((prev) => {
      const curItems = prev.items || [];
      const existIdx = curItems.findIndex((it) => it.product_id === p.id);
      if (existIdx >= 0) {
        const nextItems = curItems.map((it, idx) => {
          if (idx !== existIdx) return it;
          const qty = Number(it.quantity || 1) + 1;
          return { ...it, quantity: qty, amount: Number((qty * Number(it.unit_price || 0)).toFixed(2)) };
        });
        return { ...prev, items: nextItems };
      }
      const newItem: OrderItem = {
        product_id: p.id,
        sku: p.sku,
        name_en: p.name_en,
        name_cn: p.name_cn,
        specs: p.specs,
        hs_code: p.hs_code,
        customs_elements: p.customs_elements,
        image_url: p.image_url,
        quantity: 1,
        unit: p.unit || 'SET',
        unit_price: p.unit_price,
        amount: p.unit_price,
        packing_type: p.packing_type || 'Plywood Case',
        packages: 1,
        cbm_unit: p.cbm,
        nw_unit: p.net_weight,
        gw_unit: p.gross_weight,
        cost_cny: p.cost_cny || 0,
      };
      newItem.config_json = JSON.stringify(
        parseItemEnclosureConfig(newItem, p, effectiveFxRate, p.markup_pct ?? systemMarkupPct)
      );
      return { ...prev, items: [...curItems, newItem] };
    });
  };

  const handleAddBlankItem = () => {
    setOrder({
      ...order,
      items: [
        ...items,
        {
          sku: '',
          name_en: '',
          name_cn: '',
          specs: '',
          hs_code: '8502110000',
          customs_elements: '',
          image_url: '',
          quantity: 1,
          unit: 'SET',
          unit_price: 0,
          amount: 0,
          packing_type: 'Plywood Case',
          packages: 1,
          cbm_unit: 0,
          nw_unit: 0,
          gw_unit: 0,
        },
      ],
    });
  };

  const computeAlternatorDelta = (
    cfg: ItemEnclosureConfig,
    currency: string,
    fxRate: number,
    markupPct: number
  ): {
    altCostCny: number;
    altUnitPrice: number;
    isConfigured: boolean;
    isManual: boolean;
    changed: boolean;
  } => {
    const defId = (cfg.default_alternator_id || 'weineng') as AlternatorBrandId;
    const selId = (cfg.alternator_brand_id || defId) as AlternatorBrandId;
    if (selId === defId) {
      return { altCostCny: 0, altUnitPrice: 0, isConfigured: true, isManual: false, changed: false };
    }
    const cur = String(currency || 'USD').toUpperCase();
    const safeMarkup = Number.isFinite(Number(markupPct)) ? Number(markupPct) : systemMarkupPct;
    const mult = 1 + safeMarkup / 100;
    const rate = fxRate > 0 ? fxRate : 6.71;

    if (isAdmin) {
      const tableEntries: AlternatorPriceEntry[] = altPricingRows.map((r) => ({
        brand_id: r.brand_id as AlternatorBrandId,
        power_tier: r.power_tier,
        delta_cny: Number(r.delta_cny || 0),
      }));
      const res = lookupAlternatorDeltaCny({
        powerTier: cfg.power_tier,
        defaultBrandId: defId,
        selectedBrandId: selId,
        table: tableEntries,
        manualDeltaCny: Number(cfg.alternator_manual_delta_cny || 0),
      });
      const altUnitPrice =
        res.deltaCny !== 0
          ? cur === 'CNY'
            ? Math.round(res.deltaCny * mult)
            : Math.round((res.deltaCny / rate) * mult)
          : 0;
      return {
        altCostCny: res.deltaCny,
        altUnitPrice,
        isConfigured: res.isTableConfigured,
        isManual: res.isManual,
        changed: true,
      };
    }

    // Sales role: use role-safe delta_sell from server (zero CNY exposed)
    const getSellVal = (bid: AlternatorBrandId): number | null => {
      if (bid === 'weineng') return 0;
      const hit = altPricingRows.find((r) => r.brand_id === bid && r.power_tier === cfg.power_tier);
      if (!hit || !hit.configured) return null;
      return Number(hit.delta_sell || 0);
    };
    const selSell = getSellVal(selId);
    const defSell = getSellVal(defId);
    if (selSell === null || defSell === null) {
      return { altCostCny: 0, altUnitPrice: 0, isConfigured: false, isManual: false, changed: true };
    }
    return {
      altCostCny: 0,
      altUnitPrice: Math.round(selSell - defSell),
      isConfigured: true,
      isManual: false,
      changed: true,
    };
  };

  const updateItem = (idx: number, patch: Partial<OrderItem>) => {
    const next = items.map((it, i) => {
      if (i !== idx) return it;
      const merged = { ...it, ...patch };
      // If user manually edits unit_price / cost_cny / cbm_unit / nw_unit / gw_unit while config exists, sync base snapshot cleanly
      if (
        merged.config_json &&
        (patch.unit_price !== undefined ||
          patch.cost_cny !== undefined ||
          patch.cbm_unit !== undefined ||
          patch.nw_unit !== undefined ||
          patch.gw_unit !== undefined)
      ) {
        try {
          const cfg = JSON.parse(merged.config_json) as ItemEnclosureConfig;
          if (patch.unit_price !== undefined) {
            const totalAddons = Number(cfg.addon_unit_price || 0) + Number(cfg.alternator_unit_price || 0);
            cfg.base_unit_price = Math.max(0, Number((Number(patch.unit_price) - totalAddons).toFixed(2)));
          }
          if (patch.cost_cny !== undefined) {
            const totalCostAddons = Number(cfg.addon_cost_cny || 0) + Number(cfg.alternator_cost_cny || 0);
            cfg.base_cost_cny = Math.max(0, Number((Number(patch.cost_cny) - totalCostAddons).toFixed(2)));
          }
          if (patch.cbm_unit !== undefined && cfg.enclosure === 'open' && !cfg.trailer) {
            cfg.base_cbm_unit = Number(patch.cbm_unit) || 0;
          }
          if (patch.nw_unit !== undefined) {
            const addonWt = Number(cfg.addon_weight_kg || 0);
            cfg.base_nw_unit = Math.max(0, Math.round(Number(patch.nw_unit) - addonWt));
          }
          if (patch.gw_unit !== undefined) {
            const addonWt = Number(cfg.addon_weight_kg || 0);
            cfg.base_gw_unit = Math.max(0, Math.round(Number(patch.gw_unit) - addonWt));
          }
          merged.config_json = JSON.stringify(cfg);
        } catch {
          // ignore
        }
      }
      merged.amount = Number((Number(merged.quantity || 0) * Number(merged.unit_price || 0)).toFixed(2));
      return merged;
    });
    setOrder({ ...order, items: next });
  };

  const handleChangeItemEnclosure = (idx: number, patch: Partial<ItemEnclosureConfig>) => {
    const next = items.map((it, i) => {
      if (i !== idx) return it;
      const prod = products.find((p) => p.id === it.product_id) || null;
      const curCfg = parseItemEnclosureConfig(it, prod, effectiveFxRate, prod?.markup_pct ?? systemMarkupPct);
      const mergedPatch: Partial<ItemEnclosureConfig> = { ...patch };
      // Clear manual override when switching to a different alternator brand
      if (patch.alternator_brand_id && patch.alternator_brand_id !== curCfg.alternator_brand_id && patch.alternator_manual_delta_cny === undefined) {
        mergedPatch.alternator_manual_delta_cny = 0;
      }
      const markupPct = curCfg.markup_pct ?? prod?.markup_pct ?? systemMarkupPct;
      const res = calcEnclosurePricing(
        { ...curCfg, ...mergedPatch },
        { currency: order.currency, fxRate: effectiveFxRate, markupPct },
        curCfg.enclosure
      );
      const altCalc = computeAlternatorDelta(res.config, order.currency, effectiveFxRate, markupPct);
      const finalCfg: ItemEnclosureConfig = {
        ...res.config,
        alternator_cost_cny: altCalc.altCostCny,
        alternator_unit_price: altCalc.altUnitPrice,
      };
      const nextUnitPrice = Math.max(
        0,
        Number((finalCfg.base_unit_price + res.addonUnitPrice + altCalc.altUnitPrice).toFixed(2))
      );
      const qty = Number(it.quantity || 1);
      let nextSpecs = applyEnclosureToSpecs(it.specs, res.specLineEn);
      if (patch.alternator_brand_id !== undefined && prod?.category !== 'Portable Series') {
        nextSpecs = applyAlternatorToSpecs(
          nextSpecs,
          (finalCfg.alternator_brand_id || 'weineng') as AlternatorBrandId,
          finalCfg.alternator_suffix || ''
        );
      }
      const baseNw =
        finalCfg.base_nw_unit !== undefined
          ? Number(finalCfg.base_nw_unit)
          : Number(prod?.net_weight ?? it.nw_unit ?? 0);
      const baseGw =
        finalCfg.base_gw_unit !== undefined
          ? Number(finalCfg.base_gw_unit)
          : Number(prod?.gross_weight ?? it.gw_unit ?? 0);
      finalCfg.base_nw_unit = baseNw;
      finalCfg.base_gw_unit = baseGw;
      const nextNw = baseNw > 0 ? Math.round(baseNw + res.addonWeightKg) : it.nw_unit;
      const nextGw = baseGw > 0 ? Math.round(baseGw + res.addonWeightKg) : it.gw_unit;

      const merged: OrderItem = {
        ...it,
        unit_price: nextUnitPrice,
        amount: Number((qty * nextUnitPrice).toFixed(2)),
        cbm_unit: res.suggestedCbm > 0 ? res.suggestedCbm : it.cbm_unit,
        nw_unit: nextNw,
        gw_unit: nextGw,
        packing_type: res.packingType,
        specs: nextSpecs,
        config_json: JSON.stringify(finalCfg),
      };
      if (isAdmin) {
        merged.cost_cny = Math.max(
          0,
          Number((finalCfg.base_cost_cny + res.addonCostCny + altCalc.altCostCny).toFixed(2))
        );
      }
      return merged;
    });
    setOrder({ ...order, items: next });
  };

  const removeItem = (idx: number) => {
    setOrder({ ...order, items: items.filter((_, i) => i !== idx) });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const syncedFeePatch = buildFeePatch(order, feeBreakdown, effectiveFxRate);
      const payload = {
        ...order,
        ...syncedFeePatch,
        exchange_rate: effectiveFxRate,
        total_amount: totals.grandTotal,
      };
      const saved = order.id ? await api.updateOrder(order.id, payload) : await api.createOrder(payload);
      setOrder({ ...saved, items: saved.items || [] });
      onSaved(saved);
      setSavedTip(true);
      setTimeout(() => setSavedTip(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  const inlineImageToDataUrl = async (img: HTMLImageElement): Promise<string> => {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!src) return '';
    if (src.startsWith('data:image/')) return src;
    try {
      const resp = await fetch(src, { credentials: 'same-origin' });
      if (resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (dataUrl.startsWith('data:image/')) return dataUrl;
      }
    } catch {
      // fall through to canvas snapshot
    }
    try {
      if (img.complete && img.naturalWidth > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          return canvas.toDataURL('image/png');
        }
      }
    } catch {
      // ignore tainted canvas
    }
    return '';
  };

  const collectRuntimeCss = (): string => {
    const chunks: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const rules = Array.from(sheet.cssRules || []);
        if (rules.length) {
          chunks.push(rules.map((r) => r.cssText).join('\n'));
        }
      } catch {
        // ignore cross-origin stylesheet
      }
    }
    return chunks.join('\n');
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    setPdfError('');
    try {
      // If user is in edit-only mode, switch to split so the A4 sheet mounts cleanly
      if (!sheetRef.current) {
        setViewMode('split');
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      const el = sheetRef.current;
      if (!el) {
        throw new Error('未能获取到单证预览区，请切换到分屏或预览模式重试');
      }

      const clone = el.cloneNode(true) as HTMLElement;
      const origImgs = Array.from(el.querySelectorAll('img'));
      const cloneImgs = Array.from(clone.querySelectorAll('img'));
      await Promise.all(
        origImgs.map(async (origImg, idx) => {
          const targetImg = cloneImgs[idx];
          if (!targetImg) return;
          const dataUrl = await inlineImageToDataUrl(origImg);
          if (dataUrl) {
            targetImg.setAttribute('src', dataUrl);
          } else {
            targetImg.remove();
          }
        })
      );

      const buyerTag = (order.buyer_company || 'DINGGANG').trim().slice(0, 40);
      const filename = `${derivedDocNo(activeDoc)}_${buyerTag}.pdf`;
      // Only send client runtime CSS in local dev where dist/web/assets may not exist
      const devCss = window.location.port === '5173' ? collectRuntimeCss() : '';
      await api.exportDocumentPdf({
        html: clone.outerHTML,
        css: devCss,
        dir: lang.dir === 'rtl' ? 'rtl' : 'ltr',
        filename,
      });
    } catch (e: any) {
      setPdfError(e?.message || 'PDF 导出失败，请重试');
      setTimeout(() => setPdfError(''), 5000);
    } finally {
      setExportingPdf(false);
    }
  };

  const fmtMoney = (n: number) =>
    `${order.currency} ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const docDate = (order.created_at || new Date().toISOString()).slice(0, 10);
  const containerCheck = evaluateContainer(totals.totalCbm, totals.totalGw);

  const handleApplyInquiry = () => {
    const parsed = parseInquiryText(inquiryText, products);
    setOrder((prev) => ({
      ...prev,
      buyer_company: parsed.buyer_company || prev.buyer_company,
      buyer_contact: parsed.buyer_contact || prev.buyer_contact,
      buyer_email: parsed.buyer_email || prev.buyer_email,
      buyer_phone: parsed.buyer_phone || prev.buyer_phone,
      incoterm: parsed.incoterm || prev.incoterm,
      port_of_discharge: parsed.port_of_discharge || prev.port_of_discharge,
      items: parsed.matchedItems.length > 0 ? [...(prev.items || []), ...parsed.matchedItems] : prev.items,
    }));
    setInquiryResultTip(parsed.summary);
    setTimeout(() => {
      setInquiryModal(false);
      setInquiryResultTip('');
    }, 900);
  };

  const outreachContent = useMemo(
    () => buildOutreachTemplate(emailType, order, company, totals.grandTotal),
    [emailType, order, company, totals.grandTotal]
  );

  const handleCopyOutreach = async () => {
    await navigator.clipboard.writeText(outreachContent);
    setCopiedTip(true);
    setTimeout(() => setCopiedTip(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="no-print bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> 返回
          </button>
          <div className="h-5 w-px bg-slate-200" />
          <div>
            <div className="text-sm font-bold text-slate-900">
              {order.doc_no || '新建外贸报价 / 全套单证'}
            </div>
            <div className="text-[11px] text-slate-400">一套信息录入 → 7 套外贸单证实时同步生成</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode */}
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs">
            <button
              onClick={() => setViewMode('edit')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${viewMode === 'edit' ? 'bg-white shadow-xs font-medium text-slate-900' : 'text-slate-500'}`}
            >
              <Edit3 className="w-3.5 h-3.5" /> 填单
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${viewMode === 'split' ? 'bg-white shadow-xs font-medium text-slate-900' : 'text-slate-500'}`}
            >
              分屏
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${viewMode === 'preview' ? 'bg-white shadow-xs font-medium text-slate-900' : 'text-slate-500'}`}
            >
              <Eye className="w-3.5 h-3.5" /> 预览
            </button>
          </div>

          {/* 9 Themes Selector */}
          <div className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-xs">
            <Palette className="w-3.5 h-3.5" style={{ color: theme.primary }} />
            <select
              value={order.theme_id}
              onChange={(e) => setOrder({ ...order, theme_id: e.target.value })}
              className="bg-transparent focus:outline-none text-slate-700 font-medium cursor-pointer"
            >
              {DOC_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  配色: {t.name}
                </option>
              ))}
            </select>
          </div>

          {company?.logo_url && (
            <label className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showLogo}
                onChange={(e) => setShowLogo(e.target.checked)}
                className="accent-blue-600"
              />
              显示 Logo
            </label>
          )}
          {company?.stamp_url && (
            <label className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showStamp}
                onChange={(e) => setShowStamp(e.target.checked)}
                className="accent-blue-600"
              />
              电子盖章
            </label>
          )}
          {hasAnyPhoto && (
            <label className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPhotos}
                onChange={(e) => setShowPhotos(e.target.checked)}
                className="accent-blue-600"
              />
              显示产品图
            </label>
          )}

          {savedTip && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
              <CheckCircle2 className="w-4 h-4" /> 已保存
            </span>
          )}

          <button
            onClick={() => setInquiryModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            智能解析询盘
          </button>

          <button
            onClick={() => setEmailModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            邮件 / WA 话术
          </button>

          <button
            onClick={() => exportOrderToExcel(order, activeDoc === 'pl' ? 'packing' : 'commercial')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            导出 Excel
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? '保存中...' : '保存单据'}
          </button>

          {pdfError && (
            <span className="inline-flex items-center gap-1 text-xs text-rose-600 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {pdfError}
            </span>
          )}

          <button
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer disabled:opacity-60"
          >
            {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {exportingPdf ? '正在生成 PDF...' : '导出高清 PDF'}
          </button>
        </div>
      </div>

      {/* Main Split Area */}
      <div className={`grid gap-5 ${viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Left: Data Entry Form (Hidden in Print) */}
        {viewMode !== 'preview' && (
          <div className={`no-print space-y-4 ${viewMode === 'split' ? 'xl:col-span-5' : ''}`}>
            {/* 1. Buyer & Order Status */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">1. 客户抬头与订单状态</h3>
                <select
                  value={order.status}
                  onChange={(e) => setOrder({ ...order, status: e.target.value as OrderStatus })}
                  className="text-xs border border-slate-200 rounded-md px-2 py-1 bg-slate-50 font-medium"
                >
                  <option value="draft">草稿</option>
                  <option value="quoted">已报价</option>
                  <option value="pi_confirmed">PI 已确认</option>
                  <option value="in_production">生产中</option>
                  <option value="shipped">已出运</option>
                  <option value="completed">已完成</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">从客户库一键导入（或下方手动修改）</label>
                <button
                  type="button"
                  onClick={() => setCustPickerOpen(true)}
                  className="w-full flex items-center justify-between gap-2 border border-slate-200 hover:border-blue-400 rounded-lg px-3 py-2 text-sm bg-slate-50/70 hover:bg-blue-50/40 transition cursor-pointer text-left"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="truncate font-medium text-slate-800">
                      {order.customer_id
                        ? `${order.buyer_company || '已选客户'}${order.buyer_country ? ` (${order.buyer_country})` : ''}`
                        : `从海外客户库检索挑选（共 ${customers.length} 位客户）`}
                    </span>
                  </span>
                  <span className="text-xs text-blue-600 font-semibold shrink-0">
                    {order.customer_id ? '更换客户' : '浏览选择'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-0.5">买方公司全称 *</label>
                  <AutoTextarea
                    minRows={1}
                    placeholder="买方公司全称"
                    value={order.buyer_company}
                    onChange={(e) => setOrder({ ...order, buyer_company: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">联系人</label>
                  <input
                    placeholder="联系人姓名"
                    value={order.buyer_contact}
                    onChange={(e) => setOrder({ ...order, buyer_contact: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">国家 / 地区</label>
                  <input
                    placeholder="目的国家或地区"
                    value={order.buyer_country}
                    onChange={(e) => setOrder({ ...order, buyer_country: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">客户邮箱</label>
                  <input
                    placeholder="Email"
                    value={order.buyer_email}
                    onChange={(e) => setOrder({ ...order, buyer_email: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">VAT / 税号 / 注册号</label>
                  <input
                    placeholder="税号或公司注册编号"
                    value={order.buyer_tax_id}
                    onChange={(e) => setOrder({ ...order, buyer_tax_id: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-0.5">买方详细地址</label>
                  <AutoTextarea
                    minRows={1}
                    placeholder="买方注册/收货地址"
                    value={order.buyer_address}
                    onChange={(e) => setOrder({ ...order, buyer_address: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* 1.5 Export SOP Electrical Redline Check (Internal Only, Not Printed) */}
            <div className="bg-rose-50/60 rounded-xl border border-rose-200 p-3.5 space-y-2.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  出单红线核对（四步盘问 SOP · 成交前必确认电压与频率）
                </div>
                <button
                  type="button"
                  onClick={applySopToNotes}
                  className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-medium hover:bg-rose-700 cursor-pointer"
                >
                  写入订单备注
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-rose-700 mb-0.5">① 工况（备用/常用）</label>
                  <select value={sopDuty} onChange={(e) => setSopDuty(e.target.value)} className="w-full border border-rose-200 rounded-md px-2 py-1 bg-white">
                    <option value="Standby / Backup (<10h/day)">备用电源（默认80%标配）</option>
                    <option value="Prime / Continuous (10h+/day)">常用连续10h+（100%足功率）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-rose-700 mb-0.5">② 电压（硬参数）</label>
                  <select value={sopVolt} onChange={(e) => setSopVolt(e.target.value)} className="w-full border border-rose-200 rounded-md px-2 py-1 bg-white">
                    <option value="380/220V">380/220V</option>
                    <option value="400/230V">400/230V</option>
                    <option value="415/240V">415/240V</option>
                    <option value="440/254V">440/254V</option>
                    <option value="High Voltage 6.6kV/10kV">高压 6.6kV/10kV（定制）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-rose-700 mb-0.5">③ 频率与转速（硬参数）</label>
                  <select value={sopFreq} onChange={(e) => setSopFreq(e.target.value)} className="w-full border border-rose-200 rounded-md px-2 py-1 bg-white">
                    <option value="50Hz / 1500RPM">50Hz · 1500RPM（常规）</option>
                    <option value="60Hz / 1800RPM">60Hz · 1800RPM（需调速定制）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-rose-700 mb-0.5">④ 箱体形式</label>
                  <select value={sopCanopy} onChange={(e) => setSopCanopy(e.target.value)} className="w-full border border-rose-200 rounded-md px-2 py-1 bg-white">
                    <option value="Open Type">开架 Open（默认）</option>
                    <option value="Rainproof Canopy">防雨罩（仅防雨不静音）</option>
                    <option value="Silent Canopy (85-95dB@7m)">普通静音箱</option>
                    <option value="Super Silent Canopy">超静音箱（定制）</option>
                    <option value="Mobile Trailer">移动拖车 Trailer</option>
                    <option value="Containerized">集装箱式 Container</option>
                  </select>
                </div>
              </div>
              <div className="text-[11px] text-rose-700/90">
                提示：默认 40℃ 铝水箱 + 全铜无刷；严禁主动问客户“要70%/80%还是足功率”，默认按 80% 备用快速报价，连续运行 10h+ 选 100% 足功率。
              </div>
            </div>

            {/* 2. Trade & Shipping Terms */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">2. 出货方式（EXW / FOB / CIF）、物流与收款</h3>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>其他条款:</span>
                  <select
                    value={['EXW', 'FOB', 'CIF'].includes(order.incoterm) ? '' : order.incoterm}
                    onChange={(e) => {
                      if (e.target.value) handleChangeIncoterm(e.target.value);
                    }}
                    className="border border-slate-200 rounded px-1.5 py-0.5 bg-white text-slate-700 cursor-pointer"
                  >
                    <option value="">CFR / DDP...</option>
                    <option value="CFR">CFR（成本加运费）</option>
                    <option value="DDP">DDP（完税后交货）</option>
                  </select>
                </div>
              </div>

              {/* Primary 3-mode Shipping Terms Switcher (EXW default hook -> FOB -> CIF) */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    id: 'EXW',
                    title: 'EXW 工厂出厂价',
                    badge: '默认 · 低价吸引',
                    desc: '纯裸机/箱体出厂价，不含运费港杂；客户认可后再谈后续运费',
                    activeCls: 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30',
                    titleCls: 'text-emerald-900',
                    badgeCls: 'bg-emerald-600 text-white',
                  },
                  {
                    id: 'FOB',
                    title: 'FOB 中国港口离岸',
                    badge: '含港杂 · 可退税',
                    desc: '送至中国港口报关装船，客户自付海运（享 13% 出口退税）',
                    activeCls: 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30',
                    titleCls: 'text-blue-900',
                    badgeCls: 'bg-blue-600 text-white',
                  },
                  {
                    id: 'CIF',
                    title: 'CIF 目的港含运保',
                    badge: '含海运+保险',
                    desc: '一口价含海运费及保险运抵客户目的港（享 13% 出口退税）',
                    activeCls: 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30',
                    titleCls: 'text-indigo-900',
                    badgeCls: 'bg-indigo-600 text-white',
                  },
                ].map((m) => {
                  const active = order.incoterm === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleChangeIncoterm(m.id)}
                      className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                        active ? m.activeCls : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className={`text-xs font-bold ${active ? m.titleCls : 'text-slate-800'}`}>{m.title}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                            active ? m.badgeCls : 'bg-slate-200/80 text-slate-600'
                          }`}
                        >
                          {m.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">{m.desc}</p>
                    </button>
                  );
                })}
              </div>

              {order.incoterm === 'EXW' && (
                <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900 leading-relaxed">
                  <b>EXW 低价钩子模式：</b>当前仅报工厂出厂价（海运费与保险已自动归零，报价单不展示多余运费行）。等客户认可产品价格后，点击上方 <b>FOB</b> 或 <b>CIF</b> 即可无缝追加港杂/海运费与保险！
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 text-sm">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">当前出货条款</label>
                  <select
                    value={order.incoterm}
                    onChange={(e) => handleChangeIncoterm(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="EXW">EXW（工厂出厂价 · 默认）</option>
                    <option value="FOB">FOB（中国港口离岸）</option>
                    <option value="CIF">CIF（含海运+保险到港）</option>
                    <option value="CFR">CFR（含海运不含保险）</option>
                    <option value="DDP">DDP（双清包税到门）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">币种</label>
                  <select
                    value={order.currency}
                    onChange={(e) => {
                      const nextCur = e.target.value;
                      setOrder((prev) => {
                        const bd = parseOrderFeeBreakdown(prev);
                        const nextRate = nextCur.toUpperCase() === 'CNY' ? 1 : effectiveFxRate;
                        return { ...prev, currency: nextCur, ...buildFeePatch(prev, bd, nextRate, prev.incoterm, nextCur) };
                      });
                    }}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="CNY">CNY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">运输方式</label>
                  <select
                    value={order.transport_mode}
                    onChange={(e) => setOrder({ ...order, transport_mode: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
                  >
                    <option value="By Sea">By Sea 海运</option>
                    <option value="By Air">By Air 空运</option>
                    <option value="By Rail">By Rail 铁路</option>
                    <option value="Buyer Pickup">Buyer Pickup 买方自提</option>
                  </select>
                </div>
                <div className="col-span-3 sm:col-span-1">
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    {order.incoterm === 'EXW' ? '出厂提货地 (Factory)' : '起运港 (Port of Loading)'}
                  </label>
                  <input
                    value={order.port_of_loading}
                    onChange={(e) => setOrder({ ...order, port_of_loading: e.target.value })}
                    placeholder={order.incoterm === 'EXW' ? 'China Factory (Ex Works)' : 'Shanghai / Qingdao, China'}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div className="col-span-3 sm:col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    目的港{order.incoterm === 'EXW' ? '（EXW 可留空，谈运费时再填）' : order.incoterm === 'CIF' || order.incoterm === 'CFR' ? '（CIF/CFR 必填）' : '（可选）'}
                  </label>
                  <input
                    value={order.port_of_discharge}
                    onChange={(e) => setOrder({ ...order, port_of_discharge: e.target.value })}
                    placeholder={order.incoterm === 'EXW' ? '谈好价格后再向客户要目的港' : '如 Lagos, Nigeria / Mombasa, Kenya'}
                    className={`w-full border rounded-lg px-2.5 py-1.5 ${
                      (order.incoterm === 'CIF' || order.incoterm === 'CFR') && !order.port_of_discharge
                        ? 'border-indigo-300 bg-indigo-50/40'
                        : 'border-slate-200'
                    }`}
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] text-slate-500 mb-0.5">付款条款</label>
                  <AutoTextarea
                    minRows={1}
                    value={order.payment_terms}
                    onChange={(e) => setOrder({ ...order, payment_terms: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] text-slate-500 mb-0.5">交货期</label>
                  <AutoTextarea
                    minRows={1}
                    value={order.delivery_time}
                    onChange={(e) => setOrder({ ...order, delivery_time: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div className="col-span-3 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">提单号 B/L</label>
                    <input
                      value={order.bl_no}
                      onChange={(e) => setOrder({ ...order, bl_no: e.target.value })}
                      placeholder="订舱后填提单号"
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">船名 / 航次 (Vessel / Voyage)</label>
                    <input
                      value={order.vessel_voyage}
                      onChange={(e) => setOrder({ ...order, vessel_voyage: e.target.value })}
                      placeholder="如 COSCO SHIPPING / V.024E"
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                    />
                  </div>
                </div>
                {/* Customer-Billed Logistics & Packing Fees (Dual-Currency CNY / Settlement Currency) */}
                <div className="col-span-3 rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/50 via-white to-slate-50/70 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-blue-900">
                        客户收费明细（{order.incoterm} · 计入客户总额）
                      </span>
                      {String(order.currency || 'USD').toUpperCase() !== 'CNY' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-blue-200 px-2 py-0.5 text-[10px] text-slate-600">
                          汇率 1 {order.currency} = <b className="font-mono text-blue-700">{effectiveFxRate.toFixed(4)}</b> CNY
                          <button
                            type="button"
                            disabled={fxRefreshing}
                            onClick={handleRefreshFeeFx}
                            className="text-blue-600 hover:text-blue-800 font-semibold ml-0.5 cursor-pointer disabled:opacity-50"
                            title="立即拉取最新实时汇率"
                          >
                            {fxRefreshing ? '刷新中' : '刷新'}
                          </button>
                        </span>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[10px]">
                      <span className="text-slate-500">单据打印：</span>
                      <div className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200">
                        <button
                          type="button"
                          onClick={() => updateFeeBreakdown((bd) => ({ ...bd, print_mode: 'merged' }))}
                          className={`px-2 py-0.5 rounded cursor-pointer font-medium ${
                            feeBreakdown.print_mode === 'merged'
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          合并汇总
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFeeBreakdown((bd) => ({ ...bd, print_mode: 'itemized' }))}
                          className={`px-2 py-0.5 rounded cursor-pointer font-medium ${
                            feeBreakdown.print_mode === 'itemized'
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          分项明细
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {computedFees.activeKeys.map((feeKey: FeeKey) => {
                      const meta = getFeeMeta(feeKey, order.incoterm);
                      const line = feeBreakdown[feeKey];
                      const comp = computedFees.items[feeKey];
                      const settleCur = String(order.currency || 'USD').toUpperCase();
                      const isSettleCny = settleCur === 'CNY';
                      const curMode: FeeInputCurrency = isSettleCny ? 'CNY' : line.input_currency;

                      return (
                        <div
                          key={feeKey}
                          className="rounded-lg bg-white border border-slate-200/90 px-2.5 py-2 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-semibold text-slate-700" title={meta.hintCn}>
                              {meta.labelCn}
                            </label>
                            {!isSettleCny && (
                              <div className="inline-flex rounded bg-slate-100 p-0.5 text-[10px] border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFeeBreakdown((bd) => ({
                                      ...bd,
                                      [feeKey]: { ...bd[feeKey], input_currency: 'CNY' },
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded cursor-pointer font-semibold ${
                                    curMode === 'CNY'
                                      ? 'bg-amber-500 text-white'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  ¥ CNY
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFeeBreakdown((bd) => ({
                                      ...bd,
                                      [feeKey]: { ...bd[feeKey], input_currency: 'SETTLE' },
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded cursor-pointer font-semibold ${
                                    curMode === 'SETTLE'
                                      ? 'bg-blue-600 text-white'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  {settleCur === 'USD' ? '$ USD' : settleCur}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1 min-w-0">
                              {(() => {
                                const prefix = curMode === 'CNY' ? '¥' : settleCur === 'USD' ? '$' : settleCur === 'EUR' ? '€' : settleCur;
                                return (
                                  <>
                                    <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                                      {prefix}
                                    </span>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={line.amount || ''}
                                      placeholder="0"
                                      onChange={(e) => {
                                        const v = Math.max(0, Number(e.target.value) || 0);
                                        updateFeeBreakdown((bd) => ({
                                          ...bd,
                                          [feeKey]: { ...bd[feeKey], amount: v },
                                        }));
                                      }}
                                      className={`w-full border rounded-lg ${prefix.length > 1 ? 'pl-11' : 'pl-6'} pr-2 py-1 text-xs font-mono ${
                                        curMode === 'CNY'
                                          ? 'border-amber-200 bg-amber-50/25 focus:border-amber-400'
                                          : 'border-blue-200 bg-blue-50/25 focus:border-blue-400'
                                      }`}
                                    />
                                  </>
                                );
                              })()}
                            </div>

                            {comp.showConverted && (
                              <div
                                className="shrink-0 rounded-lg border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] font-mono font-semibold text-blue-800 whitespace-nowrap"
                                title={`实报实销：¥${comp.raw.toLocaleString()} ÷ ${effectiveFxRate.toFixed(4)} = ${settleCur} ${comp.billed.toFixed(2)}`}
                              >
                                = {settleCur} {comp.billed.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {computedFees.totalBilled > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-blue-100 text-[11px]">
                      <span className="text-slate-600">
                        客户附加费合计：<b className="text-blue-800 font-mono">{fmtMoney(computedFees.totalBilled)}</b>
                      </span>
                      {isAdmin && (
                        <span className="text-emerald-700 text-[10px]">
                          {feeBreakdown.cost_mode === 'auto'
                            ? `已按实报实销同步 ¥${Math.round(computedFees.totalCostCny).toLocaleString()} 至第 4 区成本（不虚增毛利）`
                            : `第 4 区已启用手动实付成本覆盖`}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">折扣 (-)</label>
                  <input
                    type="number"
                    value={order.discount}
                    onChange={(e) => setOrder({ ...order, discount: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-700 mb-0.5 font-medium">已收定金</label>
                  <input
                    type="number"
                    value={order.deposit_paid}
                    onChange={(e) => setOrder({ ...order, deposit_paid: Number(e.target.value) })}
                    className="w-full border border-emerald-200 rounded-lg px-2.5 py-1.5 bg-emerald-50/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-700 mb-0.5 font-medium">已收尾款</label>
                  <input
                    type="number"
                    value={order.balance_paid}
                    onChange={(e) => setOrder({ ...order, balance_paid: Number(e.target.value) })}
                    className="w-full border border-emerald-200 rounded-lg px-2.5 py-1.5 bg-emerald-50/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">待收余额</label>
                  <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                    {Math.max(0, totals.grandTotal - Number(order.deposit_paid || 0) - Number(order.balance_paid || 0)).toLocaleString()}
                  </div>
                </div>
                <div className="col-span-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">唛头 (Shipping Marks)</label>
                    <AutoTextarea
                      minRows={2}
                      placeholder="外箱唛头"
                      value={order.shipping_marks}
                      onChange={(e) => setOrder({ ...order, shipping_marks: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">单据特别备注 (Remarks)</label>
                    <AutoTextarea
                      minRows={2}
                      placeholder="特别约定或备注"
                      value={order.notes}
                      onChange={(e) => setOrder({ ...order, notes: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Generator Items */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">3. 发电机与选配件明细</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAltPriceModalOpen(true)}
                    className="text-xs text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer font-medium"
                  >
                    <Cpu className="w-3.5 h-3.5" /> 发电机差价表
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnclosureModalOpen(true)}
                    className="text-xs text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer font-medium"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> 静音箱 / 拖车价格表
                  </button>
                  <button
                    onClick={handleAddBlankItem}
                    className="text-xs text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 手动加一行
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={prodPickerQuery}
                  onChange={(e) => setProdPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setProdPickerOpen(true);
                    }
                  }}
                  placeholder="输品牌/功率回车选机（如：康明斯 100 / 帕金斯 50 / 玉柴 300）..."
                  className="flex-1 min-w-[200px] border border-slate-200 rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setProdPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0"
                >
                  <Zap className="w-3.5 h-3.5" />
                  带图挑选发电机机型（{products.length} 款）
                </button>
              </div>

              <div className="space-y-2.5">
                {items.map((it, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2">
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setItemImgPickerIdx(idx)}
                        title="点击从共享素材库更换此行发电机实拍图"
                        className="mt-3.5 w-14 h-11 rounded-md border border-slate-200 hover:border-blue-500 bg-white overflow-hidden shrink-0 flex items-center justify-center relative group cursor-pointer"
                      >
                        {it.image_url ? (
                          <img src={resolveAssetUrl(it.image_url)} alt={it.sku} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        )}
                        <span className="absolute inset-0 bg-slate-900/50 text-white text-[9px] font-medium opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                          换图
                        </span>
                      </button>
                      <div className="w-24 shrink-0">
                        <span className="block text-[10px] text-slate-400 mb-0.5">型号 / SKU</span>
                        <input
                          value={it.sku}
                          onChange={(e) => updateItem(idx, { sku: e.target.value })}
                          placeholder="型号"
                          className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-[10px] text-slate-400 mb-0.5 truncate" title={it.name_cn || ''}>
                          英文品名（对外展示，不含中文）{it.name_cn ? ` · 内部对照：${it.name_cn}` : ''}
                        </span>
                        <AutoTextarea
                          minRows={1}
                          value={it.name_en}
                          onChange={(e) => updateItem(idx, { name_en: e.target.value })}
                          placeholder="英文品名"
                          className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-medium bg-white"
                        />
                      </div>
                      <button
                        onClick={() => removeItem(idx)}
                        className="mt-4 p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        title="删除该行"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Dynamic Silent Canopy & Mobile Trailer Configurator */}
                    {(() => {
                      const prod = products.find((p) => p.id === it.product_id) || null;
                      const cfg = parseItemEnclosureConfig(it, prod, effectiveFxRate, prod?.markup_pct ?? systemMarkupPct);
                      const calc = calcEnclosurePricing(cfg, {
                        currency: order.currency,
                        fxRate: effectiveFxRate,
                        markupPct: cfg.markup_pct ?? prod?.markup_pct ?? systemMarkupPct,
                      });
                      const availThicknesses = getAvailableThicknesses(calc.tier);
                      const availStyles = getAvailableStyles(calc.tier, calc.config.thickness);
                      const hasAddon = calc.config.enclosure !== 'open' || calc.config.trailer;
                      const isPortable = prod?.category === 'Portable Series';
                      const defAltId = (calc.config.default_alternator_id || 'weineng') as AlternatorBrandId;
                      const selAltId = (calc.config.alternator_brand_id || defAltId) as AlternatorBrandId;
                      const altCalc = computeAlternatorDelta(
                        calc.config,
                        order.currency,
                        effectiveFxRate,
                        calc.config.markup_pct ?? prod?.markup_pct ?? systemMarkupPct
                      );
                      const hasAnyChange = hasAddon || altCalc.changed;

                      return (
                        <div className={`rounded-lg border p-2.5 space-y-2 text-xs transition ${hasAnyChange ? 'border-amber-300 bg-amber-50/45' : 'border-slate-200 bg-white'}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-bold text-slate-700 mr-0.5">箱体/拖车选配:</span>
                              <div className="inline-flex rounded-md border border-slate-200 p-0.5 bg-slate-100/80">
                                {(
                                  [
                                    { id: 'open', label: '开架(默认)' },
                                    { id: 'rainproof', label: '防雨罩' },
                                    { id: 'silent', label: '静音箱' },
                                  ] as { id: EnclosureType; label: string }[]
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleChangeItemEnclosure(idx, { enclosure: opt.id })}
                                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition ${
                                      calc.config.enclosure === opt.id
                                        ? opt.id === 'silent'
                                          ? 'bg-amber-600 text-white shadow-xs'
                                          : opt.id === 'rainproof'
                                          ? 'bg-sky-600 text-white shadow-xs'
                                          : 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>

                              <label
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer select-none transition ${
                                  calc.config.trailer
                                    ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={calc.config.trailer}
                                  onChange={(e) => handleChangeItemEnclosure(idx, { trailer: e.target.checked })}
                                  className="accent-indigo-600"
                                />
                                <Truck className="w-3 h-3" />
                                加配移动拖车
                              </label>
                            </div>

                            <div className="inline-flex items-center gap-1 flex-wrap">
                              <span className="text-[10px] text-slate-400">匹配档位:</span>
                              {(() => {
                                const expectedTier = detectPowerTierFromText({
                                  sku: it.sku || prod?.sku,
                                  power_kw: prod?.power_kw,
                                  name_cn: it.name_cn || prod?.name_cn,
                                  name_en: it.name_en || prod?.name_en,
                                  power_tier: prod?.power_tier,
                                });
                                const isMismatch = Boolean(it.sku || prod?.sku) && expectedTier !== calc.config.power_tier;
                                return (
                                  <>
                                    <select
                                      value={calc.config.power_tier}
                                      onChange={(e) => handleChangeItemEnclosure(idx, { power_tier: e.target.value })}
                                      className={`border rounded px-1.5 py-0.5 text-[11px] bg-white font-medium cursor-pointer ${
                                        isMismatch ? 'border-red-400 text-red-700 bg-red-50' : 'border-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {ENCLOSURE_TIERS.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.label}
                                        </option>
                                      ))}
                                    </select>
                                    {isMismatch && (
                                      <button
                                        type="button"
                                        onClick={() => handleChangeItemEnclosure(idx, { power_tier: expectedTier })}
                                        className="px-1.5 py-0.5 rounded bg-red-100 hover:bg-red-200 text-red-700 text-[10px] font-semibold cursor-pointer"
                                        title="当前静音箱档位与该机型实际功率不一致，点击立即恢复正确档位"
                                      >
                                        ⚠ 应为 {ENCLOSURE_TIERS.find((x) => x.id === expectedTier)?.label || expectedTier} · 重置
                                      </button>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>

                          {calc.config.enclosure === 'silent' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200/70">
                              <div className="inline-flex items-center gap-1">
                                <Volume2 className="w-3.5 h-3.5 text-amber-600" />
                                <span className="text-[11px] text-slate-600 font-medium">板厚:</span>
                                <div className="inline-flex gap-1">
                                  {THICKNESS_OPTIONS.map((th) => {
                                    const supported = availThicknesses.includes(th.value);
                                    const active = calc.config.thickness === th.value;
                                    return (
                                      <button
                                        key={th.value}
                                        type="button"
                                        disabled={!supported}
                                        onClick={() => handleChangeItemEnclosure(idx, { thickness: th.value as CanopyThickness })}
                                        title={supported ? `选择 ${th.value}mm 钢板` : `${calc.tier.label} 暂不支持 ${th.value}mm`}
                                        className={`px-2 py-0.5 rounded border text-[11px] font-medium transition ${
                                          active
                                            ? 'border-amber-600 bg-amber-600 text-white'
                                            : supported
                                            ? 'border-slate-200 bg-white text-slate-700 hover:border-amber-400 cursor-pointer'
                                            : 'border-slate-100 bg-slate-100 text-slate-300 line-through cursor-not-allowed'
                                        }`}
                                      >
                                        {th.value}mm{th.value === '1.5' && supported ? '★' : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="inline-flex items-center gap-1">
                                <span className="text-[11px] text-slate-600 font-medium">样式:</span>
                                <select
                                  value={calc.config.canopy_style}
                                  onChange={(e) => handleChangeItemEnclosure(idx, { canopy_style: e.target.value as CanopyStyle })}
                                  className="border border-slate-200 rounded px-2 py-0.5 text-[11px] bg-white text-slate-800 cursor-pointer"
                                >
                                  {CANOPY_STYLE_OPTIONS.filter((s) => availStyles.includes(s.value)).map((s) => (
                                    <option key={s.value} value={s.value}>
                                      {s.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {calc.canopyDimMm && (
                                <span className="text-[10px] text-slate-500 font-mono">
                                  整体 {calc.canopyDimMm}mm{calc.canopyDimNetMm && calc.canopyDimNetMm !== calc.canopyDimMm ? ` (净 ${calc.canopyDimNetMm})` : ''}
                                  {calc.towBarMm ? ` · 拖杆 ${calc.towBarMm}mm(可拆)` : ''}
                                  {calc.fuelTankL ? ` · 油箱 ${calc.fuelTankL}L` : ''}
                                  {calc.addonWeightKg > 0 ? ` · 附重 +${calc.weightEstimated ? '约' : ''}${calc.addonWeightKg}kg` : ''}
                                  {' · '}{calc.suggestedCbm} CBM
                                </span>
                              )}
                            </div>
                          )}

                          {calc.config.enclosure === 'rainproof' && calc.tier.trailer.rainproofCtrlBoxCny > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-sky-200/70">
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={calc.config.rainproof_ctrl_box}
                                  onChange={(e) => handleChangeItemEnclosure(idx, { rainproof_ctrl_box: e.target.checked })}
                                  className="accent-sky-600"
                                />
                                防雨罩另加独立控制箱
                                {isAdmin && (
                                  <span className="text-[10px] text-amber-700 font-medium">
                                    (+¥{calc.tier.trailer.rainproofCtrlBoxCny})
                                  </span>
                                )}
                              </label>
                            </div>
                          )}

                          {hasAddon && calc.config.enclosure !== 'silent' && calc.canopyDimMm && (
                            <div className="text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-200/70">
                              整体 {calc.canopyDimMm}mm
                              {calc.fuelTankL ? ` · 油箱 ${calc.fuelTankL}L` : ''}
                              {calc.addonWeightKg > 0 ? ` · 附重 +${calc.weightEstimated ? '约' : ''}${calc.addonWeightKg}kg` : ''}
                              {' · '}{calc.suggestedCbm} CBM
                            </div>
                          )}

                          {calc.containerWarningCn && (
                            <div className="flex items-center gap-1 text-[10px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>装柜提醒：{calc.containerWarningCn}</span>
                            </div>
                          )}

                          {hasAddon && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/60 text-[11px]">
                              <span className="font-medium text-amber-900">
                                已选：{calc.summaryCn}
                                {calc.noteCn ? <span className="text-[10px] text-amber-700 ml-1.5">（{calc.noteCn}）</span> : null}
                              </span>
                              <span className="font-semibold text-emerald-700 shrink-0">
                                {isAdmin
                                  ? `箱体/拖车底价 +¥${calc.addonCostCny.toLocaleString()} → 已加卖价 +${order.currency} ${calc.addonUnitPrice.toLocaleString()}`
                                  : `箱体/拖车已自动加价 +${order.currency} ${calc.addonUnitPrice.toLocaleString()}`}
                              </span>
                            </div>
                          )}

                          {/* Alternator / Generator Head Brand Selector */}
                          {!isPortable && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-indigo-800 inline-flex items-center gap-1">
                                  <Cpu className="w-3 h-3 text-indigo-600" />
                                  发电机(电球):
                                </span>
                                <select
                                  value={selAltId}
                                  onChange={(e) =>
                                    handleChangeItemEnclosure(idx, {
                                      alternator_brand_id: e.target.value as AlternatorBrandId,
                                    })
                                  }
                                  className={`border rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer bg-white ${
                                    altCalc.changed
                                      ? 'border-indigo-400 text-indigo-900'
                                      : 'border-slate-200 text-slate-700'
                                  }`}
                                >
                                  {ALTERNATOR_BRANDS.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.name_cn} ({b.name_en}){b.id === defAltId ? ' · 默认标配' : ''}
                                    </option>
                                  ))}
                                </select>
                                {!altCalc.changed && (
                                  <span className="text-[10px] text-slate-400">
                                    {defAltId === 'faraday'
                                      ? '默认配无锡法拉第（客户嫌贵可切「无锡威能」降价，或换其他品牌）'
                                      : '默认标配（需要其他品牌可下拉切换并按需核价）'}
                                  </span>
                                )}
                              </div>

                              {altCalc.changed && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  {altCalc.isConfigured && !altCalc.isManual ? (
                                    <span className="font-semibold text-indigo-700">
                                      {isAdmin
                                        ? `电球差价 ${altCalc.altCostCny >= 0 ? '+' : ''}¥${altCalc.altCostCny.toLocaleString()} → ${altCalc.altUnitPrice >= 0 ? '+' : ''}${order.currency} ${altCalc.altUnitPrice.toLocaleString()}`
                                        : `电球升级 ${altCalc.altUnitPrice >= 0 ? '+' : ''}${order.currency} ${altCalc.altUnitPrice.toLocaleString()}`}
                                    </span>
                                  ) : isAdmin ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] text-amber-700 font-medium">
                                        {getAlternatorBrand(selAltId).name_cn}({calc.tier.label}){altCalc.isManual ? '临时差价:' : '差价未填:'}
                                      </span>
                                      <input
                                        type="number"
                                        step="100"
                                        placeholder="临时差价 ¥"
                                        value={calc.config.alternator_manual_delta_cny || ''}
                                        onChange={(e) =>
                                          handleChangeItemEnclosure(idx, {
                                            alternator_manual_delta_cny: Number(e.target.value) || 0,
                                          })
                                        }
                                        className="w-24 border border-amber-300 rounded px-1.5 py-0.5 text-[11px] bg-white font-mono text-slate-900"
                                        title="相对于当前机型默认电球的含税人民币差价（正数加价/负数减价）"
                                      />
                                      {altCalc.isManual && (
                                        <span className="font-semibold text-indigo-700">
                                          → {altCalc.altUnitPrice >= 0 ? '+' : ''}{order.currency} {altCalc.altUnitPrice.toLocaleString()}
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setAltPriceModalOpen(true)}
                                        className="text-[10px] text-indigo-600 hover:underline font-medium cursor-pointer"
                                      >
                                        去填差价表 →
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                                      该品牌差价待维护，请询管理员核价
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    <div>
                      <span className="block text-[10px] text-slate-400 mb-0.5">技术规格（功率 / 发动机 / 电球 / 电压频率）</span>
                      <AutoTextarea
                        minRows={2}
                        maxHeight={360}
                        value={it.specs}
                        onChange={(e) => updateItem(idx, { specs: e.target.value })}
                        placeholder="技术规格"
                        className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs bg-white text-slate-600"
                      />
                    </div>
                    <div className={`grid gap-2 text-xs ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'}`}>
                      <div>
                        <span className="text-[10px] text-slate-400">数量</span>
                        <input
                          type="number"
                          value={it.quantity}
                          onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                          className="w-full border border-slate-200 rounded px-2 py-1 bg-white"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">单价 ({order.currency})</span>
                        <input
                          type="number"
                          value={it.unit_price}
                          onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                          className="w-full border border-slate-200 rounded px-2 py-1 bg-white"
                        />
                      </div>
                      {isAdmin && (
                        <div>
                          <span className="text-[10px] text-amber-600">采购底价(¥)</span>
                          <input
                            type="number"
                            value={it.cost_cny ?? 0}
                            onChange={(e) => updateItem(idx, { cost_cny: Number(e.target.value) })}
                            className="w-full border border-amber-200 rounded px-2 py-1 bg-amber-50/40"
                          />
                        </div>
                      )}
                      <div>
                        <span className="text-[10px] text-slate-400">单台 CBM</span>
                        <input
                          type="number"
                          step="0.01"
                          value={it.cbm_unit}
                          onChange={(e) => updateItem(idx, { cbm_unit: Number(e.target.value) })}
                          className="w-full border border-slate-200 rounded px-2 py-1 bg-white"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">单台毛重(kg)</span>
                        <input
                          type="number"
                          value={it.gw_unit}
                          onChange={(e) => updateItem(idx, { gw_unit: Number(e.target.value) })}
                          className="w-full border border-slate-200 rounded px-2 py-1 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
                {items.length === 0 && (
                  <div className="text-center py-6 text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                    请从上方下拉框选择发电机机型或点击「手动加一行」
                  </div>
                )}
              </div>

              {/* Container Dual Volume + Weight Check */}
              <div className={`rounded-lg p-3 space-y-1.5 text-xs ${containerCheck.isOverweight ? 'bg-rose-950 text-white' : 'bg-slate-900 text-white'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5">
                    <Ship className="w-4 h-4 text-sky-400" />
                    总体积 <b>{totals.totalCbm.toFixed(2)} CBM</b> ({containerCheck.cbmUtilization}%) · 总毛重 <b>{(totals.totalGw / 1000).toFixed(2)}t</b> ({containerCheck.weightUtilization}%)
                  </div>
                  <div>
                    建议柜型: <b className="text-sky-300">{containerCheck.recommendation}</b> · 总额 <b className="text-emerald-300">{fmtMoney(totals.grandTotal)}</b>
                  </div>
                </div>
                {containerCheck.warning && (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-300 font-medium pt-1 border-t border-white/10">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {containerCheck.warning}
                  </div>
                )}
              </div>
            </div>

            {/* 4. Internal Profit / Payments / Attachments Panel */}
            <OrderExtrasPanel
              order={order}
              isAdmin={isAdmin}
              grandTotal={totals.grandTotal}
              onChangeOrder={(patch) =>
                setOrder((prev) => {
                  const merged = { ...prev, ...patch };
                  if (patch.exchange_rate !== undefined && Number(patch.exchange_rate) > 0) {
                    const bd = parseOrderFeeBreakdown(merged);
                    return { ...merged, ...buildFeePatch(merged, bd, Number(patch.exchange_rate)) };
                  }
                  return merged;
                })
              }
              onPaymentsSynced={async () => {
                if (!order.id) return;
                const refreshed = await api.getOrder(order.id);
                setOrder({ ...refreshed, items: refreshed.items || [] });
              }}
            />
          </div>
        )}

        {/* Right: Live 7-Document Preview & Print Sheet */}
        {viewMode !== 'edit' && (
          <div className={`${viewMode === 'split' ? 'xl:col-span-7' : ''} space-y-3`}>
            {/* 7 Document Tabs + Unified Language Switcher (Hidden in Print) */}
            <div className="no-print bg-white rounded-xl border border-slate-200 p-2 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {DOC_TABS.map((t) => {
                  const active = activeDoc === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveDoc(t.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
                      style={
                        active
                          ? { backgroundColor: theme.primary, color: '#ffffff' }
                          : { backgroundColor: '#f8fafc', color: '#475569' }
                      }
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1.5 border border-blue-200 bg-blue-50/60 rounded-lg px-2.5 py-1.5 text-xs shrink-0">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                <span className="text-[11px] text-blue-800 font-medium">整套单证语言:</span>
                <select
                  value={order.doc_lang}
                  onChange={(e) => handleChangeDocLang(e.target.value)}
                  className="bg-transparent focus:outline-none text-blue-900 font-semibold cursor-pointer"
                >
                  {DOC_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Formal Sales Contract Template Bar (Only shown on SC tab, hidden in Print) */}
            {activeDoc === 'sc' && (
              <div className="no-print bg-white rounded-xl border border-blue-200 p-3 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-slate-900">发电机出口正式合同模板</span>
                    <select
                      value={contractTpl.id}
                      onChange={(e) => handleSelectContractTemplate(e.target.value)}
                      className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-800 cursor-pointer"
                    >
                      {CONTRACT_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {contractTpl.id !== 'compact' && (
                    <div className="flex items-center gap-2">
                      {customClauses && (
                        <button
                          onClick={handleResetClauses}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> 恢复模板默认
                        </button>
                      )}
                      <button
                        onClick={() => setEditingClauses((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                          editingClauses
                            ? 'bg-blue-600 text-white'
                            : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                        }`}
                      >
                        <Edit3 className="w-3 h-3" />
                        {editingClauses ? '收起条款编辑' : '自定义微调条款'}
                      </button>
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">{contractTpl.desc}</div>

                {editingClauses && contractTpl.id !== 'compact' && (
                  <div className="pt-2 border-t border-slate-100 space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                    {activeClauses.map((clause, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="flex items-start gap-2">
                          <AutoTextarea
                            minRows={1}
                            value={clause.title}
                            onChange={(e) => handleUpdateClause(idx, { title: e.target.value })}
                            className="flex-1 text-xs font-semibold bg-white border border-slate-200 rounded px-2 py-1"
                          />
                          <button
                            onClick={() => handleRemoveClause(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                            title="删除该条款"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <AutoTextarea
                          minRows={3}
                          maxHeight={420}
                          value={clause.body}
                          onChange={(e) => handleUpdateClause(idx, { body: e.target.value })}
                          className="w-full text-xs bg-white border border-slate-200 rounded p-2 leading-relaxed"
                        />
                      </div>
                    ))}
                    <button
                      onClick={handleAddClause}
                      className="w-full py-1.5 text-xs font-medium text-blue-600 border border-dashed border-blue-300 rounded-lg hover:bg-blue-50 cursor-pointer"
                    >
                      + 新增自定义合同条款
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* A4 Printable Sheet */}
            <div
              ref={sheetRef}
              dir={lang.dir || 'ltr'}
              className="print-only-sheet bg-white rounded-xl border border-slate-200 shadow-md p-7 sm:p-9 text-[12px] leading-relaxed text-slate-800"
            >
              {/* Top Color Accent Bar */}
              <div className="h-2 rounded-full mb-5" style={{ backgroundColor: theme.primary }} />

              {/* Header */}
              <div className="flex justify-between items-start gap-6 pb-4 border-b" style={{ borderColor: theme.border }}>
                <div className="flex items-start gap-3 max-w-[62%]">
                  {showLogo && company?.logo_url && (
                    <img
                      src={resolveAssetUrl(company.logo_url)}
                      alt="Logo"
                      className="h-16 max-w-[175px] object-contain shrink-0"
                    />
                  )}
                  <div className="space-y-0.5">
                    <div className="text-base font-extrabold tracking-tight" style={{ color: theme.primary }}>
                      {activeDoc === 'customs' || activeDoc === 'auth'
                        ? company?.name_cn || company?.name_en
                        : company?.name_en || 'YOUR COMPANY NAME'}
                    </div>
                    {company?.name_cn && activeDoc !== 'customs' && activeDoc !== 'auth' && (
                      <div className="text-[11px] text-slate-500">{company.name_cn}</div>
                    )}
                    <div className="text-[11px] text-slate-500">
                      {activeDoc === 'customs' || activeDoc === 'auth' ? company?.address_cn : company?.address_en}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tel: {company?.phone} | Email: {company?.email}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className="inline-block px-3 py-1 rounded-md text-sm font-extrabold tracking-wide"
                    style={{ backgroundColor: theme.badgeBg, color: theme.textAccent }}
                  >
                    {lang.titles[activeDoc]}
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px]">
                    <div>
                      <span className="text-slate-400">{lang.fields.docNo}: </span>
                      <span className="font-mono font-bold text-slate-900">{derivedDocNo(activeDoc)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">{lang.fields.date}: </span>
                      <span className="font-medium">{docDate}</span>
                    </div>
                    {activeDoc !== 'quotation' && (
                      <div>
                        <span className="text-slate-400">{lang.fields.refNo}: </span>
                        <span className="font-mono">{derivedDocNo('sc')}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Special Layout for 代理报关委托书 */}
              {activeDoc === 'auth' ? (
                <div className="mt-5 space-y-5 text-xs">
                  <div className="p-4 rounded-lg border" style={{ backgroundColor: theme.primaryLight, borderColor: theme.border }}>
                    <div className="font-bold text-sm mb-2" style={{ color: theme.textAccent }}>
                      委托报关声明（供报关行/货代使用）
                    </div>
                    <p className="leading-6">
                      兹委托贵司作为我司代理，全权办理下述出口货物之报关、查验、放行及相关海关手续。我司保证所提供商业发票、装箱单、合同及申报要素真实、完整、合法，并承担相应法律责任。
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border rounded-lg p-4" style={{ borderColor: theme.border }}>
                    <div><span className="text-slate-400">委托单位（经营单位）：</span><b>{company?.name_cn}</b></div>
                    <div><span className="text-slate-400">海关十位编码：</span><b className="font-mono">{company?.customs_code}</b></div>
                    <div><span className="text-slate-400">统一社会信用代码：</span><b className="font-mono">{company?.tax_id}</b></div>
                    <div><span className="text-slate-400">联系人 / 电话：</span>{company?.contact_name} / {company?.phone}</div>
                    <div><span className="text-slate-400">主要商品名称：</span>{items[0]?.name_cn || items[0]?.name_en || '-'} 等 {items.length} 项</div>
                    <div><span className="text-slate-400">主要 HS 编码：</span><b className="font-mono">{items[0]?.hs_code || '-'}</b></div>
                    <div><span className="text-slate-400">申报总金额：</span><b>{fmtMoney(totals.grandTotal)} ({order.incoterm})</b></div>
                    <div><span className="text-slate-400">启运港 → 运抵国/目的港：</span>{order.port_of_loading} → {order.port_of_discharge}</div>
                    <div><span className="text-slate-400">提运单号 B/L：</span><b className="font-mono">{order.bl_no || '待订舱补填'}</b>{order.vessel_voyage ? ` / ${order.vessel_voyage}` : ''}</div>
                    <div><span className="text-slate-400">件数 / 毛重 / 体积：</span>{totals.totalPackages} 件 / {totals.totalGw} kg / {totals.totalCbm.toFixed(2)} CBM</div>
                  </div>

                  <div className="grid grid-cols-2 gap-8 pt-10">
                    <div className="relative">
                      <div className="text-slate-500">委托方（盖公章及法人章）：</div>
                      {showStamp && company?.stamp_url && (
                        <img
                          src={resolveAssetUrl(company.stamp_url)}
                          alt="Stamp"
                          className="absolute left-24 top-1 h-20 max-w-[140px] object-contain opacity-90 pointer-events-none select-none"
                        />
                      )}
                      <div className="mt-10 border-b border-slate-400 pb-1 font-medium">{company?.name_cn}</div>
                      <div className="mt-1 text-[11px] text-slate-400">日期：{docDate}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">受托报关企业签收盖章：</div>
                      <div className="mt-10 border-b border-slate-400 pb-1 text-slate-400">（报关行填写）</div>
                      <div className="mt-1 text-[11px] text-slate-400">日期：____年__月__日</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Buyer & Trade Info Grid */}
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="p-3 rounded-lg border" style={{ backgroundColor: theme.primaryLight, borderColor: theme.border }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: theme.primary }}>
                        {lang.fields.buyer}
                      </div>
                      <div className="font-bold text-slate-900">{order.buyer_company || '-'}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{order.buyer_address || '-'}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Attn: {order.buyer_contact || '-'} | {order.buyer_email || '-'}
                      </div>
                      {order.buyer_tax_id && (
                        <div className="text-[11px] text-slate-500">VAT / Tax ID: {order.buyer_tax_id}</div>
                      )}
                    </div>

                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                      <div>
                        <span className="text-slate-400">{lang.fields.incoterm}:</span>{' '}
                        <b>
                          {order.incoterm === 'EXW'
                            ? 'EXW (Ex Works)'
                            : order.incoterm === 'FOB'
                            ? 'FOB (Free On Board)'
                            : order.incoterm === 'CIF'
                            ? 'CIF (Cost, Insurance & Freight)'
                            : order.incoterm}
                        </b>
                      </div>
                      <div><span className="text-slate-400">{lang.fields.currency}:</span> <b>{order.currency}</b></div>
                      <div>
                        <span className="text-slate-400">
                          {order.incoterm === 'EXW'
                            ? order.doc_lang === 'zh'
                              ? '出厂提货地'
                              : 'Place of Delivery'
                            : lang.fields.portLoading}
                          :
                        </span>{' '}
                        {order.port_of_loading || (order.incoterm === 'EXW' ? 'China Factory' : '-')}
                      </div>
                      {order.incoterm !== 'EXW' || order.port_of_discharge ? (
                        <div><span className="text-slate-400">{lang.fields.portDischarge}:</span> {order.port_of_discharge || '-'}</div>
                      ) : (
                        <div>
                          <span className="text-slate-400">{order.doc_lang === 'zh' ? '运费说明' : 'Shipping'}:</span>{' '}
                          {order.doc_lang === 'zh' ? '出厂自提（FOB/CIF 另计）' : 'Ex Works (FOB/CIF Optional)'}
                        </div>
                      )}
                      <div><span className="text-slate-400">{lang.fields.transport}:</span> {order.transport_mode}</div>
                      <div>
                        <span className="text-slate-400">{activeDoc === 'quotation' ? lang.fields.validity : lang.fields.blNo}:</span>{' '}
                        {activeDoc === 'quotation' ? `${order.validity_days} Days` : order.bl_no || '-'}
                      </div>
                      {(activeDoc === 'ci' || activeDoc === 'pl' || activeDoc === 'pi' || activeDoc === 'sc') && (
                        <div>
                          <span className="text-slate-400">{lang.fields.countryOfOrigin}:</span>{' '}
                          <b>{lang.fields.originValue}</b>
                        </div>
                      )}
                      {(activeDoc === 'ci' || activeDoc === 'pl' || Boolean(order.vessel_voyage)) && (
                        <div>
                          <span className="text-slate-400">{lang.fields.vessel}:</span>{' '}
                          {order.vessel_voyage || '-'}
                        </div>
                      )}
                      <div className="col-span-2"><span className="text-slate-400">{lang.fields.paymentTerms}:</span> {order.payment_terms}</div>
                      <div className="col-span-2"><span className="text-slate-400">{lang.fields.deliveryTime}:</span> {order.delivery_time}</div>
                    </div>
                  </div>

                  {/* Formal Sales Contract Preamble */}
                  {activeDoc === 'sc' && contractTpl.id !== 'compact' && (
                    <div className="mt-4 text-[11px] text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50/70 p-3 rounded-lg border border-slate-200">
                      {contractTpl.preamble(order, company)}
                    </div>
                  )}

                  {/* Items Table — Adapts per Document Type */}
                  <div className="mt-4 overflow-hidden rounded-lg border" style={{ borderColor: theme.border }}>
                    {activeDoc === 'pl' ? (
                      /* Packing List Columns */
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr style={{ backgroundColor: theme.primary, color: '#ffffff' }}>
                            <th className="px-2.5 py-2 text-left">{lang.fields.itemNo}</th>
                            <th className="px-2.5 py-2 text-left">{lang.fields.sku}</th>
                            <th className="px-2.5 py-2 text-left">{lang.fields.description}</th>
                            <th className="px-2.5 py-2 text-left">{lang.fields.packing}</th>
                            <th className="px-2.5 py-2 text-right">{lang.fields.qty}</th>
                            <th className="px-2.5 py-2 text-right">{lang.fields.packages}</th>
                            <th className="px-2.5 py-2 text-right">{lang.fields.netWeight}</th>
                            <th className="px-2.5 py-2 text-right">{lang.fields.grossWeight}</th>
                            <th className="px-2.5 py-2 text-right">{lang.fields.volume}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {items.map((it, i) => (
                            <tr key={i}>
                              <td className="px-2.5 py-2">{i + 1}</td>
                              <td className="px-2.5 py-2 font-mono font-medium">{it.sku}</td>
                              <td className="px-2.5 py-2">
                                <div className="font-semibold text-slate-900">{it.name_en}</div>
                                <div className="text-[10px] text-slate-500">{it.specs}</div>
                              </td>
                              <td className="px-2.5 py-2">{it.packing_type}</td>
                              <td className="px-2.5 py-2 text-right">{it.quantity} {it.unit}</td>
                              <td className="px-2.5 py-2 text-right">{it.packages}</td>
                              <td className="px-2.5 py-2 text-right">{(it.nw_unit * it.quantity).toLocaleString()}</td>
                              <td className="px-2.5 py-2 text-right">{(it.gw_unit * it.quantity).toLocaleString()}</td>
                              <td className="px-2.5 py-2 text-right">{(it.cbm_unit * it.quantity).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="font-bold" style={{ backgroundColor: theme.primaryLight, color: theme.textAccent }}>
                            <td colSpan={4} className="px-2.5 py-2 text-right">{lang.fields.totalSummary}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalQty}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalPackages}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalNw.toLocaleString()}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalGw.toLocaleString()}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalCbm.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    ) : activeDoc === 'customs' ? (
                      /* Customs Declaration Columns */
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr style={{ backgroundColor: theme.primary, color: '#ffffff' }}>
                            <th className="px-2.5 py-2 text-left">项号</th>
                            <th className="px-2.5 py-2 text-left">商品编号 (HS)</th>
                            <th className="px-2.5 py-2 text-left">中文品名 / 规范申报要素</th>
                            <th className="px-2.5 py-2 text-right">数量及单位</th>
                            <th className="px-2.5 py-2 text-right">单价 ({order.currency})</th>
                            <th className="px-2.5 py-2 text-right">总价 ({order.currency})</th>
                            <th className="px-2.5 py-2 text-right">净重(kg)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {items.map((it, i) => (
                            <tr key={i}>
                              <td className="px-2.5 py-2">{i + 1}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{it.hs_code || '-'}</td>
                              <td className="px-2.5 py-2">
                                <div className="font-semibold text-slate-900">{it.name_cn || it.name_en}</div>
                                <div className="text-[10px] text-slate-500 font-mono">{it.customs_elements || it.specs}</div>
                              </td>
                              <td className="px-2.5 py-2 text-right">{it.quantity} {it.unit}</td>
                              <td className="px-2.5 py-2 text-right">{Number(it.unit_price).toLocaleString()}</td>
                              <td className="px-2.5 py-2 text-right font-semibold">{Number(it.quantity * it.unit_price).toLocaleString()}</td>
                              <td className="px-2.5 py-2 text-right">{(it.nw_unit * it.quantity).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="font-bold" style={{ backgroundColor: theme.primaryLight, color: theme.textAccent }}>
                            <td colSpan={3} className="px-2.5 py-2">
                              境内发货人海关编码: {company?.customs_code} | 监管方式: 一般贸易 (0110) | 总件数: {totals.totalPackages} | 总毛重: {totals.totalGw} kg
                            </td>
                            <td className="px-2.5 py-2 text-right">{totals.totalQty}</td>
                            <td className="px-2.5 py-2 text-right">合计</td>
                            <td className="px-2.5 py-2 text-right">{fmtMoney(totals.grandTotal)}</td>
                            <td className="px-2.5 py-2 text-right">{totals.totalNw.toLocaleString()}</td>
                          </tr>
                        </tfoot>
                      </table>
                    ) : (
                      /* Quotation / PI / SC / CI Commercial Table */
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr style={{ backgroundColor: theme.primary, color: '#ffffff' }}>
                            <th className="px-2.5 py-2 text-left w-8">{lang.fields.itemNo}</th>
                            {showPhotos && hasAnyPhoto && <th className="px-2 py-2 text-center w-16">Photo</th>}
                            <th className="px-2.5 py-2 text-left w-24">{lang.fields.sku}</th>
                            <th className="px-2.5 py-2 text-left">{lang.fields.description}</th>
                            {activeDoc === 'ci' && <th className="px-2.5 py-2 text-left w-24">{lang.fields.hsCode}</th>}
                            <th className="px-2.5 py-2 text-right w-16">{lang.fields.qty}</th>
                            <th className="px-2.5 py-2 text-right w-24">{lang.fields.unitPrice}</th>
                            <th className="px-2.5 py-2 text-right w-28">{lang.fields.amount}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {items.map((it, i) => (
                            <tr key={i}>
                              <td className="px-2.5 py-2 align-top">{i + 1}</td>
                              {showPhotos && hasAnyPhoto && (
                                <td className="px-2 py-1.5 align-middle text-center">
                                  {it.image_url ? (
                                    <img
                                      src={resolveAssetUrl(it.image_url)}
                                      alt={it.sku}
                                      className="w-12 h-10 object-cover rounded border border-slate-200 mx-auto"
                                    />
                                  ) : (
                                    <span className="text-[10px] text-slate-300">-</span>
                                  )}
                                </td>
                              )}
                              <td className="px-2.5 py-2 align-top font-mono font-semibold text-slate-700">{it.sku}</td>
                              <td className="px-2.5 py-2">
                                <div className="font-semibold text-slate-900">{it.name_en}</div>
                                {it.specs && <div className="text-[10px] text-slate-500 mt-0.5">{it.specs}</div>}
                              </td>
                              {activeDoc === 'ci' && <td className="px-2.5 py-2 font-mono text-[10px]">{it.hs_code}</td>}
                              <td className="px-2.5 py-2 text-right whitespace-nowrap">{it.quantity} {it.unit}</td>
                              <td className="px-2.5 py-2 text-right whitespace-nowrap">{Number(it.unit_price).toLocaleString()}</td>
                              <td className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                                {Number(it.quantity * it.unit_price).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Financial Totals (for Commercial Docs) */}
                  {activeDoc !== 'pl' && activeDoc !== 'customs' && (
                    <div className="mt-4 flex flex-wrap justify-between items-start gap-4">
                      <div className="flex-1 min-w-[220px] space-y-2">
                        <div className="p-2.5 rounded-lg border text-[11px]" style={{ backgroundColor: theme.primaryLight, borderColor: theme.border }}>
                          <span className="font-bold" style={{ color: theme.textAccent }}>{lang.fields.amountInWords}: </span>
                          <span className="font-mono font-semibold">{numberToEnglishWords(totals.grandTotal, order.currency)}</span>
                        </div>
                        {activeDoc === 'quotation' && order.incoterm === 'EXW' && (
                          <div className="text-[10px] text-slate-500 leading-relaxed">
                            {order.doc_lang === 'zh'
                              ? '注：本报价为 EXW 工厂出厂价（不含国内拖车、出口报关及国际海运保险）。确认配置后，提供目的港即可为您核算 FOB / CIF 运费。'
                              : 'Note: Prices are quoted on EXW China Factory basis (excluding inland trucking, export customs & ocean freight/insurance). FOB or CIF shipping costs can be quoted promptly once your destination port is confirmed.'}
                          </div>
                        )}
                        {order.shipping_marks && (
                          <div className="text-[11px] text-slate-600">
                            <span className="font-semibold">{lang.fields.shippingMarks}: </span>
                            <span className="whitespace-pre-line">{order.shipping_marks}</span>
                          </div>
                        )}
                      </div>

                      <div className="w-64 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-500">{lang.fields.subtotal}:</span>
                          <span className="font-medium">{fmtMoney(totals.subtotal)}</span>
                        </div>
                        {buildDocumentFeePrintLines(
                          feeBreakdown,
                          computedFees,
                          order.incoterm,
                          order.doc_lang,
                          lang.fields
                        ).map((row) => (
                          <div key={row.key} className="flex justify-between">
                            <span className="text-slate-500">{row.label}:</span>
                            <span>{fmtMoney(row.amount)}</span>
                          </div>
                        ))}
                        {Number(order.discount) > 0 && (
                          <div className="flex justify-between text-rose-600">
                            <span>{lang.fields.discount}:</span>
                            <span>- {fmtMoney(order.discount)}</span>
                          </div>
                        )}
                        <div
                          className="flex justify-between pt-2 mt-1 border-t-2 text-sm font-extrabold"
                          style={{ borderColor: theme.primary, color: theme.textAccent }}
                        >
                          <span>{lang.fields.grandTotal} ({order.incoterm}):</span>
                          <span>{fmtMoney(totals.grandTotal)}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bank Info for PI / SC / CI */}
                  {(activeDoc === 'pi' || activeDoc === 'sc' || activeDoc === 'ci') && company?.bank_account && (
                    <div className="print-avoid-break mt-4 p-3 rounded-lg border border-slate-200 bg-slate-50/70 text-[11px]">
                      <div className="font-bold mb-1" style={{ color: theme.primary }}>{lang.fields.bankDetails}</div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                        <div>Beneficiary: <b>{company.bank_beneficiary}</b></div>
                        <div>Bank Name: <b>{company.bank_name}</b></div>
                        <div>Account No.: <b className="font-mono">{company.bank_account}</b></div>
                        <div>SWIFT Code: <b className="font-mono">{company.bank_swift}</b></div>
                        <div className="col-span-2 text-slate-500">Bank Address: {company.bank_address}</div>
                      </div>
                    </div>
                  )}

                  {/* Formal Legal Clauses for Sales Contract (SC) */}
                  {activeDoc === 'sc' && activeClauses.length > 0 ? (
                    <div className="mt-5 space-y-3 border-t-2 pt-4" style={{ borderColor: theme.border }}>
                      <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: theme.textAccent }}>
                        {contractTpl.id === 'bilingual-zh-en'
                          ? '合同条款与条件 / TERMS AND CONDITIONS OF CONTRACT'
                          : 'TERMS AND CONDITIONS OF THIS CONTRACT'}
                      </div>
                      {activeClauses.map((clause, idx) => (
                        <div key={idx} className="print-avoid-break text-[11px] leading-relaxed">
                          <div className="font-bold text-slate-900">{clause.title}</div>
                          <div className="text-slate-700 whitespace-pre-line mt-0.5 pl-2 border-l-2" style={{ borderColor: theme.border }}>
                            {clause.body}
                          </div>
                        </div>
                      ))}
                      {order.notes && (
                        <div className="print-avoid-break text-[11px] text-slate-800 bg-amber-50/60 border border-amber-200 rounded-md p-2.5">
                          <b>Special Remarks / 特别约定: </b>{order.notes}
                        </div>
                      )}

                      {contractTpl.hasFullAnnexes && (
                        <ContractAnnexes
                          lang={contractTpl.annexLang || 'en'}
                          order={order}
                          company={company}
                          grandTotal={totals.grandTotal}
                          theme={theme}
                          docDate={docDate}
                        />
                      )}
                    </div>
                  ) : (
                    /* Terms & Warranty (for QT / PI / CI / PL / Compact SC) */
                    <div className="print-avoid-break mt-4 text-[11px] text-slate-600 space-y-1 border-t border-slate-200 pt-3">
                      <div className="font-bold text-slate-800">{lang.fields.termsNotes}</div>
                      {company?.default_warranty && (
                        <div><b>{lang.fields.warranty}:</b> {company.default_warranty}</div>
                      )}
                      {company?.default_terms && (
                        <div className="whitespace-pre-line text-[10px] text-slate-500">{company.default_terms}</div>
                      )}
                      {order.notes && <div className="text-slate-800 font-medium pt-1">Remark: {order.notes}</div>}
                    </div>
                  )}

                  {/* Signature Area */}
                  <div className="print-avoid-break mt-8 grid grid-cols-2 gap-10 pt-3">
                    <div className="relative">
                      <div className="text-[11px] font-semibold text-slate-600">{lang.fields.sellerSig}</div>
                      <div className="text-[10px] text-slate-400">Authorized Signature &amp; Company Stamp</div>
                      {showStamp && company?.stamp_url && (
                        <img
                          src={resolveAssetUrl(company.stamp_url)}
                          alt="Company Stamp"
                          className="absolute left-20 top-2 h-20 max-w-[150px] object-contain opacity-90 pointer-events-none select-none"
                        />
                      )}
                      <div className="mt-10 border-b border-slate-400 pb-1 font-bold text-xs" style={{ color: theme.primary }}>
                        {company?.name_en}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400">Date: {docDate}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">{lang.fields.buyerSig}</div>
                      <div className="text-[10px] text-slate-400">Authorized Signature &amp; Company Stamp</div>
                      <div className="mt-10 border-b border-slate-400 pb-1 font-bold text-xs text-slate-700">
                        {order.buyer_company || ' '}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400">Date: ____________________</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Smart Inquiry Parser */}
      {inquiryModal && (
        <div className="no-print fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                智能询盘解析（自动匹配发电机机型填单）
              </div>
              <button onClick={() => setInquiryModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-500">
                直接粘贴客户的英文询盘邮件或 WhatsApp 消息，系统会在本地自动识别买方公司、邮箱、电话、贸易术语、目的港以及功率（kVA/kW）并匹配你产品库中的发电机：
              </p>
              <AutoTextarea
                minRows={5}
                maxHeight={400}
                value={inquiryText}
                onChange={(e) => setInquiryText(e.target.value)}
                placeholder="示例：Hi, I'm Ahmed from Al-Noor Energy LLC, please quote 2 units of 100kVA Perkins silent generator and ATS cabinet, CIF Lagos, email: ahmed@alnoor.com, phone +234-803-111-2233"
                className="w-full border border-slate-200 rounded-lg p-3 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {inquiryResultTip && (
                <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
                  已填入：{inquiryResultTip}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setInquiryModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={handleApplyInquiry}
                  disabled={!inquiryText.trim()}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  立即解析并填入当前订单
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: English Email & WhatsApp Outreach Templates */}
      {emailModal && (
        <div className="no-print fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Mail className="w-4 h-4 text-emerald-600" />
                一键生成英文报价邮件 / WhatsApp 话术
              </div>
              <button onClick={() => setEmailModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex gap-2">
                {[
                  { id: 'email_quote', label: '正式英文报价邮件' },
                  { id: 'whatsapp_quote', label: 'WhatsApp 简短报价' },
                  { id: 'email_pi', label: 'PI & 合同催付定金邮件' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setEmailType(m.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      emailType === m.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <AutoTextarea
                readOnly
                minRows={10}
                maxHeight={480}
                value={outreachContent}
                className="w-full border border-slate-200 rounded-lg p-3 text-xs font-mono leading-relaxed bg-slate-50 text-slate-800"
              />
              <div className="flex items-center justify-end gap-3">
                {copiedTip && <span className="text-xs text-emerald-600 font-medium">已复制到剪贴板！</span>}
                <button
                  onClick={handleCopyOutreach}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> 一键复制全文
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Visual Generator Picker Modal */}
      <ProductPickerModal
        open={prodPickerOpen}
        products={products}
        isAdmin={isAdmin}
        addedCounts={addedCounts}
        initialQuery={prodPickerQuery}
        onAdd={handleAddProductObj}
        onClose={() => setProdPickerOpen(false)}
      />

      {/* Visual Customer Picker Modal */}
      <CustomerPickerModal
        open={custPickerOpen}
        customers={customers}
        selectedId={order.customer_id}
        onSelect={(c) => handleSelectCustomer(String(c.id))}
        onClose={() => setCustPickerOpen(false)}
      />

      {/* Shared Library Photo Picker for Line Item */}
      <LibraryImagePickerModal
        open={itemImgPickerIdx !== null}
        title="从共享素材库更换报价明细实拍图"
        onSelectDataUrl={(dataUrl) => {
          if (itemImgPickerIdx !== null) {
            updateItem(itemImgPickerIdx, { image_url: dataUrl });
          }
        }}
        onClose={() => setItemImgPickerIdx(null)}
      />

      {/* Silent Canopy & Trailer Price Reference Table Modal */}
      <EnclosurePriceModal
        open={enclosureModalOpen}
        onClose={() => setEnclosureModalOpen(false)}
        isAdmin={isAdmin}
        currency={order.currency}
        fxRate={effectiveFxRate}
        markupPct={systemMarkupPct}
      />

      {/* Alternator Brand Price-Diff Table Modal */}
      <AlternatorPriceModal
        open={altPriceModalOpen}
        onClose={() => setAltPriceModalOpen(false)}
        onSaved={() => loadAltPricing(order.currency || 'USD')}
        isAdmin={isAdmin}
        currency={order.currency}
        fxRate={effectiveFxRate}
        markupPct={systemMarkupPct}
      />
    </div>
  );
};
