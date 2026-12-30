#!/usr/bin/env python3
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "index.html",
    "vercel.json",
    "css/shelf.css",
    "js/catalog-demo.js",
    "js/storage.js",
    "js/audio-fx.js",
    "js/covers.js",
    "js/shelf-render.js",
    "js/roulette.js",
    "js/advisor.js",
    "js/modal.js",
    "js/app.js",
    "README.md",
    "LICENSE",
    ".gitignore",
]

REQUIRED_HEADERS = {
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Cross-Origin-Opener-Policy",
    "Cross-Origin-Resource-Policy",
}

FORBIDDEN_SINKS = [
    r"\.innerHTML\b",
    r"\.outerHTML\b",
    r"\.insertAdjacentHTML\b",
    r"\bdocument\.write\s*\(",
    r"\beval\s*\(",
    r"\bnew\s+Function\s*\(",
    r"javascript\s*:",
]

ALLOWED_EXTERNAL_URLS = {
    "http://www.w3.org/2000/svg",
    "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/",
    "https://generativelanguage.googleapis.com/v1beta/models/",
}


def check_balanced_delimiters(text):
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}
    i = 0
    n = len(text)
    in_str = None
    in_line = False
    in_block = False
    prev_sig = ""
    expr_prev = set("=([{,;:!?&|+-*%^~<>")
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_line:
            if ch == "\n":
                in_line = False
        elif in_block:
            if ch == "*" and nxt == "/":
                in_block = False
                i += 1
        elif in_str:
            if ch == "\\":
                i += 1
            elif ch == in_str:
                in_str = None
                prev_sig = "s"
        else:
            if ch == "/" and nxt == "/":
                in_line = True
                i += 1
            elif ch == "/" and nxt == "*":
                in_block = True
                i += 1
            elif ch == "/" and (prev_sig == "" or prev_sig in expr_prev):
                j = i + 1
                in_cls = False
                ended = False
                while j < n and text[j] != "\n":
                    rc = text[j]
                    if rc == "\\":
                        j += 2
                        continue
                    if rc == "[":
                        in_cls = True
                    elif rc == "]":
                        in_cls = False
                    elif rc == "/" and not in_cls:
                        ended = True
                        j += 1
                        while j < n and text[j].isalpha():
                            j += 1
                        break
                    j += 1
                if ended:
                    i = j
                    prev_sig = "r"
                    continue
            elif ch in ("'", '"'):
                in_str = ch
            elif ch in ("(", "[", "{"):
                stack.append(ch)
                prev_sig = ch
            elif ch in (")", "]", "}"):
                if not stack or stack[-1] != pairs[ch]:
                    return False, f"unexpected {ch} at {i}"
                stack.pop()
                prev_sig = ch
            elif not ch.isspace():
                prev_sig = ch
        i += 1
    if stack:
        return False, f"unclosed {stack[-1]}"
    return True, "ok"


def comment_density(text):
    code = 0
    comments = 0
    in_block = False
    for line in text.splitlines():
        s = line.strip()
        if not s:
            continue
        if in_block:
            comments += 1
            if "*/" in s:
                in_block = False
        elif s.startswith("/*"):
            comments += 1
            if "*/" not in s:
                in_block = True
        elif s.startswith("//"):
            comments += 1
        else:
            code += 1
    total = code + comments
    return comments / total if total else 0.0


