"""Zero-dependency pre-release verification gate for the Quyuan December static site.

Run from the repository root (or anywhere):
    python -B workflow/verify_site.py
    python -B workflow/verify_site.py --root D:\\QFNU-Rizhao\\work\\quyuan-december-fix
"""

from __future__ import annotations

import argparse
import ast
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote

MAX_CF_BYTES = 25 * 1024 * 1024  # 25 MiB Cloudflare Pages single-file limit

SNOW_REQUIRED_EXPORTS = (
    "snowLook",
    "snowEdge",
    "snowClearEdge",
    "snowLock",
    "snowLockToggle",
    "snowKey",
)

TEXT_SUFFIXES = {
    ".html",
    ".htm",
    ".js",
    ".mjs",
    ".cjs",
    ".css",
    ".json",
    ".md",
    ".txt",
    ".svg",
    ".xml",
}
TEXT_FILENAMES = {"LICENSE", "robots.txt", "_headers", "_redirects"}

SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Windows user path", re.compile(r"(?i)C:[\\/]+Users[\\/]")),
    ("Local workspace path", re.compile(r"(?i)D:[\\/]+QFNU-Rizhao")),
    ("Local file:// URI", re.compile(r"(?i)file://")),
    ("Cloudflare token (cfut_)", re.compile(r"cfut_")),
    ("GitHub token (ghp_)", re.compile(r"ghp_")),
    ("GitHub PAT", re.compile(r"github_pat_[A-Za-z0-9_]{20,}")),
    ("AWS Access Key", re.compile(r"AKIA[A-Z0-9]{16}")),
    ("Private key marker", re.compile(r"PRIVATE KEY")),
]

BACKDROP_RE = re.compile(r"(?i)(?<!-webkit-)backdrop-filter\s*:")
WEBKIT_BACKDROP_RE = re.compile(r"(?i)-webkit-backdrop-filter\s*:")
BARE_AUDIO_CTX_RE = re.compile(r"\bnew\s+(?:window\.|globalThis\.|self\.)?AudioContext\b")
META_REFRESH_URL_RE = re.compile(r"(?i)\burl\s*=\s*['\"]?([^'\"\s;>]+)")


def is_ignored_dir(name: str) -> bool:
    return (
        name in {".git", "node_modules", ".venv", "__pycache__"}
        or name.startswith("build")
    )


def iter_files(root: Path, *, exclude_workflow: bool = False) -> list[Path]:
    out: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        rel_dir = Path(dirpath).relative_to(root)
        kept_dirs: list[str] = []
        for d in sorted(dirnames):
            if is_ignored_dir(d):
                continue
            if exclude_workflow and rel_dir == Path(".") and d == "workflow":
                continue
            kept_dirs.append(d)
        dirnames[:] = kept_dirs
        for fn in sorted(filenames):
            out.append(Path(dirpath) / fn)
    return out


def find_node() -> str | None:
    found = shutil.which("node")
    if found:
        return found
    fallback = Path(r"D:\node.exe")
    if fallback.is_file():
        return str(fallback)
    return None


