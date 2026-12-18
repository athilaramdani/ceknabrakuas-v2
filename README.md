# Cek Nabrak UAS v2

Aplikasi web modern **100% client-side** untuk memetakan jadwal pengawas Ujian Akhir Semester (UAS) berbasis **tanggal aktual multi-minggu**, mendeteksi bentrok jadwal secara otomatis (baik per pengawas maupun seluruh pengawas sekaligus), mengelola kegiatan eksternal, menghitung estimasi honor kelas Reguler & Internasional (INT), serta mengekspor kalender ke PNG, PDF, CSV, Excel, dan `.ics` (Google Calendar).

> **Created by Athila Ramdani Saputra**

## Fitur Utama

- **Upload CSV & Excel Client-Side (`.csv`, `.xlsx`, `.xls`)**
  - Deteksi header tabel secara otomatis (melewati bagian peraturan sebelum tabel tanpa hardcode nomor baris).
  - Mendukung delimiter titik koma (`;`) & koma (`,`), UTF-8 BOM, quoted/multiline fields, format tanggal Indonesia, dan Excel date serial.
  - Prioritas otomatis ke sheet `Jadwal` (case-insensitive) serta pencocokan identitas NIM ↔ Nama dari sheet `PENGAWAS` tanpa menghitung jadwal dari kolom ringkasan.
  - Mendeteksi baris tersembunyi Excel (`hidden rows`) dan membedakan duplikat identik dari ujian paralel lintas ruangan.
- **Kalender Dinamis Multi-Minggu Berbasis Tanggal Aktual**
  - Sumbu horizontal menggunakan tanggal kalender aktual dari tanggal ujian paling awal hingga paling akhir secara inklusif (tidak menumpuk hari yang sama pada minggu berbeda).
  - Hari kosong tanpa ujian tetap ditampilkan secara default.
  - Rentang jam vertikal menyesuaikan data secara otomatis (termasuk ujian malam hingga pukul 22.00+ WIB).
  - Filter rentang tanggal: **Seluruh Periode UAS**, **Minggu 1 / Minggu 2 / dst.** (Senin–Minggu), **Rentang Kustom**, serta kombinasi checkbox **Hanya hari dengan jadwal mengawas**, **Kegiatan eksternal**, **Partner pengawas**, dan **Honor per jadwal**.
  - Mendukung mode **Kalender Grid** dan **Agenda List** yang responsif di desktop, tablet, dan mobile.
- **Deteksi Bentrok Jadwal Ketat (Personal & Global)**
  - Menggunakan logika `startA < endB && startB < endA` pada tanggal kalender yang sama (jadwal bersambung tepat seperti `08:00–10:15` dan `10:15–12:00` tidak dianggap bentrok).
  - Mendeteksi bentrok: Mengawas × Mengawas, Mengawas × Kegiatan Eksternal, dan Eksternal × Eksternal.
  - Halaman **Deteksi Bentrok** memindai seluruh pengawas sekaligus dengan akses 1 klik ke kalender pengawas terkait.
- **Estimasi Honor Reguler & Kelas Internasional (INT)**
  - Default `Rp30.000` (Reguler) dan `Rp60.000` (kelas `INT`, case-insensitive) yang dapat disesuaikan di menu **Pengaturan**.
  - Total estimasi honor keseluruhan tetap konsisten meskipun filter tampilan kalender diubah.
  - Kegiatan eksternal tidak pernah dihitung ke dalam honor mengawas.
- **Export & Sharing**
  - Download kalender resolusi tinggi (**PNG**) untuk tampilan aktif atau seluruh periode UAS.
  - Export kalender personal ke **`.ics`** (`TZID=Asia/Jakarta`) untuk Google Calendar / Apple Calendar / Outlook.
  - Export jadwal personal (`.csv`), rekap seluruh pengawas (`.csv` & `.xlsx`), serta cetak / simpan **PDF**.
- **Privasi & Keamanan Data**
  - Pemrosesan 100% di browser tanpa backend/database; isi file tidak pernah dikirim ke server.
  - Kolom sensitif seperti **Nomor HP** dan **Nomor Rekening / Bank** otomatis dibuang saat parsing dan tidak pernah disimpan, ditampilkan, maupun diekspor.

## Teknologi

- **Framework**: Next.js (App Router), React, TypeScript
- **Styling**: Tailwind CSS v4 (Light & Dark Mode)
- **Icons**: Lucide React
- **Client-Side Parsing & Export**: Papa Parse (CSV), SheetJS / `xlsx` (Excel `.xlsx`/`.xls`), HTML5 Canvas 2D (HiDPI PNG), RFC 5545 `.ics` Generator
- **Testing**: Vitest

## Menjalankan Secara Lokal

```bash
# Install dependencies
npm install

# Jalankan server development
npm run dev

# Jalankan unit tests
npm test

# Lint & production build
npm run lint
npm run build
```

Buka `http://localhost:3000` di browser. Anda dapat langsung mencoba aplikasi menggunakan tombol **Coba Data Demo Sintetis** atau mengunggah file jadwal UAS `.csv` / `.xlsx` / `.xls` Anda sendiri.

## Catatan Privasi Repository

Repository ini hanya berisi source code aplikasi dan data demo sintetis. File jadwal asli yang mengandung data pribadi tidak pernah disertakan dan telah diblokir melalui `.gitignore`.
