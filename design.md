# Design Specification (`design.md`)
## KerbauMorph AI: Sistem Web Pengukuran Morfometrik Kerbau Rawa

Dokumen ini menetapkan identitas visual, sistem token 3 lapis, tata letak responsif, interaksi kanvas HTML5, standar aksesibilitas, dan panduan bahasa antarmuka untuk pengembangan Frontend **KerbauMorph AI** (Fase 2 dan Fase 3) di atas backend FastAPI Fase 1.

---

## 1. Arah Desain, Design Read, dan Dial

> **Design Read:** Reading this as: Scientific morphometric measurement studio and livestock field workspace for animal-science researchers and swamp-buffalo farmers, in a daylight precision-instrument style with a dark optical canvas stage, dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.

**Dial yang ditetapkan:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

| Dial | Nilai | Alasan Operasional (R-31) |
| :--- | :---: | :--- |
| **ENERGY** | `2` (Balanced) | Memberi kehadiran instrumen ilmiah yang tegas dan terpercaya tanpa ornamen berlebihan yang melelahkan mata saat mengukur puluhan foto. |
| **RHYTHM** | `2` (Consistent with intentional breaks) | Studio utama (`/`) menggunakan komposisi asimetris 65/35 berpusat pada kanvas, sedangkan `/history`, `/buffalo/[code]`, dan `/guide` memiliki struktur sesuai tugas masing-masing agar halaman tidak monoton. |
| **MOTION** | `1` (Functional micro-feedback) | Transisi cepat (`120-180ms ease-out`) hanya merespons aksi pengguna (toggle layer, drag titik landmark, perpindahan tahap inferensi ~4 detik). Tidak ada animasi loop, pulse tak berujung, atau efek floating dekoratif. |

### Lima Tuas Karakter Visual (Liveliness Levers)
1. **Satu titik fokus per layar:** Di `/`, foto kerbau dan panah anatomis pada `MorphoCanvas` mendominasi ruang; di `/history`, tabel riwayat yang dapat difilter menjadi fokus utama; di `/buffalo/[code]`, grafik tren pertumbuhan antar sesi; di `/guide`, panduan visual sudut pemotretan dan tombol unduh marker ArUco.
2. **Kontras hierarki terukur:** Pembedaan ukuran huruf, ketebalan, serta kontras permukaan terang (kontrol & angka) vs panggung optik gelap `#131918` (khusus area foto kanvas).
3. **Whitespace sebagai struktur:** Jarak antar kelompok kontrol (mis. blok Screening vs blok Kalibrasi vs tabel Parameter) memisahkan keputusan kerja tanpa menumpuk banyak kotak berbayangan.
4. **Satu aksen terarah:** Warna **Ochre Kalibrasi** (`#9A4407` pada terang, `#D97706` / `#38BDF8` di kanvas) hanya dipakai pada titik aksi kritis (aktivasi penggaris kalibrasi, handle titik aktif, dan peringatan kualitas), bukan disebar ke semua ikon dan garis.
5. **Motif identitas produk:** Garis skala ukur halus (*tick scale*) pada bilah kalibrasi kanvas dan tanda sudut bidik (*viewfinder corner ticks*) pada area unggah foto. Motif ini merujuk langsung pada tongkat ukur peternakan dan retikel optik, bukan grid latar dekoratif di seluruh halaman.

### Keputusan Tema (R-21): Daylight Instrument + Dark Optical Canvas Stage
Antarmuka utama menggunakan **tema terang mineral sejuk (`#F3F6F5` dan `#FFFFFF`)** karena Persona B (peternak dan penyuluh lapangan) memakai ponsel di luar ruangan bawah cahaya matahari kandang kalang rawa, di mana tema gelap penuh sulit terbaca akibat silau layar. Sebaliknya, **hanya area panggung `MorphoCanvas`** menggunakan latar gelap `#131918` seperti *optical lightbox* agar siluet kerbau kelabu dan garis vektor anatomis tetap kontras tanpa memantulkan cahaya putih di sekeliling foto.

### Keputusan Aset & Logo (R-23, Disetujui Pemilik)
Logo resmi **KerbauMorph** (kepala kerbau split teal pinus dan jejaring geometris cyan-ochre + wordmark `KERBAU MORPH`) telah disediakan dan disetujui pemilik.
* Header & Favicon: menggunakan emblem kepala kerbau berlatar transparan (`/brand/logo-mark.png`) berdampingan dengan teks wordmark `KerbauMorph` agar tetap tajam pada ukuran `32-36px`.
* Laporan PDF & Halaman Panduan: menggunakan versi lengkap (`/brand/logo-full.png`).

---

## 2. Arsitektur Design Token (3 Lapis)

Semua gaya di frontend wajib memakai CSS custom properties dan pemetaan Tailwind dari token di bawah ini. Tidak boleh ada nilai hex mentah tersebar di komponen.

### Lapis 1: Primitive Tokens (Nilai Mentah)
Palet dibatasi pada **2 warna inti + 1 aksen** di luar warna netral (R-29):
* **Netral Mineral & Optik:** `#FFFFFF`, `#F3F6F5`, `#E8EEEC`, `#C5D1CD`, `#647570`, `#445450`, `#111C19`, `#131918`, `#0A0F0E`, `#EDF2F0`, `#A7B8B3`
* **Inti 1 (Rawa Pine, identitas utama):** `#DEF0EC` (100), `#145C4F` (700), `#0E443A` (800)
* **Inti 2 (River Slate, analitik & mode dorsal):** `#E3EDF4` (100), `#284B63` (700)
* **Aksen Tunggal (Calibration Ochre, kalibrasi & peringatan):** `#FEF3C7` (100), `#D97706` (500), `#9A4407` (700), `#8A3F06` (800)
* **Status Destruktif / Tidak Disarankan (fungsional):** `#FEE8E8` (100), `#9F1D1D` (700)

