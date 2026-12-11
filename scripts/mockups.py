#!/usr/bin/env python3
"""Podgląd makiet UX nowej wersji ze wszystkich worktree repo pod jednym adresem.

    python3 scripts/mockups.py [--port 4200]

Każdy worktree trzyma makiety w docs/new-version/. Strona / listuje branche,
które mają makiety (pliki HTML w features/*/mockup/, bez features/_template/),
a /<branch>/<ścieżka> serwuje plik z docs/new-version/ danego worktree, czytany
przy każdym żądaniu. Ukośnik w nazwie brancha zamieniamy na "~" (git nie
pozwala na "~" w nazwach branchy, więc zamiana jest jednoznaczna).
Bez builda i zależności, tylko biblioteka standardowa.

Usługa: docs/new-version/mockups.md.
"""

import argparse
import html
import mimetypes
import subprocess
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

DOCS_DIR = Path("docs/new-version")
REPO = Path(__file__).resolve().parent.parent
SLASH = "~"
SKIPPED_FEATURES = {"_template"}

mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/markdown", ".md")


def branch_slug(branch: str) -> str:
    return branch.replace("/", SLASH)


def worktrees() -> dict[str, tuple[str, Path]]:
    """Mapuje slug z adresu na (nazwa brancha, katalog docs/new-version) każdego worktree."""
    out = subprocess.run(
        ["git", "-C", str(REPO), "worktree", "list", "--porcelain"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    result: dict[str, tuple[str, Path]] = {}
    path: Path | None = None
    branch: str | None = None
    for line in out.splitlines() + [""]:
        if line.startswith("worktree "):
            path = Path(line.removeprefix("worktree "))
            branch = None
        elif line.startswith("branch "):
            branch = line.removeprefix("branch refs/heads/")
        elif line == "" and path is not None:
            # Worktree bez brancha (detached HEAD) dostaje nazwę folderu z prefiksem "@".
            name = branch if branch is not None else f"@{path.name}"
            result[branch_slug(name)] = (name, path / DOCS_DIR)
            path = None
    return result


def mockup_pages(docs: Path) -> dict[str, list[str]]:
    """Strony HTML makiet pogrupowane po funkcji: {"F1-wystawianie": ["features/…/mockup/a.html"]}."""
    features = docs / "features"
    if not features.is_dir():
        return {}
    result: dict[str, list[str]] = {}
    for feature in sorted(p for p in features.iterdir() if p.is_dir()):
        if feature.name in SKIPPED_FEATURES:
            continue
        mockup = feature / "mockup"
        if not mockup.is_dir():
            continue
        pages = sorted(p.relative_to(docs).as_posix() for p in mockup.rglob("*.html"))
        if pages:
            result[feature.name] = pages
    return result


def index_page() -> str:
    sections = []
    for slug, (branch, docs) in sorted(worktrees().items()):
        features = mockup_pages(docs)
        if not features:
            continue
        groups = "".join(
            f"<h3>{html.escape(feature)}</h3><ul>"
            + "".join(
                f'<li><a href="/{quote(slug)}/{quote(page)}">'
                f"{html.escape(page.rsplit('/', 1)[-1])}</a></li>"
                for page in pages
            )
            + "</ul>"
            for feature, pages in features.items()
        )
        sections.append(
            f"<section><h2>{html.escape(branch)} <span>{html.escape(docs.parent.parent.name)}</span></h2>"
            f"{groups}</section>"
        )
    body = "".join(sections) or (
        "<p>Brak makiet. Dodaj pliki HTML w docs/new-version/features/&lt;ID&gt;-&lt;nazwa&gt;/mockup/.</p>"
    )
    return f"""<!doctype html>
<html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Makiety kama-obuwie</title>
<style>
  :root {{ color-scheme: dark; --bg: #1f1f1f; --fg: #ececec; --muted: #aaaaaa;
    --card: #2a2a2a; --border: #424242; --link: #7fb2d9; }}
  @media (prefers-color-scheme: light) {{
    :root {{ color-scheme: light; --bg: #f0f0f0; --fg: #1b1b1b; --muted: #555555;
      --card: #e0e0e0; --border: #cdcdcd; --link: #2e5e90; }}
  }}
  body {{ margin: 0; background: var(--bg); color: var(--fg);
    font: 15px/1.5 Ubuntu, Arial, sans-serif; }}
  main {{ max-width: 44rem; margin: 0 auto; padding: 3rem 1rem; }}
  h1 {{ font-size: 1.5rem; font-weight: 500; margin: 0 0 2rem; }}
  section {{ background: var(--card); border: 1px solid var(--border); border-radius: 0.75rem;
    padding: 1rem 1.25rem; margin-bottom: 1rem; }}
  h2 {{ font-size: 1rem; font-weight: 500; margin: 0 0 0.25rem; }}
  h2 span {{ color: var(--muted); font-weight: 400; font-size: 0.8rem; margin-left: 0.5rem; }}
  h3 {{ font-size: 0.875rem; font-weight: 500; color: var(--muted); margin: 0.75rem 0 0.25rem; }}
  ul {{ margin: 0; padding-left: 1.1rem; }}
  a {{ color: var(--link); }}
</style></head>
<body><main><h1>Makiety kama-obuwie</h1>{body}</main></body></html>"""


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        path = unquote(urlsplit(self.path).path)
        if path in ("", "/"):
            self.send(HTTPStatus.OK, index_page().encode(), "text/html; charset=utf-8")
            return
        slug, _, rest = path.lstrip("/").partition("/")
        entry = worktrees().get(slug)
        if entry is None:
            self.send(HTTPStatus.NOT_FOUND, b"Nieznany branch", "text/plain; charset=utf-8")
            return
        root = entry[1].resolve()
        target = (root / rest).resolve()
        if target.is_dir():
            target = target / "index.html"
        if not target.is_relative_to(root) or not target.is_file():
            self.send(HTTPStatus.NOT_FOUND, b"Nie znaleziono", "text/plain; charset=utf-8")
            return
        content_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if content_type.startswith("text/") or content_type == "image/svg+xml":
            content_type += "; charset=utf-8"
        self.send(HTTPStatus.OK, target.read_bytes(), content_type)

    def send(self, status: HTTPStatus, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=4200)
    port = parser.parse_args().port
    print(f"Makiety: http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
