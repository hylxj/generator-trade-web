# GenTrade Pro — 发电机外贸客户订单与全套单证系统

面向发电机出口业务的轻量级纯 Web 外贸系统，专为 4核 8G（无 Docker）服务器低内存共存场景设计（常驻内存约 80~120MB）。

## 核心功能
- **海外客户管理 (CRM)**：客户档案、国家/目的港、税号、客户等级、跟进记录时间线。
- **发电机机型与选配件库**：功率（kVA/kW）、发动机/电球品牌、电压频率、HS 编码、报关规范申报要素、单台体积 CBM 与毛净重。
- **报价与订单管理**：订单状态流转、定金/尾款收款进度、装柜体积与 20GP/40HQ 柜型自动预估、复制历史单据。
- **全套外贸单证工作台（一次录入同步生成 7 套单证）**：
  - 报价单 (QT)、形式发票 (PI)、销售合同 (SC)、商业发票 (CI)、装箱单 (PL)、出口报关单草单、代理报关委托书
  - 内置 **9 套配色主题** + **11 种输出语言** 实时切换
  - 自动英文金额大写（`SAY US DOLLARS ... ONLY`）
  - 浏览器端高清 A4 PDF 导出（服务器零渲染负载）

## 本地运行
```bash
npm install
npm run dev      # 开发模式 (前端 :5173 + 后端 :8602)
npm run build    # 构建生产包
npm start        # 生产模式 (单端口 :8602 托管前后端)
```

## 部署到 186 服务器（Node v22 + systemd + Nginx）
1. 将编译产物与配置文件上传至 `/opt/generator-trade-web`（`dist/`、`package.json`、`package-lock.json`），执行 `npm ci --omit=dev`。
2. 复制 `deploy/generator-trade.service` 到 `/etc/systemd/system/`，执行：
   ```bash
   systemctl daemon-reload && systemctl enable --now generator-trade
   ```
3. 复制 `deploy/nginx-generator-trade.conf` 到 `/etc/nginx/conf.d/`，执行 `nginx -t && systemctl reload nginx`，即可通过 `http://8.156.40.186:8770` 访问（别忘在阿里云安全组放行 `8770` 端口）。