Alasan palet (R-31): Hijau pinus rawa dan biru slate sungai merepresentasikan ekosistem kalang rawa tempat kerbau rawa hidup sambil memberi kontras tinggi di layar ponsel luar ruangan; ochre hangat membedakan alat kalibrasi dan status peringatan secara langsung tanpa memakai gradien biru-ungu generik (R-01).

### Lapis 2 & 3: Semantic dan Component Tokens (`globals.css`)

```css
:root {
  /* === PRIMITIVES === */
  --km-neutral-0: #FFFFFF;
  --km-neutral-50: #F3F6F5;
  --km-neutral-100: #E8EEEC;
  --km-neutral-200: #C5D1CD;
  --km-neutral-500: #647570;
  --km-neutral-700: #445450;
  --km-neutral-900: #111C19;
  --km-stage-950: #131918;
  --km-halo-950: #0A0F0E;
  --km-stage-text: #EDF2F0;
  --km-stage-muted: #A7B8B3;

  --km-rawa-100: #DEF0EC;
  --km-rawa-700: #145C4F;
  --km-rawa-800: #0E443A;

  --km-slate-100: #E3EDF4;
  --km-slate-700: #284B63;

  --km-ochre-100: #FEF3C7;
  --km-ochre-500: #D97706;
  --km-ochre-700: #9A4407;
  --km-ochre-800: #8A3F06;

  --km-danger-100: #FEE8E8;
  --km-danger-700: #9F1D1D;

  /* === SEMANTIC === */
  --bg-page: var(--km-neutral-50);
  --bg-surface: var(--km-neutral-0);
  --bg-subtle: var(--km-neutral-100);
  --bg-canvas-stage: var(--km-stage-950);

  --text-primary: var(--km-neutral-900);
  --text-secondary: var(--km-neutral-700);
  --text-on-brand: var(--km-neutral-0);
  --text-on-stage: var(--km-stage-text);
  --text-on-stage-muted: var(--km-stage-muted);

  --border-subtle: var(--km-neutral-200);
  --border-control: var(--km-neutral-500);

  --brand-primary: var(--km-rawa-700);
  --brand-primary-hover: var(--km-rawa-800);
  --brand-primary-tint: var(--km-rawa-100);

  --brand-secondary: var(--km-slate-700);
  --brand-secondary-tint: var(--km-slate-100);

  --accent-calib: var(--km-ochre-700);
  --accent-calib-tint: var(--km-ochre-100);

  --status-suitable-bg: var(--km-rawa-100);
  --status-suitable-fg: var(--km-rawa-700);
  --status-warning-bg: var(--km-ochre-100);
  --status-warning-fg: var(--km-ochre-800);
  --status-danger-bg: var(--km-danger-100);
  --status-danger-fg: var(--km-danger-700);

  --focus-ring-light: var(--km-rawa-700);
  --focus-ring-dark: #38BDF8;

  /* === CANVAS ANATOMICAL VECTORS (selalu dipasangkan outline halo #0A0F0E) === */
  --vec-halo: var(--km-halo-950);
  --vec-wh: #FFE135;
  --vec-hh: #4ADE80;
  --vec-bl: #FFFFFF;
  --vec-cd: #FF9F1C;
  --vec-cbw: #F472B6;
  --vec-cw: #FFE135;
  --vec-hw: #4ADE80;
  --vec-contour: #6EE7B7;
  --vec-mask-fill: rgba(20, 92, 79, 0.22);
  --vec-ruler: #38BDF8;

  /* === RADIUS & ELEVATION (R-11, R-12) === */
  --radius-sm: 4px;   /* badge status, tag kode individu */
  --radius-md: 8px;   /* input, tombol, sel kontrol */
  --radius-lg: 12px;  /* panel utama, modal, kotak kanvas */
  --shadow-none: none;
  --shadow-popover: 0 6px 20px rgba(17, 28, 25, 0.14); /* hanya untuk modal dan dropdown melayang */

  /* === SPACING SCALE === */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;

  /* === COMPONENT TOKENS === */
  --header-height: 56px;
  --mobile-nav-height: 64px;
  --btn-primary-bg: var(--brand-primary);
  --btn-primary-bg-hover: var(--brand-primary-hover);
  --btn-primary-fg: var(--text-on-brand);
  --input-bg: var(--bg-surface);
  --input-border: var(--border-control);
  --panel-bg: var(--bg-surface);
  --panel-border: var(--border-subtle);
}
```

Catatan disiplin efek visual (R-10, R-11, R-12, R-13):
* **Border radius berjenjang (R-11):** Badge memakai `4px`, tombol & input memakai `8px`, panel utama memakai `12px`. Tidak membuat semua elemen berbentuk pil penuh.
* **Bayangan selektif (R-12):** Panel duduk rata di atas dasar `#F3F6F5` dengan garis batas `1px solid var(--border-subtle)`. Hanya dialog modal, menu mobile sheet, dan tooltip floating yang memakai `--shadow-popover` untuk menandakan lapisan mengambang di atas halaman.
* **Glassmorphism & glow (R-10, R-13):** Nol blur pada navbar/panel/kartu (hanya opsi `backdrop-filter: blur(6px)` pada satu bilah status mengambang kecil di pojok foto kanvas bila dibutuhkan). Nol glow dekoratif di seluruh UI.

### Verifikasi Kontras WCAG AA (R-25, dihitung dengan `contrast-check.py`)

