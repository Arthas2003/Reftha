# Reftha - Visual Reference Studio (Milanote-Style Desktop App)

Aplikasi desktop kanvas visual khusus untuk kreator konten, videografer, dan visual artist. Didesain untuk mengompilasi referensi **YouTube B-Roll shoot** dan **gambar referensi visual** dalam satu kanvas tanpa batas (*Infinite Canvas*).

---

## ✨ Fitur Utama

1. **YouTube Shot Card:**
   - Masukkan link video YouTube (mendukung parameter `?t=134s`).
   - Otomatis mengambil detik timestamp shoot, nama channel/creator (Dave2D, MKBHD, dll).
   - Tag atribut sinematografi: **Shot Type** (Macro, Top-down, Orbit), **Camera Movement** (Slider, Gimbal, Static), dan **Lighting Mood** (Rim light, High-key, Moody Neon).
   - Putar video langsung di atas kartu tepat di detik referensi tersebut.

2. **Visual Image Card:**
   - **Auto Palette Extractor:** Otomatis mendeteksi 5 warna dominan dari gambar. Klik kotak warna untuk langsung copy kode Hex (`#38bdf8`) ke clipboard.
   - **Drag & Drop:** Cukup drag file gambar dari Windows Explorer langsung ke atas kanvas.
   - **Clipboard Paste:** Tekan `Ctrl + V` di mana saja untuk langsung paste gambar.

3. **Infinite Canvas (Milanote-Style):**
   - **Pan (Geser Kanvas):** Drag mouse di area kosong atau klik tengah mouse.
   - **Zoom:** Scroll roda mouse (25% - 300%).
   - **Bebas Geser Kartu:** Drag header kartu untuk menata layout moodboard sesukamu.

4. **Boards & Collections:**
   - Buat board berbeda untuk berbagai jenis project (e.g., "Smartphone Review B-Roll", "Desk Setup Aesthetic").
   - Filter pencarian instan: Cari berdasarkan nama channel, tag, jenis shot, atau warna.

5. **Local-First & Offline:**
   - Data otomatis tersimpan di penyimpanan komputer.
   - Ada tombol **Export JSON** untuk backup data kapan saja.

---

## 🚀 Cara Menjalankan

### Cara 1: Sekali Klik (Paling Mudah)
Klik dua kali file **`Buka-Reftha.bat`** di folder ini. Aplikasi desktop native akan langsung terbuka!

### Cara 2: Lewat Terminal
```bash
npm start
```
Atau untuk mode development:
```bash
npm run dev
```
