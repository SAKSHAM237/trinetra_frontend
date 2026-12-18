"""
TRINETRA Deepfake XAI — Modal Serverless Cloud Deployment
----------------------------------------------------------
Deploy:
    modal deploy deepfake-xai-engine/modal_app.py

Optional HF_TOKEN Modal Secret:
    modal secret create trinetra-hf-token HF_TOKEN=hf_xxx
    MODAL_HF_SECRET=trinetra-hf-token modal deploy deepfake-xai-engine/modal_app.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import modal

BASE_DIR = Path(__file__).resolve().parent

app = modal.App("trinetra-deepfake-xai")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "git")
    .pip_install(
        "torch",
        "torchvision",
        "fastapi>=0.111.0",
        "uvicorn[standard]>=0.29.0",
        "python-multipart>=0.0.9",
        "pillow>=10.0.0",
        "numpy>=1.26.0",
        "opencv-python-headless>=4.9.0",
        "transformers>=4.41.0",
        "safetensors>=0.4.3",
        "huggingface_hub>=0.23.0",
        "sentence-transformers>=3.0.0",
        "accelerate>=0.30.0",
        "einops>=0.8.0",
    )
    .env({"HF_HOME": "/cache/huggingface", "ENABLE_SMAUG": "true"})
    .add_local_file(str(BASE_DIR / "server.py"), remote_path="/app/server.py")
    .add_local_dir(str(BASE_DIR / "src"), remote_path="/app/src")
)

volume = modal.Volume.from_name("trinetra-hf-cache", create_if_missing=True)

_hf_secret_name = os.getenv("MODAL_HF_SECRET", "").strip()
_secrets = [modal.Secret.from_name(_hf_secret_name)] if _hf_secret_name else []


@app.function(
    image=image,
    cpu=2.0,
    memory=8192,
    # gpu="T4",  # Uncomment for demo day
    volumes={"/cache/huggingface": volume},
    secrets=_secrets,
    scaledown_window=30,
    timeout=180,
)
@modal.asgi_app()
def fastapi_app():
    if "/app" not in sys.path:
        sys.path.insert(0, "/app")
    from server import app as web_app

    return web_app
