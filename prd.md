# Product Requirements Document (PRD)
## Aplikasi Web Deteksi & Pengukuran Morfometrik Kerbau Rawa Berbasis DCNN (*Opsi B — Custom Full-Stack Web*)

| Atribut | Keterangan |
| :--- | :--- |
| **Nama Produk (Usulan)** | **KerbauMorph AI** — Sistem Web Ekstraksi Fitur & Pengukuran Morfometrik Kerbau Rawa |
| **Versi Dokumen** | `v1.0` |
| **Tanggal** | 13 Desember 2026 |
| **Keterkaitan Riset** | Implementasi web dari penelitian *"Pengembangan Metode Ekstraksi Fitur Morfometrik Kerbau Rawa Menggunakan Deep Convolutional Neural Network"* |
| **Arsitektur Target** | **Opsi B**: Backend Python (`FastAPI` + `PyTorch`) & Frontend Web Kustom (`Next.js` / `React` + `Tailwind CSS` + `HTML5 Canvas`) |
| **Status** | Draft Siap Review & Implementasi |

---

## 1. Ringkasan Eksekutif & Tujuan Produk

Pengukuran morfometrik kerbau rawa (*Bubalus bubalis carabauesis*) di lapangan secara tradisional menggunakan pita ukur dan tongkat ukur yang lambat, rentan *human error*, serta dapat memicu stres pada ternak. Penelitian jurnal yang telah dirancang menggunakan **Deep Convolutional Neural Network (DCNN)** untuk melakukan *screening* kualitas citra, segmentasi instans tubuh kerbau, dan ekstraksi fitur morfometrik anatomis secara otomatis.

**KerbauMorph AI** mentransformasikan *pipeline* eksperimen dari notebook Google Colab (`DCNN_Morfometrik_Kerbau_Rawa_Colab.ipynb`) menjadi **aplikasi web interaktif** yang dapat diakses melalui laptop maupun peramban ponsel di sekitar kandang. Aplikasi ini memungkinkan pengguna mengunggah foto kerbau rawa, melihat visualisasi garis anatomis standar (`WH`, `HH`, `BL`, `CD/CC`, `CBW/CBC`, `CW`, `HW`), melakukan **kalibrasi skala piksel ke sentimeter (cm) secara interaktif (2-klik maupun ArUco marker)**, menyimpan riwayat pengukuran, serta mengekspor laporan siap cetak (PDF/CSV).

### Tujuan Utama (Objectives)
1. **Otomatisasi Non-Kontak**: Mengekstrak ukuran dan rasio morfometrik anatomis kerbau rawa langsung dari citra 2D tanpa menyentuh ternak.
2. **Transparansi & Validasi Visual**: Menampilkan panah anatomis langsung di atas foto asli serta memberi peringatan otomatis apabila foto tidak layak ukur (terhalang pagar, terlalu jauh, atau terpotong).
3. **Konversi Skala Nyata (cm)**: Menyediakan kalibrasi 2-klik interaktif di kanvas web dan deteksi *ArUco marker* agar hasil tidak berhenti di satuan piksel/rasio, melainkan dapat dikonversi ke **sentimeter (cm)** dan estimasi bobot indikatif (**kg**).
4. **Dukungan Akademik & Lapangan**: Menyediakan ekspor CSV untuk pengolahan statistik penelitian/jurnal dan laporan PDF untuk dokumentasi peternak/penyuluh.

---

## 2. Target Pengguna (User Personas)

### Persona A — Peneliti / Mahasiswa / Dosen Peternakan
* **Kebutuhan**: Mendemonstrasikan metode DCNN secara nyata, memverifikasi posisi titik/garis anatomis, mengevaluasi rasio morfometrik banyak sampel, dan mengunduh data tabel `.csv` untuk analisis statistik.
* **Perangkat Utama**: Laptop/Desktop (sering mengunggah foto arsip lapangan yang belum tentu memiliki papan ukur).
* **Fitur Kunci**: Screening kelayakan otomatis, detail 15+ fitur geometris & anatomis, kalibrasi 2-klik manual, koreksi tipis titik landmark, ekspor CSV & laporan PDF.

### Persona B — Peternak Kerbau Rawa / Penyuluh Lapangan
* **Kebutuhan**: Menaksir tinggi, panjang badan, lingkar dada, dan estimasi bobot ternak secara cepat saat berada di kandang kalang rawa tanpa membuat kerbau stres.
* **Perangkat Utama**: Smartphone (browser Chrome/Safari, koneksi internet terbatas/seluler).
* **Fitur Kunci**: Ambil foto langsung dari kamera HP, panduan posisi foto, deteksi otomatis *ArUco marker*, tampilan hasil ringkas dalam cm/kg, dan riwayat per ekor kerbau.