| Pasangan Elemen | Foreground | Background | Rasio | Status WCAG AA |
| :--- | :---: | :---: | :---: | :--- |
| Teks utama di latar halaman | `#111C19` | `#F3F6F5` | `16.04:1` | Lulus teks normal (4.5:1) |
| Teks utama di panel putih | `#111C19` | `#FFFFFF` | `17.44:1` | Lulus teks normal (4.5:1) |
| Teks sekunder di panel putih | `#445450` | `#FFFFFF` | `7.99:1` | Lulus teks normal (4.5:1) |
| Teks sekunder di latar mineral | `#445450` | `#F3F6F5` | `7.34:1` | Lulus teks normal (4.5:1) |
| Teks sekunder di kotak input/strip | `#445450` | `#E8EEEC` | `6.80:1` | Lulus teks normal (4.5:1) |
| Tombol utama Rawa Pine | `#FFFFFF` | `#145C4F` | `7.85:1` | Lulus teks normal (4.5:1) |
| Tombol utama Rawa hover | `#FFFFFF` | `#0E443A` | `11.01:1` | Lulus teks normal (4.5:1) |
| Status Layak Ukur (`suitable`) | `#145C4F` | `#DEF0EC` | `6.65:1` | Lulus teks normal (4.5:1) |
| Tombol sekunder River Slate | `#FFFFFF` | `#284B63` | `9.22:1` | Lulus teks normal (4.5:1) |
| Badge Dorsal (`River Slate`) | `#284B63` | `#E3EDF4` | `7.77:1` | Lulus teks normal (4.5:1) |
| Tombol Kalibrasi Ochre aktif | `#FFFFFF` | `#9A4407` | `6.55:1` | Lulus teks normal (4.5:1) |
| Banner Peringatan (`herd_wide`) | `#8A3F06` | `#FEF3C7` | `6.75:1` | Lulus teks normal (4.5:1) |
| Banner Tidak Disarankan / Galat | `#9F1D1D` | `#FEE8E8` | `6.72:1` | Lulus teks normal (4.5:1) |
| Batas input/kontrol (non-teks 3:1) | `#647570` | `#F3F6F5` | `4.47:1` | Lulus non-teks (3.0:1) |
| Focus ring pada layar terang | `#145C4F` | `#F3F6F5` | `7.22:1` | Lulus non-teks (3.0:1) |
| Focus ring pada kanvas gelap | `#38BDF8` | `#131918` | `8.31:1` | Lulus non-teks (3.0:1) |
| Teks toolbar kanvas gelap | `#EDF2F0` | `#131918` | `15.73:1` | Lulus teks normal (4.5:1) |
| Label sekunder kanvas gelap | `#A7B8B3` | `#131918` | `8.60:1` | Lulus teks normal (4.5:1) |
| Panah `WH`/`CW` di atas halo `#0A0F0E` | `#FFE135` | `#0A0F0E` | `14.78:1` | Lulus teks normal (4.5:1) |
| Panah `HH`/`HW` di atas halo `#0A0F0E` | `#4ADE80` | `#0A0F0E` | `11.08:1` | Lulus teks normal (4.5:1) |
| Panah `BL` di atas halo `#0A0F0E` | `#FFFFFF` | `#0A0F0E` | `19.31:1` | Lulus teks normal (4.5:1) |
| Panah `CD` di atas halo `#0A0F0E` | `#FF9F1C` | `#0A0F0E` | `9.40:1` | Lulus teks normal (4.5:1) |
| Panah `CBW` di atas halo `#0A0F0E` | `#F472B6` | `#0A0F0E` | `7.29:1` | Lulus teks normal (4.5:1) |
| Garis kalibrasi 2-klik di atas halo | `#38BDF8` | `#0A0F0E` | `9.01:1` | Lulus teks normal (4.5:1) |

---

## 3. Tipografi dan Ikonografi

### Pasangan Huruf (R-06)
Dimuat melalui `next/font/google` dengan `display: "swap"` agar tidak menghambat render awal (R-40):
1. **`Plus Jakarta Sans` (Heading & Navigasi, bobot 600 dan 700):** Huruf geometris-humanis dengan bukaan karakter lebar yang mudah dibaca dalam bahasa Indonesia pada layar ponsel di luar ruangan, tanpa memakai default umum seperti Inter atau Space Grotesk.
2. **`IBM Plex Sans` (Teks Tubuh, Label Form, & Tabel, bobot 400, 500, 600):** Dirancang untuk keterbacaan teknis dan ilmiah; membedakan karakter `I`, `l`, `1`, `0`, `O` secara tegas pada kode ternak (`KRB-014`) dan parameter anatomis (`WH`, `BL`, `CD`).
3. **`IBM Plex Mono` (Angka Pengukuran & Rasio Tabular saja, bobot 400 dan 500):** Hanya dipakai pada sel angka (`124,5 cm`, `1,1364`, `0,2415 cm/px`) bersama `font-variant-numeric: tabular-nums` agar desimal sejajar vertikal. Dilarang digunakan untuk judul besar atau gaya terminal dekoratif.

### Skala Tipografi Fluida (`clamp()`)
Tidak ada ukuran huruf besar tetap dalam `px` sehingga teks selalu menyesuaikan lebar layar dan lolos zoom 200% (WCAG 1.4.4).

| Peran | Font | Ukuran | Line Height | Catatan |
| :--- | :--- | :--- | :---: | :--- |
| Judul Halaman (`h1`) | Plus Jakarta Sans 700 | `clamp(1.25rem, 1.1rem + 0.8vw, 1.625rem)` | `1.25` | Maksimal satu `h1` per halaman; sentence case |
| Judul Bagian (`h2`) | Plus Jakarta Sans 600 | `clamp(1.0625rem, 1rem + 0.35vw, 1.25rem)` | `1.3` | Tanpa huruf kapital semua atau tracking lebar |
| Subjudul Panel (`h3`) | Plus Jakarta Sans 600 | `0.9375rem` (15px) | `1.35` | Digunakan pada kepala blok inspektor |
| Teks Tubuh & Kontrol | IBM Plex Sans 400/500 | `0.9375rem` (15px) | `1.5` | Panjang baris prosa dibatasi maks `72ch` |
| Label Form & Metadata | IBM Plex Sans 500 | `0.8125rem` (13px) | `1.4` | Sentence case; tidak pernah di bawah `12px` |
| Sel Angka & Rasio | IBM Plex Mono 500 | `0.875rem` (14px) | `1.35` | `font-variant-numeric: tabular-nums` |

