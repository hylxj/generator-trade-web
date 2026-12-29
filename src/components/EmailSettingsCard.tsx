import React, { useEffect, useState } from 'react';
import {
  Mail,
  Save,
  CheckCircle2,
  Send,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Globe,
  HelpCircle,
  History,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { EmailConfig, EmailProvider, EmailSendLog } from '../types';

const SMTP_PRESETS = [
  { label: '阿里云企业邮', host: 'smtp.qiye.aliyun.com', port: 465, relay: false },
  { label: '腾讯企业邮', host: 'smtp.exmail.qq.com', port: 465, relay: false },
  { label: 'QQ 邮箱', host: 'smtp.qq.com', port: 465, relay: false },
  { label: '飞书企业邮', host: 'smtp.feishu.cn', port: 465, relay: false },
  { label: 'Outlook / 365', host: 'smtp.office365.com', port: 587, relay: true },
  { label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, relay: true },
];

export const EmailSettingsCard: React.FC = () => {
  const [cfg, setCfg] = useState<EmailConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<EmailSendLog[]>([]);

  // Form state
  const [enabled, setEnabled] = useState(true);
  const [provider, setProvider] = useState<EmailProvider>('gmail');
  const [fromName, setFromName] = useState('Leo | Dinggang Power');
  const [fromEmail, setFromEmail] = useState('dinggang4500@gmail.com');
  const [replyTo, setReplyTo] = useState('dinggang4500@gmail.com');
  const [bccSelf, setBccSelf] = useState(false);
  const [gmailUser, setGmailUser] = useState('dinggang4500@gmail.com');
  const [gmailAppPassword, setGmailAppPassword] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [brevoApiKey, setBrevoApiKey] = useState('');
  const [smtpHost, setSmtpHost] = useState('smtp.qiye.aliyun.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpUseRelay, setSmtpUseRelay] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(35);
  const [minIntervalSec, setMinIntervalSec] = useState(15);
  const [signatureText, setSignatureText] = useState('');
  const [testTo, setTestTo] = useState('dinggang4500@gmail.com');

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const syncFromConfig = (c: EmailConfig) => {
    setCfg(c);
    setEnabled(c.enabled);
    setProvider(c.provider || 'gmail');
    setFromName(c.from_name || 'Leo | Dinggang Power');
    setFromEmail(c.from_email || 'dinggang4500@gmail.com');
    setReplyTo(c.reply_to || c.gmail_user || 'dinggang4500@gmail.com');
    setBccSelf(Boolean(c.bcc_self));
    setGmailUser(c.gmail_user || 'dinggang4500@gmail.com');
    setSmtpHost(c.smtp_host || 'smtp.qiye.aliyun.com');
    setSmtpPort(c.smtp_port || 465);
    setSmtpUser(c.smtp_user || '');
    setSmtpUseRelay(Boolean(c.smtp_use_relay));
    setDailyLimit(c.daily_limit || 35);
    setMinIntervalSec(c.min_interval_sec ?? 15);
    setSignatureText(c.signature_text || '');
    setTestTo((prev) => prev || c.gmail_user || c.reply_to || 'dinggang4500@gmail.com');
  };

  const loadConfig = async () => {
    setLoading(true);
    try {
      const c = await api.getEmailConfig();
      syncFromConfig(c);
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || '读取邮件配置失败' });
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async () => {
    try {
      const res = await api.getEmailLogs({ limit: 20 });
      setLogs(res.items || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.updateEmailConfig({
        enabled,
        provider,
        from_name: fromName.trim(),
        from_email: provider === 'gmail' ? gmailUser.trim() : fromEmail.trim(),
        reply_to: replyTo.trim(),
        bcc_self: bccSelf,
        gmail_user: gmailUser.trim(),
        gmail_app_password: gmailAppPassword.trim() || undefined,
        resend_api_key: resendApiKey.trim() || undefined,
        brevo_api_key: brevoApiKey.trim() || undefined,
        smtp_host: smtpHost.trim(),
        smtp_port: smtpPort,
        smtp_user: smtpUser.trim(),
        smtp_pass: smtpPass.trim() || undefined,
        smtp_use_relay: smtpUseRelay,
        daily_limit: dailyLimit,
        min_interval_sec: minIntervalSec,
        signature_text: signatureText,
      });
      syncFromConfig(updated);
      setGmailAppPassword('');
      setResendApiKey('');
      setBrevoApiKey('');
      setSmtpPass('');
      setMsg({
        type: 'ok',
        text: updated.configured
          ? '邮件 API 发信配置已保存并就绪！现在可以在「海外找客」直接免客户端发送开发信。'
          : `配置已保存，但尚未就绪：${updated.unconfigured_reason}`,
      });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || '保存配置失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async (field: 'clear_gmail_password' | 'clear_resend_key' | 'clear_brevo_key' | 'clear_smtp_pass') => {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.updateEmailConfig({ [field]: true });
      syncFromConfig(updated);
      setMsg({ type: 'ok', text: '已清除已保存的旧密钥/密码' });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || '清除失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (verifyOnly = false) => {
    setTesting(true);
    setMsg(null);
    try {
      const res = await api.testEmailConfig({
        verify_only: verifyOnly,
        test_to: testTo.trim(),
        provider,
        from_name: fromName.trim(),
        from_email: provider === 'gmail' ? gmailUser.trim() : fromEmail.trim(),
        reply_to: replyTo.trim(),
        gmail_user: gmailUser.trim(),
        gmail_app_password: gmailAppPassword.trim() || undefined,
        resend_api_key: resendApiKey.trim() || undefined,
        brevo_api_key: brevoApiKey.trim() || undefined,
        smtp_host: smtpHost.trim(),
        smtp_port: smtpPort,
        smtp_user: smtpUser.trim(),
        smtp_pass: smtpPass.trim() || undefined,
        smtp_use_relay: smtpUseRelay,
      });
      setMsg({ type: 'ok', text: res.message });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || '测试失败，请检查账号密钥或网络' });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 text-xs text-slate-400">
        加载邮件 API 发信配置中...
      </div>
    );
  }

  return (
    <div id="email-api-settings" className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 mt-0.5">
            <Mail className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold text-slate-900 text-base">外贸开发信 API 直发配置（免本地邮箱客户端）</h2>
              {cfg?.configured ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" /> 已就绪 · {cfg.provider.toUpperCase()}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  <AlertCircle className="w-3 h-3" /> 待配置
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              配置后在「海外找客」可直接通过服务器发出开发信与报价附件，自动标为「已发开发信」并沉淀跟进日志。今日已发{' '}
              <strong className="text-slate-700">
                {cfg?.today_sent ?? 0} / {cfg?.daily_limit ?? dailyLimit}
              </strong>{' '}
              封。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowLogs((v) => !v);
              if (!showLogs) loadLogs();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            发信记录
          </button>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-blue-600"
            />
            启用系统直发
          </label>
        </div>
      </div>

      {/* Provider Switcher */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-700">选择发信通道（支持随时无缝切换）</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              id: 'gmail' as const,
              title: 'Gmail 直发（推荐·最快）',
              desc: '16 位应用专用密码 · 经海外节点中转，发件自动进你 Gmail 已发送箱',
              badge: '0 成本',
            },
            {
              id: 'resend' as const,
              title: 'Resend API（企业域名）',
              desc: '发件人可为 sales@dinggangpower.com，纯 HTTP API 国内直连',
              badge: '最专业',
            },
            {
              id: 'brevo' as const,
              title: 'Brevo API（免费 300/天）',
              desc: '欧洲老牌邮件 API，免费额度高，纯 HTTP API 国内直连',
              badge: '大额度',
            },
            {
              id: 'smtp' as const,
              title: '企业邮箱通用 SMTP',
              desc: '支持阿里云企业邮 / 腾讯企业邮 / Outlook / Zoho',
              badge: '通用',
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setProvider(opt.id);
                if (opt.id === 'resend' && fromEmail.endsWith('@gmail.com')) {
                  setFromEmail('sales@dinggangpower.com');
                  setBccSelf(true);
                } else if (opt.id === 'gmail') {
                  setFromEmail(gmailUser || 'dinggang4500@gmail.com');
                  setBccSelf(false);
                }
              }}
              className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                provider === opt.id
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-900">{opt.title}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold shrink-0">
                  {opt.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Channel Specific Form */}
      <form onSubmit={handleSave} className="space-y-4">
        {provider === 'gmail' && (
          <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                <Globe className="w-4 h-4 text-blue-600" />
                Gmail 加密通道（自动经你的海外独立站 {cfg?.relay_host || 'https://www.dinggangpower.com'} 安全中转直连 smtp.gmail.com:465）
              </div>
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {showGuide ? '收起获取教程' : '如何 30 秒获取 16 位应用专用密码？'}
              </button>
            </div>

            {showGuide && (
              <div className="rounded-lg bg-white border border-blue-200 p-3 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                <div className="font-bold text-slate-900">3 步获取 Google 应用专用密码（App Password，永不过期，比 OAuth 稳 10 倍）：</div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    先确认你的 Gmail 已开启「两步验证 (2-Step Verification)」：
                    <a
                      href="https://myaccount.google.com/signinoptions/two-step-verification"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 underline inline-flex items-center gap-0.5 ml-1"
                    >
                      打开 Google 两步验证设置 <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                  <li>
                    然后打开 Google 应用专用密码页面：
                    <a
                      href="https://myaccount.google.com/apppasswords"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 underline inline-flex items-center gap-0.5 ml-1 font-semibold"
                    >
                      myaccount.google.com/apppasswords <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                  <li>
                    应用名称随便填（例如 <code className="px-1 bg-slate-100 rounded">Dinggang ERP</code>），点「创建」后复制弹出的{' '}
                    <strong>16 位字母密码</strong>（带空格也没关系，系统会自动去空格），粘贴到下面输入框即可！
                  </li>
                </ol>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gmail 邮箱账号</label>
                <input
                  type="email"
                  required
                  value={gmailUser}
                  onChange={(e) => setGmailUser(e.target.value)}
                  placeholder="dinggang4500@gmail.com"
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">16 位 Google 应用专用密码 (App Password)</label>
                  {cfg?.has_gmail_password && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                      已保存 ({cfg.masked_gmail_password})
                      <button
                        type="button"
                        onClick={() => handleClearSecret('clear_gmail_password')}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        title="清除已保存密码"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={gmailAppPassword}
                  onChange={(e) => setGmailAppPassword(e.target.value)}
                  placeholder={cfg?.has_gmail_password ? '留空表示保持已保存密码不变，输入新密码可覆盖' : '粘贴 16 位应用专用密码（如 xxxx xxxx xxxx xxxx）'}
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {provider === 'resend' && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
            <div className="text-xs text-indigo-900 leading-relaxed">
              <strong>Resend 纯 HTTP API（国内服务器直连，免费 3,000 封/月）：</strong>在{' '}
              <a href="https://resend.com/domains" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-blue-700">
                resend.com
              </a>{' '}
              验证你的独立站域名 <code className="px-1 bg-white rounded border border-indigo-200">dinggangpower.com</code>（添加 SPF/DKIM DNS 记录）后，即可用{' '}
              <code className="px-1 bg-white rounded border border-indigo-200">sales@dinggangpower.com</code> 发信，客户回复自动进入下方 Reply-To 邮箱。
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Resend API Key</label>
                  {cfg?.has_resend_key && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                      已保存 ({cfg.masked_resend_key})
                      <button
                        type="button"
                        onClick={() => handleClearSecret('clear_resend_key')}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={resendApiKey}
                  onChange={(e) => setResendApiKey(e.target.value)}
                  placeholder={cfg?.has_resend_key ? '留空保持不变，输入新 Key 可覆盖' : 're_xxxxxxxxxxxxxxxxxxxx'}
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">发件人邮箱 (需已验证域名)</label>
                <input
                  type="email"
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  placeholder="sales@dinggangpower.com"
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {provider === 'brevo' && (
          <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-4 space-y-3">
            <div className="text-xs text-teal-900">
              <strong>Brevo 邮件 API（国内直连，免费 300 封/天）：</strong>在{' '}
              <a href="https://app.brevo.com/settings/keys/api" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-blue-700">
                Brevo 后台
              </a>{' '}
              创建 v3 API Key 并认证发件邮箱即可。
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Brevo API Key (xkeysib-...)</label>
                  {cfg?.has_brevo_key && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                      已保存 ({cfg.masked_brevo_key})
                      <button
                        type="button"
                        onClick={() => handleClearSecret('clear_brevo_key')}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={brevoApiKey}
                  onChange={(e) => setBrevoApiKey(e.target.value)}
                  placeholder={cfg?.has_brevo_key ? '留空保持不变' : 'xkeysib-...'}
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">发件人邮箱</label>
                <input
                  type="email"
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  placeholder="sales@dinggangpower.com"
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {provider === 'smtp' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-medium">常用预设：</span>
              {SMTP_PRESETS.map((p) => (
                <button
                  key={p.host}
                  type="button"
                  onClick={() => {
                    setSmtpHost(p.host);
                    setSmtpPort(p.port);
                    setSmtpUseRelay(p.relay);
                  }}
                  className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                    smtpHost === p.host ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">SMTP 服务器</label>
                <input
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.qiye.aliyun.com"
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">安全端口</label>
                <select
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                >
                  <option value={465}>465 (SSL)</option>
                  <option value={587}>587 (STARTTLS)</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smtpUseRelay}
                    onChange={(e) => setSmtpUseRelay(e.target.checked)}
                    className="accent-blue-600"
                  />
                  经海外节点中转
                </label>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">邮箱登录账号</label>
                <input
                  value={smtpUser}
                  onChange={(e) => {
                    setSmtpUser(e.target.value);
                    if (!fromEmail || fromEmail.endsWith('@gmail.com')) setFromEmail(e.target.value);
                  }}
                  placeholder="sales@dinggangpower.com"
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">SMTP 密码 / 授权码</label>
                  {cfg?.has_smtp_pass && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                      已保存 ({cfg.masked_smtp_pass})
                      <button
                        type="button"
                        onClick={() => handleClearSecret('clear_smtp_pass')}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={cfg?.has_smtp_pass ? '留空保持不变' : '填写客户端授权码'}
                  className="w-full border border-slate-200 bg-white rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* Shared Sender Profile & Anti-Ban Limits */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">发件人显示名 (From Name)</label>
            <input
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="Leo | Dinggang Power"
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">客户回信接收邮箱 (Reply-To)</label>
            <input
              type="email"
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
              placeholder="dinggang4500@gmail.com"
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">每日安全发信上限（防封）</label>
            <input
              type="number"
              min={5}
              max={300}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">连发最小间隔（秒）</label>
            <input
              type="number"
              min={0}
              max={300}
              value={minIntervalSec}
              onChange={(e) => setMinIntervalSec(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        {provider !== 'gmail' && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={bccSelf}
              onChange={(e) => setBccSelf(e.target.checked)}
              className="accent-blue-600"
            />
            发信时自动密送 (BCC) 一份给 Reply-To 邮箱，方便在 Gmail 里同步留底
          </label>
        )}

        {/* Test & Save Action Bar */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="输入测试收件邮箱（默认发给自己）"
              className="flex-1 min-w-[190px] max-w-xs border border-slate-200 bg-white rounded-lg px-3 py-1.5 text-xs font-mono"
            />
            <button
              type="button"
              disabled={testing}
              onClick={() => handleTest(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {testing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-blue-600" />}
              {testing ? '测试发送中...' : '发送测试邮件'}
            </button>
            {(provider === 'gmail' || provider === 'smtp') && (
              <button
                type="button"
                disabled={testing}
                onClick={() => handleTest(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-medium disabled:opacity-50 cursor-pointer"
                title="只验证账号密码能否登录，不发测试信"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                仅测登录
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? '保存中...' : '保存邮件 API 配置'}
          </button>
        </div>

        {msg && (
          <div
            className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border flex items-start gap-2 ${
              msg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {msg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{msg.text}</span>
          </div>
        )}
      </form>

      {/* Collapsible recent email logs */}
      {showLogs && (
        <div className="border-t border-slate-100 pt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">最近 20 条系统发信日志</span>
            <button
              type="button"
              onClick={loadLogs}
              className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> 刷新
            </button>
          </div>
          {logs.length === 0 ? (
            <div className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-lg">暂无系统直发记录</div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs max-h-64 overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="px-3 py-2 flex items-start justify-between gap-3 bg-white">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          l.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {l.status === 'sent' ? '已发出' : '失败'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono uppercase">
                        {l.provider}
                      </span>
                      <span className="font-semibold text-slate-800 truncate">{l.to_emails}</span>
                      {l.lead_company && <span className="text-slate-400">({l.lead_company})</span>}
                    </div>
                    <div className="text-slate-600 truncate">{l.subject}</div>
                    {l.error_message && <div className="text-red-600 text-[11px]">{l.error_message}</div>}
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0 font-mono">{l.created_at}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
