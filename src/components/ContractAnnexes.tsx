import React from 'react';
import type { DocTheme } from '../data/themes';
import { numberToEnglishWords } from '../data/docI18n';
import type { CompanyProfile, Order } from '../types';

interface Props {
  lang: 'zh' | 'en';
  order: Order;
  company: CompanyProfile | null;
  grandTotal: number;
  theme: DocTheme;
  docDate: string;
}

export const ContractAnnexes: React.FC<Props> = ({ lang, order, company, grandTotal, theme, docDate }) => {
  const items = order.items || [];
  const zh = lang === 'zh';
  const fmt = (n: number) =>
    `${order.currency} ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Parse deposit percentage from payment_terms (defaults to 50% / 50%)
  const pctMatch = String(order.payment_terms || '').match(/(\d{1,3})\s*%/);
  const rawPct = pctMatch ? Number(pctMatch[1]) : 50;
  const depositPct = rawPct >= 1 && rawPct <= 100 ? rawPct : 50;
  const balancePct = 100 - depositPct;
  const depositAmt = Number((grandTotal * (depositPct / 100)).toFixed(2));
  const balanceAmt = Number((grandTotal - depositAmt).toFixed(2));

  return (
    <div className="mt-6 space-y-6 border-t-2 pt-5" style={{ borderColor: theme.primary }}>
      {/* ANNEX 1: Technical Specifications & Configuration Confirmation */}
      <div className="print-avoid-break space-y-2">
        <div
          className="px-3 py-1.5 rounded-md text-xs font-extrabold"
          style={{ backgroundColor: theme.badgeBg, color: theme.textAccent }}
        >
          {zh
            ? '附件一：柴油发电机组技术规格及配置确认表'
            : 'ANNEX 1: DIESEL GENERATOR SET TECHNICAL SPECIFICATIONS & CONFIGURATION CONFIRMATION'}
        </div>
        <p className="text-[10px] text-slate-500">
          {zh
            ? '本附件为合同不可分割的组成部分。经买方确认后，任何关键参数变更均须双方书面同意。'
            : 'This Annex forms an integral part of the Contract. Upon Buyer confirmation, any modification to key specifications requires mutual written agreement.'}
        </p>

        <table className="w-full text-[10.5px] border-collapse border" style={{ borderColor: theme.border }}>
          <thead>
            <tr style={{ backgroundColor: theme.primaryLight, color: theme.textAccent }}>
              <th className="border px-2 py-1.5 text-left" style={{ borderColor: theme.border }}>
                {zh ? '项号 / 型号' : 'No. / Model'}
              </th>
              <th className="border px-2 py-1.5 text-left" style={{ borderColor: theme.border }}>
                {zh ? '品名与完整技术配置（功率/发动机/电球/电压频率/控制器）' : 'Commodity & Technical Configuration (Power / Engine / Alternator / Voltage & Freq / Controller)'}
              </th>
              <th className="border px-2 py-1.5 text-left" style={{ borderColor: theme.border }}>
                {zh ? '包装与净毛重/体积' : 'Packing & Weight / CBM'}
              </th>
              <th className="border px-2 py-1.5 text-right" style={{ borderColor: theme.border }}>
                {zh ? '数量' : 'Qty'}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td className="border px-2 py-1.5 align-top font-mono font-semibold" style={{ borderColor: theme.border }}>
                  #{i + 1} {it.sku}
                </td>
                <td className="border px-2 py-1.5 align-top" style={{ borderColor: theme.border }}>
                  <div className="font-semibold text-slate-900">{zh ? it.name_cn || it.name_en : it.name_en}</div>
                  <div className="text-slate-600 mt-0.5">{it.specs || (zh ? '按卖方标准配置' : 'Per Seller standard spec')}</div>
                </td>
                <td className="border px-2 py-1.5 align-top text-slate-600" style={{ borderColor: theme.border }}>
                  <div>{it.packing_type}</div>
                  <div>
                    N.W. {it.nw_unit}kg / G.W. {it.gw_unit}kg / {it.cbm_unit} CBM
                  </div>
                </td>
                <td className="border px-2 py-1.5 align-top text-right font-semibold whitespace-nowrap" style={{ borderColor: theme.border }}>
                  {it.quantity} {it.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-2 text-[10.5px] bg-slate-50 border border-slate-200 rounded p-2.5">
          <div>
            <b>{zh ? '出厂负载测试标准：' : 'Factory Load Test Standard: '}</b>
            {zh ? 'ISO 8528（0%/25%/50%/75%/100%/110% 满载测试，提供测试报告及视频）' : 'ISO 8528 (0%/25%/50%/75%/100%/110% load bank test with report & video)'}
          </div>
          <div>
            <b>{zh ? '随机标准附件：' : 'Standard Accessories: '}</b>
            {zh ? '操作维护手册、电气原理图、随车工具包、免维护蓄电池' : 'Operation manual, wiring diagram, tool kit, maintenance-free battery'}
          </div>
        </div>
      </div>

      {/* ANNEX 2: Price, Payment & Delivery Schedule */}
      <div className="print-avoid-break space-y-2">
        <div
          className="px-3 py-1.5 rounded-md text-xs font-extrabold"
          style={{ backgroundColor: theme.badgeBg, color: theme.textAccent }}
        >
          {zh ? '附件二：价格、付款及交货计划表' : 'ANNEX 2: PRICE, PAYMENT & DELIVERY SCHEDULE'}
        </div>

        <table className="w-full text-[10.5px] border-collapse border" style={{ borderColor: theme.border }}>
          <tbody>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50 w-44" style={{ borderColor: theme.border }}>
                {zh ? '合同总金额 / 币种' : 'Total Contract Value / Currency'}
              </td>
              <td className="border px-2.5 py-1.5 font-bold" style={{ borderColor: theme.border }}>
                {fmt(grandTotal)} ({numberToEnglishWords(grandTotal, order.currency)})
              </td>
            </tr>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50" style={{ borderColor: theme.border }}>
                {zh ? '付款方式与比例' : 'Payment Terms & Breakdown'}
              </td>
              <td className="border px-2.5 py-1.5" style={{ borderColor: theme.border }}>
                <div>{order.payment_terms}</div>
                <div className="text-slate-500 text-[10px]">
                  {balancePct > 0
                    ? zh
                      ? `参考分期（按${depositPct}%/${balancePct}%）：预付定金 ${fmt(depositAmt)}；装运前尾款 ${fmt(balanceAmt)}`
                      : `Reference (${depositPct}%/${balancePct}%): ${depositPct}% Deposit ${fmt(depositAmt)}; ${balancePct}% Balance ${fmt(balanceAmt)}`
                    : zh
                      ? `参考付款（100%全款预付）：${fmt(grandTotal)}`
                      : `Reference (100% Prepayment): ${fmt(grandTotal)}`}
                </div>
              </td>
            </tr>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50" style={{ borderColor: theme.border }}>
                {zh ? '贸易术语及装运港口' : 'Incoterms & Ports'}
              </td>
              <td className="border px-2.5 py-1.5" style={{ borderColor: theme.border }}>
                {order.incoterm} ({order.port_of_loading} → {order.port_of_discharge || (zh ? '待确认' : 'TBD')}), Incoterms® 2020 | {order.transport_mode}
              </td>
            </tr>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50" style={{ borderColor: theme.border }}>
                {zh ? '生产周期与交货期' : 'Production Lead Time'}
              </td>
              <td className="border px-2.5 py-1.5" style={{ borderColor: theme.border }}>
                {order.delivery_time}
              </td>
            </tr>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50" style={{ borderColor: theme.border }}>
                {zh ? '分批装运 / 转运' : 'Partial Shipment / Transshipment'}
              </td>
              <td className="border px-2.5 py-1.5" style={{ borderColor: theme.border }}>
                {zh ? '允许分批装运；允许转运（除非另有书面禁止）' : 'Allowed unless otherwise prohibited in writing'}
              </td>
            </tr>
            <tr>
              <td className="border px-2.5 py-1.5 font-semibold bg-slate-50" style={{ borderColor: theme.border }}>
                {zh ? '卖方指定对公收款账户' : 'Seller Designated Corporate Bank'}
              </td>
              <td className="border px-2.5 py-1.5 font-mono text-[10px]" style={{ borderColor: theme.border }}>
                {company?.bank_beneficiary} | {company?.bank_name} | A/C: {company?.bank_account} | SWIFT: {company?.bank_swift}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ANNEX 3: Shipping Documents Checklist */}
      <div className="print-avoid-break space-y-2">
        <div
          className="px-3 py-1.5 rounded-md text-xs font-extrabold"
          style={{ backgroundColor: theme.badgeBg, color: theme.textAccent }}
        >
          {zh ? '附件三：装运文件及交付清单' : 'ANNEX 3: SHIPPING DOCUMENTS & DELIVERY CHECKLIST'}
        </div>

        <table className="w-full text-[10.5px] border-collapse border" style={{ borderColor: theme.border }}>
          <thead>
            <tr style={{ backgroundColor: theme.primaryLight, color: theme.textAccent }}>
              <th className="border px-2 py-1 text-left w-10" style={{ borderColor: theme.border }}>#</th>
              <th className="border px-2 py-1 text-left" style={{ borderColor: theme.border }}>
                {zh ? '文件 / 交付项目' : 'Document / Deliverable'}
              </th>
              <th className="border px-2 py-1 text-left" style={{ borderColor: theme.border }}>
                {zh ? '提供方式 / 备注' : 'Provision & Remarks'}
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              [zh ? '商业发票 (Commercial Invoice)' : 'Commercial Invoice (CI)', zh ? '提供（正本/电子版，盖章）' : 'Provided (Signed & Stamped)'],
              [zh ? '装箱单 (Packing List)' : 'Packing List (PL)', zh ? '提供（含件数、净重、毛重、体积）' : 'Provided (Pkgs, N.W., G.W., CBM)'],
              [zh ? '海运提单 / 空运单 (B/L or AWB)' : 'Bill of Lading / Air Waybill', zh ? '全套正本或电放提单（收齐尾款后放单）' : 'Full set Original or Telex Release upon balance payment'],
              [zh ? '原产地证书 (CO / Form E)' : 'Certificate of Origin (CO / Form E)', zh ? '按需提供（如有特殊产地证要求须签约前确认）' : 'Provided upon request (confirm form type prior to shipment)'],
              [zh ? '出厂满载检验报告及测试视频' : 'Factory Load-Bank Test Report & Video', zh ? '提供（ISO 8528 0%~110% 负载测试）' : 'Provided (ISO 8528 0%-110% load test)'],
              [zh ? '操作与维护手册 & 质保文件' : 'Operation Manual & Warranty Certificate', zh ? '提供（英文版随箱/电子版）' : 'Provided (English hardcopy & PDF)'],
            ].map(([name, remark], idx) => (
              <tr key={idx}>
                <td className="border px-2 py-1" style={{ borderColor: theme.border }}>{idx + 1}</td>
                <td className="border px-2 py-1 font-medium" style={{ borderColor: theme.border }}>{name}</td>
                <td className="border px-2 py-1 text-slate-600" style={{ borderColor: theme.border }}>{remark}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-[10px] text-slate-400 text-right">
          {zh ? `本附件与主合同同日签署生效（日期：${docDate}）` : `Executed together with the main Contract on ${docDate}.`}
        </div>
      </div>
    </div>
  );
};
