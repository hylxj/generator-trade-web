import type { CompanyProfile, Order } from '../types';
import { numberToEnglishWords } from './docI18n';

export interface ContractClause {
  title: string;
  body: string;
}

export interface ContractTemplateMeta {
  id:
    | 'full-en'
    | 'full-zh'
    | 'standard-tt'
    | 'lc-sight'
    | 'bilingual-zh-en'
    | 'compact';
  name: string;
  desc: string;
  hasFullAnnexes?: boolean;
  annexLang?: 'zh' | 'en';
  preamble: (order: Order, company: CompanyProfile | null) => string;
  buildClauses: (order: Order, company: CompanyProfile | null) => ContractClause[];
}

function fmtMoney(order: Order, val: number) {
  return `${order.currency} ${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const CONTRACT_TEMPLATES: ContractTemplateMeta[] = [
  {
    id: 'full-en',
    name: '完整正式英文合同（18条 + 3大附件｜海外新客户推荐）',
    desc: '基于你提供的律师级 18 条完整合同精译的英文正式版（已补 1,000 小时质保上限 & 放开全功率段），自动填充附件一/二/三',
    hasFullAnnexes: true,
    annexLang: 'en',
    preamble: (order, company) =>
      `THIS INTERNATIONAL SALES CONTRACT FOR DIESEL GENERATOR SETS ("Contract") is entered into by and between:\nSeller (Exporter): ${company?.name_en || 'CHENGDU DINGGANG ZHUOYUE TECHNOLOGY CO., LTD.'} (Unified Social Credit Code: ${company?.tax_id || '-'})\nBuyer (Importer): ${order.buyer_company || 'THE BUYER'} (Country/Region: ${order.buyer_country || '-'}, Reg./Tax ID: ${order.buyer_tax_id || '-'})\nTrade Terms: ${order.incoterm} ${order.incoterm === 'FOB' || order.incoterm === 'EXW' ? order.port_of_loading : order.port_of_discharge || order.port_of_loading}, Incoterms® 2020.`,
    buildClauses: (order, company) => {
      const total = Number(order.total_amount || 0);
      const portTerm = `${order.incoterm} ${order.incoterm === 'FOB' || order.incoterm === 'EXW' ? order.port_of_loading : order.port_of_discharge || order.port_of_loading}, Incoterms® 2020`;
      const marks = (order.shipping_marks || 'N/M').replace(/\n/g, ' / ');
      return [
        {
          title: 'Article 1. Parties & Legal Capacity',
          body: `1.1 Both parties confirm that they are duly incorporated and validly existing legal entities, and their signatories possess full authority to execute and perform this Contract. Prior to signing, Buyer shall provide valid corporate registration documents, tax ID, authorized signatory ID, and other reasonable KYC documents.\n1.2 Buyer warrants that all information regarding company name, address, consignee, end-user, end-use, and source of funds is true, accurate, and complete. Any change shall be notified in writing within 3 working days; Buyer shall bear all losses, delays, return shipments, or penalties caused by inaccurate information.\n1.3 Seller acts solely as seller of goods hereunder and shall not be deemed Buyer's agent, distributor, partner, or employee in the destination country.`,
        },
        {
          title: 'Article 2. Commodity, Quantity & Technical Specifications',
          body: `2.1 Commodity: Diesel Generator Set(s) and/or matching accessories. Actual models, rated/standby power, quantities, unit prices, and full technical configurations shall be governed by Annex 1 (Technical Specifications & Configuration Confirmation) and the order table above.\n2.2 Any parameter not explicitly filled in and confirmed in writing by both parties in Annex 1 shall not constitute a specific performance warranty by Seller.\n2.3 Buyer shall independently verify prior to production that the equipment matches its site conditions (altitude, ambient temperature, humidity, ventilation, fuel quality, load nature, voltage/frequency, phase, emission, and import regulations). Unless expressly agreed in Annex 1, Buyer bears confirmation responsibility for model selection and local compliance.\n2.4 No substitution of engine, alternator, or controller brand/model shall be made without Buyer's prior written consent. If a component becomes discontinued, both parties shall agree in writing on an equivalent or higher-grade alternative.\n2.5 Brochures, website images, and oral introductions are for general reference only; in case of discrepancy, this signed Contract and its Annexes prevail.\n2.6 Any OEM branding, custom paint color, special nameplate, local language labels, or special certifications must be confirmed in writing prior to production. Buyer assumes full liability for third-party IP claims arising from Buyer-supplied designs or trademarks.`,
        },
        {
          title: 'Article 3. Contract Price, Currency & Expenses',
          body: `3.1 Contract Currency: ${order.currency}. Total Contract Amount: ${fmtMoney(order, total)} (${numberToEnglishWords(total, order.currency)}). Breakdown is detailed in the order schedule and Annex 2.\n3.2 Pricing is strictly based on ${portTerm}.\n3.3 Unless expressly included in the quotation, destination port unloading charges, THC, import customs clearance, import duties/VAT, destination country certifications/registrations, inland transport, storage, and demurrage/detention shall be borne by the party responsible under the agreed Incoterms® 2020 rule.\n3.4 Once effective, price shall not be unilaterally raised due to material, FX, or freight fluctuations; any adjustment requires a mutually signed addendum.\n3.5 Any Buyer-requested change in specs, accessories, packing, or destination shall be quoted in writing for Buyer's written approval prior to execution.`,
        },
        {
          title: 'Article 4. Payment Terms & Collection Security',
          body: `4.1 Payment Terms: ${order.payment_terms || '30% T/T advance deposit within 5 banking days after contract effectiveness; 70% T/T balance payable after factory inspection documentation and prior to shipment'}. Payment is deemed completed only upon Seller's actual receipt of full, unrestricted, irrevocable funds.\n4.2 Production commences ONLY after Seller receives the advance deposit AND Buyer completes final written confirmation of all technical specs, drawings, nameplates, and packing requirements.\n4.3 Anti-Fraud Bank Account Clause: All payments shall ONLY be remitted to Seller's official corporate bank account designated in this Contract (${company?.bank_beneficiary || ''} / ${company?.bank_name || ''} / A/C: ${company?.bank_account || ''} / SWIFT: ${company?.bank_swift || ''}). Any change of bank account requires a formal written notice stamped with Seller's official company seal and verified by phone.\n4.4 Payments made to any personal account or third-party account requested via informal email or messaging apps without Seller's sealed written authorization shall NOT discharge Buyer's payment obligation.\n4.5 All remitting and intermediary bank charges outside China shall be borne by Buyer so that Seller receives the full net contract amount.\n4.6 Late payment incurs liquidated damages at 0.05% per day of the overdue amount (capped at 10%). Seller reserves the right to suspend production, shipment, or document release. If overdue exceeds 30 calendar days or Buyer repudiates payment, Seller may terminate the affected order and claim documented production, procurement, storage, and disposal losses.\n4.7 Buyer shall not unilaterally deduct or set off undisputed due payments on account of quality, after-sales, or other order disputes.`,
        },
        {
          title: 'Article 5. Production, Delivery Schedule & Shipment',
          body: `5.1 Production Lead Time: ${order.delivery_time || '25 calendar days'} counted from Seller's receipt of advance deposit and Buyer's written confirmation of all technical and customization details.\n5.2 Trade Terms: ${portTerm}. Port of Loading: ${order.port_of_loading || 'China Main Port'}; Port of Discharge: ${order.port_of_discharge || 'To be confirmed'}; Transport Mode: ${order.transport_mode || 'By Sea'}. Partial shipment and transshipment are allowed unless otherwise specified in Annex 2.\n5.3 Delays caused by Buyer's late payment, late technical confirmation, missing import permits/shipping instructions, or order changes shall extend the delivery date correspondingly, and Buyer shall bear resulting storage, re-booking, demurrage, and detention costs.\n5.4 Seller shall not be liable for carrier schedule changes, port congestion, customs inspection, or third-party transport delays beyond Seller's reasonable control.\n5.5 If Buyer fails to arrange pickup/booking after goods are ready, Seller may place goods in storage upon notice at Buyer's expense and risk.`,
        },
        {
          title: 'Article 6. Packing, Marking & Export Documents',
          body: `6.1 Seller shall provide seaworthy export-standard packaging (ISPM-15 fumigation-free plywood case or waterproof shrink film on steel skid) with moisture, rust, and shock protection. Shipping Marks: ${marks}.\n6.2 Seller shall provide export documents as listed in Annex 3 (Commercial Invoice, Packing List, B/L or AWB, Certificate of Origin if agreed, Factory Test Report, Operation Manual, Warranty Card).\n6.3 Import licenses, local certifications (e.g., SONCAP, PVOC, SABER, EPA, CE local registration), emission/energy approvals, and destination customs compliance are Buyer's responsibility unless explicitly contracted to Seller.\n6.4 Costs for document amendment or rerouting caused by Buyer-supplied errors shall be borne by Buyer.`,
        },
        {
          title: 'Article 7. Factory Inspection, Pre-Shipment Inspection & Acceptance',
          body: `7.1 Seller shall conduct 100% factory inspection including appearance, nameplate, accessories, no-load test, voltage/frequency, protection functions, and load-bank testing (0%, 25%, 50%, 75%, 100%, 110% per ISO 8528) and provide the test report/video.\n7.2 Buyer or its appointed third-party agency (e.g., SGS, BV, Intertek) may conduct pre-shipment inspection at Seller's factory with at least 5 working days' prior written notice at Buyer's expense.\n7.3 Buyer shall inspect outer packaging, quantity, model, and apparent condition within 7 calendar days after arrival at the agreed destination and notify Seller in writing with photo/video evidence and carrier records of any shortage or visible damage.\n7.4 Latent manufacturing defects shall be notified in writing within 5 working days of discovery (and within the warranty period) with running hours, photos/videos, and maintenance logs.\n7.5 Minor cosmetic blemishes or non-critical accessory discrepancies that do not affect safety or primary operation shall not justify rejection of the whole shipment or withholding of total payment.`,
        },
        {
          title: 'Article 8. Quality Warranty & After-Sales Service',
          body: `8.1 Warranty Period: 12 months from first formal commissioning, OR 18 months from Bill of Lading / delivery date, OR 1,000 accumulated running hours, WHICHEVER OCCURS FIRST. Buyer shall maintain commissioning and running-hour logs; otherwise the B/L date limit applies.\n8.2 Warranty covers failures directly caused by material or manufacturing defects under normal operation, proper installation, qualified fuel/oil, and scheduled maintenance.\n8.3 Warranty Exclusions: (1) improper installation, wiring, grounding, or operation; (2) overloading, short circuit, abnormal voltage/frequency, or phase imbalance; (3) unqualified/contaminated fuel, lubricating oil, or coolant; (4) lack of scheduled maintenance or improper long-term storage; (5) accident, fire, flood, lightning, corrosion, dust, salt spray, or extreme environment; (6) normal wear and tear & consumables (fuel/oil/air filters, belts, hoses, fuses, batteries); (7) unauthorized disassembly, modification, or repair; (8) transit/handling damage beyond Seller's responsibility; (9) violation of local safety regulations.\n8.4 Warranty claims require contract no., model/serial no., running hours, controller alarm logs, photos/videos, and maintenance records.\n8.5 For confirmed warranty defects, Seller may repair or supply free replacement parts. Seller is not obligated to accept unconditional whole-unit return or refund.\n8.6 Seller bears the reasonable supply cost of warranty spare parts; destination import duties, customs clearance, local labor, travel/accommodation, lifting/crane costs, and downtime losses are borne by Buyer.`,
        },
        {
          title: 'Article 9. Risk of Loss, Retention of Title & Insurance',
          body: `9.1 Risk of loss or damage passes in accordance with the agreed Incoterms® 2020 rule.\n9.2 Retention of Title: Legal ownership of the goods remains with Seller until Seller receives 100% of all sums due under this Contract. Retention of title does not affect the transfer of risk.\n9.3 Insurance shall be arranged according to the agreed Incoterms® 2020 rule (Seller insures under CIF/CIP; Buyer insures under FOB/CFR/EXW).`,
        },
        {
          title: 'Article 10. Buyer Obligations & Destination Compliance',
          body: `10.1 Buyer shall timely pay, confirm technical specs, provide shipping/customs details, and take delivery.\n10.2 Buyer shall verify and disclose all mandatory destination country import, certification, emission, noise, and electrical safety regulations prior to ordering.\n10.3 Buyer warrants the goods will not be used in violation of export control, economic sanctions, or anti-money laundering laws, nor resold to restricted entities/destinations.\n10.4 Buyer shall not make unauthorized use of Seller's trademarks, technical drawings, or test certificates.`,
        },
        {
          title: 'Article 11. Order Modification, Suspension, Cancellation & Rejection',
          body: `11.1 Once effective, Buyer may not unilaterally cancel the order, reduce quantity, alter key configurations, or suspend production without Seller's written agreement.\n11.2 If Buyer requests cancellation or suspension, Buyer shall compensate Seller for all documented costs incurred up to that point (completed production, procured components, custom parts, irrevocable commitments, labor, packing, storage, and disposal).\n11.3 If Buyer unjustifiably refuses delivery or payment after goods are ready, Seller may store, resell, terminate, and claim documented losses.`,
        },
        {
          title: 'Article 12. Breach of Contract & Limitation of Liability',
          body: `12.1 Either party in breach shall cure within a reasonable period upon written notice and compensate direct, foreseeable, documented losses; the claiming party shall mitigate losses.\n12.2 Neither party shall be liable for indirect, consequential, lost profit, downtime, business opportunity, goodwill, or punitive damages (except for willful misconduct, fraud, IP infringement, or confidentiality breach).\n12.3 To the maximum extent permitted by law, Seller's aggregate liability for any order shall not exceed the actual price paid by Buyer for the specific affected unit(s) giving rise to the claim.`,
        },
        {
          title: 'Article 13. Force Majeure',
          body: `13.1 Force Majeure includes severe natural disasters, war, civil unrest, government embargo, and major epidemics that are unforeseeable, unavoidable, and insurmountable (excluding ordinary price fluctuations or liquidity shortage).\n13.2 The affected party shall notify the other within 5 working days and provide official supporting certificates. If Force Majeure persists over 60 calendar days, either party may terminate the affected unperformed portion with actual costs settled fairly. Prior due payment obligations are not excused.`,
        },
        {
          title: 'Article 14. Confidentiality & Intellectual Property',
          body: `14.1 Both parties shall keep confidential all non-public commercial, pricing, technical, drawing, and supply-chain information obtained hereunder for 5 years after termination.\n14.2 All pre-existing trademarks, patents, drawings, software, and trade secrets remain the exclusive property of their respective owners.`,
        },
        {
          title: 'Article 15. Export Control, Sanctions & Anti-Bribery',
          body: `15.1 Both parties shall comply with applicable export control, customs, sanctions, AML, and anti-bribery laws.\n15.2 Seller may suspend performance and request end-user/end-use certificates if reasonable compliance risk arises, and terminate affected portions if risk cannot be mitigated.`,
        },
        {
          title: 'Article 16. Governing Law & CIETAC Arbitration',
          body: `16.1 This Contract shall be governed by and construed in accordance with the laws of the People's Republic of China (excluding Hong Kong, Macao, and Taiwan), without regard to conflict-of-law principles. The United Nations Convention on Contracts for the International Sale of Goods (CISG) is expressly excluded.\n16.2 Any dispute arising from or in connection with this Contract that cannot be resolved by friendly negotiation within 30 calendar days shall be submitted to the China International Economic and Trade Arbitration Commission (CIETAC) for arbitration in Beijing in accordance with its rules in effect. The seat of arbitration shall be Beijing, PRC. The arbitral award is final and binding upon both parties.\n16.3 Nothing herein prevents either party from applying for interim preservation measures before a competent court. Arbitration fees and reasonable attorneys' fees shall be borne as awarded by the tribunal.`,
        },
        {
          title: 'Article 17. Notices & Electronic Evidence',
          body: `17.1 Addresses, emails, phone numbers, and WhatsApp accounts listed in this Contract constitute valid channels for notices. Changes require 3 working days' prior written notice.\n17.2 Emails, instant messages, scanned signed documents, payment slips, inspection reports, photos, and videos shall be admissible as valid electronic evidence to the extent permitted by law.`,
        },
        {
          title: 'Article 18. Effectiveness, Language & Counterparts',
          body: `18.1 This Contract together with Annex 1, Annex 2, Annex 3, and confirmed addenda constitutes the entire agreement. Priority order: later signed addenda > main Contract > Annexes > Orders.\n18.2 This Contract takes effect upon signature and stamp by both authorized representatives AND receipt of the agreed advance deposit. Electronic/PDF signed counterparts carry the same legal force as originals.\n18.3 Executed in two (2) counterparts, one for each party, both having equal legal validity.`,
        },
      ];
    },
  },
  {
    id: 'full-zh',
    name: '完整正式中文合同（18条 + 3大附件｜律师级完整版）',
    desc: '完整保留你提供的 18 条中文正式签署版（已补 1,000 小时质保上限 & 放开全功率段），自动生成附件一/二/三',
    hasFullAnnexes: true,
    annexLang: 'zh',
    preamble: (order, company) =>
      `本《柴油发电机组国际货物销售合同》由以下双方于中华人民共和国依法订立：\n卖方（出口方）：${company?.name_cn || company?.name_en || '成都鼎钢卓越科技有限公司'}（统一社会信用代码：${company?.tax_id || '—'}）\n买方（进口方）：${order.buyer_company || '—'}（国家/地区：${order.buyer_country || '—'}；注册号/税号：${order.buyer_tax_id || '—'}）\n贸易术语：${order.incoterm} ${order.incoterm === 'FOB' || order.incoterm === 'EXW' ? order.port_of_loading : order.port_of_discharge || order.port_of_loading}，Incoterms® 2020。`,
    buildClauses: (order, company) => {
      const total = Number(order.total_amount || 0);
      const portTerm = `${order.incoterm} ${order.incoterm === 'FOB' || order.incoterm === 'EXW' ? order.port_of_loading : order.port_of_discharge || order.port_of_loading}，Incoterms® 2020`;
      const marks = (order.shipping_marks || 'N/M').replace(/\n/g, ' / ');
      return [
        {
          title: '第一条 合同双方及主体资格',
          body: `1.1 双方确认其均为依法设立并有效存续的主体，签署人已取得签署及履行本合同所需的完整授权。买方应在签约前向卖方提供有效的公司注册证明、税务识别资料、授权签字人身份证明及卖方合理要求的其他尽职调查资料。\n1.2 买方提供的名称、地址、注册资料、收货人、最终用户、用途及付款来源必须真实、准确、完整。上述信息发生变化的，应在变化后三个工作日内书面通知另一方。因买方资料错误、虚假或未及时更新造成的损失、延误、退运、罚款及费用，由买方承担。\n1.3 双方确认，本合同项下卖方仅为货物销售合同中的卖方；除非另有明确书面约定，卖方不因本合同而成为买方在目的国的代理人、经销商、合伙人或雇员。`,
        },
        {
          title: '第二条 产品名称、数量及技术规格',
          body: `2.1 产品名称：柴油发电机组及配套附件。实际成交型号、额定/备用功率、数量、单价、总价、配置及技术参数，以上方商品明细表及本合同附件一《柴油发电机组技术规格及配置确认表》为准。\n2.2 附件一未填写或未由双方书面确认的参数，不视为卖方作出的特定性能承诺。\n2.3 买方应在签约及投产前自行核实设备与其使用场景、当地电网条件、负载性质、海拔、环境温度、湿度、通风、燃油品质、电压频率、相数、排放及进口法规要求相匹配。除非附件明确约定，买方对选型、负载计算及目的国适用性承担确认责任。\n2.4 任何发动机、发电机、控制器及其他主要部件的品牌、型号或配置替换，均须取得买方事先书面同意；如原约定部件停产或供应中断，双方应协商同等或更高规格替代方案并以书面变更单确认。\n2.5 产品图片、宣传册、网页展示及口头介绍仅用于一般说明；如与本合同及附件不一致，以双方最后签署或确认的合同文件为准。\n2.6 买方要求贴牌、定制颜色、特殊铭牌、特殊包装、当地语言标识或认证的，应在投产前书面确认全部内容、费用及交期；由此引发的第三方知识产权争议由买方负责并承担责任。`,
        },
        {
          title: '第三条 合同价格、币种及费用',
          body: `3.1 合同币种：${order.currency}；合同总金额：${fmtMoney(order, total)}（大写：${numberToEnglishWords(total, order.currency)}）。明细详见上方清单及附件二《价格、付款及交货计划表》。\n3.2 本合同价格以 ${portTerm} 为基础。\n3.3 除报价单或附件明确列明已包含的费用外，目的港卸货费、码头操作费、进口清关费、进口关税/增值税、目的国认证注册费、当地运输、仓储及滞箱/滞港费，由按约定贸易术语应承担该费用的一方承担。\n3.4 已生效合同价格不因原材料、汇率、运费或政策变动当然变更；确需调整须经双方书面签署补充协议。\n3.5 买方要求变更配置、包装或目的地的，须经卖方核算费用与交期影响并由买方书面确认后执行。`,
        },
        {
          title: '第四条 付款方式及收款保障',
          body: `4.1 付款方式：${order.payment_terms || '电汇（T/T）：合同生效后5个银行工作日内支付30%预付款；完成生产并提供出厂检验资料后、装运/交货前支付剩余70%尾款'}。卖方实际收到足额、可自由支配且未被撤回的款项后，视为付款完成。\n4.2 卖方在收到预付款且买方完成全部技术参数、图纸、铭牌及包装要求的最终书面确认后开始安排生产；因买方延迟导致交期延误的，交货期限相应顺延。\n4.3 防诈骗收款账户条款：所有款项仅应汇入卖方在本合同中指定的对公账户（户名：${company?.bank_beneficiary || '—'}；开户行：${company?.bank_name || '—'}；账号：${company?.bank_account || '—'}；SWIFT：${company?.bank_swift || '—'}）。卖方变更收款账户须出具加盖公司公章的书面通知，并经已知电话二次核实。\n4.4 任何人员通过个人账户、社交软件或非正式邮件要求变更收款账户的，买方不得凭此付款；未经卖方盖章书面授权向个人或第三方账户付款的，不视为买方已履行付款义务。\n4.5 中国境外汇出行、中间行等银行手续费由买方承担，买方应确保卖方实际足额到账。\n4.6 买方逾期付款的，自到期次日起按逾期金额每日万分之五支付逾期违约金（累计以10%为限），卖方并有权暂停生产、发货或交单。逾期超过30个日历日或明确拒付的，卖方有权解除受影响订单并索赔已发生的生产、采购、仓储及处置损失。\n4.7 买方不得以质量、售后或其他订单争议为由，擅自扣减或抵销本合同项下无争议且已到期的货款。`,
        },
        {
          title: '第五条 生产安排、交货期限及装运',
          body: `5.1 生产周期：${order.delivery_time || '自卖方收到约定预付款且买方完成全部技术资料及定制要求确认之日起25个日历日'}。\n5.2 贸易术语：${portTerm}；装运港：${order.port_of_loading}；目的港：${order.port_of_discharge || '待确认'}；运输方式：${order.transport_mode}。分批装运与转运按附件二约定执行。\n5.3 因买方未及时付款、确认资料、提供订舱/装运指示或变更订单导致延误的，交期顺延且额外仓储、改配、滞箱/滞港费由买方承担。\n5.4 因船期调整、港口拥堵、海关查验等非卖方过错原因导致运输延误的，卖方协助处理但不承担承运人或第三方责任。\n5.5 货物备妥后买方未按期接货或提供装运指示的，卖方有权转入仓储并通知买方，由此产生的仓储、保险及搬运费用由买方承担。`,
        },
        {
          title: '第六条 包装、标识及出口单据',
          body: `6.1 卖方提供适合远洋出口运输的免熏蒸胶合板木箱（ISPM-15）或钢架防潮缠绕膜包装，采取防潮、防锈、防震固定措施。唛头：${marks}。\n6.2 卖方按附件三《装运文件及交付清单》提供商业发票、装箱单、提单、原产地证（如约定）、出厂检验报告、操作维护手册及质保文件。\n6.3 目的国进口许可、产品注册、当地认证及排放审批由买方负责办理（合同明确约定由卖方办理并计入价格的除外）。\n6.4 因买方提供单据资料错误导致的改单、改港费用由买方承担。`,
        },
        {
          title: '第七条 出厂检验、装运前检验及验收',
          body: `7.1 卖方按双方确认的技术参数及 ISO 8528 标准完成出厂检验（含外观、铭牌、附件、空载、电压频率、保护功能及 0%~110% 负载测试）并提供出厂检验报告及测试视频。\n7.2 买方可自行或委托第三方机构（如 SGS、BV、Intertek）进行装运前检验，须提前5个工作日书面通知，费用由买方承担。\n7.3 买方应在货物到达约定收货地点后7个日历日内完成外观、包装、数量及型号初检；发现短少、破损或明显不符的，须在期限内书面异议并附照片/视频及承运人记录。\n7.4 隐蔽缺陷须在发现后5个工作日内（且在质保期内）书面通知卖方并提供运行小时数、故障照片/视频及保养记录。\n7.5 不影响设备安全及主要功能的轻微外观瑕疵或非关键附件差异，不构成拒收整批货物或拒付全部货款的理由。`,
        },
        {
          title: '第八条 质量保证及售后服务',
          body: `8.1 质保期：自设备首次正式调试投入运行之日起十二（12）个月，或自提单/交货日期起十八（18）个月，或设备累计运行满一千（1,000）小时，以三者中先到者为准。买方无法提供首次调试及运行小时合理证明的，按提单日期起算规则确定。\n8.2 质保仅覆盖正常使用、正确安装、使用合格燃油机油并按手册定期保养情况下，因材料或制造工艺缺陷直接导致的故障。\n8.3 免责范围：（1）安装、接线、接地、调试或操作不当；（2）超负荷、频繁过载、短路、三相不平衡或异常电压频率；（3）使用不合格或受污染燃油、机油、冷却液；（4）未按时保养或长期停放不当；（5）事故、火灾、洪水、雷击、腐蚀、盐雾、极端环境；（6）正常磨损及易损耗材（三滤、皮带、软管、保险丝、蓄电池等）；（7）未经卖方书面同意私自拆卸、改装或维修；（8）非卖方责任造成的运输装卸损坏；（9）违反当地安全操作规程。\n8.4 申请质保须提供合同号、型号及机身序列号、累计运行小时数、控制器报警记录、故障照片/视频及保养记录。\n8.5 经确认属质保范围的，卖方选择维修或免费提供替换零件；除另有约定外，不承担整机无条件退货或退款义务。\n8.6 卖方承担质保零件合理供货成本；目的国进口关税、清关费、当地人工、现场差旅、吊装及停机损失均由买方承担。`,
        },
        {
          title: '第九条 货物风险、所有权及保险',
          body: `9.1 货物灭失、损坏风险按约定的 Incoterms® 2020 规则转移。\n9.2 所有权保留：在适用法律允许范围内，货物所有权于卖方收到本合同项下全部应付款项后转移给买方；所有权保留不影响风险转移。\n9.3 保险按所选贸易术语确定（CIF/CIP 由卖方投保；FOB/CFR/EXW 由买方自行投保）。`,
        },
        {
          title: '第十条 买方义务及目的国合规',
          body: `10.1 买方应按时付款、确认技术参数、及时提供运输清关资料并按期接货。\n10.2 买方应在下单前自行核实并书面告知目的国强制认证、排放、噪声、电压频率及电气安全要求。\n10.3 买方不得将货物用于违反出口管制、经济制裁或反洗钱规定的用途，不得向受限主体/地区转运；买方不得未经授权使用卖方商标、图纸或检测文件。`,
        },
        {
          title: '第十一条 订单变更、暂停、取消及拒收',
          body: `11.1 合同生效后，买方不得单方取消订单、减少数量、变更主要配置或暂停生产；任何变更须经双方书面确认。\n11.2 买方提出取消或暂停订单的，须赔偿卖方已发生的生产成本、已采购材料、定制件、不可撤销采购承诺、人工、包装、仓储及处置费用。\n11.3 货物备妥后买方无正当理由拒绝接货或拒付尾款的，卖方有权采取仓储、转售、解除合同及索赔措施。`,
        },
        {
          title: '第十二条 违约责任及责任限制',
          body: `12.1 任何一方违约应在收到书面通知后合理期限内补救，并赔偿直接、可预见且有凭证支持的损失；守约方应采取合理减损措施。\n12.2 在适用法律允许的最大范围内，任何一方均不对另一方的间接损失、预期利润损失、停产损失、商誉损失或惩罚性赔偿承担责任（故意、欺诈、侵权或泄密除外）。\n12.3 卖方就相关订单承担的累计赔偿责任，以买方就引发索赔的受影响货物实际支付的价款为上限。`,
        },
        {
          title: '第十三条 不可抗力',
          body: `13.1 不可抗力指不能预见、不能避免且不能克服的客观事件（含严重自然灾害、战争、动乱、政府禁令、重大疫情等），一般价格波动或资金短缺不构成不可抗力。\n13.2 受影响方须在5个工作日内通知对方并提供官方证明。不可抗力持续超过60个日历日致合同目的无法实现的，任一方可书面解除未履行部分并据实结算；事件发生前已到期付款义务不予免除。`,
        },
        {
          title: '第十四条 保密及知识产权',
          body: `14.1 双方对洽谈及履约中获知的非公开商业、价格、技术、图纸及供应链信息承担保密义务，保密期至合同终止后五（5）年。\n14.2 双方原有商标、专利、图纸、软件及技术秘密归原权利人所有，本合同不构成知识产权转让。`,
        },
        {
          title: '第十五条 出口管制、制裁及反商业贿赂',
          body: `15.1 双方应遵守适用之出口管制、海关、经济制裁、反洗钱及反商业贿赂法律法规。\n15.2 如履约存在重大合规或制裁风险，卖方有权暂停履行、要求买方提供最终用户及用途证明，风险无法排除时可解除受影响部分。`,
        },
        {
          title: '第十六条 合同适用法律及中国仲裁',
          body: `16.1 本合同适用中华人民共和国法律（不含港澳台地区法律），不适用法律冲突规范，并明确排除《联合国国际货物销售合同公约》（CISG）的适用。\n16.2 凡因本合同引起或与本合同有关的任何争议，协商30个日历日未能解决的，均应提交中国国际经济贸易仲裁委员会（CIETAC），按申请仲裁时现行有效仲裁规则在北京市进行仲裁。仲裁地为中华人民共和国北京市，仲裁语言为中文。仲裁裁决为终局，对双方均有约束力。\n16.3 本条不妨碍任一方依法向有管辖权法院申请财产保全、证据保全或临时救济。仲裁费及合理律师费由仲裁庭裁决承担。`,
        },
        {
          title: '第十七条 通知、送达及电子证据',
          body: `17.1 本合同所列地址、电子邮箱、电话及 WhatsApp 为有效通知送达方式；信息变更须提前3个工作日书面通知。\n17.2 电子邮件、即时通讯记录、电子签名、扫描件、付款凭证、检验报告及照片视频在法律允许范围内均构成有效电子证据。`,
        },
        {
          title: '第十八条 合同生效、文本及其他',
          body: `18.1 本合同及其附件一、附件二、附件三及补充协议构成完整协议。冲突时优先顺序：后签署的补充协议/变更单 > 合同正文 > 附件 > 订单。\n18.2 本合同自双方授权代表签字盖章且卖方收到约定预付款之日起生效；电子签名及双方盖章扫描件与正本具有同等法律效力。\n18.3 本合同以中文签署并以中文文本为准，一式两份，买卖双方各执一份，具有同等法律效力。`,
        },
      ];
    },
  },
  {
    id: 'standard-tt',
    name: '精简 T/T 英文正式合同（9条｜中小试单快速签约）',
    desc: '9 条精炼英文合同（1~2 页），适合中小金额首单或老客户快速签字回传',
    preamble: (order, company) =>
      `This Sales Contract ("Contract") is made and entered into by and between ${company?.name_en || 'THE SELLER'} ("Seller") and ${order.buyer_company || 'THE BUYER'} ("Buyer"). Both parties agree to buy and sell the diesel generator sets specified below under Incoterms® 2020:`,
    buildClauses: (order, company) => [
      {
        title: 'Article 1. Packing & Shipping Marks',
        body: `All generator sets and accessories shall be packed in seaworthy export-standard plywood cases (ISPM-15 fumigation-free) or steel-frame waterproof shrink-film packaging. Shipping Marks: ${(order.shipping_marks || 'N/M').replace(/\n/g, ' / ')}.`,
      },
      {
        title: 'Article 2. Shipment & Delivery Time',
        body: `Trade Terms: ${order.incoterm} ${order.incoterm === 'FOB' || order.incoterm === 'EXW' ? order.port_of_loading : order.port_of_discharge || order.port_of_loading} (Incoterms® 2020). Port of Loading: ${order.port_of_loading}; Port of Discharge: ${order.port_of_discharge || 'To be confirmed'}. Delivery Time: ${order.delivery_time || '25 working days'} counted from Seller's actual receipt of advance deposit and Buyer's final technical confirmation.`,
      },
      {
        title: 'Article 3. Payment Terms',
        body: `Payment: ${order.payment_terms || '30% T/T deposit in advance, 70% T/T balance before shipment'}. All bank charges outside China shall be borne by Buyer.`,
      },
      {
        title: 'Article 4. Factory Load Bank Test & Inspection',
        body: `100% factory load-bank testing at 0%, 25%, 50%, 75%, 100%, and 110% load per ISO 8528 prior to shipment, with test report and video provided. Third-party inspection (SGS/BV) is welcome at Buyer's expense.`,
      },
      {
        title: 'Article 5. Quality Warranty & Exclusions',
        body: `Warranty: 12 months from commissioning, 18 months from B/L date, or 1,000 running hours, whichever occurs first. Covers manufacturing defects only; excludes consumables (filters, belts, batteries), overloading, improper wiring/maintenance, and local labor/duties.`,
      },
      {
        title: 'Article 6. Shipping Documents',
        body: `Commercial Invoice, Packing List, Original/Telex Release B/L, Certificate of Origin (if requested), Factory Test Report & Operation Manual.`,
      },
      {
        title: 'Article 7. Force Majeure & CIETAC Arbitration',
        body: `Standard Force Majeure applies. Governed by PRC law (CISG excluded). Disputes unresolved within 30 days shall be submitted to CIETAC in Beijing for final and binding arbitration.`,
      },
      {
        title: 'Article 8. Effectiveness',
        body: `Effective upon signature/stamp by both parties AND receipt of the advance deposit. Scanned/PDF signed copies carry equal legal force as originals.`,
      },
    ],
  },
  {
    id: 'lc-sight',
    name: '即期信用证 (L/C at Sight) 英文正式合同',
    desc: '适用于中东、南亚、非洲等信用证签约客户，明确开证时限、UCP 600 与交单议付',
    preamble: (order, company) =>
      `This Sales Contract is executed between ${company?.name_en || 'THE SELLER'} ("Seller") and ${order.buyer_company || 'THE BUYER'} ("Buyer") under Irrevocable Documentary Letter of Credit (UCP 600 & Incoterms® 2020):`,
    buildClauses: (order, company) => [
      {
        title: 'Article 1. Packing & Marking',
        body: `Seaworthy export-standard fumigation-free plywood case (ISPM-15) or waterproof shrink film on steel skid. Shipping Marks: ${(order.shipping_marks || 'N/M').replace(/\n/g, ' / ')}.`,
      },
      {
        title: 'Article 2. Letter of Credit (L/C) Terms',
        body: `1) Buyer shall open an Irrevocable, Unrestricted L/C at Sight through a first-class international bank acceptable to Seller within 7 working days after signing, valid in China for at least 21 days after latest shipment.\n2) Governed by UCP 600; partial shipments and transshipment allowed.\n3) All bank charges outside China are borne by Buyer; charges inside China by Seller.`,
      },
      {
        title: 'Article 3. Delivery & Shipment',
        body: `Trade Terms: ${order.incoterm} (${order.port_of_loading} → ${order.port_of_discharge || 'Destination Port'}). Production time (${order.delivery_time || '30 days'}) commences upon Seller's receipt of the workable, discrepancy-free original L/C.`,
      },
      {
        title: 'Article 4. Pre-Shipment Inspection & Warranty',
        body: `100% ISO 8528 load-bank test before shipment. Warranty: ${company?.default_warranty || '12 months from B/L date or 1,000 running hours, whichever comes first.'} Excludes consumables, misuse, and destination duties/labor.`,
      },
      {
        title: 'Article 5. Required Negotiation Documents',
        body: `(1) Commercial Invoice (3 originals); (2) Packing List (3 originals); (3) Full set (3/3) Clean On-Board Ocean B/L; (4) Certificate of Origin; (5) Factory Test Report.`,
      },
      {
        title: 'Article 6. Force Majeure & CIETAC Arbitration',
        body: `Standard Force Majeure applies. Unresolved disputes shall be submitted to CIETAC in Beijing for final and binding arbitration.`,
      },
    ],
  },
  {
    id: 'bilingual-zh-en',
    name: '中英双语正式销售合同 (Bilingual SC)',
    desc: '中英文逐条对照，兼顾海外客户签约、国内工厂留档与出口退税备案',
    preamble: (order, company) =>
      `本销售合同由卖方 ${company?.name_cn || ''} (${company?.name_en || 'SELLER'}) 与买方 ${order.buyer_company || 'BUYER'} 按《2020年国际贸易术语解释通则》(Incoterms® 2020) 订立：\nThis Sales Contract is entered into by and between the Seller and the Buyer under Incoterms® 2020:`,
    buildClauses: (order, company) => [
      {
        title: '第 1 条 包装与唛头 / Packing & Shipping Marks',
        body: `货物采用免熏蒸胶合板木箱（ISPM-15）或钢架防潮缠绕膜包装。唛头 / Marks：${(order.shipping_marks || 'N/M').replace(/\n/g, ' / ')}。\nSeaworthy export-standard fumigation-free plywood case or waterproof shrink film on steel skid.`,
      },
      {
        title: '第 2 条 贸易条款与交货期 / Delivery & Shipment',
        body: `贸易条款：${order.incoterm}；起运港：${order.port_of_loading}；目的港：${order.port_of_discharge || '待确认'}。交货期：${order.delivery_time || '收到定金后25天'}，自收到预付定金且买方确认技术参数次日起算。\nDelivery time counts from Seller's receipt of deposit and final technical confirmation.`,
      },
      {
        title: '第 3 条 付款方式 / Payment Terms',
        body: `付款条件：${order.payment_terms || '30% T/T 预付定金，70% 发货前付清'}。境外银行手续费由买方承担。\nAll bank charges outside China shall be for Buyer's account.`,
      },
      {
        title: '第 4 条 出厂满载测试 / Inspection & Load Test',
        body: `出厂前按 ISO 8528 完成 0%~110% 满载测试，提供测试报告与视频。\n100% factory load-bank test (0%-110%) conducted before shipment; test report & video provided.`,
      },
      {
        title: '第 5 条 质保与免责 / Warranty & Exclusions',
        body: `质保期：调试起 12 个月、提单日起 18 个月或累计运行 1,000 小时（先到为准）。易损件、超载、违规接线及当地关税人工不在免费范围内。\nWarranty: 12 months from commissioning, 18 months from B/L date, or 1,000 running hours, whichever comes first. Excludes consumables, misuse, and local labor/duties.`,
      },
      {
        title: '第 6 条 仲裁与生效 / Arbitration & Effectiveness',
        body: `适用中国法（排除 CISG），争议提交北京 CIETAC 仲裁。双方签字盖章且收到定金后生效，扫描件与正本同等有效。\nPRC law applies (CISG excluded); disputes submitted to CIETAC Beijing. Effective upon mutual signature/stamp and receipt of deposit.`,
      },
    ],
  },
  {
    id: 'compact',
    name: '精简商务版（老客户快速复购）',
    desc: '单页精简排版，仅展示核心商品表、银行账号与简短质保说明',
    preamble: () => '',
    buildClauses: () => [],
  },
];

export function getContractTemplate(id?: string): ContractTemplateMeta {
  return CONTRACT_TEMPLATES.find((t) => t.id === id) || CONTRACT_TEMPLATES[0];
}

export function parseCustomClauses(raw?: string): ContractClause[] | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return null;
  } catch {
    return null;
  }
}
