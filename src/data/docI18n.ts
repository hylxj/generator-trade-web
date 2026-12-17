export interface DocLanguagePack {
  code: string;
  label: string;
  dir?: 'ltr' | 'rtl';
  titles: {
    quotation: string;
    pi: string;
    sc: string;
    ci: string;
    pl: string;
    customs: string;
    auth: string;
  };
  fields: {
    seller: string;
    buyer: string;
    docNo: string;
    date: string;
    refNo: string;
    incoterm: string;
    currency: string;
    portLoading: string;
    portDischarge: string;
    transport: string;
    paymentTerms: string;
    deliveryTime: string;
    validity: string;
    shippingMarks: string;
    blNo: string;
    vessel: string;
    countryOfOrigin: string;
    originValue: string;
    itemNo: string;
    sku: string;
    description: string;
    hsCode: string;
    qty: string;
    unit: string;
    unitPrice: string;
    amount: string;
    packing: string;
    packages: string;
    netWeight: string;
    grossWeight: string;
    volume: string;
    subtotal: string;
    freight: string;
    insurance: string;
    discount: string;
    grandTotal: string;
    amountInWords: string;
    bankDetails: string;
    termsNotes: string;
    warranty: string;
    sellerSig: string;
    buyerSig: string;
    totalSummary: string;
  };
}

