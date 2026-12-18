#!/usr/bin/env python3
"""
TRINETRA Deepfake XAI Inference Service (FastAPI)
--------------------------------------------------
Serves live dual-model deepfake forensics & spatial explainability across:
  1. Modal serverless cloud (`modal_app.py`)
  2. Local testing (`uvicorn server:app --port 8011`)
  3. Hugging Face Docker Space (`Dockerfile`, port 7860)

Models:
  - Primary XAI Model : `bendavidsteel/openfake-swinv2-base`
  - Ensemble Verifier : `abacusai/Smaug-AI-Image-Detector` (gated by `ENABLE_SMAUG`)
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import os
import sys
import tempfile
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(ROOT, "src")
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from swinv2_xai import SWINV2_MODEL_ID, SwinV2XAIAnalyzer

SMAUG_MODEL_ID = "abacusai/Smaug-AI-Image-Detector"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("trinetra-deepfake-xai")

_inference_lock = asyncio.Lock()


def _is_smaug_enabled() -> bool:
    return os.getenv("ENABLE_SMAUG", "true").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )


def _load_smaug_detector(hf_token: Optional[str]) -> Optional[Any]:
    """Loads `abacusai/Smaug-AI-Image-Detector`, degrading cleanly on failure."""
    try:
        from huggingface_hub import snapshot_download

        smaug_dir = snapshot_download(SMAUG_MODEL_ID, token=hf_token)
        if smaug_dir not in sys.path:
            sys.path.insert(0, smaug_dir)

        from smaug_image_detect import SmaugImageDetect

        detector = SmaugImageDetect.from_pretrained(SMAUG_MODEL_ID)
        logger.info("Loaded Smaug verifier from %s", SMAUG_MODEL_ID)
        return detector
    except Exception as exc:
        logger.warning(
            "Smaug-AI-Image-Detector unavailable; falling back to OpenFake-SwinV2 only: %s",
            exc,
        )
        return None


def _run_smaug_inference(detector: Any, pil_img: Image.Image) -> float:
    """Runs Smaug prediction, accepting PIL Image or temp PNG fallback."""
    try:
        raw_score = detector(pil_img)
    except Exception:
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            pil_img.save(tmp_path, format="PNG")
            raw_score = detector(tmp_path)
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    if isinstance(raw_score, dict):
        for key in ("prob_fake", "fake", "score", "probability"):
            if key in raw_score:
                raw_score = raw_score[key]
                break

    score = float(raw_score)
    return max(0.0, min(1.0, score))


@asynccontextmanager
async def lifespan(fastapi_app: FastAPI):
    hf_token = os.getenv("HF_TOKEN") or None
    enable_smaug = _is_smaug_enabled()

    fastapi_app.state.swinv2_analyzer = None
    fastapi_app.state.smaug_detector = None
    fastapi_app.state.enable_smaug = enable_smaug

    try:
        logger.info("Loading OpenFake-SwinV2 analyzer (%s)...", SWINV2_MODEL_ID)
        fastapi_app.state.swinv2_analyzer = SwinV2XAIAnalyzer(
            model_id=SWINV2_MODEL_ID,
            token=hf_token,
        )
        logger.info(
            "OpenFake-SwinV2 ready on device=%s",
            fastapi_app.state.swinv2_analyzer.device,
        )
    except Exception as exc:
        logger.error("Failed to load OpenFake-SwinV2 at startup: %s", exc)

    if enable_smaug:
        fastapi_app.state.smaug_detector = _load_smaug_detector(hf_token)
    else:
        logger.info("ENABLE_SMAUG=false — running OpenFake-SwinV2 only.")

    yield


app = FastAPI(
    title="TRINETRA Deepfake XAI Service",
    version="2.0.0",
    description="OpenFake-SwinV2 Grad-CAM + Faithfulness + Smaug Ensemble Deepfake API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> Dict[str, Any]:
    analyzer: Optional[SwinV2XAIAnalyzer] = getattr(app.state, "swinv2_analyzer", None)
    smaug = getattr(app.state, "smaug_detector", None)
    device = str(analyzer.device) if analyzer is not None else "unavailable"

    return {
        "status": "ok",
        "device": device,
        "swinv2_loaded": analyzer is not None,
        "smaug_loaded": smaug is not None,
        "xai_model": SWINV2_MODEL_ID,
        "verifier_model": SMAUG_MODEL_ID,
    }


def _run_pipeline_sync(
    analyzer: SwinV2XAIAnalyzer,
    smaug_detector: Optional[Any],
    enable_smaug: bool,
    pil_img: Image.Image,
) -> Dict[str, Any]:
    t0 = time.perf_counter()

    swinv2_res = analyzer.analyze(pil_img)
    swinv2_prob = float(swinv2_res["prob_fake"])
    swinv2_verdict = swinv2_res["verdict"]

    smaug_prob: Optional[float] = None
    smaug_verdict: Optional[str] = None
    smaug_used = False

    if enable_smaug and smaug_detector is not None:
        try:
            smaug_prob = round(_run_smaug_inference(smaug_detector, pil_img), 4)
            smaug_verdict = "FAKE" if smaug_prob >= 0.5 else "REAL"
            smaug_used = True
        except Exception as exc:
            logger.warning("Smaug inference failed; using SwinV2-only verdict: %s", exc)

    if smaug_used and smaug_prob is not None:
        ensemble_prob = round(0.65 * smaug_prob + 0.35 * swinv2_prob, 4)
        disagreement_warning = abs(smaug_prob - swinv2_prob) > 0.45
    else:
        ensemble_prob = round(swinv2_prob, 4)
        disagreement_warning = False

    verdict = "FAKE" if ensemble_prob >= 0.5 else "REAL"
    confidence = round(max(ensemble_prob, 1.0 - ensemble_prob), 4)
    latency_ms = int(round((time.perf_counter() - t0) * 1000))

    return {
        "verdict": verdict,
        "prob_fake": ensemble_prob,
        "prob_real": round(1.0 - ensemble_prob, 4),
        "confidence": confidence,
        "models": {
            "openfake_swinv2": {
                "prob_fake": round(swinv2_prob, 4),
                "verdict": swinv2_verdict,
            },
            "smaug_ai_detector": {
                "prob_fake": smaug_prob,
                "verdict": smaug_verdict,
                "enabled": smaug_used,
            },
        },
        "disagreement_warning": disagreement_warning,
        "xai_attribution_model": SWINV2_MODEL_ID,
        "input_image": swinv2_res["input_image"],
        "heatmap_image": swinv2_res["heatmap_image"],
        "overlay_image": swinv2_res["overlay_image"],
        "spatial_regions": swinv2_res["spatial_regions"],
        "deletion_curve": swinv2_res["deletion_curve"],
        "insertion_curve": swinv2_res["insertion_curve"],
        "deletion_auc": swinv2_res["deletion_auc"],
        "insertion_auc": swinv2_res["insertion_auc"],
        "composite_faithfulness": swinv2_res["composite_faithfulness"],
        "cam_stats": swinv2_res["cam_stats"],
        "latency_ms": latency_ms,
    }


@app.post("/predict")
@app.post("/analyze")
async def analyze(
    request: Request,
    file: UploadFile | None = File(default=None),
) -> Dict[str, Any]:
    analyzer: Optional[SwinV2XAIAnalyzer] = getattr(app.state, "swinv2_analyzer", None)
    if analyzer is None:
        raise HTTPException(
            status_code=503,
            detail="OpenFake-SwinV2 model is not loaded on this server.",
        )

    raw_bytes: Optional[bytes] = None
    if file is not None:
        raw_bytes = await file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Uploaded `file` is empty.")
    else:
        content_type = request.headers.get("content-type", "").lower()
        image_base64: Optional[str] = None

        if "application/json" in content_type or not content_type:
            try:
                body = await request.json()
            except Exception as exc:
                if "application/json" in content_type:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Invalid JSON request body: {exc}",
                    )
                body = None
            if isinstance(body, dict) and isinstance(body.get("image_base64"), str):
                image_base64 = body["image_base64"].strip()

        if image_base64:
            payload = image_base64.split(",", 1)[-1].strip()
            try:
                raw_bytes = base64.b64decode(payload, validate=True)
            except Exception:
                try:
                    raw_bytes = base64.b64decode(payload)
                except Exception as exc:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Invalid base64 image payload: {exc}",
                    )

    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail='Provide either a multipart `file` upload or JSON `{ "image_base64": "..." }`.',
        )

    try:
        pil_img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image payload: {exc}")

    smaug_detector = getattr(app.state, "smaug_detector", None)
    enable_smaug = bool(getattr(app.state, "enable_smaug", False))

    async with _inference_lock:
        return await asyncio.to_thread(
            _run_pipeline_sync,
            analyzer,
            smaug_detector,
            enable_smaug,
            pil_img,
        )