---

## 3. Ruang Lingkup Parameter Morfometrik

Selaras dengan standar morfometrik anatomis kerbau dan *pipeline* notebook Colab v2:

| Mode Sudut Pandang | Kode | Nama Parameter | Sumber Ekstraksi pada Citra 2D | Satuan Output |
| :--- | :---: | :--- | :--- | :--- |
| **Tampak Samping (*Lateral*)** | `WH` | *Withers Height* (Tinggi Pundak/Gumba) | Vertikal puncak pundak ke kuku kaki depan | `px`, `cm`* |
| **Tampak Samping (*Lateral*)** | `HH` | *Hip Height* (Tinggi Pinggul) | Vertikal puncak pinggul ke kuku kaki belakang | `px`, `cm`* |
| **Tampak Samping (*Lateral*)** | `BL` | *Body Length* (Panjang Badan) | Jarak ujung bahu (*point of shoulder*) ke tulang duduk (*pin bone*) | `px`, `cm`* |
| **Tampak Samping (*Lateral*)** | `CD` | *Chest Depth* (Kedalaman Dada) | Vertikal punggung ke dasar dada tepat di belakang kaki depan | `px`, `cm`* |
| **Tampak Samping (*Lateral*)** | `CC_proxy` | Estimasi *Chest Circumference* (Lingkar Dada) | Pendekatan keliling elips Ramanujan dari `CD` (rasio penampang $b/a \approx 0{,}60$) | `px`, `cm`* (indikatif) |
| **Tampak Samping (*Lateral*)** | `CBW` | *Cannon Bone Width* (Lebar Tulang Kering) | Lebar horizontal tulang kaki depan (76%–88% tinggi `WH`) | `px`, `cm`* |
| **Tampak Samping (*Lateral*)** | `CBC_proxy` | Estimasi *Cannon Bone Circumference* | Pendekatan silinder $\pi \times \text{CBW}$ | `px`, `cm`* (indikatif) |
| **Tampak Atas (*Dorsal*)** | `CW` | *Chest Width* (Lebar Dada) | Lebar melintang tegak lurus sumbu tulang belakang (zona anterior) | `px`, `cm`* |
| **Tampak Atas (*Dorsal*)** | `HW` | *Hip Width* (Lebar Pinggul) | Lebar melintang tegak lurus sumbu tulang belakang (zona posterior) | `px`, `cm`* |
| **Semua Mode (Bebas Skala)** | *Rasio* | `BL/WH`, `HH/WH`, `CD/WH`, `CBW/WH`, `CW/HW`, *Solidity*, *Compactness*, *Elongation* | Dihitung langsung tanpa membutuhkan kalibrasi skala | Rasio (tanpa satuan) |
| **Opsional (Jika Terkalibrasi cm)** | `BW_est` | Estimasi Bobot Badan Indikatif | Rumus empiris peternakan berbasis `BL` (cm) & `CC_proxy` (cm) | `kg`* (estimasi) |

> \*Catatan Transparansi Ilmiah: Satuan `cm` dan `kg` hanya aktif ketika pengguna mengaktifkan kalibrasi skala (2-klik atau ArUco). Parameter keliling 3D (`CC_proxy`, `CBC_proxy`) dan estimasi bobot wajib diberi label penjelas **"Estimasi Geometri 2D / Indikatif"** di antarmuka web dan laporan PDF.

---

## 4. Arsitektur Sistem & Tech Stack

