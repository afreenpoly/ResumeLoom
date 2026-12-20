FROM node:24-bookworm-slim AS render
WORKDIR /project
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY src/model.ts src/render.ts ./src/
COPY api/render.ts ./api/
RUN npm run renderer

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    texlive-latex-base=2022.20230122-3 texlive-latex-extra=2022.20230122-4 \
    lmodern=2.005-1 poppler-utils util-linux libstdc++6 \
 && kpsewhich enumitem.sty && kpsewhich needspace.sty && kpsewhich pdflatex.fmt \
 && rm -rf /var/lib/apt/lists/*
COPY --from=render /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY api/requirements.txt ./api/
RUN pip install --no-cache-dir -r api/requirements.txt && useradd --create-home --uid 10001 loom
COPY api/*.py ./api/
COPY --from=render /project/api/render.cjs ./api/
USER loom
RUN node --version && python -c "from api.main import app"
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s CMD python -c "import urllib.request, os; urllib.request.urlopen('http://127.0.0.1:'+os.getenv('PORT','8000')+'/health',timeout=3)"
CMD ["sh","-c","exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --no-access-log"]
