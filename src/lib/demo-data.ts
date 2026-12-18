import { parseCsvContent } from "./parser";
import type { ParsedDataset } from "./types";

/**
 * 100% synthetic, anonymized demo dataset mimicking real multi-week Telkom University UAS structure:
 * - Rules section before table header (auto-detected)
 * - Period: Senin, 04 Januari 2027 – Selasa, 12 Januari 2027 (9 consecutive days)
 * - Empty day: Selasa, 05 Januari 2027 (no exams)
 * - Two Mondays on different weeks (4 Jan & 11 Jan)
 * - Late evening exam up to 22:00 WIB
 * - Parallel exams across different rooms
 * - Regular & INT classes (including BS1IF-49-INT01 and BS1IT-49-REG-01-INT)
 * - Intentional exam-exam conflicts for demo & verification
 * - Unfilled supervisor slots
 */
const SYNTHETIC_DEMO_CSV = [
  "PERATURAN PENGAWAS UAS (DATA DEMO SINTETIS);;;;;;;;;;;;;;;;;;;;",
  "1. Hadir 15 menit sebelum ujian dimulai.;;;;;;;;;;;;;;;;;;;;",
  "2. Data ini sepenuhnya fiktif/sintetis untuk demonstrasi fitur.;;;;;;;;;;;;;;;;;;;;",
  ";;;;;;;;;;;;;;;;;;;;",
  [
    "#",
    "Tanggal",
    "Jam",
    "Ruangan",
    "Kode MK",
    "Nama MK",
    "Kelas",
    "Kode Dosen",
    "Kode Koordinator",
    "Jumlah Mahasiswa per Kelas",
    "Jumlah Mahasiswa per Ruangan",
    "Jumlah Pengawas",
    "Jenis Ujian",
    "NIM (Pengawas 1)",
    "Nama Lengkap (Pengawas 1)",
    "NIM (Pengawas 2)",
    "Nama Lengkap (Pengawas 2)",
    "NIM (Pengawas 3)",
    "Nama Lengkap (Pengawas 3)",
  ].join(";"),
  // Senin, 4 Jan 2027 (Week 1)
  "1;Senin, 04 Januari 2027;08.00 - 10.15 WIB;TULT 0601;CII2B4;STRUKTUR DATA;BS1IF-49-REG-01;DSN01;KRD01;42;42;2;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400002;Nadia Kusuma;;",
  "2;Senin, 04 Januari 2027;08.00 - 10.15 WIB;TULT 0602;CII2B4;STRUKTUR DATA;BS1IF-49-REG-01;DSN01;KRD01;42;28;2;ONSITE_TERTULIS;103012400003;Dimas Saputra;103012400004;Siti Rahmawati;;",
  // Intentional conflict for Raka Pratama on Mon 4 Jan (09.00 - 11.00 overlaps 08.00 - 10.15)
  "3;Senin, 04 Januari 2027;09.00 - 11.00 WIB;KU1.02.04;CII3C3;KECERDASAN ARTIFISIAL;BS1IF-49-INT01;DSN02;KRD02;35;35;2;ONSITE_LMS;103012400001;Raka Pratama;103012400005;Fajar Nugroho;;",
  // Touching boundary (10.15 - 12.00 does NOT conflict with 08.00 - 10.15)
  "4;Senin, 04 Januari 2027;10.15 - 12.00 WIB;TULT 0703;CII2D3;BASIS DATA;BS1DS-49-REG-02;DSN03;KRD03;40;40;2;ONSITE_TERTULIS;103012400002;Nadia Kusuma;103012400006;Putri Maharani;;",
  "5;Senin, 04 Januari 2027;14.00 - 16.15 WIB;E302;CII3E3;JARINGAN KOMPUTER;BS1IT-49-REG-01-INT;DSN04;KRD04;38;38;2;ONSITE_LMS_TERTULIS;103012400001;Raka Pratama;103012400003;Dimas Saputra;;",
  // Note: Selasa, 05 Januari 2027 intentionally has ZERO exams (empty day in default range)
  // Rabu, 6 Jan 2027
  "6;Rabu, 06 Januari 2027;08.00 - 10.15 WIB;TULT 0501;CII1A3;ALGORITMA PEMROGRAMAN;BS1IF-50-REG-03;DSN05;KRD05;45;45;3;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400004;Siti Rahmawati;103012400007;Bima Anggara",
  "7;Rabu, 06 Januari 2027;10.45 - 13.00 WIB;TULT 0502;CII2F3;SISTEM OPERASI;BS1IF-48-INT02;DSN06;KRD06;32;32;2;ONSITE_TERTULIS;103012400002;Nadia Kusuma;103012400005;Fajar Nugroho;;",
  "8;Rabu, 06 Januari 2027;14.00 - 16.15 WIB;KU2.03.01;CII3G3;REKAYASA PERANGKAT LUNAK;BS1SE-48-REG-01;DSN07;KRD07;44;44;2;PRESENTASI_TUGAS;103012400003;Dimas Saputra;103012400006;Putri Maharani;;",
  // Kamis, 7 Jan 2027
  "9;Kamis, 07 Januari 2027;08.00 - 10.15 WIB;TULT 0801;CII2H3;MATEMATIKA DISKRIT;BS1IF-50-INT01;DSN08;KRD08;36;36;2;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400007;Bima Anggara;;",
  "10;Kamis, 07 Januari 2027;14.00 - 16.15 WIB;E301;CII1B3;LOGIKA MATEMATIKA;BS1DS-50-REG-02;DSN09;KRD09;40;40;2;ONSITE_TERTULIS;103012400004;Siti Rahmawati;;;",
  // Late evening exam up to 22:00 WIB!
  "11;Kamis, 07 Januari 2027;20.00 - 22.00 WIB;ONLINE;CII4A3;KOMPUTASI AWAN;BS1IF-47-REG-GAB01;DSN10;KRD10;55;55;2;ONLINE;103012400001;Raka Pratama;103012400002;Nadia Kusuma;;",
  // Jumat, 8 Jan 2027
  "12;Jumat, 08 Januari 2027;08.00 - 10.15 WIB;TULT 0604;CII3H3;KEAMANAN SIBER;BS1IF-48-REG-04;DSN11;KRD11;41;41;2;ONSITE_LMS;103012400003;Dimas Saputra;103012400005;Fajar Nugroho;;",
  // Intentional conflict for Dimas Saputra on Fri 8 Jan
  "13;Jumat, 08 Januari 2027;09.30 - 11.30 WIB;KU1.03.02;CII3J3;PEMROGRAMAN WEB;BS1IT-49-REG-02;DSN12;KRD12;39;39;2;ONSITE_TERTULIS;103012400003;Dimas Saputra;103012400006;Putri Maharani;;",
  // Sabtu, 9 Jan 2027
  "14;Sabtu, 09 Januari 2027;10.45 - 13.00 WIB;TULT 0401;CII2K3;INTERAKSI MANUSIA KOMPUTER;BS1IF-49-INT01;DSN13;KRD13;34;34;2;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400006;Putri Maharani;;",
  // Minggu, 10 Jan 2027
  "15;Minggu, 10 Januari 2027;18.30 - 20.30 WIB;ONLINE;CII4B2;ETIKA PROFESI TI;BS1DS-47-REG-01;DSN14;KRD14;50;50;2;ONLINE;103012400005;Fajar Nugroho;103012400007;Bima Anggara;;",
  // Senin, 11 Jan 2027 (Week 2 — same weekday & time as Mon 4 Jan, MUST NOT collide!)
  "16;Senin, 11 Januari 2027;08.00 - 10.15 WIB;TULT 0601;CII3K3;PEMBELAJARAN MESIN;BS1DS-48-REG-01;DSN15;KRD15;43;43;2;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400004;Siti Rahmawati;;",
  "17;Senin, 11 Januari 2027;14.00 - 16.15 WIB;TULT 0705;CII3L3;MANAJEMEN PROYEK TIK;BS1IT-50-REG-01-INT;DSN16;KRD16;35;35;2;ONSITE_LMS;103012400002;Nadia Kusuma;103012400007;Bima Anggara;;",
  // Selasa, 12 Jan 2027 (Week 2)
  "18;Selasa, 12 Januari 2027;08.00 - 10.15 WIB;TULT 0603;CII2M3;ANALISIS KOMPLEKSITAS ALGORITMA;BS1IF-49-REG-02;DSN17;KRD17;40;40;2;ONSITE_TERTULIS;103012400001;Raka Pratama;103012400005;Fajar Nugroho;;",
  "19;Selasa, 12 Januari 2027;10.45 - 13.00 WIB;KU1.02.06;CII2N3;PROBABILITAS DAN STATISTIKA;BS1IF-50-REG-01;DSN18;KRD18;44;44;2;ONSITE_TERTULIS;103012400004;Siti Rahmawati;103012400006;Putri Maharani;;",
].join("\n");

export function createDemoDataset(): ParsedDataset {
  const parsed = parseCsvContent(
    SYNTHETIC_DEMO_CSV,
    "demo-jadwal-uas-sintetis.csv"
  );
  return {
    ...parsed,
    fileType: "demo",
  };
}
