import React, { useEffect, useState } from 'react';
import { LayoutDashboard, Users, Cpu, FileSpreadsheet, Settings as SettingsIcon, Zap } from 'lucide-react';
import { api } from './api';
import type { DashboardData } from './types';
import { Dashboard } from './components/Dashboard';
import { Customers } from './components/Customers';
import { Products } from './components/Products';
import { Orders } from './components/Orders';
import { DocumentStudio } from './components/DocumentStudio';
import { Settings } from './components/Settings';

type NavTab = 'dashboard' | 'customers' | 'products' | 'orders' | 'studio' | 'settings';

export function App() {
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);

  const loadDashboard = () => {
    api.getDashboard().then(setDashboard).catch(console.error);
  };

  useEffect(() => {
    loadDashboard();
  }, [tab]);

  const openNewOrder = () => {
    setEditingOrderId(null);
    setTab('studio');
  };

  const openOrderDocs = (id: number) => {
    setEditingOrderId(id);
    setTab('studio');
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: '工作台总览', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'orders', label: '订单与单证', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'customers', label: '海外客户 CRM', icon: <Users className="w-4 h-4" /> },
    { id: 'products', label: '发电机机型库', icon: <Cpu className="w-4 h-4" /> },
    { id: 'settings', label: '公司与银行设置', icon: <SettingsIcon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar (Hidden in Print) */}
      <aside className="no-print w-56 bg-slate-900 text-slate-300 flex flex-col shrink-0 hidden md:flex">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-white leading-tight">GenTrade Pro</div>
            <div className="text-[11px] text-slate-400">发电机外贸与单证</div>
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1">
          {navItems.map((item) => {
            const active = tab === item.id || (tab === 'studio' && item.id === 'orders');
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                  active ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-500">
          轻量 SQLite + 浏览器原生 PDF
          <br />
          适配 186 服务器低内存部署
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Nav */}
        <header className="no-print md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
          <div className="font-bold text-sm flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-400" /> GenTrade Pro
          </div>
          <div className="flex gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-2.5 py-1 rounded text-xs ${tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-300'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1600px] w-full mx-auto">
          {tab === 'dashboard' && (
            <Dashboard
              data={dashboard}
              onNewOrder={openNewOrder}
              onOpenDocs={openOrderDocs}
              onNavigate={(target) => setTab(target)}
            />
          )}
          {tab === 'customers' && <Customers />}
          {tab === 'products' && <Products />}
          {tab === 'orders' && <Orders onNewOrder={openNewOrder} onOpenDocs={openOrderDocs} />}
          {tab === 'studio' && (
            <DocumentStudio
              orderId={editingOrderId}
              onBack={() => setTab('orders')}
              onSaved={(saved) => setEditingOrderId(saved.id)}
            />
          )}
          {tab === 'settings' && <Settings />}
        </main>
      </div>
    </div>
  );
}

export default App;
