import React, { useEffect, useMemo, useState } from 'react';
import {
  Radar,
  Search,
  KeyRound,
  Download,
  Globe,
  MessageCircle,
  Mail,
  UserPlus,
  CheckCircle2,
  RefreshCw,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  Link2,
  X,
  Star,
  MapPin,
  ShieldAlert,
  Pencil,
  Table2,
  Send,
  Paperclip,
  History,
  AlertCircle,
  Settings as SettingsIcon,
  FileText,
  Clock,
  Inbox,
  BarChart3,
  Tag,
  Ban,
} from 'lucide-react';
import { api } from '../api';
import type { EmailConfig, EmailSendLog, EmailTemplate, LeadCountryPreset, LeadProspect, LeadSearchLog, Product } from '../types';
import {
  BatchAutoEmailModal,
  EmailTemplateManagerModal,
  renderEmailTemplate,
} from './EmailTemplatesAndBatchModal';
import { EmailAutomationHub, type AutomationHubTab } from './EmailAutomationHub';

interface Props {
  isAdmin: boolean;
  onGoExcelQuote?: () => void;
  onGoCustomers?: () => void;
  onGoSettings?: () => void;
}

const OUTREACH_STATUS_OPTIONS = [
  { value: 'new', label: '待联系', badge: 'bg-slate-100 text-slate-700' },
  { value: 'contacted', label: '已发开发信', badge: 'bg-blue-100 text-blue-700' },
  { value: 'replied', label: '已回复', badge: 'bg-amber-100 text-amber-800' },
  { value: 'qualified', label: '意向报价中', badge: 'bg-emerald-100 text-emerald-700' },
  { value: 'ignored', label: '已忽略', badge: 'bg-slate-100 text-slate-400' },
];

function cleanWaDigits(raw?: string): string {
  return String(raw || '').replace(/\D/g, '');
}

