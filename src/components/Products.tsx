import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, X, Zap, Package, Upload, ImageIcon, Globe, ExternalLink, RefreshCw, FileText, Eye, SlidersHorizontal, Cpu } from 'lucide-react';
import { api, resolveAssetUrl } from '../api';
import { compressImageFile } from '../utils/image';
import { LibraryImagePickerModal } from './LibraryImagePickerModal';
import { EnclosurePriceModal } from './EnclosurePriceModal';
import { AlternatorPriceModal } from './AlternatorPriceModal';
import { AutoTextarea } from './AutoTextarea';
import {
  ALTERNATOR_BRANDS,
  ENGINE_BRAND_PRESETS,
  applyAlternatorToSpecs,
  detectAlternatorBrandId,
  extractAlternatorSuffix,
  formatAlternatorDisplay,
  getAlternatorBadgeCn,
  type AlternatorBrandId,
} from '../data/alternatorConfig';
import type { Product } from '../types';

const EMPTY_PRODUCT: Partial<Product> = {
  sku: '',
  name_en: '',
  name_cn: '',
  category: 'Silent Generator',
  power_kva: '',
  power_kw: '',
  engine_brand: '',
  alternator_brand: 'Wuxi Weineng (无锡威能) 100% Copper Brushless',
  voltage_freq: '400/230V, 50Hz',
  unit: 'SET',
  unit_price: 0,
  hs_code: '8502110000',
  customs_elements: '',
  packing_type: 'Plywood Case',
  dimension_mm: '',
  cbm: 0,
  net_weight: 0,
  gross_weight: 0,
  image_url: '',
  specs: '',
};

interface Props {
  isAdmin: boolean;
  onQuickQuote?: (product: Product) => void;
}

function parseDimensions(raw?: string): { l: string; w: string; h: string } {
  const parts = String(raw || '')
    .split(/[xX*×]/)
    .map((s) => s.trim());
  return {
    l: parts[0] || '',
    w: parts[1] || '',
    h: parts[2] || '',
  };
}

const SERIES_TABS = [
  { value: 'all', label: '全部系列' },
  { value: 'Cummins Series', label: '康明斯 Cummins' },
  { value: 'Perkins Series', label: '帕金斯 Perkins' },
  { value: 'Leiteng Series', label: '潍坊雷腾动力' },
  { value: 'Yuchai Series', label: '玉柴 Yuchai' },
  { value: 'Shangchai Series', label: '上柴 Shangchai' },
  { value: 'Weichai Series', label: '潍柴 Weichai' },
  { value: 'Portable Series', label: '风冷一体机 3-15kW' },
];

const POWER_RANGES = [
  { id: 'all', label: '全部功率', match: () => true },
  { id: 'small', label: '≤15kW 小型', match: (kw: number) => kw > 0 && kw <= 15 },
  { id: '20_50', label: '20–50kW', match: (kw: number) => kw >= 20 && kw <= 55 },
  { id: '60_150', label: '60–150kW', match: (kw: number) => kw >= 60 && kw <= 165 },
  { id: '200_300', label: '200–300kW', match: (kw: number) => kw >= 170 && kw <= 350 },
  { id: '400_600', label: '400–600kW', match: (kw: number) => kw >= 360 },
];

const POWER_TIERS = [
  { id: 'all', label: '全部功率口径' },
  { id: 'standard_80', label: '80%标配（备用首选）' },
  { id: 'prime_100', label: '100%足功率（常用连续）' },
  { id: 'portable', label: '小型风冷（3–15kW）' },
];

const POWER_FACTOR = 0.8;

const UNIT_OPTIONS = [
  { value: 'SET', label: 'SET（台 / 套 · 发电机组默认）' },
  { value: 'UNIT', label: 'UNIT（台 / 单元）' },
  { value: 'PCS', label: 'PCS（件 / 个 · 配件/滤芯/控制器）' },
  { value: 'KIT', label: 'KIT（套 · 保养包/维修套件）' },
  { value: 'PAIR', label: 'PAIR（对 / 副 · 电瓶/电缆接头）' },
  { value: 'BOX', label: 'BOX（箱 / 盒）' },
  { value: 'CTN', label: 'CTN（纸箱 Carton）' },
  { value: 'CASE', label: 'CASE（木箱 Wooden/Plywood Case）' },
  { value: 'PLT', label: 'PLT（托盘 Pallet）' },
  { value: 'M', label: 'M（米 · 电缆/排烟管）' },
  { value: 'ROLL', label: 'ROLL（卷 · 线缆/密封条）' },
  { value: 'KG', label: 'KG（千克）' },
  { value: 'L', label: 'L（升 · 机油/防冻液）' },
  { value: 'LOT', label: 'LOT（批 · 整批备件/工程包）' },
];

function parsePowerNumeric(raw?: string): string {
  const m = String(raw || '').match(/(\d+(?:\.\d+)?)/);
  return m ? m[1] : '';
}

