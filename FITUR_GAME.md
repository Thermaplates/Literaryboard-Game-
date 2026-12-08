# Dokumentasi Fitur Lengkap — Aetherboard Online (Literary Board)

Dokumen ini merangkum seluruh fitur, mekanik permainan, sistem Kosmik & Loop Abadi, arsitektur teknis, endpoint API, sistem audio dinamis, serta panel Admin yang terimplementasi di proyek **Aetherboard Online** (`aetherboard-online` v1.0.0).

---

## 1. Arsitektur Proyek (Monorepo npm Workspaces)

Proyek terdiri dari 3 paket utama yang saling terhubung:

- **`packages/shared` (`@aetherboard/shared`):** *Single source of truth* untuk tipe TypeScript (`types.ts`), katalog kartu & skala kosmik (`cards.ts`), kalkulasi skor & rantai elemen (`scoring.ts`), proyeksi privasi state per pemain (`privacy.ts`), sistem Perang Lord + Pohon Teknologi + Toko + Event Tech Stats (`conquest.ts`), dan katalog Audio Custom (`audio.ts`).
- **`apps/server` (`@aetherboard/server`):** Backend Node.js + Express + Colyseus (WebSocket multiplayer) + Multer upload, meliputi engine utama (`GameEngine.ts`), engine Perang Lord (`ConquestEngine.ts`), AI Bot (`BotController.ts`), manajemen room (`MatchRoom.ts`), autentikasi Admin PIN + localhost guard (`adminAuth.ts`), rate limiter (`rateLimit.ts`), dan penyimpanan JSON persisten (`FactionStore.ts`, `ConquestSettingsStore.ts`, `AudioSettingsStore.ts`).
- **`apps/client` (`@aetherboard/client`):** Frontend React + Vite + Tailwind CSS dengan *code-splitting* (`React.lazy` & `Suspense` di `App.tsx`) untuk memisahkan `GameBoard`, `ConquestBoard`, dan `AdminStudio`, dilengkapi renderer WebGL Shader, 3D tilt hologram, partikel cuaca/ambient ringan untuk HP, serta mesin Web Audio + HTML5 Audio (`sfx.ts`).

---

## 2. Mode Permainan, Lobi & Stabilitas Multiplayer

1. **Masuk Tamu, Lobi & Kontrol Room (`GuestEntry.tsx`, `Lobby.tsx`, `MatchRoom.ts`):**
   - **Multiplayer Online (2–6 Pemain):** Membuat room berkode 5 huruf acak atau bergabung via kode / `?room=KODE`.
   - **Daftar Room Online:** Room online yang masih berada di lobi dan memiliki kursi tersedia tampil di menu awal, dilengkapi jumlah pemain, mode, host, dan opsi All of One; daftar dapat dimuat ulang atau diperbarui otomatis. Room latihan/bot, pertandingan yang sudah dimulai, dan room penuh tidak ditampilkan.
   - **Password Room:** Saat membuat room online, host dapat menambahkan password 4–64 karakter. Room berpassword ditandai di daftar; pemain memasukkan password sebelum bergabung. Server menyimpan hash password, memvalidasinya saat join, dan tidak mengungkap password/hash dalam metadata publik.
   - **Mode Latihan Vs Bot AI (2–6 Pemain / 1–5 Bot):** Didukung 5 Bot (`Bot Aether`, `Bot Noctis`, `Bot Chronos`, `Bot Nyx`, `Bot Vesper`) dengan tingkat kesulitan **`casual`** dan **`tactical`**.
   - **Ubah Kapasitas Room di Lobi:** Host room online dapat mengganti batas pemain 2–6 tanpa membuat ulang room. Batas tidak dapat diturunkan di bawah jumlah pemain yang sudah bergabung; 2 pemain menggunakan Duel, sedangkan 3–6 pemain menggunakan Perang Lord.
   - **Rotasi Layar HP:** Kontrol Potret/Lanskap tersedia di lobi dan layar permainan. Memilih orientasi akan meminta browser membuka layar penuh dan mengunci orientasi bila perangkat mendukung; bila tidak, rotasi otomatis perangkat dapat digunakan.
   - **Tata Letak Potret HP:** Kontrol tambahan permainan diringkas dalam dropdown Menu; peta wilayah dan status Lord lebih ringkas, sementara baris papan kosong serta ukuran kartu tangan disesuaikan agar area permainan tidak terpotong.
   - Di samping **Vault Card**, tombol **Buff Faksi** menampilkan riwayat peningkatan faksi terpilih beserta kartu dan parameter yang berubah.
   - **Mode All of One (2P & 3–6P):** Toggle di halaman awal maupun Lobi untuk membentuk **deck 32 kartu acak gabungan seluruh faksi**, **12 kartu awal**, **3x Mulligan**, dan **+4 tarik kartu per ronde** dengan daur ulang kuburan otomatis.
   - **Sistem Ban Kartu (`BanCardsModal.tsx`):** Host di Lobi dapat mem-ban hingga **60 kartu** agar tidak masuk ke deck maupun efek pemanggilan faksi (kartu `ritualOnly` otomatis tersembunyi).
   - **Pemilihan Mode Otomatis:** **2 Pemain** → **Duel Klasik 1v1** (Best-of-3 Ronde, `GameBoard.tsx`); **3–6 Pemain** → **Perang Lord / Territory Conquest** (`ConquestBoard.tsx`, **5–10 Ronde**).
