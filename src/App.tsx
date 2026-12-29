import React, { useEffect, useState } from 'react';
import { LayoutDashboard, Users, Cpu, FileSpreadsheet, Table2, Settings as SettingsIcon, Zap, LogOut, Radar, Sparkles } from 'lucide-react';
import { api, getAuthToken, setAuthToken, setOnUnauthorized } from './api';
import type { AuthUser, DashboardData, Product } from './types';
import { Dashboard } from './components/Dashboard';
import { AiSalesDesk } from './components/AiSalesDesk';
import { Customers } from './components/Customers';
import { Products } from './components/Products';
import { Orders } from './components/Orders';
import { DocumentStudio } from './components/DocumentStudio';
import { ExcelQuoteBuilder } from './components/ExcelQuoteBuilder';
import { LeadFinder } from './components/LeadFinder';
import { Settings } from './components/Settings';
import { Login } from './components/Login';

type NavTab = 'dashboard' | 'ai_sales' | 'customers' | 'leads' | 'products' | 'orders' | 'excel_quote' | 'studio' | 'settings';

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [aiHandoffCount, setAiHandoffCount] = useState<number>(0);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [quoteProduct, setQuoteProduct] = useState<Product | null>(null);

  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
    });
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        setAuthToken('');
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadDashboard = () => {
    if (!user) return;
    api.getDashboard().then(setDashboard).catch(console.error);
    api
      .getAiSalesSummary({ status: 'handoff' })
      .then((res) => setAiHandoffCount(Number(res?.kpi?.handoff || 0)))
      .catch(() => {});
  };

  useEffect(() => {
    if (user) loadDashboard();
  }, [tab, user]);

  const handleLogout = () => {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    setAuthToken('');
    setUser(null);
    setDashboard(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-400 text-sm">
        正在校验登录状态...
      </div>
    );
  }

  if (!user) {
    return <Login onSuccess={(u) => setUser(u)} />;
  }

  const isAdmin = user.role === 'admin';

  const openNewOrder = () => {
    setEditingOrderId(null);
    setQuoteProduct(null);
    setTab('studio');
  };

  const openQuickQuote = (product: Product) => {
    setEditingOrderId(null);
    setQuoteProduct(product);
    setTab('studio');
  };

  const openOrderDocs = (id: number) => {
    setEditingOrderId(id);
    setQuoteProduct(null);
    setTab('studio');
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: '工作台总览', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'ai_sales', label: 'AI 智能销售', icon: <Sparkles className="w-4 h-4" />, badge: aiHandoffCount },
    { id: 'orders', label: '订单与单证', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'excel_quote', label: 'Excel 批量报价', icon: <Table2 className="w-4 h-4" /> },
    { id: 'leads', label: '海外找客', icon: <Radar className="w-4 h-4" /> },
    { id: 'customers', label: '海外客户 CRM', icon: <Users className="w-4 h-4" /> },
    { id: 'products', label: '发电机机型库', icon: <Cpu className="w-4 h-4" /> },
    { id: 'settings', label: '公司与系统设置', icon: <SettingsIcon className="w-4 h-4" /> },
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
            <div className="text-sm font-bold text-white leading-tight">鼎钢卓越外贸</div>
            <div className="text-[11px] text-slate-400">成都鼎钢卓越科技</div>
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
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 leading-none">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <a
            href="/"
            className="flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-medium transition"
          >
            ← 返回统一工作台门户
          </a>
          <div className="flex items-center justify-between px-2 py-1 text-xs">
            <span className="text-slate-300 font-medium truncate">
              {user.display_name || user.username} ({user.username})
            </span>
            <button
              onClick={handleLogout}
              className="text-slate-400 hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
              title="退出登录"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="px-2 text-[10px] text-slate-500">
            SQLite 本地持久化 · 高清矢量 PDF 直出
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Nav */}
        <header className="no-print md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="font-bold text-sm flex items-center gap-2 shrink-0">
            <Zap className="w-4 h-4 text-blue-400" /> 鼎钢卓越外贸
          </div>
          <div className="flex gap-1 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-2.5 py-1 rounded text-xs whitespace-nowrap ${tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-300'}`}
              >
                {item.label}
              </button>
            ))}
            <button
              onClick={handleLogout}
              className="px-2 py-1 rounded text-xs text-red-300 hover:bg-slate-800"
              title="退出登录"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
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
          {tab === 'ai_sales' && (
            <AiSalesDesk
              isAdmin={isAdmin}
              onOpenOrder={openOrderDocs}
              onGoCustomers={() => setTab('customers')}
            />
          )}
          {tab === 'customers' && <Customers />}
          {tab === 'leads' && (
            <LeadFinder
              isAdmin={isAdmin}
              onGoExcelQuote={() => setTab('excel_quote')}
              onGoCustomers={() => setTab('customers')}
              onGoSettings={() => setTab('settings')}
            />
          )}
          {tab === 'products' && <Products isAdmin={isAdmin} onQuickQuote={openQuickQuote} />}
          {tab === 'orders' && <Orders isAdmin={isAdmin} onNewOrder={openNewOrder} onOpenDocs={openOrderDocs} />}
          {tab === 'excel_quote' && <ExcelQuoteBuilder isAdmin={isAdmin} onOpenOrder={openOrderDocs} />}
          {tab === 'studio' && (
            <DocumentStudio
              orderId={editingOrderId}
              initialProduct={quoteProduct}
              isAdmin={isAdmin}
              onBack={() => {
                setQuoteProduct(null);
                setTab('orders');
              }}
              onSaved={(saved) => {
                setQuoteProduct(null);
                setEditingOrderId(saved.id);
              }}
            />
          )}
          {tab === 'settings' && <Settings isAdmin={isAdmin} />}
        </main>
      </div>
    </div>
  );
}

export default App;
