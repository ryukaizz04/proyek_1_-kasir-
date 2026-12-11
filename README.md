# JL GROUP — Portal Absensi & Manajemen Karyawan (Fast Static Edition)

Versi ringan tanpa proses *build* rumit (`index.html` + `app.js` + `api.js`), langsung siap di-*upload* ke **GitHub Pages** dan dihubungkan ke **domain utama** Anda dengan database **Google Sheets**.

## Keunggulan Arsitektur Baru
1. **Tanpa Build / Tanpa `npm install`**: File statis murni, tidak perlu kompilasi Vite/Node.js saat deploy ke GitHub Pages.
2. **Muat Instan (0 ms Cache)**: Menggunakan *Stale-While-Revalidate* di `localStorage` sehingga tampilan langsung terbuka seketika sambil menyinkronkan data terbaru di latar belakang.
3. **1x Batch Request**: Mengambil ke-5 sheet (`Karyawan`, `AktivitasIzin`, `JadwalShift`, `PengaturanDurasi`, `PengajuanOff`) dalam **1 kali panggilan** ke Google Apps Script.
4. **Anti-Bentrok (`LockService`)**: Mencegah data tertimpa saat beberapa staf mengajukan izin bersamaan.

## Struktur Kolom Google Sheets
Buat 5 tab di Google Sheets dengan nama dan baris pertama (header) **persis** seperti berikut:
- `Karyawan` : `id` | `nama` | `divisi` | `fotoUrl` | `pin` | `role`
- `Absensi` : `id` | `nama` | `divisi` | `tipe` | `waktu` | `tanggal` | `status`
- `AktivitasIzin` : `id` | `nama` | `jenisIzin` | `waktuMulai` | `waktuSelesai` | `durasi` | `status` | `tanggal`
- `JadwalShift` : `id` | `divisi` | `namaShift` | `jamMasuk` | `jamPulang`
- `PengaturanDurasi` : `id` | `kategoriIzin` | `durasiMenit` | `limitKuota`
- `PengajuanOff` : `id` | `nama` | `tanggal` | `alasan` | `status`

## Cara Deploy ke GitHub & Domain Utama
1. Buat repositori baru di GitHub, lalu unggah seluruh isi folder ini (`index.html`, `app.js`, `api.js`, `CNAME`, `.github/`).
2. Buka **Settings > Pages** pada repositori GitHub:
   - Pada **Build and deployment > Source**, pilih **Deploy from a branch** (`main` / `/root`) atau **GitHub Actions**.
   - Pada **Custom domain**, masukkan nama domain utama Anda (misal `absensi.domainanda.com`), lalu arahkan DNS `CNAME` domain ke `<username>.github.io`.
3. Perbarui kode di Google Sheets (**Extensions > Apps Script**) dengan isi file `google-apps-script/Code.gs`, lalu klik **Deploy > Manage deployments > Edit > New version**.
