FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY publisher.py radar.py overview.py watchlist.py sector.py corp_actions.py broker_pnl.py leaderboard.py fnstamp.py restart.py price_scale.py edge_algo.py trade_flow.py volatile.py ./
RUN useradd --uid 10001 --create-home publisher && chmod a+r /app/publisher.py /app/radar.py /app/overview.py /app/watchlist.py /app/sector.py /app/corp_actions.py /app/broker_pnl.py /app/leaderboard.py /app/fnstamp.py /app/restart.py /app/price_scale.py /app/edge_algo.py /app/trade_flow.py /app/volatile.py
USER publisher
CMD ["python", "publisher.py"]
