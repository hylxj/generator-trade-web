import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Save,
  Trash2,
  Star,
  FileText,
  Send,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
  Eye,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import type { EmailConfig, EmailTemplate, LeadCountryPreset, LeadProspect, Product } from '../types';

export const EMAIL_TEMPLATE_VARS = [
  { key: '{{company}}', label: '客户公司名' },
  { key: '{{city}}', label: '客户城市' },
  { key: '{{country}}', label: '国家英文名' },
  { key: '{{port}}', label: '海运目的港' },
  { key: '{{brands_note}}', label: '智能品牌衔接语' },
  { key: '{{brands}}', label: '识别主营品牌' },
  { key: '{{price_lines}}', label: '主流参考报价行' },
];

const CATEGORY_OPTIONS = [
  { value: 'intro', label: '公司介绍信' },
  { value: 'price_compare', label: '报价对比' },
  { value: 'followup', label: '二次跟进' },
  { value: 'other', label: '其他模板' },
];

export function renderEmailTemplate(
  tpl: Pick<EmailTemplate, 'subject' | 'body'>,
  lead: Partial<LeadProspect> | null,
  preset: LeadCountryPreset | undefined,
  catalogProducts: Product[]
): { subject: string; body: string } {
  const company = lead?.company_name?.trim() || 'Sample Power Equipment Ltd.';
  const countryEn = preset?.name_en || lead?.country_name || 'Ghana';
  const city = lead?.city?.trim() || countryEn;
  const port = preset?.port_of_discharge || `main port in ${countryEn}`;
  const brandsArr = String(lead?.brands_detected || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const brandsText = brandsArr.length > 0 ? brandsArr.slice(0, 3).join(' / ') : 'diesel generator';
  const brandsNote =
    brandsArr.length > 0 ? `, and noticed your focus on ${brandsArr.slice(0, 3).join(' / ')} equipment` : '';
  const brandsNoteFr =
    brandsArr.length > 0 ? `, notamment votre activité autour des équipements ${brandsArr.slice(0, 3).join(' / ')}` : '';

  const preferredSkus = ['CUM-50KW-FP', 'CUM-100KW', 'CUM-200KW', 'PK-100KW', 'WC-100KW', 'YC-100KW'];
  const picks: Product[] = [];
  for (const sku of preferredSkus) {
    const hit = catalogProducts.find((p) => p.sku === sku && Number(p.unit_price) > 0);
    if (hit && picks.length < 4) picks.push(hit);
  }
  if (picks.length < 3) {
    for (const p of catalogProducts) {
      if (Number(p.unit_price) > 0 && p.category !== 'Portable Series' && !picks.some((x) => x.id === p.id)) {
        picks.push(p);
        if (picks.length >= 4) break;
      }
    }
  }

  const priceLines =
    picks.length > 0
      ? picks
          .map(
            (p) =>
              `- ${p.power_kw || p.power_kva} (${p.sku} · ${p.engine_brand || p.category}): FOB China reference USD ${Math.round(
                Number(p.unit_price)
              ).toLocaleString()}`
          )
          .join('\n')
      : `- 50kVA / 40kW Weichai Silent Set: factory wholesale quote on request\n- 100kVA / 80kW Cummins Silent Set: factory wholesale quote on request\n- 250kVA / 200kW Perkins / Cummins Set: factory wholesale quote on request`;

  const replaceVars = (raw: string) =>
    String(raw || '')
      .replace(/\{\{\s*company\s*\}\}/gi, company)
      .replace(/\{\{\s*city\s*\}\}/gi, city)
      .replace(/\{\{\s*country\s*\}\}/gi, countryEn)
      .replace(/\{\{\s*port\s*\}\}/gi, port)
      .replace(/\{\{\s*brands_note_fr\s*\}\}/gi, brandsNoteFr)
      .replace(/\{\{\s*brands_note\s*\}\}/gi, brandsNote)
      .replace(/\{\{\s*brands\s*\}\}/gi, brandsText)
      .replace(/\{\{\s*price_lines\s*\}\}/gi, priceLines);

  return {
    subject: replaceVars(tpl.subject),
    body: replaceVars(tpl.body),
  };
}

// ------------------------------------------------------------------
// 1. 介绍信 / 邮件模板维护弹窗（可新建、编辑、设默认、实时预览、测试发给自己）
// ------------------------------------------------------------------
interface TemplateManagerProps {
  open: boolean;
  onClose: () => void;
  templates: EmailTemplate[];
  onTemplatesChange: (items: EmailTemplate[]) => void;
  sampleLeads: LeadProspect[];
  presets: LeadCountryPreset[];
  catalogProducts: Product[];
  emailCfg: EmailConfig | null;
  onToast: (text: string, type?: 'ok' | 'err') => void;
}

export const EmailTemplateManagerModal: React.FC<TemplateManagerProps> = ({
  open,
  onClose,
  templates,
  onTemplatesChange,
  sampleLeads,
  presets,
  catalogProducts,
  emailCfg,
  onToast,
}) => {
  const [selectedId, setSelectedId] = useState<number | 'new'>('new');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('intro');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingSelf, setTestingSelf] = useState(false);
  const [previewLeadId, setPreviewLeadId] = useState<number | 'sample'>('sample');
  const [showPreview, setShowPreview] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const loadIntoForm = (t: EmailTemplate | null) => {
    setErrMsg('');
    if (!t) {
      setSelectedId('new');
      setName('');
      setCategory('intro');
      setSubject('Factory-direct diesel generator supply for {{company}} ({{country}})');
      setBody('');
      setIsDefault(false);
      return;
    }
    setSelectedId(t.id);
    setName(t.name);
    setCategory(t.category || 'intro');
    setSubject(t.subject);
    setBody(t.body);
    setIsDefault(Boolean(t.is_default));
  };

  useEffect(() => {
    if (!open) return;
    const def = templates.find((t) => t.is_default) || templates[0] || null;
    loadIntoForm(def);
    if (sampleLeads.length > 0) {
      setPreviewLeadId(sampleLeads[0].id);
    } else {
      setPreviewLeadId('sample');
    }
  }, [open, templates.length]);

  const previewLead = useMemo<Partial<LeadProspect>>(() => {
    if (previewLeadId !== 'sample') {
      const found = sampleLeads.find((l) => l.id === previewLeadId);
      if (found) return found;
    }
    return {
      company_name: 'Accra Power Machinery Ltd.',
      city: 'Accra',
      country_code: 'GH',
      country_name: 'Ghana',
      brands_detected: 'Cummins, Perkins',
    };
  }, [previewLeadId, sampleLeads]);

  const previewPreset = useMemo(
    () => presets.find((p) => p.code === previewLead.country_code) || presets[0],
    [presets, previewLead.country_code]
  );

  const renderedPreview = useMemo(
    () => renderEmailTemplate({ subject, body }, previewLead, previewPreset, catalogProducts),
    [subject, body, previewLead, previewPreset, catalogProducts]
  );

  if (!open) return null;

  const insertVar = (token: string, target: 'subject' | 'body') => {
    if (target === 'subject') setSubject((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
    else setBody((prev) => `${prev}${token}`);
  };

  const handleSave = async () => {
    if (!name.trim() || !subject.trim() || !body.trim()) {
      setErrMsg('模板名称、邮件主题和正文都不能为空');
      return;
    }
    setSaving(true);
    setErrMsg('');
    try {
      if (selectedId === 'new') {
        const res = await api.createEmailTemplate({
          name: name.trim(),
          category,
          subject: subject.trim(),
          body: body.trim(),
          is_default: isDefault,
        });
        onTemplatesChange(res.items);
        loadIntoForm(res.item);
        onToast(`已新建模板「${res.item.name}」`);
      } else {
        const res = await api.updateEmailTemplate(selectedId, {
          name: name.trim(),
          category,
          subject: subject.trim(),
          body: body.trim(),
          is_default: isDefault,
        });
        onTemplatesChange(res.items);
        loadIntoForm(res.item);
        onToast(`已保存模板「${res.item.name}」`);
      }
    } catch (e: any) {
      setErrMsg(e?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (selectedId === 'new') return;
    if (!window.confirm(`确认删除模板「${name}」吗？`)) return;
    setSaving(true);
    setErrMsg('');
    try {
      const res = await api.deleteEmailTemplate(selectedId);
      onTemplatesChange(res.items);
      loadIntoForm(res.items[0] || null);
      onToast('模板已删除');
    } catch (e: any) {
      setErrMsg(e?.message || '删除失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestToSelf = async () => {
    const selfEmail = emailCfg?.from_email || emailCfg?.gmail_user || emailCfg?.reply_to;
    if (!emailCfg?.configured || !selfEmail) {
      setErrMsg('请先在「公司与系统设置」里保存发信邮箱配置后再测试');
      return;
    }
    setTestingSelf(true);
    setErrMsg('');
    try {
      await api.sendDirectEmail({
        to: [selfEmail],
        subject: `[模板预览测试] ${renderedPreview.subject}`,
        body: renderedPreview.body,
        force_resend: true,
      });
      onToast(`已将当前介绍信预览发往你自己的邮箱 ${selfEmail}，请到收件箱查看实际排版效果！`);
    } catch (e: any) {
      setErrMsg(e?.message || '发送测试预览失败');
    } finally {
      setTestingSelf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              公司介绍信 / 开发信邮件模板维护
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              维护好专属介绍信模板并设为「默认」，后续单发或批量自动发送时自动代入每家客户的公司名、城市、国家与目的港。
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 min-h-0">
          {/* Left Template List */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 p-3.5 bg-slate-50/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">已保存模板 ({templates.length})</span>
              <button
                type="button"
                onClick={() => loadIntoForm(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 新建模板
              </button>
            </div>
            <div className="space-y-1.5">
              {templates.map((t) => {
                const active = selectedId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => loadIntoForm(t)}
                    className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 truncate">{t.name}</span>
                      {t.is_default && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                          <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> 默认
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-1">{t.subject}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Editor + Live Preview */}
          <div className="md:col-span-8 p-4 space-y-3 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    !showPreview ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  编辑模板内容
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    showPreview ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> 客户视角实时预览
                </button>
              </div>
              <button
                type="button"
                disabled={testingSelf || !subject.trim() || !body.trim()}
                onClick={handleSendTestToSelf}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                title="只发到你自己的邮箱看实际效果，绝不会发给客户"
              >
                {testingSelf ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                先发一封给自己看效果
              </button>
            </div>

            {!showPreview ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">模板名称</label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="例：公司正式英文介绍信（经销商通用）"
                      className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">用途分类</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Clickable Dynamic Variables */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-600">
                    动态变量（发给不同客户时自动替换为对方信息 · 点一下插入正文）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EMAIL_TEMPLATE_VARS.map((v) => (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => insertVar(v.key, 'body')}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 text-[11px] font-mono text-slate-700 cursor-pointer"
                        title={`点击插入到正文：${v.label}`}
                      >
                        {v.key} <span className="font-sans text-slate-400">{v.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">邮件主题 (Subject)</label>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="支持 {{company}}、{{country}}、{{port}}"
                    className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">介绍信正文 (Body)</label>
                  <textarea
                    rows={13}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="输入您的公司英文介绍信内容..."
                    className="w-full border border-slate-200 rounded-xl p-3 text-xs leading-relaxed font-sans"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="accent-blue-600"
                  />
                  设为默认发信模板（以后给搜索到的客户发邮件时自动套用本介绍信）
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-600 font-semibold">代入真实线索预览：</span>
                  <select
                    value={String(previewLeadId)}
                    onChange={(e) => setPreviewLeadId(e.target.value === 'sample' ? 'sample' : Number(e.target.value))}
                    className="border border-slate-200 rounded-lg px-2.5 py-1 text-xs bg-white max-w-sm"
                  >
                    <option value="sample">示例客户：Accra Power Machinery Ltd. (Ghana · Tema)</option>
                    {sampleLeads.slice(0, 30).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.company_name} ({l.country_name}
                        {l.city ? ` · ${l.city}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                  <div className="text-xs text-slate-500">
                    <strong>主题：</strong>
                    <span className="text-slate-900 font-semibold">{renderedPreview.subject}</span>
                  </div>
                  <hr className="border-slate-200" />
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                    {renderedPreview.body}
                  </pre>
                </div>
              </div>
            )}

            {errMsg && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {errMsg}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            {selectedId !== 'new' && templates.length > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> 删除当前模板
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              关闭
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? '保存中...' : selectedId === 'new' ? '创建并保存模板' : '保存修改'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------
// 2. 勾选线索「批量按安全间隔自动发送介绍信」弹窗（先预览确认，随时可暂停/终止）
// ------------------------------------------------------------------
interface BatchEmailProps {
  open: boolean;
  onClose: () => void;
  leads: LeadProspect[];
  templates: EmailTemplate[];
  presets: LeadCountryPreset[];
  catalogProducts: Product[];
  emailCfg: EmailConfig | null;
  onLeadSent: (leadId: number) => void;
  onReloadEmailConfig: () => void;
  onOpenTemplateManager: () => void;
  onToast: (text: string, type?: 'ok' | 'err') => void;
}

type QueueItemState = {
  lead: LeadProspect;
  email: string;
  subject: string;
  body: string;
  status: 'pending' | 'sending' | 'sent' | 'skipped' | 'failed';
  message?: string;
};

export const BatchAutoEmailModal: React.FC<BatchEmailProps> = ({
  open,
  onClose,
  leads,
  templates,
  presets,
  catalogProducts,
  emailCfg,
  onLeadSent,
  onReloadEmailConfig,
  onOpenTemplateManager,
  onToast,
}) => {
  const [templateId, setTemplateId] = useState<number>(0);
  const [skipContacted, setSkipContacted] = useState(true);
  const [intervalSec, setIntervalSec] = useState(18);
  const [attachments, setAttachments] = useState<
    { filename: string; mime_type: string; size: number; content_base64: string }[]
  >([]);
  const [queue, setQueue] = useState<QueueItemState[]>([]);
  const [expandedLeadId, setExpandedLeadId] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [errMsg, setErrMsg] = useState('');
  const stopRef = useRef(false);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === templateId) || templates.find((t) => t.is_default) || templates[0] || null,
    [templates, templateId]
  );

  useEffect(() => {
    if (!open) return;
    stopRef.current = true;
    setRunning(false);
    setCountdown(0);
    setErrMsg('');
    setExpandedLeadId(null);
    const def = templates.find((t) => t.is_default) || templates[0];
    if (def) setTemplateId(def.id);
    setIntervalSec(Math.max(15, Number(emailCfg?.min_interval_sec || 15) + 2));
  }, [open]);

  // Rebuild preview queue whenever template or skipContacted changes (when not running)
  useEffect(() => {
    if (!open || running || !activeTemplate) return;
    const rows: QueueItemState[] = [];
    for (const lead of leads) {
      const emails = String(lead.emails || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.includes('@'));
      if (emails.length === 0 && !lead.primary_email) continue;
      if (skipContacted && lead.outreach_status && lead.outreach_status !== 'new') continue;
      const preset = presets.find((p) => p.code === lead.country_code);
      const rendered = renderEmailTemplate(activeTemplate, lead, preset, catalogProducts);
      rows.push({
        lead,
        email: lead.primary_email || emails[0],
        subject: rendered.subject,
        body: rendered.body,
        status: 'pending',
      });
    }
    setQueue(rows);
  }, [open, leads, activeTemplate, skipContacted, presets, catalogProducts, running]);

  if (!open) return null;

  const handleAttach = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const files = Array.from(fileList);
    if (attachments.length + files.length > 3) {
      setErrMsg('最多附带 3 个统一附件（如公司画册 PDF）');
      return;
    }
    let total = attachments.reduce((a, f) => a + f.size, 0);
    const next = [...attachments];
    for (const f of files) {
      if (total + f.size > 10 * 1024 * 1024) {
        setErrMsg('附件总大小不能超过 10MB');
        return;
      }
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('读取附件失败'));
        reader.readAsDataURL(f);
      });
      total += f.size;
      next.push({ filename: f.name, mime_type: f.type || 'application/octet-stream', size: f.size, content_base64: b64 });
    }
    setAttachments(next);
    setErrMsg('');
  };

  const startBatchSend = async () => {
    if (!emailCfg?.configured) {
      setErrMsg('发信邮箱尚未配置就绪，请先到「公司与系统设置」配置并测试通过');
      return;
    }
    const pendingIndices = queue
      .map((q, idx) => (q.status === 'pending' ? idx : -1))
      .filter((idx) => idx >= 0);
    if (pendingIndices.length === 0) {
      setErrMsg('当前队列没有待发送客户');
      return;
    }

    stopRef.current = false;
    setRunning(true);
    setErrMsg('');
    let sentOk = 0;

    for (let k = 0; k < pendingIndices.length; k++) {
      if (stopRef.current) break;
      const idx = pendingIndices[k];
      const item = queue[idx];

      setQueue((prev) => prev.map((r, i) => (i === idx ? { ...r, status: 'sending', message: '发送中...' } : r)));

      try {
        await api.sendDirectEmail({
          to: [item.email],
          subject: item.subject,
          body: item.body,
          lead_id: item.lead.id,
          template_id: activeTemplate?.id,
          send_mode: 'batch',
          force_resend: false,
          attachments: attachments.map((a) => ({
            filename: a.filename,
            mime_type: a.mime_type,
            content_base64: a.content_base64,
          })),
        });
        sentOk += 1;
        onLeadSent(item.lead.id);
        onReloadEmailConfig();
        setQueue((prev) => prev.map((r, i) => (i === idx ? { ...r, status: 'sent', message: '发送成功' } : r)));
      } catch (err: any) {
        const isDup = err?.code === 'DUPLICATE_RECENT';
        setQueue((prev) =>
          prev.map((r, i) =>
            i === idx
              ? {
                  ...r,
                  status: isDup ? 'skipped' : 'failed',
                  message: err?.message || '发送失败',
                }
              : r
          )
        );
        // Stop automatically if daily quota reached
        if (String(err?.message || '').includes('上限')) {
          setErrMsg(err.message);
          break;
        }
      }

      // Safe anti-ban countdown between emails
      if (k < pendingIndices.length - 1 && !stopRef.current) {
        const waitSec = Math.max(15, intervalSec);
        for (let s = waitSec; s > 0; s--) {
          if (stopRef.current) break;
          setCountdown(s);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdown(0);
      }
    }

    setRunning(false);
    setCountdown(0);
    if (sentOk > 0) {
      onToast(`本轮批量自动发送完成：成功发出 ${sentOk} 封介绍信！`);
    }
  };

  const stopBatchSend = () => {
    stopRef.current = true;
    setCountdown(0);
  };

  const sentCount = queue.filter((q) => q.status === 'sent').length;
  const skippedCount = queue.filter((q) => q.status === 'skipped').length;
  const failedCount = queue.filter((q) => q.status === 'failed').length;
  const pendingCount = queue.filter((q) => q.status === 'pending').length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              套用介绍信模板 · 安全限速批量自动发送
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              自动为每家客户代入公司名、城市与目的港，按防封间隔逐封发出；可先展开预览每封内容，运行中随时暂停。
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Bar */}
        <div className="p-4 border-b border-slate-100 space-y-3 bg-white">
          {emailCfg?.configured ? (
            <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                发件通道：<strong className="font-mono uppercase">{emailCfg.provider}</strong>（{emailCfg.from_email}）
              </span>
              <span>
                今日剩余安全额度：<strong>{Math.max(0, emailCfg.remaining_today)}</strong> / {emailCfg.daily_limit} 封
              </span>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              ⚠️ 发信邮箱尚未就绪，请先在「公司与系统设置」配置好发信通道后再使用批量发送。
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600">选择介绍信模板</label>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    onClose();
                    onOpenTemplateManager();
                  }}
                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                >
                  修改模板内容 →
                </button>
              </div>
              <select
                disabled={running}
                value={activeTemplate?.id || ''}
                onChange={(e) => setTemplateId(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.is_default ? '★ ' : ''}
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">防封发送间隔（秒/封）</label>
              <input
                type="number"
                disabled={running}
                min={15}
                max={120}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Math.max(15, Number(e.target.value) || 15))}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">统一附件（选填 · 如画册 PDF）</label>
              <label className="inline-flex items-center justify-center gap-1.5 w-full border border-dashed border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                上传统一附件 ({attachments.length}/3)
                <input
                  type="file"
                  multiple
                  disabled={running}
                  className="hidden"
                  onChange={(e) => {
                    handleAttach(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={running}
                checked={skipContacted}
                onChange={(e) => setSkipContacted(e.target.checked)}
                className="accent-blue-600"
              />
              自动跳过已联系 / 已发过开发信的客户（仅发「待联系」新线索，推荐防重复打扰）
            </label>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {attachments.map((a, i) => (
                  <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px]">
                    📎 {a.filename}
                    {!running && (
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Queue Preview List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50/40">
          {queue.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              勾选的线索中没有可发送的公开邮箱（或均已联系过，可取消勾选上方「仅发待联系」）。
            </div>
          ) : (
            queue.map((item) => {
              const isOpen = expandedLeadId === item.lead.id;
              return (
                <div key={item.lead.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-slate-900">{item.lead.company_name}</span>
                        <span className="font-mono text-[11px] text-blue-700">{item.email}</span>
                        <span className="text-[10px] text-slate-400">
                          {item.lead.country_name}
                          {item.lead.city ? ` · ${item.lead.city}` : ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">主题：{item.subject}</div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.status === 'sent'
                            ? 'bg-emerald-100 text-emerald-700'
                            : item.status === 'sending'
                            ? 'bg-blue-100 text-blue-700'
                            : item.status === 'skipped'
                            ? 'bg-amber-100 text-amber-800'
                            : item.status === 'failed'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.status === 'sent'
                          ? '✓ 已发出'
                          : item.status === 'sending'
                          ? '发送中...'
                          : item.status === 'skipped'
                          ? '已跳过'
                          : item.status === 'failed'
                          ? '失败'
                          : '待发送'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedLeadId(isOpen ? null : item.lead.id)}
                        className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                      >
                        {isOpen ? '收起预览' : '预览正文'}
                      </button>
                    </div>
                  </div>
                  {item.message && item.status !== 'pending' && (
                    <div className={`text-[11px] ${item.status === 'failed' ? 'text-red-600' : 'text-slate-500'}`}>
                      {item.message}
                    </div>
                  )}
                  {isOpen && (
                    <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-100 max-h-56 overflow-y-auto">
                      {item.body}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 space-y-0.5">
            <div>
              待发 <strong>{pendingCount}</strong> · 成功 <strong className="text-emerald-700">{sentCount}</strong> · 跳过{' '}
              <strong className="text-amber-700">{skippedCount}</strong> · 失败{' '}
              <strong className="text-red-600">{failedCount}</strong>
              {countdown > 0 && (
                <span className="ml-2 text-blue-700 font-semibold">· 防封冷却倒计时 {countdown}s...</span>
              )}
            </div>
            {errMsg && <div className="text-red-600 text-[11px]">{errMsg}</div>}
          </div>

          <div className="flex items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={stopBatchSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" /> 停止队列
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  关闭
                </button>
                <button
                  type="button"
                  disabled={pendingCount === 0 || !emailCfg?.configured}
                  onClick={startBatchSend}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  开始按间隔自动发送 ({pendingCount} 封)
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
