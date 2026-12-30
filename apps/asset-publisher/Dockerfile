FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY publisher.py derivatives.py board.py logo_first.json ./
CMD ["python", "publisher.py"]
