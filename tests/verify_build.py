#!/usr/bin/env python3
"""Static checks for generated website/offline HTML. Does not replace browser/offline tests."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"

class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.external = []
        self.local = []
        self.ids = set()
        self.csp = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script":
            if a.get("id"):
                self.ids.add(a["id"])
            src = a.get("src", "")
            if src and not src.startswith("data:"):
                (self.external if src.startswith(("http://", "https://", "//")) else self.local).append(src)
        if tag == "link":
            href = a.get("href", "")
            if href and not href.startswith("data:"):
                (self.external if href.startswith(("http://", "https://", "//")) else self.local).append(href)
        if tag == "meta" and a.get("http-equiv", "").lower() == "content-security-policy":
            self.csp = True

def check(path, offline):
    html = path.read_text(encoding="utf-8")
    assert "<title>個資去識別化工作台 2.0</title>" in html, f"{path}: wrong title"
    assert "長照資料去識別化" not in html, f"{path}: legacy title remains"
    assert "個案A、家屬B" not in html, f"{path}: legacy pseudonym copy remains"
    parser = Assets()
    parser.feed(html)
    assert parser.csp, f"{path}: CSP meta missing"
    assert not parser.external, f"{path}: external asset references: {parser.external}"
    if offline:
        for lib in ("lib-jszip", "lib-pdf", "lib-tess", "lib-tessworker", "lib-tesscore", "lib-tesslang"):
            assert lib in parser.ids, f"{path}: embedded library {lib} missing"
        assert not parser.local, f"{path}: offline file has linked local assets: {parser.local}"
    else:
        for asset in parser.local:
            target = (DOCS / asset).resolve()
            assert target.is_relative_to(DOCS.resolve()) and target.is_file(), f"{path}: missing or unsafe local asset {asset}"
    print(f"PASS {path.relative_to(ROOT)} ({path.stat().st_size} bytes)")

check(DOCS / "index.html", False)
check(DOCS / "offline.html", True)