class HTMLInspector(HTMLParser):
    """Collects non-script/style IDs, inline <script> blocks, and link/asset refs."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: dict[str, list[int]] = {}
        self.scripts: list[tuple[str, int, str]] = []
        self.links: list[tuple[str, str, str, int]] = []
        self._in_raw: str | None = None
        self._cur_script: tuple[str, int, list[str]] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        line = self.getpos()[0]
        attr_map = {k.lower(): (v if v is not None else "") for k, v in attrs}

        if self._in_raw is None:
            for k, v in attrs:
                kl = k.lower()
                if kl == "id" and v:
                    self.ids.setdefault(v, []).append(line)
                elif kl in ("href", "src") and v is not None:
                    self.links.append((t, kl, v, line))
                elif kl == "srcset" and v:
                    for part in v.split(","):
                        cand = part.strip().split()
                        if cand:
                            self.links.append((t, "srcset", cand[0], line))
            if t == "meta" and attr_map.get("http-equiv", "").strip().lower() == "refresh":
                m = META_REFRESH_URL_RE.search(attr_map.get("content", ""))
                if m:
                    self.links.append(("meta", "refresh", m.group(1), line))

        if t in ("script", "style"):
            self._in_raw = t
            if t == "script" and "src" not in attr_map:
                stype = attr_map.get("type", "").strip().lower()
                self._cur_script = (stype, line, [])

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        if tag.lower() in ("script", "style"):
            self.handle_endtag(tag)

    def handle_data(self, data: str) -> None:
        if self._cur_script is not None:
            self._cur_script[2].append(data)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "script" and self._cur_script is not None:
            stype, line, chunks = self._cur_script
            self.scripts.append((stype, line, "".join(chunks)))
            self._cur_script = None
        if t == self._in_raw:
            self._in_raw = None


def check_js_file(node: str, path: Path, label: str) -> str | None:
    proc = subprocess.run(
        [node, "--check", str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout).strip().splitlines()
        summary = " | ".join(err[:4]) if err else f"exit {proc.returncode}"
        return f"{label}: {summary}"
    return None


def check_inline_script(node: str, label: str, stype: str, code: str) -> str | None:
    if not code.strip():
        return None
    if stype == "importmap" or stype.endswith("json"):
        try:
            json.loads(code)
        except Exception as exc:
            return f"{label} ({stype}): invalid JSON: {exc}"
        return None
    if stype and stype not in (
        "module",
        "text/javascript",
        "application/javascript",
        "application/ecmascript",
        "text/ecmascript",
    ):
        return None

    suffix = ".mjs" if stype == "module" else ".js"
    with tempfile.NamedTemporaryFile("w", suffix=suffix, encoding="utf-8", delete=False) as tf:
        tf.write(code)
        tmp_path = Path(tf.name)
    try:
        return check_js_file(node, tmp_path, label)
    finally:
        tmp_path.unlink(missing_ok=True)


def run_check_js(root: Path, all_files: list[Path], html_cache: dict[Path, HTMLInspector]) -> tuple[bool, str, list[str]]:
    node = find_node()
    if not node:
        return False, "node executable not found (checked PATH and D:\\node.exe)", ["Missing node"]

    js_files = [p for p in all_files if p.suffix.lower() in (".js", ".mjs", ".cjs")]
    inline_jobs: list[tuple[str, str, str]] = []
    for html_path, insp in sorted(html_cache.items()):
        rel = html_path.relative_to(root).as_posix()
        for idx, (stype, line, code) in enumerate(insp.scripts, 1):
            if code.strip():
                inline_jobs.append((f"{rel}:{line} <script #{idx}>", stype, code))

    errors: list[str] = []
    max_workers = min(8, max(2, os.cpu_count() or 4))
    with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as pool:
        futs = [
            pool.submit(check_js_file, node, p, p.relative_to(root).as_posix())
            for p in js_files
        ]
        futs.extend(
            pool.submit(check_inline_script, node, label, stype, code)
            for label, stype, code in inline_jobs
        )
        for fut in concurrent.futures.as_completed(futs):
            err = fut.result()
            if err:
                errors.append(err)

    errors.sort()
    detail = f"{len(js_files)} JS/MJS/CJS files + {len(inline_jobs)} inline <script> blocks via {Path(node).name}"
    return not errors, detail, errors


def run_check_python(root: Path) -> tuple[bool, str, list[str]]:
    wf = root / "workflow"
    if not wf.is_dir():
        return False, "workflow/ directory missing", ["Missing workflow/"]
    py_files = [p for p in iter_files(wf) if p.suffix.lower() == ".py"]
    errors: list[str] = []
    for p in py_files:
        rel = p.relative_to(root).as_posix()
        try:
            ast.parse(p.read_text(encoding="utf-8-sig"), filename=rel)
        except SyntaxError as exc:
            errors.append(f"{rel}:{exc.lineno}: {exc.msg}")
        except Exception as exc:
            errors.append(f"{rel}: {exc}")
    return not errors, f"{len(py_files)} workflow/*.py files parsed cleanly", errors


def run_check_duplicate_ids(root: Path, html_cache: dict[Path, HTMLInspector]) -> tuple[bool, str, list[str]]:
    errors: list[str] = []
    total_ids = 0
    for html_path, insp in sorted(html_cache.items()):
        rel = html_path.relative_to(root).as_posix()
        total_ids += len(insp.ids)
        for elem_id, lines in sorted(insp.ids.items()):
            if len(lines) > 1:
                errors.append(f"{rel}: duplicate id={elem_id!r} at lines {lines}")
    return not errors, f"{len(html_cache)} HTML files, {total_ids} unique IDs checked", errors


def run_check_backdrop_filter(root: Path, site_files: list[Path]) -> tuple[bool, str, list[str]]:
    errors: list[str] = []
    checked = 0
    occurrences = 0
    for p in site_files:
        if p.suffix.lower() not in (".html", ".css", ".js", ".mjs"):
            continue
        checked += 1
        txt = p.read_text(encoding="utf-8", errors="replace")
        rel = p.relative_to(root).as_posix()
        for m in BACKDROP_RE.finditer(txt):
            occurrences += 1
            brace_open = txt.rfind("{", 0, m.start())
            brace_close = txt.find("}", m.end())
            if brace_open != -1 and brace_close != -1 and brace_open < m.start() < brace_close:
                block = txt[brace_open:brace_close]
            else:
                block = txt[max(0, m.start() - 160) : min(len(txt), m.end() + 160)]
            if not WEBKIT_BACKDROP_RE.search(block):
                line = txt.count("\n", 0, m.start()) + 1
                errors.append(f"{rel}:{line}: backdrop-filter missing -webkit-backdrop-filter")
    return not errors, f"{checked} files scanned, {occurrences} backdrop-filter declarations paired", errors


def run_check_audio_context(root: Path, site_files: list[Path]) -> tuple[bool, str, list[str]]:
    errors: list[str] = []
    checked = 0
    for p in site_files:
        if p.suffix.lower() not in (".html", ".js", ".mjs"):
            continue
        checked += 1
        txt = p.read_text(encoding="utf-8", errors="replace")
        rel = p.relative_to(root).as_posix()
        for m in BARE_AUDIO_CTX_RE.finditer(txt):
            line = txt.count("\n", 0, m.start()) + 1
            snippet = txt[max(0, m.start() - 15) : min(len(txt), m.end() + 25)].replace("\n", " ")
            errors.append(f"{rel}:{line}: bare AudioContext -> {snippet!r}")
    return not errors, f"{checked} site HTML/JS/MJS files scanned, 0 bare new AudioContext", errors


def run_check_snow_exports(root: Path) -> tuple[bool, str, list[str]]:
    bundle = root / "campus" / "snow-game-6afc7665b9be.js"
    if not bundle.is_file():
        return False, "snow-game bundle missing", [f"Missing {bundle.relative_to(root).as_posix()}"]
    txt = bundle.read_text(encoding="utf-8", errors="replace")
    missing = [name for name in SNOW_REQUIRED_EXPORTS if not re.search(rf"\b{re.escape(name)}\b", txt)]
    errors = [f"campus/snow-game-6afc7665b9be.js missing export: {name}" for name in missing]
    return not errors, f"{len(SNOW_REQUIRED_EXPORTS) - len(missing)}/{len(SNOW_REQUIRED_EXPORTS)} snow exports verified", errors


def run_check_links(root: Path, site_html_cache: dict[Path, HTMLInspector]) -> tuple[bool, str, list[str]]:
    errors: list[str] = []
    checked_links = 0
    root_resolved = root.resolve()

    for html_path, insp in sorted(site_html_cache.items()):
        rel = html_path.relative_to(root).as_posix()
        for tag, attr, raw_val, line in insp.links:
            v = raw_val.strip()
            if not v or v.startswith(("#", "http://", "https://", "//", "mailto:", "tel:", "data:", "javascript:", "blob:")):
                continue
            if rel == "404.html" and v.startswith("/quyuan-december/"):
                continue

            clean = unquote(v.split("#", 1)[0].split("?", 1)[0])
            if not clean:
                continue
            checked_links += 1

            if clean.startswith("/"):
                target = (root_resolved / clean.lstrip("/")).resolve()
            else:
                target = (html_path.parent / clean).resolve()

            try:
                target.relative_to(root_resolved)
            except ValueError:
                errors.append(f"{rel}:{line} <{tag} {attr}={raw_val!r}> escapes repo root")
                continue

            if not target.exists():
                errors.append(f"{rel}:{line} <{tag} {attr}={raw_val!r}> -> missing target")
            elif target.is_dir() and not (target / "index.html").is_file():
                errors.append(f"{rel}:{line} <{tag} {attr}={raw_val!r}> -> directory missing index.html")

    # Also verify campus/snow.html fetch rewrite targets exist on disk
    snow_html = root / "campus" / "snow.html"
    if snow_html.is_file():
        stxt = snow_html.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r'"fine/[a-z]+\.bin"\s*:\s*"([^"]+)"', stxt):
            dst = m.group(1)
            checked_links += 1
            if not (snow_html.parent / dst).is_file():
                errors.append(f"campus/snow.html fetch map target missing: campus/{dst}")

    return not errors, f"{len(site_html_cache)} site HTML files, {checked_links} local links/assets verified", errors


def run_check_cf_readiness(root: Path, site_files: list[Path]) -> tuple[bool, str, list[str]]:
    errors: list[str] = []
    deployable = [p for p in site_files if p.suffix.lower() != ".zip"]
    largest_size = 0
    largest_rel = ""
    text_checked = 0

    for p in deployable:
        rel = p.relative_to(root).as_posix()
        size = p.stat().st_size
        if size > largest_size:
            largest_size = size
            largest_rel = rel
        if size > MAX_CF_BYTES:
            errors.append(f"{rel}: {size / 1048576:.2f} MiB exceeds 25 MiB Cloudflare Pages limit")

        if p.suffix.lower() in TEXT_SUFFIXES or p.name in TEXT_FILENAMES:
            text_checked += 1
            txt = p.read_text(encoding="utf-8", errors="replace")
            for label, rx in SECRET_PATTERNS:
                m = rx.search(txt)
                if m:
                    line = txt.count("\n", 0, m.start()) + 1
                    errors.append(f"{rel}:{line}: leaked {label} ({m.group(0)!r})")

    detail = (
        f"{len(deployable)} deployable files (max {largest_size / 1048576:.2f} MiB: {largest_rel}), "
        f"{text_checked} text files scanned for secrets/local paths"
    )
    return not errors, detail, errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify Quyuan December static site readiness.")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Repository root directory (default: parent of workflow/)",
    )
    args = parser.parse_args(argv)
    root = args.root.resolve()

    t0 = time.perf_counter()
    all_files = iter_files(root, exclude_workflow=False)
    site_files = iter_files(root, exclude_workflow=True)

    all_html_cache: dict[Path, HTMLInspector] = {}
    site_html_cache: dict[Path, HTMLInspector] = {}
    for p in all_files:
        if p.suffix.lower() == ".html":
            insp = HTMLInspector()
            insp.feed(p.read_text(encoding="utf-8", errors="replace"))
            insp.close()
            all_html_cache[p] = insp
            if p.relative_to(root).parts[0] != "workflow":
                site_html_cache[p] = insp

    checks = [
        ("1. JS syntax (node --check)", run_check_js(root, all_files, all_html_cache)),
        ("2. Python AST (workflow/*.py)", run_check_python(root)),
        ("3. Unique HTML id attributes", run_check_duplicate_ids(root, all_html_cache)),
        ("4. CSS -webkit-backdrop-filter", run_check_backdrop_filter(root, site_files)),
        ("5. Safari AudioContext guard", run_check_audio_context(root, site_files)),
        ("6. Online snow bundle exports", run_check_snow_exports(root)),
        ("7. Relative local links/assets", run_check_links(root, site_html_cache)),
        ("8. Cloudflare Pages readiness", run_check_cf_readiness(root, site_files)),
    ]

    print(f"=== Quyuan Site Verification ({root}) ===")
    total_errors = 0
    for name, (ok, detail, errs) in checks:
        tag = "PASS" if ok else "FAIL"
        print(f"[{tag}] {name}: {detail}")
        if errs:
            total_errors += len(errs)
            for e in errs[:25]:
                print(f"       - {e}")
            if len(errs) > 25:
                print(f"       ... and {len(errs) - 25} more")

    elapsed = time.perf_counter() - t0
    if total_errors == 0:
        print(f"=== ALL 8 CHECKS PASSED (0 errors, {elapsed:.2f}s) ===")
        return 0
    print(f"=== FAILED ({total_errors} error(s), {elapsed:.2f}s) ===")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
