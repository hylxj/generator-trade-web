#!/usr/bin/env python3
"""
一键构建并同步两份操作手册（MD + PDF）到：
1. 本地资料目录：D:\\素材\\产品文档\\
2. 线上企业知识库（/kb/）：8.156.40.186:/opt/generator-trade-web/data/

特点：
- 以 docs/manuals/*.md 为唯一源文件，支持反复执行、原地覆盖更新（不产生重复知识库条目）；
- 自动通过本机 Chrome / Edge 无头渲染高清 A4 PDF（含矢量流程图、动态更新日期、页码）；
- 自动将正文全文写入 content_text，确保 /kb/ 全文检索即时可搜。
"""

import base64
import datetime
import html
import io
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MANUALS_DIR = REPO_ROOT / "docs" / "manuals"
LOCAL_EXPORT_DIR = Path(r"D:\素材\产品文档")
REMOTE_HOST = os.environ.get("DINGGANG_SSH_HOST", "root@8.156.40.186")
REMOTE_KB_DIR = "/opt/generator-trade-web/data/kb_files"
REMOTE_DB_PATH = "/opt/generator-trade-web/data/trade.db"


def find_browser() -> str:
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    raise FileNotFoundError("未找到本机 Chrome 或 Edge 浏览器，无法渲染 PDF")


ERP_FLOW_SVG = """
<div class="flow-wrap">
  <svg viewBox="0 0 920 116" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">
    <defs>
      <marker id="arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb"/>
      </marker>
    </defs>
    <g font-family="Microsoft YaHei, PingFang SC, sans-serif" text-anchor="middle">
      <rect x="6" y="14" width="152" height="86" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.6"/>
      <text x="82" y="45" font-size="13" font-weight="700" fill="#1e3a8a">1. 客户询盘</text>
      <text x="82" y="68" font-size="11.5" fill="#334155">发 QT 报价单</text>
      <text x="82" y="86" font-size="10.5" fill="#64748b">英文 PDF + 话术</text>

      <line x1="158" y1="57" x2="188" y2="57" stroke="#2563eb" stroke-width="2" marker-end="url(#arr1)"/>

      <rect x="192" y="14" width="160" height="86" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.6"/>
      <text x="272" y="45" font-size="13" font-weight="700" fill="#1e3a8a">2. 客户同意下单</text>
      <text x="272" y="68" font-size="11.5" fill="#334155">发 PI 形式发票</text>
      <text x="272" y="86" font-size="11.5" fill="#334155">+ SC 销售合同</text>

      <line x1="352" y1="57" x2="382" y2="57" stroke="#2563eb" stroke-width="2" marker-end="url(#arr1)"/>

      <rect x="386" y="14" width="152" height="86" rx="12" fill="#fefce8" stroke="#eab308" stroke-width="1.6"/>
      <text x="462" y="45" font-size="13" font-weight="700" fill="#854d0e">3. 收 50% 定金</text>
      <text x="462" y="68" font-size="11.5" fill="#334155">工厂排产组装</text>
      <text x="462" y="86" font-size="10.5" fill="#64748b">100% 满载测试</text>

      <line x1="538" y1="57" x2="568" y2="57" stroke="#2563eb" stroke-width="2" marker-end="url(#arr1)"/>

      <rect x="572" y="14" width="144" height="86" rx="12" fill="#fefce8" stroke="#eab308" stroke-width="1.6"/>
      <text x="644" y="45" font-size="13" font-weight="700" fill="#854d0e">4. 看试机视频</text>
      <text x="644" y="68" font-size="11.5" fill="#334155">收齐 50% 尾款</text>
      <text x="644" y="86" font-size="10.5" fill="#64748b">登记收款流水</text>

      <line x1="716" y1="57" x2="746" y2="57" stroke="#2563eb" stroke-width="2" marker-end="url(#arr1)"/>

      <rect x="750" y="14" width="164" height="86" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.6"/>
      <text x="832" y="45" font-size="13" font-weight="700" fill="#065f46">5. 订舱发货报关</text>
      <text x="832" y="68" font-size="11.5" fill="#334155">出 CI + PL</text>
      <text x="832" y="86" font-size="10.5" fill="#64748b">+ 报关草单 &amp; 委托书</text>
    </g>
  </svg>
</div>
"""

