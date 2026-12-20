import asyncio
import json
import os
import re
import subprocess
import tempfile
import threading
import time
import unicodedata
import xml.etree.ElementTree as ET
from collections import deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .providers import enhance

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
origins = os.getenv(
    "UI_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
).split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["POST", "GET"],
    allow_headers=["content-type", "authorization"],
    expose_headers=["X-Pages", "X-Checks"],
)
gate = threading.BoundedSemaphore(1)
requests = deque()
ROOT = Path(__file__).parent.resolve()


@app.middleware("http")
async def bounded(request: Request, call_next):
    if request.method == "POST":
        if request.headers.get("origin") not in [None, *origins]:
            return JSONResponse({"detail": "Unapproved origin"}, 403)
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > 180000:
            return JSONResponse({"detail": "Request too large or missing size."}, 413)
        now = time.monotonic()
        while requests and requests[0] < now - 60:
            requests.popleft()
        if len(requests) >= int(os.getenv("MAX_PER_MINUTE", "20")):
            return JSONResponse({"detail": "Please retry in a minute."}, 429)
        requests.append(now)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health")
def health():
    return {"ok": True}


def run(cmd, cwd, stdin=b"", node=False):
    env = {
        k: os.environ[k]
        for k in ("PATH", "TEXMF", "TEXMFVAR", "TEXMFCONFIG")
        if k in os.environ
    }
    env.update(
        HOME=cwd,
        TMPDIR=cwd,
        openin_any="p",
        openout_any="p",
        shell_escape="f",
        LANG="C.UTF-8",
    )
    limits = ["prlimit", "--cpu=12", "--fsize=6291456", "--nofile=96"]
    if not node:
        limits.append("--as=335544320")
    return subprocess.run(
        limits + ["--"] + cmd,
        cwd=cwd,
        env=env,
        input=stdin,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        timeout=16,
        check=True,
    ).stdout


def clean(s):
    return "".join(
        c for c in unicodedata.normalize("NFKD", s.casefold()) if c.isalnum()
    )


def inspect(folder, rows):
    raw = run(["pdftotext", "-raw", "resume.pdf", "-"], folder).decode()
    pages = raw.rstrip("\n").split("\f")
    if pages[-1] == "":
        pages.pop()
    if not 1 <= len(pages) <= 2 or any(not p.strip() for p in pages):
        raise HTTPException(
            422,
            f"Found {len(pages)} pages or a blank page. Keep one or two pages. Review cuts in the editor.",
        )
    log = Path(folder, "resume.log").read_text(errors="replace")
    if "Missing character:" in log:
        raise HTTPException(
            422, "Unsupported glyph. Review spelling or transliterate before compiling."
        )
    boxes = ET.fromstring(run(["pdftotext", "-bbox", "resume.pdf", "-"], folder))
    clipped = any(
        float(w.get("xMax")) > 545 or float(w.get("yMax")) > 811
        for w in boxes.iter()
        if w.tag.endswith("word")
    )
    if clipped or re.search(r"Overfull .[hv]box", log):
        raise HTTPException(
            422,
            "Text crosses the margins. Shorten long words, labels or links and retry.",
        )
    remaining = clean(raw)
    order = True
    for row in rows:
        for value in [
            row["left"],
            *[u["name"] for u in row.get("urls", [])],
            row.get("right", ""),
        ]:
            key = clean(value)
            if not key:
                continue
            if key not in remaining:
                order = False
            else:
                remaining = remaining.split(key, 1)[1]
    headings = [
        clean(r["left"])
        for r in rows
        if r["style"] in ("section", "strong", "assignment") and clean(r["left"])
    ]
    if any(clean(p).endswith(h) for p in pages[:-1] for h in headings):
        raise HTTPException(
            422,
            "A heading or role is stranded at a page break. Reorder or shorten an entry.",
        )
    return len(pages), {
        "Extraction": bool(clean(raw)),
        "Reading order": order,
        "Margins": True,
        "Headings": all(h in clean(raw) for h in headings),
    }


def compile_pdf(payload):
    if not gate.acquire(blocking=False):
        raise HTTPException(429, "Compiler busy. Retry shortly.")
    try:
        with tempfile.TemporaryDirectory(prefix="loom-") as folder:
            try:
                data = json.loads(
                    run(
                        ["node", "--max-old-space-size=64", str(ROOT / "render.cjs")],
                        folder,
                        payload,
                        True,
                    )
                )
            except subprocess.CalledProcessError:
                raise HTTPException(422, "Invalid resume fields or links.")
            Path(folder, "resume.tex").write_text(data["tex"])
            run(
                [
                    "pdflatex",
                    "-no-shell-escape",
                    "-halt-on-error",
                    "-interaction=nonstopmode",
                    "resume.tex",
                ],
                folder,
            )
            count, checks = inspect(folder, data["rows"])
            return Response(
                Path(folder, "resume.pdf").read_bytes(),
                media_type="application/pdf",
                headers={"X-Pages": str(count), "X-Checks": json.dumps(checks)},
            )
    except subprocess.CalledProcessError:
        raise HTTPException(
            422,
            "Typesetting failed. Check unsupported characters and long content. Try local compilation.",
        )
    except (OSError, subprocess.TimeoutExpired, ValueError, ET.ParseError):
        raise HTTPException(
            503, "Compiler unavailable or timed out. Retry or compile locally."
        )
    finally:
        gate.release()


@app.post("/compile")
async def compile_route(request: Request):
    return await asyncio.to_thread(compile_pdf, await request.body())


app.post("/enhance")(enhance)
