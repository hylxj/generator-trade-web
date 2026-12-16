import React, { useEffect, useState } from 'react';
import { Plus, Search, MessageSquare, Pencil, Trash2, X, Globe, Mail, Phone } from 'lucide-react';
import { api } from '../api';
import { AutoTextarea } from './AutoTextarea';
import type { Customer, CustomerFollowup } from '../types';

const EMPTY_CUSTOMER: Partial<Customer> = {
  company_name: '',
  country: '',
  contact_name: '',
  email: '',
  phone: '',
  whatsapp: '',
  tax_id: '',
  address: '',
  port_of_discharge: '',
  currency: 'USD',
  level: 'B',
  source: 'Alibaba',
  notes: '',
};

export const Customers: React.FC = () => {
  const [list, setList] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Customer>>(EMPTY_CUSTOMER);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [followups, setFollowups] = useState<CustomerFollowup[]>([]);
  const [fuContent, setFuContent] = useState('');
  const [fuNext, setFuNext] = useState('');

  const load = async (q = search) => {
    const data = await api.getCustomers(q);
    setList(data);
  };

  useEffect(() => {
    load();
  }, []);

  const openFollowups = async (c: Customer) => {
    setSelectedCustomer(c);
    setFollowups(await api.getFollowups(c.id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.company_name?.trim()) return;
    if (editing.id) {
      await api.updateCustomer(editing.id, editing);
    } else {
      await api.createCustomer(editing);
    }
    setModalOpen(false);
    setEditing(EMPTY_CUSTOMER);
    await load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除该客户档案？关联订单中的买方快照会保留。')) return;
    await api.deleteCustomer(id);
    if (selectedCustomer?.id === id) setSelectedCustomer(null);
    await load();
  };

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !fuContent.trim()) return;
    await api.addFollowup(selectedCustomer.id, { content: fuContent, next_action: fuNext });
    setFuContent('');
    setFuNext('');
    setFollowups(await api.getFollowups(selectedCustomer.id));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">海外客户管理 (CRM)</h1>
          <p className="text-sm text-slate-500 mt-1">管理客户抬头、税号、目的港与沟通跟进，新建报价时一键带出</p>
        </div>
        <button
          onClick={() => {
            setEditing(EMPTY_CUSTOMER);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新增客户
        </button>
      </div>

      {/* Search */}
      <div className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              load(e.target.value);
            }}
            placeholder="搜索公司名、联系人、国家、邮箱..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Customer Table */}
        <div className={`${selectedCustomer ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">客户公司 / 等级</th>
                  <th className="px-4 py-3 font-medium">国家 & 目的港</th>
                  <th className="px-4 py-3 font-medium">联系人 & 方式</th>
                  <th className="px-4 py-3 font-medium">订单汇总</th>
                  <th className="px-4 py-3 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-slate-50/80 ${selectedCustomer?.id === c.id ? 'bg-blue-50/40' : ''}`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{c.company_name}</span>
                        <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-700 border border-amber-200">
                          {c.level}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">来源: {c.source || '-'} · VAT: {c.tax_id || '-'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Globe className="w-3.5 h-3.5 text-slate-400" />
                        {c.country || '-'}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">目的港: {c.port_of_discharge || '-'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="font-medium text-slate-800">{c.contact_name || '-'}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" /> {c.email || '-'}
                      </div>
                      {c.whatsapp && (
                        <div className="text-xs text-emerald-600 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> WA: {c.whatsapp}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{c.order_count || 0} 单</div>
                      <div className="text-xs text-slate-500">
                        {c.currency} {Number(c.total_order_amount || 0).toLocaleString()}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => openFollowups(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        跟进
                      </button>
                      <button
                        onClick={() => {
                          setEditing(c);
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-blue-600 rounded hover:bg-slate-100 cursor-pointer"
                        title="编辑"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="p-1.5 text-slate-500 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {list.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">暂无匹配客户</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Followup Panel */}
        {selectedCustomer && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col max-h-[75vh]">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-semibold text-slate-900">{selectedCustomer.company_name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{selectedCustomer.notes || '暂无客户备注'}</p>
              </div>
              <button onClick={() => setSelectedCustomer(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddFollowup} className="mt-3 space-y-2 border-b border-slate-100 pb-4">
              <AutoTextarea
                value={fuContent}
                onChange={(e) => setFuContent(e.target.value)}
                minRows={2}
                maxHeight={260}
                placeholder="记录本次沟通进展（如已发 50kVA 报价、客户关注交期）..."
                className="w-full text-sm border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                value={fuNext}
                onChange={(e) => setFuNext(e.target.value)}
                placeholder="下一步跟进计划（选填）"
                className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="w-full py-1.5 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                添加跟进记录
              </button>
            </form>

            <div className="mt-4 space-y-3 overflow-y-auto flex-1 pr-1">
              {followups.map((f) => (
                <div key={f.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-sm">
                  <div className="text-slate-800 whitespace-pre-wrap">{f.content}</div>
                  {f.next_action && (
                    <div className="mt-1.5 text-xs text-indigo-700 font-medium">下一步：{f.next_action}</div>
                  )}
                  <div className="mt-1 text-[11px] text-slate-400">{f.created_at}</div>
                </div>
              ))}
              {followups.length === 0 && <div className="text-xs text-slate-400 text-center py-6">暂无跟进记录</div>}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">{editing.id ? '编辑客户档案' : '新增海外客户'}</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">客户公司全称 (用于单证买方抬头) *</label>
                  <AutoTextarea
                    required
                    minRows={1}
                    value={editing.company_name || ''}
                    onChange={(e) => setEditing({ ...editing, company_name: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">国家 / 地区</label>
                  <input
                    value={editing.country || ''}
                    onChange={(e) => setEditing({ ...editing, country: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">常用目的港 (Port of Discharge)</label>
                  <input
                    value={editing.port_of_discharge || ''}
                    onChange={(e) => setEditing({ ...editing, port_of_discharge: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">联系人</label>
                  <input
                    value={editing.contact_name || ''}
                    onChange={(e) => setEditing({ ...editing, contact_name: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">邮箱</label>
                  <input
                    value={editing.email || ''}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">电话</label>
                  <input
                    value={editing.phone || ''}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">WhatsApp</label>
                  <input
                    value={editing.whatsapp || ''}
                    onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">VAT / 税号 / TIN</label>
                  <input
                    value={editing.tax_id || ''}
                    onChange={(e) => setEditing({ ...editing, tax_id: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">币种</label>
                    <select
                      value={editing.currency || 'USD'}
                      onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white"
                    >
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="CNY">CNY</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">等级</label>
                    <select
                      value={editing.level || 'B'}
                      onChange={(e) => setEditing({ ...editing, level: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm bg-white"
                    >
                      <option value="VIP">VIP</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">来源</label>
                    <input
                      value={editing.source || ''}
                      onChange={(e) => setEditing({ ...editing, source: e.target.value })}
                      className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">详细收货地址</label>
                  <AutoTextarea
                    minRows={1}
                    value={editing.address || ''}
                    onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">客户备注 / 采购偏好</label>
                  <AutoTextarea
                    minRows={2}
                    maxHeight={360}
                    value={editing.notes || ''}
                    onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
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
                  保存客户
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
