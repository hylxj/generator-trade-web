import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Upload, Trash2, Download, ShieldCheck, KeyRound, Database } from 'lucide-react';
import { api } from '../api';
import { compressImageFile } from '../utils/image';
import type { CompanyProfile } from '../types';

export const Settings: React.FC = () => {
  const [form, setForm] = useState<CompanyProfile | null>(null);
  const [saved, setSaved] = useState(false);

  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    api.getCompany().then(setForm);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    await api.updateCompany(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleUploadImage = async (field: 'logo_url' | 'stamp_url', file?: File) => {
    if (!file || !form) return;
    const dataUrl = await compressImageFile(file, {
      maxWidth: field === 'logo_url' ? 420 : 360,
      maxHeight: field === 'logo_url' ? 180 : 360,
      preserveAlpha: true,
    });
    setForm({ ...form, [field]: dataUrl });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd.length < 6) {
      setPwdMsg({ type: 'err', text: '新密码长度不能少于 6 位' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg({ type: 'err', text: '两次输入的新密码不一致' });
      return;
    }
    try {
      await api.changePassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdMsg({ type: 'ok', text: '登录密码已修改生效，请妥善保管新密码' });
    } catch (err: any) {
      setPwdMsg({ type: 'err', text: err?.message || '修改失败' });
    }
  };

  if (!form) return <div className="p-8 text-slate-400">加载公司设置中...</div>;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">公司抬头、电子签章与系统安全</h1>
        <p className="text-sm text-slate-500 mt-1">
          这里维护的公司 Logo、电子公章和银行信息会自动应用到全部 7 套外贸单证与正式合同中
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-6">
        {/* Logo & Stamp Upload */}
        <div>
          <h2 className="font-semibold text-slate-900 pb-2 border-b border-slate-100 mb-4">公司 Logo 与电子公章 / 签名图</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Logo */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-800">公司 Logo</div>
                  <div className="text-[11px] text-slate-400">印在所有单证左上角，推荐横版透明底 PNG</div>
                </div>
                {form.logo_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logo_url: '' })}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="移除 Logo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="h-24 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center p-2 overflow-hidden">
                {form.logo_url ? (
                  <img src={form.logo_url} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs text-slate-400">尚未上传公司 Logo</span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                选择图片上传
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage('logo_url', e.target.files?.[0])}
                />
              </label>
            </div>

            {/* Electronic Stamp */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-800">电子公章 / 英文条形章 / 签名</div>
                  <div className="text-[11px] text-slate-400">自动加盖在 PI/合同/CI 卖方签章区（推荐透明底 PNG）</div>
                </div>
                {form.stamp_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, stamp_url: '' })}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="移除电子章"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="h-24 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center p-2 overflow-hidden">
                {form.stamp_url ? (
                  <img src={form.stamp_url} alt="Company Stamp" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs text-slate-400">尚未上传电子公章 / 签名图</span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                选择图片上传
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage('stamp_url', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Basic Info */}
        <div>
          <h2 className="font-semibold text-slate-900 pb-2 border-b border-slate-100 mb-4">公司基本信息</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">出口公司英文名</label>
              <input
                value={form.name_en}
                onChange={(e) => setForm({ ...form, name_en: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">出口公司中文名（报关单/委托书用）</label>
              <input
                value={form.name_cn}
                onChange={(e) => setForm({ ...form, name_cn: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">英文地址</label>
              <input
                value={form.address_en}
                onChange={(e) => setForm({ ...form, address_en: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">中文地址</label>
              <input
                value={form.address_cn}
                onChange={(e) => setForm({ ...form, address_cn: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">业务联系人</label>
              <input
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">联系电话 / WhatsApp</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">联系邮箱</label>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">公司网站</label>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">统一社会信用代码 / 税号</label>
              <input
                value={form.tax_id}
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">海关十位编码（报关用）</label>
              <input
                value={form.customs_code}
                onChange={(e) => setForm({ ...form, customs_code: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
        </div>

        {/* Bank */}
        <div>
          <h2 className="font-semibold text-slate-900 pb-2 border-b border-slate-100 mb-4">美金 / 外汇收款银行信息（自动印在 PI / 合同 / CI）</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Beneficiary 收款人户名</label>
              <input
                value={form.bank_beneficiary}
                onChange={(e) => setForm({ ...form, bank_beneficiary: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank Name 开户行</label>
              <input
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Account No. 账号</label>
              <input
                value={form.bank_account}
                onChange={(e) => setForm({ ...form, bank_account: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">SWIFT Code</label>
              <input
                value={form.bank_swift}
                onChange={(e) => setForm({ ...form, bank_swift: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank Address 银行地址</label>
              <input
                value={form.bank_address}
                onChange={(e) => setForm({ ...form, bank_address: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Warranty & Terms */}
        <div>
          <h2 className="font-semibold text-slate-900 pb-2 border-b border-slate-100 mb-4">发电机默认质保与标准条款</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">质保条款 (Warranty)</label>
              <input
                value={form.default_warranty}
                onChange={(e) => setForm({ ...form, default_warranty: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">标准出厂测试与包装备注</label>
              <textarea
                rows={3}
                value={form.default_terms}
                onChange={(e) => setForm({ ...form, default_terms: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          {saved && (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-600 font-medium">
              <CheckCircle2 className="w-4 h-4" /> 已保存生效
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            保存公司与签章配置
          </button>
        </div>
      </form>

      {/* Data Backup & Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Backup Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-600" />
            <h2 className="font-semibold text-slate-900">数据库一键备份</h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            建议每周或每次大额签约后下载一份备份到本地电脑保存。SQLite 原文件（.db）可直接用于服务器恢复；JSON 文件便于归档查阅。
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <a
              href={api.getBackupDownloadUrl('db')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              下载完整数据库 (.db)
            </a>
            <a
              href={api.getBackupDownloadUrl('json')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              导出数据快照 (.json)
            </a>
          </div>
        </div>

        {/* Password Card */}
        <form onSubmit={handleChangePassword} className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="font-semibold text-slate-900">修改登录密码</h2>
          </div>
          <div className="space-y-2.5">
            <input
              type="password"
              required
              placeholder="当前密码"
              value={oldPwd}
              onChange={(e) => setOldPwd(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              placeholder="新密码（至少 6 位）"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              placeholder="确认新密码"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          {pwdMsg && (
            <div className={`text-xs font-medium ${pwdMsg.type === 'ok' ? 'text-emerald-600' : 'text-red-600'}`}>
              {pwdMsg.text}
            </div>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            更新登录密码
          </button>
        </form>
      </div>
    </div>
  );
};
