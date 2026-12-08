# Spesifikasi Aturan Main, Skema Data 2-Layer & Starter Factions (`cards_and_rules.md`)

Dokumen ini mendefinisikan aturan inti, 5 mekanik eksperimen modular, urutan perhitungan skor deterministik, skema JSON untuk **Creator Studio (`/admin`)**, dan 2 faksi penulis bawaan (*starter seed*): **H.P. Lovecraft (*Cthulhu Mythos*)** dan **C. M. Kösemen (*All Tomorrows*)**.

## 1. Aturan Inti (Aktif di Semua Preset)

- **Format Duel**: 1v1, **Best of 3** (meraih 2 Permata Ronde = menang duel; skor seri di akhir ronde memberi 1 permata ke kedua pemain).
- **Deck & Penarikan Kartu**: Ukuran deck faksi standar **16 kartu** (bisa ditambah lewat `/admin`, minimal 12 kartu agar valid dimainkan). Awal Ronde 1 tarik **8 kartu** + **Mulligan** (maks. 2 tukar). Awal Ronde 2 & 3 tarik **+2 kartu** (dikurangi jika terkena *Chrono Debt*).
- **Papan 2 Baris**: **Baris Depan** (`front`) dan **Baris Belakang** (`back`).
- **Giliran & Pass**: Ronde 1 undian acak; Ronde 2 & 3 pemenang ronde sebelumnya jalan lebih dulu. Di tiap giliran, mainkan 1 kartu atau pilih **Pass Ronde**. Skill Pemimpin bisa dipakai bersamaan dalam giliran yang sama.
- **Kondisi Arena Ronde (Acak di Awal Ronde)**:

| ID Arena | Nama Arena | Efek Global Selama Ronde |
| :--- | :--- | :--- |
| `neutral` | Perpustakaan Hening | Tidak ada modifikasi poin tambahan |
| `front_boost` | Arena Membara | Semua unit terbuka di Baris Depan `+1` poin |
| `back_boost` | Menara Angin | Semua unit terbuka di Baris Belakang `+1` poin |
| `underdog` | Kabut Penyeimbang | Semua unit terbuka dengan nilai dasar `≤ 4` mendapat `+2` poin |

## 2. Spesifikasi 5 Mekanik Eksperimen Modular

| Flag | Nama Mekanik | Aturan Eksak & Edge-Case | Indikator UI |
| :--- | :--- | :--- | :--- |
| `overload` | Timbangan Papan (*Overload*) | Jika total poin mentah satu baris `> 18`, 1 unit terbuka dengan poin efektif tertinggi di baris itu kena penalti `-3` (tie-breaker: paling kiri; skor minimal `1`). | Lencana `⚡ OVERLOAD` + border merah berdenyut |
| `scars` | Bekas Jejak Ronde (*Board Scars*) | Di akhir Ronde 1 & 2, unit terbuka terkuat tiap baris meninggalkan jejak elemen (`fire`/`steel`/`shadow`). Unit pertama yang masuk ke baris berjejak menyerapnya: `+2` permanen (elemen cocok) atau `+1` (beda elemen), lalu jejak hilang. | Lencana `✨ Jejak [Elemen]` pada header baris |
| `phantom` | Kartu Tertutup (*Phantom Bluff*) | Maks. **1x per ronde**. Unit non-Spy boleh ditaruh tertutup (`faceDown: true`, poin sementara `0`) dengan klaim `strong` (jujur jika base `≥ 6`) atau `light` (jujur jika base `≤ 5`). Lawan boleh klik untuk **Tantang (aksi bebas)**: bohong → hangus; jujur → terbuka dengan `+4` bonus permanen. Jika tidak ditantang, terbuka normal di akhir ronde. | Kartu tertutup dengan label klaim + aksi `"Tantang!"` |
| `overclock` | Hutang Ronde (*Chrono Overclock*) | Maks. **1x per duel** (syarat: minimal 2 kartu di tangan). Mainkan **2 kartu berturut-turut** dalam 1 giliran; konsekuensinya `chronoDebt += 1` (jatah tarik kartu ronde berikutnya berkurang 1). | Tombol `⏱ Overclock` + lencana `Hutang -1` |
| `link` | Ikatan Posisi (*Spatial Link*) | Jika unit terbuka bersebelahan langsung (kiri/kanan) dengan unit terbuka berelemen sama di baris yang sama, masing-masing mendapat `+2`. Unit *Spy* disisipkan di indeks tengah baris lawan (`Math.floor(len / 2)`) untuk memutus ikatan. | Aura cyan + lencana `LINK +2` |

