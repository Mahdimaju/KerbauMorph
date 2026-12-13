"""Server-side ReportLab PDF generators for measurement reports and printable ArUco markers."""

from __future__ import annotations

import io
import json
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional

import cv2
import numpy as np
from PIL import Image, ImageOps
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm, mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as pdf_canvas
from reportlab.platypus import Table, TableStyle


RAWA_PINE = colors.HexColor("#145C4F")
RIVER_SLATE = colors.HexColor("#284B63")
OCHRE_ACCENT = colors.HexColor("#9A4407")
INK_DARK = colors.HexColor("#111C19")
INK_MUTED = colors.HexColor("#445450")
SURFACE_LIGHT = colors.HexColor("#F3F6F5")
BORDER_SUBTLE = colors.HexColor("#C5D1CD")
SUITABLE_BG = colors.HexColor("#DEF0EC")
WARN_BG = colors.HexColor("#FEF3C7")
DANGER_BG = colors.HexColor("#FEE8E8")
DANGER_FG = colors.HexColor("#9F1D1D")

SUITABILITY_LABELS = {
    "suitable": ("Layak Ukur", SUITABLE_BG, RAWA_PINE),
    "warning": ("Peringatan", WARN_BG, OCHRE_ACCENT),
    "not_recommended": ("Tidak Disarankan", DANGER_BG, DANGER_FG),
    "unavailable": ("Screening Nonaktif", SURFACE_LIGHT, INK_MUTED),
}

CALIB_LABELS = {
    "none": "Tanpa Kalibrasi (px & rasio)",
    "manual_2click": "Kalibrasi 2-Klik Interaktif",
    "aruco": "Deteksi Otomatis ArUco Marker",
}


def _fmt_num(val: Optional[float], decimals: int = 1, suffix: str = "") -> str:
    if val is None:
        return "-"
    return f"{val:.{decimals}f}{suffix}"


