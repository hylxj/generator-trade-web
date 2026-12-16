import React, { useMemo, useState } from 'react';
import { Search, X, Building2, Globe, Mail, Phone, Check } from 'lucide-react';
import type { Customer } from '../types';

interface Props {
  open: boolean;
  customers: Customer[];
  selectedId?: number | null;
  onSelect: (customer: Customer) => void;
  onClose: () => void;
}

const PAGE_SIZE = 12;

export const CustomerPickerModal: React.FC<Props> = ({
  open,
  customers,
  selectedId,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const countries = useMemo(
    () => [...new Set(customers.map((c) => c.country).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [customers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (country && c.country !== country) return false;
      if (q) {
        const hay = `${c.company_name} ${c.contact_name} ${c.country} ${c.email} ${c.phone} ${c.whatsapp} ${c.port_of_discharge}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, query, country]);

  if (!open) return null;

  const shown = filtered.slice(0, visibleLimit);
  const remaining = filtered.length - shown.length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              从海外客户库选择导入
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              点击客户卡片即自动回填公司全称、联系人、国家、邮箱、目的港与默认币种。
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

        <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="搜公司名称、联系人、国家、邮箱、WhatsApp..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="">全部国家/地区 ({countries.length})</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            显示 {shown.length} / {filtered.length} 位客户
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {shown.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">没有匹配的客户</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shown.map((c) => {
                const isSel = selectedId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelect(c);
                      onClose();
                    }}
                    className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                      isSel
                        ? 'border-blue-500 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-blue-400 hover:shadow-sm'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {c.company_name}
                        </span>
                        {isSel && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0">
                            <Check className="w-3 h-3" /> 已选
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                          <Globe className="w-3 h-3" /> {c.country || '未填国家'}
                        </span>
                        {c.contact_name && <span>联系人：{c.contact_name}</span>}
                      </div>
                    </div>
                    <div className="space-y-0.5 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                      {c.email && (
                        <div className="truncate inline-flex items-center gap-1 max-w-full">
                          <Mail className="w-3 h-3 shrink-0" /> {c.email}
                        </div>
                      )}
                      {(c.whatsapp || c.phone) && (
                        <div className="truncate inline-flex items-center gap-1 max-w-full">
                          <Phone className="w-3 h-3 shrink-0" /> {c.whatsapp || c.phone}
                        </div>
                      )}
                      {c.port_of_discharge && (
                        <div className="text-[10px] text-slate-400 truncate">目的港：{c.port_of_discharge}</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {remaining > 0 && (
            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:border-blue-500 text-xs font-medium text-slate-700 cursor-pointer"
              >
                加载更多（剩余 {remaining} 位客户）
              </button>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