```mermaid
flowchart LR
    subgraph Client["Frontend Web (Next.js + React + Tailwind)"]
        UI["Upload / Kamera HP & Mode Sudut Pandang"]
        Canvas["HTML5 Interactive Canvas (Overlay Panah, Pilih Individu, Kalibrasi 2-Klik, Fine-Tune Titik)"]
        Dash["Dashboard Riwayat, Grafik Tren & Ekspor PDF/CSV"]
    end

    subgraph Server["Backend API (Python FastAPI)"]
        API["REST API Endpoints (/api/v1/*)"]
        Engine["Morphometric Inference Engine (morpho_engine.py)"]
        Calib["ArUco Detector (OpenCV) & Scale Converter"]
        Report["PDF & CSV Report Generator"]
    end

    subgraph ML["Model & Artefak PyTorch (dari Colab v2)"]
        M1["Screening DCNN (.pt terbaik: EfficientNet-B0 / ResNet50 / DenseNet121)"]
        M2["Instance Segmentation (Mask R-CNN ResNet50-FPN v2 / Opsi YOLOv8n-Seg)"]
        M3["Anatomical Landmark Extractor (WH, HH, BL, CD, CBW, CW, HW)"]
    end

    subgraph Storage["Penyimpanan Data"]
        DB[("SQLite (MVP) / PostgreSQL (Produksi)")]
        Files["Storage Gambar Asli & Overlay"]
    end

    UI -->|"POST /api/v1/analyze (multipart)"| API
    API --> Engine
    Engine --> M1
    Engine --> M2
    M2 --> M3
    API --> Calib
    Engine -->|"JSON Koordinat, Rasio, Status Kelayakan"| Canvas
    Canvas -->|"POST /api/v1/measurements"| API
    API --> DB
    API --> Files
    Dash <-->|"GET Riwayat & Unduh Laporan"| API
    API --> Report
```

### Pemilihan Tech Stack
* **Frontend**: `Next.js` (App Router, TypeScript), `Tailwind CSS`, `Lucide Icons`, `Recharts` (grafik pertumbuhan), dan `HTML5 Canvas` (atau `Konva.js`) untuk interaksi panah anatomis & garis kalibrasi 2-klik yang mulus di desktop maupun layar sentuh HP.
* **Backend**: `FastAPI` (Python 3.10+), `Uvicorn`, `Pydantic v2`, `PyTorch` + `Torchvision`, `OpenCV` (`opencv-contrib-python` untuk ArUco), `scikit-image`, `NumPy`.
* **Database**: `SQLAlchemy` + `SQLite` untuk MVP/pengembangan lokal (mudah dinaikkan ke `PostgreSQL` / Supabase saat *deployment* produksi tanpa ubah kode ORM).
* **Ekspor Laporan**: `WeasyPrint` atau `ReportLab` (PDF server-side) / `jsPDF` (PDF client-side), `pandas` / `csv` untuk ekspor tabel.
* **Deployment (Fleksibel)**:
  * Frontend: **Vercel** (gratis, cepat, CDN global).
  * Backend ML: **Hugging Face Spaces (Docker CPU/GPU)**, **Railway**, **Render**, atau **VPS kampus**.

---

## 5. Kebutuhan Fungsional (Functional Requirements)

### `FR-01` — Unggah Foto & Akses Kamera
* Pengguna dapat mengunggah citra melalui *drag-and-drop*, *file picker*, atau tombol **"Ambil Foto"** (kamera belakang pada perangkat mobile).
* Format didukung: `.jpg`, `.jpeg`, `.png`, `.webp` (maksimal ukuran file `15 MB`).
* Backend otomatis memperbaiki rotasi gambar menggunakan metadata EXIF (`ImageOps.exif_transpose`) dan melakukan *downscale* proporsional maks sisi panjang `1024 px` saat inferensi agar cepat namun tetap tajam.
* **Acceptance Criteria**: Foto portrait maupun landscape tampil tegak lurus tanpa terpotong; file tidak valid (>15 MB atau bukan gambar) menampilkan pesan galat informatif sebelum dikirim ke server.

### `FR-02` — Pemilihan Mode Sudut Pandang
* Pengguna dapat memilih mode analisis sebelum/sesudah unggah:
  1. **Tampak Samping (*Lateral*)** — mengekstrak `WH`, `HH`, `BL`, `CD`, `CC_proxy`, `CBW`, `CBC_proxy`.
  2. **Tampak Atas (*Dorsal*)** — mengekstrak `CW`, `HW`, dan `CW/HW`.
  3. **Otomatis (*Auto*)** — default memakai mode lateral kecuali pengguna mengubah ke dorsal.
* **Acceptance Criteria**: Perubahan mode memperbarui garis anotasi dan tabel parameter sesuai sudut pandang yang dipilih.

