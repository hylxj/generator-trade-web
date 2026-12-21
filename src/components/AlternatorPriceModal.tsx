import React, { useEffect, useState } from 'react';
import { X, Save, Cpu, Info, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import { ALTERNATOR_BRANDS, ENGINE_BRAND_PRESETS, type AlternatorBrandId } from '../data/alternatorConfig';
import { ENCLOSURE_TIERS } from '../data/enclosurePricing';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  isAdmin: boolean;
  currency?: string;
  fxRate?: number;
  markupPct?: number;
}

const EDITABLE_BRANDS = ALTERNATOR_BRANDS.filter((b) => b.id !== 'weineng');

export const AlternatorPriceModal: React.FC<Props> = ({
  open,
  onClose,
  onSaved,
  isAdmin,
  currency = 'USD',
  fxRate = 6.71,
  markupPct = 18,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedTip, setSavedTip] = useState('');
  // key = `${brand_id}::${power_tier}` -> string numeric CNY (admin) or display sell price (sales)
  const [cnyMap, setCnyMap] = useState<Record<string, string>>({});
  const [salesMap, setSalesMap] = useState<Record<string, { delta_sell: number; configured: boolean }>>({});

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setSavedTip('');
    api
      .getAlternatorPricing(currency)
      .then((res) => {
        const nextCny: Record<string, string> = {};
        const nextSales: Record<string, { delta_sell: number; configured: boolean }> = {};
        for (const it of res.items || []) {
          const k = `${it.brand_id}::${it.power_tier}`;
          if (it.delta_cny && Number(it.delta_cny) > 0) {
            nextCny[k] = String(it.delta_cny);
          }
          nextSales[k] = { delta_sell: Number(it.delta_sell || 0), configured: Boolean(it.configured) };
        }
        setCnyMap(nextCny);
        setSalesMap(nextSales);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, currency]);

  if (!open) return null;

  const cur = String(currency || 'USD').toUpperCase();
  const rate = fxRate > 0 ? fxRate : 6.71;
  const mult = 1 + markupPct / 100;

  const handleSave = async () => {
    setSaving(true);
    setSavedTip('');
    try {
      const payload: { brand_id: AlternatorBrandId; power_tier: string; delta_cny: number }[] = [];
      for (const tier of ENCLOSURE_TIERS) {
        for (const b of EDITABLE_BRANDS) {
          const raw = (cnyMap[`${b.id}::${tier.id}`] || '').trim();
          const num = raw ? Math.max(0, Number(raw) || 0) : 0;
          payload.push({ brand_id: b.id, power_tier: tier.id, delta_cny: num });
        }
      }
      await api.saveAlternatorPricing(payload);
      setSavedTip('已保存！报价单切换发电机品牌时将立即按此差价自动换算。');
      onSaved?.();
    } catch (err: any) {
      alert(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600" />
              发电机（电球）品牌差价配置表
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                基准默认：无锡威能（¥0）
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? `填入各功率档位相对于「无锡威能」的含税差价（CNY，留空或填 0 表示待补价）；报价单选康明斯/帕金斯时默认以「无锡法拉第」为基准自动算差额。当前换算参考：1 ${cur} = ${rate.toFixed(4)} CNY，+${markupPct}%。`
                : `展示已维护的各发电机品牌对外参考加价（${cur}）；未显示金额的档位请联系管理员核价。`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? '保存中...' : '保存全部差价'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-3">
          {/* Reference guide banner matching company engine & alternator taxonomy */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1">
              <div className="font-bold text-slate-900">发动机体系速查</div>
              <div className="text-slate-600 leading-relaxed">
                • <b>康明斯</b>：重庆康明斯、东风康明斯（价格表整理为<b>东风康明斯</b>）<br />
                • <b>国际一线/其他</b>：帕金斯；沃尔沃遍达、久保田、三菱、雅马哈（少用）<br />
                • <b>国产一线 &amp; 潍坊</b>：上柴、玉柴、潍柴（国产一线）；原厂潍坊机
              </div>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-1">
              <div className="font-bold text-indigo-950">发电机（电球）默认规则与价位层级</div>
              <div className="text-indigo-900/90 leading-relaxed">
                • <b>无锡威能</b>：原厂款（潍坊雷腾）、玉柴、上柴、潍柴<b>默认标配（基准 ¥0）</b><br />
                • <b>无锡法拉第</b>：<b>康明斯 / 帕金斯默认标配</b>（品质更好）；<b>客户嫌贵时可改配「无锡威能」降价保单</b><br />
                • <b>其他指定品牌</b>（英格 / 无锡斯坦福 / 利莱森玛 / 上海马拉松）：按单向厂家核价后填入下表或行内临时填差价
              </div>
            </div>
          </div>

          {savedTip && (
            <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {savedTip}
            </div>
          )}

          {loading ? (
            <div className="text-center py-10 text-xs text-slate-400">正在加载差价配置...</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-center border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold text-left whitespace-nowrap">功率档位</th>
                    <th className="px-2.5 py-2.5 border-r border-slate-200 bg-slate-200/60 font-bold whitespace-nowrap">
                      无锡威能<br />
                      <span className="text-[10px] font-normal text-slate-500">国产默认基准</span>
                    </th>
                    {EDITABLE_BRANDS.map((b) => (
                      <th key={b.id} className="px-2.5 py-2.5 border-r last:border-r-0 border-slate-200 font-bold whitespace-nowrap">
                        <div>{b.name_cn}</div>
                        <div className="text-[10px] font-normal text-slate-500">{b.tier_tag}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ENCLOSURE_TIERS.map((tier) => (
                    <tr key={tier.id} className="hover:bg-indigo-50/20">
                      <td className="px-3 py-2 border-r border-slate-200 font-bold text-slate-900 text-left whitespace-nowrap">
                        {tier.label}
                      </td>
                      <td className="px-2.5 py-2 border-r border-slate-200 bg-slate-50 text-slate-500 font-medium">
                        基准 ¥0
                      </td>
                      {EDITABLE_BRANDS.map((b) => {
                        const k = `${b.id}::${tier.id}`;
                        if (!isAdmin) {
                          const s = salesMap[k];
                          return (
                            <td key={b.id} className="px-2.5 py-2 border-r last:border-r-0 border-slate-200">
                              {s?.configured ? (
                                <span className="font-semibold text-emerald-700">
                                  +{cur === 'CNY' ? `¥${s.delta_sell.toLocaleString()}` : `$${s.delta_sell.toLocaleString()}`}
                                </span>
                              ) : (
                                <span className="text-slate-300 text-[11px]">待维护</span>
                              )}
                            </td>
                          );
                        }
                        const rawVal = cnyMap[k] ?? '';
                        const num = Number(rawVal || 0);
                        const estSell = num > 0 ? Math.round((cur === 'CNY' ? num : num / rate) * mult) : 0;
                        return (
                          <td key={b.id} className="px-2 py-1.5 border-r last:border-r-0 border-slate-200">
                            <input
                              type="number"
                              min="0"
                              step="50"
                              placeholder="待补价"
                              value={rawVal}
                              onChange={(e) => setCnyMap((prev) => ({ ...prev, [k]: e.target.value }))}
                              className="w-24 border border-slate-200 focus:border-indigo-500 rounded px-2 py-1 text-center text-xs bg-white font-mono"
                            />
                            {estSell > 0 && (
                              <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                                ≈+{cur === 'CNY' ? `¥${estSell}` : `$${estSell}`}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-900">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <b>灵活预留说明：</b>拿到厂家各品牌电球差价表后，直接填进上表点「保存全部差价」即可全局生效；未填差价前，管理员也可以在报价单行内直接输入「临时电球差价(¥)」快速出单。
              （内置发动机预设共 {ENGINE_BRAND_PRESETS.length} 种，新增机型时可直接选用。）
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