## 3. Urutan Evaluasi Skor Deterministik

Fungsi `computeRowBreakdown` di `packages/shared` menghitung poin tiap unit terbuka secara berurutan:
1. `base = card.power + card.permanentBonus + card.revealBonus`
2. Tambah bonus **Kondisi Arena Ronde** (`+1` / `+2`)
3. Tambah efek **Cuaca Baris** (`rally: +2`, `frost: -2`)
4. Tambah **Spatial Link** (`+2` jika aktif & bertetangga se-elemen)
5. Terapkan batas bawah: `subtotal = Math.max(1, subtotal)`
6. Cek **Overload** (jika aktif & jumlah `subtotal` baris `> 18`, kurangi `3` dari 1 unit terbuka tertinggi, minimal `1`)

## 4. Kontrak Data Faksi & Kartu 2-Layer (`data/factions.json`)

Skema ini digunakan oleh server, client, dan **Creator Studio Panel (`/admin`)** agar kamu bisa menambah faksi, pemimpin, dan kartu tanpa menyentuh kode:

```ts
export type ElementType = 'fire' | 'steel' | 'shadow';
export type RowSlot = 'front' | 'back' | 'any';
export type CardType = 'unit' | 'weather';

export type LeaderEffectType =
  | 'buff_front_all'      // +value permanen ke semua unit terbuka Baris Depan sendiri
  | 'buff_back_all'       // +value permanen ke semua unit terbuka Baris Belakang sendiri
  | 'damage_top_clear';   // -value ke unit terkuat lawan + bersihkan frost sendiri

export type CardEffectType =
  | 'none'
  | 'buff_row_all'        // +effectValue ke semua sekutu lain sebaris
  | 'buff_row_top'        // +effectValue ke 1 sekutu terkuat sebaris
  | 'damage_enemy_top'    // -effectValue ke unit terbuka terkuat lawan
  | 'spy_draw'            // Masuk ke tengah baris lawan, pemilik tarik +effectValue kartu
  | 'weather_frost'       // Terapkan frost (-2) ke baris target lawan
  | 'weather_rally'       // Terapkan rally (+2) ke baris target sendiri
  | 'weather_clear';      // Hapus seluruh cuaca di papan

export interface FactionDefinition {
  id: string;
  authorName: string;              // Contoh: "H.P. Lovecraft"
  universeTitle: string;           // Contoh: "Cthulhu Mythos"
  description: string;
  themeColor: string;              // Hex warna utama faksi
  accentColor: string;             // Hex warna aksen faksi
  defaultBorderImageUrl?: string;  // Layer 2 default (PNG transparan) untuk semua kartu faksi
  leader: {
    id: string;
    name: string;
    skillName: string;
    scope: 'match' | 'round';
    effect: LeaderEffectType;
    effectValue: number;
    artImageUrl?: string;          // Opsional: potret pemimpin
    description: string;
  };
  cards: CardDefinition[];
}

export interface CardDefinition {
  id: string;
  name: string;
  type: CardType;
  row: RowSlot;
  power: number;
  element: ElementType;
  effect: CardEffectType;
  effectValue: number;             // Parameter angka efek (misal 1, 2, 3)
  artImageUrl?: string;            // Layer 1: gambar karakter/ilustrasi (diunggah via /admin)
  borderImageUrl?: string;         // Layer 2: override border khusus kartu (opsional)
  description: string;
}
```

## 5. Starter Seed Faksi 1 — H.P. Lovecraft (*Cthulhu Mythos*)

- **Tema Warna**: `#0F292E` (Abyss Teal) & `#D4A351` (Eldritch Gold)
- **Pemimpin**: **H.P. Lovecraft** — *Panggilan R'lyeh* (`1x per Duel`, `buff_front_all`, nilai `3`: memberi `+3` permanen ke semua unit terbuka di Baris Depan sendiri)
- **Daftar 16 Kartu Bawaan** (`artImageUrl` dan `borderImageUrl` kosong secara default, siap kamu unggah di `/admin`):

