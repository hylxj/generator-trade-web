#!/usr/bin/env python3
"""Structured preview & text extraction helper for Dinggang KB (/kb).

Usage:
  kb_preview.py preview <file_path> <ext> [sheet_index]
  kb_preview.py extract <file_path> <ext>
"""
from __future__ import annotations

import base64
import datetime
import json
import re
import subprocess
import sys
from pathlib import Path


def _fmt_cell(val) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime.datetime):
        return val.strftime("%Y-%m-%d %H:%M") if (val.hour or val.minute) else val.strftime("%Y-%m-%d")
    if isinstance(val, datetime.date):
        return val.strftime("%Y-%m-%d")
    if isinstance(val, float):
        if val.is_integer():
            return str(int(val))
        return f"{val:.4f}".rstrip("0").rstrip(".")
    return str(val).strip()


def preview_xlsx(file_path: Path, sheet_idx: int = 0, max_rows: int = 400, max_cols: int = 40) -> dict:
    import openpyxl

    wb = openpyxl.load_workbook(str(file_path), read_only=True, data_only=True)
    try:
        names = list(wb.sheetnames)
        if not names:
            return {"type": "spreadsheet", "sheets": [], "active_sheet": 0, "sheet_name": "", "total_rows": 0, "truncated": False, "max_cols": 0, "rows": []}
        idx = max(0, min(sheet_idx, len(names) - 1))
        ws = wb[names[idx]]

        rows: list[list[str]] = []
        total_non_empty = 0
        max_c = 0
        truncated = False

        for raw_row in ws.iter_rows(values_only=True):
            cells = [_fmt_cell(c) for c in raw_row[:max_cols]]
            while cells and cells[-1] == "":
                cells.pop()
            if not cells:
                continue
            total_non_empty += 1
            if len(rows) < max_rows:
                rows.append(cells)
                if len(cells) > max_c:
                    max_c = len(cells)
            else:
                truncated = True
                if total_non_empty >= max_rows + 5000:
                    break

        # Pad rows to uniform width
        if max_c > 0:
            rows = [r + [""] * (max_c - len(r)) for r in rows]

        return {
            "type": "spreadsheet",
            "sheets": names,
            "active_sheet": idx,
            "sheet_name": names[idx],
            "total_rows": total_non_empty,
            "shown_rows": len(rows),
            "truncated": truncated,
            "max_cols": max_c,
            "rows": rows,
        }
    finally:
        wb.close()


def preview_xls(file_path: Path, sheet_idx: int = 0, max_rows: int = 400, max_cols: int = 40) -> dict:
    import xlrd

    wb = xlrd.open_workbook(str(file_path))
    names = wb.sheet_names()
    if not names:
        return {"type": "spreadsheet", "sheets": [], "active_sheet": 0, "sheet_name": "", "total_rows": 0, "truncated": False, "max_cols": 0, "rows": []}
    idx = max(0, min(sheet_idx, len(names) - 1))
    ws = wb.sheet_by_index(idx)
    rows: list[list[str]] = []
    max_c = 0
    total_non_empty = 0
    for r in range(ws.nrows):
        cells = [_fmt_cell(ws.cell_value(r, c)) for c in range(min(ws.ncols, max_cols))]
        while cells and cells[-1] == "":
            cells.pop()
        if not cells:
            continue
        total_non_empty += 1
        if len(rows) < max_rows:
            rows.append(cells)
            max_c = max(max_c, len(cells))
    if max_c > 0:
        rows = [r + [""] * (max_c - len(r)) for r in rows]
    return {
        "type": "spreadsheet",
        "sheets": names,
        "active_sheet": idx,
        "sheet_name": names[idx],
        "total_rows": total_non_empty,
        "shown_rows": len(rows),
        "truncated": total_non_empty > len(rows),
        "max_cols": max_c,
        "rows": rows,
    }


def preview_docx(file_path: Path) -> dict:
    import mammoth

    img_budget = [1_500_000]  # cap total embedded image bytes in HTML preview

    def convert_image(image):
        with image.open() as img_file:
            raw = img_file.read()
        if len(raw) > 500_000 or img_budget[0] <= 0:
            return {"src": ""}
        img_budget[0] -= len(raw)
        b64 = base64.b64encode(raw).decode("ascii")
        return {"src": f"data:{image.content_type};base64,{b64}"}

    with open(file_path, "rb") as f:
        result = mammoth.convert_to_html(f, convert_image=mammoth.images.img_element(convert_image))
    return {
        "type": "html",
        "html": result.value or "<p>（文档内容为空）</p>",
    }