2. **Reconnect HP, Kick Host & Keluar Arena (`colyseusClient.ts`, `MatchRoom.ts`):**
   - *Auto-reconnect* dengan exponential backoff, keepalive `PING`, dan penyimpanan sesi lokal (`handleTempLeave` / reconnect otomatis hingga **180 detik** `RECONNECT_GRACE_SECONDS`) agar HP tidak ter-kick saat layar mati/pindah app.
   - **Kick Pemain (`KICK_PLAYER`):** Host dapat mengeluarkan pemain (di Lobi maupun saat terputus di tengah arena).
   - **Keluar Pertandingan (`FORFEIT_LEAVE`) & Mode Istirahat (*Break*):** Pemain dapat keluar kapan saja; fase `round_summary` dan `council_vote`/`tech_draft` menggunakan mode istirahat bebas batas waktu (`phaseDeadline: null`) hingga semua pemain siap.

---

## 3. Mekanik Kosmik, Elemen & Pertempuran Inti (`GameEngine.ts`, `scoring.ts`)

### A. Skala Kosmik, Baris, 20 Elemen & Rarity
- **Struktur Baris:** **Baris Depan (`front`)** dan **Baris Belakang (`back`)** berkapasitas normal **7 kartu/baris** (`MAX_ROW_CARDS`, menjadi `∞` saat Loop Abadi aktif).
- **Skala Kosmik (`COSMIC_POWER_THRESHOLD = 50`, `COSMIC_CONQUEST_MULT = 25`):** Kartu bertarung pada ratusan hingga ribuan poin. Seluruh bonus Arena (`+35`/`+60`), Cuaca (`±55`/`±70`/`+85`), Rantai Elemen (`+50`/`+35`), Jejak/Scars (`+50`/`+25`), Klaim Buruan (`+60`), Bluff Jujur (`+100`), Koalisi (`+60`), serta bonus Wilayah/Tech/Goblin/Toko ikut terskala otomatis.
- **20 Elemen Kartu & Chaos Surge:** `fire`, `steel`, `shadow`, `void`, `flesh`, `arcane`, `frost`, `storm`, `blood`, `aether`, `nature`, `venom`, `clockwork`, `psychic`, `earth`, `water`, `wind`, `sound`, `gravity`, dan `chaos`. Saat faksi Kosmik aktif, setiap unit yang turun memicu **Elemental Chaos Surge** unik sesuai elemennya (`ELEMENT_CHAOS_META`).
- **6 Anomali Kosmik (`COSMIC_ANOMALIES`):** Tiap ronde memilih 1 anomali acak (*Fluks Supernova*, *Singularitas Jurang*, *Pasang Gerhana Darah*, *Dilasi Krono*, *Retakan Anarki*, *Gravitasi Titan*).
- **5 Tingkat Rarity Berbeda Visual:** `common`, `rare`, `epic`, `legendary`, dan `mythic` (bingkai warna kontras, *foil*, serta ring aura khusus `Legendary` & `Mythic`, tetap ringan di perangkat HP).

