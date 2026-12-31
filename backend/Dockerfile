FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.12.0 /uv /usr/local/bin/uv

# Pango and fonts for HTML to PDF and EPUB to PDF (WeasyPrint). Noto covers Tamil
# and other scripts DejaVu lacks.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 \
      fonts-dejavu-core fonts-noto-core \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

# Dependencies first, so a code change does not reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

COPY src ./src

# Uploads, results and the audit log live on the /data volume, owned by a non-root user.
RUN useradd --create-home app && mkdir /data && chown app:app /data
ENV YOGAN_WORKSPACE_ROOT=/data/workspace \
    YOGAN_AUDIT_LOG_FILE=/data/audit.log \
    YOGAN_SEAT_FILE=/data/seats.json \
    YOGAN_PEOPLE_FILE=/data/people.json
USER app

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"

CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8000"]
