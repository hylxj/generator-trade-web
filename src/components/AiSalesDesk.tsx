import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Languages,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { AiChatTurnResult, AiSalesConfig, AiSalesSession, AiSalesSummary } from '../types';

interface Props {
  isAdmin: boolean;
  onOpenOrder: (orderId: number) => void;
  onGoCustomers: () => void;
}

const STATUS_META: Record<string, { label: string; badge: string; dot: string }> = {
  handoff: { label: '交付高意向', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  active: { label: 'AI 培育中', badge: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-500' },
  converted: { label: '已转报价单', badge: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  blocked: { label: '已拦截广告', badge: 'bg-rose-100 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  archived: { label: '已归档', badge: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
};

const CHANNEL_LABEL: Record<string, string> = {
  web_chat: '独立站 24h AI',
  web_form: '官网询盘表单',
  erp_sim: '内测模拟器',
};

const SLOT_ITEMS: { key: keyof AiSalesSession['slots']; label: string; hint: string }[] = [
  { key: 'power_kw', label: '1. 功率需求', hint: '待确认 kW / kVA' },
  { key: 'voltage_freq', label: '2. 电压 / 频率', hint: '待确认 50Hz / 60Hz' },
  { key: 'enclosure_duty', label: '3. 箱体与工况', hint: '待确认静音 / 集装箱 / 场景' },
  { key: 'qty_brand', label: '4. 数量与品牌', hint: '待确认台数 / 偏好发动机' },
  { key: 'destination_contact', label: '5. 目的港与留资', hint: '待获取国家 + 邮箱 / WA' },
];

const SIM_PRESETS = [
  {
    label: '🇳🇬 尼日利亚 100kW 康明斯静音',
    lang: 'en',
    text: 'Hi, we need 2 units of 100kW Cummins silent diesel generator 400V 50Hz with ATS for our hospital in Lagos, Nigeria. Please quote CIF Lagos. My email is chidi@lagosmedpower.ng and WhatsApp +234 803 555 0192.',
  },
  {
    label: '🇵🇪 秘鲁 60Hz 矿山 500kW',
    lang: 'es',
    text: 'Hola, necesitamos cotizar un generador diesel de 500kW 440V 60Hz en contenedor para minería en Arequipa, Perú. ¿Tienen Perkins o Cummins?',
  },
  {
    label: '💰 短句探价（真实买家）',
    lang: 'en',
    text: '100kw generator price?',
  },
  {
    label: '🚫 SEO 推广垃圾广告（测试拦截）',
    lang: 'en',
    text: 'Hello dear, we are a professional SEO service and Google ranking agency, we can sell you 500 backlinks for cheap.',
  },
];

function cleanWhatsAppDigits(raw: string): string {
  return String(raw || '').replace(/[^\d]/g, '');
}

function keySourceLabel(src: string): string {
  switch (src) {
    case 'promo_config':
      return '自动复用视频工作台 DeepSeek Key（免重复配置）';
    case 'custom_db':
      return '已配置独立 API Key（加密存于 ERP 数据库）';
    case 'env':
    case 'env_or_promo':
      return '使用服务器环境变量 / 共享配置 Key';
    default:
      return '未检测到可用 API Key，请立即填写';
  }
}

export function AiSalesDesk({ isAdmin, onOpenOrder, onGoCustomers }: Props) {
  const [summary, setSummary] = useState<AiSalesSummary | null>(null);
  const [config, setConfig] = useState<AiSalesConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQ, setSearchQ] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AiSalesSession | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'chat' | 'bg'>('chat');
  const [showBilingual, setShowBilingual] = useState(true);
  const [bgLoading, setBgLoading] = useState(false);
  const [convertingSku, setConvertingSku] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Simulator modal state
  const [simOpen, setSimOpen] = useState(false);
  const [simKey, setSimKey] = useState(() => `sim-${Date.now()}`);
  const [simInput, setSimInput] = useState('');
  const [simLang, setSimLang] = useState('en');
  const [simBusy, setSimBusy] = useState(false);
  const [simTurns, setSimTurns] = useState<Array<{ role: 'user' | 'assistant'; text: string; meta?: AiChatTurnResult }>>([]);
  const [simLastResult, setSimLastResult] = useState<AiChatTurnResult | null>(null);

  // Settings modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgForm, setCfgForm] = useState({
    enabled: true,
    persona_name: 'Leo',
    provider: 'deepseek',
    api_base: 'https://api.deepseek.com/v1',
    model_name: 'deepseek-chat',
    api_key: '',
    clear_api_key: false,
    daily_limit: 300,
    max_turns_per_session: 25,
    custom_prompt: '',
  });

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4200);
  };

  const loadList = async (keepSelection = true) => {
    setLoading(true);
    try {
      const [sum, cfg] = await Promise.all([
        api.getAiSalesSummary({ status: statusFilter, q: searchQ }),
        api.getAiSalesConfig(),
      ]);
      setSummary(sum);
      setConfig(cfg);
      if (!keepSelection || !selectedId || !sum.sessions.some((s) => s.id === selectedId)) {
        const nextId = sum.sessions[0]?.id ?? null;
        setSelectedId(nextId);
        if (!nextId) setDetail(null);
      }
    } catch (e: any) {
      showToast('err', e?.message || '加载 AI 智能销售数据失败');
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: number) => {
    setLoadingDetail(true);
    try {
      const res = await api.getAiSalesSession(id);
      setDetail(res);
    } catch (e: any) {
      showToast('err', e?.message || '加载会话详情失败');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    loadList(true);
  }, [statusFilter]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId]);

  const openSettings = () => {
    if (config) {
      setCfgForm({
        enabled: config.enabled,
        persona_name: config.persona_name || 'Leo',
        provider: config.provider || 'deepseek',
        api_base: config.api_base || 'https://api.deepseek.com/v1',
        model_name: config.model_name || 'deepseek-chat',
        api_key: '',
        clear_api_key: false,
        daily_limit: config.daily_limit || 300,
        max_turns_per_session: config.max_turns_per_session || 25,
        custom_prompt: config.custom_prompt || '',
      });
    }
    setSettingsOpen(true);
  };

  const handleProviderChange = (nextProvider: string) => {
    const preset = config?.presets?.[nextProvider];
    setCfgForm((prev) => ({
      ...prev,
      provider: nextProvider,
      api_base: preset?.api_base || prev.api_base,
      model_name: preset?.model_name || prev.model_name,
    }));
  };

  const handleSaveConfig = async () => {
    setSavingCfg(true);
    try {
      const saved = await api.updateAiSalesConfig(cfgForm);
      setConfig((prev) => ({ ...prev, ...saved, presets: prev?.presets }));
      setSettingsOpen(false);
      showToast('ok', `已切换为 ${saved.provider} / ${saved.model_name}，即时生效！`);
    } catch (e: any) {
      showToast('err', e?.message || '保存配置失败');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleBackgroundCheck = async () => {
    if (!detail) return;
    setBgLoading(true);
    setDetailTab('bg');
    try {
      const res = await api.runAiSalesBackgroundCheck(detail.id);
      setDetail((prev) => (prev ? { ...prev, background_check_zh: res.background_check_zh } : prev));
      showToast('ok', 'AI 客户背调与成交策略已生成');
    } catch (e: any) {
      showToast('err', e?.message || 'AI 背调失败');
    } finally {
      setBgLoading(false);
    }
  };

  const handleConvertOrder = async (sku = '') => {
    if (!detail) return;
    setConvertingSku(sku || '__default__');
    try {
      const res = await api.convertAiSalesToOrder(detail.id, sku);
      showToast('ok', `已生成正式报价单 ${res.doc_no}，正在跳转单证工作台...`);
      await loadList(true);
      onOpenOrder(res.order_id);
    } catch (e: any) {
      showToast('err', e?.message || '一键转报价失败');
    } finally {
      setConvertingSku(null);
    }
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (!detail) return;
    try {
      await api.updateAiSalesStatus(detail.id, nextStatus);
      showToast('ok', `会话状态已更新为「${STATUS_META[nextStatus]?.label || nextStatus}」`);
      await Promise.all([loadList(true), loadDetail(detail.id)]);
    } catch (e: any) {
      showToast('err', e?.message || '更新状态失败');
    }
  };

  const handleDeleteSession = async (id: number) => {
    if (!window.confirm('确认删除该接待会话记录？此操作不可恢复（不会删除已同步的客户与报价单）。')) return;
    try {
      await api.deleteAiSalesSession(id);
      showToast('ok', '会话已删除');
      if (selectedId === id) {
        setSelectedId(null);
        setDetail(null);
      }
      await loadList(false);
    } catch (e: any) {
      showToast('err', e?.message || '删除失败');
    }
  };

  const handleSendSim = async (overrideMsg?: string, overrideLang?: string) => {
    const msg = (overrideMsg ?? simInput).trim();
    if (!msg || simBusy) return;
    const lang = overrideLang ?? simLang;
    setSimInput('');
    setSimTurns((prev) => [...prev, { role: 'user', text: msg }]);
    setSimBusy(true);
    try {
      const res = await api.testAiSalesChat({ session_key: simKey, message: msg, lang });
      setSimLastResult(res);
      setSimTurns((prev) => [...prev, { role: 'assistant', text: res.reply, meta: res }]);
      loadList(true);
    } catch (e: any) {
      setSimTurns((prev) => [...prev, { role: 'assistant', text: `[错误] ${e?.message || '请求失败'}` }]);
    } finally {
      setSimBusy(false);
    }
  };

  const resetSim = () => {
    setSimKey(`sim-${Date.now()}`);
    setSimTurns([]);
    setSimLastResult(null);
    setSimInput('');
  };

  const kpi = summary?.kpi;
  const sessions = summary?.sessions || [];
  const budgetPct = useMemo(() => {
    if (!kpi || !kpi.daily_limit) return 0;
    return Math.min(100, Math.round((kpi.today_turns / kpi.daily_limit) * 100));
  }, [kpi]);

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                AI 智能销售工作台
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    config?.enabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {config?.enabled ? '24h 独立站在线接待中' : '已暂停 AI 自动接待'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                独立站多语种 AI 选型接待 · 自动拦截垃圾推广 · 5 项交付卡精准套资 · 一键 AI 背调与转 ERP 正式报价单
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {config && (
            <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-indigo-600" />
              <span className="font-semibold text-slate-700">{config.model_name}</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500">
                今日额度 <strong className={budgetPct > 85 ? 'text-rose-600' : 'text-slate-700'}>{kpi?.today_turns ?? 0}</strong> /{' '}
                {kpi?.daily_limit ?? config.daily_limit}
              </span>
            </div>
          )}

          <button
            onClick={() => setSimOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            模拟海外买家测试
          </button>

          <button
            onClick={openSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
          >
            <Settings2 className="w-4 h-4 text-slate-500" />
            模型与话术设置
          </button>

          <button
            onClick={() => loadList(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Funnel KPI Cards (OKKI-style 4 cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          onClick={() => setStatusFilter('all')}
          className={`text-left p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${statusFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
              累计 AI 接待线索
            </span>
            <MessageSquare className={`w-4 h-4 ${statusFilter === 'all' ? 'text-indigo-300' : 'text-indigo-500'}`} />
          </div>
          <div className="text-2xl font-bold mt-1.5">{kpi?.total ?? 0}</div>
          <div className={`text-[11px] mt-1 ${statusFilter === 'all' ? 'text-slate-400' : 'text-slate-400'}`}>
            独立站对话 + 官网表单统一沉淀
          </div>
        </button>

        <button
          onClick={() => setStatusFilter('handoff')}
          className={`text-left p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === 'handoff'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${statusFilter === 'handoff' ? 'text-emerald-100' : 'text-emerald-700'}`}>
              待跟进高意向客户
            </span>
            <UserCheck className={`w-4 h-4 ${statusFilter === 'handoff' ? 'text-white' : 'text-emerald-600'}`} />
          </div>
          <div className={`text-2xl font-bold mt-1.5 ${statusFilter === 'handoff' ? 'text-white' : 'text-emerald-700'}`}>
            {kpi?.handoff ?? 0}
          </div>
          <div className={`text-[11px] mt-1 ${statusFilter === 'handoff' ? 'text-emerald-100' : 'text-emerald-600/80'}`}>
            需求已套全 · 可直接一键转报价
          </div>
        </button>

        <button
          onClick={() => setStatusFilter('active')}
          className={`text-left p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === 'active'
              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
              : 'bg-white border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${statusFilter === 'active' ? 'text-blue-100' : 'text-slate-500'}`}>
              AI 自动培育中 / 已转单
            </span>
            <Zap className={`w-4 h-4 ${statusFilter === 'active' ? 'text-white' : 'text-blue-500'}`} />
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl font-bold">{kpi?.active ?? 0}</span>
            <span
              className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                statusFilter === 'active' ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-700'
              }`}
            >
              已转单 {kpi?.converted ?? 0}
            </span>
          </div>
          <div className={`text-[11px] mt-1 ${statusFilter === 'active' ? 'text-blue-100' : 'text-slate-400'}`}>
            AI 正引导确认功率、频压与目的港
          </div>
        </button>

        <button
          onClick={() => setStatusFilter('blocked')}
          className={`text-left p-4 rounded-xl border transition cursor-pointer ${
            statusFilter === 'blocked'
              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
              : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${statusFilter === 'blocked' ? 'text-rose-100' : 'text-slate-500'}`}>
              自动拦截广告 / 非目标
            </span>
            <ShieldCheck className={`w-4 h-4 ${statusFilter === 'blocked' ? 'text-white' : 'text-rose-500'}`} />
          </div>
          <div className={`text-2xl font-bold mt-1.5 ${statusFilter === 'blocked' ? 'text-white' : 'text-rose-600'}`}>
            {kpi?.blocked ?? 0}
          </div>
          <div className={`text-[11px] mt-1 ${statusFilter === 'blocked' ? 'text-rose-100' : 'text-slate-400'}`}>
            自动过滤 SEO / 货代推销，省心省 Token
          </div>
        </button>
      </div>

      {/* Main Split View: Reception List (Left) + Delivery Card & Bilingual Transcript (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Session List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          <div className="p-3.5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { id: 'all', label: '全部' },
                { id: 'handoff', label: '待跟进' },
                { id: 'active', label: '培育中' },
                { id: 'converted', label: '已转单' },
                { id: 'blocked', label: '已拦截' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    statusFilter === t.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadList(false);
              }}
              className="relative"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="搜国家、邮箱、功率、关键词..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </form>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {loading && sessions.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                正在加载接待记录...
              </div>
            ) : sessions.length === 0 ? (
              <div className="py-14 px-5 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 mx-auto flex items-center justify-center">
                  <Bot className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-slate-700">当前筛选下暂无接待记录</div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  海外访客在独立站右下角点击「AI Sizing Advisor」对话或提交询盘表单后，会实时出现在这里。您也可以立刻点击上方「模拟海外买家测试」体验全流程！
                </p>
                <button
                  onClick={() => setSimOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> 立即模拟测试
                </button>
              </div>
            ) : (
              sessions.map((s) => {
                const st = STATUS_META[s.status] || STATUS_META.active;
                const active = selectedId === s.id;
                const title = s.buyer_company || s.buyer_name || s.buyer_email || s.buyer_whatsapp || `访客 #${s.id}`;
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full text-left p-3.5 transition cursor-pointer ${
                      active ? 'bg-indigo-50/70 border-l-3 border-l-indigo-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                          <span className="text-sm font-semibold text-slate-900 truncate">{title}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {CHANNEL_LABEL[s.channel] || s.channel}
                          </span>
                          {s.buyer_country && <span>🌍 {s.buyer_country}</span>}
                          {s.slots?.power_kw && <span className="text-indigo-700 font-medium">⚡ {s.slots.power_kw}</span>}
                        </div>
                      </div>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${st.badge}`}>
                        {st.label}
                      </span>
                    </div>

                    {s.ai_summary_zh && (
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">{s.ai_summary_zh}</p>
                    )}

                    <div className="flex items-center justify-between mt-2.5 text-[11px] text-slate-400">
                      <div className="flex items-center gap-2">
                        <span>交付卡 {s.confirmed_count}/5</span>
                        {!s.is_spam && (
                          <span
                            className={`font-semibold ${
                              s.intent_score >= 75
                                ? 'text-emerald-600'
                                : s.intent_score >= 45
                                ? 'text-blue-600'
                                : 'text-slate-400'
                            }`}
                          >
                            意向 {s.intent_score}分
                          </span>
                        )}
                      </div>
                      <span>{(s.updated_at || s.created_at || '').slice(5, 16)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Session Workbench */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden min-h-[600px]">
          {!selectedId || !detail ? (
            <div className="h-[580px] flex flex-col items-center justify-center text-slate-400 text-sm gap-2 px-6 text-center">
              {loadingDetail ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                  <span>正在加载客户交付卡与双语记录...</span>
                </>
              ) : (
                <>
                  <Bot className="w-10 h-10 text-slate-300" />
                  <span>在左侧选择一位访客查看 5/5 交付卡、AI 背调与双语聊天记录</span>
                </>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {/* Detail Header */}
              <div className="p-5 bg-gradient-to-r from-slate-50 to-white">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-slate-900">
                        {detail.buyer_company || detail.buyer_name || detail.buyer_email || `海外访客 #${detail.id}`}
                      </h2>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          (STATUS_META[detail.status] || STATUS_META.active).badge
                        }`}
                      >
                        {(STATUS_META[detail.status] || STATUS_META.active).label}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {CHANNEL_LABEL[detail.channel] || detail.channel}
                      </span>
                      {!detail.is_spam && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                          意向度 {detail.intent_score} / 100
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {detail.buyer_name && <span>👤 {detail.buyer_name}</span>}
                      {detail.buyer_country && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="w-3.5 h-3.5 text-slate-400" /> {detail.buyer_country}
                        </span>
                      )}
                      {detail.buyer_email && (
                        <a
                          href={`mailto:${detail.buyer_email}`}
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          <Mail className="w-3.5 h-3.5" /> {detail.buyer_email}
                        </a>
                      )}
                      {detail.buyer_whatsapp && (
                        <a
                          href={`https://wa.me/${cleanWhatsAppDigits(detail.buyer_whatsapp)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 font-medium hover:underline"
                        >
                          <Phone className="w-3.5 h-3.5" /> {detail.buyer_whatsapp}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <span className="text-slate-400">
                        语言: {detail.visitor_lang || 'en'} · 来源页: {detail.source_page || '/'}
                      </span>
                    </div>
                  </div>

                  {/* Hero Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {detail.order_id ? (
                      <button
                        onClick={() => onOpenOrder(detail.order_id!)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        打开已关联报价单 →
                      </button>
                    ) : (
                      <button
                        onClick={() => handleConvertOrder('')}
                        disabled={Boolean(convertingSku)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        {convertingSku ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                        一键生成 ERP 正式报价单 →
                      </button>
                    )}

                    <button
                      onClick={handleBackgroundCheck}
                      disabled={bgLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition cursor-pointer"
                    >
                      {bgLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      AI 客户背调
                    </button>

                    {detail.customer_id && (
                      <button
                        onClick={onGoCustomers}
                        className="px-2.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
                        title="该客户已自动沉淀到海外客户 CRM"
                      >
                        已入 CRM
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick status / cleanup bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-slate-400">人工标记：</span>
                    {detail.status !== 'handoff' && detail.status !== 'converted' && (
                      <button
                        onClick={() => handleStatusChange('handoff')}
                        className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        标为高意向
                      </button>
                    )}
                    {detail.status !== 'blocked' && (
                      <button
                        onClick={() => handleStatusChange('blocked')}
                        className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        标为广告拦截
                      </button>
                    )}
                    {detail.status === 'blocked' && (
                      <button
                        onClick={() => handleStatusChange('active')}
                        className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                      >
                        解除误拦截
                      </button>
                    )}
                  </div>

                  {(isAdmin || detail.channel === 'erp_sim') && (
                    <button
                      onClick={() => handleDeleteSession(detail.id)}
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 删除会话
                    </button>
                  )}
                </div>
              </div>

              {/* 5/5 Generator Delivery Card + AI Summary */}
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                    <span>发电机外贸 5 项交付卡</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                      已收集 {detail.confirmed_count} / 5
                    </span>
                  </div>
                  {detail.spam_reason && (
                    <span className="text-xs text-rose-600 font-medium">拦截原因：{detail.spam_reason}</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
                  {SLOT_ITEMS.map((item) => {
                    const val = detail.slots?.[item.key] || '';
                    return (
                      <div
                        key={item.key}
                        className={`p-3 rounded-xl border ${
                          val ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200/80 border-dashed'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                          <span>{item.label}</span>
                          {val ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] text-amber-600">待套资</span>
                          )}
                        </div>
                        <div className={`text-xs mt-1.5 break-words ${val ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                          {val || item.hint}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* AI Summary & Next Action */}
                {(detail.ai_summary_zh || detail.ai_next_action_zh) && (
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="font-bold text-indigo-900 mb-1">💡 AI 客户需求摘要</div>
                      <p className="text-slate-700 leading-relaxed">{detail.ai_summary_zh || '—'}</p>
                    </div>
                    <div>
                      <div className="font-bold text-emerald-900 mb-1">🎯 建议下一步跟进动作</div>
                      <p className="text-slate-700 leading-relaxed">{detail.ai_next_action_zh || '—'}</p>
                    </div>
                  </div>
                )}

                {/* Matched ERP Models */}
                {detail.matched_products && detail.matched_products.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700">匹配到的 ERP 推荐机型（点击可直接按该机型出报价单）</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {detail.matched_products.map((p) => (
                        <div
                          key={p.sku}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-indigo-700">{p.sku}</span>
                              <span className="text-[11px] font-semibold text-slate-700">
                                {p.unit_price > 0 ? `$${p.unit_price.toLocaleString()}` : '待核价'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-800 font-medium mt-0.5 line-clamp-1">{p.name_cn || p.name_en}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {p.power_kw} · {p.engine_brand}
                            </div>
                          </div>
                          {!detail.order_id && (
                            <button
                              onClick={() => handleConvertOrder(p.sku)}
                              disabled={Boolean(convertingSku)}
                              className="w-full py-1.5 rounded-lg bg-white hover:bg-emerald-600 hover:text-white border border-slate-200 text-emerald-700 text-[11px] font-semibold transition cursor-pointer"
                            >
                              {convertingSku === p.sku ? '正在生成...' : `按 ${p.sku} 生成报价单`}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Detail Tabs: Bilingual Chat vs AI Background Check */}
              <div className="p-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setDetailTab('chat')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        detailTab === 'chat' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      双语接待记录 ({detail.messages?.length || 0})
                    </button>
                    <button
                      onClick={() => setDetailTab('bg')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        detailTab === 'bg' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      ✨ AI 客户背调与成交策略 {detail.background_check_zh ? '✓' : ''}
                    </button>
                  </div>

                  {detailTab === 'chat' && (
                    <button
                      onClick={() => setShowBilingual((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-indigo-700 cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      {showBilingual ? '已开启中英对照' : '仅看原始语言'}
                    </button>
                  )}
                </div>

                {detailTab === 'chat' ? (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {(detail.messages || []).map((m) => {
                      const isUser = m.role === 'user';
                      return (
                        <div key={m.id} className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                              isUser
                                ? 'bg-slate-100 text-slate-800 rounded-tl-sm'
                                : 'bg-indigo-600 text-white rounded-tr-sm'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 mb-1 opacity-75 text-[10px]">
                              <span className="font-semibold">{isUser ? '海外买家' : `AI 销售顾问 (${config?.persona_name || 'Leo'})`}</span>
                              <span>{(m.created_at || '').slice(11, 16)}</span>
                            </div>
                            <div className="whitespace-pre-wrap">{m.content}</div>
                            {showBilingual && m.content_zh && m.content_zh !== m.content && (
                              <div
                                className={`mt-2 pt-2 border-t text-[11px] whitespace-pre-wrap ${
                                  isUser
                                    ? 'border-slate-200 text-slate-600'
                                    : 'border-white/20 text-indigo-100'
                                }`}
                              >
                                <span className="font-semibold">译：</span>
                                {m.content_zh}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {bgLoading ? (
                      <div className="py-12 text-center text-indigo-600 text-xs flex flex-col items-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span>AI 正在解析客户企业域名、目标国 50/60Hz 电网工况并生成破冰策略...</span>
                      </div>
                    ) : detail.background_check_zh ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {detail.background_check_zh}
                      </div>
                    ) : (
                      <div className="py-10 text-center space-y-3">
                        <p className="text-xs text-slate-500">
                          点击下方按钮，AI 将自动分析客户企业邮箱官网（如非免费邮箱）、研判目标国电网 50/60Hz 与热带工况，并给出推荐加价配置与英文破冰话术。
                        </p>
                        <button
                          onClick={handleBackgroundCheck}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" /> 立即生成 AI 客户背调
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal 1: Built-in Overseas Buyer Simulator */}
      {simOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bot className="w-5 h-5 text-amber-400" />
                <div>
                  <div className="text-sm font-bold">模拟海外买家对话测试</div>
                  <div className="text-[11px] text-slate-400">
                    使用与独立站完全一致的 91 款机型知识库与 {config?.model_name || 'DeepSeek'} 模型
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={resetSim}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                >
                  新开会话
                </button>
                <button onClick={() => setSimOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
              {SIM_PRESETS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => handleSendSim(p.text, p.lang)}
                  disabled={simBusy}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 text-[11px] font-medium text-slate-700 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 min-h-[260px]">
              {simTurns.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-400">
                  点上方一键场景，或在下方输入英文 / 西语 / 法语 / 中文模拟海外客户咨询发电机。
                </div>
              ) : (
                simTurns.map((t, idx) => (
                  <div key={idx} className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                        t.role === 'user' ? 'bg-slate-900 text-white' : 'bg-indigo-50 text-slate-800 border border-indigo-100'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{t.text}</div>
                      {t.meta && (
                        <div className="mt-2 pt-2 border-t border-indigo-200/70 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              t.meta.is_spam
                                ? 'bg-rose-100 text-rose-700'
                                : t.meta.handoff
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {t.meta.is_spam ? '已拦截垃圾广告' : t.meta.handoff ? '触发交付高意向 ✓' : `培育中 · 意向 ${t.meta.intent_score}分`}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                            交付卡 {t.meta.confirmed_count}/5
                          </span>
                          {t.meta.matched_models.map((m) => (
                            <span key={m.sku} className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              推荐 {m.sku}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {simBusy && (
                <div className="flex items-center gap-2 text-xs text-indigo-600">
                  <Loader2 className="w-4 h-4 animate-spin" /> AI 顾问正在查 91 款机型参数并组织回复...
                </div>
              )}
            </div>

            {simLastResult && (
              <div className="px-5 py-2 bg-emerald-50 border-t border-emerald-100 flex items-center justify-between text-xs">
                <span className="text-emerald-800">
                  测试会话已自动写入工作台（ID #{simLastResult.session_id}）
                </span>
                <button
                  onClick={() => {
                    setSimOpen(false);
                    setStatusFilter('all');
                    setSelectedId(simLastResult.session_id);
                  }}
                  className="font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  在工作台查看交付卡与双语翻译 →
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendSim();
              }}
              className="p-3.5 border-t border-slate-200 flex items-center gap-2"
            >
              <select
                value={simLang}
                onChange={(e) => setSimLang(e.target.value)}
                className="px-2 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                <option value="en">EN</option>
                <option value="es">ES</option>
                <option value="fr">FR</option>
                <option value="zh">中文</option>
              </select>
              <input
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                placeholder="输入模拟买家消息..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={simBusy || !simInput.trim()}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> 发送
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Hot-Switchable LLM Model & Custom Sales Prompt Settings */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">AI 模型热切换与销售话术设置</h3>
                <p className="text-xs text-slate-500 mt-0.5">支持一键切换 DeepSeek / Gemini / 通义千问 / MiniMax，无需改代码</p>
              </div>
              <button onClick={() => setSettingsOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {!isAdmin && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  当前账号非管理员，仅可查看配置；修改模型和 Key 需使用管理员账号。
                </div>
              )}

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="font-semibold text-slate-800">独立站 24h AI 接待总开关</div>
                  <div className="text-[11px] text-slate-500">关闭后，独立站聊天气泡将直接引导客户联系 WhatsApp / 邮箱</div>
                </div>
                <input
                  type="checkbox"
                  checked={cfgForm.enabled}
                  disabled={!isAdmin}
                  onChange={(e) => setCfgForm((f) => ({ ...f, enabled: e.target.checked }))}
                  className="w-4 h-4 accent-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">大模型服务商（一键预设）</label>
                  <select
                    value={cfgForm.provider}
                    disabled={!isAdmin}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {Object.entries(config?.presets || {}).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">AI 销售顾问英文名</label>
                  <input
                    value={cfgForm.persona_name}
                    disabled={!isAdmin}
                    onChange={(e) => setCfgForm((f) => ({ ...f, persona_name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    placeholder="Leo"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">模型名称 (Model)</label>
                  <input
                    value={cfgForm.model_name}
                    disabled={!isAdmin}
                    onChange={(e) => setCfgForm((f) => ({ ...f, model_name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">API Base URL</label>
                  <input
                    value={cfgForm.api_base}
                    disabled={!isAdmin}
                    onChange={(e) => setCfgForm((f) => ({ ...f, api_base: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">API Key（留空则保持当前 Key 或自动复用共享 Key）</label>
                  <span className={`text-[11px] font-medium ${config?.has_api_key ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {keySourceLabel(config?.key_source || 'none')}
                  </span>
                </div>
                <input
                  type="password"
                  value={cfgForm.api_key}
                  disabled={!isAdmin}
                  onChange={(e) => setCfgForm((f) => ({ ...f, api_key: e.target.value, clear_api_key: false }))}
                  placeholder={config?.has_api_key ? '••••••••••••••••（已配置，如需更换请粘贴新 Key）' : '请输入 sk-...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
                {isAdmin && config?.key_source === 'custom_db' && (
                  <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfgForm.clear_api_key}
                      onChange={(e) => setCfgForm((f) => ({ ...f, clear_api_key: e.target.checked, api_key: '' }))}
                    />
                    清除独立 Key（恢复自动复用服务器默认 Key）
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">每日全站 AI 熔断上限（防刷费）</label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    value={cfgForm.daily_limit}
                    disabled={!isAdmin}
                    onChange={(e) => setCfgForm((f) => ({ ...f, daily_limit: Number(e.target.value || 300) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">单访客最多对话轮数</label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={cfgForm.max_turns_per_session}
                    disabled={!isAdmin}
                    onChange={(e) => setCfgForm((f) => ({ ...f, max_turns_per_session: Number(e.target.value || 25) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">老板补充销售规则 / 话术指令（可选）</label>
                <textarea
                  rows={3}
                  value={cfgForm.custom_prompt}
                  disabled={!isAdmin}
                  onChange={(e) => setCfgForm((f) => ({ ...f, custom_prompt: e.target.value }))}
                  placeholder="例如：本月 100kW-300kW 康明斯静音箱现货 7 天可发；非洲客户优先推荐 50℃ 热带水箱和 ATS 自启。"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setSettingsOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-medium cursor-pointer"
              >
                取消
              </button>
              {isAdmin && (
                <button
                  onClick={handleSaveConfig}
                  disabled={savingCfg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingCfg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  保存并立即生效
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
