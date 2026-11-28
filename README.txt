NEUROREISE B1 — Echoes of Zukunft
Action-RPG eksplorasi 3D dan pembelajaran bahasa Jerman B1

CARA MENJALANKAN
1. Ekstrak seluruh isi ZIP ke satu folder.
2. Jalankan server web lokal dari folder tersebut, misalnya VS Code Live Server atau `python -m http.server 8000` (jika Python terpasang).
3. Buka http://localhost:8000 di browser modern (Chrome/Edge/Firefox).
4. Koneksi internet diperlukan untuk memuat Three.js dari CDN.
5. Progres tersimpan di browser/perangkat yang sama melalui localStorage.

BERMAIN DI HP / PUBLIKASI WEB
- Buat repository GitHub (publik jika memakai paket gratis), lalu unggah seluruh
  isi folder proyek, termasuk .github/workflows/pages.yml.
- Workflow GitHub Actions akan menerbitkan website saat ada push ke branch main
  atau master. Jika perlu, pilih Settings > Pages > Source: GitHub Actions.
- Setelah workflow selesai, buka URL yang ditampilkan pada deployment GitHub Pages
  dan bagikan URL HTTPS tersebut agar siapa pun dapat bermain.
- Kontrol layar sentuh tersedia di HP; kontrol keyboard/mouse tetap tersedia di PC.
- Setiap pemain memiliki penyimpanan progres sendiri di browser/perangkatnya.
- Pengaturan grafis: kualitas Rendah hingga HD, batas 30–120 FPS atau maksimum perangkat,
  dan bayangan dapat dipilih. Pilihan tersimpan pada perangkat pemain.
- Game ini belum diterbitkan ke hosting publik karena belum terhubung ke repository
  GitHub. Jangan membagikan token atau kata sandi; unggah file sendiri melalui GitHub.

KONTROL
- W / A / S / D atau tombol panah: bergerak
- Shift: berlari
- Space: melompat
- Tarik mouse: putar kamera; roda mouse: atur jarak kamera
- F / klik kiri: serangan; tahan untuk serangan kuat
- 1: skill elemen; R / 2: burst; Q: menghindar
- Tab: kunci target; H: gunakan ramuan; E: interaksi
- HP: joystick virtual untuk bergerak dan tombol sentuh untuk aksi
- Esc: tutup dialog atau simpan dan kembali ke menu

FITUR
- Kota 3D prosedural dan area eksplorasi dengan musuh
- Dua Traveller, NPC, misi, boss, senjata, skill, dan inventaris
- Enam kota dan materi latihan B1 dengan kuis
- Subtitle Bahasa Indonesia serta suara Jerman dari Speech Synthesis browser
- Pengaturan permainan, slot simpan, dan progres lokal
- Latihan Schreiben memeriksa struktur B1 serta frasa salinan/berulang secara lokal.
  Pemeriksaan ini bukan detektor AI yang dapat memastikan asal tulisan.

CATATAN
Game ini memuat gambar karakter dari folder assets/characters. Pastikan hak
penggunaan seluruh aset sudah dimiliki sebelum memublikasikan game untuk umum.