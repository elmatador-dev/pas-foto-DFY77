# PAS FOTO DIGITALFORYOU77 — MVP

## Prasyarat
- Windows 11
- Node.js LTS (disarankan Node 22 LTS)
- API key OpenAI dengan akses ke Image Edits API dan billing yang sudah aktif

## Menjalankan di Windows
1. Ekstrak folder project.
2. Buka folder `PAS-FOTO-DIGITALFORYOU77` di VS Code.
3. Buka Terminal > New Terminal.
4. Jalankan `npm install`.
5. Salin `.env.example` menjadi `.env.local`.
6. Isi `OPENAI_API_KEY` dengan API key milik Anda. Jangan kirim atau unggah file ini ke orang lain.
7. Jalankan `npm run dev`.
8. Buka `http://localhost:3000`.

## Catatan MVP
- Saat ini tersedia upload, pilihan latar/pakaian, AI edit, preview, dan unduh hasil uji.
- Pembayaran belum diaktifkan; jangan dipakai untuk menerima pembayaran pelanggan dulu.
- Foto diproses melalui API AI eksternal. Jangan unggah foto orang lain tanpa izin.
- Endpoint memvalidasi tipe dan ukuran file. Untuk produksi perlu rate limiting, antrean pekerjaan, penyimpanan privat, penghapusan otomatis, logging tanpa data foto, kebijakan privasi, dan verifikasi pembayaran webhook.
- Ukuran cetak 2x3, 3x4, 4x6 serta crop DPI belum masuk build pertama. Itu tahap berikutnya setelah kualitas edit disetujui.
- Nama model dapat disesuaikan melalui `OPENAI_IMAGE_MODEL` setelah memastikan model tersebut tersedia untuk akun API Anda.
