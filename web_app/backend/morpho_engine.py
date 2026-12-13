"""Core DCNN screening, instance segmentation, and morphometric extraction engine.

Ports the Colab v2 pipeline (LetterboxResize, DCNNWrapper, clean_binary_mask,
extract_anatomical_lateral, extract_anatomical_dorsal, extract_full_morphometrics)
with an improved lateral facing-direction heuristic and pluggable segmentation backend.
"""

from __future__ import annotations

import io
import math
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Literal, Optional, Protocol, Tuple

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageOps, UnidentifiedImageError
from skimage.measure import label as sk_label
from skimage.measure import regionprops
from torchvision import models, transforms
from torchvision.models.detection import (
    MaskRCNN_ResNet50_FPN_V2_Weights,
    maskrcnn_resnet50_fpn_v2,
)

from aruco_calib import detect_aruco_scale
from schemas import (
    AlternateLateralVariant,
    AnalyzeResponse,
    AnatomicalLines,
    AnatomicalMetricsPx,
    AnatomicalRatios,
    CalibrationResult,
    DorsalLines,
    GeometricFeatures,
    ImageMeta,
    InstanceResult,
    ScreeningResult,
)


CAT_ORDER = ["clear_small_group", "herd_wide", "occluded_fence", "closeup_partial"]
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]
TARGET_COCO_NAMES = {"cow", "horse", "sheep", "elephant", "bear"}
YOLO_TARGET_CLASS_IDS = {17, 18, 19, 20, 21}  # horse, sheep, cow, elephant, bear

SCREENING_META: Dict[str, Tuple[Literal["suitable", "warning", "not_recommended"], str, str]] = {
    "clear_small_group": (
        "suitable",
        "Citra layak untuk ekstraksi morfometrik tubuh utuh.",
        "Pastikan seluruh tubuh kerbau terlihat jelas dan lanjutkan kalibrasi skala jika membutuhkan satuan cm.",
    ),
    "herd_wide": (
        "warning",
        "Terdeteksi kawanan luas atau jarak pandang jauh.",
        "Pilih satu individu terdekat dengan profil paling jelas di kanvas, atau ambil foto lebih dekat (3–5 m).",
    ),
    "occluded_fence": (
        "not_recommended",
        "Sebagian tubuh kerbau tampak terhalang pagar atau rintangan.",
        "Disarankan ambil ulang dari sudut terbuka tanpa halangan, atau aktifkan koreksi titik manual di kanvas.",
    ),
    "closeup_partial": (
        "not_recommended",
        "Citra terlalu dekat sehingga sebagian tubuh kerbau terpotong.",
        "Ambil ulang foto seluruh tubuh dari ujung kepala hingga kaki pada jarak 3–5 meter.",
    ),
}


