FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY worker.py archive.py derivatives.py tv.py ./
CMD ["python", "worker.py"]
