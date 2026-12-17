#!/usr/bin/env python3
"""
自动打开线上系统（https://8.156.40.186:8771/）采集 ERP、门户、知识库与视频智能体的真实高清截图，
并按真实 DOM 元素坐标自动绘制精准的红框 + 序号圆标 + 中文指引标签。
"""

import base64
import hashlib
import json
import os
import random
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = REPO_ROOT / "docs" / "manuals" / "images"
IMG_DIR.mkdir(parents=True, exist_ok=True)

BASE_URL = os.environ.get("DINGGANG_BASE_URL", "https://8.156.40.186:8771")
USERNAME = os.environ.get("DINGGANG_USER", "admin")
PASSWORD = os.environ.get("DINGGANG_PASS", "")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
if not os.path.exists(CHROME):
    CHROME = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

FONT_BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
]
FONT_PATH = next((p for p in FONT_BOLD_CANDIDATES if os.path.exists(p)), None)


class SimpleWS:
    """Minimal RFC6455 WebSocket client over localhost for Chrome DevTools Protocol."""

    def __init__(self, ws_url: str):
        assert ws_url.startswith("ws://")
        rest = ws_url[5:]
        host_port, path = rest.split("/", 1)
        host, port_str = host_port.split(":")
        self.sock = socket.create_connection((host, int(port_str)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET /{path} HTTP/1.1\r\n"
            f"Host: {host_port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket handshake failed")
            buf += chunk
        header = buf.split(b"\r\n\r\n", 1)[0].decode("latin1")
        if "101 " not in header:
            raise RuntimeError(f"Unexpected WS handshake: {header}")
        self._extra = buf.split(b"\r\n\r\n", 1)[1]
        self._msg_id = 0

    def _recv_exact(self, n: int) -> bytes:
        out = bytearray()
        if self._extra:
            take = min(n, len(self._extra))
            out.extend(self._extra[:take])
            self._extra = self._extra[take:]
        while len(out) < n:
            chunk = self.sock.recv(min(65536, n - len(out)))
            if not chunk:
                raise RuntimeError("WebSocket closed unexpectedly")
            out.extend(chunk)
        return bytes(out)

    def send_text(self, text: str):
        payload = text.encode("utf-8")
        mask_key = os.urandom(4)
        header = bytearray([0x81])
        ln = len(payload)
        if ln < 126:
            header.append(0x80 | ln)
        elif ln < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", ln))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", ln))
        header.extend(mask_key)
        masked = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def recv_text(self) -> str:
        fragments = []
        while True:
            b1, b2 = self._recv_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            ln = b2 & 0x7F
            if ln == 126:
                ln = struct.unpack("!H", self._recv_exact(2))[0]
            elif ln == 127:
                ln = struct.unpack("!Q", self._recv_exact(8))[0]
            mask_key = self._recv_exact(4) if masked else None
            data = self._recv_exact(ln)
            if mask_key:
                data = bytes(b ^ mask_key[i % 4] for i, b in enumerate(data))
            if opcode == 0x8:
                raise RuntimeError("WebSocket closed by browser")
            if opcode == 0x9:  # ping -> pong
                continue
            if opcode in (0x1, 0x0):
                fragments.append(data)
                if fin:
                    return b"".join(fragments).decode("utf-8", "replace")

    def call(self, method: str, params: dict | None = None) -> dict:
        self._msg_id += 1
        cid = self._msg_id
        self.send_text(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.recv_text())
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error in {method}: {msg['error']}")
                return msg.get("result", {})

    def close(self):
        try:
            self.sock.close()
        except OSError:
            pass