### `FR-03` — Screening Kelayakan Citra Otomatis (DCNN Classifier)
* Sebelum atau bersamaan dengan segmentasi, model DCNN terbaik dari hasil pelatihan Colab (`EfficientNet_B0` / `ResNet50` / `DenseNet121`) memprediksi kategori citra (`clear_small_group`, `herd_wide`, `occluded_fence`, `closeup_partial`) beserta skor probabilitasnya.
* Sistem menampilkan **Badge Status Kualitas Foto**:
  * **Hijau (Layak Ukur)**: `clear_small_group` — pengukuran direkomendasikan.
  * **Kuning (Peringatan)**: `herd_wide` — terdeteksi banyak individu/jarak jauh; pengguna diminta memilih satu individu terdekat.
  * **Merah (Tidak Disarankan)**: `occluded_fence` (terhalang pagar) atau `closeup_partial` (tubuh terpotong) — muncul tips singkat pengambilan ulang foto, namun pengguna tetap dapat mengklik **"Tetap Lanjutkan Analisis"**.
* **Acceptance Criteria**: Status kelayakan dan tingkat kepercayaan (%) tampil di panel hasil setiap kali foto dianalisis.

### `FR-04` — Deteksi Multi-Individu & Seleksi Kerbau di Kanvas
* Jika dalam satu foto `Mask R-CNN` mendeteksi lebih dari 1 ekor kerbau (misalnya induk + pedet), seluruh kontur individu diberi nomor (`#1`, `#2`, `#3`, dst.) dan daftar tab/kartu individu.
* Pengguna dapat mengklik langsung seekor kerbau pada kanvas (atau dari daftar) untuk menjadikan individu tersebut fokus aktif; tabel parameter dan garis anatomis langsung berpindah ke individu terpilih.
* Sistem menandai otomatis apabila individu terpotong tepi gambar (`is_truncated = true`) dengan ikon peringatan.
* **Acceptance Criteria**: Pengguna dapat berpindah antar-individu secara instan tanpa memanggil ulang API backend.

### `FR-05` — Visualisasi Kanvas Interaktif & Koreksi Tipis Titik Landmark (*Fine-Tuning*)
* Kanvas menampilkan foto asli beserta layer yang bisa dihidupkan/dimatikan (*toggle*):
  * Layer Siluet Segmentasi (semi-transparan) & Kontur Luar.
  * Layer Panah Anatomis berwarna kontras (`WH` kuning, `HH` hijau, `BL` putih, `CD` oranye, `CBW` magenta; atau `CW` kuning & `HW` hijau pada mode dorsal).
* **Penyesuaian Manual (*Human-in-the-Loop Fine-Tuning*)**: Pengguna dapat menggeser (*drag*) titik ujung panah `WH`, `HH`, `BL`, `CD`, `CBW` langsung di kanvas jika siluet sedikit meleset akibat lumpur/ekor/bayangan. Angka piksel, rasio, dan cm otomatis terhitung ulang secara *real-time*, disertai indikator status **"Disesuaikan Manual"** agar tetap transparan secara ilmiah.
* **Acceptance Criteria**: Menggeser titik ujung garis memperbarui tabel ukuran secara langsung (<50 ms) dan tersedia tombol **"Reset ke Hasil AI"**.

### `FR-06` — Kalibrasi Skala (`Piksel → Sentimeter`)
Menyediakan 3 mode kalibrasi pada panel kanan:
1. **Tanpa Kalibrasi (Default)**: Menampilkan ukuran dalam `px` dan seluruh **rasio proporsi bebas skala** (`BL/WH`, `HH/WH`, `CD/WH`, `CBW/WH`, `CW/HW`).
2. **Kalibrasi 2-Klik Interaktif (Unggulan Opsi B)**:
   * Pengguna klik tombol **"Aktifkan Penggaris Kalibrasi"**, klik **Titik A** dan **Titik B** pada objek yang diketahui panjangnya di foto (misalnya tiang pagar 100 cm, tongkat ukur, atau papan referensi), lalu masukkan angka panjang sebenarnya (`cm`).
   * Sistem menghitung faktor skala:
     $$\text{scale\_cm\_per\_px} = \frac{L_{\text{aktual (cm)}}}{\sqrt{(x_B - x_A)^2 + (y_B - y_A)^2}}$$
   * Seluruh parameter `WH`, `HH`, `BL`, `CD`, `CC_proxy`, `CBW`, `CBC_proxy`, `CW`, `HW` langsung dikonversi dan tampil dalam **cm**.
3. **Deteksi Otomatis *ArUco Marker***:
   * Pengguna dapat mencentang opsi **"Deteksi ArUco Marker"** dan mengisi panjang sisi marker (default `20 cm`, kamus `DICT_4X4_50`).
   * Backend OpenCV otomatis mendeteksi marker di foto dan mengembalikan `scale_cm_per_px` otomatis.
