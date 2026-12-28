# The EDGE ai-trader-engine (app/engine, README.md; EXEC-AI-TRADER stage 3): the gateway's code, another door. Build context: this directory.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
RUN useradd --uid 10001 --create-home gateway && chmod -R a+rX /app/app
USER gateway
EXPOSE 8080
# one process: an advisory lock lets one engine work at a time (app/engine/main.py)
CMD ["uvicorn", "app.engine.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log", "--log-level", "warning", "--no-proxy-headers", "--no-server-header"]
