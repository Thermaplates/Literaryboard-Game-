import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatPatchVersion,
  type PatchNoteCategory,
  type PatchNoteEntry,
  type PatchNoteItem,
} from '@aetherboard/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
export const PATCH_NOTES_FILE = path.join(DATA_DIR, 'patch_notes.json');

const VALID_CATEGORIES = new Set<PatchNoteCategory>(['new', 'buff', 'nerf', 'adjust']);

function isPatchNoteItem(value: unknown): value is PatchNoteItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.category === 'string' &&
    VALID_CATEGORIES.has(item.category as PatchNoteCategory) &&
    typeof item.target === 'string' &&
    typeof item.summary === 'string'
  );
}

function isPatchNoteEntry(value: unknown): value is PatchNoteEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.patchNumber === 'number' &&
    typeof entry.version === 'string' &&
    typeof entry.title === 'string' &&
    typeof entry.summary === 'string' &&
    typeof entry.publishedAt === 'string' &&
    Array.isArray(entry.items) &&
    entry.items.every(isPatchNoteItem)
  );
}

export const INITIAL_PATCH_NOTES: PatchNoteEntry[] = [
  {
    id: 'patch-6-06-1912-226',
    patchNumber: 6,
    version: '6.06.1912.226',
    title: 'Champions Raid Vilia Mode, Roguelike 22 Stage, PixiJS VFX Studio, Ascension & Co-op Revamp',
    summary:
      'Rilis penuh mode baru Champions Raid Vilia (1–6P Co-op) terinspirasi Ancient Gods, Unified PixiJS/2D VFX Studio (60 FPS & Sprite Sheet), ekspansi masif Status/Rune/Passive/Item/Event, Boss Multi-Phase dengan Charge Interrupt, Ascension Lv.0–10, Hall of Fame, Solo Save/Resume, Spectator Mode, BGM/SFX dinamis, serta keamanan & reconnect 180s setara Mode Wilayah.',
    publishedAt: '2026-12-19T00:00:00.000Z',
    items: [
      {
        category: 'new',
        target: 'Mode Baru: Champions Raid Vilia (1–6 Pemain Co-op)',
        summary:
          'Gunakan kartu Mythic, Legendary & Epic dari Vault sebagai Champions (6 Role: Tank, Fighter, Marksman, Assassin, Mage, Support) dengan skala HP/Damage ribuan hingga puluhan ribu, deck kartu skill per-karakter, serta sistem Drag-to-Cast berarah.',
      },
      {
        category: 'new',
        target: 'Ekspedisi Roguelike 20–22 Stage & Boss 3 Tingkat',
        summary:
          'Pilih 1 dari 3 jalur acak tiap tahap menuju Mid-Boss (Epic), Late-Boss (Legendary), dan Final Boss (Mythic) dilengkapi Safe Zone Api Unggun, Pasar Pengembara, Altar Rune, serta animasi kemenangan light-dissolve & scoreboard.',
      },
      {
        category: 'new',
        target: 'Sistem Cost, Kombo Api 4 Warna & Ekspansi Konten Besar',
        summary:
          '4 jenis Cost (Mana, Health 5% HP, Earth Essence, Poison 5x + X-Cost), rantai Kombo Api (Hijau/Biru/Merah/Ungu), serta ekspansi penuh: 17 Status Efek, 16 Rune/Gem (maks 2/kartu tanpa tertimpa), 16 Run Passive, 13 Item Ekspedisi, 22 Kartu Lintas Panteon, dan 12 Event Naratif.',
      },
      {
        category: 'new',
        target: 'Unified VFX Studio (PixiJS WebGL + Canvas 2D + Sprite Sheet)',
        summary:
          'Editor animasi ala RPG Maker (hingga 60 FPS, lintasan proyektil straight/arc/meteor/beam/wave, sprite sheet grid custom, dan efek prosedural baru: claw_rend, lightning_strike, pierce_thrust, frost_shatter, fang_bite, arcane_sigil, earth_shatter). Lazy-loaded agar tetap ringan.',
      },
      {
        category: 'new',
        target: 'Co-op Revamp: Passive Bawaan Role, Taunt, Revive, Party Resonance & Boss Multi-Phase',
        summary:
          '6 Passive bawaan role kini aktif di arena. Hadir status Taunt, kartu/item Revive (Phoenix Revival & Bulu Phoenix), Party Flame Resonance lintas pemain, tukar baris di Api Unggun, berbagi Gold/Item di Safe Zone, serta Boss Fase 2 (≤50% HP) yang memanggil minion & melakukan Charge Skill yang bisa di-Interrupt (Stun/Silence/pecah Shield).',
      },
      {
        category: 'new',
        target: 'Ascension Lv.0–10, Hall of Fame, Save/Resume Solo & Mode Spectator',
        summary:
          'Kemenangan membuka tingkat Ascension lebih tinggi (+HP/ATK musuh, +Gold reward). Tersedia Riwayat & Hall of Fame ekspedisi, Simpan & Lanjutkan Solo Run kapan saja, serta Mode Penonton (Spectate) untuk room yang sedang berjalan.',
      },
      {
        category: 'new',
        target: 'Audio Dinamis, Inspect Musuh, Anti-AFK & Reconnect 180 Detik',
        summary:
          'Integrasi BGM/SFX otomatis (Lobby/Battle/Boss/Safe Zone/Victory), tombol Inspect detail HP/ARM/MRES/Intent & tooltip status, timer Anti-AFK opsional (Off/60s/90s) + Kick dari arena, reconnect 180s dengan playerKey & fallback nama, password room opsional, link undangan (/champions?room=CODE), Quick Chat Emote, dan logging terstruktur server.',
      },
      {
        category: 'adjust',
        target: 'Perbaikan Bug Rune Hilang, Wait Gate Multiplayer & Rebalance Perisai',
        summary:
          'Resolver fallback aman untuk ID Rune/Passive/Item agar tidak pernah tampil kosong, inner scroll di tab hadiah, proteksi anti-timpa 2 slot Rune, cache header no-store untuk index.html, node wait gate multiplayer, serta cap Block 45% Max HP dengan serangan musuh penembus perisai.',
      },
    ],
  },
  {
    id: 'patch-5-06-1212-226',
    patchNumber: 5,
    version: '5.06.1212.226',
    title: 'Issue #1 Expansion — Undead (Zugo), Abyssal Corsairs (Ruebeu) & Bloodveil Hunters (Vrey)',
    summary:
      '3 faksi baru Issue #1 (The Ossuary of Bone, The Abyssal Corsairs, The Bloodveil Hunters), efek proyektil & skill SVG presisi, cuaca baris realistis berjenjang (Low/Medium/Full Game), dan menu Pengaturan Permainan.',
    publishedAt: '2026-12-12T00:15:00.000Z',
    items: [
      {
        category: 'new',
        target: 'Faksi Issue #1: The Ossuary of Bone (Undead) — Zugo, The Boneeater',
        summary:
          'Seluruh pasukan Undead memiliki 1x kesempatan hidup kembali saat gugur. Zugo bangkit terus-menerus dengan Power lebih tinggi dari pembunuhnya, mencuri buff terkuat lintas semua faksi, dan membuka Order pasca-bangkit untuk mengeksekusi SEMUA kartu berelemen Aether.',
      },
      {
        category: 'new',
        target: 'Faksi Issue #1: The Abyssal Corsairs (Pirates) — Captain Ruebeu donn Edolf',
        summary:
          'Memanggil The Abyssal Kraken (Taunt, Shield, 220 Armor, tahan 3x Eksekusi), menjarah kartu musuh yang terkena Lock, Bounty, atau berpoin merah ke Deck sendiri, serta mengelak kembali ke Deck pada eliminasi pertama (deploy kedua mengaktifkan ulang semua skill).',
      },
      {
        category: 'new',
        target: 'Faksi Issue #1: The Bloodveil Hunters — Vrey Unggrous Bloodveil',
        summary:
          'Ordo Demonhunter, Devil Hunter & Bounty Hunter dengan mekanik Hunter Mark (meledakkan baris seberang saat target gugur & tembakan depan menembus maks 4 kartu baris belakang). Vrey memadukan Judgement (Banish semua Undead/Shadow & melemahkan Void -260), Piercing Scorch, dan Execute.',
      },
      {
        category: 'new',
        target: 'Pengaturan Permainan, Efek Cuaca Realistis & Garis Serangan SVG',
        summary:
          'Menu Pengaturan Grafis (Low default ringan HP / Medium / Full Game), Suara, & Haptics. Efek cuaca baris realistis (Salju, Hujan, Bara) serta garis proyektil / tebasan SVG presisi dari kartu penyerang ke target di tier Medium & Full Game.',
      },
    ],
  },
  {
    id: 'patch-4-05-1112-226',
    patchNumber: 4,
    version: '4.05.1112.226',
    title: 'Issue #1: The Another Continent Where Nightmares Come Alive, Sistem Relic, Lore Bond & Cut-In Mythic',
    summary:
      'Pemisahan faksi Classic vs Issue #1 (The Another Continent Where Nightmares Come Alive), sistem Relic antar-ronde, ekspansi Lore Bond & Rival lintas faksi klasik, Cut-In sinematik Mythic, badge CHAOS MODE (tanpa emote) & sisa ronde Aldric (5R), serta Meta Global di Profil.',
    publishedAt: '2026-12-11T01:05:00.000Z',
    items: [
      {
        category: 'new',
        target: 'Edisi Faksi: Classic vs Issue #1 — The Another Continent Where Nightmares Come Alive',
        summary:
          'Faksi Rondina dan Legion of Knights kini resmi masuk kategori ekspansi Issue #1 ("The Another Continent Where Nightmares Come Alive") dengan filter tab & lencana ISSUE #1 di Lobby dan pengelompokan edisi di Vault.',
      },
      {
        category: 'new',
        target: 'Sistem Relic / Artefak Antar-Ronde (6 Relic)',
        summary:
          'Di awal Ronde 1 dan Ronde 2, setiap pemain mendapat pilihan 1 dari 3 Relic pasif (Tinta Abadi +70 Armor, Lonceng Krono Order Instan, Segel Darah +65 saat sekutu gugur, Cermin Aether Shield Awal, Pena Takdir Depan +45, Grimoire Jurang Belakang +45).',
      },
      {
        category: 'new',
        target: 'Ekspansi Lore Bond & Rival Faksi Klasik',
        summary:
          'Menambahkan mekanik ikatan cerita saat bertarung: Rival Amaterasu vs Shuten-dōji (+80 Power keduanya), Eldritch Dread Lovecraft (Cthulhu + Nyarlathotep/Yog-Sothoth), serta Ikatan Legenda untuk Yunani, Nordik, Mesir, Tiongkok, Nusantara, dan Kösemen (+70 Power & +45 Armor).',
      },
      {
        category: 'new',
        target: 'Cut-In Sinematik Mythic & Badge Status Kartu',
        summary:
          'Cut-In banner ringan 1,4 detik saat skill besar/Lore Bond aktif, badge CHAOS MODE bersih tanpa emote pada Helena Finch, serta badge sisa ronde (5R → 1R) pada Sir Aldric.',
      },
      {
        category: 'new',
        target: 'Papan Meta Global & Win-Rate di Profil Pemain',
        summary:
          'Tab Faksi pada Profil Pemain kini menampilkan peringkat Win-Rate Meta Global server secara live dari Telemetry.',
      },
    ],
  },
  {
    id: 'patch-3-05-1112-226',
    patchNumber: 3,
    version: '3.05.1112.226',
    title: 'Helena Chaos Mode, Aldric 5-Ronde, Revamp Lovecraft, 4 Arena Baru & Fix Skill 2',
    summary:
      'Mekanik lore ikatan Dimitri → Helena Chaos Mode & Anti-Keep, Sir Aldric bertahan 5 ronde di baris, revamp penuh H.P. Lovecraft & buff 2-Skill faksi klasik, 4 Arena elemen baru, serta perbaikan bug Skill 2 yang kadang gagal terpicu.',
    publishedAt: '2026-12-11T00:35:00.000Z',
    items: [
      {
        category: 'new',
        target: 'Ikatan Dimitri → Helena Chaos Mode & Anti-Keep',
        summary:
          'Jika Dimitri gugur saat Helena Finch berada di papan, Helena langsung murka memasuki CHAOS MODE: melebur Shield & TP miliknya menjadi Power permanen besar (+450 + TP + Shield). Setelah ronde tersebut selesai, Helena menghilang dari papan dan baru kembali ke Deck saat Dimitri sudah berada di Deck lagi. Anti-Keep: Dimitri & Helena tidak dapat ditahan di tangan antar ronde (otomatis kembali ke Deck & diganti kartu baru).',
      },
      {
        category: 'buff',
        target: 'Sir Aldric Ironcrown — Tahan 5 Ronde di Baris',
        summary:
          'Sir Aldric kini bertahan di baris hingga 5 ronde berturut-turut (resilientRoundsLeft = 5) dengan Order terisi ulang tiap ronde selama tidak di-Lock atau gugur oleh 2 serangan/Banish.',
      },
      {
        category: 'buff',
        target: 'Revamp Penuh H.P. Lovecraft',
        summary:
          'Great Cthulhu (640 Power, Banish ≤ 450 + Area -220 + Order -180), Nyarlathotep (590 Power, Scorch + Curi Kartu + Order Lock), Yog-Sothoth (615 Power, Bangkitkan Kuburan + Stabilize + Order +150 TP), Star-Spawn, Father Dagon, Shoggoth, Elder Thing & Shub-Niggurath mendapat revamp 2-Skill dan buff stat besar.',
      },
      {
        category: 'buff',
        target: 'Revamp & Upgrade 2-Skill Seluruh Faksi Klasik',
        summary:
          'Kartu Mythic & Legendary andalan di 11 faksi klasik lainnya (Kösemen, Yunani, Nordik, Mesir, Maya, Jepang, Tiongkok, Nusantara, Geoffrey of Monmouth, Terrifying Creature, Cosmic Gods) diperkuat dengan Skill Deploy ke-2, Order aktif, serta Armor/TP tambahan.',
      },
      {
        category: 'new',
        target: '4 Arena Baru (Total 8 Arena)',
        summary:
          'Hadir Perpustakaan Jurang (+55 Void/Shadow/Arcane/Psychic/Chaos), Kuil Gerhana Darah (+55 Fire/Blood/Biologis/Venom), Benteng Roda Gigi (+55 Steel/Clockwork/Earth/Gravity), dan Gerbang Langit Aether (+55 Aether/Storm/Frost/Wind/Water/Nature/Sound).',
      },
      {
        category: 'adjust',
        target: 'Perbaikan Bug Skill 2 (extraSkills)',
        summary:
          'Memperbaiki bug referensi baris usang (stale row) setelah Chronobreak/Swap dan menambahkan fallback baris seberang pada damage_row_all agar Skill 2 pada kartu Mythic/Legendary selalu terpicu dengan andal.',
      },
    ],
  },
  {
    id: 'patch-2-05-1112-226',
    patchNumber: 2,
    version: '2.05.1112.226',
    title: 'Penyeimbangan Besar Meta, True Damage Mordred, Anti One-Hit Aldric & VFX Battle',
    summary:
      'Buff besar-besaran ke 12 faksi klasik agar seimbang dengan Rondina & Legion of Knights, nerf pertumbuhan Adaptasi Helena Finch, Mordred menjadi True Damage (maks 5000) penembus Shield/Armor, Sir Aldric kebal One-Hit, efek visual Scorch/Execute/Banish, Gold awal Ronde 1 = 10, serta Ronde 1 terkunci dari Pass.',
    publishedAt: '2026-12-11T00:07:00.000Z',
    items: [
      {
        category: 'buff',
        target: 'Buff Besar-Besaran 12 Faksi Klasik',
        summary:
          'Seluruh faksi klasik (H.P. Lovecraft, C. M. Kösemen, Geoffrey of Monmouth, Yunani, Nordik, Mesir, Maya, Jepang, Tiongkok, Nusantara, Terrifying Creature, Cosmic Gods) mendapat peningkatan Power, Nilai Efek, Order, Armor/TP, dan skill Leader agar rata-rata Power naik ke 317–323 — setara dengan Rondina (315) dan Legion of Knights (319).',
      },
      {
        category: 'buff',
        target: 'Sir Aldric Ironcrown (Anti One-Hit)',
        summary:
          'Sir Aldric kini tak dapat langsung mati oleh 1 serangan/Execute/Scorch (Anti One-Hit): serangan fatal pertama hanya menurunkannya ke 1 Power sambil menyerap kerusakan ke Last Stand. Cara counter: Lock terlebih dahulu, Banish, atau habisi dengan serangan ke-2 saat berada di 1 Power.',
      },
      {
        category: 'adjust',
        target: 'Mordred — True Damage Scorch (Maks 5000)',
        summary:
          'Piercing Row Scorch Mordred kini memberikan True Damage hingga mentok 5000 yang sepenuhnya mengabaikan Shield, TP, dan Armor. Menghanguskan unit ≤ 5000 Power serta mampu menembus Shield & Armor Helena Finch (Immortal) hingga turun ke 1 Power.',
      },
      {
        category: 'nerf',
        target: 'Helena Finch, The Demi-God of Chaos (Nerf Pertumbuhan)',
        summary:
          'Pertumbuhan Adaptasi diturunkan (+60 → +25/giliran, +50 → +20 saat diserang), Armor awal 220 → 140, TP awal 200 → 120, dan Order TP 160 → 110 agar tetap kuat sebagai unit Immortal tetapi dapat diimbangi.',
      },
      {
        category: 'new',
        target: 'Efek Visual Battle: Scorch, Execute & Banish',
        summary:
          'Kartu yang di-Scorch kini menampilkan animasi api terbakar (TERBAKAR), kartu yang di-Execute terbelah diagonal oleh tebasan (TERPOTONG), dan kartu yang di-Banish melebur dalam pusaran void ungu (DILEBUR).',
      },
      {
        category: 'adjust',
        target: 'Tempo Ronde 1: Gold Awal 10 & Tidak Bisa Pass',
        summary:
          'Gold awal Ronde 1 di mode Conquest naik dari 3 → 10 Gold agar pemain langsung bisa berbelanja strategis. Pemain dan Bot juga tidak dapat Pass manual di Ronde 1 selama masih ada kartu di tangan.',
      },
      {
        category: 'new',
        target: '20 Logo Elemen, 7 Badge Rank & Upgrade Vault',
        summary:
          'Seluruh 20 elemen dan 7 tier rank kini memiliki emblem gothic baru, ikon elemen & bintang rarity di Vault diperbesar, serta logo faksi tampil jelas dalam medali bulat di pojok kanan atas kartu Vault.',
      },
    ],
  },
  {
    id: 'patch-1-02-0812-226',
    patchNumber: 1,
    version: '1.02.0812.226',
    title: 'Update Besar: Rondina, Legion of Knights, Mythic 2-Skill & Codex',
    summary:
      'Rilis perdana sistem Patch Note (format: Patch.Hari.DDMM.Tahun). Menghadirkan dua faksi baru, sistem Multi-Skill & Lore untuk 30 kartu Mythic, rework Helena Finch, combo Lady Isolde & Sir Aldric, upgrade Amaterasu & Shuten-dōji, Codex lengkap, dan optimasi performa mobile.',
    publishedAt: '2026-12-08T08:00:00.000Z',
    items: [
      {
        category: 'new',
        target: 'Faksi Baru: Rondina & Legion of Knights',
        summary:
          'Dua faksi baru hadir dengan mekanik unik, keseimbangan power rata-rata 314, serta masing-masing 3 slide cerita Conquest Ending.',
      },
      {
        category: 'new',
        target: 'Sistem Multi-Skill & Lore (30 Kartu Mythic)',
        summary:
          'Kartu kini mendukung lebih dari 1 skill Deploy (extraSkills) dan deskripsi latar belakang karakter (Lore). Seluruh 30 kartu Mythic dan Lady Isolde telah di-upgrade.',
      },
      {
        category: 'buff',
        target: 'Helena Finch, The Demi-God of Chaos (Rondina)',
        summary:
          'Rework identitas & art baru. Kini memiliki efek Immortal (tidak bisa disingkirkan bahkan ke ronde berikutnya, kebal Scorch/Execute), Repeat Order (Order bisa dipakai berulang), Adaptive (terus menambah power), serta Cleaner Execute (< 700) + Row Shield.',
      },
      {
        category: 'buff',
        target: 'Lady Isolde & Sir Aldric (Legion of Knights)',
        summary:
          'Lady Isolde mendapat Skill 2 Siphon Ally (menguras seluruh power rekan di barisnya ke dirinya sendiri tanpa memakan kartu). Memicu combo dengan Sir Aldric: saat damage Order Last Stand Scorch melampaui 2000, ledakan juga menyapu baris belakang musuh.',
      },
      {
        category: 'buff',
        target: 'Amaterasu & Shuten-dōji (Mitologi Jepang)',
        summary:
          'Amaterasu mendapat skill Sunclair yang menghanguskan hingga 6 kartu lurus depan-belakang musuh menjadi Power 1 (atau 50 untuk Legend/Mythic) kecuali elemen Api atau memiliki Shield/Armor > 100. Shuten-dōji kini mengeksekusi 4 kartu lalu memasang Bounty pada sisa baris, dengan Order Execute lanjutan.',
      },
      {
        category: 'buff',
        target: 'Chronobreak (Rondina)',
        summary:
          'Rewind diperluas hingga 5 giliran dengan reset penuh unit non-Rondina, Echo +50/+50, bonus aksi ekstra, dan Order Temporal Stasis.',
      },
      {
        category: 'new',
        target: 'Codex Ensiklopedia Lengkap',
        summary:
          'Tersedia di Player Panel (Home & Lobby) serta Admin Studio — memuat seluruh istilah mekanik (Order, Deathwish, Bounty, Lock, Immortal, dll.), elemen, dan efek kartu.',
      },
      {
        category: 'adjust',
        target: 'Optimasi Mobile & Kompresi Aset',
        summary:
          'Lazy-loading modal berat (bundle utama turun dari 700 kB ke ~400 kB), menonaktifkan WebGL/3D berat pada layar sentuh, serta kompresi aset gambar ke WebP otomatis.',
      },
    ],
  },
];

