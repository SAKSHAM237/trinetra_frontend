FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    git \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 user
WORKDIR /app

# Install CPU-only PyTorch wheels first so requirements.txt stays lightweight
RUN pip install --no-cache-dir \
    torch \
    torchvision \
    --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=user:user server.py ./server.py
COPY --chown=user:user src ./src

RUN mkdir -p /home/user/.cache/huggingface && chown -R user:user /home/user /app

USER user

ENV HF_HOME=/home/user/.cache/huggingface \
    PORT=7860 \
    ENABLE_SMAUG=true \
    PYTHONUNBUFFERED=1

EXPOSE 7860

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