### Ikonografi (R-04)
Menggunakan **`@phosphor-icons/react`** (`weight="regular"` saat istirahat, `weight="bold"` saat aktif) alih-alih default Lucide agar tampilan konsisten dengan karakter instrumen optik teknis.
* Setiap ikon wajib memiliki fungsi kontrol nyata (kamera, unggah berkas, penggaris kalibrasi, balik arah hadap horizontal, mata toggle layer, reset, unduh PNG/PDF/CSV, tanda peringatan).
* Dilarang keras memakai ikon AI generik (sparkle, bintang ajaib, robot, petir) atau emoji dekoratif di judul, tombol, maupun badge.
* Semua tombol ikon saja wajib membawa `aria-label` berbahasa Indonesia dan atribut `aria-hidden="true"` pada SVG-nya (R-39).

---

## 4. Sistem Tata Letak & Reflow Responsif (3 State Kontinu)

Breakpoint ditetapkan berdasarkan titik patah konten (bukan daftar merek ponsel) dengan **3 state penuh** agar layar tablet dan laptop kecil tidak menjadi tumpukan ponsel yang melar atau grid desktop yang sempit:

| State Lebar | Rentang | Navigasi | Tata Letak Studio (`/`) | Skala Padding |
| :--- | :--- | :--- | :--- | :--- |
| **Compact (Ponsel)** | `< 640px` | Header tipis `52px` (logo + indikator status API) + **Bottom Navigation Bar** tetap `64px` (3 destinasi utama + padding bawah `calc(64px + env(safe-area-inset-bottom))` agar konten tidak pernah tertutup) | Satu kolom vertikal: (1) Pilih mode & tombol Kamera/Unggah besar `48px`, (2) `MorphoCanvas` penuh lebar dengan toolbar scroll-aman/wrap, (3) Status screening + pemilih individu, (4) Kalibrasi & tabel parameter | Padding halaman `12px`, gap `12px` |
| **Medium (Tablet / Laptop Kecil)** | `640px - 1099px` | Top bar `56px` berisi logo, 3 tautan navigasi ringkas, dan indikator status API | Kanvas penuh lebar di atas (`min-height: 460px`, `max-height: 62dvh`) diikuti **grid 2 kolom seimbang** di bawah: kolom kiri (Screening, Pemilih Individu, Kalibrasi) dan kolom kanan (Tabel Anatomis, Bobot Indikatif, Aksi Simpan/Ekspor) | Padding halaman `16px - 20px`, gap `16px` |
| **Wide (Desktop)** | `>= 1100px` | Top bar `56px` melebar maks `1480px` | **Split asimetris 65% / 35%** (`minmax(0, 1.85fr) minmax(340px, 1fr)`): kiri adalah panggung `MorphoCanvas` (sticky di viewport `calc(100dvh - 88px)`), kanan adalah panel inspektor yang dapat digulir mandiri | Padding halaman `24px`, gap `20px` |

Aturan ketahanan tata letak (R-03, R-40):
* Semua anak grid dan flex memakai `min-width: 0` sehingga nama file panjang atau tabel rasio tidak pernah memicu scroll horizontal.
* Seluruh tombol, tab, chip individu, dan kontrol toolbar memenuhi ukuran sentuh minimal **`44 x 44 px`** dengan jarak minimal **`8px`** antar target.
* Tidak menggunakan `100vh` tetap pada seksi; gunakan `auto` atau `dvh` agar browser bar ponsel tidak memotong tombol aksi.
* Tidak ada interaksi yang hanya berjalan saat `:hover`; semua tooltip/opsi tersedia melalui ketuk (*tap*) atau klik.

---

## 5. Cetak Biru 4 Halaman Utama

### Penanganan Navigasi Bertahap (R-24)
Pada **Fase 2**, hanya rute `/` yang penuh terhubung ke backend analisis, sedangkan `/history`, `/buffalo/[code]`, dan `/guide` dibangun di **Fase 3**. Untuk mematuhi R-24 (tidak ada tautan mati di navbar), pada Fase 2 tautan `Riwayat` dan `Panduan Foto` mengarah ke halaman placeholder jujur bertanda *"Tahap 3: Segera hadir"* dengan tombol kembali ke Studio, atau halaman `/guide` statis dibangun lebih awal bila diperlukan. Saat Fase 3 selesai, keempat rute beroperasi penuh.

---

### Halaman 1: `/` (Studio Pengukuran Morfometrik)

**Tugas utama pengguna:** Mengunggah atau memotret kerbau, memeriksa kelayakan foto, memilih individu, mengoreksi arah hadap atau titik landmark bila perlu, mengkalibrasi ke `cm`, lalu menyimpan atau mengekspor hasil.