* **Acceptance Criteria**: Perubahan nilai panjang referensi atau posisi garis kalibrasi langsung memperbarui semua nilai cm di tabel secara konsisten.

### `FR-07` — Estimasi Bobot Badan Indikatif (Opsional)
* Hanya muncul ketika mode **Tampak Samping** aktif **DAN** skala **cm** sudah terkalibrasi.
* Menghitung taksiran bobot badan (kg) menggunakan rumus morfometrik empiris peternakan yang dipilih (misalnya rumus modifikasi Schaeffer berbasis `BL` dan `CC_proxy`), lengkap dengan **label peringatan** bahwa angka tersebut merupakan estimasi indikatif berbasis pendekatan 2D dan bukan pengganti timbangan digital.

### `FR-08` — Simpan Riwayat & Profil Pertumbuhan Kerbau
* Pengguna dapat menyimpan hasil pengukuran dengan metadata: Kode/Nama Kerbau (mis. `KRB-014`), Kategori Usia (`Dewasa` / `Pedet` / `Muda`), Jenis Kelamin (opsional), Lokasi Kandang, Tanggal Ukur, dan Catatan.
* Halaman **Riwayat (`/history`)** menyediakan pencarian, filter tanggal/status kelayakan, pratinjau hasil, dan tombol hapus.
* Halaman **Profil Individu (`/buffalo/[id]`)** menampilkan grafik garis perkembangan `WH`, `BL`, `CC_proxy`, dan `BL/WH` dari beberapa sesi pengukuran berbeda.

### `FR-09` — Ekspor Laporan (PDF, CSV, & PNG)
* **Unduh PNG Anotasi**: Menyimpan gambar dari kanvas lengkap dengan panah `WH/HH/BL/CD/CBW` dan legenda.
* **Unduh Laporan PDF (Per Pengukuran)**: Dokumen 1 halaman rapi berisi foto asli vs foto beranotasi, metadata ternak, metode kalibrasi yang dipakai, tabel lengkap ukuran (`px`, `cm`, rasio), status kelayakan DCNN, serta *timestamp*.
* **Ekspor CSV (Tunggal & Massal)**: File `.csv` terstruktur untuk semua riwayat pengukuran terpilih (siap diimpor ke Excel/SPSS/Python untuk analisis jurnal).

---

## 6. Alur Pengguna (User Flow) & Struktur Halaman

```mermaid
flowchart TD
    A["Buka Web KerbauMorph AI"] --> B["Upload Foto / Ambil dari Kamera HP"]
    B --> C["Pilih Mode: Tampak Samping / Tampak Atas + Opsi ArUco"]
    C --> D["Klik 'Analisis Morfometrik' -> POST /api/v1/analyze"]
    D --> E{"Status Screening DCNN?"}
    E -->|"Layak (Hijau)"| F["Tampilkan Kanvas + Panah Anatomis & Tabel Rasio"]
    E -->|"Peringatan / Oklusi"| G["Tampilkan Banner Peringatan + Opsi Foto Ulang / Lanjut"]
    G --> F
    F --> H{"Lebih dari 1 Kerbau?"}
    H -->|"Ya"| I["Klik Pilih Individu (#1, #2, ...) di Kanvas"]
    H -->|"Tidak"| J["Opsional: Fine-Tune Titik Landmark / Kalibrasi 2-Klik (cm)"]
    I --> J
    J --> K["Simpan ke Riwayat DB / Unduh PDF, PNG, atau CSV"]
```

### Struktur Halaman Antarmuka (4 Rute Utama)
1. **`/` — Studio Pengukuran Morfometrik (Halaman Utama)**
   * **Header Ringkas**: Logo, navigasi (`Studio Ukur`, `Riwayat`, `Panduan Foto`), indikator status server AI (Online + CPU/GPU).
   * **Kolom Kiri (65% layar desktop)**: Area dropzone upload → berubah menjadi **Kanvas Interaktif** lengkap dengan toolbar (Zoom/Pan, Toggle Masker, Toggle Panah, Mode Penggaris 2-Klik, Mode Geser Titik, Reset, Unduh PNG).
   * **Kolom Kanan (35% layar desktop)**:
     * Kartu Status Screening DCNN & Pemilih Individu (`#1`, `#2`, ...).
     * Panel Kalibrasi Skala (`Tanpa Kalibrasi` / `2-Klik` / `ArUco`).
     * Tabel Parameter Anatomis (`WH`, `HH`, `BL`, `CD`, `CC_proxy`, `CBW`, `CBC_proxy` atau `CW`, `HW`) + Tab "Fitur Geometris Lanjutan (15 fitur)".
     * Tombol Aksi: **Simpan ke Riwayat**, **Unduh PDF**, **Ekspor CSV**.