class TestEstanteJogos(unittest.TestCase):
    def test_01_required_files_exist(self):
        for rel in REQUIRED_FILES:
            p = ROOT / rel
            self.assertTrue(p.is_file(), f"Missing: {rel}")
            self.assertGreater(p.stat().st_size, 0, f"Empty: {rel}")

    def test_02_vercel_security_headers(self):
        data = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        headers = {h["key"]: h["value"] for h in data["headers"][0]["headers"]}
        self.assertEqual(set(headers.keys()), REQUIRED_HEADERS)
        csp = headers["Content-Security-Policy"]
        for d in [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self'",
            "font-src 'self'",
            "connect-src 'self' https://generativelanguage.googleapis.com",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
            "upgrade-insecure-requests",
        ]:
            self.assertIn(d, csp)

    def test_03_html_strict_csp_and_refs(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        scripts = re.findall(r"<script\b([^>]*)>(.*?)</script>", html, re.S | re.I)
        self.assertEqual(len(scripts), 9)
        for attrs, body in scripts:
            self.assertIn("src=", attrs)
            self.assertEqual(body.strip(), "")
        self.assertIsNone(re.search(r"<style\b", html, re.I))
        self.assertIsNone(re.search(r"\bstyle\s*=", html, re.I))
        self.assertIsNone(re.search(r"\bon[a-z]+\s*=", html, re.I))
        for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
            self.assertTrue((ROOT / ref).is_file(), f"Broken local ref: {ref}")

    def test_04_no_unsafe_dom_sinks_or_inline_styles(self):
        for rel in [f for f in REQUIRED_FILES if f.endswith(".js")]:
            txt = (ROOT / rel).read_text(encoding="utf-8")
            for pat in FORBIDDEN_SINKS:
                self.assertIsNone(re.search(pat, txt), f"Forbidden sink {pat} in {rel}")
            self.assertIsNone(re.search(r'\.setAttribute\(\s*["\']style["\']', txt), f"Inline style attr in {rel}")
            self.assertIsNone(re.search(r"\.style\.", txt), f"Direct style mutation in {rel}")

    def test_05_no_api_key_leak_and_safe_byok_header(self):
        for rel in REQUIRED_FILES:
            txt = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIsNone(re.search(r"AIza[0-9A-Za-z\-_]{10,}", txt), f"API key leaked in {rel}")
            self.assertIsNone(re.search(r"\?key=", txt), f"Query string API key in {rel}")
        advisor = (ROOT / "js/advisor.js").read_text(encoding="utf-8")
        self.assertIn("x-goog-api-key", advisor)
        self.assertIn("scoreLocal", advisor)
        self.assertIn("encodeURIComponent", advisor)

    def test_06_no_unauthorized_external_urls(self):
        for rel in [f for f in REQUIRED_FILES if f.endswith((".html", ".js", ".css"))]:
            txt = (ROOT / rel).read_text(encoding="utf-8")
            for u in re.findall(r"https?://[^\s'\"<>)]+", txt):
                self.assertIn(u, ALLOWED_EXTERNAL_URLS, f"Unexpected external URL {u} in {rel}")

    def test_07_js_and_css_delimiters_and_strict_mode(self):
        for jf in sorted((ROOT / "js").glob("*.js")):
            txt = jf.read_text(encoding="utf-8")
            self.assertIn("'use strict';", txt, jf.name)
            ok, msg = check_balanced_delimiters(txt)
            self.assertTrue(ok, f"{jf.name}: {msg}")
            self.assertLess(comment_density(txt), 0.12, f"High comment density in {jf.name}")
            self.assertIsNone(re.search(r"\b(TODO|FIXME|XXX)\b", txt), jf.name)
        css = (ROOT / "css/shelf.css").read_text(encoding="utf-8")
        ok, msg = check_balanced_delimiters(css)
        self.assertTrue(ok, f"shelf.css: {msg}")

    def test_08_dom_ids_referenced_in_js_exist(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        ids = set(re.findall(r'\bid="([^"]+)"', html))
        app_js = (ROOT / "js/app.js").read_text(encoding="utf-8")
        referenced = set(re.findall(r"\$\('([^']+)'\)", app_js))
        missing = sorted(referenced - ids)
        self.assertEqual(missing, [], f"Missing DOM IDs: {missing}")

    def test_09_demo_catalog_and_wishlist_sanitized(self):
        cat = (ROOT / "js/catalog-demo.js").read_text(encoding="utf-8")
        demo_count = len(re.findall(r"id: 'demo-", cat))
        wish_count = len(re.findall(r"id: 'wish-", cat))
        self.assertEqual(demo_count, 26)
        self.assertEqual(wish_count, 4)
        for cat_id in ("curto", "acao", "indie", "historia", "rpg", "estrategia"):
            self.assertIn(f"id: '{cat_id}'", cat)

    def test_10_storage_limits_and_csv_neutralization(self):
        st = (ROOT / "js/storage.js").read_text(encoding="utf-8")
        self.assertIn("512 * 1024", st)
        self.assertIn("indexedDB", st)
        self.assertIn("sessionStorage", st)
        self.assertIn("localStorage", st)
        self.assertIn("escapeCSV", st)

    def test_11_no_emojis_in_ui_or_readme(self):
        emoji_re = re.compile("[\U0001F300-\U0001FAFF\U00002600-\U000027BF]")
        for rel in ("index.html", "README.md"):
            txt = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIsNone(emoji_re.search(txt), f"Emoji in {rel}")

    def test_12_license_and_gitignore(self):
        lic = (ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertIn("MIT License", lic)
        self.assertIn("2026 Carlos", lic)
        gi = (ROOT / ".gitignore").read_text(encoding="utf-8")
        self.assertIn("__pycache__/", gi)


if __name__ == "__main__":
    unittest.main(verbosity=2)