#### Wireframe Desktop (`>= 1100px`)
```text
+----------------------------------------------------------------------------------+
| [LOGO] KerbauMorph     Studio Ukur*   Riwayat   Panduan Foto    [●] API CPU Aktif |
+----------------------------------------------------------------------------------+
|                                                    |                             |
|  TOOLBAR KANVAS (di atas panggung gelap #131918)   |  STATUS SCREENING DCNN      |
|  [Masker] [Panah] [Balik Kiri<->Kanan]             |  [Layak Ukur] 98,8%         |
|  [Kalibrasi 2-Klik] [Geser Titik] [Reset AI] [PNG] |  Kategori: clear_small_group|
|  ------------------------------------------------  |  -------------------------  |
|  |                                              |  |  INDIVIDU TERDETEKSI (2)    |
|  |         PANGGUNG OPTIK MORPHOCANVAS          |  |  [#1 Profil Utama 99,8%]    |
|  |     Foto kerbau + siluet + panah vektor      |  |  [#2 Individu 99,7%]        |
|  |     (WH kuning, HH hijau, BL putih,          |  |  Arah: Hadap Kanan [Balik]  |
|  |      CD oranye, CBW magenta / CW & HW)       |  |  -------------------------  |
|  |                                              |  |  KALIBRASI SKALA (px -> cm) |
|  |  [Zoom -] [100%] [Zoom +] [Pas Layar]        |  |  (o) Tanpa ( ) 2-Klik ( ) Ar|
|  |  [ Skala: Belum terkalibrasi | Mode: Samping]|  |  Panjang acuan: [100] cm    |
|  ------------------------------------------------  |  Skala: 0,2415 cm/px        |
|                                                    |  -------------------------  |
|  *Pada keadaan kosong sebelum foto diunggah,       |  TABEL PARAMETER            |
|   area panggung menampilkan Dropzone + Tombol      |  [Anatomis] [15 Geometris]  |
|   "Ambil dari Kamera" + Pemilih Mode Sudut +       |  WH   364,0 px | 124,2 cm   |
|   Opsi ArUco Marker.*                              |  HH   383,0 px | 130,7 cm   |
|                                                    |  BL   370,1 px | 126,3 cm   |
|                                                    |  CD   219,0 px |  74,7 cm   |
|                                                    |  CC*  559,0 px | 190,8 cm   |
|                                                    |  CBW   34,0 px |  11,6 cm   |
|                                                    |  CBC* 106,8 px |  36,4 cm   |
|                                                    |  Rasio: BL/WH 1,0168 ...    |
|                                                    |  -------------------------  |
|                                                    |  ESTIMASI BOBOT (INDIKATIF) |
|                                                    |  ~425 kg (Pendekatan 2D)    |
|                                                    |  -------------------------  |
|                                                    |  [Simpan ke Riwayat]        |
|                                                    |  [Unduh PDF]  [Ekspor CSV]  |
+----------------------------------------------------------------------------------+
```

#### Wireframe Compact Ponsel (`< 640px`)
```text
+--------------------------------------+
| [LOGO] KerbauMorph     [●] API Aktif |
+--------------------------------------+
| Mode: (Tampak Samping) (Tampak Atas) |
| [ Ambil Foto Kamera ]  [ Pilih File ]|
| [x] Deteksi ArUco (20 cm)            |
+--------------------------------------+
| PANGGUNG MORPHOCANVAS (lebar penuh)  |
| +----------------------------------+ |
| |   Foto + Overlay Panah Anatomis  | |
| +----------------------------------+ |
| [Masker] [Panah] [Balik Arah]        |
| [2-Klik cm] [Geser Titik] [PNG]      |
+--------------------------------------+
| [Layak Ukur 98,8%]  Individu: #1 #2  |
| Kalibrasi: 2-Klik | 0,2415 cm/px     |
| Tabel WH, HH, BL, CD, CC*, CBW, CBC* |
| [Simpan Riwayat]  [PDF]  [CSV]       |
+--------------------------------------+
|  [Studio]    [Riwayat]    [Panduan]  |  <- Bottom Nav 64px + safe-area
+--------------------------------------+
```

Detail perilaku Studio:
* **Status Server AI (Real State):** Titik status di header mengambil data nyata dari `GET /api/v1/health`. Menampilkan hijau solid (`API CPU Aktif` atau `API GPU Aktif`) saat `status: "ok"`, ochre (`Screening Nonaktif`) saat `status: "degraded"`, dan merah (`Server Terputus`) saat gagal dihubungi. Tidak memakai animasi pulse terus-menerus.
* **Pemilih Mode Sudut Pandang (`lateral` vs `dorsal`):** Dapat diubah sebelum maupun sesudah analisis. Karena backend sudah menghitung kedua set koordinat (`anatomical_lines` dan `dorsal_lines`), pergantian mode setelah unggah langsung mengganti garis dan tabel secara instan tanpa memanggil server ulang.
* **Banner Screening DCNN (`FR-03`):**
  * `suitable` (`clear_small_group`): strip hijau rawa dengan pesan singkat dan persentase kepercayaan.
  * `warning` (`herd_wide`): banner ochre dengan instruksi memilih satu individu terdekat.
  * `not_recommended` (`occluded_fence`, `closeup_partial`): banner merah dengan saran pemotretan ulang **dan** tombol eksplisit **"Ambil Foto Ulang"** serta **"Tetap Lanjutkan Analisis"** (sehingga pengguna tetap memegang kendali).
* **Balik Arah Hadap (Kiri <-> Kanan):** Satu klik di toolbar maupun di kartu individu menukar data instans aktif dengan `alternate_lateral` dari respons API, memperbarui arah hadap serta posisi `WH`, `HH`, `BL`, `CD`, dan `CBW` secara seketika (`< 1 ms`).
* **Estimasi Bobot Indikatif (`FR-07`):** Blok ini **hanya tampil** saat mode `Tampak Samping` aktif dan skala `cm` sudah terkalibrasi (2-klik atau ArUco). Selalu menampilkan keterangan eksplisit: *"Estimasi Geometri 2D / Indikatif (rumus modifikasi Schaeffer). Bukan pengganti timbangan ternak."*