def preview_doc(file_path: Path) -> dict:
    # Try antiword first (handles legacy Word .doc tables & Chinese UTF-8 cleanly)
    try:
        proc = subprocess.run(
            ["antiword", "-m", "UTF-8.txt", "-w", "0", str(file_path)],
            capture_output=True,
            timeout=15,
        )
        if proc.returncode == 0 and proc.stdout:
            text = proc.stdout.decode("utf-8", errors="ignore").strip()
            if len(text) > 20:
                return {"type": "doc_text", "text": text[:120000], "engine": "antiword"}
    except Exception:
        pass

    # Fallback: UTF-16LE readable extraction
    data = file_path.read_bytes()
    u16 = data.decode("utf-16le", errors="ignore")
    runs = re.findall(r"[\u4e00-\u9fffA-Za-z0-9\-\./:%（）()、，。；： ]{4,}", u16)
    lines = []
    seen = set()
    for r in runs:
        r = re.sub(r"\s+", " ", r).strip()
        if len(r) >= 4 and r not in seen and not r.startswith("Normal"):
            seen.add(r)
            lines.append(r)
        if len(lines) >= 1200:
            break
    return {"type": "doc_text", "text": "\n".join(lines)[:80000], "engine": "fallback"}


def extract_text(file_path: Path, ext: str) -> str:
    ext = ext.lower()
    if ext == ".xlsx":
        data = preview_xlsx(file_path, 0, max_rows=300, max_cols=30)
        parts = ["工作表目录: " + "、".join(data.get("sheets", []))]
        for row in data.get("rows", [])[:250]:
            line = " | ".join(c for c in row if c)
            if line:
                parts.append(line)
        return "\n".join(parts)[:80000]
    if ext == ".xls":
        data = preview_xls(file_path, 0, max_rows=300, max_cols=30)
        parts = ["工作表目录: " + "、".join(data.get("sheets", []))]
        for row in data.get("rows", [])[:250]:
            line = " | ".join(c for c in row if c)
            if line:
                parts.append(line)
        return "\n".join(parts)[:80000]
    if ext == ".docx":
        import mammoth
        with open(file_path, "rb") as f:
            res = mammoth.extract_raw_text(f)
        return (res.value or "").strip()[:80000]
    if ext == ".doc":
        return preview_doc(file_path).get("text", "")[:80000]
    if ext == ".pdf":
        import pypdf
        reader = pypdf.PdfReader(str(file_path))
        chunks = []
        for idx, page in enumerate(reader.pages[:50]):
            txt = (page.extract_text() or "").strip()
            if txt:
                chunks.append(f"--- 第 {idx + 1} 页 ---\n{txt}")
            if sum(len(c) for c in chunks) > 70000:
                break
        return "\n\n".join(chunks)[:80000]
    if ext in (".txt", ".md", ".csv", ".json"):
        return file_path.read_text(encoding="utf-8", errors="ignore")[:80000]
    return ""


def main() -> None:
    if len(sys.argv) < 4:
        print(json.dumps({"error": "invalid args"}))
        sys.exit(1)

    cmd = sys.argv[1]
    file_path = Path(sys.argv[2])
    ext = sys.argv[3].lower()
    if not ext.startswith("."):
        ext = "." + ext

    if cmd == "preview":
        sheet_idx = int(sys.argv[4]) if len(sys.argv) > 4 else 0
        if ext == ".xlsx":
            out = preview_xlsx(file_path, sheet_idx)
        elif ext == ".xls":
            out = preview_xls(file_path, sheet_idx)
        elif ext == ".docx":
            out = preview_docx(file_path)
        elif ext == ".doc":
            out = preview_doc(file_path)
        else:
            out = {"type": "unsupported", "ext": ext}
        print(json.dumps(out, ensure_ascii=False))
    elif cmd == "extract":
        text = extract_text(file_path, ext)
        print(json.dumps({"text": text}, ensure_ascii=False))
    else:
        print(json.dumps({"error": f"unknown cmd: {cmd}"}))
        sys.exit(1)


if __name__ == "__main__":
    main()