export interface CreatePatchNoteInput {
  patchNumber?: number;
  version?: string;
  title: string;
  summary?: string;
  publishedAt?: string;
  items: PatchNoteItem[];
}

export class PatchNotesStore {
  constructor(private readonly filePath = PATCH_NOTES_FILE) {}

  private writeAll(entries: PatchNoteEntry[]): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tempFile = `${this.filePath}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(entries, null, 2), 'utf-8');
    fs.renameSync(tempFile, this.filePath);
  }

  public getPatchNotes(): PatchNoteEntry[] {
    if (!fs.existsSync(this.filePath)) {
      this.writeAll(INITIAL_PATCH_NOTES);
      return [...INITIAL_PATCH_NOTES];
    }
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (!Array.isArray(parsed) || !parsed.every(isPatchNoteEntry)) {
        console.error('[PatchNotesStore] Invalid patch_notes.json format; falling back to seed.');
        return [...INITIAL_PATCH_NOTES];
      }
      const existingIds = new Set(parsed.map((e) => e.id));
      const existingNumbers = new Set(parsed.map((e) => e.patchNumber));
      const missingSeeds = INITIAL_PATCH_NOTES.filter(
        (seed) => !existingIds.has(seed.id) && !existingNumbers.has(seed.patchNumber)
      );
      const merged = missingSeeds.length > 0 ? [...missingSeeds, ...parsed] : [...parsed];
      if (missingSeeds.length > 0) {
        this.writeAll(merged);
      }
      return merged.sort((a, b) => {
        if (b.patchNumber !== a.patchNumber) return b.patchNumber - a.patchNumber;
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      });
    } catch (err) {
      console.error('[PatchNotesStore] Failed to read patch_notes.json:', err);
      return [...INITIAL_PATCH_NOTES];
    }
  }

  public getNextPatchNumber(): number {
    const existing = this.getPatchNotes();
    if (existing.length === 0) return 1;
    return Math.max(...existing.map((entry) => entry.patchNumber)) + 1;
  }

  public addPatchNote(input: CreatePatchNoteInput): PatchNoteEntry {
    const existing = this.getPatchNotes();
    const title = String(input.title ?? '').trim();
    if (!title) {
      throw new Error('Judul patch note wajib diisi.');
    }

    const cleanedItems: PatchNoteItem[] = Array.isArray(input.items)
      ? input.items
          .map((item) => ({
            category: VALID_CATEGORIES.has(item.category) ? item.category : ('adjust' as PatchNoteCategory),
            target: String(item.target ?? '').trim(),
            summary: String(item.summary ?? '').trim(),
          }))
          .filter((item) => item.target.length > 0 && item.summary.length > 0)
      : [];

    if (cleanedItems.length === 0) {
      throw new Error('Minimal satu item perubahan (target & deskripsi) wajib diisi.');
    }

    const patchNumber =
      typeof input.patchNumber === 'number' && Number.isFinite(input.patchNumber) && input.patchNumber >= 1
        ? Math.floor(input.patchNumber)
        : this.getNextPatchNumber();

    const now = input.publishedAt ? new Date(input.publishedAt) : new Date();
    const safeDate = Number.isNaN(now.getTime()) ? new Date() : now;
    const version =
      typeof input.version === 'string' && input.version.trim().length > 0
        ? input.version.trim()
        : formatPatchVersion(patchNumber, safeDate);

    const entry: PatchNoteEntry = {
      id: `patch-${patchNumber}-${Date.now()}`,
      patchNumber,
      version,
      title,
      summary: String(input.summary ?? '').trim(),
      publishedAt: safeDate.toISOString(),
      items: cleanedItems,
    };

    const next = [entry, ...existing];
    this.writeAll(next);
    return entry;
  }

  public deletePatchNote(id: string): boolean {
    const existing = this.getPatchNotes();
    const next = existing.filter((entry) => entry.id !== id);
    if (next.length === existing.length) return false;
    this.writeAll(next);
    return true;
  }
}

export const patchNotesStore = new PatchNotesStore();