STUDIO_FLOW_SVG = """
<div class="flow-wrap">
  <svg viewBox="0 0 900 112" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">
    <defs>
      <marker id="arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e"/>
      </marker>
    </defs>
    <g font-family="Microsoft YaHei, PingFang SC, sans-serif" text-anchor="middle">
      <rect x="8" y="14" width="194" height="84" rx="12" fill="#f0fdfa" stroke="#14b8a6" stroke-width="1.6"/>
      <text x="105" y="44" font-size="13" font-weight="700" fill="#115e59">第 1 步 · 选/拖素材</text>
      <text x="105" y="66" font-size="11.5" fill="#334155">断电 + 机组 + 复电</text>
      <text x="105" y="84" font-size="10.5" fill="#64748b">支持从 350+ 库带图挑</text>

      <line x1="202" y1="56" x2="234" y2="56" stroke="#0f766e" stroke-width="2" marker-end="url(#arr2)"/>

      <rect x="238" y="14" width="202" height="84" rx="12" fill="#fffbeb" stroke="#f59e0b" stroke-width="1.6"/>
      <text x="339" y="44" font-size="13" font-weight="700" fill="#92400e">第 2 步 · 预设与旁白</text>
      <text x="339" y="66" font-size="11.5" fill="#334155">选场景预设 + 改 5 句英文</text>
      <text x="339" y="84" font-size="10.5" fill="#64748b">实时显示词数与秒数</text>

      <line x1="440" y1="56" x2="472" y2="56" stroke="#0f766e" stroke-width="2" marker-end="url(#arr2)"/>

      <rect x="476" y="14" width="194" height="84" rx="12" fill="#f0fdfa" stroke="#14b8a6" stroke-width="1.6"/>
      <text x="573" y="44" font-size="13" font-weight="700" fill="#115e59">第 3 步 · 一键渲染</text>
      <text x="573" y="66" font-size="11.5" fill="#334155">后台自动配音/调色/混音</text>
      <text x="573" y="84" font-size="10.5" fill="#64748b">等待约 1–2 分钟</text>

      <line x1="670" y1="56" x2="702" y2="56" stroke="#0f766e" stroke-width="2" marker-end="url(#arr2)"/>

      <rect x="706" y="14" width="186" height="84" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.6"/>
      <text x="799" y="44" font-size="13" font-weight="700" fill="#065f46">第 4 步 · 质检下载</text>
      <text x="799" y="66" font-size="11.5" fill="#334155">看 8 帧总览 → 下载 MP4</text>
      <text x="799" y="84" font-size="10.5" fill="#64748b">直发 TikTok / Reels / WA</text>
    </g>
  </svg>
</div>
"""


