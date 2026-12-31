import React, { useEffect, useState } from 'react';
import {
  X,
  Clock,
  Inbox,
  BarChart3,
  RefreshCw,
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  Send,
  UserPlus,
  Mail,
  ShieldCheck,
  Globe,
  Sparkles,
  Check,
} from 'lucide-react';
import { api } from '../api';
import type {
  EmailAnalyticsData,
  EmailReplyItem,
  EmailSchedulerConfig,
  EmailSchedulerState,
  LeadCountryPreset,
} from '../types';

export type AutomationHubTab = 'scheduler' | 'replies' | 'analytics';

interface Props {
  open: boolean;
  initialTab: AutomationHubTab;
  onClose: () => void;
  presets: LeadCountryPreset[];
  onToast: (text: string, type?: 'ok' | 'err') => void;
  onDataChanged: () => void;
}

const PRIORITY_OPTIONS = [
  { value: 'S-高优目标', label: 'S-高优目标（独立经销商/工程商 + 优质邮箱）' },
  { value: 'A-常规开发', label: 'A-常规开发（其他有公开邮箱线索）' },
];

export const EmailAutomationHub: React.FC<Props> = ({
  open,
  initialTab,
  onClose,
  presets,
  onToast,
  onDataChanged,
}) => {
  const [tab, setTab] = useState<AutomationHubTab>(initialTab);
  const [sched, setSched] = useState<EmailSchedulerState | null>(null);
  const [schedForm, setSchedForm] = useState<Partial<EmailSchedulerConfig>>({});
  const [loadingSched, setLoadingSched] = useState(false);
  const [savingSched, setSavingSched] = useState(false);

  const [replies, setReplies] = useState<EmailReplyItem[]>([]);
  const [replyCounts, setReplyCounts] = useState({ total: 0, unread_replies: 0, reply_count: 0, bounce_count: 0 });
  const [lastImapSync, setLastImapSync] = useState('');
  const [imapReady, setImapReady] = useState<{ ok: boolean; reason?: string }>({ ok: false });
  const [replyFilter, setReplyFilter] = useState<'all' | 'reply' | 'bounce'>('all');
  const [selectedReply, setSelectedReply] = useState<EmailReplyItem | null>(null);
  const [syncingImap, setSyncingImap] = useState(false);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [analytics, setAnalytics] = useState<EmailAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const loadScheduler = async () => {
    setLoadingSched(true);
    try {
      const data = await api.getEmailScheduler();
      setSched(data);
      setSchedForm(data.config);
    } catch (err: any) {
      onToast(err?.message || '加载定时调度状态失败', 'err');
    } finally {
      setLoadingSched(false);
    }
  };

  const loadReplies = async (type = replyFilter) => {
    setLoadingReplies(true);
    try {
      const data = await api.getEmailReplies(type);
      setReplies(data.items || []);
      setReplyCounts(data.counts || { total: 0, unread_replies: 0, reply_count: 0, bounce_count: 0 });
      setLastImapSync(data.last_imap_sync_at || '');
      setImapReady(data.imap_ready || { ok: false });
      if (selectedReply) {
        const hit = (data.items || []).find((x) => x.id === selectedReply.id);
        setSelectedReply(hit || null);
      }
    } catch (err: any) {
      onToast(err?.message || '加载回信中心失败', 'err');
    } finally {
      setLoadingReplies(false);
    }
  };

  const loadAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const data = await api.getEmailAnalytics();
      setAnalytics(data);
    } catch (err: any) {
      onToast(err?.message || '加载发信分析数据失败', 'err');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (tab === 'scheduler') loadScheduler();
    else if (tab === 'replies') loadReplies();
    else if (tab === 'analytics') loadAnalytics();
  }, [open, tab]);

  if (!open) return null;

  const selectedCountries = String(schedForm.target_countries || '')
    .toUpperCase()
    .split(/[,;\s]+/)
    .filter(Boolean);

  const toggleCountry = (code: string) => {
    const next = selectedCountries.includes(code)
      ? selectedCountries.filter((c) => c !== code)
      : [...selectedCountries, code];
    setSchedForm({ ...schedForm, target_countries: next.join(',') });
  };

  const selectedPriorities = String(schedForm.allowed_priorities || '')
    .split(/[,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const togglePriority = (val: string) => {
    const next = selectedPriorities.includes(val)
      ? selectedPriorities.filter((p) => p !== val)
      : [...selectedPriorities, val];
    setSchedForm({ ...schedForm, allowed_priorities: next.join(',') });
  };

  const handleSaveScheduler = async (overrideEnabled?: boolean) => {
    setSavingSched(true);
    try {
      const payload = overrideEnabled === undefined ? schedForm : { ...schedForm, enabled: overrideEnabled };
      await api.updateEmailScheduler(payload);
      onToast(
        overrideEnabled === true
          ? '定时智能发信已开启！系统将在目标国工作日黄金时段按预热限额自动发送。'
          : overrideEnabled === false
          ? '定时智能发信已暂停。'
          : '定时发信规则已保存'
      );
      await loadScheduler();
      onDataChanged();
    } catch (err: any) {
      onToast(err?.message || '保存调度配置失败', 'err');
    } finally {
      setSavingSched(false);
    }
  };

  const handleSyncImap = async () => {
    setSyncingImap(true);
    try {
      const res = await api.syncEmailReplies(14);
      if (!res.ok) {
        onToast(res.error || '同步收件箱失败', 'err');
      } else {
        onToast(
          `同步完成：检查近 14 天 ${res.fetched} 封收件，新增客户回信 ${res.new_replies} 封、退信 ${res.new_bounces} 封`
        );
        await loadReplies();
        onDataChanged();
      }
    } catch (err: any) {
      onToast(err?.message || '同步 Gmail 收件箱失败', 'err');
    } finally {
      setSyncingImap(false);
    }
  };

  const handleSelectReply = async (item: EmailReplyItem) => {
    setSelectedReply(item);
    setReplyDraft('');
    if (!item.is_read) {
      try {
        await api.updateEmailReply(item.id, { is_read: true, handled_status: 'read' });
        setReplies((prev) => prev.map((r) => (r.id === item.id ? { ...r, is_read: 1, handled_status: 'read' } : r)));
        setReplyCounts((c) => ({ ...c, unread_replies: Math.max(0, c.unread_replies - (item.reply_type !== 'bounce' ? 1 : 0)) }));
        onDataChanged();
      } catch {
        // ignore
      }
    }
  };

  const handleSendCustomerReply = async () => {
    if (!selectedReply || !replyDraft.trim()) return;
    setSendingReply(true);
    try {
      await api.replyToCustomerEmail(selectedReply.id, { body: replyDraft.trim() });
      onToast(`已直接回复至 ${selectedReply.from_email}，并记录进发信历史！`);
      setReplyDraft('');
      await loadReplies();
      onDataChanged();
    } catch (err: any) {
      onToast(err?.message || '回复发送失败', 'err');
    } finally {
      setSendingReply(false);
    }
  };

  const handleImportReplyLeadToCrm = async (leadId: number) => {
    try {
      const res = await api.importLeadToCrm(leadId);
      onToast(res.existed ? '该客户已在 CRM 中，已自动关联' : '已一键转入海外客户 CRM！');
      await loadReplies();
      onDataChanged();
    } catch (err: any) {
      onToast(err?.message || '导入 CRM 失败', 'err');
    }
  };

  const westAfricaCodes = ['GH', 'NG', 'CI', 'TG', 'BJ', 'CM', 'SN', 'KE', 'ZA', 'TZ'];
  const countryOptions = presets.filter((p) => westAfricaCodes.includes(p.code)).concat(
    presets.filter((p) => !westAfricaCodes.includes(p.code))
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-6xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header + Tabs */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2">
            {[
              {
                id: 'scheduler' as const,
                label: '定时智能发信',
                icon: Clock,
                badge: sched?.config.enabled ? '运行中' : '已暂停',
                badgeCls: sched?.config.enabled
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-200 text-slate-600',
              },
              {
                id: 'replies' as const,
                label: '客户回信中心',
                icon: Inbox,
                badge: replyCounts.unread_replies > 0 ? `${replyCounts.unread_replies} 未读` : `${replyCounts.reply_count}`,
                badgeCls:
                  replyCounts.unread_replies > 0 ? 'bg-red-500 text-white' : 'bg-blue-100 text-blue-700',
              },
              {
                id: 'analytics' as const,
                label: '发信数据分析',
                icon: BarChart3,
                badge: analytics ? `${analytics.funnel.reply_rate_pct}% 回复` : '',
                badgeCls: 'bg-indigo-100 text-indigo-700',
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.badge && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${t.badgeCls}`}>
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: SCHEDULER */}
          {tab === 'scheduler' && (
            <div className="space-y-4">
              {loadingSched || !sched ? (
                <div className="py-12 text-center text-sm text-slate-400">加载智能调度器配置...</div>
              ) : (
                <>
                  {/* Status Banner */}
                  <div
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      sched.config.enabled
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            sched.config.enabled ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                          }`}
                        />
                        <span className="font-bold text-slate-900 text-sm">
                          {sched.config.enabled
                            ? '后台定时智能发信 · 运行中（关闭浏览器也会自动执行）'
                            : '后台定时智能发信 · 当前已暂停（验收完客户名单和法语模板后再开启）'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                        <span>
                          当前阶段：<strong>{sched.quota.stage_label}</strong>
                        </span>
                        <span>
                          今日已发：<strong>{sched.quota.today_sent} / {sched.quota.effective_limit}</strong> 封（其中自动 {sched.quota.today_auto_sent} 封）
                        </span>
                        {sched.config.last_status_note && <span>最近动态：{sched.config.last_status_note}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {sched.config.enabled ? (
                        <button
                          type="button"
                          disabled={savingSched}
                          onClick={() => handleSaveScheduler(false)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Pause className="w-3.5 h-3.5" /> 暂停自动发信
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={savingSched || !sched.email_ready.configured}
                          onClick={() => handleSaveScheduler(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5" /> 开启定时智能发信
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Target Country Local Time Windows */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-blue-600" />
                      目标国当前当地时间 &amp; 黄金发信窗口（{schedForm.local_start_hhmm} – {schedForm.local_end_hhmm}）
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sched.country_windows.map((cw) => (
                        <div
                          key={cw.country_code}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${
                            cw.in_window
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          <span className="font-bold">{cw.country_name}</span>
                          <span className="px-1 rounded text-[10px] bg-slate-200/80 text-slate-700 uppercase">
                            {cw.lang === 'fr' ? '法语模板' : '英文模板'}
                          </span>
                          <span className="font-mono">{cw.weekday} {cw.local_time}</span>
                          {cw.in_window && <span className="text-[10px] font-bold text-emerald-700">● 窗口内</span>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Rule Configuration Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
                      <div className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-blue-600" />
                        1. 预热防封 &amp; 发送节律设置
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(schedForm.warmup_enabled)}
                          onChange={(e) => setSchedForm({ ...schedForm, warmup_enabled: e.target.checked })}
                        />
                        开启 Gmail 渐进预热（保护域名与邮箱信誉，强烈建议保持开启）
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">第 1 周上限(封/天)</label>
                          <input
                            type="number"
                            min={5}
                            max={50}
                            value={schedForm.warmup_day1_limit ?? 15}
                            onChange={(e) => setSchedForm({ ...schedForm, warmup_day1_limit: Number(e.target.value) })}
                            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">第 2 周上限(封/天)</label>
                          <input
                            type="number"
                            min={5}
                            max={60}
                            value={schedForm.warmup_day8_limit ?? 25}
                            onChange={(e) => setSchedForm({ ...schedForm, warmup_day8_limit: Number(e.target.value) })}
                            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">稳态上限(封/天)</label>
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={schedForm.daily_cap ?? 30}
                            onChange={(e) => setSchedForm({ ...schedForm, daily_cap: Number(e.target.value) })}
                            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">最小间隔(分钟)</label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={schedForm.min_interval_min ?? 3}
                            onChange={(e) => setSchedForm({ ...schedForm, min_interval_min: Number(e.target.value) })}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">最大间隔(分钟)</label>
                          <input
                            type="number"
                            min={1}
                            max={120}
                            value={schedForm.max_interval_min ?? 8}
                            onChange={(e) => setSchedForm({ ...schedForm, max_interval_min: Number(e.target.value) })}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">当地开始时间</label>
                          <input
                            value={schedForm.local_start_hhmm ?? '08:30'}
                            onChange={(e) => setSchedForm({ ...schedForm, local_start_hhmm: e.target.value })}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">当地结束时间</label>
                          <input
                            value={schedForm.local_end_hhmm ?? '11:30'}
                            onChange={(e) => setSchedForm({ ...schedForm, local_end_hhmm: e.target.value })}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 font-mono"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs pt-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(schedForm.workdays_only)}
                            onChange={(e) => setSchedForm({ ...schedForm, workdays_only: e.target.checked })}
                          />
                          仅周一至周五发送
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(schedForm.skip_official_oem)}
                            onChange={(e) => setSchedForm({ ...schedForm, skip_official_oem: e.target.checked })}
                          />
                          自动排除品牌原厂/官方总代
                        </label>
                      </div>
                      <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center gap-3 text-xs">
                        <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(schedForm.followup_enabled)}
                            onChange={(e) => setSchedForm({ ...schedForm, followup_enabled: e.target.checked })}
                          />
                          未回自动轻跟进（收到回信自动停止）
                        </label>
                        <div className="inline-flex items-center gap-1">
                          <span>隔</span>
                          <input
                            type="number"
                            min={2}
                            max={30}
                            value={schedForm.followup_delay_days ?? 5}
                            onChange={(e) => setSchedForm({ ...schedForm, followup_delay_days: Number(e.target.value) })}
                            className="w-12 border border-slate-200 rounded px-1.5 py-0.5 text-center"
                          />
                          <span>天，最多跟</span>
                          <input
                            type="number"
                            min={1}
                            max={3}
                            value={schedForm.followup_max_times ?? 1}
                            onChange={(e) => setSchedForm({ ...schedForm, followup_max_times: Number(e.target.value) })}
                            className="w-12 border border-slate-200 rounded px-1.5 py-0.5 text-center"
                          />
                          <span>次</span>
                        </div>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white">
                      <div className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        2. 目标国家池 &amp; 标签筛选条件
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 mb-1.5">
                          勾选自动发送国家（英语国自动匹配英文介绍信，西非法语国 CI/TG/BJ/CM/SN 自动匹配法语介绍信）：
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {countryOptions.map((p) => {
                            const active = selectedCountries.includes(p.code);
                            return (
                              <button
                                key={p.code}
                                type="button"
                                onClick={() => toggleCountry(p.code)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                  active
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {p.name_cn} ({p.code})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 mb-1.5">仅自动发送给以下优先级标签客户：</div>
                        <div className="space-y-1.5">
                          {PRIORITY_OPTIONS.map((opt) => (
                            <label key={opt.value} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedPriorities.includes(opt.value)}
                                onChange={() => togglePriority(opt.value)}
                              />
                              {opt.label}
                            </label>
                          ))}
                        </div>
                      </div>
                      <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(schedForm.imap_sync_enabled)}
                            onChange={(e) => setSchedForm({ ...schedForm, imap_sync_enabled: e.target.checked })}
                          />
                          每 {schedForm.imap_sync_interval_min ?? 15} 分钟自动同步 Gmail 回信与退信
                        </label>
                        <button
                          type="button"
                          disabled={savingSched}
                          onClick={() => handleSaveScheduler()}
                          className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingSched ? '保存中...' : '保存规则'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Next Queue Preview */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-800">
                        下一批待自动发送队列预览（共显示前 {sched.queue_preview.length} 位符合条件客户）
                      </div>
                      <button
                        type="button"
                        onClick={loadScheduler}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> 刷新队列
                      </button>
                    </div>
                    {sched.queue_preview.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        当前筛选条件下暂无待发客户（可勾选更多国家或先挖掘客户并深挖官网邮箱）
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                            <tr>
                              <th className="py-2 px-3">国家 / 当地时间</th>
                              <th className="py-2 px-3">客户公司</th>
                              <th className="py-2 px-3">精选主邮箱</th>
                              <th className="py-2 px-3">类型 / 自动匹配模板</th>
                              <th className="py-2 px-3">客户标签</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sched.queue_preview.map((q) => (
                              <tr key={`${q.lead_id}-${q.send_type}`} className="hover:bg-slate-50">
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="font-semibold text-slate-800">{q.country_name}</span>
                                  <span className="ml-1.5 font-mono text-[11px] text-slate-500">{q.local_time}</span>
                                  {q.in_window_now && (
                                    <span className="ml-1 text-[10px] text-emerald-700 font-bold">●可发</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 font-medium text-slate-900">{q.company_name}</td>
                                <td className="py-2 px-3 font-mono text-blue-700">{q.primary_email}</td>
                                <td className="py-2 px-3">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1.5 ${
                                      q.send_type === 'followup'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-blue-100 text-blue-700'
                                    }`}
                                  >
                                    {q.send_type === 'followup' ? '5天轻跟进' : '首封介绍信'}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] uppercase mr-1">
                                    {q.template_lang === 'fr' ? '法语' : '英文'}
                                  </span>
                                  <span className="text-[11px] text-slate-600">{q.template_name}</span>
                                </td>
                                <td className="py-2 px-3">
                                  <div className="flex flex-wrap gap-1">
                                    {String(q.tags || '')
                                      .split(',')
                                      .filter(Boolean)
                                      .slice(0, 4)
                                      .map((tg) => (
                                        <span key={tg} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                          {tg}
                                        </span>
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: REPLIES INBOX */}
          {tab === 'replies' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {[
                    { id: 'all' as const, label: `全部 (${replyCounts.total})` },
                    { id: 'reply' as const, label: `客户回信/询盘 (${replyCounts.reply_count})` },
                    { id: 'bounce' as const, label: `退信告警 (${replyCounts.bounce_count})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setReplyFilter(f.id);
                        loadReplies(f.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        replyFilter === f.id
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  {lastImapSync && (
                    <span className="text-[11px] text-slate-500 ml-2">上次同步：{lastImapSync}</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={syncingImap || !imapReady.ok}
                  onClick={handleSyncImap}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingImap ? 'animate-spin' : ''}`} />
                  {syncingImap ? '正在拉取 Gmail 收件箱...' : '立即同步 Gmail 回信'}
                </button>
              </div>

              {!imapReady.ok && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{imapReady.reason || '尚未就绪 IMAP 收信通道'}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[420px]">
                {/* Left list */}
                <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-y-auto max-h-[520px] divide-y divide-slate-100">
                  {loadingReplies ? (
                    <div className="py-12 text-center text-xs text-slate-400">加载回信列表中...</div>
                  ) : replies.length === 0 ? (
                    <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-1.5">
                      <Inbox className="w-8 h-8 mx-auto text-slate-300" />
                      <div className="font-semibold text-slate-500">暂无匹配到的客户回信或退信</div>
                      <div>系统每 15 分钟会自动通过海外安全中转检查 Gmail 收件箱；客户一旦回复开发信，会立即出现在这里并自动停止后续跟进。</div>
                    </div>
                  ) : (
                    replies.map((r) => {
                      const active = selectedReply?.id === r.id;
                      const isBounce = r.reply_type === 'bounce';
                      return (
                        <div
                          key={r.id}
                          onClick={() => handleSelectReply(r)}
                          className={`p-3 cursor-pointer transition space-y-1 ${
                            active ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {!r.is_read && !isBounce && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  isBounce
                                    ? 'bg-red-100 text-red-700'
                                    : r.handled_status === 'replied'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {isBounce ? '退信' : r.handled_status === 'replied' ? '已回复' : '客户回信'}
                              </span>
                              <span className="font-bold text-xs text-slate-900 truncate">
                                {r.lead_company || r.from_name || r.from_email}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {r.received_at.slice(5, 16)}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-700 truncate">{r.subject || '(无主题)'}</div>
                          <div className="text-[11px] text-slate-500 line-clamp-2">
                            {isBounce && r.bounced_email ? `无效邮箱：${r.bounced_email} — ` : ''}
                            {r.body_text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Right detail + direct reply */}
                <div className="lg:col-span-7 border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/40">
                  {!selectedReply ? (
                    <div className="m-auto text-center text-xs text-slate-400 space-y-1">
                      <Mail className="w-8 h-8 mx-auto text-slate-300" />
                      <div>点击左侧任意回信查看完整内容并直接回复客户</div>
                    </div>
                  ) : (
                    <div className="space-y-3 flex flex-col h-full">
                      <div className="border-b border-slate-200 pb-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-sm text-slate-900">{selectedReply.subject || '(无主题)'}</h4>
                          <div className="flex items-center gap-1.5">
                            {selectedReply.lead_id && !selectedReply.lead_crm_customer_id && selectedReply.reply_type !== 'bounce' && (
                              <button
                                type="button"
                                onClick={() => handleImportReplyLeadToCrm(selectedReply.lead_id!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" /> 转入 CRM
                              </button>
                            )}
                            {selectedReply.lead_crm_customer_id && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> 已入 CRM
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                          <span>发件人：<strong className="font-mono">{selectedReply.from_email}</strong></span>
                          <span>时间：{selectedReply.received_at}</span>
                          {selectedReply.lead_country_name && <span>国家：{selectedReply.lead_country_name}</span>}
                        </div>
                        {selectedReply.orig_subject && (
                          <div className="text-[11px] text-blue-700 bg-blue-50 px-2 py-1 rounded">
                            关联原开发信：{selectedReply.orig_subject}（{selectedReply.orig_sent_at}）
                          </div>
                        )}
                      </div>

                      <pre className="flex-1 whitespace-pre-wrap font-sans text-xs text-slate-800 bg-white border border-slate-200 rounded-xl p-3.5 max-h-60 overflow-y-auto leading-relaxed">
                        {selectedReply.body_text || '(无正文内容)'}
                      </pre>

                      {selectedReply.reply_type !== 'bounce' && (
                        <div className="space-y-2 pt-2 border-t border-slate-200">
                          <label className="block text-xs font-bold text-slate-700">
                            直接在 ERP 回复 {selectedReply.from_email}：
                          </label>
                          <textarea
                            rows={4}
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder="输入英文或法文报价回复内容（发送后会自动记录进发信历史并将线索升级为「意向报价中」）..."
                            className="w-full border border-slate-300 rounded-xl p-2.5 text-xs bg-white"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={sendingReply || !replyDraft.trim()}
                              onClick={handleSendCustomerReply}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {sendingReply ? '发送回复中...' : '立即发送回复'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ANALYTICS */}
          {tab === 'analytics' && (
            <div className="space-y-5">
              {loadingAnalytics || !analytics ? (
                <div className="py-12 text-center text-sm text-slate-400">汇总分析数据中...</div>
              ) : (
                <>
                  {/* Funnel KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    {[
                      { label: '线索池总计', val: analytics.funnel.total_leads, cls: 'text-slate-900' },
                      { label: '有效主邮箱', val: analytics.funnel.with_email, cls: 'text-blue-700' },
                      { label: '可自动发送', val: analytics.funnel.eligible_auto, cls: 'text-emerald-700' },
                      { label: '累计发出邮件', val: analytics.funnel.total_sent, cls: 'text-indigo-700' },
                      { label: '退信/无效', val: analytics.funnel.bounced_count, cls: 'text-red-600' },
                      { label: '客户回信数', val: analytics.funnel.replied_leads, cls: 'text-amber-700' },
                      { label: '整体回复率', val: `${analytics.funnel.reply_rate_pct}%`, cls: 'text-emerald-700' },
                    ].map((k) => (
                      <div key={k.label} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <div className="text-[11px] text-slate-500">{k.label}</div>
                        <div className={`text-xl font-extrabold mt-0.5 ${k.cls}`}>{k.val}</div>
                      </div>
                    ))}
                  </div>

                  {/* Country Breakdown */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                      按目标国家效果对比（西非邻国圈 &amp; 全球）
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-white text-slate-500 border-b border-slate-100">
                          <tr>
                            <th className="py-2 px-3">国家</th>
                            <th className="py-2 px-3">语种</th>
                            <th className="py-2 px-3 text-right">总线索</th>
                            <th className="py-2 px-3 text-right">有主邮箱</th>
                            <th className="py-2 px-3 text-right">可自动发</th>
                            <th className="py-2 px-3 text-right">已发信</th>
                            <th className="py-2 px-3 text-right">退信</th>
                            <th className="py-2 px-3 text-right">已回复</th>
                            <th className="py-2 px-3 text-right">回复率</th>
                            <th className="py-2 px-3 text-right">转 CRM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.by_country.map((c) => (
                            <tr key={c.country_code} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {c.country_name} ({c.country_code})
                              </td>
                              <td className="py-2 px-3">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    c.lang === 'fr' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  {c.lang === 'fr' ? '法语区' : '英语区'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono">{c.total_leads}</td>
                              <td className="py-2 px-3 text-right font-mono">{c.with_email}</td>
                              <td className="py-2 px-3 text-right font-mono text-emerald-700 font-semibold">{c.eligible_auto}</td>
                              <td className="py-2 px-3 text-right font-mono">{c.sent_emails}</td>
                              <td className="py-2 px-3 text-right font-mono text-red-600">{c.bounced}</td>
                              <td className="py-2 px-3 text-right font-mono text-amber-700 font-bold">{c.replied}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                                {c.reply_rate_pct}%
                              </td>
                              <td className="py-2 px-3 text-right font-mono">{c.in_crm}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Role Tag & Priority & Template Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                        按客户角色标签分析
                      </div>
                      <table className="w-full text-xs text-left">
                        <thead className="bg-white text-slate-500 border-b border-slate-100">
                          <tr>
                            <th className="py-2 px-3">角色标签</th>
                            <th className="py-2 px-3 text-right">总数</th>
                            <th className="py-2 px-3 text-right">有邮箱</th>
                            <th className="py-2 px-3 text-right">已发信</th>
                            <th className="py-2 px-3 text-right">已回复</th>
                            <th className="py-2 px-3 text-right">回复率</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.by_role.map((r) => (
                            <tr key={r.tag} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-semibold text-slate-800">{r.tag}</td>
                              <td className="py-2 px-3 text-right font-mono">{r.total}</td>
                              <td className="py-2 px-3 text-right font-mono">{r.with_email}</td>
                              <td className="py-2 px-3 text-right font-mono">{r.contacted}</td>
                              <td className="py-2 px-3 text-right font-mono text-amber-700 font-bold">{r.replied}</td>
                              <td className="py-2 px-3 text-right font-mono">{r.reply_rate_pct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                        按邮件模板转化对比
                      </div>
                      <table className="w-full text-xs text-left">
                        <thead className="bg-white text-slate-500 border-b border-slate-100">
                          <tr>
                            <th className="py-2 px-3">模板名称</th>
                            <th className="py-2 px-3">语种</th>
                            <th className="py-2 px-3 text-right">发出</th>
                            <th className="py-2 px-3 text-right">退信</th>
                            <th className="py-2 px-3 text-right">回信</th>
                            <th className="py-2 px-3 text-right">回复率</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.by_template.map((t) => (
                            <tr key={t.id} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-[200px]" title={t.name}>
                                {t.name}
                              </td>
                              <td className="py-2 px-3 uppercase text-[10px] font-bold text-slate-500">{t.lang || 'en'}</td>
                              <td className="py-2 px-3 text-right font-mono">{t.sent_cnt}</td>
                              <td className="py-2 px-3 text-right font-mono text-red-600">{t.bounce_cnt}</td>
                              <td className="py-2 px-3 text-right font-mono text-amber-700 font-bold">{t.reply_cnt}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                                {t.reply_rate_pct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Daily Trend */}
                  {analytics.daily_trend.length > 0 && (
                    <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-2">
                      <div className="text-xs font-bold text-slate-800">近 14 天发信与回信趋势</div>
                      <div className="flex flex-wrap gap-2">
                        {analytics.daily_trend.map((d) => (
                          <div key={d.day} className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                            <div className="font-mono font-bold text-slate-700">{d.day.slice(5)}</div>
                            <div className="text-blue-700">发 {d.sent} · 回 {d.replied}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