class LetterboxResize:
    """Resize with symmetric padding so buffalo morphometric proportions do not distort."""

    def __init__(self, size: int = 224, fill: Tuple[int, int, int] = (114, 114, 114)):
        self.size = size
        self.fill = fill

    def __call__(self, img: Image.Image) -> Image.Image:
        w, h = img.size
        scale = self.size / max(w, h)
        nw, nh = int(round(w * scale)), int(round(h * scale))
        resized = img.resize((nw, nh), Image.Resampling.BICUBIC)
        canvas = Image.new("RGB", (self.size, self.size), self.fill)
        canvas.paste(resized, ((self.size - nw) // 2, (self.size - nh) // 2))
        return canvas


class BaselineCustomDCNN(nn.Module):
    def __init__(self, num_outputs: int = 4):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 32, 3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(),
            nn.MaxPool2d(2),
            nn.Conv2d(32, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.MaxPool2d(2),
            nn.Conv2d(64, 128, 3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(),
            nn.MaxPool2d(2),
            nn.Conv2d(128, 256, 3, padding=1),
            nn.BatchNorm2d(256),
            nn.ReLU(),
        )
        self.pool = nn.AdaptiveAvgPool2d((1, 1))
        self.dropout = nn.Dropout(0.35)
        self.fc = nn.Linear(256, num_outputs)

    def extract_features(self, x: torch.Tensor) -> torch.Tensor:
        return self.pool(self.features(x)).flatten(1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.fc(self.dropout(self.extract_features(x)))


class DCNNWrapper(nn.Module):
    def __init__(self, arch_name: str, num_outputs: int = 4, pretrained_backbone: bool = False):
        super().__init__()
        self.arch_name = arch_name
        if arch_name == "ResNet50":
            weights = models.ResNet50_Weights.DEFAULT if pretrained_backbone else None
            m = models.resnet50(weights=weights)
            in_f = m.fc.in_features
            m.fc = nn.Identity()
            self.backbone = m
        elif arch_name == "DenseNet121":
            weights = models.DenseNet121_Weights.DEFAULT if pretrained_backbone else None
            m = models.densenet121(weights=weights)
            in_f = m.classifier.in_features
            m.classifier = nn.Identity()
            self.backbone = m
        elif arch_name == "EfficientNet_B0":
            weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained_backbone else None
            m = models.efficientnet_b0(weights=weights)
            in_f = m.classifier[1].in_features
            m.classifier = nn.Identity()
            self.backbone = m
        else:
            raise ValueError(f"Unsupported screening architecture: {arch_name}")

        self.feat_dim = in_f
        self.head = nn.Sequential(nn.Dropout(0.35), nn.Linear(in_f, num_outputs))

    def extract_features(self, x: torch.Tensor) -> torch.Tensor:
        return self.backbone(x)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.head(self.extract_features(x))


def build_screening_model(arch_name: str, num_outputs: int = 4) -> nn.Module:
    if arch_name == "Baseline_CustomDCNN":
        return BaselineCustomDCNN(num_outputs=num_outputs)
    return DCNNWrapper(arch_name, num_outputs=num_outputs, pretrained_backbone=False)


@dataclass
class RawDetection:
    prob_mask: np.ndarray
    score: float
    coco_class: str


class SegmentationBackend(Protocol):
    name: str
    loaded: bool

    def predict(self, image_pil: Image.Image, score_thresh: float) -> List[RawDetection]:
        ...


class MaskRCNNSegmenter:
    """Default instance segmentation backend matching Colab v2."""

    def __init__(self, device: torch.device):
        self.name = "Mask R-CNN ResNet50-FPN v2"
        self.device = device
        weights = MaskRCNN_ResNet50_FPN_V2_Weights.DEFAULT
        self.coco_names: List[str] = weights.meta["categories"]
        self.target_ids = {idx for idx, name in enumerate(self.coco_names) if name in TARGET_COCO_NAMES}
        self.model = maskrcnn_resnet50_fpn_v2(weights=weights).to(device)
        self.model.eval()
        self.to_tensor = transforms.ToTensor()
        self.loaded = True

    def predict(self, image_pil: Image.Image, score_thresh: float) -> List[RawDetection]:
        inp = self.to_tensor(image_pil).to(self.device)
        with torch.no_grad():
            pred = self.model([inp])[0]
        scores = pred["scores"].cpu().numpy()
        labels = pred["labels"].cpu().numpy()
        masks = pred["masks"].cpu().numpy()

        detections: List[RawDetection] = []
        for idx in range(len(scores)):
            score = float(scores[idx])
            cls_id = int(labels[idx])
            if score < score_thresh or cls_id not in self.target_ids:
                continue
            detections.append(
                RawDetection(
                    prob_mask=masks[idx, 0],
                    score=score,
                    coco_class=self.coco_names[cls_id],
                )
            )
        return detections


class YOLOv8SegSegmenter:
    """Optional lightweight CPU segmentation backend (requires ultralytics)."""

    def __init__(self, model_path: str, device: torch.device):
        try:
            from ultralytics import YOLO
        except ImportError as exc:
            raise RuntimeError(
                "SEG_BACKEND=yolov8n-seg memerlukan paket 'ultralytics' terpasang di environment."
            ) from exc

        self.name = "YOLOv8n-Seg"
        self.device_str = "cuda:0" if device.type == "cuda" else "cpu"
        self.model = YOLO(model_path if Path(model_path).exists() else "yolov8n-seg.pt")
        self.loaded = True

    def predict(self, image_pil: Image.Image, score_thresh: float) -> List[RawDetection]:
        img_np = np.array(image_pil)
        results = self.model.predict(
            source=img_np,
            conf=score_thresh,
            device=self.device_str,
            verbose=False,
        )
        if not results or results[0].masks is None or results[0].boxes is None:
            return []

        res = results[0]
        h, w = img_np.shape[:2]
        masks_data = res.masks.data.cpu().numpy()
        boxes_cls = res.boxes.cls.cpu().numpy()
        boxes_conf = res.boxes.conf.cpu().numpy()
        names = res.names

        detections: List[RawDetection] = []
        for idx in range(len(boxes_conf)):
            cls_id = int(boxes_cls[idx])
            if cls_id not in YOLO_TARGET_CLASS_IDS:
                continue
            resized_mask = cv2.resize(masks_data[idx], (w, h), interpolation=cv2.INTER_LINEAR)
            detections.append(
                RawDetection(
                    prob_mask=resized_mask,
                    score=float(boxes_conf[idx]),
                    coco_class=str(names.get(cls_id, "cow")),
                )
            )
        return detections


def clean_binary_mask(prob_mask: np.ndarray, thresh: float = 0.5) -> np.ndarray:
    """Close small gaps, keep largest connected component, and fill interior holes."""
    binary = (prob_mask >= thresh).astype(np.uint8)
    if binary.sum() == 0:
        return binary
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel)
    labeled = sk_label(binary)
    if labeled.max() == 0:
        return np.zeros_like(binary)
    regions = regionprops(labeled)
    largest = max(regions, key=lambda r: r.area)
    cleaned = (labeled == largest.label).astype(np.uint8)
    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(cleaned)
    if contours:
        cv2.drawContours(filled, contours, -1, 1, thickness=cv2.FILLED)
    return filled


def _compute_belly_and_leg_anchors(crop: np.ndarray) -> Tuple[int, int, int]:
    """Find symmetric belly floor row and left/right leg column peaks inside a cropped mask."""
    bh, bw = crop.shape
    row_w = crop.sum(axis=1).astype(np.float32)
    torso_max_w = float(row_w[: int(0.75 * bh)].max()) if bh > 4 else float(row_w.max())
    y_belly_global = int(0.62 * bh)
    for r in range(int(0.35 * bh), int(0.85 * bh)):
        if row_w[r] < 0.48 * torso_max_w:
            y_belly_global = r
            break

    leg_zone = crop[min(y_belly_global + 2, bh - 2) :, :]
    leg_col_sum = leg_zone.sum(axis=0).astype(np.float32)
    leg_xs = np.where(leg_col_sum > 0)[0]
    if len(leg_xs) >= 10:
        lx_min, lx_max = int(leg_xs[0]), int(leg_xs[-1])
        lx_mid = (lx_min + lx_max) // 2
        left_band = leg_col_sum[lx_min : lx_mid + 1]
        right_band = leg_col_sum[lx_mid : lx_max + 1]
        x_leg_left = lx_min + int(np.argmax(left_band)) if left_band.sum() > 0 else int(0.28 * bw)
        x_leg_right = lx_mid + int(np.argmax(right_band)) if right_band.sum() > 0 else int(0.76 * bw)
    else:
        x_leg_left = int(0.28 * bw)
        x_leg_right = int(0.76 * bw)

    return y_belly_global, x_leg_left, x_leg_right


def estimate_facing_direction(crop: np.ndarray) -> Literal["left", "right"]:
    """Estimate whether the buffalo faces left or right in a cropped binary mask.

    Combines three anatomical cues so lowered heads or tall horns do not flip WH/HH:
    1. Horizontal overhang past the outermost leg anchor (neck+head extends farther than rump).
    2. Lower-outer quadrant occupancy (rump/hindleg fills lower 35%; under-chin is open).
    3. Lowest ground reach in the outer 22% bands.
    """
    bh, bw = crop.shape
    _, x_leg_left, x_leg_right = _compute_belly_and_leg_anchors(crop)

    overhang_left = float(x_leg_left) / max(bw - 1, 1)
    overhang_right = float((bw - 1) - x_leg_right) / max(bw - 1, 1)

    k_edge = max(5, int(0.22 * bw))
    l_ys = np.where(crop[:, :k_edge] > 0)[0]
    r_ys = np.where(crop[:, bw - k_edge :] > 0)[0]

    l_max_y = float(l_ys.max()) / max(bh - 1, 1) if len(l_ys) else 0.5
    r_max_y = float(r_ys.max()) / max(bh - 1, 1) if len(r_ys) else 0.5

    bot_row = min(int(0.65 * bh), bh - 1)
    l_bot_occ = float(crop[bot_row:, :k_edge].mean())
    r_bot_occ = float(crop[bot_row:, bw - k_edge :].mean())

    right_score = (
        1.6 * (overhang_right - overhang_left)
        + 1.0 * (l_bot_occ - r_bot_occ)
        + 0.8 * (l_max_y - r_max_y)
    )
    return "right" if right_score >= 0 else "left"


def extract_anatomical_lateral(
    mask: np.ndarray,
    forced_facing: Optional[Literal["left", "right"]] = None,
) -> Optional[dict]:
    """Extract lateral anatomical landmarks and measurements (WH, HH, BL, CD/CC, CBW/CBC)."""
    m = (mask > 0).astype(np.uint8)
    ys, xs = np.where(m > 0)
    if len(xs) < 400:
        return None
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    if bw < 30 or bh < 30:
        return None

    crop = m[y0 : y1 + 1, x0 : x1 + 1]
    facing: Literal["left", "right"] = forced_facing if forced_facing in ("left", "right") else estimate_facing_direction(crop)
    crop_n = np.fliplr(crop) if facing == "right" else crop

    # 2. Belly floor vs leg zone on normalized left-facing silhouette
    row_w = crop_n.sum(axis=1).astype(np.float32)
    torso_max_w = float(row_w[: int(0.75 * bh)].max()) if bh > 4 else float(row_w.max())
    y_belly_global = int(0.62 * bh)
    for r in range(int(0.35 * bh), int(0.85 * bh)):
        if row_w[r] < 0.48 * torso_max_w:
            y_belly_global = r
            break

    # 3. Front and rear leg column anchors
    leg_zone = crop_n[min(y_belly_global + 2, bh - 2) :, :]
    leg_col_sum = leg_zone.sum(axis=0).astype(np.float32)
    leg_xs = np.where(leg_col_sum > 0)[0]
    if len(leg_xs) >= 10:
        lx_min, lx_max = int(leg_xs[0]), int(leg_xs[-1])
        lx_mid = (lx_min + lx_max) // 2
        front_band = leg_col_sum[lx_min : lx_mid + 1]
        rear_band = leg_col_sum[lx_mid : lx_max + 1]
        x_front_leg = lx_min + int(np.argmax(front_band)) if front_band.sum() > 0 else int(0.32 * bw)
        x_rear_leg = lx_mid + int(np.argmax(rear_band)) if rear_band.sum() > 0 else int(0.78 * bw)
    else:
        x_front_leg = int(0.32 * bw)
        x_rear_leg = int(0.78 * bw)

    if (x_rear_leg - x_front_leg) < int(0.22 * bw):
        x_front_leg = int(0.30 * bw)
        x_rear_leg = int(0.76 * bw)
    leg_span = max(x_rear_leg - x_front_leg, 10)

    def top_y_at(col_idx: int) -> Optional[int]:
        col = crop_n[:, int(np.clip(col_idx, 0, bw - 1))]
        idx = np.where(col > 0)[0]
        return int(idx[0]) if len(idx) else None

    # 4. WH (Withers Height)
    x_wh = x_front_leg
    y_wh_top = top_y_at(x_wh)
    if y_wh_top is None:
        wh_cands = [
            (c, top_y_at(c))
            for c in range(max(0, x_front_leg - 5), min(bw, x_front_leg + 15))
            if top_y_at(c) is not None
        ]
        if not wh_cands:
            return None
        x_wh, y_wh_top = min(wh_cands, key=lambda t: t[1])  # type: ignore[arg-type]
    fl_ys = np.where(
        crop_n[:, max(0, x_front_leg - int(0.12 * leg_span)) : min(bw, x_front_leg + int(0.15 * leg_span))] > 0
    )[0]
    y_wh_bot = int(fl_ys.max()) if len(fl_ys) else bh - 1
    wh_px = max(float(y_wh_bot - y_wh_top), 1.0)

    # 5. HH (Hip Height)
    hh_c0 = max(0, x_rear_leg - int(0.10 * leg_span))
    hh_c1 = min(bw - 1, x_rear_leg + int(0.08 * leg_span))
    hh_cands = [(c, top_y_at(c)) for c in range(hh_c0, hh_c1 + 1) if top_y_at(c) is not None]
    if not hh_cands:
        return None
    x_hh, y_hh_top = min(hh_cands, key=lambda t: t[1])  # type: ignore[arg-type]
    rl_ys = np.where(
        crop_n[:, max(0, x_rear_leg - int(0.12 * leg_span)) : min(bw, x_rear_leg + int(0.15 * leg_span))] > 0
    )[0]
    y_hh_bot = int(rl_ys.max()) if len(rl_ys) else bh - 1
    hh_px = max(float(y_hh_bot - y_hh_top), 1.0)

    # 6. BL (Body Length: point of shoulder -> pin bone)
    y_shoulder = int(np.clip(y_wh_top + 0.52 * (y_belly_global - y_wh_top), 0, bh - 1))
    sh_min_x = max(0, x_front_leg - int(0.24 * leg_span))
    sh_xs = np.where(crop_n[y_shoulder, sh_min_x:x_rear_leg] > 0)[0]
    x_shoulder = int(sh_min_x + sh_xs[0]) if len(sh_xs) else max(0, x_front_leg - int(0.12 * leg_span))

    y_pin = int(np.clip(y_hh_top + 0.25 * (y_belly_global - y_hh_top), 0, bh - 1))
    pin_max_x = min(bw, x_rear_leg + int(0.25 * leg_span))
    pin_xs = np.where(crop_n[y_pin, x_front_leg:pin_max_x] > 0)[0]
    x_pin = int(x_front_leg + pin_xs[-1]) if len(pin_xs) else min(bw - 1, x_rear_leg + int(0.10 * leg_span))
    bl_px = float(math.hypot(x_pin - x_shoulder, y_pin - y_shoulder))

    # 7. CD (Chest Depth) & CC_proxy (Ramanujan ellipse, b/a = 0.60)
    cd_c0 = min(bw - 1, x_front_leg + int(0.22 * leg_span))
    cd_c1 = min(bw - 1, x_front_leg + int(0.38 * leg_span))
    best_cd = None
    for c in range(cd_c0, max(cd_c0 + 1, cd_c1 + 1)):
        ty = top_y_at(c)
        if ty is None:
            continue
        col_slice = crop_n[ty:, c]
        zeros = np.where(col_slice == 0)[0]
        by = (ty + int(zeros[0]) - 1) if len(zeros) > 0 else (bh - 1)
        if best_cd is None or by < best_cd[2]:
            best_cd = (c, ty, by)
    if best_cd is None:
        x_cd, y_cd_top, y_cd_bot = min(bw - 1, x_front_leg + int(0.26 * leg_span)), y_wh_top, y_belly_global
    else:
        x_cd, y_cd_top, y_cd_bot = best_cd
    cd_px = max(float(y_cd_bot - y_cd_top), 1.0)
    a_e = cd_px / 2.0
    b_e = 0.60 * a_e
    h_e = ((a_e - b_e) ** 2) / ((a_e + b_e) ** 2 + 1e-8)
    cc_proxy_px = float(math.pi * (a_e + b_e) * (1.0 + (3.0 * h_e) / (10.0 + math.sqrt(4.0 - 3.0 * h_e))))

    # 8. CBW (Cannon Bone Width) & CBC_proxy (pi * CBW)
    cb_y0 = int(np.clip(y_wh_top + 0.76 * wh_px, 0, bh - 2))
    cb_y1 = int(np.clip(y_wh_top + 0.88 * wh_px, cb_y0 + 1, bh))
    fl_x0 = max(0, x_front_leg - int(0.15 * leg_span))
    fl_x1 = min(bw, x_front_leg + int(0.15 * leg_span))
    widths_cb: List[float] = []
    cb_mid_y = (cb_y0 + cb_y1) // 2
    cb_seg_x0, cb_seg_x1 = max(0, x_front_leg - 4), min(bw - 1, x_front_leg + 4)
    for ry in range(cb_y0, cb_y1):
        row_seg = crop_n[ry, fl_x0:fl_x1]
        padded = np.concatenate([[0], row_seg, [0]])
        starts = np.where(np.diff(padded) == 1)[0]
        ends = np.where(np.diff(padded) == -1)[0]
        if len(starts) > 0:
            centers = fl_x0 + 0.5 * (starts + ends)
            best_i = int(np.argmin(np.abs(centers - x_front_leg)))
            widths_cb.append(float(ends[best_i] - starts[best_i]))
            if ry == cb_mid_y:
                cb_seg_x0 = fl_x0 + int(starts[best_i])
                cb_seg_x1 = fl_x0 + int(ends[best_i]) - 1
    cbw_px = float(np.median(widths_cb)) if widths_cb else max(0.06 * wh_px, 2.0)
    cbc_proxy_px = float(math.pi * cbw_px)

    def to_orig(ux: int, uy: int) -> Tuple[int, int]:
        gx = (x0 + (bw - 1 - ux)) if facing == "right" else (x0 + ux)
        gy = y0 + uy
        return (int(gx), int(gy))

    lines = {
        "WH": (to_orig(x_wh, y_wh_top), to_orig(x_wh, y_wh_bot)),
        "HH": (to_orig(x_hh, y_hh_top), to_orig(x_hh, y_hh_bot)),
        "BL": (to_orig(x_shoulder, y_shoulder), to_orig(x_pin, y_pin)),
        "CD": (to_orig(x_cd, y_cd_top), to_orig(x_cd, y_cd_bot)),
        "CBW": (to_orig(cb_seg_x0, cb_mid_y), to_orig(cb_seg_x1, cb_mid_y)),
    }

    return {
        "facing_dir": facing,
        "WH_px": round(wh_px, 2),
        "HH_px": round(hh_px, 2),
        "BL_px": round(bl_px, 2),
        "CD_px": round(cd_px, 2),
        "CC_proxy_px": round(cc_proxy_px, 2),
        "CBW_px": round(cbw_px, 2),
        "CBC_proxy_px": round(cbc_proxy_px, 2),
        "BL_to_WH_ratio": round(bl_px / (wh_px + 1e-6), 4),
        "HH_to_WH_ratio": round(hh_px / (wh_px + 1e-6), 4),
        "CD_to_WH_ratio": round(cd_px / (wh_px + 1e-6), 4),
        "CC_proxy_to_WH_ratio": round(cc_proxy_px / (wh_px + 1e-6), 4),
        "CBW_to_WH_ratio": round(cbw_px / (wh_px + 1e-6), 4),
        "CBC_proxy_to_WH_ratio": round(cbc_proxy_px / (wh_px + 1e-6), 4),
        "anat_lines": lines,
    }


def extract_anatomical_dorsal(mask: np.ndarray) -> Optional[dict]:
    """Extract CW (Chest Width) & HW (Hip Width) on top-down dorsal silhouettes via PCA."""
    m = (mask > 0).astype(np.uint8)
    ys, xs = np.where(m > 0)
    if len(xs) < 400:
        return None
    pts = np.column_stack([xs, ys]).astype(np.float32)
    mean = pts.mean(axis=0)
    centered = pts - mean
    _, eigvecs = np.linalg.eigh(np.cov(centered.T))
    major_vec, minor_vec = eigvecs[:, 1], eigvecs[:, 0]
    proj_maj = centered @ major_vec
    proj_min = centered @ minor_vec
    p_min_maj, p_max_maj = float(proj_maj.min()), float(proj_maj.max())
    dorsal_len = max(p_max_maj - p_min_maj, 10.0)

    def width_at_frac(f0: float, f1: float):
        lo, hi = p_min_maj + f0 * dorsal_len, p_min_maj + f1 * dorsal_len
        sel = (proj_maj >= lo) & (proj_maj <= hi)
        if sel.sum() < 5:
            return None
        w = float(proj_min[sel].max() - proj_min[sel].min())
        mid_maj = 0.5 * (lo + hi)
        p1 = mean + mid_maj * major_vec + float(proj_min[sel].min()) * minor_vec
        p2 = mean + mid_maj * major_vec + float(proj_min[sel].max()) * minor_vec
        return w, (int(p1[0]), int(p1[1])), (int(p2[0]), int(p2[1]))

    s_a = width_at_frac(0.22, 0.34)
    s_b = width_at_frac(0.66, 0.78)
    if s_a is None or s_b is None:
        return None
    if s_a[0] <= s_b[0]:
        cw_px, cw_p1, cw_p2 = s_a
        hw_px, hw_p1, hw_p2 = s_b
    else:
        cw_px, cw_p1, cw_p2 = s_b
        hw_px, hw_p1, hw_p2 = s_a

    return {
        "dorsal_len_px": round(dorsal_len, 2),
        "CW_px": round(cw_px, 2),
        "HW_px": round(hw_px, 2),
        "CW_to_HW_ratio": round(cw_px / (hw_px + 1e-6), 4),
        "dorsal_lines": {"CW": (cw_p1, cw_p2), "HW": (hw_p1, hw_p2)},
    }


def _extract_contour_polygon(cnt: np.ndarray, perimeter: float) -> List[Tuple[int, int]]:
    epsilon = max(1.0, 0.0018 * perimeter)
    approx = cv2.approxPolyDP(cnt, epsilon, True)
    pts = approx.reshape(-1, 2)
    if len(pts) < 3:
        pts = cnt.reshape(-1, 2)
    return [(int(pt[0]), int(pt[1])) for pt in pts]


def extract_full_morphometrics(
    mask: np.ndarray,
    img_w: int,
    img_h: int,
    effective_view_mode: Literal["lateral", "dorsal"] = "lateral",
) -> Optional[dict]:
    """Extract 15 geometric descriptors + lateral & dorsal anatomical metrics + contour polygon."""
    area = float(mask.sum())
    if area < 400:
        return None
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None
    cnt = max(contours, key=cv2.contourArea)
    perimeter = float(cv2.arcLength(cnt, True))
    if perimeter < 1e-3:
        return None

    x, y, bw, bh = cv2.boundingRect(cnt)
    bbox_aspect_ratio = bw / (bh + 1e-6)
    margin = 4
    is_truncated = bool(
        (x <= margin) or (y <= margin) or (x + bw >= img_w - margin) or (y + bh >= img_h - margin)
    )

    rect = cv2.minAreaRect(cnt)
    (_, _), (rw, rh), _ = rect
    major_axis_px, minor_axis_px = max(rw, rh), min(rw, rh)
    elongation_ratio = major_axis_px / (minor_axis_px + 1e-6)
    oriented_extent = area / (major_axis_px * minor_axis_px + 1e-6)

    prop = regionprops(mask.astype(np.uint8))[0]
    eccentricity = float(prop.eccentricity)
    solidity = float(prop.solidity)
    ellipse_axis_ratio = float(prop.axis_major_length) / (float(prop.axis_minor_length) + 1e-6)
    compactness = (4.0 * math.pi * area) / (perimeter ** 2 + 1e-6)
    norm_perimeter = perimeter / (math.sqrt(area) + 1e-6)

    crop = mask[y : y + bh, x : x + bw]
    col_heights = crop.sum(axis=0).astype(np.float32)
    valid_cols = np.where(col_heights > 0)[0]
    if len(valid_cols) >= 9:
        c_start, c_end = valid_cols[0], valid_cols[-1]
        span = c_end - c_start + 1
        t1, t2 = c_start + span // 3, c_start + (2 * span) // 3
        front_depth_ratio = float(np.mean(col_heights[c_start:t1]) / (bh + 1e-6))
        mid_depth_ratio = float(np.mean(col_heights[t1:t2]) / (bh + 1e-6))
        rear_depth_ratio = float(np.mean(col_heights[t2 : c_end + 1]) / (bh + 1e-6))
        top_y = np.array([np.argmax(crop[:, c] > 0) for c in range(c_start, c_end + 1)], dtype=np.float32)
        top_y_norm = top_y / (bh + 1e-6)
        if len(top_y_norm) >= 15:
            smooth_k = max(3, (len(top_y_norm) // 15) | 1)
            top_smooth = np.convolve(top_y_norm, np.ones(smooth_k) / smooth_k, mode="valid")
            dorsal_curvature_idx = float(np.mean(np.abs(np.diff(top_smooth, n=2))))
        else:
            dorsal_curvature_idx = 0.0
    else:
        front_depth_ratio = mid_depth_ratio = rear_depth_ratio = dorsal_curvature_idx = 0.0

    chest_to_hip_ratio = (
        float(np.clip(front_depth_ratio / (rear_depth_ratio + 1e-4), 0.2, 5.0))
        if rear_depth_ratio > 0
        else 1.0
    )
    moments = cv2.moments(mask.astype(np.uint8))
    hu = cv2.HuMoments(moments).flatten()
    hu_log = [-np.sign(v) * np.log10(abs(v) + 1e-12) for v in hu[:3]]

    anat_lat = extract_anatomical_lateral(mask)
    anat_dor = extract_anatomical_dorsal(mask)

    if anat_lat is None and (effective_view_mode != "dorsal" or anat_dor is None):
        return None

    # Precompute opposite facing direction for instant 0-latency UI flip
    opposite_lat = None
    if anat_lat is not None:
        other_dir: Literal["left", "right"] = "right" if anat_lat["facing_dir"] == "left" else "left"
        opposite_lat = extract_anatomical_lateral(mask, forced_facing=other_dir)
    else:
        cx, cy = x + bw // 2, y + bh // 2
        anat_lat = {
            "facing_dir": "left",
            "WH_px": 0.0,
            "HH_px": 0.0,
            "BL_px": 0.0,
            "CD_px": 0.0,
            "CC_proxy_px": 0.0,
            "CBW_px": 0.0,
            "CBC_proxy_px": 0.0,
            "BL_to_WH_ratio": 0.0,
            "HH_to_WH_ratio": 0.0,
            "CD_to_WH_ratio": 0.0,
            "CC_proxy_to_WH_ratio": 0.0,
            "CBW_to_WH_ratio": 0.0,
            "CBC_proxy_to_WH_ratio": 0.0,
            "anat_lines": {
                "WH": ((cx, y), (cx, y + bh)),
                "HH": ((cx, y), (cx, y + bh)),
                "BL": ((x, cy), (x + bw, cy)),
                "CD": ((cx, y), (cx, cy)),
                "CBW": ((cx - 4, y + bh), (cx + 4, y + bh)),
            },
        }

    is_top_down = effective_view_mode == "dorsal"
    is_lateral_profile = bool(
        (not is_top_down)
        and (not is_truncated)
        and (bbox_aspect_ratio >= 1.05)
        and (solidity >= 0.58)
        and (area >= 2500)
    )

    geometric = GeometricFeatures(
        area_px=round(area, 1),
        area_img_frac=round(area / float(img_w * img_h), 5),
        perimeter_px=round(perimeter, 2),
        major_axis_px=round(major_axis_px, 2),
        minor_axis_px=round(minor_axis_px, 2),
        bbox_aspect_ratio=round(bbox_aspect_ratio, 4),
        elongation_ratio=round(elongation_ratio, 4),
        ellipse_axis_ratio=round(ellipse_axis_ratio, 4),
        eccentricity=round(eccentricity, 4),
        compactness=round(compactness, 4),
        solidity=round(solidity, 4),
        oriented_extent=round(oriented_extent, 4),
        norm_perimeter=round(norm_perimeter, 4),
        front_depth_ratio=round(front_depth_ratio, 4),
        mid_depth_ratio=round(mid_depth_ratio, 4),
        rear_depth_ratio=round(rear_depth_ratio, 4),
        chest_to_hip_ratio=round(chest_to_hip_ratio, 4),
        dorsal_curvature_idx=round(dorsal_curvature_idx, 5),
        hu_m1=round(float(hu_log[0]), 4),
        hu_m2=round(float(hu_log[1]), 4),
        hu_m3=round(float(hu_log[2]), 4),
    )

    return {
        "bbox": [int(x), int(y), int(bw), int(bh)],
        "is_truncated": is_truncated,
        "is_lateral_profile": is_lateral_profile,
        "contour_polygon": _extract_contour_polygon(cnt, perimeter),
        "anat_lat": anat_lat,
        "opposite_lat": opposite_lat,
        "anat_dor": anat_dor,
        "geometric": geometric,
    }


def _to_lateral_models(anat_lat: dict, anat_dor: Optional[dict]) -> Tuple[AnatomicalMetricsPx, AnatomicalRatios, AnatomicalLines]:
    px = AnatomicalMetricsPx(
        WH=anat_lat["WH_px"],
        HH=anat_lat["HH_px"],
        BL=anat_lat["BL_px"],
        CD=anat_lat["CD_px"],
        CC_proxy=anat_lat["CC_proxy_px"],
        CBW=anat_lat["CBW_px"],
        CBC_proxy=anat_lat["CBC_proxy_px"],
        CW=anat_dor["CW_px"] if anat_dor else None,
        HW=anat_dor["HW_px"] if anat_dor else None,
    )
    ratios = AnatomicalRatios(
        BL_to_WH=anat_lat["BL_to_WH_ratio"],
        HH_to_WH=anat_lat["HH_to_WH_ratio"],
        CD_to_WH=anat_lat["CD_to_WH_ratio"],
        CC_proxy_to_WH=anat_lat["CC_proxy_to_WH_ratio"],
        CBW_to_WH=anat_lat["CBW_to_WH_ratio"],
        CBC_proxy_to_WH=anat_lat["CBC_proxy_to_WH_ratio"],
        CW_to_HW=anat_dor["CW_to_HW_ratio"] if anat_dor else None,
    )
    raw_lines = anat_lat["anat_lines"]
    lines = AnatomicalLines(
        WH=raw_lines["WH"],
        HH=raw_lines["HH"],
        BL=raw_lines["BL"],
        CD=raw_lines["CD"],
        CBW=raw_lines["CBW"],
    )
    return px, ratios, lines


def _mask_iou(mask_a: np.ndarray, mask_b: np.ndarray) -> float:
    inter = float(np.logical_and(mask_a, mask_b).sum())
    if inter == 0.0:
        return 0.0
    union = float(np.logical_or(mask_a, mask_b).sum())
    return inter / (union + 1e-6)


class MorphoEngine:
    """Singleton inference engine loaded once at FastAPI startup."""

    def __init__(
        self,
        screening_model_path: str,
        seg_backend: str = "maskrcnn",
        yolo_model_path: str = "./models_store/yolov8n-seg.pt",
        max_image_dim: int = 1024,
        dedup_iou_thresh: float = 0.70,
    ):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.max_image_dim = max_image_dim
        self.dedup_iou_thresh = dedup_iou_thresh

        # 1. Load DCNN screening classifier (with graceful fallback if .pt is absent)
        self.screening_model: Optional[nn.Module] = None
        self.screening_arch: Optional[str] = None
        self.screening_classes: List[str] = list(CAT_ORDER)
        self.screening_img_size: int = 224
        self._load_screening_model(Path(screening_model_path))

        self.screening_tfms = transforms.Compose(
            [
                LetterboxResize(self.screening_img_size),
                transforms.ToTensor(),
                transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
            ]
        )

        # 2. Load pluggable instance segmentation model
        if seg_backend == "yolov8n-seg":
            self.segmenter: SegmentationBackend = YOLOv8SegSegmenter(yolo_model_path, self.device)
        else:
            self.segmenter = MaskRCNNSegmenter(self.device)

    def _load_screening_model(self, model_path: Path) -> None:
        if not model_path.exists():
            return
        ckpt = torch.load(model_path, map_location=self.device, weights_only=False)
        arch_name = ckpt.get("arch_name", "DenseNet121")
        classes = ckpt.get("classes", list(CAT_ORDER))
        img_size = int(ckpt.get("img_size", 224))
        model = build_screening_model(arch_name, num_outputs=len(classes)).to(self.device)
        model.load_state_dict(ckpt["state_dict"], strict=True)
        model.eval()

        self.screening_model = model
        self.screening_arch = arch_name
        self.screening_classes = classes
        self.screening_img_size = img_size

    def screen_image(self, image_pil: Image.Image) -> ScreeningResult:
        if self.screening_model is None:
            return ScreeningResult(
                predicted_category="unavailable",
                confidence=0.0,
                probabilities={},
                suitability_status="unavailable",
                message="Model screening DCNN belum dimuat; analisis segmentasi tetap dijalankan.",
                recommendation="Pastikan file best_screening_model.pt tersedia di models_store/.",
            )

        thumb = image_pil.copy()
        thumb.thumbnail((512, 512), Image.Resampling.LANCZOS)
        tensor = self.screening_tfms(thumb).unsqueeze(0).to(self.device)
        with torch.no_grad():
            probs = F.softmax(self.screening_model(tensor), dim=1).squeeze(0).cpu().numpy()

        top_idx = int(np.argmax(probs))
        pred_cat = self.screening_classes[top_idx]
        conf = round(float(probs[top_idx]), 4)
        prob_dict = {cls: round(float(probs[i]), 4) for i, cls in enumerate(self.screening_classes)}

        status, msg, rec = SCREENING_META.get(
            pred_cat,
            ("warning", "Kategori citra tidak dikenali.", "Periksa hasil segmentasi di kanvas."),
        )
        return ScreeningResult(
            predicted_category=pred_cat,
            confidence=conf,
            probabilities=prob_dict,
            suitability_status=status,
            message=msg,
            recommendation=rec,
        )

    def analyze_image(
        self,
        image_bytes: bytes,
        filename: Optional[str] = None,
        view_mode: Literal["lateral", "dorsal", "auto"] = "auto",
        score_thresh: float = 0.55,
        detect_aruco: bool = False,
        aruco_size_cm: float = 20.0,
        aruco_dict: str = "DICT_4X4_50",
    ) -> AnalyzeResponse:
        t0 = time.perf_counter()

        try:
            im_pil = ImageOps.exif_transpose(Image.open(io.BytesIO(image_bytes))).convert("RGB")
        except (UnidentifiedImageError, OSError) as exc:
            raise ValueError("File bukan citra yang valid atau rusak.") from exc

        orig_w, orig_h = im_pil.size
        scale = min(1.0, float(self.max_image_dim) / max(orig_w, orig_h))
        if scale < 1.0:
            im_proc = im_pil.resize((int(orig_w * scale), int(orig_h * scale)), Image.Resampling.LANCZOS)
        else:
            im_proc = im_pil

        pw, ph = im_proc.size
        im_np = np.array(im_proc)
        effective_view: Literal["lateral", "dorsal"] = "dorsal" if view_mode == "dorsal" else "lateral"

        # 1. DCNN Image Suitability Screening
        screening = self.screen_image(im_pil)

        # 2. Optional ArUco Scale Calibration on processed coordinate space
        if detect_aruco:
            calibration = detect_aruco_scale(im_np, aruco_size_cm=aruco_size_cm, dictionary_name=aruco_dict)
        else:
            calibration = CalibrationResult(
                method="none",
                detected=False,
                reference_cm=round(float(aruco_size_cm), 2),
            )

        # 3. Instance Segmentation & Cross-Class Overlap Deduplication
        raw_detections = self.segmenter.predict(im_proc, score_thresh=score_thresh)
        raw_detections.sort(key=lambda d: d.score, reverse=True)

        kept_masks: List[np.ndarray] = []
        instances: List[InstanceResult] = []

        for det in raw_detections:
            cleaned = clean_binary_mask(det.prob_mask, thresh=0.5)
            if cleaned.sum() < 400:
                continue

            if any(_mask_iou(cleaned, prev) >= self.dedup_iou_thresh for prev in kept_masks):
                continue

            extracted = extract_full_morphometrics(
                cleaned,
                img_w=pw,
                img_h=ph,
                effective_view_mode=effective_view,
            )
            if extracted is None:
                continue

            kept_masks.append(cleaned)
            anat_lat = extracted["anat_lat"]
            anat_dor = extracted["anat_dor"]
            anat_px, anat_ratios, anat_lines = _to_lateral_models(anat_lat, anat_dor)

            alt_variant: Optional[AlternateLateralVariant] = None
            if extracted["opposite_lat"] is not None:
                alt_px, alt_ratios, alt_lines = _to_lateral_models(extracted["opposite_lat"], anat_dor)
                alt_variant = AlternateLateralVariant(
                    facing_dir=extracted["opposite_lat"]["facing_dir"],
                    anatomical_px=alt_px,
                    anatomical_ratios=alt_ratios,
                    anatomical_lines=alt_lines,
                )

            dorsal_lines_model: Optional[DorsalLines] = None
            if anat_dor is not None:
                dorsal_lines_model = DorsalLines(
                    CW=anat_dor["dorsal_lines"]["CW"],
                    HW=anat_dor["dorsal_lines"]["HW"],
                )

            instances.append(
                InstanceResult(
                    instance_id=len(instances) + 1,
                    coco_class=det.coco_class,
                    det_confidence=round(det.score, 4),
                    is_truncated=extracted["is_truncated"],
                    is_lateral_profile=extracted["is_lateral_profile"],
                    facing_dir=anat_lat["facing_dir"],
                    bbox=extracted["bbox"],
                    contour_polygon=extracted["contour_polygon"],
                    anatomical_px=anat_px,
                    anatomical_ratios=anat_ratios,
                    anatomical_lines=anat_lines,
                    dorsal_lines=dorsal_lines_model,
                    alternate_lateral=alt_variant,
                    geometric_features=extracted["geometric"],
                )
            )

        elapsed_ms = int(round((time.perf_counter() - t0) * 1000))
        req_id = f"req_{time.strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"

        return AnalyzeResponse(
            request_id=req_id,
            processing_time_ms=elapsed_ms,
            image_meta=ImageMeta(
                width=pw,
                height=ph,
                original_width=orig_w,
                original_height=orig_h,
                view_mode=view_mode,
                effective_view_mode=effective_view,
                filename=filename,
            ),
            screening=screening,
            calibration=calibration,
            instances=instances,
        )