def _render_annotated_fallback(original_path: Path, landmarks_json: Optional[str], view_mode: str) -> Optional[Image.Image]:
    if not original_path.exists():
        return None
    im = ImageOps.exif_transpose(Image.open(original_path).convert("RGB"))
    w, h = im.size
    sc = min(1.0, 1024.0 / max(w, h))
    if sc < 1.0:
        im = im.resize((int(w * sc), int(h * sc)), Image.Resampling.LANCZOS)
    if not landmarks_json:
        return im
    try:
        lm = json.loads(landmarks_json)
    except Exception:
        return im

    vis = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    poly = lm.get("contour_polygon")
    if poly and len(poly) >= 3:
        pts = np.array(poly, dtype=np.int32)
        overlay = vis.copy()
        cv2.fillPoly(overlay, [pts], (79, 92, 20))
        vis = cv2.addWeighted(overlay, 0.22, vis, 0.78, 0)
        cv2.polylines(vis, [pts], True, (183, 231, 110), 2, cv2.LINE_AA)

    lines_map = lm.get("dorsal_lines") if view_mode == "dorsal" else lm.get("anatomical_lines")
    bgr_colors = {
        "WH": (53, 225, 255),
        "HH": (128, 222, 74),
        "BL": (255, 255, 255),
        "CD": (28, 159, 255),
        "CBW": (182, 114, 244),
        "CW": (53, 225, 255),
        "HW": (128, 222, 74),
    }
    if isinstance(lines_map, dict):
        for key, seg in lines_map.items():
            if not seg or len(seg) != 2:
                continue
            p1 = (int(round(seg[0][0])), int(round(seg[0][1])))
            p2 = (int(round(seg[1][0])), int(round(seg[1][1])))
            col = bgr_colors.get(key, (255, 255, 255))
            cv2.line(vis, p1, p2, (14, 15, 10), 5, cv2.LINE_AA)
            cv2.arrowedLine(vis, p1, p2, col, 2, tipLength=0.05, line_type=cv2.LINE_AA)
            cv2.arrowedLine(vis, p2, p1, col, 2, tipLength=0.05, line_type=cv2.LINE_AA)
            mx, my = (p1[0] + p2[0]) // 2, (p1[1] + p2[1]) // 2
            cv2.putText(vis, key, (mx + 5, my - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (14, 15, 10), 3, cv2.LINE_AA)
            cv2.putText(vis, key, (mx + 5, my - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, col, 2, cv2.LINE_AA)

    return Image.fromarray(cv2.cvtColor(vis, cv2.COLOR_BGR2RGB))


def _draw_contained_image(
    c: pdf_canvas.Canvas,
    img: Image.Image,
    x: float,
    y: float,
    box_w: float,
    box_h: float,
) -> None:
    iw, ih = img.size
    if iw <= 0 or ih <= 0:
        return
    scale = min(box_w / iw, box_h / ih)
    dw, dh = iw * scale, ih * scale
    dx = x + (box_w - dw) / 2.0
    dy = y + (box_h - dh) / 2.0
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=90)
    buf.seek(0)
    c.drawImage(ImageReader(buf), dx, dy, width=dw, height=dh, mask="auto")


def generate_measurement_pdf(
    record: Dict[str, Any],
    original_img_path: Optional[Path] = None,
    annotated_img_path: Optional[Path] = None,
    logo_path: Optional[Path] = None,
) -> bytes:
    """Build a crisp 1-page A4 morphometric report PDF."""
    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)
    page_w, page_h = A4
    margin = 1.6 * cm
    content_w = page_w - 2 * margin

    # Top brand header bar
    c.setFillColor(SURFACE_LIGHT)
    c.rect(0, page_h - 2.6 * cm, page_w, 2.6 * cm, stroke=0, fill=1)
    c.setStrokeColor(RAWA_PINE)
    c.setLineWidth(1.5)
    c.line(0, page_h - 2.6 * cm, page_w, page_h - 2.6 * cm)

    logo_x = margin
    if logo_path and logo_path.exists():
        c.drawImage(str(logo_path), logo_x, page_h - 2.15 * cm, width=1.45 * cm, height=1.45 * cm, mask="auto")
        title_x = logo_x + 1.75 * cm
    else:
        title_x = margin

    c.setFillColor(INK_DARK)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(title_x, page_h - 1.25 * cm, "KerbauMorph AI")
    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 9)
    c.drawString(title_x, page_h - 1.75 * cm, "Laporan Pengukuran Morfometrik Kerbau Rawa Berbasis DCNN")

    # Right header metadata + status chip
    suit = record.get("suitability_status", "unavailable")
    suit_label, suit_bg, suit_fg = SUITABILITY_LABELS.get(suit, SUITABILITY_LABELS["unavailable"])
    chip_w = 4.2 * cm
    chip_h = 0.62 * cm
    chip_x = page_w - margin - chip_w
    chip_y = page_h - 1.38 * cm
    c.setFillColor(suit_bg)
    c.roundRect(chip_x, chip_y, chip_w, chip_h, 4, stroke=0, fill=1)
    c.setFillColor(suit_fg)
    c.setFont("Helvetica-Bold", 8.5)
    conf_pct = round(float(record.get("screening_confidence") or 0.0) * 100.0, 1)
    c.drawCentredString(chip_x + chip_w / 2.0, chip_y + 0.2 * cm, f"{suit_label} ({conf_pct}%)")

    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 8)
    c.drawRightString(page_w - margin, page_h - 1.85 * cm, f"Sesi #{record.get('id', '-')} | Dicetak: {datetime.now().strftime('%d/%m/%Y %H:%M')}")

    # Metadata box
    y_cursor = page_h - 3.1 * cm
    buffalo = record.get("buffalo") or {}
    view_mode = record.get("view_mode", "lateral")
    view_label = "Tampak Atas (Dorsal)" if view_mode == "dorsal" else "Tampak Samping (Lateral)"
    calib_method = record.get("calibration_method", "none")
    scale_val = record.get("scale_cm_per_px")
    scale_str = f"{scale_val:.4f} cm/px" if scale_val else "Belum terkalibrasi (px)"
    adj_str = "Disesuaikan Manual" if record.get("was_manually_adjusted") else "Otomatis AI"

    meta_rows = [
        [
            "Kode Kerbau",
            buffalo.get("buffalo_code") or "Tanpa Kode",
            "Mode Sudut",
            view_label,
        ],
        [
            "Nama / Usia / Kelamin",
            f"{buffalo.get('name') or '-'} / {buffalo.get('age_group') or '-'} / {buffalo.get('sex') or '-'}",
            "Metode Kalibrasi",
            CALIB_LABELS.get(calib_method, calib_method),
        ],
        [
            "Lokasi Kandang",
            buffalo.get("farm_location") or "-",
            "Faktor Skala / Titik",
            f"{scale_str} ({adj_str})",
        ],
    ]
    meta_table = Table(meta_rows, colWidths=[3.4 * cm, 5.5 * cm, 3.4 * cm, content_w - 12.3 * cm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), SURFACE_LIGHT),
                ("BACKGROUND", (2, 0), (2, -1), SURFACE_LIGHT),
                ("TEXTCOLOR", (0, 0), (-1, -1), INK_DARK),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTNAME", (1, 0), (1, -1), "Helvetica"),
                ("FONTNAME", (3, 0), (3, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_SUBTLE),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    tw, th = meta_table.wrapOn(c, content_w, 4 * cm)
    meta_table.drawOn(c, margin, y_cursor - th)
    y_cursor -= th + 0.55 * cm

    # Images section: Original vs Annotated side-by-side
    img_box_h = 6.2 * cm
    gap = 0.5 * cm
    half_w = (content_w - gap) / 2.0

    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(INK_DARK)
    c.drawString(margin, y_cursor, "Citra Asli")
    c.drawString(margin + half_w + gap, y_cursor, "Visualisasi Garis Anatomis")
    y_cursor -= 0.25 * cm

    # Draw image frame boxes
    for bx in (margin, margin + half_w + gap):
        c.setFillColor(colors.HexColor("#131918"))
        c.setStrokeColor(BORDER_SUBTLE)
        c.setLineWidth(0.75)
        c.rect(bx, y_cursor - img_box_h, half_w, img_box_h, stroke=1, fill=1)

    orig_im = None
    if original_img_path and original_img_path.exists():
        orig_im = ImageOps.exif_transpose(Image.open(original_img_path).convert("RGB"))
        _draw_contained_image(c, orig_im, margin + 2, y_cursor - img_box_h + 2, half_w - 4, img_box_h - 4)
    else:
        c.setFillColor(colors.HexColor("#A7B8B3"))
        c.setFont("Helvetica", 8.5)
        c.drawCentredString(margin + half_w / 2.0, y_cursor - img_box_h / 2.0, "Citra asli tidak dilampirkan")

    ann_im = None
    if annotated_img_path and annotated_img_path.exists():
        ann_im = ImageOps.exif_transpose(Image.open(annotated_img_path).convert("RGB"))
    elif original_img_path and original_img_path.exists():
        metrics_data = record.get("metrics") or {}
        ann_im = _render_annotated_fallback(original_img_path, metrics_data.get("landmarks_json"), view_mode)

    if ann_im is not None:
        _draw_contained_image(
            c, ann_im, margin + half_w + gap + 2, y_cursor - img_box_h + 2, half_w - 4, img_box_h - 4
        )
    else:
        c.setFillColor(colors.HexColor("#A7B8B3"))
        c.setFont("Helvetica", 8.5)
        c.drawCentredString(
            margin + half_w + gap + half_w / 2.0, y_cursor - img_box_h / 2.0, "Visualisasi anotasi tidak tersedia"
        )

    y_cursor -= img_box_h + 0.65 * cm

    # Parameter table
    c.setFont("Helvetica-Bold", 10)
    c.setFillColor(INK_DARK)
    c.drawString(margin, y_cursor, "Hasil Ekstraksi Parameter Morfometrik")
    y_cursor -= 0.3 * cm

    m = record.get("metrics") or {}
    if view_mode == "dorsal":
        param_rows = [
            ["Kode", "Parameter Morfometrik (Tampak Atas)", "Ukuran (px)", "Ukuran (cm)", "Rasio Bebas Skala"],
            ["CW", "Chest Width (Lebar Dada)", _fmt_num(m.get("cw_px"), 1), _fmt_num(m.get("cw_cm"), 1), f"CW/HW = {_fmt_num(m.get('cw_to_hw'), 4)}"],
            ["HW", "Hip Width (Lebar Pinggul)", _fmt_num(m.get("hw_px"), 1), _fmt_num(m.get("hw_cm"), 1), "Basis rasio dorsal"],
        ]
    else:
        param_rows = [
            ["Kode", "Parameter Morfometrik (Tampak Samping)", "Ukuran (px)", "Ukuran (cm)", "Rasio terhadap WH"],
            ["WH", "Withers Height (Tinggi Pundak)", _fmt_num(m.get("wh_px"), 1), _fmt_num(m.get("wh_cm"), 1), "1.0000 (referensi)"],
            ["HH", "Hip Height (Tinggi Pinggul)", _fmt_num(m.get("hh_px"), 1), _fmt_num(m.get("hh_cm"), 1), _fmt_num(m.get("hh_to_wh"), 4)],
            ["BL", "Body Length (Panjang Badan)", _fmt_num(m.get("bl_px"), 1), _fmt_num(m.get("bl_cm"), 1), _fmt_num(m.get("bl_to_wh"), 4)],
            ["CD", "Chest Depth (Kedalaman Dada)", _fmt_num(m.get("cd_px"), 1), _fmt_num(m.get("cd_cm"), 1), _fmt_num(m.get("cd_to_wh"), 4)],
            ["CC_proxy*", "Estimasi Lingkar Dada (Elips Ramanujan 2D)", _fmt_num(m.get("cc_proxy_px"), 1), _fmt_num(m.get("cc_proxy_cm"), 1), _fmt_num(m.get("cc_proxy_to_wh"), 4)],
            ["CBW", "Cannon Bone Width (Lebar Tulang Kering)", _fmt_num(m.get("cbw_px"), 1), _fmt_num(m.get("cbw_cm"), 1), _fmt_num(m.get("cbw_to_wh"), 4)],
            ["CBC_proxy*", "Estimasi Lingkar Tulang Kering (Silinder 2D)", _fmt_num(m.get("cbc_proxy_px"), 1), _fmt_num(m.get("cbc_proxy_cm"), 1), _fmt_num(m.get("cbc_proxy_to_wh"), 4)],
        ]

    p_table = Table(param_rows, colWidths=[2.3 * cm, 7.6 * cm, 2.5 * cm, 2.5 * cm, content_w - 14.9 * cm])
    p_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), RAWA_PINE),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (1, 1), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.4),
                ("ALIGN", (2, 1), (4, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SURFACE_LIGHT]),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_SUBTLE),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    _, pth = p_table.wrapOn(c, content_w, 9 * cm)
    p_table.drawOn(c, margin, y_cursor - pth)
    y_cursor -= pth + 0.5 * cm

    # Geometric summary + Indicative Weight
    bw_est = m.get("estimated_weight_kg")
    geom_text = (
        f"Fitur Geometris Siluet: Solidity = {_fmt_num(m.get('solidity'), 4)} | "
        f"Compactness = {_fmt_num(m.get('compactness'), 4)} | "
        f"Elongation = {_fmt_num(m.get('elongation_ratio'), 4)} | "
        f"Eccentricity = {_fmt_num(m.get('eccentricity'), 4)}"
    )
    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 8.2)
    c.drawString(margin, y_cursor, geom_text)
    y_cursor -= 0.55 * cm

    if bw_est is not None and view_mode == "lateral":
        c.setFillColor(WARN_BG)
        c.setStrokeColor(OCHRE_ACCENT)
        c.setLineWidth(0.8)
        box_h = 1.25 * cm
        c.roundRect(margin, y_cursor - box_h, content_w, box_h, 5, stroke=1, fill=1)
        c.setFillColor(OCHRE_ACCENT)
        c.setFont("Helvetica-Bold", 10)
        c.drawString(margin + 0.35 * cm, y_cursor - 0.52 * cm, f"Estimasi Bobot Badan Indikatif (BW_est): ~{bw_est:.1f} kg")
        c.setFillColor(INK_DARK)
        c.setFont("Helvetica", 7.8)
        c.drawString(
            margin + 0.35 * cm,
            y_cursor - 0.98 * cm,
            "Estimasi Geometri 2D / Indikatif memakai modifikasi rumus Schaeffer (CC_proxy^2 x BL / 10815). Bukan pengganti timbangan digital.",
        )
        y_cursor -= box_h + 0.45 * cm

    if record.get("notes"):
        c.setFillColor(INK_DARK)
        c.setFont("Helvetica-Bold", 8.5)
        c.drawString(margin, y_cursor, "Catatan Lapangan:")
        c.setFont("Helvetica", 8.3)
        c.drawString(margin + 3.0 * cm, y_cursor, str(record["notes"])[:110])
        y_cursor -= 0.5 * cm

    # Mandatory scientific transparency footer
    c.setStrokeColor(BORDER_SUBTLE)
    c.setLineWidth(0.6)
    c.line(margin, 2.0 * cm, page_w - margin, 2.0 * cm)
    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 7.6)
    c.drawString(
        margin,
        1.55 * cm,
        "*Catatan Transparansi Ilmiah: Nilai CC_proxy, CBC_proxy, dan estimasi bobot badan (BW_est) diturunkan dari proyeksi geometri 2D",
    )
    c.drawString(
        margin,
        1.15 * cm,
        "dan bersifat indikatif. Satuan sentimeter bergantung pada akurasi kalibrasi objek acuan dan sudut pemotretan tegak lurus (90 derajat).",
    )

    c.showPage()
    c.save()
    return buf.getvalue()


