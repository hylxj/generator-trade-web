import React, { useEffect, useMemo, useState } from 'react';
import { Search, X, Plus, Check, Zap, Package, Sparkles } from 'lucide-react';
import { resolveAssetUrl } from '../api';
import { getAlternatorBadgeCn } from '../data/alternatorConfig';
import type { Product } from '../types';

export const PROD_GROUPS: { key: string; label: string; short: string }[] = [
  { key: 'Cummins Series', label: '康明斯系列 (Cummins · 国外品牌)', short: '康明斯' },
  { key: 'Perkins Series', label: '帕金斯系列 (Perkins · 国外品牌)', short: '帕金斯' },
  { key: 'Leiteng Series', label: '潍坊雷腾动力 (原厂直供)', short: '雷腾动力' },
  { key: 'Yuchai Series', label: '玉柴系列 (Yuchai)', short: '玉柴' },
  { key: 'Shangchai Series', label: '上柴系列 (Shangchai)', short: '上柴' },
  { key: 'Weichai Series', label: '潍柴系列 (Weichai)', short: '潍柴' },
  { key: 'Portable Series', label: '风冷小型一体机 (3–15kW)', short: '风冷小型' },
];

type PowerRange = '' | 'le50' | '60_150' | '200_400' | 'ge500';

const POWER_RANGES: { key: PowerRange; label: string }[] = [
  { key: '', label: '全部功率' },
  { key: 'le50', label: '≤50kW' },
  { key: '60_150', label: '60–150kW' },
  { key: '200_400', label: '200–400kW' },
  { key: 'ge500', label: '≥500kW' },
];

function parseKw(p: Product): number {
  const raw = `${p.power_kw || ''} ${p.name_cn || ''} ${p.sku || ''}`;
  const m = raw.match(/(\d+(?:\.\d+)?)\s*kw/i);
  return m ? Number(m[1]) : 0;
}

interface Props {
  open: boolean;
  products: Product[];
  isAdmin: boolean;
  addedCounts?: Record<number, number>;
  initialQuery?: string;
  onAdd: (product: Product) => void;
  onClose: () => void;
}

const PAGE_SIZE = 12;