class CDPBrowser:
    def __init__(self, width=1440, height=900, dpr=2):
        self.width = width
        self.height = height
        self.dpr = dpr
        self.port = random.randint(19200, 19800)
        self.tmp_profile = tempfile.mkdtemp(prefix="dg_manual_chrome_")
        self.proc = subprocess.Popen(
            [
                CHROME,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--ignore-certificate-errors",
                f"--remote-debugging-port={self.port}",
                f"--user-data-dir={self.tmp_profile}",
                f"--window-size={width},{height}",
                "--hide-scrollbars",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        ws_url = None
        for _ in range(50):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json/list", timeout=2) as r:
                    targets = json.loads(r.read().decode("utf-8"))
                page = next((t for t in targets if t.get("type") == "page"), None)
                if page and page.get("webSocketDebuggerUrl"):
                    ws_url = page["webSocketDebuggerUrl"]
                    break
            except Exception:
                time.sleep(0.2)
        if not ws_url:
            self.close()
            raise RuntimeError("Chrome CDP failed to start")
        self.ws = SimpleWS(ws_url)
        self.ws.call("Page.enable")
        self.ws.call("Runtime.enable")
        self.set_viewport(width, height, dpr)

    def set_viewport(self, width, height, dpr=None):
        self.width = width
        self.height = height
        if dpr is not None:
            self.dpr = dpr
        self.ws.call(
            "Emulation.setDeviceMetricsOverride",
            {
                "width": self.width,
                "height": self.height,
                "deviceScaleFactor": self.dpr,
                "mobile": False,
            },
        )

    def goto(self, url: str, wait_sec: float = 2.0):
        self.ws.call("Page.navigate", {"url": url})
        time.sleep(wait_sec)

    def js(self, expr: str):
        res = self.ws.call(
            "Runtime.evaluate",
            {"expression": expr, "returnByValue": True, "awaitPromise": True},
        )
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def wait_for(self, check_js: str, timeout: float = 15.0):
        deadline = time.time() + timeout
        while time.time() < deadline:
            if self.js(check_js):
                return True
            time.sleep(0.25)
        return False

    def screenshot_pil(self) -> Image.Image:
        res = self.ws.call("Page.captureScreenshot", {"format": "png"})
        raw = base64.b64decode(res["data"])
        from io import BytesIO
        return Image.open(BytesIO(raw)).convert("RGBA")

    def close(self):
        try:
            if hasattr(self, "ws"):
                self.ws.close()
        except Exception:
            pass
        try:
            self.proc.terminate()
            self.proc.wait(timeout=5)
        except Exception:
            try:
                self.proc.kill()
            except Exception:
                pass
        shutil.rmtree(self.tmp_profile, ignore_errors=True)


def annotate_image(img: Image.Image, boxes: list[dict], dpr: int = 2) -> Image.Image:
    """
    Draw crisp red rounded highlight rectangles + numbered red circle badges + concise white-pill red-border labels.
    Each box dict: {x, y, w, h, num, label, pos?: 'top'|'bottom'|'left'|'right'}
    Coordinates are in CSS pixels; multiplied by dpr automatically.
    """
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    iw, ih = img.size

    font_num = ImageFont.truetype(FONT_PATH, int(15 * dpr)) if FONT_PATH else ImageFont.load_default()
    font_lbl = ImageFont.truetype(FONT_PATH, int(13.5 * dpr)) if FONT_PATH else ImageFont.load_default()

    RED = (220, 38, 38, 255)
    RED_FILL = (220, 38, 38, 22)
    WHITE = (255, 255, 255, 255)
    DARK_RED = (153, 27, 27, 255)

    placed_pills = []

    for b in boxes:
        if not b or b.get("w", 0) <= 0 or b.get("h", 0) <= 0:
            continue
        pad = int(4 * dpr)
        rx1 = int(b["x"] * dpr) - pad
        ry1 = int(b["y"] * dpr) - pad
        rx2 = int((b["x"] + b["w"]) * dpr) + pad
        ry2 = int((b["y"] + b["h"]) * dpr) + pad
        # Skip boxes outside visible viewport
        if rx2 <= 10 or ry2 <= 10 or rx1 >= iw - 10 or ry1 >= ih - 10:
            continue
        x1 = max(2, rx1)
        y1 = max(2, ry1)
        x2 = min(iw - 3, rx2)
        y2 = min(ih - 3, ry2)
        if x2 <= x1 + int(8 * dpr) or y2 <= y1 + int(8 * dpr):
            continue

        # Subtle highlight wash + crisp red border
        draw.rounded_rectangle([x1, y1, x2, y2], radius=int(8 * dpr), fill=RED_FILL, outline=RED, width=int(3 * dpr))

        # Numbered circle badge + pill tag
        num_str = str(b["num"])
        label = b.get("label", "")
        pos = b.get("pos", "top")

        r = int(14 * dpr)
        l_bbox = draw.textbbox((0, 0), label, font=font_lbl)
        lw = l_bbox[2] - l_bbox[0]
        lh = l_bbox[3] - l_bbox[1]
        pill_h = max(int(28 * dpr), lh + int(10 * dpr))
        pill_w = (r * 2) + (lw + int(16 * dpr) if label else 0)

        # Preferred pill position
        if pos == "top":
            px = x1
            py = y1 - pill_h - int(6 * dpr)
            if py < int(6 * dpr):
                py = y2 + int(6 * dpr)
        elif pos == "bottom":
            px = x1
            py = y2 + int(6 * dpr)
            if py + pill_h > ih - int(6 * dpr):
                py = max(int(6 * dpr), y1 - pill_h - int(6 * dpr))
        elif pos == "right":
            px = x2 + int(8 * dpr)
            py = y1
            if px + pill_w > iw - int(6 * dpr):
                px = max(int(6 * dpr), x1 - pill_w - int(8 * dpr))
        elif pos == "top-right":
            px = x2 - pill_w
            py = y1 - pill_h - int(6 * dpr)
            if py < int(6 * dpr):
                py = y2 + int(6 * dpr)
        elif pos == "bottom-right":
            px = x2 - pill_w
            py = y2 + int(6 * dpr)
            if py + pill_h > ih - int(6 * dpr):
                py = max(int(6 * dpr), y1 - pill_h - int(6 * dpr))
        else:  # inside-top-left
            px = x1 + int(6 * dpr)
            py = y1 + int(6 * dpr)

        px = max(int(6 * dpr), min(iw - pill_w - int(6 * dpr), px))
        py = max(int(6 * dpr), min(ih - pill_h - int(6 * dpr), py))

        # Avoid overlapping previously placed pills
        for _ in range(6):
            overlap = False
            for ox1, oy1, ox2, oy2 in placed_pills:
                if not (px + pill_w < ox1 or px > ox2 or py + pill_h < oy1 or py > oy2):
                    overlap = True
                    py = min(ih - pill_h - int(6 * dpr), oy2 + int(4 * dpr))
                    break
            if not overlap:
                break
        placed_pills.append((px, py, px + pill_w, py + pill_h))

        # Draw pill shadow & white pill body with red border
        draw.rounded_rectangle(
            [px + int(2 * dpr), py + int(2 * dpr), px + pill_w + int(2 * dpr), py + pill_h + int(2 * dpr)],
            radius=pill_h // 2,
            fill=(15, 23, 42, 70),
        )
        draw.rounded_rectangle(
            [px, py, px + pill_w, py + pill_h],
            radius=pill_h // 2,
            fill=WHITE,
            outline=RED,
            width=int(2.2 * dpr),
        )
        # Solid red number circle on left of pill
        cx = px + pill_h // 2
        cy = py + pill_h // 2
        cr = pill_h // 2 - int(2 * dpr)
        draw.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=RED)
        nb = draw.textbbox((0, 0), num_str, font=font_num)
        nw, nh = nb[2] - nb[0], nb[3] - nb[1]
        draw.text((cx - nw / 2 - nb[0], cy - nh / 2 - nb[1]), num_str, fill=WHITE, font=font_num)

        if label:
            tx = px + pill_h + int(6 * dpr)
            ty = cy - lh / 2 - l_bbox[1]
            draw.text((tx, ty), label, fill=DARK_RED, font=font_lbl)

    composed = Image.alpha_composite(img, overlay).convert("RGB")
    # Downscale gracefully to 1440px wide so PNGs are razor-sharp yet lightweight for PDF/Git
    if composed.width > 1440:
        ratio = 1440 / composed.width
        composed = composed.resize((1440, int(composed.height * ratio)), Image.Resampling.LANCZOS)
    return composed


def save_annotated(browser: CDPBrowser, filename: str, specs: list[dict]):
    """
    specs: list of {num, label, js_rect, pos?}
    js_rect returns {x, y, w, h} in viewport CSS pixels (or null).
    """
    boxes = []
    for sp in specs:
        rect = browser.js(sp["js_rect"])
        if rect and rect.get("w", 0) > 0 and rect.get("h", 0) > 0:
            boxes.append({
                "x": rect["x"],
                "y": rect["y"],
                "w": rect["w"],
                "h": rect["h"],
                "num": sp["num"],
                "label": sp["label"],
                "pos": sp.get("pos", "top"),
            })
        else:
            print(f"  [WARN] Box #{sp['num']} ({sp['label']}) rect not found in {filename}")
    raw_img = browser.screenshot_pil()
    annotated = annotate_image(raw_img, boxes, dpr=browser.dpr)
    out_path = IMG_DIR / filename
    annotated.save(out_path, format="PNG", optimize=True)
    print(f"[CAPTURED] {filename} ({out_path.stat().st_size / 1024:.1f} KB, {len(boxes)}/{len(specs)} annotations)")


def rect_by_selector(sel: str) -> str:
    return f"""(() => {{
      const el = document.querySelector({json.dumps(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {{x: r.left, y: r.top, w: r.width, h: r.height}};
    }})()"""


def rect_by_text(tag_sel: str, needle: str, ancestor_sel: str = "") -> str:
    return f"""(() => {{
      const els = [...document.querySelectorAll({json.dumps(tag_sel)})]
        .filter(e => (e.textContent || '').includes({json.dumps(needle)}))
        .map(e => {{
          const r = e.getBoundingClientRect();
          return {{el: e, area: r.width * r.height, w: r.width, h: r.height}};
        }})
        .filter(x => x.w > 2 && x.h > 2)
        .sort((a, b) => a.area - b.area);
      if (!els.length) return null;
      const hit = els[0].el;
      const target = {json.dumps(ancestor_sel)} ? (hit.closest({json.dumps(ancestor_sel)}) || hit) : hit;
      const r = target.getBoundingClientRect();
      return {{x: r.left, y: r.top, w: r.width, h: r.height}};
    }})()"""


def rect_union(exprs: list[str]) -> str:
    arr = "[" + ",".join(exprs) + "]"
    return f"""(() => {{
      const rs = {arr}.filter(r => r && r.w > 0 && r.h > 0);
      if (!rs.length) return null;
      const x1 = Math.min(...rs.map(r => r.x));
      const y1 = Math.min(...rs.map(r => r.y));
      const x2 = Math.max(...rs.map(r => r.x + r.w));
      const y2 = Math.max(...rs.map(r => r.y + r.h));
      return {{x: x1, y: y1, w: x2 - x1, h: y2 - y1}};
    }})()"""


def main():
    b = CDPBrowser(width=1440, height=900, dpr=2)
    try:
        # 0. Login normally via /login form
        print("Logging in via /login ...")
        b.goto(f"{BASE_URL}/login", wait_sec=2.0)
        b.wait_for("!!document.querySelector('input[type=\"password\"]')")
        b.js(f"""(() => {{
          const u = document.querySelector('#username, input[name=\"username\"], input[type=\"text\"]');
          const p = document.querySelector('#password, input[name=\"password\"], input[type=\"password\"]');
          if (u) {{ u.value = {json.dumps(USERNAME)}; u.dispatchEvent(new Event('input', {{bubbles:true}})); }}
          if (p) {{ p.value = {json.dumps(PASSWORD)}; p.dispatchEvent(new Event('input', {{bubbles:true}})); }}
          const btn = document.querySelector('button[type=\"submit\"], #loginBtn, button');
          if (btn) btn.click();
        }})()""")
        ok = b.wait_for("location.pathname === '/' && !!document.querySelector('#cardErp')", timeout=12.0)
        if not ok:
            raise RuntimeError(f"Login did not reach portal, current URL: {b.js('location.href')}")
        time.sleep(1.5)

        # ------------------------------------------------------------------
        # ERP 1: Unified Portal
        # ------------------------------------------------------------------
        b.set_viewport(1440, 820)
        time.sleep(0.5)
        save_annotated(b, "erp_01_portal.png", [
            {"num": 1, "label": "外贸业务后台 ERP", "js_rect": rect_by_selector("#cardErp"), "pos": "bottom"},
            {"num": 2, "label": "视频生成智能体", "js_rect": rect_by_selector("#cardStudio"), "pos": "bottom"},
            {"num": 3, "label": "企业资料与知识库", "js_rect": rect_by_selector("#cardKb"), "pos": "bottom"},
            {"num": 4, "label": "海外英文独立站", "js_rect": rect_by_selector("#cardSite"), "pos": "bottom"},
            {"num": 5, "label": "当前角色权限标识", "js_rect": rect_by_selector(".user-box"), "pos": "bottom-right"},
        ])

        # ------------------------------------------------------------------
        # ERP 2: Generator Products Catalog
        # ------------------------------------------------------------------
        b.set_viewport(1440, 920)
        b.goto(f"{BASE_URL}/erp/", wait_sec=2.2)
        b.wait_for("!!document.querySelector('aside nav button')")
        # Click "发电机机型库"
        b.js("""(() => {
          const btn = [...document.querySelectorAll('aside nav button')].find(x => x.textContent.includes('发电机机型库'));
          if (btn) btn.click();
        })()""")
        b.wait_for("document.body.innerText.includes('快速报价')", timeout=10.0)
        time.sleep(1.5)
        save_annotated(b, "erp_02_products.png", [
            {"num": 1, "label": "一键同步到官网 / 新增机型", "js_rect": rect_union([
                rect_by_text("button", "一键发布到独立站"),
                rect_by_text("button", "新增机型"),
            ]), "pos": "bottom-right"},
            {"num": 2, "label": "按实时汇率+18%批量调价", "js_rect": rect_by_text("button", "重算", "div.rounded-xl"), "pos": "top-right"},
            {"num": 3, "label": "品牌 / 功率段 / 80%标配筛选", "js_rect": rect_union([
                rect_by_text("button", "全部系列"),
                rect_by_text("button", "风冷一体机"),
                rect_by_text("button", "100%足功率"),
            ]), "pos": "top-right"},
            {"num": 4, "label": "1秒带图快速出报价单", "js_rect": rect_by_text("button", "快速报价"), "pos": "bottom"},
        ])

        # ------------------------------------------------------------------
        # ERP 3: Edit Product Modal (kVA/kW auto convert, unit dropdown, auto-grow)
        # ------------------------------------------------------------------
        b.js("""(() => {
          const btn = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '编辑');
          if (btn) btn.click();
        })()""")
        b.wait_for("document.body.innerText.includes('PF=0.8')", timeout=8.0)
        time.sleep(0.8)
        # Scroll modal form slightly so kVA/kW, unit dropdown, image picker, and auto-grow specs are all visible
        b.js("""(() => {
          const form = document.querySelector('div.fixed form');
          if (form) form.scrollTop = 210;
        })()""")
        time.sleep(0.5)
        save_annotated(b, "erp_03_product_modal.png", [
            {"num": 1, "label": "仅输数字，kVA/kW双向自动换算", "js_rect": rect_union([
                rect_by_text("label", "功率 (kVA)", "div"),
                rect_by_text("label", "功率 (kW)", "div"),
            ]), "pos": "top"},
            {"num": 2, "label": "长宽高自动算体积 CBM", "js_rect": rect_by_text("label", "单台体积", "div"), "pos": "top-right"},
            {"num": 3, "label": "外贸常用单位下拉框", "js_rect": rect_by_text("label", "计量单位", "div"), "pos": "top-right"},
            {"num": 4, "label": "从共享素材库带图选实拍图", "js_rect": rect_by_text("button", "从共享素材库带图挑选"), "pos": "top"},
            {"num": 5, "label": "自适应撑高，文字不再截断", "js_rect": rect_union([
                rect_by_text("label", "报关规范申报要素", "div"),
                rect_by_text("label", "详细技术规格描述", "div"),
            ]), "pos": "top-right"},
        ])
        # Close modal
        b.js("""(() => {
          const btn = [...document.querySelectorAll('div.fixed button')].find(x => x.textContent.trim() === '取消');
          if (btn) btn.click();
        })()""")
        time.sleep(0.5)

        # ------------------------------------------------------------------
        # ERP 4: Document Studio — Quotation (Quick Quote on first generator!)
        # ------------------------------------------------------------------
        b.js("""(() => {
          const btn = [...document.querySelectorAll('button')].find(x => x.textContent.includes('快速报价'));
          if (btn) btn.click();
        })()""")
        b.wait_for("document.body.innerText.includes('智能解析询盘')", timeout=10.0)
        time.sleep(1.5)
        save_annotated(b, "erp_04_studio_quote.png", [
            {"num": 1, "label": "智能解析询盘 / 邮件话术 / 导出PDF", "js_rect": rect_union([
                rect_by_text("button", "智能解析询盘"),
                rect_by_text("button", "保存单据"),
                rect_by_text("button", "导出高清 PDF"),
            ]), "pos": "top-right"},
            {"num": 2, "label": "7套单证一键切换 + 11种语言", "js_rect": rect_by_text("button", "报价单 QT", "div.no-print"), "pos": "bottom-right"},
            {"num": 3, "label": "成交前必核对：出单红线四件套", "js_rect": rect_by_text("div", "出单红线核对", "div.bg-rose-50\\/60"), "pos": "bottom"},
            {"num": 4, "label": "右侧实时生成专业英文 A4 单证", "js_rect": rect_by_selector(".print-only-sheet"), "pos": "inside-top-left"},
        ])

        # ------------------------------------------------------------------
        # ERP 5: Sales Contract (18 articles + Templates) & Item Picker
        # ------------------------------------------------------------------
        b.set_viewport(1440, 960)
        b.js("""(() => {
          const btn = [...document.querySelectorAll('button')].find(x => x.textContent.includes('销售合同 SC'));
          if (btn) btn.click();
        })()""")
        time.sleep(1.0)
        b.js("window.scrollTo(0, 60)")
        time.sleep(0.5)
        save_annotated(b, "erp_05_studio_contract.png", [
            {"num": 1, "label": "已切到「销售合同 SC」标签", "js_rect": rect_by_text("button", "销售合同 SC"), "pos": "top"},
            {"num": 2, "label": "6套合同模板（默认18条完整版）+ 自定义微调", "js_rect": rect_by_text("span", "发电机出口正式合同模板", "div.no-print"), "pos": "bottom"},
            {"num": 3, "label": "默认 50% T/T 定金 + 船名航次字段", "js_rect": rect_by_text("h3", "2. 贸易条款", "div.bg-white"), "pos": "inside-top-left"},
        ])

        # ERP 5b: Scroll down to show Item Picker + Container Check + Internal Profit/Tax Rebate Panel
        b.set_viewport(1440, 1020)
        b.js("""(() => {
          const el = [...document.querySelectorAll('h3')].find(x => x.textContent.includes('3. 发电机'));
          if (el) el.scrollIntoView({block: 'start'});
          window.scrollBy(0, -145);
        })()""")
        time.sleep(0.6)
        save_annotated(b, "erp_05b_finance.png", [
            {"num": 1, "label": "带图挑选发电机（含中文对照，单证只留英文）", "js_rect": rect_by_text("button", "带图挑选发电机机型"), "pos": "top"},
            {"num": 2, "label": "自动测算总体积、总毛重与建议柜型", "js_rect": rect_by_text("div", "建议柜型", "div.rounded-lg"), "pos": "top"},
            {"num": 3, "label": "内部成本毛利 / 13%退税 / 收款流水 / 附件（绝不打印）", "js_rect": rect_by_text("h3", "4. 内部财务", "div.bg-white"), "pos": "top"},
        ])
        b.set_viewport(1440, 920)
        b.js("window.scrollTo(0, 0)")

        # ------------------------------------------------------------------
        # ERP 6: Customers CRM
        # ------------------------------------------------------------------
        b.js("""(() => {
          const btn = [...document.querySelectorAll('aside nav button')].find(x => x.textContent.includes('海外客户 CRM'));
          if (btn) btn.click();
        })()""")
        b.wait_for("document.body.innerText.includes('新增海外客户')", timeout=10.0)
        time.sleep(1.0)
        # If any customer exists, open its followup panel
        b.js("""(() => {
          const btn = [...document.querySelectorAll('button')].find(x => x.textContent.includes('跟进'));
          if (btn) btn.click();
        })()""")
        time.sleep(0.8)
        save_annotated(b, "erp_06_customers.png", [
            {"num": 1, "label": "手动录入新客户（官网询盘会自动同步）", "js_rect": rect_by_text("button", "新增客户"), "pos": "bottom-right"},
            {"num": 2, "label": "按公司名/国家/联系人检索客户", "js_rect": rect_by_selector('input[placeholder*="搜索"]'), "pos": "right"},
            {"num": 3, "label": "客户档案台账与跟进记录", "js_rect": rect_by_selector("table"), "pos": "bottom"},
        ])

        # ------------------------------------------------------------------
        # ERP 7: Enterprise Knowledge Base (/kb/)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 880)
        b.goto(f"{BASE_URL}/kb/", wait_sec=2.2)
        b.wait_for("document.querySelectorAll('.doc-card').length > 0", timeout=10.0)
        time.sleep(1.0)
        save_annotated(b, "erp_07_kb.png", [
            {"num": 1, "label": "按资料分类 & 权限筛选", "js_rect": rect_by_selector("aside"), "pos": "inside-top-left"},
            {"num": 2, "label": "全文检索（PDF/Word/Excel正文也能搜）", "js_rect": rect_by_selector(".search-box"), "pos": "bottom"},
            {"num": 3, "label": "上传新资料或新建文本卡片", "js_rect": rect_by_selector("#openUploadBtn"), "pos": "bottom-right"},
            {"num": 4, "label": "在线预览表格/PDF、下载或编辑属性", "js_rect": rect_by_selector(".doc-card"), "pos": "bottom"},
        ])

        # ------------------------------------------------------------------
        # STUDIO 1: Promo Studio Home (/studio/#/)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 880)
        b.goto(f"{BASE_URL}/studio/#/", wait_sec=2.5)
        b.wait_for("document.querySelectorAll('.job-card').length > 0 || document.body.innerText.includes('我的视频')", timeout=12.0)
        time.sleep(1.2)
        save_annotated(b, "studio_01_home.png", [
            {"num": 1, "label": "顶部 4 大功能页（金色「高定大片」最常用）", "js_rect": rect_by_selector(".topnav"), "pos": "bottom"},
            {"num": 2, "label": "语音/拖视频「对话制片」 & 预算设置", "js_rect": rect_by_selector(".topbar-right"), "pos": "bottom-right"},
            {"num": 3, "label": "一键进入高定大片 / 新建单品视频 / 回收站", "js_rect": rect_union([
                rect_by_text("button", "回收站"),
                rect_by_text("a", "新建视频"),
            ]), "pos": "bottom-right"},
            {"num": 4, "label": "历史视频任务（点卡片随时回看或重剪）", "js_rect": rect_by_selector(".job-card"), "pos": "bottom"},
        ])

        # ------------------------------------------------------------------
        # STUDIO 2: Dinggang Cinema Studio (/studio/#/cinema)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 960)
        b.goto(f"{BASE_URL}/studio/#/cinema", wait_sec=2.5)
        b.wait_for("document.body.innerText.includes('鼎钢高定品牌大片工坊')", timeout=12.0)
        time.sleep(1.2)
        b.js("window.scrollTo(0, 120)")
        time.sleep(0.5)
        save_annotated(b, "studio_02_cinema.png", [
            {"num": 1, "label": "3个视频槽位：拖入或「带图更换」选素材", "js_rect": rect_by_selector(".cinema-slots"), "pos": "top"},
            {"num": 2, "label": "选场景预设（自动填入5句电影旁白）", "js_rect": rect_by_selector(".cinema-preset-grid"), "pos": "top"},
            {"num": 3, "label": "5幕英文旁白（自动撑高 + 实时算预计秒数）", "js_rect": rect_union([
                rect_by_text("label", "第 1 幕", "div.field"),
                rect_by_text("label", "第 3 幕", "div.field"),
                rect_by_text("label", "第 5 幕", "div.field"),
            ]), "pos": "top"},
        ])

        # ------------------------------------------------------------------
        # STUDIO 3: Finished Cinema Film + 8-frame QC Sheet (click first cinema card)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 900)
        b.goto(f"{BASE_URL}/studio/#/", wait_sec=2.0)
        b.wait_for("document.querySelectorAll('.job-card').length > 0", timeout=10.0)
        b.js("""(() => {
          const cards = [...document.querySelectorAll('.job-card')];
          const hit = cards.find(c => c.textContent.includes('高定大片') && c.textContent.includes('已完成')) || cards[0];
          if (hit) hit.click();
        })()""")
        b.wait_for("!!document.querySelector('video')", timeout=12.0)
        time.sleep(2.0)
        save_annotated(b, "studio_03_cinema_result.png", [
            {"num": 1, "label": "成片在线试看 & 一键下载 MP4", "js_rect": rect_by_text("h2", "成片", "div.card"), "pos": "inside-top-left"},
            {"num": 2, "label": "8帧画面质检总览（点图放大防穿帮）", "js_rect": rect_by_text("h2", "8 帧画面质检总览", "div.card"), "pos": "top-right"},
            {"num": 3, "label": "高定规范自动质检绿勾", "js_rect": rect_by_text("h2", "质检", "div.card"), "pos": "top-right"},
        ])

        # ------------------------------------------------------------------
        # STUDIO 4: 4-Step Standard Product Promo (/studio/#/new)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 920)
        b.goto(f"{BASE_URL}/studio/#/new", wait_sec=2.2)
        b.wait_for("document.body.innerText.includes('产品资料')", timeout=10.0)
        time.sleep(1.2)
        save_annotated(b, "studio_04_new_product.png", [
            {"num": 1, "label": "4步出片向导", "js_rect": rect_union([
                rect_by_text("button,a,div", "填写信息，上传素材", "button,a,div"),
                rect_by_text("button,a,div", "预览、下载发布包", "button,a,div"),
            ]), "pos": "bottom"},
            {"num": 2, "label": "从 ERP 机型库一键带图导入参数", "js_rect": rect_by_text("button", "ERP"), "pos": "bottom"},
            {"num": 3, "label": "填完产品资料后点底部「下一步：分镜」", "js_rect": rect_by_text("h2", "产品资料", "div.card"), "pos": "top-right"},
        ])

        # ------------------------------------------------------------------
        # STUDIO 5: Chat Studio Drawer (Voice + Drag Video)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 880)
        b.goto(f"{BASE_URL}/studio/#/cinema", wait_sec=2.0)
        b.wait_for("!!document.querySelector('#btn-chat')", timeout=10.0)
        b.js("document.querySelector('#btn-chat').click()")
        b.wait_for("!!document.querySelector('.chat-drawer.is-open, .chat-panel, .chat-input')", timeout=8.0)
        time.sleep(1.0)
        save_annotated(b, "studio_05_chat.png", [
            {"num": 1, "label": "点击右上角随时呼出「对话制片」", "js_rect": rect_by_selector("#btn-chat"), "pos": "bottom-right"},
            {"num": 2, "label": "把视频拖进来，或直接从素材库挑选", "js_rect": rect_by_text("button", "传视频", "div"), "pos": "top"},
            {"num": 3, "label": "点麦克风直接语音说话提需求", "js_rect": rect_by_selector(".chat-input-wrap"), "pos": "top-right"},
        ])
        # Close chat drawer cleanly before capturing Library
        b.js("document.querySelector('#btn-chat')?.click()")
        time.sleep(0.4)

        # ------------------------------------------------------------------
        # STUDIO 6: Shared Media Library (/studio/#/library)
        # ------------------------------------------------------------------
        b.set_viewport(1440, 880)
        b.goto(f"{BASE_URL}/studio/#/library", wait_sec=2.8)
        b.wait_for("document.body.innerText.includes('公共素材库') || document.querySelectorAll('img').length > 3", timeout=12.0)
        time.sleep(1.8)
        save_annotated(b, "studio_06_library.png", [
            {"num": 1, "label": "按关键词/视频图片/竖屏横屏/未用过筛选", "js_rect": rect_by_selector("input.search"), "pos": "bottom"},
            {"num": 2, "label": "填分类目录上传新实拍，ERP与视频端共享", "js_rect": rect_by_text("button", "上传"), "pos": "bottom-right"},
            {"num": 3, "label": "350+中文命名素材（按需加载小图省流量）", "js_rect": rect_by_selector("main .grid > div"), "pos": "right"},
        ])

    finally:
        b.close()


if __name__ == "__main__":
    main()