2. **`/history` — Basis Data & Riwayat Pengukuran**
   * Kartu ringkasan statistik (Total Pengukuran, Total Kerbau Terdata, Rata-rata `BL/WH`, Rata-rata `WH` cm).
   * Tabel interaktif dengan filter, pencarian, detail modal, hapus, dan tombol **Ekspor Semua ke CSV**.
3. **`/buffalo/[code]` — Profil & Tren Morfometrik Individu**
   * Riwayat foto & grafik pertumbuhan parameter morfometrik seekor kerbau dari waktu ke waktu.
4. **`/guide` — Panduan Akuisisi Citra & Unduh Marker Kalibrasi**
   * Ilustrasi sudut pengambilan foto ideal (tampak samping 90°, jarak 3–5 m, hindari palang pagar) + tautan unduh **PDF ArUco Marker $20 \times 20\text{ cm}$ siap cetak**.

---

## 7. Spesifikasi Kontrak API Backend (`FastAPI`)

### Daftar Endpoint Utama
| Method | Endpoint | Deskripsi |
| :---: | :--- | :--- |
| `GET` | `/api/v1/health` | Cek status API, perangkat aktif (`cuda`/`cpu`), nama model DCNN & segmentasi yang dimuat. |
| `POST` | `/api/v1/analyze` | Menerima file citra + parameter (`view_mode`, `score_thresh`, `detect_aruco`, `aruco_size_cm`) dan mengembalikan hasil *screening*, daftar individu tersegmentasi, koordinat garis anatomis, dan fitur lengkap. |
| `POST` | `/api/v1/measurements` | Menyimpan hasil pengukuran terpilih (termasuk kalibrasi cm & penyesuaian titik manual) ke database. |
| `GET` | `/api/v1/measurements` | Mengambil daftar riwayat pengukuran (mendukung paginasi, pencarian `q`, dan filter `view_mode`/`buffalo_code`). |
| `GET` | `/api/v1/measurements/{id}` | Mengambil detail lengkap satu sesi pengukuran. |
| `DELETE` | `/api/v1/measurements/{id}` | Menghapus satu sesi pengukuran beserta file gambar terkait. |
| `GET` | `/api/v1/measurements/export` | Ekspor data riwayat dalam format `csv` (`?format=csv`). |
| `GET` | `/api/v1/measurements/{id}/report` | Menghasilkan dan mengunduh laporan pengukuran berformat `PDF`. |

### Contoh Respons JSON `POST /api/v1/analyze`
```json
{
  "request_id": "req_20261213_001",
  "processing_time_ms": 1420,
  "image_meta": {
    "width": 1024,
    "height": 683,
    "view_mode": "lateral"
  },
  "screening": {
    "predicted_category": "clear_small_group",
    "confidence": 0.942,
    "suitability_status": "suitable",
    "message": "Citra layak untuk ekstraksi morfometrik tubuh utuh."
  },
  "calibration": {
    "method": "aruco",
    "detected": true,
    "marker_id": 0,
    "reference_cm": 20.0,
    "scale_cm_per_px": 0.2415
  },
  "instances": [
    {
      "instance_id": 1,
      "det_confidence": 0.968,
      "is_truncated": false,
      "is_lateral_profile": true,
      "facing_dir": "left",
      "bbox": [180, 145, 620, 440],
      "contour_polygon": [[210, 220], [225, 212]],
      "anatomical_px": {
        "WH": 412.0,
        "HH": 404.5,
        "BL": 468.2,
        "CD": 221.0,
        "CC_proxy": 564.1,
        "CBW": 38.0,
        "CBC_proxy": 119.4
      },
      "anatomical_ratios": {
        "BL_to_WH": 1.1364,
        "HH_to_WH": 0.9818,
        "CD_to_WH": 0.5364,
        "CC_proxy_to_WH": 1.3692,
        "CBW_to_WH": 0.0922,
        "CBC_proxy_to_WH": 0.2898
      },
      "anatomical_lines": {
        "WH": [[350, 162], [350, 574]],
        "HH": [[668, 168], [668, 572]],
        "BL": [[292, 275], [755, 228]],
        "CD": [[420, 164], [420, 385]],
        "CBW": [[331, 495], [369, 495]]
      },
      "geometric_features": {
        "elongation_ratio": 1.54,
        "solidity": 0.84,
        "compactness": 0.41,
        "eccentricity": 0.76,
        "dorsal_curvature_idx": 0.0042
      }
    }
  ]
}
```
> Catatan desain: Dengan mengembalikan **`contour_polygon`** dan **`anatomical_lines`** (koordinat mentah) daripada hanya gambar statis *baked-in*, frontend `HTML5 Canvas` dapat menggambar ulang panah secara super tajam (*vector-crisp*), mendukung *toggle layer*, dan memungkinkan fitur *drag-and-drop fine-tuning* tanpa memanggil server ulang.