### B. 5 Mekanik Strategis (Classic / Tactical / Custom)
1. **Rantai Elemen (`link`):** **Spatial Link** (elemen sama bersebelahan: `+50` Kosmik / `+2` Klasik) & **Elemental Resonance** (14 pasang elemen komplementer: `+35` Kosmik / `+1` Klasik).
2. **Overload (`overload`):** Jika total baris melampaui ambang (`450` / `350` saat Bloodmoon di Kosmik; `18` / `14` di Klasik), unit non-kebal terkuat terkena penalti (`-75` Kosmik / `-3` Klasik). Dicegah oleh `overloadImmune` atau `stabilize_row`.
3. **Scars (`scars`):** Unit terkuat tiap baris meninggalkan Jejak Elemen untuk ronde berikutnya (`+50` cocok / `+25` beda di Kosmik; `+2`/`+1` di Klasik).
4. **Phantom Bluff (`phantom`):** 1x/ronde menurunkan unit tertutup (`faceDown`) dengan klaim `strong` / `light`. Tantangan gagal memberi bonus (`+100` Kosmik / `+4` Klasik).
5. **Overclock (`overclock`):** 1x/pertandingan menjalankan 2 aksi berturut-turut dengan `chronoDebt` (-1 tarik kartu ronde berikut).

### C. Kemampuan Kartu & 13 Skill Pemimpin
- **39+ Efek Kartu (`CardEffectType`):** Mencakup buff baris/terkuat, serangan pilih target/baris, *Spy*, *Lock*, *Purify*, **Scorch Pilih Baris (`scorch_highest`)**, **Execute Pilih Unit (`execute_choose`)**, **Hancurkan 1 Baris Lawan (`destroy_enemy_row`)**, *Shield*, sinergi elemen/tag, Engine, *Stabilize*, *Bounty*, **Bangkitkan Kuburan Sendiri / Lintas Kuburan (Pilih Kartu)**, **Panggil dari Deck (Pilih Kartu)**, **Panggil Kartu Faksi (Pilih Kartu)**, **Klon Diri (`clone_self`)**, **Kutukan Transformasi (`curse_transform`)**, **Temporary Points (`grant_tp_row`)**, *Swap Power*, *Steal Buff*, *Berserk*, **Banish (`banish_choose`)**, **Curi Kartu Tangan (`steal_hand_card`)**, **Rebut Unit (`seize_unit_choose`)**, **Makan Sekutu (`consume_ally_choose`)**, **Makan Kartu Tangan (`devour_hand_choose`)**, **Nova Kosmik (`cosmic_nova`)**, **Ascend Kosmik (`cosmic_ascend`)**, **Pemutus Loop (`nullify_eternal_loop`)**, serta 7 kartu cuaca (`weather_frost`, `weather_rally`, `weather_corrosion`, `weather_eclipse`, `weather_bloodmoon`, `weather_storm`, `weather_clear`).
- **Status & Kata Kunci:** **Taunt (`taunt`)** (wajib diserang lebih dulu & menyerap debuff), **TP (`tempPower`)** (menahan damage & efek debuff), **Armor**, **Shield 1x**, **Resilient**, **Immune**, **Kebal Overload**, **Order** (`damage_enemy`, `buff_ally`, `armor_self`, `grant_tp_ally`, `clone_self`), dan **Deathwish** (`buff_neighbors`, `damage_enemy_top`, `draw_card`, `summon_graveyard`, `grant_tp_neighbors`).
- **13 Skill Pemimpin (`LEADER_EFFECT_META`):** `buff_front_all`, `buff_back_all`, `damage_top_clear`, `lightning_aoe_storm`, `bloodmoon_berserk`, `revive_graveyard_buff`, `eclipse_drain_all`, `shield_tp_bastion`, `imperial_decree_draw`, `void_scorch_oblivion`, `abomination_clone_plague`, `astra_lock_bounty`, dan `nusantara_garuda_rally`.

---

## 4. Rahasia Mode Wilayah: There is No God, Loop Abadi & The Null

1. **There is No God (`card_1795711636775` — Faksi Unity):**
   - **Aturan Kemunculan Berdasarkan Toggle Host:**
     - **Toggle ON di Mode Wilayah (`enableThereIsNoGod: true`):** Kartu *There is No God* **TIDAK muncul di Ronde 1**, melainkan **dijamin bangkit dan muncul di Ronde 5** ke salah satu Lord aktif yang sedang bertempur (dengan notifikasi event kosmis epik).
     - **Toggle OFF di Mode Wilayah (`enableThereIsNoGod: false`):** Tidak dijamin di ronde 5, melainkan kembali ke drop chance aslinya yang ultra-langka **0,05%** (`0.0005` / `THERE_IS_NO_GOD_DROP_CHANCE`).
     - **Mode Latihan (Practice Mode):** Jika toggle aktif, *There is No God* **langsung tersedia sejak Ronde 1** atau bisa langsung dimasukkan ke dek kustom.
   - **Deploy (`destroy_enemy_row` & `eternalLoop`):** Menghancurkan seluruh unit terbuka di 1 baris lawan pilihan (kecuali yang memiliki Shield atau Immune) dan mengaktifkan **Loop Abadi**:
     - Tak ada yang menang ketika semua pemain Pass (siklus terus berulang, `passed` direset, +3 kartu baru dibagikan).
     - Batas baris menjadi **tak terbatas (`∞`)**.
     - Tangan pemain yang kosong otomatis terisi ulang (`refillHandInEternalLoop`).
