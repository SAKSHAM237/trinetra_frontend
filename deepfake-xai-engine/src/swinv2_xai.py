"""
TRINETRA OpenFake-SwinV2 Spatial XAI Analyzer
-------------------------------------------
Loads `bendavidsteel/openfake-swinv2-base`, runs temperature-scaled inference
(`logits / 2.0`), computes real Grad-CAM attribution at `model.swinv2.layernorm`,
extracts spatial band activations, and runs batched Deletion/Insertion faithfulness
perturbation passes (`n_steps=6`).
"""

from __future__ import annotations

import base64
import math
import os
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification

SWINV2_MODEL_ID = "bendavidsteel/openfake-swinv2-base"
TEMPERATURE = 2.0


def _encode_rgb_png_data_url(rgb_uint8: np.ndarray) -> str:
    """Encodes an RGB uint8 HxWx3 numpy array to a PNG base64 data URL."""
    bgr = cv2.cvtColor(rgb_uint8, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", bgr)
    if not ok:
        raise RuntimeError("Failed to encode PNG output buffer")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def _trapz(values: List[float]) -> float:
    arr = np.asarray(values, dtype=np.float64)
    fn = getattr(np, "trapezoid", None) or np.trapz
    return float(fn(arr))


class SwinV2XAIAnalyzer:
    """Stateful analyzer holding OpenFake-SwinV2-Base processor and model."""

    def __init__(
        self,
        model_id: str = SWINV2_MODEL_ID,
        token: Optional[str] = None,
    ) -> None:
        self.model_id = model_id
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        resolved_token = token or os.getenv("HF_TOKEN") or None

        self.processor = AutoImageProcessor.from_pretrained(
            model_id,
            token=resolved_token,
        )
        self.model = (
            AutoModelForImageClassification.from_pretrained(
                model_id,
                token=resolved_token,
            )
            .to(self.device)
            .eval()
        )
        self.target_layer = self.model.swinv2.layernorm

    def _compute_gradcam_and_prediction(
        self,
        pixel_values: torch.Tensor,
    ) -> Tuple[float, torch.Tensor]:
        """
        Runs one forward + backward pass on the fake logit (index 1) with Grad-CAM
        hooks on `model.swinv2.layernorm`.
        Returns `(p_fake, cam_norm_hw)` where `cam_norm_hw` is float32 in [0, 1].
        """
        activations: Dict[str, torch.Tensor] = {}
        gradients: Dict[str, torch.Tensor] = {}

        def fwd_hook(_module: Any, _inp: Any, out: Any) -> None:
            tensor = out[0] if isinstance(out, tuple) else out
            activations["val"] = tensor

        def bwd_hook(_module: Any, _grad_in: Any, grad_out: Tuple[torch.Tensor, ...]) -> None:
            if grad_out and grad_out[0] is not None:
                gradients["val"] = grad_out[0]

        h_fwd = self.target_layer.register_forward_hook(fwd_hook)
        h_bwd = self.target_layer.register_full_backward_hook(bwd_hook)

        x = pixel_values.detach().to(self.device).requires_grad_(True)

        try:
            with torch.enable_grad():
                self.model.zero_grad(set_to_none=True)
                outputs = self.model(pixel_values=x)
                logits = outputs.logits  # (B, 2), label 0=real, label 1=fake
                p_fake = float((logits.detach() / TEMPERATURE).softmax(dim=-1)[0, 1].item())

                fake_logit = logits[0, 1]
                fake_logit.backward()

                act = activations.get("val")
                grad = gradients.get("val")
                if act is None or grad is None:
                    raise RuntimeError(
                        "Grad-CAM hooks did not capture activations/gradients at model.swinv2.layernorm"
                    )

                b, seq_len, channels = act.shape
                side = int(round(seq_len ** 0.5))
                if side * side != seq_len:
                    raise RuntimeError(
                        f"Expected square token grid at swinv2.layernorm, got L={seq_len}"
                    )

                act_spatial = act.detach().transpose(1, 2).reshape(b, channels, side, side)
                grad_spatial = grad.detach().transpose(1, 2).reshape(b, channels, side, side)

                weights = grad_spatial.mean(dim=(2, 3), keepdim=True)
                cam = torch.relu((weights * act_spatial).sum(dim=1))[0]  # (side, side)
                cam = torch.nan_to_num(cam, nan=0.0, posinf=0.0, neginf=0.0)

                cam_min = float(cam.min().item())
                cam_max = float(cam.max().item())
                denom = cam_max - cam_min
                if not math.isfinite(denom) or denom <= 1e-8:
                    cam_norm = torch.zeros_like(cam)
                else:
                    cam_norm = (cam - cam_min) / denom

                cam_norm = torch.nan_to_num(
                    cam_norm, nan=0.0, posinf=1.0, neginf=0.0
                ).clamp(0.0, 1.0)
                return p_fake, cam_norm.detach().cpu()
        finally:
            h_fwd.remove()
            h_bwd.remove()
            self.model.zero_grad(set_to_none=True)

    @staticmethod
    def _compute_spatial_regions(cam_norm_hw: torch.Tensor) -> Dict[str, Any]:
        """
        Computes real normalized Grad-CAM mean activations for four spatial bands
        on a 64x64 bilinear interpolation of the normalized CAM grid.
        """
        cam_64 = (
            F.interpolate(
                cam_norm_hw.unsqueeze(0).unsqueeze(0),
                size=(64, 64),
                mode="bilinear",
                align_corners=False,
            )[0, 0]
            .numpy()
            .astype(np.float64)
        )
        h, w = cam_64.shape  # 64, 64

        r_eye0, r_eye1 = int(0.12 * h), int(0.38 * h)
        r_mid0, r_mid1 = r_eye1, int(0.64 * h)
        r_low0, r_low1 = r_mid1, int(0.88 * h)
        c0, c1 = int(0.20 * w), int(0.80 * w)

        top_eyes = float(cam_64[r_eye0:r_eye1, c0:c1].mean())
        center_midface = float(cam_64[r_mid0:r_mid1, c0:c1].mean())
        lower_mouth = float(cam_64[r_low0:r_low1, c0:c1].mean())

        perim_mask = np.ones((h, w), dtype=bool)
        perim_mask[r_eye0:r_low1, c0:c1] = False
        perimeter_bg = float(cam_64[perim_mask].mean())

        raw_vals = [top_eyes, center_midface, lower_mouth, perimeter_bg]
        total = sum(raw_vals)
        if total <= 1e-8:
            shares = [25, 25, 25, 25]
        else:
            raw_pct = [v / total * 100.0 for v in raw_vals]
            shares = [int(round(p)) for p in raw_pct]
            diff = 100 - sum(shares)
            if diff != 0:
                max_idx = int(np.argmax(raw_pct))
                shares[max_idx] = max(0, shares[max_idx] + diff)

        return {
            "top_eyes_band": round(top_eyes, 4),
            "center_midface_band": round(center_midface, 4),
            "lower_mouth_band": round(lower_mouth, 4),
            "perimeter_background_band": round(perimeter_bg, 4),
            "shares_pct": {
                "eyes": shares[0],
                "midface": shares[1],
                "mouth": shares[2],
                "perimeter": shares[3],
            },
        }

    def _compute_batched_faithfulness(
        self,
        pixel_values: torch.Tensor,
        cam_norm_hw: torch.Tensor,
        n_steps: int = 6,
    ) -> Tuple[List[float], List[float], float, float, float]:
        """
        Computes REAL batched Deletion and Insertion faithfulness curves (`n_steps=6`)
        by masking/revealing top-CAM patches and running OpenFake-SwinV2 forward passes
        with `/ 2.0` temperature scaling.
        """
        x0 = pixel_values.detach()[0].to(self.device)  # (3, H_in, W_in)
        _, h_in, w_in = x0.shape

        cam_in = F.interpolate(
            cam_norm_hw.unsqueeze(0).unsqueeze(0).to(self.device),
            size=(h_in, w_in),
            mode="bilinear",
            align_corners=False,
        )[0, 0]  # (H_in, W_in)

        patch_size = 16 if (h_in % 16 == 0 and w_in % 16 == 0) else max(1, h_in // 8)
        gh = h_in // patch_size
        gw = w_in // patch_size

        # Pool CAM per patch and sort descending
        patch_scores = F.avg_pool2d(
            cam_in.unsqueeze(0).unsqueeze(0),
            kernel_size=patch_size,
            stride=patch_size,
        ).flatten()  # (gh * gw,)
        n_patches = int(patch_scores.numel())
        ranked_patches = torch.argsort(patch_scores, descending=True)

        # Build patch mask helper on (H_in, W_in)
        def make_mask(count: int) -> torch.Tensor:
            flat_mask = torch.zeros(n_patches, device=self.device, dtype=x0.dtype)
            if count > 0:
                flat_mask[ranked_patches[:count]] = 1.0
            grid_mask = flat_mask.view(1, 1, gh, gw)
            return F.interpolate(grid_mask, size=(h_in, w_in), mode="nearest")[0]  # (1, H_in, W_in)

        del_tensors: List[torch.Tensor] = []
        ins_tensors: List[torch.Tensor] = []
        baseline = torch.zeros_like(x0)

        for step in range(n_steps + 1):
            k = int(round((step / n_steps) * n_patches))
            top_k_mask = make_mask(k)  # 1 on top-k CAM patches
            del_tensors.append(x0 * (1.0 - top_k_mask) + baseline * top_k_mask)
            ins_tensors.append(x0 * top_k_mask + baseline * (1.0 - top_k_mask))

        batch = torch.stack(del_tensors + ins_tensors, dim=0)  # (2*(n_steps+1), 3, H_in, W_in)

        with torch.inference_mode():
            logits = self.model(pixel_values=batch).logits
            probs_fake = (logits / TEMPERATURE).softmax(dim=-1)[:, 1].detach().cpu().tolist()

        split = n_steps + 1
        deletion_curve = [round(float(p), 4) for p in probs_fake[:split]]
        insertion_curve = [round(float(p), 4) for p in probs_fake[split:]]

        deletion_auc = max(0.0, min(1.0, _trapz(deletion_curve) / n_steps))
        insertion_auc = max(0.0, min(1.0, _trapz(insertion_curve) / n_steps))
        composite_faithfulness = max(
            0.0, min(1.0, 0.5 * (1.0 - deletion_auc) + 0.5 * insertion_auc)
        )

        return (
            deletion_curve,
            insertion_curve,
            round(deletion_auc, 4),
            round(insertion_auc, 4),
            round(composite_faithfulness, 4),
        )

    def analyze(self, pil_image: Image.Image) -> Dict[str, Any]:
        """Runs full SwinV2 inference, Grad-CAM visuals, spatial bands, and faithfulness curves."""
        rgb_pil = pil_image.convert("RGB")
        orig_w, orig_h = rgb_pil.size
        orig_rgb = np.asarray(rgb_pil, dtype=np.uint8)

        inputs = self.processor(images=rgb_pil, return_tensors="pt")
        pixel_values = inputs["pixel_values"]

        p_fake, cam_norm_hw = self._compute_gradcam_and_prediction(pixel_values)
        spatial_regions = self._compute_spatial_regions(cam_norm_hw)

        # Upsample normalized CAM to original image dimensions
        cam_orig = (
            F.interpolate(
                cam_norm_hw.unsqueeze(0).unsqueeze(0),
                size=(orig_h, orig_w),
                mode="bilinear",
                align_corners=False,
            )[0, 0]
            .numpy()
        )
        cam_uint8 = np.clip(cam_orig * 255.0, 0, 255).astype(np.uint8)
        heatmap_bgr = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_JET)
        heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)
        overlay_rgb = np.clip(
            0.55 * orig_rgb.astype(np.float32) + 0.45 * heatmap_rgb.astype(np.float32),
            0,
            255,
        ).astype(np.uint8)

        # Cap encoded PNG dimensions cleanly at 1024px max side only for multi-megapixel inputs
        max_dim = max(orig_w, orig_h)
        if max_dim > 1024:
            scale = 1024.0 / max_dim
            pw, ph = max(1, int(round(orig_w * scale))), max(1, int(round(orig_h * scale)))
            orig_vis = cv2.resize(orig_rgb, (pw, ph), interpolation=cv2.INTER_AREA)
            heat_vis = cv2.resize(heatmap_rgb, (pw, ph), interpolation=cv2.INTER_AREA)
            over_vis = cv2.resize(overlay_rgb, (pw, ph), interpolation=cv2.INTER_AREA)
        else:
            orig_vis, heat_vis, over_vis = orig_rgb, heatmap_rgb, overlay_rgb

        (
            deletion_curve,
            insertion_curve,
            deletion_auc,
            insertion_auc,
            composite_faithfulness,
        ) = self._compute_batched_faithfulness(pixel_values, cam_norm_hw, n_steps=6)

        return {
            "prob_fake": round(p_fake, 4),
            "verdict": "FAKE" if p_fake >= 0.5 else "REAL",
            "input_image": _encode_rgb_png_data_url(orig_vis),
            "heatmap_image": _encode_rgb_png_data_url(heat_vis),
            "overlay_image": _encode_rgb_png_data_url(over_vis),
            "spatial_regions": spatial_regions,
            "deletion_curve": deletion_curve,
            "insertion_curve": insertion_curve,
            "deletion_auc": deletion_auc,
            "insertion_auc": insertion_auc,
            "composite_faithfulness": composite_faithfulness,
            "cam_stats": {
                "mean_activation": round(float(cam_orig.mean()), 4),
                "peak_activation": round(float(cam_orig.max()), 4),
                "high_saliency_ratio": round(float((cam_orig > 0.5).mean()), 4),
            },
        }