export const ProductPickerModal: React.FC<Props> = ({
  open,
  products,
  isAdmin,
  addedCounts = {},
  initialQuery = '',
  onAdd,
  onClose,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('');
  const [powerRange, setPowerRange] = useState<PowerRange>('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [previewProd, setPreviewProd] = useState<Product | null>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setVisibleLimit(PAGE_SIZE);
    }
  }, [open, initialQuery]);

  const resetLimit = () => setVisibleLimit(PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    return products.filter((p) => {
      if (category === '__others__') {
        if (PROD_GROUPS.some((g) => g.key === p.category)) return false;
      } else if (category && p.category !== category) {
        return false;
      }
      if (powerRange) {
        const kw = parseKw(p);
        if (powerRange === 'le50' && (kw <= 0 || kw > 55)) return false;
        if (powerRange === '60_150' && (kw < 56 || kw > 180)) return false;
        if (powerRange === '200_400' && (kw < 181 || kw > 450)) return false;
        if (powerRange === 'ge500' && kw < 451) return false;
      }
      if (terms.length) {
        const hay = `${p.sku} ${p.name_cn} ${p.name_en} ${p.category} ${p.power_kw} ${p.power_kva} ${p.engine_brand} ${p.alternator_brand} ${getAlternatorBadgeCn(p)} ${p.specs}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [products, query, category, powerRange]);

  if (!open) return null;

  const shown = filtered.slice(0, visibleLimit);
  const remaining = filtered.length - shown.length;
  const totalAdded = Object.values(addedCounts).reduce((a, b) => a + b, 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-600" />
              可视化带图挑选发电机机型
              {totalAdded > 0 && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                  已加入 {totalAdded} 台
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              中文展示方便快速认机，加入报价单后自动带出纯英文品名与技术规格（不含中文）；支持连续点选多台。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  resetLimit();
                }}
                placeholder="搜品牌、功率、型号（如：康明斯 100 / 帕金斯 50 / 玉柴 300 / 上柴 / 足功率）"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {POWER_RANGES.map((pr) => (
                <button
                  key={pr.key || 'all'}
                  type="button"
                  onClick={() => {
                    setPowerRange(pr.key);
                    resetLimit();
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                    powerRange === pr.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-400'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategory('');
                  resetLimit();
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition ${
                  category === ''
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-400'
                }`}
              >
                全部品牌 ({products.length})
              </button>
              {PROD_GROUPS.map((g) => {
                const cnt = products.filter((p) => p.category === g.key).length;
                if (!cnt) return null;
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setCategory(g.key);
                      resetLimit();
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition ${
                      category === g.key
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-400'
                    }`}
                  >
                    {g.short} ({cnt})
                  </button>
                );
              })}
              {products.some((p) => !PROD_GROUPS.some((g) => g.key === p.category)) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('__others__');
                    resetLimit();
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition ${
                    category === '__others__'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-400'
                  }`}
                >
                  其他/选配件
                </button>
              )}
            </div>
            <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5">
              按需加载：已显示 {shown.length} / 匹配 {filtered.length} 款
            </span>
          </div>
        </div>

        {/* Optional quick detail preview strip */}
        {previewProd && (
          <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap sm:flex-nowrap items-center gap-4 shrink-0 border-b border-slate-700">
            <div className="w-36 h-24 rounded-lg bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center border border-slate-700">
              {previewProd.image_url ? (
                <img
                  src={resolveAssetUrl(previewProd.image_url)}
                  alt={previewProd.name_cn || previewProd.name_en}
                  className="w-full h-full object-contain bg-white"
                />
              ) : (
                <Zap className="w-8 h-8 text-amber-400" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  {previewProd.sku}
                </span>
                <span className="text-sm font-bold truncate">{previewProd.name_cn || previewProd.name_en}</span>
              </div>
              <div className="text-xs text-slate-300 truncate">{previewProd.name_en}</div>
              <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                <span>发动机：{previewProd.engine_brand || '-'}</span>
                <span>电球：{getAlternatorBadgeCn(previewProd)}</span>
                <span>尺寸：{previewProd.dimension_mm || '-'} mm</span>
                <span>体积：{previewProd.cbm} CBM</span>
                <span>毛重：{previewProd.gross_weight} kg</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onAdd(previewProd)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 加入报价 (${Number(previewProd.unit_price).toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => setPreviewProd(null)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-200 cursor-pointer"
              >
                收起
              </button>
            </div>
          </div>
        )}

        {/* Product card grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {shown.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-400">
              没有匹配的发电机机型，试试更换品牌标签或清空搜索关键词。
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {shown.map((p) => {
                const count = addedCounts[p.id] || 0;
                const isPrime = p.power_tier === 'prime_100';
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border-2 overflow-hidden bg-white flex flex-col transition ${
                      count > 0
                        ? 'border-blue-500 shadow-sm bg-blue-50/20'
                        : 'border-slate-200 hover:border-blue-400 hover:shadow-md'
                    }`}
                  >
                    {/* Cover */}
                    <div
                      className="relative h-32 bg-slate-100 flex items-center justify-center overflow-hidden cursor-pointer group"
                      onClick={() => setPreviewProd(previewProd?.id === p.id ? null : p)}
                      title="点击查看参数大图"
                    >
                      {p.image_url ? (
                        <img
                          src={resolveAssetUrl(p.image_url)}
                          alt={p.name_cn || p.name_en}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain bg-white group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-400 gap-1">
                          <Zap className="w-7 h-7 text-slate-300" />
                          <span className="text-xs font-bold text-slate-500">{p.power_kw || p.sku}</span>
                        </div>
                      )}
                      <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] font-semibold">
                          {p.sku}
                        </span>
                        {isPrime && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-semibold">
                            足功率
                          </span>
                        )}
                      </div>
                      {count > 0 && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-0.5 shadow">
                          <Check className="w-3 h-3" /> 已选 ×{count}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px]">
                        {p.power_kw || '-'} / {p.cbm} CBM
                      </span>
                    </div>

                    {/* Body */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug" title={p.name_cn || p.name_en}>
                          {p.name_cn || p.name_en}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate" title={p.engine_brand}>
                          机: {p.engine_brand || p.category}
                        </div>
                        <div className="text-[10px] text-indigo-700 font-medium truncate" title={p.alternator_brand}>
                          电球: {getAlternatorBadgeCn(p)}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-end justify-between gap-2">
                        <div>
                          <div className="text-base font-bold text-blue-700 leading-none">
                            ${Number(p.unit_price).toLocaleString()}
                          </div>
                          {isAdmin && p.cost_cny ? (
                            <div className="text-[10px] text-amber-700 mt-0.5">
                              底价 ¥{Number(p.cost_cny).toLocaleString()} (+{Number(p.markup_pct ?? 18)}%)
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5 inline-flex items-center gap-1">
                              <Package className="w-3 h-3" /> {p.gross_weight} kg
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onAdd(p)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {count > 0 ? '再加 1 台' : '加入报价'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {remaining > 0 && (
            <div className="pt-4 pb-1 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:border-blue-500 hover:text-blue-600 text-xs font-medium text-slate-700 cursor-pointer transition"
              >
                按需加载更多（再看 {Math.min(PAGE_SIZE, remaining)} 款 · 剩余 {remaining} 款）
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            提示：点产品图片可展开详细参数；点「加入报价」可连续添加多款，完成后点右侧关闭即可。
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            完成选机 ({totalAdded})
          </button>
        </div>
      </div>
    </div>
  );
};