2. **The Null (`card_the_null` — Faksi `..` / Outer Void Pantheon):**
   - **Tak Ada di Mana Pun (`ritualOnly: true`):** Tidak masuk deck reguler, pool acak, Toko, atau daftar Ban.
   - **Syarat Pemanggilan (`getFactionApexCards`):** Saat Loop Abadi aktif, kumpulkan **Kartu Angka Tertinggi** dari faksi yang berbeda: **5 kartu tertinggi faksi berbeda** (Wilayah + All of One) atau kartu tertinggi semua faksi Lord aktif (Wilayah Biasa).
   - **Memutus Loop (`SUMMON_NULL` → `summonTheNull`):** Menurunkan **The Null** bernilai **`∞`** (`infinitePower: true`), membanish **There is No God** selamanya ke `banishedPile`, mengakhiri Loop Abadi, dan menyelesaikan ronde sebagai **Seri Kehampaan (`winnerSeatId: 'draw'`)** — **pemanggil The Null tidak dihitung menang**.
3. **Toggle Event Host Room (`enableThereIsNoGod`):**
   - Host room memiliki kendali penuh melalui saklar tombol di **Lobby Room** (`Lobby.tsx`) dan menu **Buat Room** (`GuestEntry.tsx`) untuk mengaktifkan atau menonaktifkan event *There is No God*.
   - Jika Nonaktif: *There is No God* tidak dijamin muncul dan memiliki drop chance ultra-langka 0,05%.
   - Jika Aktif: Di Mode Wilayah muncul di Ronde 5; di Mode Latihan langsung hadir di Ronde 1.

---

## 5. Mode Latihan Sandbox & Custom Deck Builder (`PracticeDeckModal.tsx`)

1. **Unlimited Gold (99.999G Koin Perang):**
   - Di Mode Latihan, saldo Lord otomatis dimulai dengan **99.999 Gold** di Toko Perang Wilayah (`ConquestEngine.ts`, `ShopModal.tsx`).
   - Pembelian item perbekalan tidak mengurangi saldo atau dibatasi gold, memungkinkan pengujian item tempur secara bebas tanpa batas.
2. **Bebas Racik Dek Sendiri (Custom Deck Builder):**
   - Pemain dapat memilih kartu sendiri dari seluruh 13 faksi game (260+ kartu) sebelum pertandingan dimulai.
   - Dilengkapi filter Faksi, Elemen, Rarity, pencarian kata kunci, serta tombol Preset Otomatis (*Preset Kosmik Pantheon* dan *Preset Mythic Apex*).
3. **Simulator Cuaca, Anomali Kosmik & Event Lingkungan:**
   - Pemain dapat memaksa cuaca arena tertentu (*Frost*, *Storm*, *Bloodmoon*, *Corrosion*, *Eclipse*, *Rally*).
   - Mengaktifkan anomali kosmik tertentu (*Supernova Flux*, *Abyssal Singularity*, *Blood Eclipse Tide*, *Chrono Dilation*, *Chaos Rift*, *Titanic Gravity*).
   - Menguji event Dewan Wilayah pilihan (*Goblin Boss Raid*, *Blizzard*, *Solar Flare*, dll.) secara instan untuk verifikasi meta dan kombo kartu.
