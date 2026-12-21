import React, { useEffect, useState } from 'react';
import { Plus, Search, FileText, Copy, Trash2, Ship, DollarSign, AlertTriangle } from 'lucide-react';
import { api } from '../api';
import { evaluateContainer } from '../utils/tradeTools';
import type { Order } from '../types';

interface Props {
  isAdmin: boolean;
  onNewOrder: () => void;
  onOpenDocs: (orderId: number) => void;
}

const STATUS_OPTIONS = [
  { value: 'all', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'quoted', label: '已报价' },
  { value: 'pi_confirmed', label: 'PI 已确认' },
  { value: 'in_production', label: '生产中' },
  { value: 'shipped', label: '已出运' },
  { value: 'completed', label: '已完成' },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: '草稿', cls: 'bg-slate-100 text-slate-700' },
  quoted: { label: '已报价', cls: 'bg-blue-50 text-blue-700' },
  pi_confirmed: { label: 'PI已签', cls: 'bg-indigo-50 text-indigo-700' },
  in_production: { label: '生产中', cls: 'bg-amber-50 text-amber-700' },
  shipped: { label: '已出运', cls: 'bg-emerald-50 text-emerald-700' },
  completed: { label: '已完成', cls: 'bg-green-100 text-green-800' },
};

export const Orders: React.FC<Props> = ({ isAdmin, onNewOrder, onOpenDocs }) => {
  const [list, setList] = useState<Order[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');

  const load = async (search = q, st = status) => {
    setList(await api.getOrders(search, st));
  };

  useEffect(() => {
    load();
  }, []);

  const handleDuplicate = async (id: number) => {
    const copy = await api.duplicateOrder(id);
    await load();
    onOpenDocs(copy.id);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除该订单及其全部明细？')) return;
    await api.deleteOrder(id);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">报价与出口订单管理</h1>
          <p className="text-sm text-slate-500 mt-1">管理每笔订单的执行状态、定金/尾款、装柜体积预估，并一键进入全套单证工作台</p>
        </div>
        <button
          onClick={onNewOrder}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新建报价 / 订单
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              load(e.target.value, status);
            }}
            placeholder="搜索单号、客户公司、国家、提单号..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                setStatus(opt.value);
                load(q, opt.value);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                status === opt.value
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">主单号 / 日期</th>
                <th className="px-4 py-3 font-medium">客户 / 目的港</th>
                <th className="px-4 py-3 font-medium">装柜预估</th>
                <th className="px-4 py-3 font-medium">订单金额 & 收款进度</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((o) => {
                const st = STATUS_BADGE[o.status] || STATUS_BADGE.draft;
                const received = Number(o.deposit_paid || 0) + Number(o.balance_paid || 0);
                const pct = o.total_amount > 0 ? Math.min(100, Math.round((received / o.total_amount) * 100)) : 0;
                const ctn = evaluateContainer(Number(o.total_cbm || 0), Number(o.total_gw || 0));
                return (
                  <tr key={o.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">{o.doc_no}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            o.incoterm === 'EXW'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : o.incoterm === 'CIF'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          {o.incoterm || 'EXW'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{(o.created_at || '').slice(0, 10)}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{o.buyer_company || '未填写买方'}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {o.buyer_country || '-'} → {o.port_of_discharge || '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="inline-flex items-center gap-1 text-slate-700 font-medium">
                        <Ship className="w-3.5 h-3.5 text-blue-500" />
                        {Number(o.total_cbm || 0).toFixed(2)} CBM · {(Number(o.total_gw || 0) / 1000).toFixed(1)}t
                      </div>
                      <div className={`mt-0.5 inline-flex items-center gap-1 ${ctn.isOverweight ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}>
                        {ctn.isOverweight && <AlertTriangle className="w-3 h-3" />}
                        {ctn.recommendation}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 inline-flex items-center gap-1">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                        {o.currency} {Number(o.total_amount).toLocaleString()}
                      </div>
                      {isAdmin && typeof o.est_profit_cny === 'number' && (
                        <div className={`text-[11px] font-medium ${o.est_profit_cny >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          预估毛利: ¥{o.est_profit_cny.toLocaleString()}
                        </div>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] text-slate-500">已收 {pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => onOpenDocs(o.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        编辑 / 7套单证
                      </button>
                      <button
                        onClick={() => handleDuplicate(o.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded hover:bg-slate-100 cursor-pointer"
                        title="复制单据"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(o.id)}
                        className="p-1.5 text-slate-500 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    暂无符合条件的订单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
