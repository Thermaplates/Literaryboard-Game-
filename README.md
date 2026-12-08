---
title: Literary Board — Gothic Tactical Card Game
emoji: ⚔️
colorFrom: red
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

<div align="center">

<img src="./docs/readme-hero.jpg" alt="Literary Board — Gothic Tactical Card Game" width="100%" style="border-radius: 14px; border: 2px solid #D4A351;" />

<br />

# ⚔️ LITERARY BOARD ⚔️
### *Dark Gothic Tactical Card Duel • Perang Lord (Conquest) • Mode Campaign*

<p>
  <img src="https://img.shields.io/badge/Faksi_Aktif-16_Semesta-7E2422?style=for-the-badge&logo=bookstack&logoColor=FDE68A" alt="16 Factions" />
  <img src="https://img.shields.io/badge/Multiplayer-Colyseus_WebSocket-1C1818?style=for-the-badge&logo=socketdotio&logoColor=D4A351" alt="Colyseus WebSocket" />
  <img src="https://img.shields.io/badge/Frontend-React_+_Vite_+_Tailwind-141313?style=for-the-badge&logo=react&logoColor=FDE68A" alt="React + Vite" />
  <img src="https://img.shields.io/badge/Deploy-Docker_%7C_HF_Spaces_%7C_Cloudflare_Tunnel-7E2422?style=for-the-badge&logo=docker&logoColor=FFFDF7" alt="Docker Ready" />
</p>

> *"Di atas papan taktis bergaya Gothic ini, dewa mitologi, entitas kosmik, ksatria baja, dan mesin uap bertarung memperebutkan kendali atas ruang, elemen, dan waktu."*