def render_inline(text: str) -> str:
    def math_repl(m):
        expr = m.group(1)
        expr = re.sub(r"\\text\{([^}]*)\}", r"\1", expr)
        expr = (
            expr.replace(r"\times", "×")
            .replace(r"\div", "÷")
            .replace(r"\cos\varphi", "cos φ")
            .replace(r"\%", "%")
        )
        return f'<span class="formula">{html.escape(expr)}</span>'

    tokens = []

    def stash(html_str: str) -> str:
        key = f"@@TOK{len(tokens)}@@"
        tokens.append(html_str)
        return key

    text = re.sub(r"\$([^$]+)\$", lambda m: stash(math_repl(m)), text)
    text = re.sub(r"`([^`]+)`", lambda m: stash(f"<code>{html.escape(m.group(1))}</code>"), text)
    text = html.escape(text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", text)
    for i, val in enumerate(tokens):
        text = text.replace(f"@@TOK{i}@@", val)
    return text


def md_to_html(md_text: str, flow_svg: str, base_dir: Path | None = None) -> tuple[str, str]:
    lines = md_text.splitlines()
    title = ""
    out = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue
        if stripped == "---":
            out.append('<hr class="sep"/>')
            i += 1
            continue
        if stripped.startswith("```mermaid"):
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                i += 1
            i += 1
            out.append(flow_svg)
            continue
        # Standalone Markdown image: ![caption](./images/xxx.png)
        img_m = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if img_m:
            alt_text = img_m.group(1).strip()
            rel_src = img_m.group(2).strip()
            img_path = (base_dir / rel_src).resolve() if base_dir else Path(rel_src).resolve()
            if img_path.exists():
                src_uri = img_path.as_uri()
                cap_html = f'<figcaption>{html.escape(alt_text)}</figcaption>' if alt_text else ''
                out.append(f'<figure class="shot-fig"><img src="{src_uri}" alt="{html.escape(alt_text)}"/>{cap_html}</figure>')
            i += 1
            continue
        if stripped.startswith("# ") and not title:
            title = stripped[2:].strip()
            i += 1
            continue
        if stripped.startswith("## "):
            h2_text = stripped[3:].strip()
            cls = ' class="page-start"' if h2_text.startswith(("二、", "三、手把手教程 A")) else ""
            out.append(f"<h2{cls}>{render_inline(h2_text)}</h2>")
            i += 1
            continue
        if stripped.startswith("### "):
            out.append(f"<h3>{render_inline(stripped[4:].strip())}</h3>")
            i += 1
            continue
        if stripped.startswith(">"):
            bq_lines = []
            while i < n and lines[i].strip().startswith(">"):
                bq_lines.append(lines[i].strip()[1:].lstrip())
                i += 1
            alert_type = ""
            if bq_lines and bq_lines[0].startswith("[!IMPORTANT]"):
                alert_type = "important"
                bq_lines = bq_lines[1:]
            elif bq_lines and bq_lines[0].startswith("[!TIP]"):
                alert_type = "tip"
                bq_lines = bq_lines[1:]
            body = "<br/>".join(render_inline(x) for x in bq_lines if x)
            if alert_type == "important":
                out.append(f'<div class="callout callout-warn"><div class="callout-title">⚠ 重要红线提醒</div><div>{body}</div></div>')
            elif alert_type == "tip":
                out.append(f'<div class="callout callout-tip"><div class="callout-title">💡 实用提效技巧</div><div>{body}</div></div>')
            else:
                out.append(f'<div class="lead-quote">{body}</div>')
            continue
        if stripped.startswith("|") and i + 1 < n and lines[i + 1].strip().startswith("|") and "---" in lines[i + 1]:
            headers = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            thead = "".join(f"<th>{render_inline(h)}</th>" for h in headers)
            tbody_rows = [
                "<tr>" + "".join(f"<td>{render_inline(c)}</td>" for c in r) + "</tr>"
                for r in rows
            ]
            out.append(f'<div class="tbl-wrap"><table><thead><tr>{thead}</tr></thead><tbody>{"".join(tbody_rows)}</tbody></table></div>')
            continue
        if re.match(r"^(\s*)([-*]|\d+\.)\s+", line):
            om = re.match(r"^(\d+)\.\s+", stripped)
            is_ordered = bool(om)
            start_attr = f' start="{om.group(1)}"' if (om and om.group(1) != "1") else ""
            tag = "ol" if is_ordered else "ul"
            items_html = []
            while i < n and re.match(r"^(\s*)([-*]|\d+\.)\s+", lines[i]):
                cur = lines[i]
                indent = len(cur) - len(cur.lstrip(" "))
                m = re.match(r"^\s*(?:[-*]|\d+\.)\s+(.*)$", cur)
                content = render_inline(m.group(1))
                i += 1
                sub_items = []
                while i < n and re.match(r"^\s+([-*]|\d+\.)\s+", lines[i]) and (len(lines[i]) - len(lines[i].lstrip(" "))) > indent:
                    sm = re.match(r"^\s*(?:[-*]|\d+\.)\s+(.*)$", lines[i])
                    sub_items.append(f"<li>{render_inline(sm.group(1))}</li>")
                    i += 1
                sub_html = f'<ul class="sub-list">{"".join(sub_items)}</ul>' if sub_items else ""
                items_html.append(f"<li>{content}{sub_html}</li>")
            out.append(f'<{tag} class="doc-list"{start_attr}>{"".join(items_html)}</{tag}>')
            continue

        out.append(f"<p>{render_inline(stripped)}</p>")
        i += 1

    return title, "\n".join(out)


def build_html_doc(title: str, subtitle: str, badge: str, accent: str, accent_dark: str, body_html: str, date_str: str) -> str:
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>{html.escape(title)}</title>
<style>
  @page {{
    size: A4;
    margin: 15mm 14mm 16mm 14mm;
    @bottom-center {{
      content: "成都鼎钢卓越科技有限公司 · 内部培训与操作手册   |   第 " counter(page) " / " counter(pages) " 页";
      font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
      font-size: 8.5pt;
      color: #64748b;
    }}
  }}
  @page :first {{ margin-top: 12mm; }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
    font-size: 10pt;
    line-height: 1.7;
    color: #1e293b;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  .hero {{
    background: linear-gradient(135deg, {accent_dark} 0%, #0f172a 100%);
    color: #ffffff;
    border-radius: 14px;
    padding: 22px 26px 20px;
    margin-bottom: 18px;
    border-bottom: 4px solid #f59e0b;
  }}
  .hero-badge {{
    display: inline-block;
    background: rgba(245, 158, 11, 0.22);
    border: 1px solid rgba(251, 191, 36, 0.55);
    color: #fde68a;
    font-size: 8.5pt;
    font-weight: 700;
    padding: 3px 10px;
    border-radius: 999px;
    margin-bottom: 8px;
    letter-spacing: 0.5px;
  }}
  .hero h1 {{ margin: 0; font-size: 18.5pt; font-weight: 800; letter-spacing: 0.3px; line-height: 1.3; }}
  .hero-sub {{ margin-top: 6px; font-size: 9.5pt; color: #cbd5e1; }}
  .hero-meta {{
    margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(148, 163, 184, 0.25);
    display: flex; justify-content: space-between; align-items: center; gap: 14px;
    font-size: 8.2pt; color: #94a3b8;
  }}
  .hero-meta span {{ white-space: nowrap; }}
  h2 {{
    font-size: 13pt; font-weight: 800; color: {accent_dark}; margin: 20px 0 10px;
    padding: 6px 12px; background: linear-gradient(90deg, rgba(15, 23, 42, 0.055) 0%, rgba(15, 23, 42, 0) 100%);
    border-left: 4px solid {accent}; border-radius: 0 6px 6px 0;
    break-after: avoid; page-break-after: avoid;
  }}
  h2.page-start {{ break-before: page; page-break-before: always; margin-top: 0; }}
  h3 {{ font-size: 10.8pt; font-weight: 700; color: #0f172a; margin: 13px 0 6px; break-after: avoid; page-break-after: avoid; }}
  p {{ margin: 6px 0 8px; }}
  hr.sep {{ border: none; border-top: 1px dashed #cbd5e1; margin: 14px 0; }}
  .lead-quote {{
    background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f59e0b;
    border-radius: 8px; padding: 10px 14px; margin: 10px 0 14px; font-size: 9.8pt; color: #334155;
    break-inside: avoid;
  }}
  .callout {{ border-radius: 9px; padding: 10px 14px; margin: 10px 0 12px; font-size: 9.6pt; break-inside: avoid; }}
  .callout-title {{ font-weight: 800; margin-bottom: 4px; font-size: 9.8pt; }}
  .callout-warn {{ background: #fff7ed; border: 1px solid #fdba74; border-left: 4px solid #ea580c; color: #7c2d12; }}
  .callout-tip {{ background: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #2563eb; color: #1e3a8a; }}
  .doc-list {{ margin: 5px 0 10px; padding-left: 20px; }}
  .doc-list > li {{ margin-bottom: 5px; }}
  .sub-list {{ margin: 4px 0 4px; padding-left: 18px; list-style-type: disc; color: #334155; }}
  .sub-list > li {{ margin-bottom: 3px; }}
  code {{
    font-family: "Consolas", "Microsoft YaHei", monospace;
    background: #f1f5f9; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 4px; padding: 0.5px 5px; font-size: 9pt;
  }}
  .formula {{
    display: inline-block; background: #fefce8; border: 1px solid #fde047; color: #713f12;
    font-weight: 700; border-radius: 5px; padding: 1px 7px; font-size: 9.2pt;
  }}
  .tbl-wrap {{ margin: 10px 0 14px; border-radius: 8px; overflow: hidden; border: 1px solid #cbd5e1; break-inside: avoid; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 9pt; line-height: 1.55; }}
  thead th {{ background: {accent_dark}; color: #ffffff; font-weight: 700; text-align: left; padding: 7px 9px; border-right: 1px solid rgba(255,255,255,0.14); }}
  thead th:last-child {{ border-right: none; }}
  tbody td {{ padding: 7px 9px; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; vertical-align: top; }}
  tbody td:last-child {{ border-right: none; }}
  tbody tr:nth-child(even) {{ background: #f8fafc; }}
  tr {{ break-inside: avoid; }}
  .flow-wrap {{ margin: 10px 0 14px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; break-inside: avoid; }}
  .shot-fig {{
    margin: 7px 0 10px;
    padding: 6px;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 9px;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
    break-inside: avoid;
    page-break-inside: avoid;
    text-align: center;
  }}
  .shot-fig img {{
    width: 100%;
    height: auto;
    max-height: 108mm;
    object-fit: contain;
    display: block;
    margin: 0 auto;
    border-radius: 5px;
    border: 1px solid #e2e8f0;
  }}
  .shot-fig figcaption {{
    margin-top: 5px;
    font-size: 8.5pt;
    color: #475569;
    font-weight: 600;
  }}
</style>
</head>
<body>
  <div class="hero">
    <div class="hero-badge">{html.escape(badge)}</div>
    <h1>{html.escape(title)}</h1>
    <div class="hero-sub">{html.escape(subtitle)}</div>
    <div class="hero-meta">
      <span>成都鼎钢卓越科技有限公司 · DINGGANG POWER</span>
      <span>统一入口：https://8.156.40.186:8771/ ｜ 更新：{date_str}</span>
    </div>
  </div>
  {body_html}
</body>
</html>"""


MANUALS = [
    {
        "stem": "ERP外贸单证系统_小白上手操作手册",
        "stored_prefix": "kb_manual_erp_guide",
        "title_pdf": "ERP 外贸单证系统 · 小白上手操作手册（PDF 排版版）",
        "title_md": "ERP 外贸单证系统 · 小白上手操作手册（Markdown 原文）",
        "badge": "ERP 外贸后台 · 业务与系统实操指南",
        "subtitle": "涵盖统一门户、角色权限、柴油发电机外贸核心常识、从询盘到发货 6 步全流程与管理员维护",
        "tags": "操作手册, ERP, 报价单, PI, 合同, 外贸常识, 新人培训, FOB, EXW, 功率换算",
        "summary": "鼎钢卓越外贸 ERP 与 7 套单证系统小白实操手册：含柴油发电机外贸 7 大必知常识（kVA/kW 换算、80%/100% 功率口径、四步盘问红线、FOB/CIF/EXW 与退税规则）及从询盘到发货 6 步全流程。",
        "accent": "#2563eb",
        "accent_dark": "#1e3a8a",
        "svg": ERP_FLOW_SVG,
    },
    {
        "stem": "视频生成智能体_小白上手操作手册",
        "stored_prefix": "kb_manual_studio_guide",
        "title_pdf": "视频生成智能体（Promo Studio）· 小白上手操作手册（PDF 排版版）",
        "title_md": "视频生成智能体（Promo Studio）· 小白上手操作手册（Markdown 原文）",
        "badge": "Promo Studio · AI 爆款视频生产指南",
        "subtitle": "涵盖鼎钢高定品牌大片、4 步单品推广片、语音对话制片、公共素材库管理与省钱省流量实操",
        "tags": "操作手册, 视频智能体, Promo Studio, 高定大片, 对话制片, 素材库, 新人培训",
        "summary": "鼎钢卓越视频生成智能体（Promo Studio）小白实操手册：含高定品牌大片 3 分钟教程、4 步单品多语言推广片、语音对话制片、公共素材库使用及省钱省流量攻略。",
        "accent": "#0d9488",
        "accent_dark": "#115e59",
        "svg": STUDIO_FLOW_SVG,
    },
]


def main():
    browser = find_browser()
    date_str = datetime.date.today().strftime("%Y-%m-%d")
    LOCAL_EXPORT_DIR.mkdir(parents=True, exist_ok=True)

    payload_items = []
    tar_buf = io.BytesIO()

    # Sync local images mirror for Markdown preview in D:\素材\产品文档\images\
    src_img_dir = MANUALS_DIR / "images"
    if src_img_dir.exists():
        dst_img_dir = LOCAL_EXPORT_DIR / "images"
        dst_img_dir.mkdir(parents=True, exist_ok=True)
        for img_file in src_img_dir.glob("*.png"):
            shutil.copy2(img_file, dst_img_dir / img_file.name)

    with tempfile.TemporaryDirectory() as tmp_dir, tarfile.open(fileobj=tar_buf, mode="w", format=tarfile.PAX_FORMAT) as tf:
        tmp = Path(tmp_dir)
        for cfg in MANUALS:
            stem = cfg["stem"]
            md_src = MANUALS_DIR / f"{stem}.md"
            if not md_src.exists():
                raise FileNotFoundError(f"找不到手册源文件：{md_src}")

            md_text = md_src.read_text(encoding="utf-8")
            title, body_html = md_to_html(md_text, cfg["svg"], base_dir=MANUALS_DIR)
            html_doc = build_html_doc(title, cfg["subtitle"], cfg["badge"], cfg["accent"], cfg["accent_dark"], body_html, date_str)
            html_file = tmp / f"{cfg['stored_prefix']}.html"
            html_file.write_text(html_doc, encoding="utf-8")

            pdf_local = LOCAL_EXPORT_DIR / f"{stem}.pdf"
            md_local = LOCAL_EXPORT_DIR / f"{stem}.md"

            cmd = [
                browser,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--no-pdf-header-footer",
                f"--print-to-pdf={pdf_local}",
                html_file.as_uri(),
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            if res.returncode != 0 or not pdf_local.exists():
                raise RuntimeError(f"PDF 渲染失败 ({pdf_local}): {res.stderr}")

            shutil.copy2(md_src, md_local)
            print(f"[本地同步] {md_local.name} ({md_local.stat().st_size} B) & {pdf_local.name} ({pdf_local.stat().st_size / 1024:.1f} KB)")

            # Pack both PDF & MD into tar stream with deterministic ASCII stored_name
            for ext, local_path, mime, doc_title in [
                (".pdf", pdf_local, "application/pdf", cfg["title_pdf"]),
                (".md", md_local, "text/markdown; charset=utf-8", cfg["title_md"]),
            ]:
                stored_name = f"{cfg['stored_prefix']}{ext}"
                tf.add(local_path, arcname=stored_name)
                payload_items.append({
                    "title": doc_title,
                    "file_name": f"{stem}{ext}",
                    "stored_name": stored_name,
                    "mime_type": mime,
                    "file_size": local_path.stat().st_size,
                    "category": "sop_meeting",
                    "visibility": "internal",
                    "tags": cfg["tags"],
                    "summary": cfg["summary"],
                    "content_text": md_text[:200000],
                })

    # 1) Stream all 4 files into server kb_files directory
    tar_bytes = tar_buf.getvalue()
    p1 = subprocess.run(
        ["ssh", REMOTE_HOST, f"mkdir -p {REMOTE_KB_DIR} && tar -x -C {REMOTE_KB_DIR}"],
        input=tar_bytes,
        capture_output=True,
        timeout=60,
    )
    if p1.returncode != 0:
        raise RuntimeError(f"上传 kb_files 失败: {p1.stderr.decode('utf-8', 'ignore')}")
    print(f"[远端上传] 已同步 4 个手册文件至 {REMOTE_HOST}:{REMOTE_KB_DIR}")

    # 2) Atomically upsert all 4 rows into SQLite kb_documents
    payload_b64 = base64.b64encode(json.dumps(payload_items, ensure_ascii=False).encode("utf-8")).decode("ascii")
    remote_script = f"""
import base64, json, os, sqlite3

items = json.loads(base64.b64decode({json.dumps(payload_b64)}).decode("utf-8"))
kb_dir = {json.dumps(REMOTE_KB_DIR)}
conn = sqlite3.connect({json.dumps(REMOTE_DB_PATH)}, timeout=15)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

admin_row = cur.execute("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").fetchone()
uid = admin_row["id"] if admin_row else 1

results = []
try:
    cur.execute("BEGIN")
    for it in items:
        existing = cur.execute(
            "SELECT id, stored_name FROM kb_documents WHERE stored_name = ? OR file_name = ? ORDER BY id LIMIT 1",
            (it["stored_name"], it["file_name"]),
        ).fetchone()
        if existing:
            old_stored = existing["stored_name"]
            if old_stored and old_stored != it["stored_name"]:
                old_path = os.path.join(kb_dir, old_stored)
                if os.path.exists(old_path):
                    try:
                        os.remove(old_path)
                    except OSError:
                        pass
            cur.execute(
                '''
                UPDATE kb_documents
                SET title=?, file_name=?, stored_name=?, mime_type=?, file_size=?,
                    category=?, visibility=?, tags=?, summary=?, content_text=?,
                    updated_at=datetime('now', 'localtime')
                WHERE id=?
                ''',
                (
                    it["title"], it["file_name"], it["stored_name"], it["mime_type"],
                    it["file_size"], it["category"], it["visibility"], it["tags"],
                    it["summary"], it["content_text"], existing["id"],
                ),
            )
            results.append(("UPDATE", existing["id"], it["file_name"], it["file_size"]))
        else:
            cur.execute(
                '''
                INSERT INTO kb_documents (
                    title, file_name, stored_name, mime_type, file_size,
                    category, visibility, tags, summary, content_text, uploaded_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''',
                (
                    it["title"], it["file_name"], it["stored_name"], it["mime_type"],
                    it["file_size"], it["category"], it["visibility"], it["tags"],
                    it["summary"], it["content_text"], uid,
                ),
            )
            results.append(("INSERT", cur.lastrowid, it["file_name"], it["file_size"]))
    conn.commit()
except Exception:
    conn.rollback()
    raise
finally:
    conn.close()

for action, doc_id, fname, fsize in results:
    print(f"[KB {{action}}] id={{doc_id}} | {{fname}} | {{fsize}} B")
""".replace("\r\n", "\n")

    p2 = subprocess.run(
        ["ssh", REMOTE_HOST, "python3 -"],
        input=remote_script.encode("utf-8"),
        capture_output=True,
        timeout=30,
    )
    if p2.returncode != 0:
        raise RuntimeError(f"远端数据库更新失败: {p2.stderr.decode('utf-8', 'ignore')}")
    print(p2.stdout.decode("utf-8", "ignore").strip())


if __name__ == "__main__":
    main()