function sanitizePowerInput(raw: string): string {
  let cleaned = raw.replace(/[^\d.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx !== -1) {
    cleaned = cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '');
    const [intPart, decPart] = cleaned.split('.');
    cleaned = `${intPart}.${decPart.slice(0, 2)}`;
  }
  if (cleaned.length > 1 && cleaned.startsWith('0') && cleaned[1] !== '.') {
    cleaned = cleaned.replace(/^0+/, '') || '0';
  }
  return cleaned;
}

function formatPowerNum(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  return String(Number(n.toFixed(2)));
}

function parseKwNumber(raw?: string): number {
  const m = String(raw || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

function inferActiveMarkupPct(products: Product[], companyDefault?: number | null): number {
  if (companyDefault !== null && companyDefault !== undefined && Number.isFinite(Number(companyDefault))) {
    return Number(companyDefault);
  }
  const counts = new Map<number, number>();
  for (const p of products) {
    if (Number(p.cost_cny || 0) > 0 && p.markup_pct !== undefined && p.markup_pct !== null && Number.isFinite(Number(p.markup_pct))) {
      const m = Number(p.markup_pct);
      counts.set(m, (counts.get(m) || 0) + 1);
    }
  }
  let best: number | null = null;
  let bestCnt = -1;
  for (const [m, cnt] of counts.entries()) {
    if (cnt > bestCnt) {
      best = m;
      bestCnt = cnt;
    }
  }
  return best !== null ? best : 18;
}

export const Products: React.FC<Props> = ({ isAdmin, onQuickQuote }) => {
  const [list, setList] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [activeSeries, setActiveSeries] = useState('all');
  const [powerRange, setPowerRange] = useState('all');
  const [powerTier, setPowerTier] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(18);
  const [libImgPickerOpen, setLibImgPickerOpen] = useState(false);
  const [enclosureModalOpen, setEnclosureModalOpen] = useState(false);
  const [altPriceModalOpen, setAltPriceModalOpen] = useState(false);
  const [altFilter, setAltFilter] = useState<'all' | AlternatorBrandId>('all');
  const [detailItem, setDetailItem] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [liveFx, setLiveFx] = useState<{ rate: number; source: string; fallback?: boolean } | null>(null);
  const [activeMarkup, setActiveMarkup] = useState<number>(18);
  const [markupInput, setMarkupInput] = useState('18');
  const [repricing, setRepricing] = useState(false);
  const [repriceMsg, setRepriceMsg] = useState('');
  const [editing, setEditing] = useState<Partial<Product>>(EMPTY_PRODUCT);
  const [altBrandId, setAltBrandId] = useState<AlternatorBrandId>('weineng');
  const [altSuffix, setAltSuffix] = useState('');
  const [kvaInput, setKvaInput] = useState('');
  const [kwInput, setKwInput] = useState('');
  const [dimL, setDimL] = useState('');
  const [dimW, setDimW] = useState('');
  const [dimH, setDimH] = useState('');
  const [siteStatus, setSiteStatus] = useState<{
    site_url: string;
    published_count: number;
    website_customers: number;
    last_publish: { summary: string; created_at: string; status: string } | null;
  } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<{ type: 'ok' | 'err'; text: string; url?: string } | null>(null);

  const openModal = (item: Partial<Product>) => {
    const parsed = parseDimensions(item.dimension_mm);
    const detectedAlt = detectAlternatorBrandId(item);
    const detectedSuf = extractAlternatorSuffix(item.alternator_brand);
    const nextItem: Partial<Product> = {
      ...item,
      markup_pct: item.markup_pct !== undefined && item.markup_pct !== null ? item.markup_pct : activeMarkup,
      alternator_brand:
        item.alternator_brand?.trim() ||
        (item.category === 'Portable Series' ? '100% Copper AVR Alternator' : formatAlternatorDisplay(detectedAlt, detectedSuf)),
    };
    setEditing(nextItem);
    setAltBrandId(detectedAlt);
    setAltSuffix(detectedSuf);
    setKvaInput(parsePowerNumeric(item.power_kva));
    setKwInput(parsePowerNumeric(item.power_kw));
    setDimL(parsed.l);
    setDimW(parsed.w);
    setDimH(parsed.h);
    setModalOpen(true);
  };

  const handleSelectAlternatorInModal = (nextBrand: AlternatorBrandId, nextSuf = altSuffix) => {
    setAltBrandId(nextBrand);
    setAltSuffix(nextSuf);
    setEditing((prev) => ({
      ...prev,
      alternator_brand: formatAlternatorDisplay(nextBrand, nextSuf),
      specs: prev.specs ? applyAlternatorToSpecs(prev.specs, nextBrand, nextSuf) : prev.specs,
    }));
  };

  const handleApplyEnginePreset = (presetId: string) => {
    const preset = ENGINE_BRAND_PRESETS.find((x) => x.id === presetId);
    if (!preset) return;
    setAltBrandId(preset.default_alternator);
    setEditing((prev) => ({
      ...prev,
      category: preset.category,
      engine_brand: preset.name_en,
      alternator_brand: formatAlternatorDisplay(preset.default_alternator, altSuffix),
      specs: prev.specs ? applyAlternatorToSpecs(prev.specs, preset.default_alternator, altSuffix) : prev.specs,
    }));
  };

  const handleKvaChange = (raw: string) => {
    const cleaned = sanitizePowerInput(raw);
    setKvaInput(cleaned);
    if (!cleaned || cleaned === '.') {
      setKwInput('');
      setEditing((prev) => ({ ...prev, power_kva: '', power_kw: '' }));
      return;
    }
    const kvaNum = Number(cleaned);
    const kvaNorm = formatPowerNum(kvaNum);
    const kwStr = formatPowerNum(kvaNum * POWER_FACTOR);
    setKwInput(kwStr);
    setEditing((prev) => ({
      ...prev,
      power_kva: kvaNorm ? `${kvaNorm}kVA` : '',
      power_kw: kwStr ? `${kwStr}kW` : '',
    }));
  };

  const handleKwChange = (raw: string) => {
    const cleaned = sanitizePowerInput(raw);
    setKwInput(cleaned);
    if (!cleaned || cleaned === '.') {
      setKvaInput('');
      setEditing((prev) => ({ ...prev, power_kva: '', power_kw: '' }));
      return;
    }
    const kwNum = Number(cleaned);
    const kwNorm = formatPowerNum(kwNum);
    const kvaStr = formatPowerNum(kwNum / POWER_FACTOR);
    setKvaInput(kvaStr);
    setEditing((prev) => ({
      ...prev,
      power_kva: kvaStr ? `${kvaStr}kVA` : '',
      power_kw: kwNorm ? `${kwNorm}kW` : '',
    }));
  };

  const handleDimensionChange = (nextL: string, nextW: string, nextH: string) => {
    setDimL(nextL);
    setDimW(nextW);
    setDimH(nextH);
    const lNum = Number(nextL);
    const wNum = Number(nextW);
    const hNum = Number(nextH);
    const dimStr = [nextL, nextW, nextH].some((v) => v.trim() !== '')
      ? `${nextL || 0}x${nextW || 0}x${nextH || 0}`
      : '';
    setEditing((prev) => ({
      ...prev,
      dimension_mm: dimStr,
      cbm: lNum > 0 && wNum > 0 && hNum > 0 ? Number(((lNum * wNum * hNum) / 1e9).toFixed(3)) : prev.cbm,
    }));
  };

  const load = async (q = search, syncMarkup = false) => {
    const [prods, comp] = await Promise.all([
      api.getProducts(q),
      syncMarkup && isAdmin ? api.getCompany().catch(() => null) : Promise.resolve(null),
    ]);
    setList(prods);
    if (syncMarkup && isAdmin) {
      const resolved = inferActiveMarkupPct(prods, comp?.default_markup_pct);
      setActiveMarkup(resolved);
      setMarkupInput(String(resolved));
    }
    api.getSiteStatus().then(setSiteStatus).catch(() => {});
  };

  useEffect(() => {
    load(search, true);
    api.getFxRate('USD', false).then((r) => setLiveFx(r)).catch(() => {});
  }, [isAdmin]);

  const handleRepriceAll = async () => {
    const pct = Number(markupInput);
    if (Number.isNaN(pct) || pct < 0 || pct > 200) {
      alert('请输入 0–200 之间的加价比例');
      return;
    }
    if (!confirm(`确认按当前最新实时汇率（USD/CNY）统一重算全部机型的参考卖价（底价 + ${pct}%）？\n（仅更新系统内参考卖价，报价单不会显示加价比例）`)) return;
    setRepricing(true);
    setRepriceMsg('');
    try {
      const res = await api.repriceProducts({ markup_pct: pct, use_live_fx: true });
      setLiveFx({ rate: res.fx_rate, source: res.source });
      setActiveMarkup(res.markup_pct);
      setMarkupInput(String(res.markup_pct));
      setRepriceMsg(`已按实时汇率 ${res.fx_rate}（${res.source}）+ ${res.markup_pct}% 重算全部 ${res.updated} 款机型 USD 卖价`);
      await load(search, false);
    } catch (err: any) {
      alert(err?.message || '重算失败');
    } finally {
      setRepricing(false);
    }
  };

  const handleToggleSite = async (p: Product) => {
    const next = p.publish_to_site === 0 ? 1 : 0;
    await api.toggleProductPublish(p.id, next);
    setList((prev) => prev.map((x) => (x.id === p.id ? { ...x, publish_to_site: next } : x)));
    api.getSiteStatus().then(setSiteStatus).catch(() => {});
  };

  const handlePublishSite = async () => {
    if (!confirm('确认将已开启「独立站展示」的公开机型同步到海外官网 dinggangpower.com？（绝不包含底价与成本数据）')) return;
    setPublishing(true);
    setPublishMsg(null);
    try {
      const res = await api.publishToSite();
      setPublishMsg({ type: 'ok', text: res.summary, url: res.site_url });
      api.getSiteStatus().then(setSiteStatus).catch(() => {});
    } catch (err: any) {
      setPublishMsg({ type: 'err', text: err?.message || '发布失败' });
    } finally {
      setPublishing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.sku?.trim() || !editing.name_en?.trim()) return;
    if (editing.id) {
      await api.updateProduct(editing.id, editing);
    } else {
      await api.createProduct(editing);
    }
    setModalOpen(false);
    setEditing(EMPTY_PRODUCT);
    await load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除该机型/选配件？')) return;
    await api.deleteProduct(id);
    await load();
  };

  const handleUploadProductImage = async (file?: File) => {
    if (!file) return;
    const dataUrl = await compressImageFile(file, { maxWidth: 400, maxHeight: 300, preserveAlpha: false, quality: 0.82 });
    setEditing((prev) => ({ ...prev, image_url: dataUrl }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">发电机机型与选配件库</h1>
          <p className="text-sm text-slate-500 mt-1">统一维护功率、发动机/电球配置、HS 编码、报关要素及单台尺寸重量（报价/装箱单自动带出）</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAltPriceModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 border border-indigo-300 px-3.5 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-100 cursor-pointer"
          >
            <Cpu className="w-4 h-4" />
            发电机差价表
          </button>
          <button
            type="button"
            onClick={() => setEnclosureModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3.5 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            静音箱 / 拖车价格表
          </button>
          {isAdmin && (
            <>
              <button
                onClick={handlePublishSite}
                disabled={publishing}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {publishing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                {publishing ? '正在同步到官网...' : `一键发布到独立站 (${siteStatus?.published_count ?? list.filter((x) => x.publish_to_site !== 0).length})`}
              </button>
              <button
                onClick={() => openModal(EMPTY_PRODUCT)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                新增机型 / 选配件
              </button>
            </>
          )}
        </div>
      </div>

      {(siteStatus || publishMsg) && (
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <Globe className="w-4 h-4" /> 独立站双向联动
            </span>
            {siteStatus?.last_publish ? (
              <span>
                最近发布：{siteStatus.last_publish.summary}（{siteStatus.last_publish.created_at}）
              </span>
            ) : (
              <span>点击右上角「一键发布到独立站」即可把公开机型同步到海外官网（自动排除底价）</span>
            )}
            {siteStatus && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
                官网回流客户：{siteStatus.website_customers}
              </span>
            )}
          </div>
          <a
            href={(siteStatus?.site_url || 'https://www.dinggangpower.com') + '/diesel.html'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
          >
            查看官网机型页 <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {publishMsg && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
            publishMsg.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <span>{publishMsg.text}</span>
          {publishMsg.url && (
            <a href={publishMsg.url} target="_blank" rel="noopener noreferrer" className="underline ml-3">
              打开官网验证 →
            </a>
          )}
        </div>
      )}

      {isAdmin && (
        <div className="bg-amber-50/70 rounded-xl border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-amber-900">
            <span className="font-semibold">内部定价基准（仅管理员可见，报价单不展示）：</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-200/80 text-amber-950 font-bold">
              当前已生效：+{activeMarkup}%
            </span>
            <span>
              当前实时汇率：<strong>1 USD = {liveFx?.rate ? liveFx.rate.toFixed(4) : '获取中...'} CNY</strong>
              {liveFx?.source ? `（${liveFx.source}）` : ''}
            </span>
            <span className="text-amber-700">默认规则：2026 EXW 底价 ÷ 实时汇率 × (1 + 加价%)（美金自动凑整 $10，底价&lt;1万凑 $5）</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-amber-800">加价 %</label>
            <input
              type="number"
              step="1"
              min="0"
              max="200"
              value={markupInput}
              onChange={(e) => setMarkupInput(e.target.value)}
              className="w-16 px-2 py-1 rounded border border-amber-300 bg-white text-slate-900 text-xs font-semibold text-center"
            />
            <button
              type="button"
              disabled={repricing}
              onClick={handleRepriceAll}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-600 text-white font-medium hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${repricing ? 'animate-spin' : ''}`} />
              {repricing ? '重算中...' : '按实时汇率重算全部卖价'}
            </button>
          </div>
          {repriceMsg && <div className="w-full text-emerald-700 font-medium">{repriceMsg}</div>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              load(e.target.value);
            }}
            placeholder="搜索型号、功率(如50kW/100kVA)、发动机或发电机品牌(威能/法拉第/斯坦福)..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SERIES_TABS.map((tab) => {
            const count = tab.value === 'all' ? list.length : list.filter((p) => p.category === tab.value).length;
            const active = activeSeries === tab.value;
            return (
              <button
                key={tab.value}
                onClick={() => setActiveSeries(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  active ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">功率段：</span>
          {POWER_RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setPowerRange(r.id)}
              className={`px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
                powerRange === r.id
                  ? 'bg-blue-600 text-white font-medium'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">功率口径：</span>
          {POWER_TIERS.map((t) => (
            <button
              key={t.id}
              onClick={() => setPowerTier(t.id)}
              className={`px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
                powerTier === t.id
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-500 mr-1">默认发电机（电球）：</span>
        <button
          type="button"
          onClick={() => setAltFilter('all')}
          className={`px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
            altFilter === 'all'
              ? 'bg-indigo-600 text-white font-medium'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          全部电球
        </button>
        {ALTERNATOR_BRANDS.map((b) => {
          const cnt = list.filter((p) => p.category !== 'Portable Series' && detectAlternatorBrandId(p) === b.id).length;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setAltFilter(b.id)}
              className={`px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
                altFilter === b.id
                  ? 'bg-indigo-600 text-white font-medium'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {b.name_cn}{cnt > 0 ? ` (${cnt})` : ''}
            </button>
          );
        })}
      </div>

      {(() => {
        const filteredList = list
          .filter((p) => activeSeries === 'all' || p.category === activeSeries)
          .filter((p) => powerTier === 'all' || (p.power_tier || 'standard_80') === powerTier)
          .filter((p) => altFilter === 'all' || (p.category !== 'Portable Series' && detectAlternatorBrandId(p) === altFilter))
          .filter((p) => {
            const rule = POWER_RANGES.find((r) => r.id === powerRange);
            return !rule || rule.match(parseKwNumber(p.power_kw));
          });
        const shownList = filteredList.slice(0, visibleLimit);
        const remainingList = filteredList.length - shownList.length;
        return (
          <>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shownList.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{p.sku}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700">{p.category}</span>
                  {p.power_tier === 'prime_100' ? (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">100%足功率</span>
                  ) : p.power_tier === 'portable' ? (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">风冷小型</span>
                  ) : (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">80%标配</span>
                  )}
                  <span
                    className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium"
                    title={p.alternator_brand || '默认无锡威能'}
                  >
                    电球: {getAlternatorBadgeCn(p)}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-lg font-bold text-slate-900">${Number(p.unit_price).toLocaleString()}</span>
                    {isAdmin && p.cost_cny ? (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold" title="仅系统内部显示，报价单不体现">
                        含+{Number(p.markup_pct ?? 18)}%
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    / {p.unit}
                    {isAdmin && p.cost_cny ? ` · 底价 ¥${Number(p.cost_cny).toLocaleString()}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 mt-3">
                {p.image_url ? (
                  <img
                    src={resolveAssetUrl(p.image_url)}
                    alt={p.name_en}
                    loading="lazy"
                    onClick={() => setDetailItem(p)}
                    title="点击查看大图与完整技术参数"
                    className="w-24 h-20 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-50 cursor-pointer hover:opacity-90 transition"
                  />
                ) : (
                  <div
                    onClick={() => setDetailItem(p)}
                    className="w-24 h-20 rounded-lg border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-slate-300 shrink-0 cursor-pointer"
                  >
                    <ImageIcon className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3
                    onClick={() => setDetailItem(p)}
                    className="font-semibold text-slate-900 leading-snug cursor-pointer hover:text-blue-600"
                  >
                    {p.name_en}
                  </h3>
                  {p.name_cn && <p className="text-xs text-slate-500 mt-0.5">{p.name_cn}</p>}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-3">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{p.power_kva || '-'} / {p.power_kw || '-'}</span>
                </div>
                <div className="text-slate-600 truncate" title={p.voltage_freq}>{p.voltage_freq}</div>
                <div className="text-slate-600 truncate" title={p.engine_brand}>发动机: {p.engine_brand || '-'}</div>
                <div className="text-indigo-700 font-medium truncate" title={p.alternator_brand}>
                  发电机: {getAlternatorBadgeCn(p)}{extractAlternatorSuffix(p.alternator_brand) ? ` (${extractAlternatorSuffix(p.alternator_brand)})` : ''}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-slate-400" />
                  {p.cbm} CBM
                </span>
                <span>净/毛重: {p.net_weight}/{p.gross_weight} kg</span>
                <span>HS: {p.hs_code || '-'}</span>
              </div>
              {p.specs && <p className="mt-2 text-xs text-slate-400 line-clamp-2">{p.specs}</p>}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => handleToggleSite(p)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border cursor-pointer transition ${
                    p.publish_to_site !== 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-medium'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                  title="切换该机型是否发布到海外独立站 dinggangpower.com"
                >
                  <Globe className="w-3 h-3" />
                  {p.publish_to_site !== 0 ? '独立站已上架' : '独立站隐藏'}
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {p.publish_to_site !== 0 ? '官网公开机型' : '仅内部报价'}
                </span>
              )}
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => setDetailItem(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> 详情
                </button>
                {onQuickQuote && (
                  <button
                    type="button"
                    onClick={() => onQuickQuote(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md bg-blue-600 text-white font-medium hover:bg-blue-700 cursor-pointer"
                    title="直接带入该机型图片、价格与技术参数生成报价单/PI/合同"
                  >
                    <FileText className="w-3.5 h-3.5" /> 快速报价
                  </button>
                )}
                {isAdmin && (
                  <>
                    <button
                      onClick={() => openModal(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> 编辑
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-red-100 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 删除
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {remainingList > 0 && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 18)}
            className="px-5 py-2 rounded-lg border border-slate-300 bg-white hover:border-blue-500 hover:text-blue-600 text-xs font-medium text-slate-700 cursor-pointer transition"
          >
            按需加载更多机型（再看 {Math.min(18, remainingList)} 款 · 剩余 {remainingList} 款，已显示 {shownList.length}/{filteredList.length}）
          </button>
        </div>
      )}
          </>
        );
      })()}

      {/* Detail Quick-View Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">{detailItem.sku}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">{detailItem.category}</span>
                </div>
                <h3 className="font-bold text-slate-900 mt-1">{detailItem.name_en}</h3>
                {detailItem.name_cn && <p className="text-xs text-slate-500">{detailItem.name_cn}</p>}
              </div>
              <button onClick={() => setDetailItem(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center min-h-[210px]">
                  {detailItem.image_url ? (
                    <img src={resolveAssetUrl(detailItem.image_url)} alt={detailItem.name_en} className="w-full h-full max-h-[280px] object-contain bg-white" />
                  ) : (
                    <div className="text-slate-300 flex flex-col items-center gap-1 text-xs">
                      <ImageIcon className="w-8 h-8" /> 暂无实拍图
                    </div>
                  )}
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-blue-700">参考对外卖价（报价单仅显示单价）</span>
                      {isAdmin && detailItem.cost_cny ? (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                          已含 +{Number(detailItem.markup_pct ?? 18)}% 加价
                        </span>
                      ) : null}
                    </div>
                    <div className="text-2xl font-bold text-slate-900 mt-0.5">
                      ${Number(detailItem.unit_price).toLocaleString()} <span className="text-xs font-normal text-slate-500">/ {detailItem.unit}</span>
                    </div>
                  </div>
                  {isAdmin && detailItem.cost_cny ? (() => {
                    const fxUsed = Number(detailItem.fx_rate_used || liveFx?.rate || 6.7017);
                    const mp = Number(detailItem.markup_pct ?? 18);
                    const rawUsd = fxUsed > 0 ? (Number(detailItem.cost_cny) / fxUsed) * (1 + mp / 100) : 0;
                    const step = Number(detailItem.cost_cny) >= 10000 ? 10 : 5;
                    const roundedUsd = Math.round(rawUsd / step) * step;
                    return (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                        <div className="font-semibold text-amber-800">内部工厂底价核算（仅管理员可见，不打印）</div>
                        <div>2026 EXW 含税底价：<strong>¥{Number(detailItem.cost_cny).toLocaleString()}</strong></div>
                        <div>
                          定价依据：¥{Number(detailItem.cost_cny).toLocaleString()} ÷ 汇率 <strong>{fxUsed.toFixed(4)}</strong> × (1 + <strong>{mp}%</strong>)
                          {rawUsd > 0 && (
                            <>
                              {' '}= <strong>${rawUsd.toFixed(2)}</strong> → 按外贸习惯凑整 ${step} 得 <strong>${roundedUsd.toLocaleString()}</strong>
                            </>
                          )}
                        </div>
                        <div className="text-[11px] text-amber-700">注：因美金单价自动凑整 ${step} 及汇率波动，报价单折算毛利与「底价×{mp}%」会有几元到几十元尾差；FOB/CIF 出口可享 {detailItem.rebate_rate ?? 13}% 退税，EXW 自提不退税。</div>
                      </div>
                    );
                  })() : null}
                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3">
                    <div><span className="text-slate-400">功率：</span><strong>{detailItem.power_kw} / {detailItem.power_kva}</strong></div>
                    <div><span className="text-slate-400">电压/频率：</span>{detailItem.voltage_freq}</div>
                    <div className="col-span-2"><span className="text-slate-400">发动机：</span><strong>{detailItem.engine_brand || '-'}</strong></div>
                    <div className="col-span-2">
                      <span className="text-slate-400">默认发电机（电球）：</span>
                      <strong className="text-indigo-700">{getAlternatorBadgeCn(detailItem)}</strong>
                      {detailItem.alternator_brand ? <span className="text-slate-500 ml-1">({detailItem.alternator_brand})</span> : null}
                    </div>
                    <div><span className="text-slate-400">尺寸(mm)：</span>{detailItem.dimension_mm || '-'}</div>
                    <div><span className="text-slate-400">体积：</span>{detailItem.cbm} CBM</div>
                    <div><span className="text-slate-400">净/毛重：</span>{detailItem.net_weight}/{detailItem.gross_weight} kg</div>
                    <div><span className="text-slate-400">包装：</span>{detailItem.packing_type}</div>
                  </div>
                </div>
              </div>
              {detailItem.specs && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="font-semibold text-slate-700">详细技术参数与选配说明</div>
                  <div className="text-slate-600 whitespace-pre-wrap leading-relaxed">{detailItem.specs}</div>
                </div>
              )}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                <div><strong>HS 编码：</strong>{detailItem.hs_code || '-'}</div>
                {detailItem.customs_elements && <div className="mt-1"><strong>报关要素：</strong>{detailItem.customs_elements}</div>}
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                关闭
              </button>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailItem;
                      setDetailItem(null);
                      openModal(target);
                    }}
                    className="px-3.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    编辑机型参数
                  </button>
                )}
                {onQuickQuote && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailItem;
                      setDetailItem(null);
                      onQuickQuote(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" /> 用此机型立即出报价单 / PI / 合同 →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">{editing.id ? '编辑机型 / 选配件' : '新增发电机机型 / 选配件'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[86vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">型号 / SKU *</label>
                  <input
                    required
                    value={editing.sku || ''}
                    onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">分类</label>
                  <select
                    value={editing.category || 'Silent Generator'}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setEditing((prev) => ({ ...prev, category: nextCat }));
                      if (!editing.id && nextCat !== 'Portable Series') {
                        const autoAlt: AlternatorBrandId =
                          nextCat === 'Cummins Series' || nextCat === 'Perkins Series'
                            ? 'faraday'
                            : nextCat === 'Volvo Series' || nextCat === 'Kubota Series' || nextCat === 'Mitsubishi Series'
                            ? 'stamford'
                            : 'weineng';
                        handleSelectAlternatorInModal(autoAlt, altSuffix);
                      }
                    }}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="Cummins Series">康明斯系列 (东风/重庆康明斯)</option>
                    <option value="Perkins Series">帕金斯系列 (Perkins)</option>
                    <option value="Shangchai Series">上柴系列 (Shangchai · 国产一线)</option>
                    <option value="Yuchai Series">玉柴系列 (Yuchai · 国产一线)</option>
                    <option value="Weichai Series">潍柴系列 (Weichai · 国产一线)</option>
                    <option value="Leiteng Series">原厂潍坊机 / 雷腾动力</option>
                    <option value="Volvo Series">沃尔沃遍达 (Volvo Penta · 少用)</option>
                    <option value="Kubota Series">久保田 (Kubota · 少用)</option>
                    <option value="Mitsubishi Series">三菱 (Mitsubishi · 少用)</option>
                    <option value="Yamaha Series">雅马哈 (Yamaha · 少用)</option>
                    <option value="Portable Series">风冷小型一体机 (3-15kW)</option>
                    <option value="Silent Generator">静音型柴油发电机</option>
                    <option value="Open Type">开架式柴油发电机</option>
                    <option value="Mobile Trailer">拖车式移动电站</option>
                    <option value="Container Type">集装箱式发电机</option>
                    <option value="Accessory">选配件 (ATS/油箱/滤芯)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">基准卖价 (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editing.unit_price ?? 0}
                    onChange={(e) => setEditing({ ...editing, unit_price: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {isAdmin && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-amber-700 mb-1">工厂采购含税底价 (CNY, 仅管理员可见)</label>
                      <input
                        type="number"
                        step="1"
                        value={editing.cost_cny ?? 0}
                        onChange={(e) => setEditing({ ...editing, cost_cny: Number(e.target.value) })}
                        className="w-full border border-amber-200 bg-amber-50/40 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-amber-700 mb-1">出口退税率 (%)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editing.rebate_rate ?? 13}
                        onChange={(e) => setEditing({ ...editing, rebate_rate: Number(e.target.value) })}
                        className="w-full border border-amber-200 bg-amber-50/40 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-end pb-2 text-xs text-slate-400">
                      用于内部毛利与退税测算，绝不会出现在客户单证中
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">英文品名 (用于外贸单证) *</label>
                  <AutoTextarea
                    required
                    minRows={1}
                    value={editing.name_en || ''}
                    onChange={(e) => setEditing({ ...editing, name_en: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">中文品名 (用于报关单)</label>
                  <AutoTextarea
                    minRows={1}
                    value={editing.name_cn || ''}
                    onChange={(e) => setEditing({ ...editing, name_cn: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    功率 (kVA) <span className="text-[11px] font-normal text-slate-400">· PF=0.8 双向换算</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={kvaInput}
                      onChange={(e) => handleKvaChange(e.target.value)}
                      placeholder="仅输入数字，如 50"
                      className="w-full border border-slate-200 rounded-lg pl-3 pr-11 py-2 text-sm font-mono"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                      kVA
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    功率 (kW) <span className="text-[11px] font-normal text-slate-400">· 输入自动算 kVA</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={kwInput}
                      onChange={(e) => handleKwChange(e.target.value)}
                      placeholder="仅输入数字，如 40"
                      className="w-full border border-slate-200 rounded-lg pl-3 pr-10 py-2 text-sm font-mono"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                      kW
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">电压 / 频率</label>
                  <input
                    value={editing.voltage_freq || ''}
                    onChange={(e) => setEditing({ ...editing, voltage_freq: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                      发动机 + 发电机（电球）核心配置
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-indigo-700">快速套用发动机体系：</span>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handleApplyEnginePreset(e.target.value);
                          e.target.value = '';
                        }}
                        className="border border-indigo-200 rounded-md px-2 py-1 text-xs bg-white text-indigo-900 cursor-pointer"
                      >
                        <option value="">-- 选择发动机品牌自动带入默认电球 --</option>
                        {ENGINE_BRAND_PRESETS.map((ep) => (
                          <option key={ep.id} value={ep.id}>
                            [{ep.group}] {ep.name_cn} ({ep.name_en})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">发动机品牌及型号</label>
                      <AutoTextarea
                        minRows={1}
                        placeholder="如 Dongfeng Cummins 4BTA3.9-G2"
                        value={editing.engine_brand || ''}
                        onChange={(e) => setEditing({ ...editing, engine_brand: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-indigo-800 mb-1">
                        默认发电机（电球）品牌 <span className="text-[10px] font-normal text-indigo-500">· 无特别说明默认无锡威能</span>
                      </label>
                      <select
                        value={altBrandId}
                        onChange={(e) => handleSelectAlternatorInModal(e.target.value as AlternatorBrandId, altSuffix)}
                        className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm bg-white text-slate-900 font-medium"
                      >
                        {ALTERNATOR_BRANDS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name_cn} ({b.name_en}) · {b.tier_tag}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">电球型号后缀（选填，如 PI144E / UCI224D）</label>
                      <input
                        value={altSuffix}
                        onChange={(e) => handleSelectAlternatorInModal(altBrandId, e.target.value)}
                        placeholder="如 PI144E（可留空）"
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-500 mb-1">完整电球配置文案（自动生成，可微调）</label>
                      <AutoTextarea
                        minRows={1}
                        value={editing.alternator_brand || ''}
                        onChange={(e) => setEditing({ ...editing, alternator_brand: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-white text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">HS 编码</label>
                      <input
                        value={editing.hs_code || ''}
                        onChange={(e) => setEditing({ ...editing, hs_code: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">长 L (mm)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="如 2350"
                    value={dimL}
                    onChange={(e) => handleDimensionChange(e.target.value, dimW, dimH)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">宽 W (mm)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="如 1050"
                    value={dimW}
                    onChange={(e) => handleDimensionChange(dimL, e.target.value, dimH)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">高 H (mm)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="如 1350"
                    value={dimH}
                    onChange={(e) => handleDimensionChange(dimL, dimW, e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">包装方式</label>
                  <AutoTextarea
                    minRows={1}
                    value={editing.packing_type || ''}
                    onChange={(e) => setEditing({ ...editing, packing_type: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">总尺寸 (mm，自动生成)</label>
                  <input
                    disabled
                    value={editing.dimension_mm || ''}
                    placeholder="由长×宽×高自动生成"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-slate-100 text-slate-500 cursor-not-allowed font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">单台体积 (CBM，联动计算/可改)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={editing.cbm ?? 0}
                    onChange={(e) => setEditing({ ...editing, cbm: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">净重 N.W. (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.net_weight ?? 0}
                    onChange={(e) => setEditing({ ...editing, net_weight: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">毛重 G.W. (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.gross_weight ?? 0}
                    onChange={(e) => setEditing({ ...editing, gross_weight: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">计量单位</label>
                  <select
                    value={editing.unit || 'SET'}
                    onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                    {editing.unit && !UNIT_OPTIONS.some((u) => u.value === editing.unit) && (
                      <option value={editing.unit}>{editing.unit}（当前自定义）</option>
                    )}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">产品实拍图（会自动展示在报价单 / PI / 合同中）</label>
                  <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/60">
                    <div className="w-20 h-16 rounded-md border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                      {editing.image_url ? (
                        <img src={resolveAssetUrl(editing.image_url)} alt="preview" className="max-w-full max-h-full object-contain" />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-[200px] space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLibImgPickerOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          从共享素材库带图挑选
                        </button>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          上传本地照片
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleUploadProductImage(e.target.files?.[0])}
                          />
                        </label>
                        {editing.image_url && (
                          <button
                            type="button"
                            onClick={() => setEditing({ ...editing, image_url: '' })}
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            移除图片
                          </button>
                        )}
                      </div>
                      <input
                        value={editing.image_url || ''}
                        onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                        placeholder="或直接粘贴图片 URL（https://...）"
                        className="w-full border border-slate-200 rounded-md px-2.5 py-1 text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">报关规范申报要素（用于出口报关单）</label>
                  <AutoTextarea
                    minRows={2}
                    maxHeight={320}
                    value={editing.customs_elements || ''}
                    onChange={(e) => setEditing({ ...editing, customs_elements: e.target.value })}
                    placeholder="如：4|3|柴油发电用|50kVA|CUMMINS|PM-50SC"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 mb-1">详细技术规格描述（打印在报价单/PI/合同中）</label>
                  <AutoTextarea
                    minRows={3}
                    maxHeight={480}
                    value={editing.specs || ''}
                    onChange={(e) => setEditing({ ...editing, specs: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  保存机型
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LibraryImagePickerModal
        open={libImgPickerOpen}
        title="从共享素材库为当前机型挑选实拍图"
        onSelectDataUrl={(dataUrl) => setEditing((prev) => ({ ...prev, image_url: dataUrl }))}
        onClose={() => setLibImgPickerOpen(false)}
      />

      <EnclosurePriceModal
        open={enclosureModalOpen}
        onClose={() => setEnclosureModalOpen(false)}
        isAdmin={isAdmin}
        currency="USD"
        fxRate={liveFx?.rate || 6.70}
        markupPct={
          markupInput.trim() !== '' && Number.isFinite(Number(markupInput)) && Number(markupInput) >= 0
            ? Number(markupInput)
            : activeMarkup
        }
      />

      <AlternatorPriceModal
        open={altPriceModalOpen}
        onClose={() => setAltPriceModalOpen(false)}
        isAdmin={isAdmin}
        currency="USD"
        fxRate={liveFx?.rate || 6.70}
        markupPct={
          markupInput.trim() !== '' && Number.isFinite(Number(markupInput)) && Number(markupInput) >= 0
            ? Number(markupInput)
            : activeMarkup
        }
      />
    </div>
  );
};