---

## 8. Skema Basis Data (MVP SQLite → Produksi PostgreSQL)

1. **Tabel `buffaloes`**
   * `id` (PK), `buffalo_code` (UNIQUE, mis. `KRB-001`), `name` (opsional), `age_group` (`calf`/`juvenile`/`adult`), `sex` (`male`/`female`/`unknown`), `farm_location`, `created_at`.
2. **Tabel `measurements`**
   * `id` (PK), `buffalo_id` (FK → `buffaloes.id`, nullable), `captured_at`, `image_path`, `view_mode` (`lateral`/`dorsal`), `screening_category`, `screening_confidence`, `calibration_method` (`none`/`manual_2click`/`aruco`), `scale_cm_per_px` (nullable), `was_manually_adjusted` (boolean), `notes`, `created_at`.
3. **Tabel `measurement_metrics`**
   * `id` (PK), `measurement_id` (FK → `measurements.id`), `instance_index`, `det_confidence`, `wh_px`, `hh_px`, `bl_px`, `cd_px`, `cc_proxy_px`, `cbw_px`, `cbc_proxy_px`, `cw_px`, `hw_px`, `wh_cm`, `hh_cm`, `bl_cm`, `cd_cm`, `cc_proxy_cm`, `cbw_cm`, `cbc_proxy_cm`, `cw_cm`, `hw_cm`, `bl_to_wh`, `hh_to_wh`, `cd_to_wh`, `cbw_to_wh`, `cw_to_hw`, `estimated_weight_kg`, `solidity`, `compactness`, `landmarks_json`.

---

## 9. Kebutuhan Non-Fungsional (NFR)

* **Performa Inferensi**:
  * Pada server **GPU**: `< 2 detik` per foto.
  * Pada server **CPU** (mis. laptop lokal / Hugging Face CPU): target `< 8 detik` dengan `Mask R-CNN ResNet50-FPN v2`, atau `< 1,5 detik` apabila konfigurasi `SEG_BACKEND=yolov8n-seg` diaktifkan di `.env`.
  * Model dimuat **sekali saja saat startup FastAPI** (`lifespan` event), bukan dimuat ulang setiap *request*.
* **Desain Adaptif & Aksesibilitas**:
  * Tata letak responsif untuk layar HP (`>= 360 px`) hingga desktop lebar (`>= 1440 px`).
  * Warna garis anatomis memiliki *outline* gelap agar tetap terbaca jelas di atas tubuh kerbau kelabu maupun latar lumpur/air.
* **Keamanan & Validasi**:
  * Validasi ekstensi dan *magic bytes* file gambar, batas ukuran `15 MB`, batas dimensi gambar, CORS dikonfigurasi ketat ke domain frontend, dan nama file disanitasi menggunakan UUID.
* **Kemandirian Mode Tanpa Model Terlatih (Graceful Fallback)**:
  * Jika file `.pt` *screening* belum dimasukkan oleh pengembang saat tahap awal *coding*, backend tetap dapat berjalan dengan *warning* pada status *screening* sambil tetap menjalankan segmentasi dan ekstraksi anatomis secara penuh.

---

## 10. Integrasi Artefak dari Notebook Google Colab v2

Struktur repositori proyek web yang disarankan (di dalam folder `web_app/`):

