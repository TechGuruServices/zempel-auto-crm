FROM python:3.11-slim AS builder
WORKDIR /build
COPY pyproject.toml README.md .
# Vendored rockauto-api (rockauto-api-main/, v1.0.4) MUST be installed
# before the root project. Installing from PyPI instead shipped the old
# 1.0.0 parser without extract_listings, fragmenting listings so most
# rows lost their price (27/319 priced live, 2026-12-13). The root
# pyproject pins rockauto-api==1.0.4, which is not on PyPI, so the
# build fails loudly if this vendored copy is ever dropped.
COPY rockauto-api-main/ ./rockauto-api-main/
RUN pip install --no-cache-dir --prefix=/install ./rockauto-api-main \
 && PYTHONPATH=/install/lib/python3.11/site-packages \
      pip install --no-cache-dir --prefix=/install . \
 && PYTHONPATH=/install/lib/python3.11/site-packages python -c \
      "import rockauto_api; from rockauto_api.utils.parsers import PartExtractor; \
       assert rockauto_api.__version__ == '1.0.4', rockauto_api.__version__; \
       assert hasattr(PartExtractor, 'extract_listings'), 'vendored parser missing'"
COPY src/ ./src
RUN python -m compileall src/

FROM python:3.11-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    APP_PORT=8000 \
    CORS_ORIGINS=https://yourdomain.com \
    DATABASE_URL="" \
    RATE_LIMIT_RPS=5
WORKDIR /app
COPY --from=builder /install /usr/local
COPY --from=builder /build/src ./src/
EXPOSE 8000
# Use shell form so $APP_PORT expands correctly
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:' + __import__('os').environ.get('APP_PORT','8000') + '/health')" || exit 1
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--log-level", "info"]