def generate_aruco_marker_pdf(
    marker_id: int = 0,
    size_cm: float = 20.0,
    dict_name: str = "DICT_4X4_50",
    logo_path: Optional[Path] = None,
) -> bytes:
    """Generate a geometrically exact A4 printable ArUco calibration marker PDF."""
    size_cm = max(5.0, min(19.0 if size_cm > 19.5 else size_cm, 19.0)) if size_cm > 20.0 else max(5.0, size_cm)
    # A4 width is 21.0 cm, so 20.0 cm fits with 0.5 cm margin on each side!
    dict_id = getattr(cv2.aruco, dict_name, cv2.aruco.DICT_4X4_50)
    dictionary = cv2.aruco.getPredefinedDictionary(dict_id)
    marker_px = 1200
    marker_img = cv2.aruco.generateImageMarker(dictionary, int(marker_id), marker_px)
    pil_marker = Image.fromarray(marker_img).convert("RGB")

    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)
    page_w, page_h = A4

    # Header instructions
    if logo_path and logo_path.exists():
        c.drawImage(str(logo_path), 1.5 * cm, page_h - 2.2 * cm, width=1.25 * cm, height=1.25 * cm, mask="auto")
        tx = 3.0 * cm
    else:
        tx = 1.5 * cm

    c.setFillColor(INK_DARK)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(tx, page_h - 1.35 * cm, f"KerbauMorph AI: Papan Kalibrasi ArUco ({size_cm:.0f} x {size_cm:.0f} cm)")
    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 8.8)
    c.drawString(
        tx,
        page_h - 1.85 * cm,
        f"Kamus: {dict_name} | Marker ID: {marker_id} | Cetak pada kertas A4 skala 100% (Actual Size / Tanpa Fit to Page)",
    )

    # Exact physical marker centered horizontally
    side_pt = size_cm * cm
    mx = (page_w - side_pt) / 2.0
    my = (page_h - 2.8 * cm - side_pt) / 2.0 + 1.2 * cm

    img_buf = io.BytesIO()
    pil_marker.save(img_buf, format="PNG")
    img_buf.seek(0)
    c.drawImage(ImageReader(img_buf), mx, my, width=side_pt, height=side_pt)

    # Subtle outer cut ticks around quiet zone
    c.setStrokeColor(INK_MUTED)
    c.setLineWidth(0.5)
    tick = 3 * mm
    for cx, cy, dx, dy in [
        (mx, my, -1, -1),
        (mx + side_pt, my, 1, -1),
        (mx, my + side_pt, -1, 1),
        (mx + side_pt, my + side_pt, 1, 1),
    ]:
        c.line(cx, cy, cx + dx * tick, cy)
        c.line(cx, cy, cx, cy + dy * tick)

    # 5 cm physical verification bar at bottom
    bar_y = 1.5 * cm
    bar_x = (page_w - 5.0 * cm) / 2.0
    c.setStrokeColor(RAWA_PINE)
    c.setLineWidth(1.5)
    c.line(bar_x, bar_y, bar_x + 5.0 * cm, bar_y)
    for i in range(6):
        tx_pos = bar_x + i * cm
        c.line(tx_pos, bar_y - 2 * mm, tx_pos, bar_y + 2 * mm)
    c.setFillColor(INK_DARK)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawCentredString(page_w / 2.0, bar_y - 0.55 * cm, "Bilah Uji Penggaris: Panjang garis ini wajib tepat 5,0 cm setelah dicetak")
    c.setFillColor(INK_MUTED)
    c.setFont("Helvetica", 8)
    c.drawCentredString(
        page_w / 2.0,
        bar_y - 0.98 * cm,
        "Tempelkan pada papan kaku sejajar bidang tubuh kerbau (jarak sama dari kamera) agar konversi px ke cm akurat.",
    )

    c.showPage()
    c.save()
    return buf.getvalue()