```text
DCNN_Morfometrik_Kerbau_Rawa/
├── DCNN_Morfometrik_Kerbau_Rawa_Colab.ipynb   # Notebook eksperimen & training
├── prd.md                                     # Dokumen PRD ini
└── web_app/
    ├── backend/
    │   ├── main.py                            # FastAPI app & routing
    │   ├── morpho_engine.py                   # Kode inferensi & ekstraksi WH/HH/BL/CD/CBW/CW/HW dari Colab v2
    │   ├── aruco_calib.py                     # Deteksi otomatis ArUco marker
    │   ├── models_store/                      # Tempat menaruh file .pt terbaik dari Google Drive hasil Colab
    │   ├── database.py                        # SQLAlchemy models & CRUD
    │   ├── report_pdf.py                      # Generator laporan PDF
    │   └── requirements.txt
    └── frontend/
        ├── src/app/                           # Halaman Next.js (/, /history, /buffalo/[code], /guide)
        ├── src/components/
        │   ├── MorphoCanvas.tsx               # Kanvas interaktif (overlay, 2-klik kalibrasi, drag titik)
        │   ├── MetricsPanel.tsx               # Tabel ukuran px/cm/rasio + toggle kalibrasi
        │   └── ScreeningBadge.tsx             # Status kelayakan foto dari DCNN
        └── package.json
```

---

## 11. Risiko Teknis & Mitigasi

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Distorsi perspektif jika foto diambil miring/serong (bukan 90° samping) | Rasio `BL/WH` dan konversi `cm` menyimpang | Screening DCNN + panduan sudut foto di halaman `/guide` + peringatan jika `is_lateral_profile = false`. |
| Inferensi `Mask R-CNN` terasa lambat di server CPU gratisan | Pengalaman pengguna melambat (5–10 dtk) | Indikator *loading progress* bertahap, resize input maks `1024 px`, serta arsitektur backend *pluggable* agar bisa ditukar ke `YOLOv8n-Seg` bila diperlukan. |
| Titik landmark otomatis sedikit meleset akibat lumpur/ekor/bayangan | Garis `WH`/`BL`/`CD` kurang presisi | Fitur **Fine-Tuning Drag Titik** langsung di `MorphoCanvas` (`FR-05`) agar pengguna bisa mengoreksi dalam 2 detik. |
| Salah interpretasi estimasi `CC_proxy` / `BW_est` sebagai hasil timbang resmi | Klaim ilmiah tidak akurat | Label visual eksplisit **"Pendekatan Geometri 2D"** di UI dan PDF. |

---

## 12. Rencana Tahapan Pengembangan (Milestones)

| Fase | Lingkup Pekerjaan | Output Terukur |
| :--- | :--- | :--- |
| **Fase 1 — Ekstraksi Engine & Backend API** | Memindahkan fungsi inferensi Colab v2 ke `morpho_engine.py`, membuat endpoint `FastAPI` (`/health`, `/analyze`), dan deteksi ArUco. | API dapat diuji via Swagger (`/docs`) dan mengembalikan JSON koordinat `WH/HH/BL/CD/CBW/CW/HW` akurat. |
| **Fase 2 — Frontend Studio & Kanvas Interaktif** | Membangun halaman `/` dengan upload/kamera, `MorphoCanvas` (panah anatomis + pilih individu + kalibrasi 2-klik cm + *drag fine-tune*), dan tabel hasil. | Pengguna dapat mengunggah foto kerbau, melihat panah otomatis, dan mengonversi ukuran ke cm via 2-klik secara *real-time*. |
| **Fase 3 — Database Riwayat & Ekspor Laporan** | Menambahkan SQLite/SQLAlchemy, halaman `/history`, `/buffalo/[code]` (grafik tren), halaman `/guide` (PDF ArUco), serta ekspor PDF & CSV. | Pengukuran tersimpan permanen dan laporan PDF/CSV dapat diunduh dengan benar. |
| **Fase 4 — Integrasi Bobot Colab, Pengujian, & Deployment** | Memasang file `.pt` terbaik hasil *training* Google Colab, uji end-to-end dengan foto lapangan asli (desktop & HP), dan *deploy* online (Vercel + Hugging Face/VPS). | Aplikasi web live dapat diakses melalui URL publik untuk demo dosen & lampiran jurnal. |

---

## 13. Kriteria Keberhasilan (Success Metrics)
1. **Fungsionalitas Penuh**: 100% fitur inti (`FR-01` s.d. `FR-09`) berjalan tanpa galat pada foto sampel dataset Kerbau Rawa (`clear_small_group`, `herd_wide`, `occluded_fence`, dan tampak atas `Gambar 244.jpg`).
2. **Konsistensi Numerik**: Nilai fitur yang dihasilkan backend web identik (toleransi `< 0,1%`) dengan nilai yang dihasilkan notebook Google Colab v2 pada foto yang sama.
3. **Kemudahan Kalibrasi**: Pengguna baru dapat menyelesaikan kalibrasi 2-klik dan mengunduh laporan PDF dalam waktu `< 60 detik`.
