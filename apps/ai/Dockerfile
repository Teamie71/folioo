# 프로그램 설명: 첨삭·신규 경험정리 에이전트 AI 서버 배포 이미지
# 작성자: 미확인
# 최초 작성일: 미확인
# 최근 수정일: 2026.12.18
#
# 수정 이력
# | 날짜 | 수정자 | 수정 내용 |
# | --- | --- | --- |
# | 2026.12.16 | 최진혁 | 신규 에이전트 복사 경로 반영 [FO-246] |
# | 2026.12.17 | 최진혁 | py-zerox PDF 변환에 poppler 설치 [FO-248] |
# | 2026.12.18 | 최진혁 | DOCX·PPTX PDF 변환에 LibreOffice Writer·Impress·한글 글꼴 설치 [FO-248] |

FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV UV_LINK_MODE=copy
ENV UV_PYTHON=3.12
ENV UV_PYTHON_DOWNLOADS=never
ENV PORT=8080
ENV UVICORN_HOST=0.0.0.0
ENV PATH=/app/.venv/bin:$PATH

WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:0.11.7 /uv /uvx /usr/local/bin/

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    poppler-utils \
    libreoffice-writer-nogui \
    libreoffice-impress-nogui \
    fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*
RUN soffice --headless --version

COPY pyproject.toml uv.lock README.md ./
RUN uv sync --frozen --no-dev
RUN python -c "import pypdfium2 as pdfium; pdf = pdfium.PdfDocument.new(); page = pdf.new_page(2, 2); assert page.render().to_pil().size == (2, 2)"

COPY app/ ./app/
COPY common/ ./common/
COPY features/correction/ ./features/correction/
COPY features/experience_agent/ ./features/experience_agent/
COPY features/portfolio/ ./features/portfolio/
COPY main.py ./

RUN useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /app
USER appuser

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
