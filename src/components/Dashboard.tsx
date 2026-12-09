import React from 'react';
import { Users, Cpu, FileSpreadsheet, DollarSign, ArrowRight, Plus, FileText } from 'lucide-react';
import type { DashboardData, Order } from '../types';

interface Props {
  data: DashboardData | null;
  onNewOrder: () => void;
  onOpenDocs: (orderId: number) => void;
  onNavigate: (tab: 'customers' | 'products' | 'orders') => void;
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  draft: { label: '草稿', color: 'bg-slate-100 text-slate-700' },
  quoted: { label: '已报价', color: 'bg-blue-50 text-blue-700' },
  pi_confirmed: { label: 'PI已签', color: 'bg-indigo-50 text-indigo-700' },
  in_production: { label: '生产中', color: 'bg-amber-50 text-amber-700' },
  shipped: { label: '已出运', color: 'bg-emerald-50 text-emerald-700' },
  completed: { label: '已完成', color: 'bg-green-100 text-green-800' },
};

export const Dashboard: React.FC<Props> = ({ data, onNewOrder, onOpenDocs, onNavigate }) => {
  if (!data) {
    return <div className="p-8 text-slate-400">加载仪表盘数据中...</div>;
  }

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">外贸工作台总览</h1>
          <p className="text-sm text-slate-500 mt-1">发电机出口客户、机型参数、订单收款与全套单证一体化管理</p>
        </div>
        <button
          onClick={onNewOrder}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新建报价 / 订单
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('customers')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-blue-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">客户总数</span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">{data.customerCount}</div>
          <div className="mt-1 text-xs text-slate-400">点击管理海外客户档案与跟进</div>
        </div>

        <div
          onClick={() => onNavigate('products')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-blue-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">发电机机型 / 选配件</span>
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">{data.productCount}</div>
          <div className="mt-1 text-xs text-slate-400">含功率/发动机/HS编码/CBM参数</div>
        </div>

        <div
          onClick={() => onNavigate('orders')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-blue-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">累计订单 / 进行中</span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {data.orderStats.total_orders}{' '}
            <span className="text-sm font-normal text-indigo-600">/ {data.orderStats.active_orders || 0} 执行中</span>
          </div>
          <div className="mt-1 text-xs text-slate-400">累计报价与订单总额 {fmt(data.orderStats.total_amount)}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">已收货款 / 待收尾款</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-700">{fmt(data.orderStats.total_received)}</div>
          <div className="mt-1 text-xs text-amber-600">执行中订单待收尾款：{fmt(data.orderStats.pending_balance)}</div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">最近订单与单证</h2>
          <button
            onClick={() => onNavigate('orders')}
            className="text-sm text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
          >
            查看全部 <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-5 py-3 font-medium">单据编号</th>
                <th className="px-5 py-3 font-medium">客户 / 国家</th>
                <th className="px-5 py-3 font-medium">贸易条款 & 港口</th>
                <th className="px-5 py-3 font-medium">总金额</th>
                <th className="px-5 py-3 font-medium">状态</th>
                <th className="px-5 py-3 font-medium text-right">快捷操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentOrders.map((o: Order) => {
                const st = STATUS_MAP[o.status] || STATUS_MAP.draft;
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-medium text-slate-900">{o.doc_no}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800">{o.buyer_company}</div>
                      <div className="text-xs text-slate-400">{o.buyer_country || '-'} · {o.buyer_contact || '-'}</div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <span className="font-medium">{o.incoterm}</span> · {o.port_of_discharge || '-'}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {o.currency} {Number(o.total_amount).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${st.color}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => onOpenDocs(o.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        全套单证 / PDF
                      </button>
                    </td>
                  </tr>
                );
              })}
              {data.recentOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    暂无订单，点击右上角「新建报价 / 订单」开始使用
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
