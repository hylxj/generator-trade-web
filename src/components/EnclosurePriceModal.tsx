import React, { useState } from 'react';
import { X, Volume2, Truck, Info } from 'lucide-react';
import { ENCLOSURE_PRICE_VERSION, ENCLOSURE_TIERS } from '../data/enclosurePricing';

interface Props {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  currency?: string;
  fxRate?: number;
  markupPct?: number;
}

export const EnclosurePriceModal: React.FC<Props> = ({
  open,
  onClose,
  isAdmin,
  currency = 'USD',
  fxRate = 6.70,
  markupPct = 18,
}) => {
  const [tab, setTab] = useState<'canopy' | 'trailer'>('canopy');
  if (!open) return null;

  const cur = String(currency || 'USD').toUpperCase();
  const rate = fxRate > 0 ? fxRate : 6.70;
  const mult = 1 + markupPct / 100;

  const fmtCell = (cny?: number) => {
    if (!cny) return <span className="text-slate-300">—</span>;
    const sell = cur === 'CNY' ? Math.round(cny * mult) : Math.round((cny / rate) * mult);
    const sellStr = cur === 'CNY' ? `¥${sell.toLocaleString()}` : `$${sell.toLocaleString()}`;
    if (!isAdmin) {
      return <span className="font-semibold text-slate-800">{sellStr}</span>;
    }
    return (
      <div className="leading-tight">
        <div className="font-semibold text-slate-900">¥{cny.toLocaleString()}</div>
        <div className="text-[10px] text-emerald-700 font-medium">≈{sellStr}</div>
      </div>
    );
  };

  // Deduplicated trailer tiers for clean Table 2 view
  const trailerRows = [
    { label: '30–50kW', t: ENCLOSURE_TIERS.find((x) => x.id === '30-50kw')!.trailer },
    { label: '大50kW', t: ENCLOSURE_TIERS.find((x) => x.id === 'big50kw')!.trailer },
    { label: '75–120kW', t: ENCLOSURE_TIERS.find((x) => x.id === '120kw')!.trailer },
    { label: '150kW', t: ENCLOSURE_TIERS.find((x) => x.id === '150kw')!.trailer },
    { label: '200kW', t: ENCLOSURE_TIERS.find((x) => x.id === '200kw')!.trailer },
    { label: '300kW', t: ENCLOSURE_TIERS.find((x) => x.id === '300kw')!.trailer },
    { label: '400kW', t: ENCLOSURE_TIERS.find((x) => x.id === '400kw')!.trailer },
    { label: '500kW', t: ENCLOSURE_TIERS.find((x) => x.id === '500kw')!.trailer },
    { label: '800kW', t: ENCLOSURE_TIERS.find((x) => x.id === '800kw')!.trailer },
    { label: '1000kW', t: ENCLOSURE_TIERS.find((x) => x.id === '1000kw')!.trailer },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              静音箱 &amp; 防雨罩拖车选配价格表
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                {ENCLOSURE_PRICE_VERSION}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? `管理员视图：上方黑色为工厂含税底价（CNY），下方绿色为按实时汇率 ${rate.toFixed(4)} + ${markupPct}% 换算的对外参考加价（${cur}）；选静音箱默认 1.5mm 板厚。`
                : `对外参考加价表（${cur}，按实时汇率自动换算）；在报价单勾选静音箱默认配置 1.5mm 板厚。`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white text-xs">
              <button
                type="button"
                onClick={() => setTab('canopy')}
                className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer font-medium ${
                  tab === 'canopy' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" /> 常规 + 出口静音箱
              </button>
              <button
                type="button"
                onClick={() => setTab('trailer')}
                className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer font-medium ${
                  tab === 'trailer' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Truck className="w-3.5 h-3.5" /> 防雨罩 &amp; 拖车
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {tab === 'canopy' ? (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-center border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th rowSpan={2} className="px-2.5 py-2 border-r border-slate-200 font-bold whitespace-nowrap">功率档位</th>
                      <th rowSpan={2} className="px-2.5 py-2 border-r border-slate-200 font-bold whitespace-nowrap">箱体尺寸(mm) / 油箱</th>
                      <th colSpan={2} className="px-2 py-1.5 border-r border-slate-200 bg-orange-50 text-orange-900 font-bold">1.0mm 板厚</th>
                      <th colSpan={3} className="px-2 py-1.5 border-r border-slate-200 bg-emerald-50 text-emerald-900 font-bold">1.2mm 板厚</th>
                      <th colSpan={3} className="px-2 py-1.5 border-r border-slate-200 bg-amber-100/80 text-amber-950 font-bold">1.5mm 板厚（默认）</th>
                      <th colSpan={3} className="px-2 py-1.5 bg-rose-50 text-rose-900 font-bold">2.0mm 板厚</th>
                    </tr>
                    <tr className="text-[11px] text-slate-600 border-b border-slate-200 bg-slate-50">
                      <th className="px-2 py-1.5 border-r border-slate-200">常规</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">带叉车孔</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">常规</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">带叉车孔</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">出口型</th>
                      <th className="px-2 py-1.5 border-r border-slate-200 bg-amber-50/70">常规</th>
                      <th className="px-2 py-1.5 border-r border-slate-200 bg-amber-50/70">带叉车孔</th>
                      <th className="px-2 py-1.5 border-r border-slate-200 bg-amber-50/70">出口型</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">常规</th>
                      <th className="px-2 py-1.5 border-r border-slate-200">带叉车孔</th>
                      <th className="px-2 py-1.5">出口型</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ENCLOSURE_TIERS.map((row) => (
                      <tr key={row.id} className="hover:bg-blue-50/30">
                        <td className="px-2.5 py-2 border-r border-slate-200 font-bold text-slate-900 text-left whitespace-nowrap">
                          {row.label}
                          {row.noForklift && (
                            <span className="ml-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-800">
                              无叉车孔
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 border-r border-slate-200 text-left text-[11px] text-slate-600 whitespace-nowrap font-mono">
                          <div>{row.dimStandard} ({row.fuelStandardL}L)</div>
                          {row.dimExport && row.dimExport !== row.dimStandard && (
                            <div className="text-[10px] text-blue-600">出口: {row.dimExport} ({row.fuelExportL}L)</div>
                          )}
                        </td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['1']?.standard)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['1']?.forklift)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['1.2']?.standard)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['1.2']?.forklift)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['1.2']?.export)}</td>
                        <td className="px-2 py-2 border-r border-slate-200 bg-amber-50/40">{fmtCell(row.canopy['1.5']?.standard)}</td>
                        <td className="px-2 py-2 border-r border-slate-200 bg-amber-50/40">{fmtCell(row.canopy['1.5']?.forklift)}</td>
                        <td className="px-2 py-2 border-r border-slate-200 bg-amber-50/40">{fmtCell(row.canopy['1.5']?.export)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['2']?.standard)}</td>
                        <td className="px-2 py-2 border-r border-slate-200">{fmtCell(row.canopy['2']?.forklift)}</td>
                        <td className="px-2 py-2">{fmtCell(row.canopy['2']?.export)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <b>500kW 以上不做叉车孔特别说明：</b>① 带叉车孔底座需要加高，影响海运装柜尺寸；② 500kW 及以上底盘采用槽钢底座，开孔会破坏整体强度，设备太重容易变形。800kW / 1000kW 仅支持 2.0mm 加厚板。出口型默认含叉车孔（500kW+除外）与外置加油口。
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-center border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold">产品型号</th>
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold">单防雨罩（不带底部油箱）</th>
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold">防雨罩另加控制箱</th>
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold">单拖车价格</th>
                    <th className="px-3 py-2.5 border-r border-slate-200 font-bold">拖车防雨罩价格</th>
                    <th className="px-3 py-2.5 font-bold bg-amber-50 text-amber-950">拖车静音箱价格（整套）</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {trailerRows.map((r) => (
                    <tr key={r.label} className="hover:bg-blue-50/30">
                      <td className="px-3 py-2.5 border-r border-slate-200 font-bold text-slate-900">{r.label}</td>
                      <td className="px-3 py-2.5 border-r border-slate-200">{fmtCell(r.t.rainproofCny)}</td>
                      <td className="px-3 py-2.5 border-r border-slate-200">
                        {r.t.rainproofCtrlBoxCny > 0 ? fmtCell(r.t.rainproofCtrlBoxCny) : <span className="text-slate-500">静音式（集成）</span>}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-200">{fmtCell(r.t.trailerOnlyCny)}</td>
                      <td className="px-3 py-2.5 border-r border-slate-200">{fmtCell(r.t.trailerRainproofCny)}</td>
                      <td className="px-3 py-2.5 bg-amber-50/40">{fmtCell(r.t.trailerSilentCny)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