4. **Guardrail Balancing Efek Ekstrem di Skala Kosmik:**
   - **`clone_self`:** Maksimal 1 klon aktif per baris, rasio power klon 75% dari unit asli, dan klon tidak dapat menggandakan diri. Order Clone Self hanya dapat dicoba sekali per unit per permainan, tidak dapat di-refresh oleh skill pemimpin, dan percobaan yang terhalang tidak memberi bonus power.
   - **`curse_transform`:** Mengutuk unit terkuat yang dipilih pada baris lawan, mengirimnya ke kuburan, lalu menggantinya dengan unit ber-power dasar terendah dari deck lawan. Buff permanen positif dan TP dipindahkan dengan batas gabungan 50% power dasar unit asal; Taunt aktif menyerap kutukan dan Shield menangkisnya.
   - **`seize_unit_choose`:** Terblokir penuh jika unit target memiliki **`Shield`** (perisai musuh pecah menangkis perebutan) atau berstatus **`Immune`** (Kebal), entitas unik/ritual kebal dari pencurian, batas ambang rebut di-clamp maksimal 300 di skala kosmik, dan bonus permanen unit tercuri dipangkas separuh untuk mencegah swing poin ganda yang timpang.
   - **`destroy_enemy_row`:** Pemusnahan baris umum tidak menembus pertahanan musuh: unit dengan **`Shield`** menyerap kehancuran (perisai pecah namun unit selamat) dan unit dengan **`Immune`** selamat dari pemusnahan baris.

---

## 5. Fitur Khusus Mode Perang Lord (3–6P Territory Conquest)

1. **1 Papan Melingkar dengan 3 Layout Uji Coba Live-Switchable:** `compact_ring`, `dual_ring`, dan `hybrid_ring`, plus fokus meja (`Maximize2`).
2. **Peta Wilayah, Koalisi & Eliminasi:** 12 wilayah bawaan dengan 6 pasif wilayah (`armor_first`, `extra_draw`, `starting_bonus`, `link_boost`, `weather_shield`, `spy_bounty`), Bonus Tuan Rumah (terskala di Kosmik), dan sistem Target Koalisi (`+60` di Kosmik / `+2` di Klasik). Admin dapat mengganti peta dengan gambar sendiri, menempatkan satu titik utama untuk tiap faksi serta titik netral, dan mengatur nama, arena, pasif, serta lagu tiap titik. Judul peta di gambar tetap terlihat; label nama wilayah dapat disembunyikan agar hanya titik yang tampak. Lagu titik diputar saat wilayah menjadi arena aktif, sementara peta bawaan menjadi fallback bila peta kustom belum lengkap.
3. **Toko Wilayah (`ShopModal.tsx`, `SHOP_CATALOG`):** 8 item ekonomi Koin Perang (*Pasokan Darurat*, *Bayaran Lintas Faksi*, *Panji Perang +75*, *Benteng Zirah +60 Armor & Shield*, *Kitab Riset +1 TP*, *Segel Kirim*, *Bom Goblin -150 HP Boss / -75 Dmg*, *Jimat Penolak Badai*).
4. **Berbagi Kartu (`SHARE_CARD`):** Di room >2 pemain, kirim 1 kartu/ronde ke Lord aktif lain tanpa menghabiskan giliran (rahasia terjaga dari pihak ketiga).
5. **Event Lingkungan, Goblin Boss Raid & Pohon Teknologi (`ConquestEventsStudio.tsx`, `TechPanelModal.tsx`):** Boss Arena & NPC dinamis yang reward/damage-nya ikut terskala di arena Kosmik, Pohon Teknologi 3 jalur × 3 tier per faksi, dan mutasi stat Event Random.

---

## 6. Sistem Musik & Efek Suara Custom Dinamis (`sfx.ts`, `audio.ts`)

- **Hierarki Prioritas Bertingkat:** Level 1 SFX per kartu/pemimpin → Level 2 `cardLegendary` → Level 3 `elementSfx` (seluruh **20 elemen**) → Level 4 Global Slot (**27 slot SFX**) → Level 5 Web Audio Synth fallback.
- **5 Konteks BGM Loop:** `lobby`, `battle`, `goblin`, `council`, dan `victory`. Lagu wilayah kustom menjadi override saat wilayah tersebut menjadi arena aktif dan kembali ke konteks BGM biasa setelahnya.

---

## 7. Admin Creator Studio (`/admin`) & Data Faksi Aktif

