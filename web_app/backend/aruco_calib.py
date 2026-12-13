"""Automatic ArUco marker detection and pixel-to-centimeter scale calibration."""

from typing import Optional
import cv2
import numpy as np

from schemas import CalibrationResult


ARUCO_DICT_MAP = {
    "DICT_4X4_50": cv2.aruco.DICT_4X4_50,
    "DICT_4X4_100": cv2.aruco.DICT_4X4_100,
    "DICT_5X5_50": cv2.aruco.DICT_5X5_50,
    "DICT_6X6_50": cv2.aruco.DICT_6X6_50,
    "DICT_ARUCO_ORIGINAL": cv2.aruco.DICT_ARUCO_ORIGINAL,
}


def _detect_with_dict(gray: np.ndarray, dict_id: int):
    dictionary = cv2.aruco.getPredefinedDictionary(dict_id)
    if hasattr(cv2.aruco, "ArucoDetector"):
        params = cv2.aruco.DetectorParameters()
        detector = cv2.aruco.ArucoDetector(dictionary, params)
        corners, ids, _ = detector.detectMarkers(gray)
    else:
        params = cv2.aruco.DetectorParameters_create()
        corners, ids, _ = cv2.aruco.detectMarkers(gray, dictionary, parameters=params)
    return corners, ids


def detect_aruco_scale(
    image_rgb: np.ndarray,
    aruco_size_cm: float = 20.0,
    dictionary_name: str = "DICT_4X4_50",
) -> CalibrationResult:
    """Detect ArUco markers on an RGB image and compute cm/px scale factor.

    Uses the largest detected marker (mean of 4 side lengths in px) to avoid
    noisy micro-false-positives and returns marker corner coordinates for UI overlay.
    """
    if aruco_size_cm <= 0:
        raise ValueError("aruco_size_cm must be greater than 0.")

    gray = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2GRAY)

    # Try requested dictionary first; fall back to DICT_4X4_50 if unknown.
    if dictionary_name not in ARUCO_DICT_MAP:
        dictionary_name = "DICT_4X4_50"

    corners, ids = _detect_with_dict(gray, ARUCO_DICT_MAP[dictionary_name])

    # Mild contrast enhancement retry if raw grayscale didn't find any marker
    if ids is None or len(ids) == 0:
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(gray)
        corners, ids = _detect_with_dict(enhanced, ARUCO_DICT_MAP[dictionary_name])

    if ids is None or len(ids) == 0:
        return CalibrationResult(
            method="aruco",
            detected=False,
            marker_id=None,
            reference_cm=round(float(aruco_size_cm), 2),
            marker_px_size=None,
            scale_cm_per_px=None,
            marker_corners=None,
            dictionary_used=dictionary_name,
        )

    best_idx = 0
    best_side_px = -1.0
    best_pts: Optional[np.ndarray] = None

    for idx in range(len(ids)):
        pts = corners[idx].reshape(4, 2)
        side_lengths = [
            float(np.linalg.norm(pts[i] - pts[(i + 1) % 4]))
            for i in range(4)
        ]
        mean_side = float(np.mean(side_lengths))
        if mean_side > best_side_px:
            best_side_px = mean_side
            best_idx = idx
            best_pts = pts

    if best_side_px <= 1.0 or best_pts is None:
        return CalibrationResult(
            method="aruco",
            detected=False,
            reference_cm=round(float(aruco_size_cm), 2),
            dictionary_used=dictionary_name,
        )

    flat_ids = np.asarray(ids).reshape(-1)
    scale_cm_per_px = float(aruco_size_cm) / best_side_px
    return CalibrationResult(
        method="aruco",
        detected=True,
        marker_id=int(flat_ids[best_idx]),
        reference_cm=round(float(aruco_size_cm), 2),
        marker_px_size=round(best_side_px, 2),
        scale_cm_per_px=round(scale_cm_per_px, 6),
        marker_corners=[[round(float(x), 1), round(float(y), 1)] for x, y in best_pts],
        dictionary_used=dictionary_name,
    )
