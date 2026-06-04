FROM python:3.12-slim
RUN groupadd -r mluser && useradd -r -g mluser mluser
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libpq-dev && \
    rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
COPY . .
RUN mkdir -p /app/hf_cache && chown -R mluser:mluser /app
USER mluser
ENV HF_HOME=/app/hf_cache
ENV HUGGINGFACE_HUB_CACHE=/app/hf_cache
CMD ["python", "ml_worker.py"]