function buildOutreachTemplates(
  lead: LeadProspect,
  preset: LeadCountryPreset | undefined,
  sampleProducts: Product[]
): {
  waShort: string;
  waPriceCompare: string;
  emailSubject: string;
  emailBody: string;
} {
  const company = lead.company_name || 'your team';
  const countryEn = preset?.name_en || lead.country_name || 'your country';
  const port = preset?.port_of_discharge || `main port in ${countryEn}`;
  const brandsList = String(lead.brands_detected || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const brandHook = brandsList.length
    ? `I noticed ${company} supplies ${brandsList.slice(0, 3).join(' / ')} generators in ${lead.city || countryEn}.`
    : `I saw ${company} is an active power generator supplier in ${lead.city || countryEn}.`;

  // Pick 4 representative USD benchmark models from live ERP catalog
  const preferredSkus = ['CUM-50KW-FP', 'CUM-100KW', 'CUM-200KW', 'PK-100KW', 'WC-100KW', 'YC-100KW'];
  const picks: Product[] = [];
  for (const sku of preferredSkus) {
    const hit = sampleProducts.find((p) => p.sku === sku && Number(p.unit_price) > 0);
    if (hit && picks.length < 4) picks.push(hit);
  }
  if (picks.length < 3) {
    for (const p of sampleProducts) {
      if (Number(p.unit_price) > 0 && p.category !== 'Portable Series' && !picks.some((x) => x.id === p.id)) {
        picks.push(p);
        if (picks.length >= 4) break;
      }
    }
  }
  const priceLines = picks.length
    ? picks
        .map(
          (p) =>
            `• ${p.power_kw || p.power_kva} (${p.sku} · ${p.engine_brand || p.category}): ~$${Number(p.unit_price).toLocaleString()} (Open-frame China factory ref.)`
        )
        .join('\n')
    : '• 50kW / 100kW / 200kW / 500kW Cummins, Perkins, Weichai & Yuchai sets (Open & 68–75dBA Silent Canopy)';

  const waShort = `Hello ${company} team,

${brandHook}

We are DINGGANG Power — a direct diesel generator manufacturer in China (20kW–2000kW: Cummins, Perkins, Weichai, Yuchai & Shangchai, 100% pure copper brushless alternators, 50Hz 400/230V open or silent canopy).

Many distributors in ${countryEn} use us as a direct factory backup source to improve dealer margins on 30kVA–625kVA projects.

May I send our latest dealer wholesale price list (FOB China / CIF ${port}) so you can compare side-by-side with your current supplier?

Catalog: https://www.dinggangpower.com
Best regards,
DINGGANG Power Export Desk`;

  const waPriceCompare = `Hello ${company} team,

${brandHook}

We are DINGGANG Power (China source factory for Cummins, Perkins, Weichai, Yuchai & Shangchai diesel generators, 50Hz 400/230V). For quick dealer price comparison, here are a few factory reference prices:

${priceLines}
(Optional 1.5mm weatherproof silent canopy, ATS auto-start & 50°C tropical radiator available; full load-bank test video before shipment.)

Which kVA range sells fastest for you in ${lead.city || countryEn}? I can send a tailored FOB / CIF ${port} multi-brand comparison Excel right away.

Website: https://www.dinggangpower.com`;

  const emailSubject = `China Factory Dealer Price Comparison — Cummins / Perkins / Weichai Diesel Generators (${port})`;
  const emailBody = `Dear ${company} Procurement / Sales Team,

${brandHook}

We are Chengdu Dinggang Zhuoyue Technology Co., Ltd. (DINGGANG Power), a factory-direct diesel generator packager and exporter in China supplying overseas distributors across West & East Africa.

Why local dealers partner with us for price comparison:
1. Full Engine Lineup (20kW – 2000kW): Genuine Cummins (DCEC/CCEC), Perkins, Weichai, Yuchai, Shangchai (SDEC) & budget Weifang Ricardo sets.
2. Honest 100% Copper Brushless Alternators (Wuxi Faraday / Stamford / Leroy-Somer options) + SmartGen/DeepSea controllers + optional 1.5mm/2.0mm rainproof silent canopy & ATS.
3. Factory-Direct Wholesale Pricing & Fast Lead Time (10–18 days) with 25%–110% load-bank test video before shipment to ${port}.

Current reference models:
${priceLines}

If you let us know your regular kVA ratings (e.g. 30kVA / 60kVA / 100kVA / 200kVA / 500kVA), we will prepare a side-by-side dealer quotation sheet within 24 hours for your comparison.

Best regards,
DINGGANG Power Export Team
WhatsApp / Tel: +86 17711023885
Email: dinggang4500@gmail.com
Website: https://www.dinggangpower.com`;

  return { waShort, waPriceCompare, emailSubject, emailBody };
}

export const LeadFinder: React.FC<Props> = ({ isAdmin, onGoExcelQuote, onGoCustomers, onGoSettings }) => {
  // Config & presets
  const [configured, setConfigured] = useState(false);
  const [maskedKey, setMaskedKey] = useState('');
  const [creditsUsed, setCreditsUsed] = useState(0);
  const [presets, setPresets] = useState<LeadCountryPreset[]>([]);
  const [recentLogs, setRecentLogs] = useState<LeadSearchLog[]>([]);
  const [emailCfg, setEmailCfg] = useState<EmailConfig | null>(null);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([]);
  const [selectedEmailTemplateId, setSelectedEmailTemplateId] = useState<number>(0);
  const [tplManagerOpen, setTplManagerOpen] = useState(false);
  const [batchEmailOpen, setBatchEmailOpen] = useState(false);
  const [emailLogsOpen, setEmailLogsOpen] = useState(false);
  const [emailLogs, setEmailLogs] = useState<EmailSendLog[]>([]);
  const [loadingEmailLogs, setLoadingEmailLogs] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [autoHubOpen, setAutoHubOpen] = useState(false);
  const [autoHubTab, setAutoHubTab] = useState<AutomationHubTab>('scheduler');
  const [mainTab, setMainTab] = useState<'prospects' | 'discover'>('prospects');
  const [schedulerEnabled, setSchedulerEnabled] = useState(false);
  const [unreadReplies, setUnreadReplies] = useState(0);
  const [retagging, setRetagging] = useState(false);

  // Search controls (default Ghana!)
  const [countryCode, setCountryCode] = useState('GH');
  const [city, setCity] = useState('Accra');
  const [keyword, setKeyword] = useState('diesel generator supplier');
  const [engine, setEngine] = useState<'both' | 'maps' | 'search'>('both');
  const [autoEnrich, setAutoEnrich] = useState(true);
  const [searching, setSearching] = useState(false);

  // List & filters
  const [items, setItems] = useState<LeadProspect[]>([]);
  const [stats, setStats] = useState<{
    total: number;
    grade_a: number;
    with_whatsapp: number;
    with_email: number;
    in_crm: number;
    contacted: number;
    replied?: number;
    pending_enrich: number;
    eligible_auto?: number;
    excluded_count?: number;
  }>({
    total: 0,
    grade_a: 0,
    with_whatsapp: 0,
    with_email: 0,
    in_crm: 0,
    contacted: 0,
    replied: 0,
    pending_enrich: 0,
    eligible_auto: 0,
    excluded_count: 0,
  });
  const [countries, setCountries] = useState<{ country_code: string; country_name: string; cnt: number }[]>([]);
  const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
  const [filterCountry, setFilterCountry] = useState('ALL');
  const [filterGrade, setFilterGrade] = useState('ALL');
  const [filterContact, setFilterContact] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterTag, setFilterTag] = useState('ALL');
  const [searchQ, setSearchQ] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // Busy & toast
  const [enriching, setEnriching] = useState(false);
  const [enrichingId, setEnrichingId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Modals
  const [configOpen, setConfigOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestMsg, setKeyTestMsg] = useState('');

  const [parseUrlOpen, setParseUrlOpen] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [manualCompany, setManualCompany] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [parsingUrl, setParsingUrl] = useState(false);

  const [outreachLead, setOutreachLead] = useState<LeadProspect | null>(null);
  const [outreachTab, setOutreachTab] = useState<'wa_short' | 'wa_price' | 'email'>('wa_short');
  const [customMsg, setCustomMsg] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [selectedToEmails, setSelectedToEmails] = useState<string[]>([]);
  const [extraToInput, setExtraToInput] = useState('');
  const [ccInput, setCcInput] = useState('');
  const [emailAttachments, setEmailAttachments] = useState<
    { filename: string; mime_type: string; size: number; content_base64: string }[]
  >([]);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSendStatus, setEmailSendStatus] = useState<{ type: 'ok' | 'err' | 'dup'; text: string } | null>(null);
  const [leadEmailHistory, setLeadEmailHistory] = useState<EmailSendLog[]>([]);

  const [editingLead, setEditingLead] = useState<LeadProspect | null>(null);
  const [editForm, setEditForm] = useState({
    whatsapp: '',
    phone: '',
    emails: '',
    tags: '',
    auto_send_excluded: false,
    notes: '',
  });

  // Products for live price comparison copy
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4500);
  };

  const activePreset = useMemo(
    () => presets.find((p) => p.code === countryCode) || presets[0],
    [presets, countryCode]
  );

  const loadConfig = async () => {
    try {
      const cfg = await api.getLeadsConfig();
      setConfigured(cfg.configured);
      setMaskedKey(cfg.masked_key);
      setCreditsUsed(cfg.total_credits_used);
      setPresets(cfg.country_presets || []);
      setRecentLogs(cfg.recent_logs || []);
    } catch {
      // ignore
    }
  };

  const loadLeads = async (overrides?: {
    country?: string;
    grade?: string;
    contact?: string;
    status?: string;
    tag?: string;
    q?: string;
  }) => {
    setLoadingList(true);
    try {
      const res = await api.getLeads({
        country: overrides?.country ?? filterCountry,
        grade: overrides?.grade ?? filterGrade,
        contact: overrides?.contact ?? filterContact,
        status: overrides?.status ?? filterStatus,
        tag: overrides?.tag ?? filterTag,
        q: overrides?.q ?? searchQ,
      });
      setItems(res.items || []);
      if (res.stats) setStats(res.stats);
      setCountries(res.countries || []);
      setTagCounts(res.tag_counts || {});
    } catch (err: any) {
      showToast(err?.message || '加载线索列表失败', 'err');
    } finally {
      setLoadingList(false);
    }
  };

  const loadAutomationBadges = async () => {
    try {
      const [sc, rp] = await Promise.all([api.getEmailScheduler(), api.getEmailReplies('all')]);
      setSchedulerEnabled(Boolean(sc?.config?.enabled));
      setUnreadReplies(Number(rp?.counts?.unread_replies || 0));
    } catch {
      // ignore
    }
  };

  const handleRetagAll = async () => {
    setRetagging(true);
    try {
      const res = await api.retagAllLeads(filterCountry);
      showToast(
        `智能打标与主邮箱清洗完成：共处理 ${res.processed} 家（S级高优 ${res.s_tier} 家 · A级常规 ${res.a_tier} 家 · 排除原厂/噪点 ${res.excluded} 家）`
      );
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '重新打标失败', 'err');
    } finally {
      setRetagging(false);
    }
  };

  const handleToggleAutoExclude = async (lead: LeadProspect) => {
    const nextEx = lead.auto_send_excluded ? 0 : 1;
    try {
      const updated = await api.updateLead(lead.id, {
        auto_send_excluded: nextEx,
        exclude_reason: nextEx ? '手动排除自动发信' : '',
      });
      setItems((prev) => prev.map((x) => (x.id === lead.id ? updated : x)));
      showToast(nextEx ? `已将「${lead.company_name}」移出自动发信队列` : `已恢复「${lead.company_name}」进入自动发信队列`);
    } catch (err: any) {
      showToast(err?.message || '更新失败', 'err');
    }
  };

  const loadEmailConfig = async () => {
    try {
      const ec = await api.getEmailConfig();
      setEmailCfg(ec);
    } catch {
      // ignore
    }
  };

  const loadEmailTemplates = async () => {
    try {
      const res = await api.getEmailTemplates();
      setEmailTemplates(res.items || []);
    } catch {
      // ignore
    }
  };

  const openEmailLogsModal = async () => {
    setEmailLogsOpen(true);
    setLoadingEmailLogs(true);
    try {
      const res = await api.getEmailLogs({ limit: 40 });
      setEmailLogs(res.items || []);
    } catch (err: any) {
      showToast(err?.message || '加载发信记录失败', 'err');
    } finally {
      setLoadingEmailLogs(false);
    }
  };

  useEffect(() => {
    loadConfig();
    loadEmailConfig();
    loadEmailTemplates();
    loadAutomationBadges();
    loadLeads();
    api.getProducts().then((p) => setCatalogProducts(p || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadLeads();
  }, [filterCountry, filterGrade, filterContact, filterStatus, filterTag]);

  const handleSelectCountry = (code: string) => {
    setCountryCode(code);
    const p = presets.find((x) => x.code === code);
    if (p) {
      setCity(p.cities[0] || '');
      setKeyword(p.default_maps_keywords[0] || 'diesel generator supplier');
    }
  };

  const handleRunSearch = async () => {
    if (!configured) {
      setConfigOpen(true);
      showToast('请先配置免费的 Serper.dev API Key（注册即送 2,500 次额度）', 'err');
      return;
    }
    if (!keyword.trim()) {
      showToast('请输入搜索关键词', 'err');
      return;
    }
    setSearching(true);
    try {
      const res = await api.searchLeads({
        country_code: countryCode,
        city,
        keyword: keyword.trim(),
        engine,
        auto_enrich: autoEnrich,
      });
      showToast(
        `搜客完成！原始命中 ${res.raw_count} 条 → 新增 ${res.new_count} 家、合并更新 ${res.updated_count} 家、深挖官网 ${res.enriched_count} 家（消耗 ${res.credits_used} 额度）`
      );
      setFilterCountry(countryCode);
      setMainTab('prospects');
      await Promise.all([loadConfig(), loadLeads({ country: countryCode })]);
    } catch (err: any) {
      showToast(err?.message || '搜索失败', 'err');
    } finally {
      setSearching(false);
    }
  };

  const handleSaveKey = async () => {
    setSavingKey(true);
    setKeyTestMsg('');
    try {
      const res = await api.saveLeadsConfig(apiKeyInput.trim());
      setConfigured(res.configured);
      setMaskedKey(res.masked_key);
      setApiKeyInput('');
      showToast(res.configured ? 'Serper API Key 已保存，现在可以直接一键搜客！' : 'API Key 已清空');
      if (res.configured) setConfigOpen(false);
    } catch (err: any) {
      showToast(err?.message || '保存失败', 'err');
    } finally {
      setSavingKey(false);
    }
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyTestMsg('');
    try {
      const res = await api.testLeadsKey(apiKeyInput.trim() || undefined);
      setKeyTestMsg(`✓ ${res.message}`);
    } catch (err: any) {
      setKeyTestMsg(`✕ ${err?.message || '连接失败'}`);
    } finally {
      setTestingKey(false);
    }
  };

  const handleParseUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUrl.trim()) return;
    setParsingUrl(true);
    try {
      const res = await api.parseLeadUrl({
        url: manualUrl.trim(),
        country_code: countryCode,
        city: manualCity.trim() || city,
        company_name: manualCompany.trim(),
      });
      showToast(`解析完成：${res.lead?.company_name || ''}（已自动提取联系方式并入线索池）`);
      setManualUrl('');
      setManualCompany('');
      setManualCity('');
      setParseUrlOpen(false);
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '解析官网失败', 'err');
    } finally {
      setParsingUrl(false);
    }
  };

  const handleBatchEnrich = async (ids?: number[]) => {
    setEnriching(true);
    try {
      const res = await api.enrichLeads({
        ids: ids && ids.length ? ids : undefined,
        country_code: filterCountry !== 'ALL' ? filterCountry : undefined,
      });
      if (res.processed === 0) {
        showToast('当前没有待深挖的官网线索');
      } else {
        showToast(`官网深挖完成：处理 ${res.processed} 家，成功提取 ${res.enriched} 家（失败/超时 ${res.failed} 家）`);
      }
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '深挖失败', 'err');
    } finally {
      setEnriching(false);
    }
  };

  const handleEnrichOne = async (id: number) => {
    setEnrichingId(id);
    try {
      await api.enrichLeads({ ids: [id] });
      showToast('已重新抓取该经销商官网联系方式');
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '抓取失败', 'err');
    } finally {
      setEnrichingId(null);
    }
  };

  const handleImportOne = async (lead: LeadProspect) => {
    try {
      const res = await api.importLeadToCrm(lead.id);
      showToast(res.existed ? `「${lead.company_name}」已在 CRM 客户库中，已自动关联` : `已导入海外客户 CRM：${lead.company_name}`);
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '导入失败', 'err');
    }
  };

  const handleBatchImport = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) {
      showToast('请先勾选要导入 CRM 的经销商', 'err');
      return;
    }
    try {
      const res = await api.batchImportLeadsToCrm(ids);
      showToast(`批量导入完成：新入 CRM ${res.created} 家，已存在跳过 ${res.existed} 家`);
      setSelectedIds(new Set());
      await loadLeads();
    } catch (err: any) {
      showToast(err?.message || '批量导入失败', 'err');
    }
  };

  const handleStatusChange = async (lead: LeadProspect, nextStatus: string) => {
    try {
      const updated = await api.updateLead(lead.id, { outreach_status: nextStatus });
      setItems((prev) => prev.map((x) => (x.id === lead.id ? updated : x)));
    } catch (err: any) {
      showToast(err?.message || '更新状态失败', 'err');
    }
  };

  const handleDelete = async (lead: LeadProspect) => {
    if (!confirm(`确认删除线索「${lead.company_name}」？`)) return;
    try {
      await api.deleteLead(lead.id);
      setItems((prev) => prev.filter((x) => x.id !== lead.id));
      selectedIds.delete(lead.id);
      setSelectedIds(new Set(selectedIds));
    } catch (err: any) {
      showToast(err?.message || '删除失败', 'err');
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const ids = Array.from(selectedIds);
      const res = await api.exportLeadsExcel({
        ids: ids.length ? ids : undefined,
        country: filterCountry,
      });
      showToast(`已导出 Excel：${res.filename}`);
    } catch (err: any) {
      showToast(err?.message || '导出失败', 'err');
    } finally {
      setExporting(false);
    }
  };

  const applySavedEmailTemplate = (tplId: number, lead: LeadProspect) => {
    const found =
      emailTemplates.find((t) => t.id === tplId) ||
      emailTemplates.find((t) => t.is_default) ||
      emailTemplates[0];
    const preset = presets.find((p) => p.code === lead.country_code);
    if (found) {
      const rendered = renderEmailTemplate(found, lead, preset, catalogProducts);
      setSelectedEmailTemplateId(found.id);
      setCustomSubject(rendered.subject);
      setCustomMsg(rendered.body);
      return;
    }
    const fallback = buildOutreachTemplates(lead, preset, catalogProducts);
    setCustomSubject(fallback.emailSubject);
    setCustomMsg(fallback.emailBody);
  };

  const openOutreach = (lead: LeadProspect, tab: 'wa_short' | 'wa_price' | 'email') => {
    const preset = presets.find((p) => p.code === lead.country_code);
    const tpl = buildOutreachTemplates(lead, preset, catalogProducts);
    const scrapedEmails = String(lead.emails || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setOutreachLead(lead);
    setOutreachTab(tab);
    if (tab === 'email') {
      const defTpl = emailTemplates.find((t) => t.is_default) || emailTemplates[0];
      if (defTpl) {
        const rendered = renderEmailTemplate(defTpl, lead, preset, catalogProducts);
        setSelectedEmailTemplateId(defTpl.id);
        setCustomSubject(rendered.subject);
        setCustomMsg(rendered.body);
      } else {
        setCustomSubject(tpl.emailSubject);
        setCustomMsg(tpl.emailBody);
      }
    } else {
      setCustomSubject(tpl.emailSubject);
      setCustomMsg(tab === 'wa_short' ? tpl.waShort : tpl.waPriceCompare);
    }
    setSelectedToEmails(scrapedEmails.length ? [scrapedEmails[0]] : []);
    setExtraToInput('');
    setCcInput('');
    setEmailAttachments([]);
    setEmailSendStatus(null);
    setLeadEmailHistory([]);
    api
      .getEmailLogs({ lead_id: lead.id, limit: 5 })
      .then((r) => setLeadEmailHistory(r.items || []))
      .catch(() => {});
  };

  const toggleRecipientEmail = (email: string) => {
    setSelectedToEmails((prev) => (prev.includes(email) ? prev.filter((x) => x !== email) : [...prev, email]));
  };

  const handleAttachFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (emailAttachments.length + files.length > 3) {
      setEmailSendStatus({ type: 'err', text: '单封开发信最多添加 3 个附件' });
      return;
    }
    const existingBytes = emailAttachments.reduce((acc, f) => acc + f.size, 0);
    let addedBytes = 0;
    const nextList = [...emailAttachments];
    for (const f of files) {
      if (existingBytes + addedBytes + f.size > 10 * 1024 * 1024) {
        setEmailSendStatus({ type: 'err', text: '附件总大小不能超过 10MB' });
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('读取附件失败'));
        reader.readAsDataURL(f);
      });
      addedBytes += f.size;
      nextList.push({
        filename: f.name,
        mime_type: f.type || 'application/octet-stream',
        size: f.size,
        content_base64: dataUrl,
      });
    }
    setEmailAttachments(nextList);
    setEmailSendStatus(null);
  };

  const getEffectiveRecipients = () => {
    const extras = extraToInput
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));
    return Array.from(new Set([...selectedToEmails, ...extras]));
  };

  const handleSendDirectEmail = async (forceResend = false) => {
    if (!outreachLead) return;
    const to = getEffectiveRecipients();
    if (to.length === 0) {
      setEmailSendStatus({ type: 'err', text: '请至少勾选或输入一个有效的收件人邮箱' });
      return;
    }
    if (!customSubject.trim() || !customMsg.trim()) {
      setEmailSendStatus({ type: 'err', text: '邮件主题和正文不能为空' });
      return;
    }
    const cc = ccInput
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));

    setSendingEmail(true);
    setEmailSendStatus(null);
    try {
      const res = await api.sendDirectEmail({
        to,
        cc,
        subject: customSubject.trim(),
        body: customMsg.trim(),
        lead_id: outreachLead.id,
        template_id: selectedEmailTemplateId || undefined,
        send_mode: 'manual',
        force_resend: forceResend,
        attachments: emailAttachments.map((a) => ({
          filename: a.filename,
          mime_type: a.mime_type,
          content_base64: a.content_base64,
        })),
      });
      const okText = `已通过 ${res.provider.toUpperCase()} 成功发往 ${res.to.join(', ')}！线索状态已自动标为「已发开发信」（今日已发 ${res.today_sent}/${res.daily_limit}）。`;
      setEmailSendStatus({ type: 'ok', text: okText });
      showToast(okText);
      setEmailAttachments([]);
      if (outreachLead.outreach_status === 'new') {
        const updatedLead = { ...outreachLead, outreach_status: 'contacted' };
        setOutreachLead(updatedLead);
        setItems((prev) => prev.map((x) => (x.id === outreachLead.id ? { ...x, outreach_status: 'contacted' } : x)));
      }
      loadEmailConfig();
    loadEmailTemplates();
      api
        .getEmailLogs({ lead_id: outreachLead.id, limit: 5 })
        .then((r) => setLeadEmailHistory(r.items || []))
        .catch(() => {});
    } catch (err: any) {
      if (err?.code === 'DUPLICATE_RECENT') {
        setEmailSendStatus({ type: 'dup', text: err.message });
      } else {
        setEmailSendStatus({ type: 'err', text: err?.message || '邮件发送失败，请检查发信配置' });
      }
    } finally {
      setSendingEmail(false);
    }
  };

  const switchOutreachTab = (tab: 'wa_short' | 'wa_price' | 'email') => {
    if (!outreachLead) return;
    const preset = presets.find((p) => p.code === outreachLead.country_code);
    const tpl = buildOutreachTemplates(outreachLead, preset, catalogProducts);
    setOutreachTab(tab);
    if (tab === 'email') {
      applySavedEmailTemplate(selectedEmailTemplateId, outreachLead);
    } else {
      setCustomSubject(tpl.emailSubject);
      setCustomMsg(tab === 'wa_short' ? tpl.waShort : tpl.waPriceCompare);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? '' : c)), 1800);
    } catch {
      showToast('复制失败，请手动选中复制', 'err');
    }
  };

  const openEditModal = (lead: LeadProspect) => {
    setEditingLead(lead);
    setEditForm({
      whatsapp: lead.whatsapp || '',
      phone: lead.phone || '',
      emails: lead.emails || '',
      tags: lead.tags || '',
      auto_send_excluded: Boolean(lead.auto_send_excluded),
      notes: lead.notes || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    try {
      const updated = await api.updateLead(editingLead.id, {
        whatsapp: editForm.whatsapp,
        phone: editForm.phone,
        emails: editForm.emails,
        tags: editForm.tags,
        auto_send_excluded: editForm.auto_send_excluded ? 1 : 0,
        exclude_reason: editForm.auto_send_excluded ? '手动排除自动发信' : '',
        notes: editForm.notes,
      });
      setItems((prev) => prev.map((x) => (x.id === editingLead.id ? updated : x)));
      setEditingLead(null);
      showToast('联系方式、标签与备注已保存');
    } catch (err: any) {
      showToast(err?.message || '保存失败', 'err');
    }
  };

  const toggleAllVisible = () => {
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((x) => x.id)));
    }
  };

  const toggleOne = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header + Main 2-Tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Radar className="w-5 h-5 text-blue-600" />
              海外找客 · 全球发电机经销商主动开发
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              「挖掘新客户」专注搜客与抓官网，「已查客户池」专注筛选打标、定时发信与跟进转化
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (emailCfg?.configured) {
                  openEmailLogsModal();
                } else if (isAdmin && onGoSettings) {
                  onGoSettings();
                } else {
                  openEmailLogsModal();
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                emailCfg?.configured
                  ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
              title={emailCfg?.configured ? '点击查看系统邮件发送记录' : '前往「公司与系统设置」配置 Gmail / Resend API 直发'}
            >
              <Mail className="w-3.5 h-3.5" />
              {emailCfg?.configured
                ? `${emailCfg.provider.toUpperCase()} (${emailCfg.today_sent}/${emailCfg.daily_limit})`
                : '配置发信邮箱'}
            </button>
            <button
              type="button"
              onClick={() => setTplManagerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="维护中英法公司介绍信与二次跟进模板"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              介绍信模板 ({emailTemplates.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoHubTab('scheduler');
                setAutoHubOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                schedulerEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="配置渐进预热、按国家当地工作时间定时智能发信及 5 天轻跟进"
            >
              <Clock className="w-3.5 h-3.5" />
              定时发信 · {schedulerEnabled ? '运行中' : '已暂停'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoHubTab('replies');
                setAutoHubOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                unreadReplies > 0
                  ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
              }`}
              title="自动同步 Gmail 客户回信与退信，支持系统内直接回复"
            >
              <Inbox className="w-3.5 h-3.5" />
              回信中心
              {unreadReplies > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold">
                  {unreadReplies}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoHubTab('analytics');
                setAutoHubOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 border border-purple-200 text-purple-700 hover:bg-purple-100 cursor-pointer"
              title="按国家、客户标签、模板查看发信转化与回复率分析"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              发信分析
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setMainTab('prospects')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mainTab === 'prospects'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-4 h-4" />
              <span>已查客户池</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  mainTab === 'prospects' ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {stats.total || 0}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab('discover')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mainTab === 'discover'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>挖掘新客户</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  configured
                    ? mainTab === 'discover'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {configured ? `已用 ${creditsUsed} 次` : '待配 API'}
              </span>
            </button>
          </div>

          <div className="text-[11px] text-slate-400">
            {mainTab === 'prospects'
              ? `当前已沉淀 ${countries.length} 个国家 · 可自动发信 ${stats.eligible_auto ?? 0} 家 · 含 WhatsApp ${stats.with_whatsapp || 0} 家`
              : '支持 Google 地图 + 搜索双引擎批量挖掘，或直接粘贴单个官网免费提取联系方式'}
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl text-sm font-medium border flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB 2: 挖掘新客户 ==================== */}
      {mainTab === 'discover' && (
        <div className="space-y-4">
          {/* Setup Banner if no API Key yet */}
          {!configured && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-900 space-y-1">
                <div className="font-bold text-sm flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  还差 1 步即可一键全自动搜海外经销商（2 分钟免费开通，免绑信用卡）
                </div>
                <p className="text-amber-800">
                  1. 打开{' '}
                  <a
                    href="https://serper.dev/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-blue-700"
                  >
                    serper.dev
                  </a>{' '}
                  用邮箱免费注册（直接送 <strong>2,500 次</strong> Google 搜索 + Maps 额度） → 2. 复制 API Key → 3. 点右侧按钮粘贴保存即可永久使用。
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setConfigOpen(true)}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  立即填入 API Key →
                </button>
              )}
            </div>
          )}

          {/* Search Tools Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                  configured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100 animate-pulse'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                {configured ? `Serper API 已就绪 · 已用 ${creditsUsed} 次` : '配置免费 Serper API Key'}
              </button>
              <button
                type="button"
                onClick={() => setParseUrlOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="无需 API Key，粘贴任意经销商官网即可免费提取 WhatsApp 与邮箱"
              >
                <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                手动解析单个官网（免费）
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMainTab('prospects')}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              返回已查客户池 ({stats.total || 0} 家) →
            </button>
          </div>

          {/* Search Workbench */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Country */}
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">1. 目标国家 / 市场</label>
                <select
                  value={countryCode}
                  onChange={(e) => handleSelectCountry(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white font-medium text-slate-900"
                >
                  {presets.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name_cn} {p.name_en} (+{p.calling_code})
                    </option>
                  ))}
                </select>
              </div>

              {/* City */}
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">2. 目标城市（选填）</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="如 Accra / Lagos / Abidjan"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              {/* Keyword */}
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">3. 行业关键词 / Google 精准语法</label>
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRunSearch();
                  }}
                  placeholder="如 diesel generator supplier / groupe electrogene"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              {/* Engine & Button */}
              <div className="md:col-span-3 flex flex-col justify-end">
                <label className="block text-xs font-semibold text-slate-600 mb-1">4. 搜索引擎模式</label>
                <div className="flex gap-2">
                  <select
                    value={engine}
                    onChange={(e) => setEngine(e.target.value as 'both' | 'maps' | 'search')}
                    className="flex-1 min-w-0 border border-slate-200 rounded-lg px-2 py-2 text-xs bg-white font-medium"
                  >
                    <option value="both">地图+搜索双引擎 (2次)</option>
                    <option value="maps">仅 Google 地图门店 (1次)</option>
                    <option value="search">仅 Google 精准搜索 (1次)</option>
                  </select>
                  <button
                    type="button"
                    disabled={searching}
                    onClick={handleRunSearch}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {searching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    {searching ? '挖掘中...' : '一键搜客'}
                  </button>
                </div>
              </div>
            </div>

            {/* Quick City & Keyword Chips */}
            {activePreset && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium">常用城市:</span>
                  <button
                    type="button"
                    onClick={() => setCity('')}
                    className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                      city === '' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    全{activePreset.name_cn}
                  </button>
                  {activePreset.cities.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCity(c)}
                      className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                        city === c ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                  <span className="text-slate-300 mx-1">|</span>
                  <span className="text-slate-400 font-medium">高命中词:</span>
                  {activePreset.default_maps_keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setKeyword(kw);
                        if (engine === 'search') setEngine('both');
                      }}
                      className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                        keyword === kw ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-indigo-50/60 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                      }`}
                    >
                      {kw}
                    </button>
                  ))}
                  {activePreset.default_web_queries.slice(0, 2).map((wq, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setKeyword(wq);
                        setEngine('search');
                      }}
                      className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                        keyword === wq ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50/70 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      }`}
                      title={wq}
                    >
                      {i === 0 ? `搜 ${activePreset.name_cn} WhatsApp 经销商` : `搜 ${activePreset.name_cn} 官网联系`}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={autoEnrich}
                    onChange={(e) => setAutoEnrich(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  搜完自动深挖前 12 家官网并自动打标（完成后自动切到「已查客户池」）
                </label>
              </div>
            )}

            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>智能去重与打标：</strong>搜客完成后会自动去重、过滤品牌原厂分支与同行出口厂家、精选同域名主邮箱并贴好客户标签；如需自动开发邮件，请前往顶部 <b>「定时发信」</b> 按国家工作时间稳健预热发送。
              </span>
            </div>
          </div>

          {/* Recent Search History */}
          {recentLogs.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="text-xs font-bold text-slate-700 mb-2.5">
                最近搜客记录（累计消耗 Serper 额度：{creditsUsed} 次）
              </div>
              <div className="flex flex-wrap gap-2">
                {recentLogs.slice(0, 12).map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => {
                      setFilterCountry(log.country_code || 'ALL');
                      setMainTab('prospects');
                    }}
                    className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-slate-600 hover:text-blue-700 cursor-pointer transition"
                    title="点击查看该国家已入库线索"
                  >
                    <b>{log.country_code}</b> {log.city ? `· ${log.city}` : ''} · {log.query} → 入库 <b>{log.saved_count}</b> 家
                    <span className="text-slate-400 ml-1">({log.created_at.slice(5, 16)})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 1: 已查客户池 ==================== */}
      {mainTab === 'prospects' && (
        <div className="space-y-4">
          {/* Compact Interactive KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              {
                label: '线索池总计',
                val: stats.total || 0,
                cls: 'text-slate-900',
                onClick: () => {
                  setFilterCountry('ALL');
                  setFilterTag('ALL');
                  setFilterContact('ALL');
                  setFilterGrade('ALL');
                  setFilterStatus('ALL');
                },
              },
              {
                label: '可自动发信（净高优）',
                val: stats.eligible_auto ?? 0,
                cls: 'text-emerald-700',
                onClick: () => setFilterTag('__ELIGIBLE__'),
              },
              {
                label: '已获 WhatsApp',
                val: stats.with_whatsapp || 0,
                cls: 'text-green-700',
                onClick: () => setFilterContact('whatsapp'),
              },
              {
                label: '已获公开邮箱',
                val: stats.with_email || 0,
                cls: 'text-blue-700',
                onClick: () => setFilterContact('email'),
              },
              {
                label: '已联系 / 已回复',
                val: `${stats.contacted || 0}${stats.replied ? ` / ${stats.replied}` : ''}`,
                cls: 'text-amber-700',
                onClick: () => setFilterStatus('contacted'),
              },
              {
                label: '已导入 CRM',
                val: stats.in_crm || 0,
                cls: 'text-indigo-700',
                onClick: () => onGoCustomers && onGoCustomers(),
              },
            ].map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={s.onClick}
                className="text-left bg-white hover:bg-slate-50 rounded-xl border border-slate-200 hover:border-blue-200 px-3.5 py-2.5 shadow-xs transition cursor-pointer"
              >
                <div className="text-[11px] text-slate-500">{s.label}</div>
                <div className={`text-xl font-bold mt-0.5 ${s.cls}`}>{s.val}</div>
              </button>
            ))}
          </div>

          {/* Filters + Batch Actions + Leads Table */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
            {/* Row 1: Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadLeads();
                  }}
                  placeholder="搜公司名 / 城市 / WhatsApp / 邮箱 / 标签..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <select
                value={filterCountry}
                onChange={(e) => setFilterCountry(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="ALL">全部国家 ({stats.total || 0})</option>
                {countries.map((c) => (
                  <option key={c.country_code} value={c.country_code}>
                    {c.country_name} ({c.cnt})
                  </option>
                ))}
              </select>

              <select
                value={filterTag}
                onChange={(e) => setFilterTag(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="ALL">全部智能标签</option>
                <option value="__ELIGIBLE__">✅ 可自动发信（净高优）</option>
                <option value="S-高优目标">⭐ S-高优目标 ({tagCounts['S-高优目标'] || 0})</option>
                <option value="A-常规开发">A-常规开发 ({tagCounts['A-常规开发'] || 0})</option>
                <option value="独立经销商">独立经销商 ({tagCounts['独立经销商'] || 0})</option>
                <option value="机电工程商">机电工程商 ({tagCounts['机电工程商'] || 0})</option>
                <option value="设备租赁商">设备租赁商 ({tagCounts['设备租赁商'] || 0})</option>
                <option value="维保配件商">维保配件商 ({tagCounts['维保配件商'] || 0})</option>
                <option value="法语区">法语区 ({tagCounts['法语区'] || 0})</option>
                <option value="英语区">英语区 ({tagCounts['英语区'] || 0})</option>
                <option value="品牌官方代理/原厂">品牌官方代理/原厂 ({tagCounts['品牌官方代理/原厂'] || 0})</option>
                <option value="同行/出口厂家">同行/出口厂家 ({tagCounts['同行/出口厂家'] || 0})</option>
                <option value="邮箱退信">邮箱退信 ({tagCounts['邮箱退信'] || 0})</option>
                <option value="__EXCLUDED__">⛔ 已排除自动群发 ({stats.excluded_count ?? 0})</option>
              </select>

              <select
                value={filterGrade}
                onChange={(e) => setFilterGrade(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="ALL">全部等级</option>
                <option value="A">A 级重点</option>
                <option value="B">B 级可跟进</option>
                <option value="C">C 级待核实</option>
              </select>

              <select
                value={filterContact}
                onChange={(e) => setFilterContact(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="ALL">全部联系方式</option>
                <option value="whatsapp">有 WhatsApp</option>
                <option value="email">有公开邮箱</option>
                <option value="both">WhatsApp + 邮箱齐全</option>
                <option value="pending_enrich">待深挖官网 ({stats.pending_enrich || 0})</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="ALL">全部状态</option>
                {OUTREACH_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => loadLeads()}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                筛选
              </button>
              {(filterCountry !== 'ALL' || filterTag !== 'ALL' || filterGrade !== 'ALL' || filterContact !== 'ALL' || filterStatus !== 'ALL' || searchQ) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCountry('ALL');
                    setFilterTag('ALL');
                    setFilterGrade('ALL');
                    setFilterContact('ALL');
                    setFilterStatus('ALL');
                    setSearchQ('');
                  }}
                  className="px-2 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  重置
                </button>
              )}
            </div>

            {/* Row 2: Batch Operations & Export */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="text-[11px] text-slate-500">
                当前显示 <strong className="text-slate-800">{items.length}</strong> 家客户
                {selectedIds.size > 0 && (
                  <span className="ml-2 text-blue-700 font-semibold">· 已勾选 {selectedIds.size} 家</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={retagging}
                  onClick={handleRetagAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  title="根据公司名、官网、主营品牌、邮箱域名自动重新分类打标并精选主邮箱"
                >
                  <Tag className={`w-3.5 h-3.5 ${retagging ? 'animate-spin' : ''}`} />
                  {retagging ? '打标中...' : '一键智能打标清洗'}
                </button>
                <button
                  type="button"
                  disabled={enriching}
                  onClick={() => handleBatchEnrich(selectedIds.size ? Array.from(selectedIds) : undefined)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${enriching ? 'animate-spin' : ''}`} />
                  {enriching
                    ? '深挖中...'
                    : selectedIds.size > 0
                    ? `深挖已选官网 (${selectedIds.size})`
                    : '批量深挖未解析官网'}
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => setBatchEmailOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  title="勾选客户后套用介绍信模板，按安全防封间隔自动发送（先预览再确认发出）"
                >
                  <Send className="w-3.5 h-3.5" />
                  批量发介绍信 {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={handleBatchImport}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  批量入 CRM {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}
                </button>
                <button
                  type="button"
                  disabled={exporting || items.length === 0}
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exporting ? '导出中...' : selectedIds.size > 0 ? `导出已选 (${selectedIds.size})` : '导出 Excel'}
                </button>
                {onGoCustomers && (
                  <button
                    type="button"
                    onClick={onGoCustomers}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    去 CRM →
                  </button>
                )}
              </div>
            </div>

            {/* Leads Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-500">
                    <th className="py-2.5 px-2 w-8">
                      <input
                        type="checkbox"
                        checked={items.length > 0 && selectedIds.size === items.length}
                        onChange={toggleAllVisible}
                      />
                    </th>
                    <th className="py-2.5 px-2 w-24 whitespace-nowrap">等级</th>
                    <th className="py-2.5 px-2 min-w-[240px]">经销商 / 官网 / 标签</th>
                    <th className="py-2.5 px-2 min-w-[180px]">WhatsApp &amp; 电话</th>
                    <th className="py-2.5 px-2 min-w-[190px]">精选主邮箱</th>
                    <th className="py-2.5 px-2 w-28">跟进状态</th>
                    <th className="py-2.5 px-2 w-56 text-right">主动开发操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        加载线索池中...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 space-y-2.5">
                        <div className="text-sm font-medium text-slate-500">当前筛选条件下暂无线索</div>
                        <div>
                          <button
                            type="button"
                            onClick={() => setMainTab('discover')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                          >
                            <Search className="w-3.5 h-3.5" /> 去「挖掘新客户」搜一批 →
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                items.map((lead) => {
                  const gradeCls =
                    lead.quality_grade === 'A'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : lead.quality_grade === 'B'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
                  const brands = String(lead.brands_detected || '')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const emails = String(lead.emails || '')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const waDigits = cleanWaDigits(lead.whatsapp);

                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(lead.id)}
                          onChange={() => toggleOne(lead.id)}
                        />
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-bold border whitespace-nowrap ${gradeCls}`}>
                          {lead.quality_grade} · {lead.quality_score}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1 whitespace-nowrap">
                          {lead.source_type === 'maps'
                            ? 'Google 地图'
                            : lead.source_type === 'search'
                            ? 'Google 搜索'
                            : lead.source_type === 'maps+search'
                            ? '地图+搜索'
                            : '手动解析'}
                        </div>
                      </td>
                      <td className="py-3 px-2 space-y-1">
                        <div className="font-bold text-slate-900 text-[13px] flex flex-wrap items-center gap-1.5">
                          <span>{lead.company_name}</span>
                          {lead.rating > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                              {lead.rating} ({lead.review_count})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {lead.country_name}
                            {lead.city ? ` · ${lead.city}` : ''}
                          </span>
                          {lead.website && (
                            <a
                              href={lead.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline max-w-[220px] truncate"
                            >
                              <Globe className="w-3 h-3 shrink-0" />
                              {lead.domain || lead.website}
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          )}
                        </div>
                        {brands.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {brands.slice(0, 5).map((b) => (
                              <span
                                key={b}
                                className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-medium"
                              >
                                {b}
                              </span>
                            ))}
                          </div>
                        )}
                        {lead.tags && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {String(lead.tags)
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .slice(0, 6)
                              .map((tg) => {
                                const tgCls =
                                  tg === 'S-高优目标'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200 font-bold'
                                    : tg === '独立经销商'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : tg === '机电工程商' || tg === '设备租赁商'
                                    ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                                    : tg === '法语区'
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : tg === '品牌官方代理/原厂' || tg === '社媒噪点' || tg === '邮箱退信' || tg === 'X-暂不群发'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200';
                                return (
                                  <span
                                    key={tg}
                                    className={`px-1.5 py-0.5 rounded border text-[10px] ${tgCls}`}
                                  >
                                    {tg}
                                  </span>
                                );
                              })}
                          </div>
                        )}
                        {lead.auto_send_excluded === 1 && (
                          <div className="text-[10px] text-red-600 flex items-center gap-1">
                            <Ban className="w-3 h-3 shrink-0" />
                            自动群发已排除：{lead.exclude_reason || '手动排除'}
                          </div>
                        )}
                        {lead.address && (
                          <div className="text-[11px] text-slate-400 line-clamp-1" title={lead.address}>
                            {lead.address}
                          </div>
                        )}
                        {lead.notes && (
                          <div className="text-[11px] text-amber-700 bg-amber-50/70 px-1.5 py-0.5 rounded">
                            备注：{lead.notes}
                          </div>
                        )}
                      </td>

                      {/* WhatsApp & Phone */}
                      <td className="py-3 px-2 space-y-1">
                        {lead.whatsapp ? (
                          <div className="flex items-center gap-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-50 border border-green-200 text-green-800 font-mono font-semibold">
                              <MessageCircle className="w-3 h-3 text-green-600" />
                              {lead.whatsapp}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(lead.whatsapp, `wa-${lead.id}`)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              title="复制 WhatsApp"
                            >
                              {copiedKey === `wa-${lead.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        ) : (
                          <div className="text-slate-400 text-[11px]">未检出 WhatsApp</div>
                        )}
                        {lead.phone && lead.phone !== lead.whatsapp && (
                          <div className="text-[11px] text-slate-600 font-mono">Tel: {lead.phone}</div>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(lead)}
                          className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 hover:text-blue-600 cursor-pointer"
                        >
                          <Pencil className="w-2.5 h-2.5" /> 补录号码/备注
                        </button>
                      </td>

                      {/* Emails */}
                      <td className="py-3 px-2 space-y-1">
                        {lead.primary_email ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <span className="px-1 py-0.2 rounded bg-blue-100 text-blue-700 text-[9px] font-bold shrink-0">
                                主
                              </span>
                              <span className="font-mono text-[11px] font-semibold text-slate-900 truncate max-w-[165px]" title={lead.primary_email}>
                                {lead.primary_email}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(lead.primary_email!, `em-${lead.id}-primary`)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                                title="复制主邮箱"
                              >
                                {copiedKey === `em-${lead.id}-primary` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {emails.filter((e) => e.toLowerCase() !== lead.primary_email!.toLowerCase()).length > 0 && (
                              <div className="text-[10px] text-slate-400 truncate max-w-[185px]" title={emails.join(', ')}>
                                +{emails.length - 1} 个备用邮箱
                              </div>
                            )}
                          </div>
                        ) : emails.length > 0 ? (
                          emails.slice(0, 2).map((em) => (
                            <div key={em} className="flex items-center gap-1">
                              <span className="font-mono text-[11px] text-slate-800 truncate max-w-[175px]" title={em}>
                                {em}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(em, `em-${lead.id}-${em}`)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                                title="复制邮箱"
                              >
                                {copiedKey === `em-${lead.id}-${em}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          ))
                        ) : (
                          <div className="text-slate-400 text-[11px]">
                            {lead.enrich_status === 'pending' && lead.website
                              ? '待深挖官网'
                              : lead.enrich_status === 'failed'
                              ? '官网访问超时'
                              : '暂无公开邮箱'}
                          </div>
                        )}
                      </td>

                      {/* Outreach Status */}
                      <td className="py-3 px-2">
                        <select
                          value={lead.outreach_status}
                          onChange={(e) => handleStatusChange(lead, e.target.value)}
                          className="w-full border border-slate-200 rounded-md px-1.5 py-1 text-[11px] bg-white font-medium"
                        >
                          {OUTREACH_STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        {lead.crm_customer_id && (
                          <div className="mt-1 inline-flex items-center gap-0.5 text-[10px] text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> 已入 CRM
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-2 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOutreach(lead, 'wa_short')}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                              waDigits
                                ? 'bg-green-600 hover:bg-green-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title="生成定制英文报价对比话术并一键打开 WhatsApp"
                          >
                            <MessageCircle className="w-3 h-3" />
                            发 WA 话术
                          </button>
                          <button
                            type="button"
                            onClick={() => openOutreach(lead, 'email')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer"
                            title="生成开发信与报价对比邮件"
                          >
                            <Mail className="w-3 h-3" />
                            发邮件
                          </button>
                          {!lead.crm_customer_id && (
                            <button
                              type="button"
                              onClick={() => handleImportOne(lead)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                              title="自动去重并导入海外客户 CRM"
                            >
                              <UserPlus className="w-3 h-3" />
                              入 CRM
                            </button>
                          )}
                          {lead.website && (
                            <button
                              type="button"
                              disabled={enrichingId === lead.id}
                              onClick={() => handleEnrichOne(lead.id)}
                              className="p-1 rounded-md border border-slate-200 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer disabled:opacity-50"
                              title="重新抓取官网提取最新邮箱与 WhatsApp"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${enrichingId === lead.id ? 'animate-spin' : ''}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleAutoExclude(lead)}
                            className={`p-1 rounded-md border cursor-pointer ${
                              lead.auto_send_excluded
                                ? 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                : 'border-slate-200 text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                            }`}
                            title={lead.auto_send_excluded ? '恢复加入定时自动发信' : '排除出定时自动发信'}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(lead)}
                            className="p-1 rounded-md border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="删除该线索"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Serper API Key Config */}
      {configOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setConfigOpen(false)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                配置 Serper.dev 正规谷歌搜索 API Key
              </h3>
              <button type="button" onClick={() => setConfigOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600 bg-blue-50/70 border border-blue-100 rounded-xl p-3 space-y-1.5 leading-relaxed">
              <div className="font-semibold text-blue-900">2 分钟免费开通步骤（免绑信用卡，送 2,500 次额度）：</div>
              <div>
                1. 打开{' '}
                <a href="https://serper.dev/" target="_blank" rel="noopener noreferrer" className="underline text-blue-700 font-semibold">
                  https://serper.dev/
                </a>{' '}
                点击 <b>Sign Up</b>（支持 Google 账号或任意邮箱一键注册）。
              </div>
              <div>2. 登录后在左侧菜单点 <b>API Key</b>，复制那串 40 位字符的 Key。</div>
              <div>3. 粘贴到下方输入框点「测试连通性」→「保存」即可；仅管理员可见和修改，后端安全存储。</div>
            </div>
            {maskedKey && (
              <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                当前已保存 Key：<span className="font-mono font-bold">{maskedKey}</span>（已累计调用 {creditsUsed} 次）
              </div>
            )}
            {isAdmin ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Serper API Key</label>
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="粘贴你的 Serper API Key（如 8f3a...）"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                {keyTestMsg && (
                  <div className={`text-xs font-medium ${keyTestMsg.startsWith('✓') ? 'text-emerald-700' : 'text-red-600'}`}>
                    {keyTestMsg}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={testingKey}
                    onClick={handleTestKey}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  >
                    {testingKey ? '测试中...' : '测试连通性'}
                  </button>
                  <button
                    type="button"
                    disabled={savingKey || !apiKeyInput.trim()}
                    onClick={handleSaveKey}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingKey ? '保存中...' : '保存 API Key'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-amber-700 bg-amber-50 p-3 rounded-lg">
                API Key 需由管理员（admin）账号配置，配置后全体业务员均可直接使用找客功能。
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Free Manual Website Parser */}
      {parseUrlOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setParseUrlOpen(false)}>
          <form onSubmit={handleParseUrl} className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-indigo-600" />
                手动粘贴经销商官网（免费自动提取联系方式）
              </h3>
              <button type="button" onClick={() => setParseUrlOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              你在谷歌、Jiji 或 Facebook 看到任意加纳/海外发电机经销商网站，直接粘贴网址进来，系统自动读取首页和 Contact 页提取 WhatsApp、邮箱和在售品牌并存入线索池。
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">经销商官网 URL *</label>
              <input
                required
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://example.com.gh"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">公司名称（留空自动识别）</label>
                <input
                  value={manualCompany}
                  onChange={(e) => setManualCompany(e.target.value)}
                  placeholder="可选"
                  className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">城市</label>
                <input
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  placeholder={city || 'Accra'}
                  className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setParseUrlOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={parsingUrl}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {parsingUrl ? '解析抓取中...' : '立即解析并入库'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Smart WhatsApp / Email Price-Comparison Outreach */}
      {outreachLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setOutreachLead(null)}>
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-slate-100 pb-3 gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  主动破冰 &amp; 报价对比话术 — {outreachLead.company_name}
                </h3>
                <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                  <span>国家/城市：{outreachLead.country_name} {outreachLead.city}</span>
                  {outreachLead.whatsapp && <span className="text-green-700 font-mono">WA: {outreachLead.whatsapp}</span>}
                  {outreachLead.emails && <span className="text-blue-700 font-mono">{outreachLead.emails.split(',')[0]}</span>}
                </div>
              </div>
              <button type="button" onClick={() => setOutreachLead(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'wa_short' as const, label: 'WhatsApp 轻量破冰（推荐首选 · 不像广告）' },
                { id: 'wa_price' as const, label: 'WhatsApp 带实时工厂参考价对比版' },
                { id: 'email' as const, label: '正式英文合作开发邮件 (Email)' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => switchOutreachTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    outreachTab === t.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {outreachTab === 'email' && (
              <div className="space-y-3">
                {/* Email API Channel Status Banner */}
                {emailCfg?.configured ? (
                  <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-900">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        <strong>API 直发已就绪</strong> · 通道：
                        <span className="font-mono uppercase font-semibold">{emailCfg.provider}</span> · 发件人：
                        <span className="font-mono">{emailCfg.from_email}</span>
                      </span>
                    </div>
                    <span className="text-blue-700 font-medium">
                      今日已发 {emailCfg.today_sent}/{emailCfg.daily_limit} 封
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        尚未配置系统发信邮箱（{emailCfg?.unconfigured_reason || '需填 Gmail 16 位应用专用密码或 Resend API Key'}）。配置后可在此免本地邮箱一键直发。
                      </span>
                    </div>
                    {isAdmin && onGoSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setOutreachLead(null);
                          onGoSettings();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        <SettingsIcon className="w-3 h-3" /> 去配置发信邮箱 →
                      </button>
                    )}
                  </div>
                )}

                {/* Previous Email History for this Lead */}
                {leadEmailHistory.length > 0 && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 space-y-1">
                    <div className="font-semibold text-slate-700 flex items-center gap-1">
                      <History className="w-3 h-3 text-blue-600" />
                      本线索最近发信记录（共 {leadEmailHistory.length} 条）
                    </div>
                    {leadEmailHistory.slice(0, 2).map((h) => (
                      <div key={h.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          <span className={h.status === 'sent' ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>
                            [{h.status === 'sent' ? '已发' : '失败'}]
                          </span>{' '}
                          {h.to_emails} · {h.subject}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">{h.created_at}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recipient Picker (To & CC) */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">收件人邮箱 (To，可多选或手动补充)</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {String(outreachLead.emails || '')
                      .split(',')
                      .map((e) => e.trim())
                      .filter(Boolean)
                      .map((em) => {
                        const checked = selectedToEmails.includes(em);
                        return (
                          <button
                            key={em}
                            type="button"
                            onClick={() => toggleRecipientEmail(em)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono border cursor-pointer transition ${
                              checked
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                            {em}
                          </button>
                        );
                      })}
                    <input
                      value={extraToInput}
                      onChange={(e) => setExtraToInput(e.target.value)}
                      placeholder={outreachLead.emails ? '补充其他收件邮箱（逗号隔开）' : '手工输入收件邮箱（如 sales@company.com）'}
                      className="flex-1 min-w-[200px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-0.5">抄送 CC（选填）</label>
                      <input
                        value={ccInput}
                        onChange={(e) => setCcInput(e.target.value)}
                        placeholder="选填，多个邮箱用英文逗号隔开"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-0.5">附件（选填 · 报价 PDF / 画册 / Excel，≤10MB）</label>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer w-full justify-center">
                        <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                        添加附件 ({emailAttachments.length}/3)
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            handleAttachFiles(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  {emailAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {emailAttachments.map((att, idx) => (
                        <span
                          key={`${att.filename}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700"
                        >
                          <Paperclip className="w-3 h-3 text-slate-500" />
                          <span className="max-w-[200px] truncate">{att.filename}</span>
                          <span className="text-slate-400">({(att.size / 1024).toFixed(0)}KB)</span>
                          <button
                            type="button"
                            onClick={() => setEmailAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Template Switcher */}
                {emailTemplates.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                      <span className="text-xs font-semibold text-slate-600 shrink-0">套用邮件模板：</span>
                      <select
                        value={selectedEmailTemplateId || (emailTemplates[0]?.id ?? '')}
                        onChange={(e) => {
                          const id = Number(e.target.value);
                          if (outreachLead) applySavedEmailTemplate(id, outreachLead);
                        }}
                        className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-xs bg-white"
                      >
                        {emailTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.is_default ? '★ ' : ''}
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTplManagerOpen(true)}
                      className="text-xs text-blue-600 hover:underline font-medium cursor-pointer shrink-0"
                    >
                      维护介绍信模板 →
                    </button>
                  </div>
                )}

                {/* Subject */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">邮件主题 (Subject)</label>
                  <div className="flex gap-2">
                    <input
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(customSubject, 'sub')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'sub' ? '已复制 ✓' : '复制主题'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                英文话术正文（可直接微调后发送）
              </label>
              <textarea
                rows={11}
                value={customMsg}
                onChange={(e) => setCustomMsg(e.target.value)}
                className="w-full border border-slate-200 rounded-xl p-3 text-xs leading-relaxed font-sans"
              />
            </div>

            {outreachTab === 'email' && emailSendStatus && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs border flex flex-wrap items-center justify-between gap-2 ${
                  emailSendStatus.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : emailSendStatus.type === 'dup'
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                <span className="flex-1">{emailSendStatus.text}</span>
                {emailSendStatus.type === 'dup' && (
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => handleSendDirectEmail(true)}
                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    确认仍然重发
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(customMsg, 'body')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedKey === 'body' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'body' ? '已复制正文' : '复制话术'}
                </button>
                {onGoExcelQuote && (
                  <button
                    type="button"
                    onClick={() => {
                      setOutreachLead(null);
                      onGoExcelQuote();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    去做多功率 Excel 报价对比表 →
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {outreachTab !== 'email' ? (
                  cleanWaDigits(outreachLead.whatsapp) ? (
                    <a
                      href={`https://wa.me/${cleanWaDigits(outreachLead.whatsapp)}?text=${encodeURIComponent(customMsg)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (outreachLead.outreach_status === 'new') {
                          handleStatusChange(outreachLead, 'contacted');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      打开 WhatsApp 发送并标为「已发」→
                    </a>
                  ) : (
                    <span className="text-xs text-amber-700 self-center">该线索暂无 WhatsApp 号，可复制话术或先点「补录号码」</span>
                  )
                ) : (
                  <>
                    {getEffectiveRecipients().length > 0 && (
                      <a
                        href={`mailto:${encodeURIComponent(getEffectiveRecipients()[0])}?subject=${encodeURIComponent(customSubject)}&body=${encodeURIComponent(customMsg)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 text-[11px] font-medium"
                        title="备用：改用电脑本地邮箱客户端打开"
                      >
                        本地客户端
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={sendingEmail || !emailCfg?.configured || getEffectiveRecipients().length === 0}
                      onClick={() => handleSendDirectEmail(false)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      {sendingEmail ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      {sendingEmail ? '正在通过 API 发送...' : '通过 API 立即发送邮件'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Quick Edit Contact & Notes */}
      {editingLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setEditingLead(null)}>
          <form onSubmit={handleSaveEdit} className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-900 text-sm">补录联系方式与备注 — {editingLead.company_name}</h3>
              <button type="button" onClick={() => setEditingLead(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">WhatsApp（支持填 024... 或 +233... 自动标准化）</label>
              <input
                value={editForm.whatsapp}
                onChange={(e) => setEditForm({ ...editForm, whatsapp: e.target.value })}
                placeholder="+233244123456"
                className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">联系电话</label>
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">邮箱（多个用英文逗号隔开）</label>
              <input
                value={editForm.emails}
                onChange={(e) => setEditForm({ ...editForm, emails: e.target.value })}
                placeholder="sales@company.com.gh"
                className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">客户标签（英文逗号分隔，可自由增删自定义标签）</label>
              <input
                value={editForm.tags}
                onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                placeholder="独立经销商,康明斯系,S-高优目标"
                className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.auto_send_excluded}
                onChange={(e) => setEditForm({ ...editForm, auto_send_excluded: e.target.checked })}
              />
              排除出「定时自动发信」队列（只保留人工跟进）
            </label>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">跟进备注</label>
              <textarea
                rows={3}
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                placeholder="如：主要做 100-300kVA 静音康明斯，已发 EXW/CIF Tema 报价表..."
                className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                保存修改
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 5: Direct Email Send Logs */}
      {emailLogsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setEmailLogsOpen(false)}>
          <div className="bg-white rounded-2xl max-w-3xl w-full p-5 shadow-2xl space-y-4 max-h-[88vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  系统 API 直发邮件记录
                </h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  当前通道：{emailCfg?.configured ? `${emailCfg.provider.toUpperCase()} (${emailCfg.from_email})` : '未配置'} · 今日已发{' '}
                  {emailCfg?.today_sent ?? 0}/{emailCfg?.daily_limit ?? 35} 封
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && onGoSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailLogsOpen(false);
                      onGoSettings();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <SettingsIcon className="w-3.5 h-3.5" /> 发信设置
                  </button>
                )}
                <button type="button" onClick={() => setEmailLogsOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingEmailLogs ? (
                <div className="py-10 text-center text-xs text-slate-400">加载发信记录中...</div>
              ) : emailLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                  暂无系统直发记录。点任意线索右侧的「发邮件」即可免客户端发出开发信。
                </div>
              ) : (
                emailLogs.map((log) => {
                  const open = expandedLogId === log.id;
                  return (
                    <div key={log.id} className="border border-slate-200 rounded-xl p-3 bg-white space-y-1.5 text-xs">
                      <div
                        className="flex items-start justify-between gap-2 cursor-pointer"
                        onClick={() => setExpandedLogId(open ? null : log.id)}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                log.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {log.status === 'sent' ? '已发出' : '发送失败'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono uppercase">
                              {log.provider}
                            </span>
                            {log.lead_company && <span className="font-bold text-slate-900">{log.lead_company}</span>}
                            <span className="font-mono text-blue-700">{log.to_emails}</span>
                            {log.attachments?.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                                <Paperclip className="w-3 h-3" /> {log.attachments.length} 附件
                              </span>
                            )}
                          </div>
                          <div className="text-slate-700 font-medium truncate">{log.subject}</div>
                          {log.error_message && <div className="text-red-600 text-[11px]">{log.error_message}</div>}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 shrink-0">{log.created_at}</div>
                      </div>
                      {open && (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          <div className="text-[11px] text-slate-500">
                            发件人：{log.from_email} {log.cc_emails ? `· CC: ${log.cc_emails}` : ''}
                          </div>
                          {log.attachments?.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {log.attachments.map((a, i) => (
                                <span key={i} className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600">
                                  📎 {a.filename} ({(a.size / 1024).toFixed(0)}KB)
                                </span>
                              ))}
                            </div>
                          )}
                          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 bg-slate-50 rounded-lg p-3 max-h-60 overflow-y-auto">
                            {log.body_text}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Email Template Manager Modal */}
      <EmailTemplateManagerModal
        open={tplManagerOpen}
        onClose={() => setTplManagerOpen(false)}
        templates={emailTemplates}
        onTemplatesChange={(next) => setEmailTemplates(next)}
        sampleLeads={items}
        presets={presets}
        catalogProducts={catalogProducts}
        emailCfg={emailCfg}
        onToast={showToast}
      />

      {/* Email Automation Hub (Scheduler + IMAP Reply Center + Analytics) */}
      <EmailAutomationHub
        open={autoHubOpen}
        initialTab={autoHubTab}
        onClose={() => setAutoHubOpen(false)}
        presets={presets}
        onToast={showToast}
        onDataChanged={() => {
          loadAutomationBadges();
          loadLeads();
          loadEmailConfig();
        }}
      />

      {/* Safe Rate-Limited Batch Auto-Email Modal */}
      <BatchAutoEmailModal
        open={batchEmailOpen}
        onClose={() => setBatchEmailOpen(false)}
        leads={items.filter((x) => selectedIds.has(x.id))}
        templates={emailTemplates}
        presets={presets}
        catalogProducts={catalogProducts}
        emailCfg={emailCfg}
        onLeadSent={(leadId) => {
          setItems((prev) =>
            prev.map((x) => (x.id === leadId && x.outreach_status === 'new' ? { ...x, outreach_status: 'contacted' } : x))
          );
        }}
        onReloadEmailConfig={loadEmailConfig}
        onOpenTemplateManager={() => setTplManagerOpen(true)}
        onToast={showToast}
      />
    </div>
  );
};
