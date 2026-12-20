# Panduan Membuat Skill & Rumus — Champions Mode

Dokumen ini menjadi referensi lengkap untuk merancang kartu skill kustom (`ChampionSkillCard`) di **Admin Panel → Champions Raid**, sesuai implementasi aktual di:
- `packages/shared/src/champions/types.ts`
- `packages/shared/src/champions/generator.ts`
- `packages/shared/src/champions/roguelike.ts`
- `apps/server/src/champions/ChampionsRoom.ts`

---

## 1. Field Rumus & Sintaks yang Didukung

Ada **4 field rumus** pada setiap kartu skill:

| Field | Fungsi |
| :--- | :--- |
| `damageFormula` | Damage utama (mengikuti `damageType`: `physical`, `magic`, atau `true`). |
| `magicDamageFormula` | Tambahan damage magic (atau ikut dikonversi menjadi **Physical** jika `convertMagicToPhysical: true`). |
| `blockFormula` | Jumlah **Block / Perisai** yang diberikan ke target. |
| `healFormula` | Jumlah pemulihan **HP** yang diberikan ke target. |

**Sintaks yang didukung oleh parser aman (`evaluateFormula`):**
- Bilangan bulat & desimal: `440`, `1.5`, `2.75`
- Operator aritmatika: `+`, `-`, `*`, `/` dan tanda kurung `( ... )`
- Notasi dadu RPG: `1d6`, `2d8`, `2d12`, `3d10` (contoh: `2d8 * 55`)
- Variabel huruf besar (lihat Bagian 2)
- **Dilarang:** ekspresi JavaScript bebas (akan ditolak oleh `validateChampionsConfig`).

---

## 2. Daftar Variabel Rumus (`getFormulaVars`)

| Variabel | Nilai Saat Pertempuran |
| :--- | :--- |
| `PWR` | Power asli kartu dari Vault (sudah melalui `clampVaultPower`). |
| `ATK` | Physical Attack Champion saat ini. |
| `MAG` | Magic Power Champion saat ini. |
| `ARM` / `ARMOR` | Armor fisik Champion saat ini. |
| `MRES` | Magic Resist Champion saat ini. |
| `HP` | HP Champion saat ini. |
| `MAX_HP` | Maksimum HP Champion saat ini. |
| `BLK` | Block aktif Champion saat ini. |
| `WAVE` | Stage ekspedisi yang sedang berlangsung (mis. `1`–`22`). |
| `X` | Jumlah sumber daya yang dikorbankan untuk kartu **X-Cost** (`1` jika bukan X-Cost). |

> Alias kompatibilitas yang juga berisi nilai `PWR`: `STR`, `AGI`, `VIT`, `INT`, `WIS`, `CHA`, `LCK`, `BONUS`.

---

## 3. Kategori, Biaya & X-Cost

### `category`
- `attack` — serangan fisik/utama
- `defend` — pertahanan / perisai
- `skill` — utilitas / buff / heal / kontrol
- `spell` — mantra / magic (default `damageType` = `magic`; memicu resonansi pasif **Mage**: +1 Earth Essence & +1 combo)

### `energyCost`
- Wajib angka antara **`0`–`10`**.

### `costType`
| Nilai | Mekanisme Pembayaran |
| :--- | :--- |
| `mana` | Energy / Mana standar tiap giliran. |
| `health` | Mengorbankan **`5% × cost`** dari `MAX_HP` (HP tidak bisa turun di bawah `1`). |
| `essence` | Mengonsumsi **Earth Essence** (1 per satuan cost). |
| `poison` | Mengonsumsi **`5 × cost`** tumpukan **Poison** milik sendiri. |

### `isXCost`
- Jika `true`, kartu menghabiskan **seluruh sisa sumber daya** sesuai `costType` (`mana` → 0, `essence` → 0, `poison` → sisa `% 5`).
- Bila rumus **tidak** menulis variabel `X`, hasil rumus otomatis dikalikan dengan `xAmount`.

---

## 4. Target (`target`)

| Nilai | Perilaku |
| :--- | :--- |
| `single_enemy` | Menyerang 1 musuh. Musuh Baris Belakang terlindungi Garda Depan kecuali `pierceFrontRow: true`, role penembus, rune/item pierce. |
| `front_enemy` | Wajib menarget musuh Baris Depan (jika masih ada). |
| `enemy_front_row` | Menyerang seluruh musuh di Baris Depan. |
| `enemy_back_row` | Menyerang seluruh musuh di Baris Belakang. |
| `enemy_chosen_row` | Memilih 1 baris (Depan **atau** Belakang) lalu menghantam seluruh musuh di baris tersebut. |
| `all_enemies` | Menyerang seluruh musuh yang masih hidup. |
| `self` | Menarget diri sendiri. |
| `single_ally` | Menarget 1 sekutu hidup (default ke diri sendiri jika tidak dipilih). |
| `all_allies` | Menarget seluruh sekutu yang masih hidup. |

---

## 5. Tipe Damage & Mekanik Khusus

- **`damageType`**: `physical` | `magic` | `true`
  - Default otomatis: `spell` → `magic`, selainnya → `physical`.
- **`convertMagicToPhysical`**: `boolean`
  - Jika `true`, seluruh `magicDamageFormula` (atau `MAG * 1.5` jika `magicDamageFormula` kosong) digabung ke `physical` damage.