export const DOC_LANGUAGES: DocLanguagePack[] = [
  {
    code: 'en',
    label: 'English',
    titles: {
      quotation: 'QUOTATION',
      pi: 'PROFORMA INVOICE',
      sc: 'SALES CONTRACT',
      ci: 'COMMERCIAL INVOICE',
      pl: 'PACKING LIST',
      customs: 'EXPORT CUSTOMS DECLARATION (DRAFT)',
      auth: 'POWER OF ATTORNEY FOR CUSTOMS CLEARANCE',
    },
    fields: {
      seller: 'SELLER / EXPORTER',
      buyer: 'BUYER / CONSIGNEE',
      docNo: 'Document No.',
      date: 'Date',
      refNo: 'Reference No.',
      incoterm: 'Trade Terms',
      currency: 'Currency',
      portLoading: 'Port of Loading',
      portDischarge: 'Port of Discharge',
      transport: 'Shipment By',
      paymentTerms: 'Payment Terms',
      deliveryTime: 'Delivery Time',
      validity: 'Validity',
      shippingMarks: 'Shipping Marks',
      blNo: 'B/L No.',
      vessel: 'Vessel / Voyage',
      countryOfOrigin: 'Country of Origin',
      originValue: 'P.R. China',
      itemNo: '#',
      sku: 'Model / SKU',
      description: 'Description & Technical Specifications',
      hsCode: 'HS Code',
      qty: 'Qty',
      unit: 'Unit',
      unitPrice: 'Unit Price',
      amount: 'Amount',
      packing: 'Packing',
      packages: 'Pkgs',
      netWeight: 'N.W. (kg)',
      grossWeight: 'G.W. (kg)',
      volume: 'CBM (m³)',
      subtotal: 'Subtotal',
      freight: 'Ocean/Air Freight',
      insurance: 'Insurance',
      discount: 'Discount',
      grandTotal: 'TOTAL AMOUNT',
      amountInWords: 'Amount in Words',
      bankDetails: 'BENEFICIARY BANK INFORMATION',
      termsNotes: 'TERMS & REMARKS',
      warranty: 'Warranty',
      sellerSig: 'Authorized Signature (Seller)',
      buyerSig: 'Confirmed & Accepted (Buyer)',
      totalSummary: 'TOTAL',
    },
  },
  {
    code: 'zh',
    label: '简体中文',
    titles: {
      quotation: '出口报价单',
      pi: '形式发票 (PI)',
      sc: '外贸销售合同',
      ci: '商业发票 (CI)',
      pl: '装箱单 (PL)',
      customs: '中华人民共和国海关出口货物报关单（草单）',
      auth: '代理报关委托书',
    },
    fields: {
      seller: '卖方 / 出口商',
      buyer: '买方 / 收货人',
      docNo: '单据编号',
      date: '日期',
      refNo: '关联单号',
      incoterm: '贸易条款',
      currency: '币种',
      portLoading: '起运港',
      portDischarge: '目的港',
      transport: '运输方式',
      paymentTerms: '付款方式',
      deliveryTime: '交货期',
      validity: '报价有效期',
      shippingMarks: '唛头',
      blNo: '提单号',
      vessel: '船名/航次',
      countryOfOrigin: '原产国',
      originValue: '中国 (P.R. China)',
      itemNo: '项号',
      sku: '型号 / 货号',
      description: '品名及技术规格',
      hsCode: 'HS 编码',
      qty: '数量',
      unit: '单位',
      unitPrice: '单价',
      amount: '总价',
      packing: '包装方式',
      packages: '件数',
      netWeight: '净重(kg)',
      grossWeight: '毛重(kg)',
      volume: '体积(CBM)',
      subtotal: '货值小计',
      freight: '运费',
      insurance: '保险费',
      discount: '折扣优惠',
      grandTotal: '总计金额',
      amountInWords: '金额大写',
      bankDetails: '收款银行信息',
      termsNotes: '条款与备注',
      warranty: '质保条款',
      sellerSig: '卖方签章',
      buyerSig: '买方确认签章',
      totalSummary: '合计',
    },
  },
  {
    code: 'es',
    label: 'Español 西班牙语',
    titles: {
      quotation: 'COTIZACIÓN',
      pi: 'FACTURA PROFORMA',
      sc: 'CONTRATO DE VENTA',
      ci: 'FACTURA COMERCIAL',
      pl: 'LISTA DE EMPAQUE',
      customs: 'DECLARACIÓN DE ADUANA (BORRADOR)',
      auth: 'AUTORIZACIÓN ADUANERA',
    },
    fields: {
      seller: 'VENDEDOR / EXPORTADOR',
      buyer: 'COMPRADOR / CONSIGNATARIO',
      docNo: 'N.º de Documento',
      date: 'Fecha',
      refNo: 'Referencia',
      incoterm: 'Incoterms',
      currency: 'Moneda',
      portLoading: 'Puerto de Carga',
      portDischarge: 'Puerto de Destino',
      transport: 'Transporte',
      paymentTerms: 'Condiciones de Pago',
      deliveryTime: 'Plazo de Entrega',
      validity: 'Validez',
      shippingMarks: 'Marcas de Envío',
      blNo: 'N.º B/L',
      vessel: 'Buque / Viaje',
      countryOfOrigin: 'País de Origen',
      originValue: 'R.P. China',
      itemNo: '#',
      sku: 'Modelo',
      description: 'Descripción y Especificaciones',
      hsCode: 'Código HS',
      qty: 'Cant.',
      unit: 'Unidad',
      unitPrice: 'Precio Unit.',
      amount: 'Importe',
      packing: 'Embalaje',
      packages: 'Bultos',
      netWeight: 'P. Neto (kg)',
      grossWeight: 'P. Bruto (kg)',
      volume: 'Volumen (m³)',
      subtotal: 'Subtotal',
      freight: 'Flete',
      insurance: 'Seguro',
      discount: 'Descuento',
      grandTotal: 'IMPORTE TOTAL',
      amountInWords: 'Importe en Letras',
      bankDetails: 'DATOS BANCARIOS DEL BENEFICIARIO',
      termsNotes: 'TÉRMINOS Y OBSERVACIONES',
      warranty: 'Garantía',
      sellerSig: 'Firma del Vendedor',
      buyerSig: 'Firma del Comprador',
      totalSummary: 'TOTAL',
    },
  },
  {
    code: 'fr',
    label: 'Français 法语',
    titles: {
      quotation: 'DEVIS COMMERCIAL',
      pi: 'FACTURE PROFORMA',
      sc: 'CONTRAT DE VENTE',
      ci: 'FACTURE COMMERCIALE',
      pl: 'LISTE DE COLISAGE',
      customs: 'DÉCLARATION EN DOUANE (BROUILLON)',
      auth: 'MANDAT DE DÉDOUANEMENT',
    },
    fields: {
      seller: 'VENDEUR / EXPORTATEUR',
      buyer: 'ACHETEUR / DESTINATAIRE',
      docNo: 'N° Document',
      date: 'Date',
      refNo: 'Référence',
      incoterm: 'Incoterm',
      currency: 'Devise',
      portLoading: 'Port d’Embarquement',
      portDischarge: 'Port de Destination',
      transport: 'Transport',
      paymentTerms: 'Conditions de Paiement',
      deliveryTime: 'Délai de Livraison',
      validity: 'Validité',
      shippingMarks: 'Marques d’Expédition',
      blNo: 'N° Connaissement',
      vessel: 'Navire / Voyage',
      countryOfOrigin: 'Pays d\'Origine',
      originValue: 'R.P. Chine',
      itemNo: '#',
      sku: 'Modèle',
      description: 'Désignation & Spécifications',
      hsCode: 'Code SH',
      qty: 'Qté',
      unit: 'Unité',
      unitPrice: 'Prix Unit.',
      amount: 'Montant',
      packing: 'Emballage',
      packages: 'Colis',
      netWeight: 'Poids Net (kg)',
      grossWeight: 'Poids Brut (kg)',
      volume: 'Volume (m³)',
      subtotal: 'Sous-total',
      freight: 'Fret',
      insurance: 'Assurance',
      discount: 'Remise',
      grandTotal: 'MONTANT TOTAL',
      amountInWords: 'Montant en Lettres',
      bankDetails: 'COORDONNÉES BANCAIRES',
      termsNotes: 'CONDITIONS & REMARQUES',
      warranty: 'Garantie',
      sellerSig: 'Signature du Vendeur',
      buyerSig: 'Signature de l’Acheteur',
      totalSummary: 'TOTAL',
    },
  },
  {
    code: 'de',
    label: 'Deutsch 德语',
    titles: {
      quotation: 'ANGEBOT',
      pi: 'PROFORMA-RECHNUNG',
      sc: 'KAUFVERTRAG',
      ci: 'HANDELSRECHNUNG',
      pl: 'PACKLISTE',
      customs: 'AUSFUHRANMELDUNG (ENTWURF)',
      auth: 'ZOLLVOLLMACHT',
    },
    fields: {
      seller: 'VERKÄUFER / EXPORTEUR',
      buyer: 'KÄUFER / EMPFÄNGER',
      docNo: 'Beleg-Nr.',
      date: 'Datum',
      refNo: 'Referenz-Nr.',
      incoterm: 'Lieferbedingungen',
      currency: 'Währung',
      portLoading: 'Verladehafen',
      portDischarge: 'Bestimmungshafen',
      transport: 'Versandart',
      paymentTerms: 'Zahlungsbedingungen',
      deliveryTime: 'Lieferzeit',
      validity: 'Gültigkeit',
      shippingMarks: 'Versandmarkierung',
      blNo: 'B/L-Nr.',
      vessel: 'Schiff / Reise',
      countryOfOrigin: 'Ursprungsland',
      originValue: 'VR China',
      itemNo: 'Pos.',
      sku: 'Modell',
      description: 'Artikelbeschreibung & Spezifikation',
      hsCode: 'HS-Code',
      qty: 'Menge',
      unit: 'Einheit',
      unitPrice: 'Einzelpreis',
      amount: 'Betrag',
      packing: 'Verpackung',
      packages: 'Packstücke',
      netWeight: 'Netto (kg)',
      grossWeight: 'Brutto (kg)',
      volume: 'Volumen (m³)',
      subtotal: 'Zwischensumme',
      freight: 'Fracht',
      insurance: 'Versicherung',
      discount: 'Rabatt',
      grandTotal: 'GESAMTBETRAG',
      amountInWords: 'Betrag in Worten',
      bankDetails: 'BANKVERBINDUNG',
      termsNotes: 'BEDINGUNGEN & HINWEISE',
      warranty: 'Garantie',
      sellerSig: 'Unterschrift Verkäufer',
      buyerSig: 'Unterschrift Käufer',
      totalSummary: 'GESAMT',
    },
  },
  {
    code: 'ru',
    label: 'Русский 俄语',
    titles: {
      quotation: 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ',
      pi: 'ПРОФОРМА-ИНВОЙС',
      sc: 'КОНТРАКТ КУПЛИ-ПРОДАЖИ',
      ci: 'КОММЕРЧЕСКИЙ ИНВОЙС',
      pl: 'УПАКОВОЧНЫЙ ЛИСТ',
      customs: 'ТАМОЖЕННАЯ ДЕКЛАРАЦИЯ (ЧЕРНОВИК)',
      auth: 'ДОВЕРЕННОСТЬ НА ТАМОЖЕННОЕ ОФОРМЛЕНИЕ',
    },
    fields: {
      seller: 'ПРОДАВЕЦ / ЭКСПОРТЁР',
      buyer: 'ПОКУПАТЕЛЬ / ПОЛУЧАТЕЛЬ',
      docNo: '№ документа',
      date: 'Дата',
      refNo: 'Ссылка',
      incoterm: 'Условия поставки',
      currency: 'Валюта',
      portLoading: 'Порт погрузки',
      portDischarge: 'Порт назначения',
      transport: 'Транспорт',
      paymentTerms: 'Условия оплаты',
      deliveryTime: 'Срок поставки',
      validity: 'Срок действия',
      shippingMarks: 'Маркировка',
      blNo: '№ коносамента',
      vessel: 'Судно / Рейс',
      countryOfOrigin: 'Страна происхождения',
      originValue: 'КНР (Китай)',
      itemNo: '№',
      sku: 'Модель',
      description: 'Наименование и характеристики',
      hsCode: 'Код ТН ВЭД',
      qty: 'Кол-во',
      unit: 'Ед.',
      unitPrice: 'Цена',
      amount: 'Сумма',
      packing: 'Упаковка',
      packages: 'Мест',
      netWeight: 'Нетто (кг)',
      grossWeight: 'Брутто (кг)',
      volume: 'Объём (м³)',
      subtotal: 'Подытог',
      freight: 'Фрахт',
      insurance: 'Страхование',
      discount: 'Скидка',
      grandTotal: 'ИТОГО К ОПЛАТЕ',
      amountInWords: 'Сумма прописью',
      bankDetails: 'БАНКОВСКИЕ РЕКВИЗИТЫ',
      termsNotes: 'УСЛОВИЯ И ПРИМЕЧАНИЯ',
      warranty: 'Гарантия',
      sellerSig: 'Подпись Продавца',
      buyerSig: 'Подпись Покупателя',
      totalSummary: 'ИТОГО',
    },
  },
  {
    code: 'pt',
    label: 'Português 葡萄牙语',
    titles: {
      quotation: 'COTAÇÃO',
      pi: 'FATURA PROFORMA',
      sc: 'CONTRATO DE VENDA',
      ci: 'FATURA COMERCIAL',
      pl: 'LISTA DE EMBALAGEM',
      customs: 'DECLARAÇÃO ADUANEIRA',
      auth: 'AUTORIZAÇÃO DE DESPACHO',
    },
    fields: {
      seller: 'VENDEDOR / EXPORTADOR',
      buyer: 'COMPRADOR / CONSIGNATÁRIO',
      docNo: 'Nº Documento',
      date: 'Data',
      refNo: 'Referência',
      incoterm: 'Incoterms',
      currency: 'Moeda',
      portLoading: 'Porto de Embarque',
      portDischarge: 'Porto de Destino',
      transport: 'Transporte',
      paymentTerms: 'Pagamento',
      deliveryTime: 'Prazo de Entrega',
      validity: 'Validade',
      shippingMarks: 'Marcas',
      blNo: 'Nº B/L',
      vessel: 'Navio / Viagem',
      countryOfOrigin: 'País de Origem',
      originValue: 'R.P. China',
      itemNo: '#',
      sku: 'Modelo',
      description: 'Descrição e Especificações',
      hsCode: 'Código NCM/HS',
      qty: 'Qtd.',
      unit: 'Unid.',
      unitPrice: 'Preço Unit.',
      amount: 'Valor',
      packing: 'Embalagem',
      packages: 'Volumes',
      netWeight: 'Peso Líq. (kg)',
      grossWeight: 'Peso Bruto (kg)',
      volume: 'Volume (m³)',
      subtotal: 'Subtotal',
      freight: 'Frete',
      insurance: 'Seguro',
      discount: 'Desconto',
      grandTotal: 'VALOR TOTAL',
      amountInWords: 'Valor por Extenso',
      bankDetails: 'DADOS BANCÁRIOS',
      termsNotes: 'TERMOS E OBSERVAÇÕES',
      warranty: 'Garantia',
      sellerSig: 'Assinatura Vendedor',
      buyerSig: 'Assinatura Comprador',
      totalSummary: 'TOTAL',
    },
  },
  {
    code: 'ar',
    label: 'العربية 阿拉伯语',
    dir: 'rtl',
    titles: {
      quotation: 'عرض سعر',
      pi: 'فاتورة مبدئية (PI)',
      sc: 'عقد بيع',
      ci: 'فاتورة تجارية (CI)',
      pl: 'قائمة التعبئة (PL)',
      customs: 'بيان جمركي للتصدير',
      auth: 'تفويض تخليص جمركي',
    },
    fields: {
      seller: 'البائع / المُصدّر',
      buyer: 'المشتري / المستلم',
      docNo: 'رقم المستند',
      date: 'التاريخ',
      refNo: 'المرجع',
      incoterm: 'شروط التجارة',
      currency: 'العملة',
      portLoading: 'ميناء الشحن',
      portDischarge: 'ميناء الوصول',
      transport: 'طريقة الشحن',
      paymentTerms: 'شروط الدفع',
      deliveryTime: 'مدة التسليم',
      validity: 'الصلاحية',
      shippingMarks: 'علامات الشحن',
      blNo: 'رقم بوليصة الشحن',
      vessel: 'السفينة / الرحلة',
      countryOfOrigin: 'بلد المنشأ',
      originValue: 'الصين (P.R. China)',
      itemNo: '#',
      sku: 'الموديل',
      description: 'الوصف والمواصفات الفنية',
      hsCode: 'الرمز الجمركي',
      qty: 'الكمية',
      unit: 'الوحدة',
      unitPrice: 'سعر الوحدة',
      amount: 'المبلغ',
      packing: 'التعبئة',
      packages: 'الطرود',
      netWeight: 'الوزن الصافي',
      grossWeight: 'الوزن الإجمالي',
      volume: 'الحجم (م³)',
      subtotal: 'المجموع الفرعي',
      freight: 'الشحن',
      insurance: 'التأمين',
      discount: 'الخصم',
      grandTotal: 'المجموع الكلي',
      amountInWords: 'المبلغ كتابةً',
      bankDetails: 'البيانات المصرفية',
      termsNotes: 'الشروط والملاحظات',
      warranty: 'الضمان',
      sellerSig: 'توقيع البائع',
      buyerSig: 'توقيع المشتري',
      totalSummary: 'الإجمالي',
    },
  },
  {
    code: 'th',
    label: 'ไทย 泰语',
    titles: {
      quotation: 'ใบเสนอราคา (QUOTATION)',
      pi: 'ใบแจ้งหนี้ชั่วคราว (PI)',
      sc: 'สัญญาซื้อขาย (SC)',
      ci: 'ใบกำกับสินค้า (CI)',
      pl: 'ใบรายการบรรจุหีบห่อ (PL)',
      customs: 'ใบขนสินค้าขาออก',
      auth: 'หนังสือมอบอำนาจพิธีการศุลกากร',
    },
    fields: {
      seller: 'ผู้ขาย / ผู้ส่งออก',
      buyer: 'ผู้ซื้อ / ผู้รับสินค้า',
      docNo: 'เลขที่เอกสาร',
      date: 'วันที่',
      refNo: 'อ้างอิง',
      incoterm: 'เงื่อนไขการค้า',
      currency: 'สกุลเงิน',
      portLoading: 'ท่าเรือต้นทาง',
      portDischarge: 'ท่าเรือปลายทาง',
      transport: 'การขนส่ง',
      paymentTerms: 'เงื่อนไขการชำระเงิน',
      deliveryTime: 'ระยะเวลาจัดส่ง',
      validity: 'อายุใบเสนอราคา',
      shippingMarks: 'เครื่องหมายหีบห่อ',
      blNo: 'เลขที่ B/L',
      vessel: 'ชื่อเรือ',
      countryOfOrigin: 'ประเทศต้นกำเนิด',
      originValue: 'P.R. China',
      itemNo: '#',
      sku: 'รุ่นสินค้า',
      description: 'รายละเอียดสินค้าและสเปค',
      hsCode: 'พิกัด HS',
      qty: 'จำนวน',
      unit: 'หน่วย',
      unitPrice: 'ราคาต่อหน่วย',
      amount: 'จำนวนเงิน',
      packing: 'การบรรจุ',
      packages: 'จำนวนกล่อง',
      netWeight: 'น้ำหนักสุทธิ',
      grossWeight: 'น้ำหนักรวม',
      volume: 'ปริมาตร (CBM)',
      subtotal: 'รวมย่อย',
      freight: 'ค่าขนส่ง',
      insurance: 'ค่าประกันภัย',
      discount: 'ส่วนลด',
      grandTotal: 'ยอดรวมสุทธิ',
      amountInWords: 'จำนวนเงินตัวอักษร',
      bankDetails: 'ข้อมูลบัญชีธนาคาร',
      termsNotes: 'เงื่อนไขและหมายเหตุ',
      warranty: 'การรับประกัน',
      sellerSig: 'ลายเซ็นผู้ขาย',
      buyerSig: 'ลายเซ็นผู้ซื้อ',
      totalSummary: 'รวมทั้งหมด',
    },
  },
  {
    code: 'vi',
    label: 'Tiếng Việt 越南语',
    titles: {
      quotation: 'BẢNG BÁO GIÁ',
      pi: 'HÓA ĐƠN CHIẾU LỆ (PI)',
      sc: 'HỢP ĐỒNG NGOẠI THƯƠNG',
      ci: 'HÓA ĐƠN THƯƠNG MẠI (CI)',
      pl: 'PHIẾU ĐÓNG GÓI (PL)',
      customs: 'TỜ KHAI HẢI QUAN XUẤT KHẨU',
      auth: 'GIẤY ỦY QUYỀN LÀM THỦ TỤC HẢI QUAN',
    },
    fields: {
      seller: 'BÊN BÁN / XUẤT KHẨU',
      buyer: 'BÊN MUA / NHẬP KHẨU',
      docNo: 'Số chứng từ',
      date: 'Ngày',
      refNo: 'Số tham chiếu',
      incoterm: 'Điều kiện giao hàng',
      currency: 'Tiền tệ',
      portLoading: 'Cảng xếp hàng',
      portDischarge: 'Cảng dỡ hàng',
      transport: 'Vận chuyển',
      paymentTerms: 'Thanh toán',
      deliveryTime: 'Thời gian giao hàng',
      validity: 'Hiệu lực',
      shippingMarks: 'Ký mã hiệu',
      blNo: 'Số vận đơn',
      vessel: 'Tên tàu',
      countryOfOrigin: 'Xuất xứ',
      originValue: 'Trung Quốc (P.R. China)',
      itemNo: 'STT',
      sku: 'Mã hàng',
      description: 'Tên hàng & Thông số kỹ thuật',
      hsCode: 'Mã HS',
      qty: 'SL',
      unit: 'ĐVT',
      unitPrice: 'Đơn giá',
      amount: 'Thành tiền',
      packing: 'Quy cách đóng gói',
      packages: 'Số kiện',
      netWeight: 'TL Tịnh (kg)',
      grossWeight: 'TL Tổng (kg)',
      volume: 'Thể tích (m³)',
      subtotal: 'Tạm tính',
      freight: 'Cước vận chuyển',
      insurance: 'Bảo hiểm',
      discount: 'Giảm giá',
      grandTotal: 'TỔNG CỘNG',
      amountInWords: 'Bằng chữ',
      bankDetails: 'THÔNG TIN NGÂN HÀNG THỤ HƯỞNG',
      termsNotes: 'ĐIỀU KHOẢN & GHI CHÚ',
      warranty: 'Bảo hành',
      sellerSig: 'Đại diện Bên Bán',
      buyerSig: 'Đại diện Bên Mua',
      totalSummary: 'TỔNG',
    },
  },
  {
    code: 'ja',
    label: '日本語 日语',
    titles: {
      quotation: '御見積書 (QUOTATION)',
      pi: 'プロフォーマ・インボイス (PI)',
      sc: '売買契約書 (SC)',
      ci: 'コマーシャル・インボイス (CI)',
      pl: 'パッキングリスト (PL)',
      customs: '輸出申告書（控）',
      auth: '通関委任状',
    },
    fields: {
      seller: '売主 / 輸出者',
      buyer: '買主 / 輸入者',
      docNo: '書類番号',
      date: '発行日',
      refNo: '参照番号',
      incoterm: '貿易条件',
      currency: '通貨',
      portLoading: '積出港',
      portDischarge: '仕向港',
      transport: '輸送方法',
      paymentTerms: '支払条件',
      deliveryTime: '納期',
      validity: '有効期限',
      shippingMarks: '荷印',
      blNo: 'B/L番号',
      vessel: '船名 / 航海番号',
      countryOfOrigin: '原産国',
      originValue: '中国 (P.R. China)',
      itemNo: 'No.',
      sku: '型式',
      description: '品名・仕様',
      hsCode: 'HSコード',
      qty: '数量',
      unit: '単位',
      unitPrice: '単価',
      amount: '金額',
      packing: '荷姿',
      packages: '梱包数',
      netWeight: '純重量(kg)',
      grossWeight: '総重量(kg)',
      volume: '容積(CBM)',
      subtotal: '小計',
      freight: '運賃',
      insurance: '保険料',
      discount: '値引',
      grandTotal: '合計金額',
      amountInWords: '金額（英語表記）',
      bankDetails: '振込先銀行情報',
      termsNotes: '条件・備考',
      warranty: '保証条件',
      sellerSig: '売主署名',
      buyerSig: '買主署名',
      totalSummary: '合計',
    },
  },
];