🌐 **Live Domain:** [literaryboard.wftx7.qzz.io](https://literaryboard.wftx7.qzz.io/)

</div>

---

## 📜 Tentang Game

**Literary Board** adalah game kartu taktis real-time berbasis web (Desktop & Mobile) yang mempertemukan **16 faksi lintas semesta** — mulai dari *Cthulhu Mythos*, *All Tomorrows*, *Arthurian Myth*, berbagai *Mitologi Dunia & Nusantara*, hingga faksi orisinal seperti **Orchestrator**, **Rondina (Dark Steampunk)**, dan **Legion of Knights**.

---

## 🔥 Mode Permainan

| Mode | Deskripsi |
|---|---|
| ⚔️ **Duel Klasik (2P – 4P FFA)** | Pertarungan taktis Best-of-3 dengan *Mulligan Anti-Brick*, *Ban Draft*, *Spatial Link*, *Overload*, *Phantom Bluff*, dan *Chrono Overclock*. |
| 🗺️ **Perang Lord (Battle Wilayah / Conquest)** | Perang peta wilayah hingga 6 pemain lengkap dengan Ibu Kota, *War Shop & Gold*, *Council Vote*, *Goblin Boss Raid*, *Tech Tree*, dan **Ending Sinematik per Faksi**. |
| 📖 **Mode Campaign (Visual Novel + Duel)** | Kisah **Orchestrator & Exy** lengkap dengan panggung Visual Novel, suara, pilihan cerita, dan hadiah kartu kontrak (menamatkan Campaign membuka faksi **Orchestrator** di Battle Wilayah). |
| 🌌 **All of One & Practice Sandbox** | Deck lintas faksi 32 kartu, atau mode latihan bebas dengan Gold tak terbatas, custom deck, dan anomali kosmik paksa. |
| 🎨 **Admin & Creator Studio** | Panel editor lengkap untuk membuat/mengedit faksi, kartu, artwork, suara, peta Conquest, ending faksi, serta Visual Novel Campaign secara dinamis. |

---

## ✨ Mekanik Taktis Unggulan

- **Spatial Link & Elemental Resonance:** Penempatan kartu bersebelahan memicu sinergi elemen (+Bonus posisi) — dan bisa diputus lewat *Spy*, *Move*, atau *Swap Formasi*.
- **Overload & Stabilisasi:** Baris yang melebihi batas kekuatan memicu penalti *Overload* progresif, kecuali dilindungi `overloadImmune` / `stabilize_row`.
- **Chronobreak (Rondina):** Memutar balik papan hingga 5 giliran & mereset seluruh kartu non-Rondina ke status dasar, menyerap *Echo Power/Armor*, memberi +1 Aksi Tambahan gratis, serta Order *Temporal Stasis*.
- **Pengorbanan Terakhir (Legion of Knights):** Semakin sekarat poin *Sir Aldric Ironcrown* (dan semakin banyak serangan Shield/TP/Armor yang ia serap), semakin dahsyat ledakan *Scorch Area* satu baris saat Order diaktifkan.
- **Loop Abadi & The Null:** Kemunculan langka *There is No God* menghapus batas baris dan memicu *Loop Abadi* hingga segel tiap faksi dikumpulkan untuk memanggil *The Null*.
- **Vault Kartu 3D:** Inspeksi detail kartu dengan gambar orisinal layar penuh serta mode kartu 3D yang bisa diputar 360° (menampilkan belakang kartu custom tiap faksi).

---

## 🏛️ 16 Faksi Aktif

<details>
<summary><b>Klik untuk melihat seluruh daftar 16 Faksi & Semesta</b></summary>

1. **H.P. Lovecraft** — *Cthulhu Mythos*
2. **C. M. Kösemen** — *All Tomorrows*
3. **Unity** — *Another Damned Earth*
4. **Geoffrey of Monmouth** — *Arthurian Myth*
5. **Mitologi Yunani** — *Olympus & Tartarus*
6. **Mitologi Nordik** — *Ragnarök & Yggdrasil*
7. **Mitologi Mesir** — *Duat & Sands of Ra*
8. **Mayan Myth** — *Telpolca*
9. **Mitologi Jepang** — *Takamagahara & Hyakki Yagyō*
10. **Mitologi Tiongkok** — *Celestial Court & Shan Hai Jing*
11. **Outer Void Pantheon** — *Dewa Luar & The Null*
12. **Terrifying Creature** — *Cryptid & Body Horror Bestiary*
13. **Mitologi Nusantara** — *Wayang & Penjaga Samudra*
14. **Orchestrator** — *Kerajaan Rondon • Kontrak & Kuasa* *(Terbuka di Battle Wilayah setelah tamat Campaign)*
15. **Rondina** — *Iron & Soot Chronicles (Dark Steampunk & Chronobreak)*
16. **Legion of Knights** — *Oath of the Allied Realms (Heavy Tank & Frontline Colossus)*

</details>

---

## 🛠️ Menjalankan Secara Lokal (+ Cloudflare Tunnel)

Mode lokal tetap berjalan penuh tanpa terganggu oleh Docker, sehingga semua perubahan dari Admin Studio tersimpan permanen di `apps/server/data/`.

```powershell
# 1. Install seluruh dependensi monorepo
npm install

# 2. Mode Development (Client + Server + Shared hot-reload)
npm run dev

# 3. Mode Produksi Lokal (1 port untuk Client + Server + WebSocket)
npm run build
npm start
```

Untuk menyambungkan server lokal ke domain Anda via **Cloudflare Tunnel**:
```powershell
cloudflared tunnel run <NAMA_TUNNEL_ANDA>
```

---

## 🚀 Deploy ke Hugging Face Spaces (Docker — Gratis Tanpa Kartu Kredit)

Repo ini sudah menyertakan [`Dockerfile`](./Dockerfile) dan [`.dockerignore`](./.dockerignore) yang dikonfigurasi langsung untuk **Hugging Face Spaces (port `7860`, 2 vCPU, 16 GB RAM gratis)**.

1. Push repo ini ke **GitHub** terlebih dahulu.
2. Buat Space baru di [Hugging Face Spaces](https://huggingface.co/new-space) dengan pilihan:
   - **SDK:** `Docker` (Blank)
   - **Hardware:** `CPU basic · 2 vCPU · 16 GB RAM · Free`
3. Tautkan / push repo ke Hugging Face Space:
   ```powershell
   git remote add hf https://huggingface.co/spaces/<USERNAME>/<NAMA_SPACE>
   git push hf main
   ```
   > **Catatan Aset Gambar/Audio:** Folder `apps/server/data/uploads/` di-ignore di `.gitignore` agar push GitHub tetap ringan. Jika ingin seluruh artwork & audio kustom ikut tampil di Hugging Face Space, aktifkan `git lfs track "apps/server/data/uploads/**"` sebelum push ke Space.
4. Atur secret environment (`ADMIN_TOKEN` / `ADMIN_PASSWORD`, dll.) melalui **Settings → Variables and secrets** di Space Anda.

### Menjalankan via Docker Lokal (Opsional)
```powershell
docker build -t literary-board .
docker run -p 3001:7860 --env-file apps/server/.env literary-board
```

---

## 📁 Struktur Monorepo

```text
Cardgame/
├── packages/shared/   # Tipe data bersama, katalog faksi, kalkulasi skor, ending & sanitasi
├── apps/client/       # Frontend React + Vite + Tailwind + Audio Mixer + Vault 3D + Admin Studio
├── apps/server/       # Backend Express + Colyseus WebSocket + GameEngine + Data Store
├── docs/              # Aset dokumentasi & banner README
├── Dockerfile         # Build & runtime produksi (Hugging Face Spaces & Docker lokal)
└── .dockerignore      # Pengecualian file agar image Docker tetap bersih & cepat
```