- **`pierceFrontRow`**: `boolean`
  - Mengabaikan perlindungan Garda Depan sehingga bisa langsung menembak Baris Belakang.
- **`isPowerCard`**: `boolean`
  - Menandai kartu sebagai **Ultimate** (`★ ULT`).
- **`burnAfterPlay`**: `boolean`
  - Kartu dipindah ke *burnedPile* setelah dimainkan (kecuali dipasang `eternal_rune`).
- **`copiesInDeck`**: `number`
  - Jumlah salinan kartu ini di deck awal Champion.

---

## 6. Kombo Warna (Flame) & Efek Tambahan

### `comboColor` & `comboValue`
| Warna | Atribut | Efek Milestone Tiap 3 Poin |
| :--- | :--- | :--- |
| `green` | AGI | **+1 Draw** per kelipatan 3 poin. |
| `blue` | INT | **+1 EN & +1 Earth Essence** per kelipatan 3 poin. |
| `red` | STR | **+450 Block** & pengali DMG (`×1.25` di 3, `×1.4` di 6, `×1.65` di 9). |
| `purple` | Pure | Netral — melanjutkan rantai warna apa pun tanpa memutus kombo. |

- **`comboValue`**: poin kombo yang ditambah tiap kali kartu dimainkan (default: `2` untuk cost ≥ 2 atau `isPowerCard`, selainnya `1`).
- **Party Flame Resonance**: jika ≥ 2 pemain mencapai milestone warna sama dalam 1 ronde, seluruh party menerima bonus resonansi.

### Field Efek Instan Tambahan
- `drawCards`: menarik kartu tambahan.
- `gainEnergy`: menambah Energy/Mana.
- `gainEssence`: menambah Earth Essence.
- `gainSelfPoison`: menambah tumpukan Poison pada diri sendiri (berguna untuk build Venomancer / Poison cost).

---

## 7. Daftar Lengkap Status (`applyStatus` & `statusDuration`)

- **Debuff / Crowd Control:** `poisoned`, `burning`, `frozen`, `stunned`, `bleeding`, `weakened`, `cursed`, `vulnerable`, `silenced`, `marked`
- **Buff / Utility:** `blessed`, `shielded`, `thorns`, `regen`, `enraged`, `stealth`, `taunt`

---

## 8. Gambar Kartu & VFX

- `artUrl`: URL gambar kartu (`/uploads/art/...`). Jika dikosongkan, otomatis memakai mapping bawaan dari `getBuiltInSkillCardArtUrl`.
- `artPositionX`, `artPositionY`, `artScale`: pengaturan *framing* gambar di dalam bingkai kartu.
- `vfxPresetId`: ID preset dari **Admin VFX Studio**. Jika dikosongkan, otomatis memakai preset bawaan dari `getDefaultSkillVfxPresetId`.

---

## 9. Contoh Template Kartu Skill Siap Pakai

| Tipe Skill | Konfigurasi Utama | Contoh Rumus |
| :--- | :--- | :--- |
| **Slash (Basic Attack)** | `attack`, `single_enemy`, `1 EN`, `red` | `damageFormula`: `ATK * 1.4 + PWR * 2 + 1d8 * 40` |
| **Shot (Pierce Back Row)** | `attack`, `single_enemy`, `pierceFrontRow: true`, `green` | `damageFormula`: `PWR * 2 + 1d10 * 55` |
| **Ultimate Baris (gaya Excalibur)** | `attack`, `enemy_chosen_row`, `isPowerCard: true`, `convertMagicToPhysical: true` | `damageFormula`: `ATK * 3 + 2d12 * 60`<br>`magicDamageFormula`: `MAG * 2.5` |
| **Aegis (Shield Party)** | `defend`, `all_allies`, `applyStatus: shielded`, `statusDuration: 2` | `blockFormula`: `PWR * 2 + ARM * 2 + 440 + 1d8 * 45` |
| **Heal / Support** | `skill`, `all_allies`, `applyStatus: regen`, `statusDuration: 2` | `healFormula`: `MAG * 2 + MAX_HP * 0.12 + 1d8 * 40` |
| **True Damage Burst** | `spell`, `damageType: true`, `all_enemies`, `blue` | `damageFormula`: `ATK * 2 + MAG * 2.5 + 2d10 * 50` |
| **Kartu X-Cost** | `isXCost: true`, `costType: mana` | `damageFormula`: `(ATK * 1.8 + 1d10 * 40) * X` |
| **Poison Sacrifice** | `costType: poison`, `energyCost: 1`, `damageType: magic` | `damageFormula`: `MAG * 2.4 + PWR * 2.2 + 2d8 * 50` |

---

## 10. Checklist Validasi & Deploy

1. Pastikan `name` tidak kosong dan `energyCost` berada di rentang **`0`–`10`**.
2. Pastikan seluruh rumus lolos validasi `validateChampionsConfig` saat menyimpan di Admin Panel.
3. Jika menambahkan gambar kartu atau sprite VFX baru di `apps/server/data/uploads/art/`, jalankan:
   ```bash
   npm run check:uploads
   ```
   untuk memastikan tidak ada file yang hilang atau belum ter-commit sebelum push ke `main`/`dev`.
