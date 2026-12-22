import React, { useState } from 'react';
import { X, Volume2, Truck, Info, Ruler } from 'lucide-react';
import {
  ENCLOSURE_PRICE_VERSION,
  ENCLOSURE_TIERS,
  RAINPROOF_SPECS_TABLE,
  SILENT_TRAILER_SPECS_TABLE,
  SPECIAL_SILENT_CANOPIES,
  TRAILER_SPECS_TABLE,
  parseDimToCbm,
} from '../data/enclosurePricing';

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
  const [tab, setTab] = useState<'canopy' | 'trailer' | 'specs'>('canopy');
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
    { label: '30–50kW', baseTh: '1.2mm', t: ENCLOSURE_TIERS.find((x) => x.id === '30-50kw')!.trailer },
    { label: '大50kW', baseTh: '1.2mm', t: ENCLOSURE_TIERS.find((x) => x.id === 'big50kw')!.trailer },
    { label: '75–120kW', baseTh: '1.2mm', t: ENCLOSURE_TIERS.find((x) => x.id === '120kw')!.trailer },
    { label: '150kW', baseTh: '1.2mm', t: ENCLOSURE_TIERS.find((x) => x.id === '150kw')!.trailer },
    { label: '200kW', baseTh: '1.5mm', t: ENCLOSURE_TIERS.find((x) => x.id === '200kw')!.trailer },
    { label: '300kW', baseTh: '1.5mm', t: ENCLOSURE_TIERS.find((x) => x.id === '300kw')!.trailer },
    { label: '400kW', baseTh: '1.5mm', t: ENCLOSURE_TIERS.find((x) => x.id === '400kw')!.trailer },
    { label: '500kW', baseTh: '1.5mm', t: ENCLOSURE_TIERS.find((x) => x.id === '500kw')!.trailer },
    { label: '800kW', baseTh: '2.0mm', t: ENCLOSURE_TIERS.find((x) => x.id === '800kw')!.trailer },
    { label: '1000kW', baseTh: '2.0mm', t: ENCLOSURE_TIERS.find((x) => x.id === '1000kw')!.trailer },
  ];

  // Canonical silent canopy physical spec rows (matching Image 1)
  const silentSpecRows = [
    ...SPECIAL_SILENT_CANOPIES.slice(0, 3).map((s) => ({
      model: s.model,
      dimOverall: s.dimOverall,
      dimNet: s.dimNet,
      dimInner: s.dimInner,
      bumperNote: s.bumperNote,
      liftingHookNote: s.liftingHookNote,
      thickness: s.thicknessMm,
      weightKg: `${s.weightKg}`,
      fuelL: `${s.fuelL}`,
      tag: '专用紧凑',
    })),
    {
      model: '30–zh50kw 常规',
      dimOverall: '2200*980*1290',
      dimNet: '2200*940*1290',
      dimInner: '1750*810*1050',
      bumperNote: '宽度+40',
      liftingHookNote: '无吊环',
      thickness: '1.0',
      weightKg: '225',
      fuelL: '65 (资料表85)',
      tag: '',
    },
    {
      model: '30–zh50kw 出口',
      dimOverall: '2200*980*1240',
      dimNet: '2200*940*1240',
      dimInner: '1750*810*1000',
      bumperNote: '宽度+40',
      liftingHookNote: '无吊环',
      thickness: '1.2',
      weightKg: '250',
      fuelL: '60 (资料表65)',
      tag: '出口型',
    },
    {
      model: '大50kw',
      dimOverall: '2450*1040*1520',
      dimNet: '2450*1000*1470',
      dimInner: '1950*870*1230',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.0+1.2',
      weightKg: '321',
      fuelL: '100 (资料表130)',
      tag: '',
    },
    {
      model: '75–120kw',
      dimOverall: '2950*1140*1650',
      dimNet: '2950*1100*1600',
      dimInner: '2450*970*1370',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.2',
      weightKg: '420',
      fuelL: '140 (资料表145)',
      tag: '',
    },
    {
      model: '150kw',
      dimOverall: '3050*1240*1650',
      dimNet: '3050*1200*1600',
      dimInner: '2550*1070*1370',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.2',
      weightKg: '443',
      fuelL: '150 (资料表160)',
      tag: '',
    },
    {
      model: '200kw',
      dimOverall: '3700*1240*1960',
      dimNet: '3700*1200*1910',
      dimInner: '3040*1060*1600',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.5',
      weightKg: '830',
      fuelL: '250 / 出口280',
      tag: '',
    },
    {
      model: '300kw',
      dimOverall: '3980*1340*1960',
      dimNet: '3980*1300*1910',
      dimInner: '3200*1160*1600',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.5',
      weightKg: '900',
      fuelL: '340',
      tag: '',
    },
    {
      model: '400kw',
      dimOverall: '4300*1540*2260',
      dimNet: '4300*1500*2210',
      dimInner: '3450*1320*1860',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.5',
      weightKg: '1200',
      fuelL: '385',
      tag: '',
    },
    {
      model: '500kw',
      dimOverall: '4850*1940*2465',
      dimNet: '4850*1900*2405',
      dimInner: '3750*1760*2070',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+50',
      thickness: '1.5',
      weightKg: '1500',
      fuelL: '700',
      tag: '需40HQ',
    },
    {
      model: '800kw',
      dimOverall: '5310*2240*2650',
      dimNet: '5310*2200*2570',
      dimInner: '4050*2050*2220',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+100',
      thickness: '2.0',
      weightKg: '2540',
      fuelL: '720',
      tag: '吊环超高',
    },
    {
      model: '1000kw',
      dimOverall: '5610*2440*3000',
      dimNet: '5610*2400*2900',
      dimInner: '4570*2200*2550',
      bumperNote: '宽度+40',
      liftingHookNote: '高度+100',
      thickness: '2.0',
      weightKg: '2900',
      fuelL: '1070',
      tag: '需OT/FR柜',
    },
    ...SPECIAL_SILENT_CANOPIES.slice(3).map((s) => ({
      model: s.model,
      dimOverall: s.dimOverall,
      dimNet: s.dimNet,
      dimInner: s.dimInner,
      bumperNote: s.bumperNote,
      liftingHookNote: s.liftingHookNote,
      thickness: s.thicknessMm,
      weightKg: `${s.weightKg}`,
      fuelL: `${s.fuelL}`,
      tag: '短身加高',
    })),
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              静音箱 &amp; 防雨罩拖车 价格与尺寸重量资料表
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                {ENCLOSURE_PRICE_VERSION}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? `管理员视图：上方黑色为工厂含税底价（CNY），下方绿色为按实时汇率 ${rate.toFixed(4)} + ${markupPct}% 换算的对外参考加价（${cur}）；选静音箱默认 1.5mm 板厚，系统自动按整体外廓尺寸算 CBM 并累加箱体/拖车重量。`
                : `对外参考加价表（${cur}，按实时汇率自动换算）；在报价单勾选静音箱默认配置 1.5mm 板厚，装柜体积与重量自动核算。`}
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
                <Volume2 className="w-3.5 h-3.5" /> 静音箱价格
              </button>
              <button
                type="button"
                onClick={() => setTab('trailer')}
                className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer font-medium ${
                  tab === 'trailer' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Truck className="w-3.5 h-3.5" /> 防雨罩 &amp; 拖车价格
              </button>
              <button
                type="button"
                onClick={() => setTab('specs')}
                className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 cursor-pointer font-medium ${
                  tab === 'specs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" /> 尺寸 / 重量 / 油箱资料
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
                      <th rowSpan={2} className="px-2.5 py-2 border-r border-slate-200 font-bold whitespace-nowrap">整体外廓(装柜) / 箱重 / 油箱</th>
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
                          <div>
                            {row.canopySpec.dimOverall} · {row.canopySpec.weightEstimated ? '约' : ''}{row.canopySpec.weightKg}kg · {row.fuelStandardL}L
                          </div>
                          {row.dimExport && row.dimExport !== row.dimStandard && (
                            <div className="text-[10px] text-blue-600">
                              出口: {row.canopySpec.exportDimOverall || row.dimExport} ({row.fuelExportL}L)
                            </div>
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
          ) : tab === 'trailer' ? (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-center border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold">产品型号</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold">单防雨罩（不带底部油箱）</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold">防雨罩另加控制箱</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold">单拖车价格</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold">拖车防雨罩价格</th>
                      <th className="px-3 py-2.5 border-r border-slate-200 font-bold bg-amber-50 text-amber-950">拖车静音箱价格（整套）</th>
                      <th className="px-3 py-2.5 font-bold bg-slate-50 text-slate-600">套价基准板厚</th>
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
                        <td className="px-3 py-2.5 border-r border-slate-200 bg-amber-50/40">{fmtCell(r.t.trailerSilentCny)}</td>
                        <td className="px-3 py-2.5 text-slate-600 font-mono">{r.baseTh}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <b>拖车静音箱板厚核价规则：</b>≤150kW 的拖车静音箱整套价对应 <b>1.2mm 常规板厚</b>（如 30–50kW：单拖车 ¥3,780 + 1.2mm箱 ¥3,456 = ¥7,236；75–120kW：¥4,320 + ¥4,860 = ¥9,180），200–500kW 对应 <b>1.5mm</b>，800–1000kW 对应 <b>2.0mm</b>。若报价单选配升级板厚（如 ≤150kW 默认配 1.5mm）或出口型，系统会自动补算板厚/样式差价。
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Section 1: Silent Canopy Physical Specs */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  1. 常规静音箱产品尺寸、内装机空间与自重资料（含瑞动力专用款 &amp; 50kW-2）
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-[11px] text-center border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="px-2 py-2 border-r border-slate-200 text-left">型号</th>
                        <th className="px-2 py-2 border-r border-slate-200">整体尺寸(空·装柜)</th>
                        <th className="px-2 py-2 border-r border-slate-200">体积(CBM)</th>
                        <th className="px-2 py-2 border-r border-slate-200">净尺寸(壳体+底盘)</th>
                        <th className="px-2 py-2 border-r border-slate-200">内装机尺寸(含烟管)</th>
                        <th className="px-2 py-2 border-r border-slate-200">防撞柱 / 吊环</th>
                        <th className="px-2 py-2 border-r border-slate-200">板厚(mm)</th>
                        <th className="px-2 py-2 border-r border-slate-200">重量(kg)</th>
                        <th className="px-2 py-2">油量(L)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {silentSpecRows.map((r) => (
                        <tr key={r.model} className="hover:bg-amber-50/30">
                          <td className="px-2 py-1.5 border-r border-slate-200 text-left font-sans font-semibold text-slate-900 whitespace-nowrap">
                            {r.model}
                            {r.tag && (
                              <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-medium">
                                {r.tag}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-semibold text-slate-900">{r.dimOverall}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-blue-700">{parseDimToCbm(r.dimOverall).toFixed(3)}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-slate-600">{r.dimNet}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-slate-600">{r.dimInner}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-sans text-slate-500">{r.bumperNote} / {r.liftingHookNote}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200">{r.thickness}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-semibold text-slate-800">{r.weightKg}</td>
                          <td className="px-2 py-1.5 font-sans text-slate-600">{r.fuelL}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 2: Rainproof Canopy Physical Specs */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  2. 防雨罩产品尺寸与自重资料（壳体不含底盘）
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-[11px] text-center border-collapse">
                    <thead>
                      <tr className="bg-sky-50 text-slate-700 border-b border-slate-200">
                        <th className="px-2 py-2 border-r border-slate-200 text-left">型号</th>
                        <th className="px-2 py-2 border-r border-slate-200">整体尺寸(空)</th>
                        <th className="px-2 py-2 border-r border-slate-200">体积(CBM)</th>
                        <th className="px-2 py-2 border-r border-slate-200">净尺寸(不含底盘)</th>
                        <th className="px-2 py-2 border-r border-slate-200">导水槽 / 门把手 / 吊环</th>
                        <th className="px-2 py-2 border-r border-slate-200">板厚(mm)</th>
                        <th className="px-2 py-2 border-r border-slate-200">单罩重量(kg)</th>
                        <th className="px-2 py-2">含配套控制箱重(kg)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {RAINPROOF_SPECS_TABLE.map((r) => (
                        <tr key={r.model} className="hover:bg-sky-50/30">
                          <td className="px-2 py-1.5 border-r border-slate-200 text-left font-sans font-semibold text-slate-900">
                            {r.model}
                            {r.customNote && <span className="ml-1 text-[10px] text-red-600">({r.customNote})</span>}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-semibold text-slate-900">{r.dimOverall}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-blue-700">{parseDimToCbm(r.dimOverall).toFixed(3)}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 text-slate-600">{r.dimNet}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-sans text-slate-500">
                            {r.gutterNote} / {r.handleNote} / {r.liftingHookNote}
                          </td>
                          <td className="px-2 py-1.5 border-r border-slate-200">{r.thicknessMm}</td>
                          <td className="px-2 py-1.5 border-r border-slate-200 font-semibold text-slate-800">{r.weightKg}</td>
                          <td className="px-2 py-1.5 text-slate-700">{r.weightWithCtrlBoxKg ?? '静音式集成'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 3 & 4: Open Trailer & Silent Trailer */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    3. 单拖车底盘尺寸、自重与油量（不含拖杆）
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-[11px] text-center border-collapse">
                      <thead>
                        <tr className="bg-indigo-50 text-slate-700 border-b border-slate-200">
                          <th className="px-2 py-2 border-r border-slate-200 text-left">型号</th>
                          <th className="px-2 py-2 border-r border-slate-200">整体尺寸(不含拖杆)</th>
                          <th className="px-2 py-2 border-r border-slate-200">框架尺寸</th>
                          <th className="px-2 py-2 border-r border-slate-200">防撞柱</th>
                          <th className="px-2 py-2 border-r border-slate-200">重(kg)</th>
                          <th className="px-2 py-2">油(L)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {TRAILER_SPECS_TABLE.map((r) => (
                          <tr key={r.model} className="hover:bg-indigo-50/30">
                            <td className="px-2 py-1.5 border-r border-slate-200 text-left font-sans font-semibold text-slate-900">
                              {r.model}
                              {r.customNote && <div className="text-[10px] text-red-600 font-normal">{r.customNote}</div>}
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-200 font-semibold">{r.dimOverall}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200 text-slate-600">{r.frameDim}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200 font-sans text-slate-500">{r.bumperNote}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200 font-semibold">
                              {r.weightKg ?? <span className="text-slate-400">约{r.estimatedWeightKg}</span>}
                            </td>
                            <td className="px-2 py-1.5">{r.fuelL ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    4. 静音拖车整机尺寸、拖杆长度与油量（不含拖杆）
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-[11px] text-center border-collapse">
                      <thead>
                        <tr className="bg-emerald-50 text-slate-700 border-b border-slate-200">
                          <th className="px-2 py-2 border-r border-slate-200 text-left">型号</th>
                          <th className="px-2 py-2 border-r border-slate-200">整体尺寸(不含拖杆)</th>
                          <th className="px-2 py-2 border-r border-slate-200">CBM</th>
                          <th className="px-2 py-2 border-r border-slate-200">净箱体</th>
                          <th className="px-2 py-2 border-r border-slate-200">拖杆(可拆)</th>
                          <th className="px-2 py-2">油(L)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {SILENT_TRAILER_SPECS_TABLE.map((r) => (
                          <tr key={r.model} className="hover:bg-emerald-50/30">
                            <td className="px-2 py-1.5 border-r border-slate-200 text-left font-sans font-semibold text-slate-900">
                              {r.model}
                              {r.customNote && <div className="text-[10px] text-red-600 font-normal">{r.customNote}</div>}
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-200 font-semibold">{r.dimOverall}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200 text-blue-700">{parseDimToCbm(r.dimOverall).toFixed(2)}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200 text-slate-600">{r.dimNet}</td>
                            <td className="px-2 py-1.5 border-r border-slate-200">{r.towBarMm}mm</td>
                            <td className="px-2 py-1.5">{r.fuelL ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <b>海运装柜实用提醒：</b>① 标柜 20GP/40GP 门高约 <b>2280mm</b>、门宽 <b>2340mm</b>；40HQ 高柜门高约 <b>2585mm</b>。② 400–500kW 静音箱及 120–150kW 静音拖车高度已超 2280mm，请直接订 <b>40HQ 高柜</b>。③ 800kW 静音箱含吊环 2650mm（拆吊环可进 40HQ）、1000kW 静音箱 3000mm 及 200kW+ 静音拖车（≥2800mm）均超 40HQ 门高，需提前与工厂确认拆轮/拆吊环或订开顶柜(OT)/框架柜(FR)。
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
