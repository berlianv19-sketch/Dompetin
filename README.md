# Dompetin

Pencatat pengeluaran pribadi yang cepat, offline-first, dan tanpa akun.
Dibuat sebagai PWA (bisa dipasang di HP lewat browser) dan siap dibungkus
menjadi aplikasi Android dengan Capacitor.

## Fitur

- Catat pemasukan & pengeluaran (nominal, kategori, tanggal, catatan)
- Ringkasan bulanan: sisa uang, total masuk, total keluar
- Anggaran bulanan dengan progress bar
- Laporan: tren 6 bulan (grafik) + pengeluaran per kategori
- Kelola kategori sendiri (tambah/hapus)
- Pencarian transaksi
- Tema gelap/terang
- Ekspor CSV, backup & pulihkan JSON
- 100% offline — data disimpan di `localStorage` perangkat

## Menjalankan lokal

```bash
npx --yes serve . -l 5173
# buka http://localhost:5173