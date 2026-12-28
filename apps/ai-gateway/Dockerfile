# The EDGE ai-gateway (apps/ai-gateway/README.md; EXEC-AI-TRADER stage 2). Build context: this directory.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
RUN useradd --uid 10001 --create-home gateway && chmod -R a+rX /app/app
USER gateway
EXPOSE 8080
# one process: the pace of a key is counted in it (app/door.py)
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log", "--log-level", "warning", "--no-proxy-headers", "--no-server-header"]
