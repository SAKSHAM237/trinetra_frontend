---
title: TRINETRA Deepfake XAI Engine
emoji: 🛡️
colorFrom: emerald
colorTo: slate
sdk: docker
app_port: 7860
pinned: false
---

# TRINETRA Deepfake XAI Inference Engine

Real-time AI-generated image & deepfake forensics microservice pairing:
- **Primary Spatial XAI Model:** `bendavidsteel/openfake-swinv2-base` (temperature-scaled SwinV2 inference, Grad-CAM at `model.swinv2.layernorm`, spatial region bands, and batched `n_steps=6` Deletion/Insertion faithfulness curves)
- **High-Accuracy Ensemble Verifier:** `abacusai/Smaug-AI-Image-Detector` (gated by `ENABLE_SMAUG`)

## Endpoints
- `GET /health` — Model readiness & device diagnostics (`swinv2_loaded`, `smaug_loaded`, `device`)
- `POST /analyze` (alias `POST /predict`) — Multipart `file` or form `image_base64` returning ensemble verdict, per-model scores, disagreement flag, Grad-CAM overlays, and real perturbation faithfulness curves.

## Deployment Environments
1. **Modal Serverless Cloud (Primary):** `modal deploy deepfake-xai-engine/modal_app.py` (caches Hugging Face weights on persistent volume `trinetra-hf-cache`).
2. **Local Development:** `ENABLE_SMAUG=false uvicorn server:app --host 127.0.0.1 --port 8011`
3. **Hugging Face Docker Space:** Uses `Dockerfile` on port `7860` (`UID 1000`).