---

### Halaman 2: `/history` (Basis Data & Riwayat Pengukuran, Fase 3)

**Tugas utama pengguna:** Menemukan sesi pengukuran sebelumnya, membandingkan proporsi kerbau, membuka detail profil individu, menghapus data uji, dan mengekspor CSV untuk analisis penelitian.

* **Ringkasan Data Nyata (hanya tampil bila ada data di SQLite, nol angka palsu R-17):** Strip 3-4 angka ringkas dari database aktual (`Total Pengukuran`, `Individu Terdata`, `Rata-rata BL/WH`, `Rata-rata WH cm` bila ada data terkalibrasi). Saat database masih kosong, tampilkan **Empty State** informatif: *"Belum ada riwayat pengukuran tersimpan. Analisis foto kerbau di Studio lalu klik Simpan ke Riwayat."* disertai tombol **"Buka Studio Ukur"**.
* **Bar Pencarian & Filter:** Input pencarian kode/nama kerbau (`KRB-...`), filter mode (`Semua`, `Tampak Samping`, `Tampak Atas`), filter status kelayakan (`Layak`, `Peringatan`, `Tidak Disarankan`), dan tombol **"Ekspor Semua ke CSV"**.
* **Kolom Tabel Keputusan (Desktop `>= 900px`):** Thumbnail foto, Kode Kerbau (tautan ke `/buffalo/[code]`), Tanggal & Mode, Status Screening, Ringkasan Ukuran Utama (`WH`, `BL`, `BL/WH`, atau `CW/HW`), Metode Kalibrasi (`px` / `2-Klik` / `ArUco`), Penanda `Manual` (bila disesuaikan), dan Aksi nyata (`Detail`, `PDF`, `Hapus`).
* **Reflow Mobile (`< 900px`):** Setiap baris tabel berubah menjadi kartu daftar terstruktur (tanpa scroll tabel horizontal) dengan tombol aksi minimal `44px`.

---

### Halaman 3: `/buffalo/[code]` (Profil & Grafik Tren Individu, Fase 3)

**Tugas utama pengguna:** Memantau pertumbuhan satu ekor kerbau rawa dari beberapa tanggal pengukuran.

* **Header Profil:** Kode kerbau (`KRB-014`), nama opsional, kategori usia (`Pedet` / `Muda` / `Dewasa`), jenis kelamin, lokasi kandang, jumlah sesi tercatat, dan tombol **"Ukur Sesi Baru"** (membawa query `?buffalo_code=KRB-014` ke Studio).
* **Grafik Pertumbuhan (`Recharts`):** Setiap grafik membawa judul berbentuk pertanyaan/pernyataan yang jelas (bukan "Overview"):
  1. *"Perkembangan Tinggi Pundak (WH) dan Panjang Badan (BL) dalam cm"* (hanya memakai sesi terkalibrasi `cm`; jika kurang dari 2 sesi terkalibrasi, tampilkan pesan jujur alih-alih grafik kosong).
  2. *"Stabilitas Rasio Proporsi Tubuh (BL/WH dan HH/WH) antar Sesi"* (tampil untuk semua sesi meskipun belum terkalibrasi `cm`).
  * Kontras garis grafik minimal `3:1`: `WH` memakai `#145C4F` (solid) + titik bulat, `BL` memakai `#284B63` (dashed) + titik kotak, `CC_proxy` memakai `#9A4407` + titik segitiga (dibedakan bentuk penanda dan garis, bukan warna saja).
* **Linimasa Foto & Tabel Sesi:** Daftar kronologis sesi pengukuran lengkap dengan tombol unduh PDF per sesi.

---

### Halaman 4: `/guide` (Panduan Akuisisi Citra & Unduh ArUco Marker, Fase 3)

**Tugas utama pengguna:** Memahami cara mengambil foto kerbau rawa yang layak ukur di lapangan serta mencetak papan kalibrasi ArUco $20 \times 20\text{ cm}$.

* **Komposisi Berbeda (RHYTHM 2):** Halaman editorial-teknis 2 kolom (bukan tampilan studio atau tabel):
  1. **Panduan Pemotretan Tampak Samping & Tampak Atas:** Aturan sudut 90 derajat, jarak 3-5 meter, posisi seluruh kaki terlihat, hindari palang pagar melintang (disertai catatan bukti hasil evaluasi riset: model DCNN DenseNet121 menyaring foto layak vs oklusi/kawanan dengan akurasi OOF `92,58%` dan Macro-F1 `92,09%` pada dataset 256 citra).
  2. **Perbandingan Layak vs Hindari:** Menggunakan foto nyata/diagram anotasi (tidak memakai ilustrasi stok generik).
  3. **Kartu Unduh ArUco Marker Siap Cetak:** Pratinjau tajam marker `DICT_4X4_50` ID `0`, instruksi cetak skala 100% (*Actual Size*) pada kertas A4 (sisi kotak hitam tepat $20 \times 20\text{ cm}$), dan tombol **"Unduh PDF ArUco 20 x 20 cm"**.

---

## 6. Spesifikasi Interaksi `MorphoCanvas` (HTML5 Canvas)

`MorphoCanvas` adalah komponen paling bernilai di aplikasi ini. Semua gambar panah dan kontur dirender langsung secara vektor di atas `<canvas>` dengan dukungan `window.devicePixelRatio` agar tajam di layar Retina maupun HP.

### Pemetaan Koordinat
* Backend mengembalikan semua koordinat (`bbox`, `contour_polygon`, `anatomical_lines`, `dorsal_lines`, `marker_corners`) dalam sistem koordinat **citra terproses** (`image_meta.width x image_meta.height`, sisi panjang maks `1024 px`).
* Kanvas menyimpan state transformasi kamera: `{ zoom: number, panX: number, panY: number }` dengan fungsi bolak-balik `imageToScreen(ix, iy)` dan `screenToImage(sx, sy)`.

