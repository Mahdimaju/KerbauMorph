# KerbauMorph AI

Aplikasi web deteksi dan ekstraksi fitur morfometrik **Kerbau Rawa** (*Bubalus bubalis carabauesis*) berbasis Deep Convolutional Neural Network (DCNN).

Implementasi full-stack (Backend **FastAPI + PyTorch + OpenCV + SQLite** dan Frontend **Next.js + TypeScript + Tailwind CSS + HTML5 Canvas**) dari penelitian *"Pengembangan Metode Ekstraksi Fitur Morfometrik Kerbau Rawa Menggunakan Deep Convolutional Neural Network"* sesuai spesifikasi di [`prd.md`](./prd.md) dan [`design.md`](./design.md).

## Struktur Repositori

```text
.
├── prd.md                                         # Product Requirements Document
├── design.md                                      # Spesifikasi desain, token 3 lapis & aksesibilitas
├── V2_DCNN_Morfometrik_Kerbau_Rawa_Colab.ipynb    # Notebook eksperimen & pelatihan DCNN v2
├── hasil_eksperimen_jurnal_v2/
│   ├── experiment_summary.json                    # Ringkasan metrik eksperimen
│   └── tables/                                    # Tabel hasil evaluasi (.csv)
└── web_app/
    ├── backend/                                   # FastAPI + PyTorch + SQLite + ReportLab PDF
    │   ├── main.py                                # Endpoint /health, /analyze, /measurements, /buffaloes, /guide
    │   ├── morpho_engine.py                       # Screening DenseNet121 + Mask R-CNN + ekstraksi anatomis
    │   ├── aruco_calib.py                         # Kalibrasi skala otomatis ArUco (px -> cm)
    │   ├── database.py                            # ORM SQLAlchemy (buffaloes, measurements, measurement_metrics)
    │   ├── report_pdf.py                          # Generator laporan PDF 1 halaman & PDF ArUco 20x20 cm
    │   ├── schemas.py                             # Kontrak Pydantic v2
    │   ├── models_store/best_screening_model.pt   # Bobot model screening DCNN terlatih (DenseNet121)
    │   ├── assets/                                # Logo resmi untuk header PDF
    │   └── tests/                                 # Pengujian API Fase 1 & Fase 3
    └── frontend/                                  # Next.js App Router + Tailwind + HTML5 MorphoCanvas
        ├── public/brand/                          # Logo resmi KerbauMorph
        └── src/
            ├── app/                               # Rute /, /history, /buffalo/[code], /guide
            ├── components/                        # AppShell, StudioWorkspace, MorphoCanvas, MetricsPanel, dll.
            └── lib/                               # Klien API, tipe TypeScript, matematika morfometrik client-side
```

> Dataset citra lapangan mentah (`dataset_kerbau_rawa_curated/`), arsip `.zip`, figur 300 DPI, `.venv/`, `node_modules/`, `.next/`, dan file basis data lokal (`*.db`) dikecualikan melalui `.gitignore`.

## Cara Menjalankan Lokal

### 1. Backend API (Port `8000`)

```powershell
cd web_app/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Swagger API tersedia di `http://127.0.0.1:8000/docs`.

### 2. Frontend Web (Port `3000`)

```powershell
cd web_app/frontend
npm.cmd install
npm.cmd run dev
```

Buka aplikasi web di `http://127.0.0.1:3000`. (Jika PowerShell mengizinkan skrip `RemoteSigned`, Anda juga dapat memakai `npm run dev`.)

## Pengujian

```powershell
# Backend (Fase 1 & Fase 3)
cd web_app/backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend (TypeScript + Production Build)
cd web_app/frontend
npm.cmd run typecheck
npm.cmd run build
```

## Status Pengembangan

- [x] **Fase 1:** Backend FastAPI, `morpho_engine.py` (DenseNet121 screening + Mask R-CNN + perbaikan heuristik `facing_dir` + prekomputasi arah hadap alternatif), dan deteksi ArUco.
- [x] **Fase 2:** Frontend Studio (`/`), `MorphoCanvas` interaktif (toggle masker/panah, pilih multi-individu, balik arah hadap instan, kalibrasi 2-klik `px -> cm`, drag fine-tuning titik + loupe sentuh + keyboard nudge, reset AI, unduh PNG), dan estimasi bobot indikatif 2D (Schaeffer).
- [x] **Fase 3:** SQLite/SQLAlchemy CRUD, ekspor laporan PDF 1 halaman & CSV, halaman `/history`, `/buffalo/[code]` (grafik tren Recharts), dan `/guide` (panduan foto + unduh PDF ArUco 20 x 20 cm).