Dilindungi **PIN Admin** (`x-admin-pin`) + localhost guard + rate limiter:
- **Tab `Faksi & Kartu` (`AdminStudio.tsx`):** Editor lengkap statistik, 20 elemen, rarity, 38+ efek, Order, Deathwish, Armor/Shield/Resilient/Immune/OverloadImmune/Taunt/TP, serta kontrol **Atribut Khusus & Ritual** (`ritualOnly`, `infinitePower`, `conquestOnly`, `oncePerMatch`, `rareDropChance %`).
- **Tab `Perang Lord & Peta Wilayah`:** Pengaturan umum, Boss/NPC, Event, serta subtab **Peta Kustom** (`ConquestMapStudio.tsx`) untuk mengunggah gambar, menempatkan titik utama berdasarkan faksi dan titik netral, mengatur efek wilayah, memilih tampil/sembunyi nama titik, serta mengunggah/preview lagu. **Tab `Audio & Musik`** (`AudioStudioPanel.tsx`) mengelola BGM/SFX global.
- **Tab `Balancing & Telemetry` (`TelemetryStudioPanel.tsx`):** Pemantauan data pertandingan real-time meliputi: Leaderboard Win-Rate per faksi (dengan indikator status balancing: seimbang, perlu monitor, atau butuh buff), Top 10 Kartu Paling Sering Di-Ban, Top 10 Kartu Paling Sering Dimainkan, durasi rata-rata per ronde dan match, serta pencatatan skor puncak rekor ronde. Dilengkapi tombol Reset Data Telemetry.
- **Tab `Riwayat Buff/Nerf/Adjust`:** Perubahan parameter gameplay pada kartu dan skill pemimpin dinilai otomatis saat data disimpan, di-import, dihapus, atau di-reset. Kenaikan nilai yang memperkuat pemilik kartu menjadi `BUFF`, penurunan menjadi `NERF`, sedangkan perubahan campuran atau mekanik yang tidak punya arah kekuatan pasti menjadi `ADJUST`; perubahan kosmetik tidak dicatat. Ringkasan status faksi mengikuti perubahan kartu/pemimpinnya. Riwayat disimpan di `apps/server/data/balance_history.json`, dapat difilter berdasarkan status dan objek, dan status faksi tampil sebagai badge di pemilih faksi Lobi.

### Faksi Aktif (`apps/server/data/factions.json` — 13 Faksi, umumnya 20 kartu reguler; Mitologi Tiongkok memiliki 22)
1. `faction_lovecraft` — **H.P. Lovecraft** (*Cthulhu Mythos*)
2. `faction_kosemen` — **C. M. Kösemen** (*All Tomorrows*)
3. `faction_1795711636775` — **Unity** (*Another Damned Earth*) — memuat *There is No God*
4. `faction_1795805362447` — **Geoffrey of Monmouth** (*Historia Regum Britanniae*)
5. `faction_greek` — **Mitologi Yunani**
6. `faction_norse` — **Mitologi Nordik**
7. `faction_egypt` — **Mitologi Mesir**
8. `faction_maya` — **Mayan myth**
9. `faction_japan` — **Mitologi Jepang**
10. `faction_china` — **Mitologi Tiongkok**
11. `faction_cosmic_gods` — **..** (*Outer Void Pantheon*) — 20 kartu reguler + 1 kartu ritual **The Null** (`card_the_null`)
12. `faction_disturbing` — **Terrifying Creature** (*Cryptid & Body Horror Bestiary*)
13. `faction_nusantara` — **Mitologi Nusantara**

---

## 8. Endpoint HTTP & WebSocket Ringkas

- **Publik:** `GET /api/health`, `GET /api/rooms`, `GET /api/factions`, `GET /api/balance-status`, `GET /api/factions/:factionId/buffs`, `GET /api/conquest-settings`, `GET /api/audio-settings`, `GET /api/telemetry`, statis `/uploads/(art|borders|backs|audio)/*`.
- **Admin (`/api/admin/*` + `x-admin-pin`):** `/verify`, `/factions(/:id)`, `/balance-history`, `/export`, `/import`, `/reset-seed`, `/conquest-settings(/reset)`, `/audio-settings(/reset)`, `/telemetry(/reset)`, `/upload/:kind`.
- **WebSocket Colyseus (`MatchRoom`):** `SET_FACTION`, `SET_CONFIG`, `TOGGLE_READY`, `MULLIGAN_SWAP`, `MULLIGAN_CONFIRM`, `PLAY_CARD`, `PASS`, `USE_LEADER_SKILL`, `ACTIVATE_OVERCLOCK`, `ACTIVATE_ORDER`, `CHALLENGE_PHANTOM`, `SUMMON_NULL`, `SEND_EMOTE`, `CAST_VOTE`, `SEND_DIPLOMACY`, `MARK_COALITION`, `PICK_TECH`, `UNLOCK_TECH_NODE`, `SHARE_CARD`, `BUY_SHOP_ITEM`, `KICK_PLAYER`, `FORFEIT_LEAVE`, `PING`, `ROUND_CONTINUE`, `REMATCH`, `RETURN_TO_LOBBY`.