### Urutan Lapisan Gambar (Bawah ke Atas)
1. **Citra Asli** (di-fit ke panggung `#131918` pada zoom 100%).
2. **Layer Siluet Segmentasi (toggleable):**
   * Individu tidak aktif: kontur tipis `1.5px` (`rgba(237, 242, 240, 0.45)`) + lencana nomor `#2`, `#3` agar dapat diklik langsung untuk berpindah fokus (`FR-04`).
   * Individu aktif: isi semi-transparan `rgba(20, 92, 79, 0.22)` + garis kontur `#6EE7B7` (`2px`).
3. **Layer Marker ArUco (jika terdeteksi):** Poligon tepi marker dengan label `ArUco #ID (20 cm)`.
4. **Layer Panah Anatomis (toggleable):**
   * Setiap segmen (`WH`, `HH`, `BL`, `CD`, `CBW` atau `CW`, `HW`) digambar dua kali: pertama stroke gelap `#0A0F0E` lebar `5px` sebagai halo, lalu stroke warna vektor lebar `2.5px` + kepala panah dua arah + label chip berlatar `#0A0F0E` (90% opak) agar selalu kontras di atas lumpur, air, maupun rumput terang.
5. **Layer Penggaris Kalibrasi 2-Klik (saat mode 2-Klik aktif):**
   * Klik/ketuk Titik A meletakkan jangkar cyan `#38BDF8` + lingkaran bidik; saat pointer bergerak, garis pratinjau + jarak piksel real-time muncul; klik Titik B mengunci garis dan langsung memfokuskan input `Panjang Referensi (cm)`.
6. **Layer Handle Titik Landmark (saat Mode Geser Titik aktif):**
   * Lingkaran handle diameter visual `14px` (isi warna garis, ring `#0A0F0E` `2px` + ring putih luar `2px`), dengan radius deteksi sentuh (**hit area**) **`22px`** (diameter `44px`) untuk jari di ponsel.
   * Saat diseret pada layar sentuh, tampilkan kaca pembesar kecil (*loupe* `72x72px`) tergeser di atas jari agar jari pengguna tidak menutupi ujung titik yang sedang diarahkan.

### Hitung Ulang Real-Time (< 50 ms) Saat Drag / Kalibrasi
* `WH_px`, `HH_px`, `BL_px`, `CD_px`, `CBW_px`, `CW_px`, `HW_px` dihitung langsung dari jarak Euclidean $\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$ ujung segmen aktif.
* `CC_proxy_px` memakai pendekatan elips Ramanujan yang identik dengan backend ($a = \text{CD}/2$, $b = 0{,}60 a$).
* `CBC_proxy_px` memakai $\pi \times \text{CBW}$.
* Semua rasio (`BL/WH`, `HH/WH`, `CD/WH`, `CC_proxy/WH`, `CBW/WH`, `CBC_proxy/WH`, `CW/HW`) dan konversi `cm` ($\text{nilai\_px} \times \text{scale\_cm\_per\_px}$) diperbarui langsung di client.
* Begitu satu titik saja digeser, tampilkan badge **"Disesuaikan Manual"** di panel kanan dan aktifkan tombol **"Reset ke Hasil AI"** untuk mengembalikan koordinat asli respons backend.

### Fallback Aksesibilitas Keyboard untuk Kanvas (R-32)
Pengguna tanpa mouse tetap dapat mengoreksi titik dan mengoperasikan kanvas:
* `Tab` memindahkan fokus ke tombol toolbar dan daftar pemilih titik landmark (`WH Atas`, `WH Bawah`, `BL Bahu`, dst. saat Mode Geser Titik aktif).
* Tombol panah `ArrowUp/Down/Left/Right` menggeser titik terpilih `1 px` (`Shift + Arrow` menggeser `5 px`).
* `F` membalik arah hadap (Kiri <-> Kanan), `R` mereset titik ke hasil AI, `+` / `-` memperbesar/memperkecil zoom, `Escape` membatalkan mode kalibrasi 2-klik atau menutup dialog.

### Ekspor PNG Anotasi
Tombol **"Unduh PNG"** merender kanvas offscreen pada resolusi gambar terproses asli (bukan tampilan yang sedang di-zoom/terpotong), lengkap dengan panah anatomis, legenda warna singkat di sudut bawah, serta penanda skala (`cm` atau `px`) dan status penyesuaian manual bila ada.

---

## 7. Spesifikasi Komponen & Semua State UI

### Aturan Dasar Interaksi & Fokus (`globals.css`, R-32, R-39)
```css
/* Pointer cursor seragam di base layer untuk semua kontrol aktif */
a[href],
button:not(:disabled),
summary,
select:not(:disabled),
label[for],
[role="button"]:not([aria-disabled="true"]),
[role="tab"]:not([aria-disabled="true"]) {
  cursor: pointer;
}

button:disabled,
[aria-disabled="true"] {
  cursor: not-allowed;
}

/* Focus ring terlihat jelas pada permukaan terang maupun panggung gelap */
:focus-visible {
  outline: 2px solid var(--focus-ring-light);
  outline-offset: 2px;
}

.canvas-stage :focus-visible {
  outline-color: var(--focus-ring-dark);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

### Matriks State Tombol Utama & Sekunder

| Varian | Default | Hover | Active (Ditekan) | Disabled |
| :--- | :--- | :--- | :--- | :--- |
| **Primary** (`Analisis`, `Simpan`) | Bg `#145C4F`, Teks `#FFFFFF`, Border `none` | Bg `#0E443A` | Bg `#0E443A`, `scale(0.99)` | Bg `#E8EEEC`, Teks `#445450`, Border `1px solid #C5D1CD`, `opacity: 0.7` |
| **Secondary** (`Unduh PDF`, `CSV`) | Bg `#FFFFFF`, Teks `#111C19`, Border `1px solid #647570` | Bg `#E8EEEC`, Border `#111C19` | Bg `#C5D1CD` | Bg `#F3F6F5`, Teks `#647570`, Border `#C5D1CD` |
| **Calibration Accent** (`2-Klik Aktif`) | Bg `#9A4407`, Teks `#FFFFFF` | Bg `#8A3F06` | Bg `#8A3F06`, `scale(0.99)` | Bg `#E8EEEC`, Teks `#647570` |
| **Danger** (`Hapus Riwayat`) | Bg `#FEE8E8`, Teks `#9F1D1D`, Border `1px solid #9F1D1D` | Bg `#9F1D1D`, Teks `#FFFFFF` | Bg `#7F1616`, Teks `#FFFFFF` | Bg `#F3F6F5`, Teks `#647570`, Border `#C5D1CD` |

