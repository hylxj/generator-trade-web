import React, { useEffect, useRef, useState } from 'react';
import { Calculator, Wallet, Paperclip, Plus, Trash2, Download, Upload, RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { Order, OrderAttachment, OrderPayment } from '../types';
import { buildFeePatch, computeOrderFees, parseOrderFeeBreakdown } from '../utils/orderFees';

interface Props {
  order: Order;
  isAdmin: boolean;
  grandTotal: number;
  onChangeOrder: (patch: Partial<Order>) => void;
  onPaymentsSynced: () => void;
}

const ATT_CATEGORIES = [
  '满载测试报告',
  '机身铭牌照',
  '装柜照片',
  '提单 B/L',
  '原产地证 CO/Form E',
  '报关放行单',
  '客户水单',
  '其他附件',
];

export const OrderExtrasPanel: React.FC<Props> = ({
  order,
  isAdmin,
  grandTotal,
  onChangeOrder,
  onPaymentsSynced,
}) => {
  const [subTab, setSubTab] = useState<'profit' | 'payments' | 'attachments'>(isAdmin ? 'profit' : 'payments');
  const [payments, setPayments] = useState<OrderPayment[]>([]);
  const [attachments, setAttachments] = useState<OrderAttachment[]>([]);

  // New payment form
  const [payType, setPayType] = useState<'deposit' | 'balance' | 'other'>('deposit');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState('');
  const [payFee, setPayFee] = useState('0');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Attachment form
  const [attCat, setAttCat] = useState(ATT_CATEGORIES[0]);
  const [uploading, setUploading] = useState(false);

  // Live FX rate state
  const [fxLoading, setFxLoading] = useState(false);
  const [fxInfo, setFxInfo] = useState<string>('');
  const prevCurrencyRef = useRef<string>(order.currency);

  const fetchRate = async (currency: string, force = false) => {
    setFxLoading(true);
    try {
      const res = await api.getFxRate(currency, force);
      if (res.rate > 0) {
        onChangeOrder({ exchange_rate: res.rate });
        setFxInfo(res.fallback ? '离线参考汇率' : `实时 (${res.source})`);
      }
    } catch {
      setFxInfo('获取失败，可手填');
    } finally {
      setFxLoading(false);
    }
  };

  // Auto-fetch live rate for brand-new orders or when currency changes
  useEffect(() => {
    if (!isAdmin) return;
    if (!order.id) {
      fetchRate(order.currency, false);
    }
  }, [order.id, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    if (prevCurrencyRef.current !== order.currency) {
      prevCurrencyRef.current = order.currency;
      fetchRate(order.currency, false);
    }
  }, [order.currency, isAdmin]);

  const loadExtras = async () => {
    if (!order.id) return;
    const [p, a] = await Promise.all([api.getOrderPayments(order.id), api.getOrderAttachments(order.id)]);
    setPayments(p);
    setAttachments(a);
  };

  useEffect(() => {
    loadExtras();
  }, [order.id]);

  // Profit calculations (admin only)
  // Per export SOP: EXW (factory pickup) CANNOT claim VAT export tax rebate (0% rebate); FOB/CIF/CFR/DDP can claim 13%.
  const items = order.items || [];
  const rate = String(order.currency || 'USD').toUpperCase() === 'CNY' ? 1 : Number(order.exchange_rate || 6.70);
  const isExw = String(order.incoterm || '').toUpperCase() === 'EXW';
  const rawRebateRate = Number(order.rebate_rate ?? 13);
  const rebateRate = isExw ? 0 : rawRebateRate;
  const feeBreakdown = parseOrderFeeBreakdown(order);
  const computedFees = computeOrderFees(feeBreakdown, order.incoterm, order.currency, rate);
  const isAutoLogisticsCost = feeBreakdown.cost_mode === 'auto';
  const domesticCost = isAutoLogisticsCost ? computedFees.totalCostCny : Number(order.domestic_cost_cny || 0);
  const logisticsSpreadCny = computedFees.totalCostCny - domesticCost;
  const purchaseCny = items.reduce((s, it) => s + Number(it.cost_cny || 0) * Number(it.quantity || 0), 0);
  const revenueCny = grandTotal * rate;
  const rebateCny = isExw ? 0 : (purchaseCny / 1.13) * (rebateRate / 100);
  const netCostNoRebateCny = purchaseCny + domesticCost;
  const netCostCny = netCostNoRebateCny - rebateCny;
  const profitCny = revenueCny - netCostCny;
  const marginPct = revenueCny > 0 ? (profitCny / revenueCny) * 100 : 0;
  const profitNoRebateCny = revenueCny - netCostNoRebateCny;
  const marginNoRebatePct = revenueCny > 0 ? (profitNoRebateCny / revenueCny) * 100 : 0;
  const costMarkupPct = purchaseCny > 0 ? (profitNoRebateCny / purchaseCny) * 100 : 0;

  // Detect uniform item markup_pct from item config_json to explain USD rounding / FX tail difference clearly
  const theoreticalMarkupInfo = (() => {
    if (purchaseCny <= 0 || String(order.currency || 'USD').toUpperCase() === 'CNY') return null;
    if (items.length === 0) return null;
    const markups = new Set<number>();
    let totalQty = 0;
    for (const it of items) {
      totalQty += Math.max(1, Number(it.quantity || 1));
      if (!it.config_json) return null;
      try {
        const cfg = JSON.parse(it.config_json);
        if (cfg?.markup_pct === undefined || cfg?.markup_pct === null || !Number.isFinite(Number(cfg.markup_pct))) {
          return null;
        }
        markups.add(Number(cfg.markup_pct));
      } catch {
        return null;
      }
    }
    if (markups.size !== 1) return null;
    const pct = Array.from(markups)[0];
    const theoreticalProfit = purchaseCny * (pct / 100);
    const diff = profitNoRebateCny - theoreticalProfit;
    // Only show as rounding/FX tail difference if close enough (not manually overridden price)
    if (Math.abs(diff) < 1 || Math.abs(diff) > Math.max(100, totalQty * 60)) return null;
    return { pct, theoreticalProfit, diff };
  })();

  const handleToggleCostMode = (mode: 'auto' | 'manual') => {
    const nextBd = { ...feeBreakdown, cost_mode: mode };
    const patch = buildFeePatch(order, nextBd, rate);
    if (mode === 'manual') {
      patch.domestic_cost_cny = computedFees.totalCostCny;
    }
    onChangeOrder(patch);
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order.id || !Number(payAmount)) return;
    await api.addOrderPayment(order.id, {
      pay_type: payType,
      pay_date: payDate,
      currency: order.currency,
      amount: Number(payAmount),
      exchange_rate: rate,
      bank_fee: Number(payFee || 0),
      reference_no: payRef,
      notes: payNotes,
    });
    setPayAmount('');
    setPayFee('0');
    setPayRef('');
    setPayNotes('');
    await loadExtras();
    onPaymentsSynced();
  };

  const handleDeletePayment = async (pid: number) => {
    if (!order.id || !confirm('确认删除该笔收款流水？')) return;
    await api.deleteOrderPayment(order.id, pid);
    await loadExtras();
    onPaymentsSynced();
  };

  const handleUploadAttachment = async (file?: File) => {
    if (!file || !order.id) return;
    if (file.size > 15 * 1024 * 1024) {
      alert('单个附件不能超过 15MB');
      return;
    }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('文件读取失败'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      await api.uploadOrderAttachment(order.id, {
        category: attCat,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        data_base64: base64,
      });
      await loadExtras();
    } catch (err: any) {
      alert(err?.message || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAtt = async (attId: number) => {
    if (!order.id || !confirm('确认删除该附件？')) return;
    await api.deleteOrderAttachment(order.id, attId);
    await loadExtras();
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <h3 className="text-sm font-bold text-slate-900">4. 内部财务、收款流水与文件归档（不打印）</h3>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('profit')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
                subTab === 'profit' ? 'bg-white shadow-xs font-semibold text-amber-700' : 'text-slate-500'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" /> 成本与退税毛利
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
              subTab === 'payments' ? 'bg-white shadow-xs font-semibold text-emerald-700' : 'text-slate-500'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" /> 收款流水 ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attachments')}
            className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
              subTab === 'attachments' ? 'bg-white shadow-xs font-semibold text-blue-700' : 'text-slate-500'
            }`}
          >
            <Paperclip className="w-3.5 h-3.5" /> 订单附件 ({attachments.length})
          </button>
        </div>
      </div>

      {/* Tab 1: Profit & Tax Rebate (Admin Only) */}
      {subTab === 'profit' && isAdmin && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[11px] text-slate-500">测算汇率 (CNY/{order.currency})</label>
                <button
                  type="button"
                  disabled={fxLoading}
                  onClick={() => fetchRate(order.currency, true)}
                  className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 hover:text-blue-700 font-medium cursor-pointer disabled:opacity-50"
                  title="立即获取当前最新汇率"
                >
                  <RefreshCw className={`w-3 h-3 ${fxLoading ? 'animate-spin' : ''}`} />
                  {fxLoading ? '获取中' : '实时获取'}
                </button>
              </div>
              <input
                type="number"
                step="0.0001"
                value={order.exchange_rate ?? 7.25}
                onChange={(e) => onChangeOrder({ exchange_rate: Number(e.target.value) })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
              {fxInfo && <div className="text-[10px] text-emerald-600 mt-0.5">{fxInfo}</div>}
            </div>
            <div>
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <label className="text-[11px] text-slate-500">实付物流/包装成本 (CNY)</label>
                <button
                  type="button"
                  onClick={() => handleToggleCostMode(isAutoLogisticsCost ? 'manual' : 'auto')}
                  className="text-[10px] text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                  title="默认自动与上方客户附加费同步（实报实销不虚增毛利）；如实际货代收费更低，可切换手动改写"
                >
                  {isAutoLogisticsCost ? '改写实付' : '恢复自动同步'}
                </button>
              </div>
              {isAutoLogisticsCost ? (
                <div className="w-full border border-emerald-200 bg-emerald-50/50 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium flex items-center justify-between">
                  <span>¥{Math.round(domesticCost).toLocaleString()}</span>
                  <span className="text-[10px] text-emerald-700">同步上方实报实销</span>
                </div>
              ) : (
                <>
                  <input
                    type="number"
                    value={order.domestic_cost_cny ?? 0}
                    onChange={(e) => onChangeOrder({ domestic_cost_cny: Number(e.target.value) })}
                    className="w-full border border-amber-300 bg-amber-50/30 rounded-lg px-2.5 py-1.5"
                  />
                  {computedFees.totalCostCny > 0 && Math.abs(logisticsSpreadCny) >= 1 && (
                    <div className={`text-[10px] mt-0.5 ${logisticsSpreadCny >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      相对客户收费{logisticsSpreadCny >= 0 ? `多赚 +¥${Math.round(logisticsSpreadCny).toLocaleString()}` : `补贴 -¥${Math.round(Math.abs(logisticsSpreadCny)).toLocaleString()}`}
                    </div>
                  )}
                </>
              )}
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-0.5">
                出口退税率 (%){isExw ? ' · EXW不退税' : ''}
              </label>
              <input
                type="number"
                step="0.5"
                disabled={isExw}
                value={isExw ? 0 : (order.rebate_rate ?? 13)}
                onChange={(e) => onChangeOrder({ rebate_rate: Number(e.target.value) })}
                className={`w-full border rounded-lg px-2.5 py-1.5 ${isExw ? 'border-red-200 bg-red-50/60 text-red-600' : 'border-slate-200'}`}
              />
            </div>
          </div>

          {isExw && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700 leading-relaxed">
              <strong>EXW 退税红线提醒：</strong>当前贸易条款为 <b>EXW（工厂自提）</b>，按潍坊现行口径货代来厂自提<b>一律不能办理出口退税</b>，系统已自动按 <b>0% 退税</b> 核算净利，利润需全部加在机组报价中。
            </div>
          )}

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
            <strong>成本核算备忘：</strong>2026 厂商底价为<b>开架全铜无刷 + 40℃铝水箱 EXW 裸机价</b>，不含出口木箱（100–150kVA 约 ¥500–¥1,000）及免费备件（国产首保三滤几百元可折入利润赠客，进口帕金斯滤芯 ¥1,000–2,000+ 须另报价）。
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-amber-50/50 border border-amber-200 rounded-lg p-3">
            <div>
              <div className="text-[10px] text-slate-500">外汇折算收入{!isExw ? '（含退税口径）' : ''}</div>
              <div className="font-bold text-slate-900 mt-0.5">¥{Math.round(revenueCny).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">含税采购总成本</div>
              <div className="font-bold text-slate-900 mt-0.5">¥{Math.round(purchaseCny).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">预计出口退税 ({rebateRate}%)</div>
              <div className="font-bold text-blue-700 mt-0.5">+¥{Math.round(rebateCny).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">预估毛利 / 毛利率</div>
              <div className={`font-extrabold mt-0.5 ${profitCny >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                ¥{Math.round(profitCny).toLocaleString()} ({marginPct.toFixed(1)}%)
              </div>
            </div>
          </div>

          {!isExw && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <div className="text-[10px] font-semibold text-slate-600">不含退税对比（0% 退税）</div>
                <div className="font-bold text-slate-800 mt-0.5">¥{Math.round(revenueCny).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">采购 + 实付物流总支出</div>
                <div className="font-bold text-slate-800 mt-0.5">¥{Math.round(netCostNoRebateCny).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">不退税差异</div>
                <div className="font-bold text-slate-500 mt-0.5">
                  ¥0{rebateCny > 0 ? <span className="text-[10px] text-rose-500 font-medium ml-1">(-¥{Math.round(rebateCny).toLocaleString()})</span> : null}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">不含退税毛利 / 毛利率</div>
                <div className={`font-extrabold mt-0.5 ${profitNoRebateCny >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  ¥{Math.round(profitNoRebateCny).toLocaleString()} ({marginNoRebatePct.toFixed(1)}%)
                  {profitNoRebateCny < 0 && profitCny >= 0 && (
                    <span className="ml-1 text-[10px] font-semibold text-rose-600">· 仅靠退税</span>
                  )}
                </div>
              </div>
            </div>
          )}
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-[11px] text-slate-600 space-y-1 leading-relaxed">
            <div className="font-semibold text-slate-700">利润核算明细（实时数字对账）：</div>
            <div className="font-mono text-[11px] text-slate-700 space-y-0.5">
              <div>
                1. 收入折算：
                {String(order.currency || 'USD').toUpperCase() === 'CNY' ? (
                  <>
                    订单总额 <b>¥{grandTotal.toLocaleString()}</b>
                  </>
                ) : (
                  <>
                    {order.currency} <b>{grandTotal.toLocaleString()}</b> × 汇率 <b>{rate.toFixed(4)}</b> ={' '}
                    <b>¥{revenueCny.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
                    （取整显示 ¥{Math.round(revenueCny).toLocaleString()}）
                  </>
                )}
              </div>
              {!isExw && rebateRate > 0 && (
                <div>
                  2. 预计退税：采购总成本 ¥{Math.round(purchaseCny).toLocaleString()} ÷ 1.13 × {rebateRate}% ={' '}
                  <b className="text-blue-700">
                    +¥{rebateCny.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </b>
                </div>
              )}
              <div>
                {!isExw && rebateRate > 0 ? '3. 含退税毛利：' : '2. 预估毛利：'}
                ¥{revenueCny.toFixed(2)}（收入） − ¥{Math.round(purchaseCny).toLocaleString()}（采购）
                {domesticCost > 0 ? ` − ¥${Math.round(domesticCost).toLocaleString()}（实付物流/包装）` : ''}
                {!isExw && rebateCny > 0 ? ` + ¥${rebateCny.toFixed(2)}（退税）` : ''} ={' '}
                <b className={profitCny >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                  ¥{profitCny.toFixed(2)} ≈ ¥{Math.round(profitCny).toLocaleString()}
                </b>
              </div>
              {!isExw && rebateCny > 0 && (
                <div>
                  4. 不含退税毛利：¥{revenueCny.toFixed(2)} − ¥{Math.round(purchaseCny).toLocaleString()}
                  {domesticCost > 0 ? ` − ¥${Math.round(domesticCost).toLocaleString()}` : ''} ={' '}
                  <b className={profitNoRebateCny >= 0 ? 'text-slate-800' : 'text-rose-600'}>
                    ¥{profitNoRebateCny.toFixed(2)} ≈ ¥{Math.round(profitNoRebateCny).toLocaleString()}
                  </b>
                </div>
              )}
            </div>
            <div className="pt-1 border-t border-slate-200/80 text-slate-500 space-y-0.5">
              <div>
                • <b>比率区分</b>：上方括号为<b>销售毛利率</b>（毛利 ÷ 收入 = {marginPct.toFixed(2)}%，保留 1 位小数显示 {marginPct.toFixed(1)}%）；
                {purchaseCny > 0 && (
                  <>
                    不含退税时相对采购底价的实际<b>成本加价率</b>为 <b>{costMarkupPct.toFixed(2)}%</b>（¥{Math.round(profitNoRebateCny).toLocaleString()} ÷ ¥{Math.round(purchaseCny).toLocaleString()}）。
                  </>
                )}
              </div>
              <div>
                • <b>为什么和「底价 × 加价%」会有尾差？</b>机型库外币卖价按外贸惯例自动凑整（底价 ≥ ¥10,000 凑整 $10、以下凑整 $5），叠加实时汇率波动，实际毛利与理论值差几元到几十元属正常现象；上方客户附加费默认按实报实销自动同步扣除，不虚增毛利。
              </div>
              {theoreticalMarkupInfo && (
                <div className="text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded px-2 py-1 mt-1">
                  <b>本单尾差对照：</b>按设定 +{theoreticalMarkupInfo.pct}% 理论利润为{' '}
                  <b>¥{Math.round(theoreticalMarkupInfo.theoreticalProfit).toLocaleString()}</b>
                  （¥{Math.round(purchaseCny).toLocaleString()} × {theoreticalMarkupInfo.pct}%），因外币单价凑整与当前汇率{' '}
                  {rate.toFixed(4)} 产生尾差{' '}
                  <b>
                    {theoreticalMarkupInfo.diff >= 0 ? '+' : '-'}¥
                    {Math.round(Math.abs(theoreticalMarkupInfo.diff)).toLocaleString()}
                  </b>
                  ，故实际折算毛利为 <b>¥{Math.round(profitNoRebateCny).toLocaleString()}</b>。
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Payments Ledger */}
      {subTab === 'payments' && (
        <div className="space-y-3">
          {!order.id ? (
            <div className="text-xs text-amber-600 bg-amber-50 p-3 rounded-lg">
              请先点击右上角「保存单据」，保存后再登记多笔收款流水。
            </div>
          ) : (
            <>
              <form onSubmit={handleAddPayment} className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                <select
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as any)}
                  className="border border-slate-200 bg-white rounded px-2 py-1.5"
                >
                  <option value="deposit">定金</option>
                  <option value="balance">尾款</option>
                  <option value="other">其他</option>
                </select>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="border border-slate-200 bg-white rounded px-2 py-1.5"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder={`实收(${order.currency})`}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="border border-slate-200 bg-white rounded px-2 py-1.5"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="银行扣费"
                  value={payFee}
                  onChange={(e) => setPayFee(e.target.value)}
                  className="border border-slate-200 bg-white rounded px-2 py-1.5"
                />
                <input
                  placeholder="水单号 / 备注"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="border border-slate-200 bg-white rounded px-2 py-1.5"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded bg-emerald-600 text-white font-medium px-2 py-1.5 hover:bg-emerald-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 记一笔
                </button>
              </form>

              <div className="space-y-1.5">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-100 bg-slate-50/70 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded font-medium ${p.pay_type === 'deposit' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        {p.pay_type === 'deposit' ? '定金' : p.pay_type === 'balance' ? '尾款' : '其他'}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {p.currency} {Number(p.amount).toLocaleString()}
                      </span>
                      {p.bank_fee > 0 && <span className="text-slate-400">(扣费 {p.bank_fee})</span>}
                      <span className="text-slate-500">{p.pay_date}</span>
                      {p.reference_no && <span className="font-mono text-slate-500">#{p.reference_no}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePayment(p.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {payments.length === 0 && <div className="text-xs text-slate-400 text-center py-3">暂无收款流水记录（登记后自动同步定金/尾款总额）</div>}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 3: Order Attachments */}
      {subTab === 'attachments' && (
        <div className="space-y-3">
          {!order.id ? (
            <div className="text-xs text-amber-600 bg-amber-50 p-3 rounded-lg">
              请先点击右上角「保存单据」，保存后即可上传测试报告、装柜照、电放提单等归档文件。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs">
                <select
                  value={attCat}
                  onChange={(e) => setAttCat(e.target.value)}
                  className="border border-slate-200 bg-white rounded px-2.5 py-1.5"
                >
                  {ATT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 text-white font-medium hover:bg-blue-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? '上传中...' : '上传归档文件 (≤15MB)'}
                  <input
                    type="file"
                    disabled={uploading}
                    className="hidden"
                    onChange={(e) => handleUploadAttachment(e.target.files?.[0])}
                  />
                </label>
                <span className="text-[11px] text-slate-400">支持 PDF / 图片 / Excel / Word</span>
              </div>

              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div key={att.id} className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-100 bg-slate-50/70 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 shrink-0">{att.category}</span>
                      <span className="font-medium text-slate-800 truncate">{att.file_name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {(att.file_size / 1024).toFixed(0)} KB
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={api.getAttachmentDownloadUrl(att.id)}
                        className="text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> 下载
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteAtt(att.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {attachments.length === 0 && <div className="text-xs text-slate-400 text-center py-3">暂无订单归档附件</div>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
