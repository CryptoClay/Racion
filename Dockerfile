FROM node:24-bookworm-slim AS nodebuild
FROM python:3.12-slim-bookworm
COPY --from=nodebuild /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 ca-certificates tesseract-ocr-rus tesseract-ocr-eng tesseract-ocr tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -u 10001 -m ration && mkdir /app/data && chown ration /app/data
COPY client client
COPY catalog catalog
COPY migrations migrations
COPY worker worker
COPY tests tests
COPY ops ops
COPY scripts scripts
COPY src src
COPY main.py storage.py jobs.py bot.py ./
RUN node scripts/build.mjs && node scripts/export-recipes.mjs
USER ration
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8080"]