### State Wajib di Setiap Tampilan Data (R-27)
1. **Empty State (Studio sebelum unggah):** Dropzone dengan tanda sudut bidik (*viewfinder*), teks petunjuk langsung (*"Pilih atau seret foto kerbau tampak samping atau tampak atas, maks 15 MB"*), tombol utama **"Ambil Foto"** (`capture="environment"` untuk kamera belakang HP) dan **"Pilih dari Galeri / Komputer"**.
2. **Loading State (Saat inferensi ~4-5 detik di CPU):** Menampilkan pratinjau foto redup dengan indikator progres bertahap yang jujur berbasis waktu respons:
   * Langkah 1: *"Mengunggah dan memeriksa orientasi foto..."*
   * Langkah 2: *"Menilai kelayakan citra (DenseNet121) dan segmentasi tubuh (Mask R-CNN)..."*
   * Langkah 3: *"Menghitung garis anatomis WH, HH, BL, CD, dan CBW..."*
   Menyertakan status live region `role="status" aria-live="polite"`.
3. **Zero-Instance State (Foto valid, tetapi 0 kerbau terdeteksi):** Menampilkan banner peringatan yang menyebut sebab spesifik (*"Tidak ada individu kerbau terdeteksi pada ambang kepercayaan 0,55"*) serta dua aksi pemulihan: tombol **"Turunkan Ambang ke 0,35 dan Coba Lagi"** dan **"Ganti Foto Lain"**.
4. **Error State (Validasi klien atau error server):** Membaca `error.code` dan `error.message` dari respons FastAPI (`UNSUPPORTED_MEDIA_TYPE`, `FILE_TOO_LARGE`, `INVALID_IMAGE`, atau jaringan terputus), menjelaskan masalah tanpa pesan samar, dan menyediakan tombol **"Coba Lagi"** atau **"Pilih Foto Lain"**.

---

## 8. Panduan Bahasa & Copywriting Antarmuka

* **Bahasa utama:** Bahasa Indonesia yang lugas, aktif, dan akurat secara istilah peternakan; kode parameter baku internasional (`WH`, `HH`, `BL`, `CD`, `CC_proxy`, `CBW`, `CBC_proxy`, `CW`, `HW`) dipertahankan dengan padanan bahasa Indonesia di sampingnya.
* **Kata kerja spesifik pada CTA (R-15):**
  * Gunakan: `"Analisis Foto"`, `"Ambil Foto"`, `"Aktifkan Penggaris 2-Klik"`, `"Balik Arah Hadap"`, `"Reset ke Hasil AI"`, `"Simpan ke Riwayat"`, `"Unduh PNG"`, `"Unduh Laporan PDF"`, `"Ekspor CSV"`.
  * Hindari: `"Mulai Sekarang"`, `"Coba Gratis"`, `"Jelajahi"`, `"Kirim"`.
* **Disiplin anti-slop teks (R-02, R-16, R-36):**
  * Tanpa karakter em dash (`U+2014`) di seluruh teks UI, pesan galat, maupun label.
  * Tanpa kata buzzword pemasaran (`AI Powered`, `Revolusioner`, `Seamless`, `Canggih`, `Generasi Baru`).
  * Tanpa kalimat penutup basa-basi dan tanpa angka statistik buatan.
* **Transparansi Ilmiah Wajib (PRD Bagian 3 & FR-07):**
  * Setiap kemunculan `CC_proxy`, `CBC_proxy`, dan `BW_est` di tabel maupun PDF wajib membawa catatan kaki atau label langsung: *"Estimasi Geometri 2D / Indikatif"*.

---

## 9. Keputusan yang Sudah Disetujui (Siap Implementasi Fase 2 & Fase 3)

1. **Logo Resmi (`R-23`):** Disetujui memakai logo kepala kerbau geometri yang diunggah pemilik (`/brand/logo-mark.png` untuk header/favicon dan `/brand/logo-full.png` untuk laporan PDF/panduan).
2. **Rumus Estimasi Bobot Badan (`BW_est`):** Disetujui menggunakan modifikasi rumus Schaeffer ($\text{BW} = \frac{\text{CC\_proxy}^2 \times \text{BL}}{10815}$ dalam satuan cm dan kg) khusus pada mode tampak samping terkalibrasi `cm`, selalu disertai label *"Estimasi Geometri 2D / Indikatif"*.
3. **Cakupan Fase 2 dan Fase 3:** Keempat rute (`/`, `/history`, `/buffalo/[code]`, `/guide`) dibangun penuh terhubung ke backend SQLite/SQLAlchemy dan generator PDF/CSV sehingga seluruh tautan navigasi berfungsi nyata tanpa halaman placeholder.