| ID | Nama Kartu | Tipe | Baris | Poin | Elemen | Efek (`effectValue`) |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| `lov_cthulhu` | Great Cthulhu | Unit | Depan | 9 | Bayangan | `none` (0) |
| `lov_starspawn` | Star-Spawn | Unit | Depan | 8 | Api | `none` (0) |
| `lov_shoggoth` | Shoggoth | Unit | Depan | 7 | Bayangan | `none` (0) |
| `lov_deepone` | Deep One Raider | Unit | Depan | 5 | Baja | `buff_row_all` (1) |
| `lov_nyarla` | Nyarlathotep | Unit | Belakang | 6 | Bayangan | `none` (0) |
| `lov_migo` | Mi-Go Scientist | Unit | Belakang | 5 | Api | `damage_enemy_top` (2) |
| `lov_cultist` | Cultist of R'lyeh | Unit | Belakang | 4 | Baja | `damage_enemy_top` (2) |
| `lov_elderthing` | Elder Thing | Unit | Belakang | 4 | Api | `buff_row_all` (1) |
| `lov_scholar` | Miskatonic Scholar | Unit | Belakang | 3 | Baja | `buff_row_top` (2) |
| `lov_nightgaunt` | Night-Gaunt | Unit | Bebas | 6 | Bayangan | `none` (0) |
| `lov_tindalos` | Hound of Tindalos | Unit | Bebas | 5 | Bayangan | `damage_enemy_top` (3) |
| `lov_byakhee` | Byakhee | Unit | Bebas | 4 | Api | `none` (0) |
| `lov_ghoul` | Pickman's Ghoul | Unit | Depan (Lawan) | 3 | Bayangan | `spy_draw` (1) |
| `lov_innsmouth` | Kabut Innsmouth | Medan | Baris Lawan | 0 | Bayangan | `weather_frost` (2) |
| `lov_necro` | Ritual Necronomicon | Medan | Baris Sendiri | 0 | Api | `weather_rally` (2) |
| `lov_eldersign` | Tanda Elder Sign | Medan | Seluruh Papan | 0 | Baja | `weather_clear` (0) |

## 6. Starter Seed Faksi 2 — C. M. Kösemen (*All Tomorrows*)

- **Tema Warna**: `#2B1419` (Crimson Nebula) & `#E5C9A8` (Bone Ivory)
- **Pemimpin**: **C. M. Kösemen** — *Rekayasa Genetik Qu* (`1x per Ronde`, `damage_top_clear`, nilai `2`: memberi `-2` ke unit terbuka terkuat lawan & membersihkan `frost` di baris sendiri)
- **Daftar 16 Kartu Bawaan** (seimbang simetris dengan Faksi 1; gambar karakter & border siap kamu unggah lewat `/admin`):

| ID | Nama Kartu | Tipe | Baris | Poin | Elemen | Efek (`effectValue`) |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| `kos_qu` | The Qu | Unit | Depan | 9 | Api | `none` (0) |
| `kos_sauro` | Saurosapient Rider | Unit | Depan | 8 | Api | `none` (0) |
| `kos_gravital` | Gravital Sphere | Unit | Depan | 7 | Baja | `none` (0) |
| `kos_killerfolk` | Killer Folk | Unit | Depan | 5 | Baja | `buff_row_all` (1) |
| `kos_astero` | Asteromorph | Unit | Belakang | 6 | Bayangan | `none` (0) |
| `kos_ruinhaunter` | Ruin Haunter | Unit | Belakang | 5 | Api | `damage_enemy_top` (2) |
| `kos_toolbreeder` | Tool Breeder | Unit | Belakang | 4 | Baja | `damage_enemy_top` (2) |
| `kos_satyriac` | Satyriac Bard | Unit | Belakang | 4 | Api | `buff_row_all` (1) |
| `kos_modular` | Modular Colony | Unit | Belakang | 3 | Baja | `buff_row_top` (2) |
| `kos_symbiote` | Symbiote Host | Unit | Bebas | 6 | Bayangan | `none` (0) |
| `kos_asymmetric` | Asymmetric Stalker | Unit | Bebas | 5 | Bayangan | `damage_enemy_top` (3) |
| `kos_ptero` | Pterosapien | Unit | Bebas | 4 | Api | `none` (0) |
| `kos_colonial` | Colonial Watcher | Unit | Depan (Lawan) | 3 | Bayangan | `spy_draw` (1) |
| `kos_mutation` | Mutasi Paksa Qu | Medan | Baris Lawan | 0 | Bayangan | `weather_frost` (2) |
| `kos_evolution` | Evolusi Terpadu | Medan | Baris Sendiri | 0 | Api | `weather_rally` (2) |
| `kos_stasis` | Stasis Kosmik | Medan | Seluruh Papan | 0 | Baja | `weather_clear` (0) |