import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Cek Nabrak UAS — Sistem Pengecekan Jadwal & Honor Pengawas",
  description:
    "Aplikasi web client-side modern untuk memetakan jadwal pengawas UAS multi-minggu, mendeteksi bentrok jadwal secara otomatis, dan menghitung estimasi honor pengawas. Created by Athila Ramdani Saputra.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-canvas)] text-[var(--text-primary)] selection:bg-blue-600/20 selection:text-blue-900 dark:selection:bg-blue-400/30 dark:selection:text-blue-100">
        {children}
      </body>
    </html>
  );
}
