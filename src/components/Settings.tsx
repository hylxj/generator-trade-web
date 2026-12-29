import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Upload, Trash2, Download, ShieldCheck, KeyRound, Database, Users, UserPlus } from 'lucide-react';
import { api, resolveAssetUrl } from '../api';
import { compressImageFile } from '../utils/image';
import { AutoTextarea } from './AutoTextarea';
import { EmailSettingsCard } from './EmailSettingsCard';
import type { AuthUser, CompanyProfile } from '../types';

interface Props {
  isAdmin: boolean;
}

export const Settings: React.FC<Props> = ({ isAdmin }) => {
  const [form, setForm] = useState<CompanyProfile | null>(null);
  const [saved, setSaved] = useState(false);

  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [team, setTeam] = useState<AuthUser[]>([]);
  const [newUname, setNewUname] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newUserPwd, setNewUserPwd] = useState('');
  const [newRole, setNewRole] = useState<'sales' | 'operator' | 'admin'>('sales');
  const [teamMsg, setTeamMsg] = useState('');

  useEffect(() => {
    api.getCompany().then(setForm);
    if (isAdmin) {
      api.getUsers().then(setTeam).catch(console.error);
    }
  }, [isAdmin]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamMsg('');
    try {
      await api.createUser({ username: newUname, password: newUserPwd, display_name: newDisplay || newUname, role: newRole });
      setNewUname('');
      setNewDisplay('');
      setNewUserPwd('');
      setTeam(await api.getUsers());
      setTeamMsg('已创建新成员账号');
    } catch (err: any) {
      setTeamMsg(err?.message || '创建失败');
    }
  };

  const handleToggleUser = async (u: AuthUser) => {
    if (!u.id) return;
    await api.updateUser(u.id, { active: u.active ? 0 : 1 });
    setTeam(await api.getUsers());
  };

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

      {isAdmin ? (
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
                  <img src={resolveAssetUrl(form.logo_url)} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs text-slate-400">尚未上传公司 Logo</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.show_logo !== 0}
                    onChange={(e) => setForm({ ...form, show_logo: e.target.checked ? 1 : 0 })}
                    className="accent-blue-600"
                  />
                  单证默认显示 Logo
                </label>
              </div>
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
                  <img src={resolveAssetUrl(form.stamp_url)} alt="Company Stamp" className="max-h-full max-w-full object-contain" />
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
              <AutoTextarea
                minRows={1}
                value={form.address_en}
                onChange={(e) => setForm({ ...form, address_en: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">中文地址</label>
              <AutoTextarea
                minRows={1}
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
              <AutoTextarea
                minRows={1}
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
              <AutoTextarea
                minRows={2}
                value={form.default_warranty}
                onChange={(e) => setForm({ ...form, default_warranty: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">标准出厂测试与包装备注</label>
              <AutoTextarea
                minRows={3}
                maxHeight={460}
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
      ) : (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-xs">
          当前为业务员账号，公司抬头、收款银行、整库备份及团队账号仅管理员（admin）可修改。你可以在下方修改自己的登录密码。
        </div>
      )}

      {/* Direct API Email Configuration (Admin only) */}
      {isAdmin && <EmailSettingsCard />}

      {/* Team Management (Admin only) */}
      {isAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="font-semibold text-slate-900">团队账号与角色权限管理</h2>
              <p className="text-xs text-slate-500">业务员（sales）仅可见自己的客户和订单，且自动隐藏工厂采购底价与毛利测算</p>
            </div>
          </div>

          <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <input
              required
              placeholder="登录名 (如 sales01)"
              value={newUname}
              onChange={(e) => setNewUname(e.target.value)}
              className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="姓名 (如 小王)"
              value={newDisplay}
              onChange={(e) => setNewDisplay(e.target.value)}
              className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
            />
            <input
              required
              type="password"
              placeholder="初始密码 (≥6位)"
              value={newUserPwd}
              onChange={(e) => setNewUserPwd(e.target.value)}
              className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'sales' | 'operator' | 'admin')}
              className="border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
            >
              <option value="sales">业务员 (仅看自己客户/隐藏底价)</option>
              <option value="operator">内容运营 (视频智能体/公开资料)</option>
              <option value="admin">管理员 (全部权限)</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 text-white text-xs font-medium px-3 py-1.5 hover:bg-indigo-700 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" /> 新增账号
            </button>
          </form>
          {teamMsg && <div className="text-xs text-indigo-600 font-medium">{teamMsg}</div>}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
            {team.map((u) => (
              <div key={u.id} className="px-4 py-2.5 flex items-center justify-between bg-white">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">{u.username}</span>
                  <span className="text-slate-600">{u.display_name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${u.role === 'admin' ? 'bg-blue-50 text-blue-700' : u.role === 'operator' ? 'bg-purple-50 text-purple-700' : 'bg-slate-100 text-slate-700'}`}>
                    {u.role === 'admin' ? '管理员' : u.role === 'operator' ? '内容运营' : '业务员'}
                  </span>
                  {!u.active && <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 text-[11px]">已停用</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleUser(u)}
                  className="text-xs px-2.5 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {u.active ? '停用' : '启用'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Data Backup & Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Backup Card */}
        {isAdmin && (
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
        )}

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
