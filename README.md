# KerbauMorph AI

Aplikasi web deteksi dan ekstraksi fitur morfometrik **Kerbau Rawa** (*Bubalus bubalis carabauesis*) berbasis Deep Convolutional Neural Network (DCNN).

Implementasi full-stack dari penelitian *"Pengembangan Metode Ekstraksi Fitur Morfometrik Kerbau Rawa Menggunakan Deep Convolutional Neural Network"* sesuai spesifikasi di [`prd.md`](./prd.md).

## Struktur Repositori

```text
.
├── prd.md                                         # Product Requirements Document
├── V2_DCNN_Morfometrik_Kerbau_Rawa_Colab.ipynb    # Notebook eksperimen & pelatihan DCNN v2
├── hasil_eksperimen_jurnal_v2/
│   ├── experiment_summary.json                    # Ringkasan metrik eksperimen
│   └── tables/                                    # Tabel hasil evaluasi (.csv)
└── web_app/
    └── backend/                                   # Fase 1: FastAPI + PyTorch + OpenCV
        ├── main.py                                # REST API (/api/v1/health, /api/v1/analyze)
        ├── morpho_engine.py                       # Screening DenseNet121 + Mask R-CNN + ekstraksi anatomis
        ├── aruco_calib.py                         # Kalibrasi skala otomatis ArUco (px -> cm)
        ├── schemas.py                             # Kontrak Pydantic v2
        ├── models_store/best_screening_model.pt   # Bobot model screening DCNN terlatih (DenseNet121)
        ├── requirements.txt
        ├── .env.example
        └── tests/test_api_phase1.py
```

> Dataset citra lapangan mentah (`dataset_kerbau_rawa_curated/`), arsip `.zip`, figur resolusi tinggi, dan virtual environment (`.venv/`) dikecualikan melalui `.gitignore`.

## Menjalankan Backend (Fase 1)

```powershell
cd web_app/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Buka dokumentasi interaktif Swagger di `http://127.0.0.1:8000/docs`.

### Menjalankan Pengujian

```powershell
cd web_app/backend
.\.venv\Scripts\python.exe -m pytest -v tests/test_api_phase1.py
```

## Status Pengembangan

- [x] **Fase 1:** Backend FastAPI, `morpho_engine.py` (DenseNet121 screening + Mask R-CNN + perbaikan heuristik `facing_dir` + prekomputasi arah hadap alternatif), deteksi ArUco, dan suite pengujian.
- [ ] **Fase 2:** Frontend Next.js + Tailwind CSS + `MorphoCanvas` interaktif (kalibrasi 2-klik, drag landmark, balik arah hadap).
- [ ] **Fase 3:** Database riwayat SQLite/SQLAlchemy, halaman `/history`, `/buffalo/[code]`, `/guide`, serta ekspor PDF/CSV.
