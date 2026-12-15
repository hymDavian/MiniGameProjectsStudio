#!/usr/bin/env python3
"""Print exact source context around potential modern-syntax hits in vendor Three.js."""
import re
from pathlib import Path

CORE = Path("public/vendor/three-0.152.2.module.js")
text = CORE.read_text(encoding="utf-8")

PATTERNS = {
    "nullish": re.compile(r"\?\?"),
    "private_field": re.compile(r"(?<![\w$])#[A-Za-z_$][\w$]*\s*[=(;]"),
    "regex_unicode_property": re.compile(r"\\p\{[A-Za-z_]+\}"),
}

for label, pattern in PATTERNS.items():
    print(f"### {label}")
    for hit in pattern.finditer(text):
        start = max(0, hit.start() - 160)
        end = min(len(text), hit.end() + 160)
        snippet = text[start:end].replace("\n", "\\n")
        print(f"  pos={hit.start()} line={text.count(chr(10), 0, hit.start()) + 1}: ...{snippet}...")