export function getDocLang(code: string): DocLanguagePack {
  return DOC_LANGUAGES.find((l) => l.code === code) || DOC_LANGUAGES[0];
}

// Convert numeric amount to standard English trade wording: SAY US DOLLARS ... ONLY
export function numberToEnglishWords(amount: number, currency = 'USD'): string {
  const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
    'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  const scales = ['', 'THOUSAND', 'MILLION', 'BILLION'];

  const currNames: Record<string, string> = {
    USD: 'US DOLLARS',
    EUR: 'EUROS',
    CNY: 'CHINESE YUAN',
    GBP: 'BRITISH POUNDS',
  };

  function convertChunk(n: number): string {
    let str = '';
    if (n >= 100) {
      str += `${ones[Math.floor(n / 100)]} HUNDRED`;
      n %= 100;
      if (n > 0) str += ' AND ';
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)];
      if (n % 10 > 0) str += `-${ones[n % 10]}`;
    } else if (n > 0) {
      str += ones[n];
    }
    return str;
  }

  const absVal = Math.max(0, Number(amount || 0));
  const intPart = Math.floor(absVal);
  const cents = Math.round((absVal - intPart) * 100);

  let words = '';
  if (intPart === 0) {
    words = 'ZERO';
  } else {
    let num = intPart;
    let scaleIdx = 0;
    const parts: string[] = [];
    while (num > 0) {
      const chunk = num % 1000;
      if (chunk > 0) {
        parts.unshift(`${convertChunk(chunk)}${scales[scaleIdx] ? ' ' + scales[scaleIdx] : ''}`);
      }
      num = Math.floor(num / 1000);
      scaleIdx++;
    }
    words = parts.join(' ');
  }

  const currLabel = currNames[currency] || currency;
  if (cents > 0) {
    return `SAY ${currLabel} ${words} AND CENTS ${convertChunk(cents)} ONLY.`;
  }
  return `SAY ${currLabel} ${words} ONLY.`;
}

export function recommendContainer(totalCbm: number): string {
  if (totalCbm <= 0) return '-';
  if (totalCbm <= 15) return 'LCL 拼箱 / 1x20GP';
  if (totalCbm <= 28) return '1 x 20GP (≤28 CBM)';
  if (totalCbm <= 58) return '1 x 40GP (≤58 CBM)';
  if (totalCbm <= 68) return '1 x 40HQ (≤68 CBM)';
  const hq = Math.ceil(totalCbm / 68);
  return `${hq} x 40HQ (预估)`;
}
