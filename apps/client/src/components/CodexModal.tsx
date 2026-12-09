import { useMemo, useState } from 'react';
import {
  BookOpen,
  Crown,
  Flame,
  Search,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  COSMIC_ANOMALIES,
  ELEMENT_META,
  getElementChain,
  LEADER_EFFECT_META,
  type ElementType,
} from '@aetherboard/shared';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { ElementGlyph } from './CardView';

interface CodexModalProps {
  open: boolean;
  onClose: () => void;
  contextLabel?: 'Player Codex' | 'Admin Codex';
}

type CodexTab = 'elements' | 'effects' | 'orders' | 'keywords' | 'world';

interface CodexEntry {
  id: string;
  title: string;
  badge: string;
  color: string;
  desc: string;
}

const DEPLOY_EFFECT_ENTRIES: CodexEntry[] = [
  { id: 'chronobreak', title: 'Chronobreak', badge: 'Rondina', color: '#38BDF8', desc: 'Memutar balik papan maks 5 giliran & mereset semua unit non-Rondina ke status dasar (buff, TP, Armor, Shield → 0). HANYA faksi Rondina yang kebal! Menyerap Echo +50 Power & Armor per unit ter-chrono + +1 Aksi Tambahan GRATIS.' },
  { id: 'cleaner_row_execute', title: 'Cleaner (Sapu Baris)', badge: 'Area Execute', color: '#F43F5E', desc: 'Mengeksekusi seluruh unit terbuka lawan di 1 baris target yang memiliki skor efektif di bawah ambang (default < 700).' },
  { id: 'piercing_row_scorch', title: 'Scorch Penembus (Piercing Row Scorch)', badge: 'Mordred', color: '#EF4444', desc: 'Menghanguskan seluruh unit terbuka di 1 baris lawan tanpa batas poin dan menembus Shield (tetap menghormati Immortal & Entitas Kosmik).' },
  { id: 'siphon_ally_to_one', title: 'Kuras Poin Sekutu ke 1 (Siphon Ally)', badge: 'Combo Isolde-Aldric', color: '#F59E0B', desc: 'Menguras seluruh poin efektif 1 sekutu hingga tersisa 1 Power (tanpa membunuh/memakannya!) lalu menyerapnya sebagai Power permanen diri sendiri. Jumlah kurasan dicatat sebagai serangan terserap — combo pemicu Order kritis Sir Aldric!' },
  { id: 'sunclair', title: 'Sunclair (Amaterasu)', badge: 'Jepang • Mythic', color: '#FDE047', desc: 'Menghanguskan lurus baris depan & belakang lawan (maks 6 kartu): unit non-Api tanpa Shield/Armor/TP > 100 langsung turun ke 1 Power (unit Legendary/Mythic turun menjadi 50 / puluhan).' },
  { id: 'shuten_mass_execute', title: 'Pembantaian Shuten (Shuten-dōji)', badge: 'Jepang', color: '#DC2626', desc: 'Mengeksekusi langsung hingga 4 unit di 1 baris target lawan, lalu seluruh unit yang masih tersisa di baris tersebut langsung ditandai Bounty!' },
  { id: 'lock_row_all', title: 'Lock Area', badge: 'Legion', color: '#A855F7', desc: 'Mengunci (Lock) seluruh unit terbuka non-immune di 1 baris lawan, mematikan Taunt/Order/Overload Immune, serta memberi kerusakan ringan.' },
  { id: 'swap_ally_row', title: 'Swap Formasi', badge: 'Legion', color: '#38BDF8', desc: 'Memindahkan atau menukar posisi 1 sekutu ke sebelah unit ini agar membentuk Spatial Link / Resonansi + bonus Armor.' },
  { id: 'push_enemy_row', title: 'Dorong Baris Musuh', badge: 'Legion', color: '#FB923C', desc: 'Memundurkan seluruh unit terbuka non-immune di 1 baris musuh ke baris seberangnya + memberi kerusakan area.' },
  { id: 'clockwork_overdrive', title: 'Overdrive Uap', badge: 'Rondina', color: '#F59E0B', desc: 'Memberi buff Power permanen ke seluruh unit sebaris + mengonversi 50% Armor mereka menjadi Power permanen tambahan + memberi +50 Armor baru.' },
  { id: 'alchemical_transmute', title: 'Transmutasi Alkimia', badge: 'Rondina', color: '#10B981', desc: 'Menguras kekuatan dari unit terkuat lawan lalu mengubahnya menjadi Temporary Power (TP) dan Armor bagi seluruh sekutu sebaris.' },
  { id: 'cosmic_ascend', title: 'Ascend Kosmik', badge: 'Mythic', color: '#FDE68A', desc: 'Menggandakan energi kosmik unit ini dengan bonus permanen / TP besar dan kekebalan Overload.' },
  { id: 'cosmic_nova', title: 'Nova Kosmik', badge: 'Mythic', color: '#C084FC', desc: 'Menghantam seluruh unit terbuka lawan di kedua baris sekaligus memberi TP kepada semua sekutu Anda.' },
  { id: 'destroy_enemy_row', title: 'Hancurkan 1 Baris Lawan', badge: 'Apex', color: '#DC2626', desc: 'Menghancurkan seluruh unit terbuka di 1 baris target lawan (untuk There is No God menembus Shield/Immune/FaceDown & memicu Loop Abadi).' },
  { id: 'scorch_highest', title: 'Scorch Terkuat', badge: 'Removal', color: '#EF4444', desc: 'Menghanguskan unit terkuat di baris target lawan apabila poinnya mencapai atau melebihi ambang Nilai Efek.' },
  { id: 'execute_choose', title: 'Eksekusi Target Pilihan', badge: 'Removal', color: '#B91C1C', desc: 'Mengeksekusi langsung 1 unit lawan pilihan di papan (terhalang Shield, Immune, Immortal, dan dipaksa ke Taunt jika ada).' },
  { id: 'banish_choose', title: 'Banish (Lenyapkan)', badge: 'Removal', color: '#7C3AED', desc: 'Melenyapkan permanen 1 unit lawan (di bawah ambang Nilai Efek) tanpa masuk kuburan dan tanpa memicu Deathwish.' },
  { id: 'seize_unit_choose', title: 'Rebut Unit (Seize)', badge: 'Kontrol', color: '#EC4899', desc: 'Merebut 1 unit lawan ke sisi papan Anda dengan mempertahankan buff-nya (terhalang Shield/Immune/Immortal/Sekali per Duel).' },
  { id: 'curse_transform', title: 'Kutukan Transformasi (Jade Emperor)', badge: 'Kontrol', color: '#14B8A6', desc: 'Menarget unit terkuat di baris lawan, mengirimnya ke kuburan, dan menggantinya dengan unit terlemah dari deck lawan.' },
  { id: 'steal_hand_card', title: 'Curi Kartu Tangan', badge: 'Kontrol', color: '#6366F1', desc: 'Mencuri 1 kartu acak langsung dari tangan (atau deck) lawan ke tangan Anda.' },
  { id: 'steal_buff_choose', title: 'Curi Buff', badge: 'Kontrol', color: '#8B5CF6', desc: 'Mencuri sebagian bonus permanen positif dari 1 unit lawan dan memindahkannya ke unit ini.' },
  { id: 'swap_power_choose', title: 'Tukar Power', badge: 'Kontrol', color: '#06B6D4', desc: 'Menukar skor dasar antara unit ini dengan 1 unit lawan pilihan.' },
  { id: 'lock_unit', title: 'Kunci Unit (Lock)', badge: 'Kontrol', color: '#94A3B8', desc: 'Mengunci 1 unit lawan: menonaktifkan Engine, Order, Resilient, Taunt, dan Overload Immune.' },
  { id: 'move_enemy_row', title: 'Pindah Baris Lawan', badge: 'Kontrol', color: '#F97316', desc: 'Memindahkan 1 unit lawan ke baris seberang untuk memutus Spatial Link atau memasukkannya ke cuaca berbahaya.' },
  { id: 'damage_choose', title: 'Serang Target Pilihan', badge: 'Damage', color: '#EF4444', desc: 'Memberi kerusakan langsung sebesar Nilai Efek ke 1 unit lawan pilihan (terkena Shield → TP → Armor → Power).' },
  { id: 'damage_enemy_top', title: 'Serang Unit Terkuat Lawan', badge: 'Damage', color: '#F87171', desc: 'Menghantam unit terbuka dengan skor tertinggi di sisi lawan.' },
  { id: 'damage_row_all', title: 'Serangan Area Sebaris', badge: 'Damage', color: '#FB7185', desc: 'Memberi kerusakan area ke seluruh unit terbuka di baris lawan seberang.' },
  { id: 'drain_choose', title: 'Kuras (Drain)', badge: 'Sustain', color: '#10B981', desc: 'Mengurangi poin 1 unit lawan dan menambahkan jumlah yang sama sebagai Power permanen ke unit ini.' },
  { id: 'buff_row_all', title: 'Buff Seluruh Sekutu Sebaris', badge: 'Buff', color: '#22C55E', desc: 'Menambahkan Power permanen ke seluruh unit terbuka lain di baris yang sama.' },
  { id: 'buff_row_top', title: 'Buff Sekutu Terkuat Sebaris', badge: 'Buff', color: '#4ADE80', desc: 'Menambahkan Power permanen besar ke 1 sekutu terkuat di baris sendiri.' },
  { id: 'shield_row_all', title: 'Shield & Armor Sebaris', badge: 'Pertahanan', color: '#60A5FA', desc: 'Memberikan perisai Shield 1x dan tambahan Armor ke seluruh unit terbuka di baris ini.' },
  { id: 'grant_tp_row', title: 'Beri TP Sebaris', badge: 'Pertahanan', color: '#38BDF8', desc: 'Memberikan Temporary Power (TP) ke seluruh unit terbuka di baris sendiri.' },
  { id: 'stabilize_row', title: 'Stabilisasi Baris', badge: 'Pertahanan', color: '#2DD4BF', desc: 'Menjadikan seluruh unit di baris ini kebal terhadap penalti Overload serta menambah Armor.' },
  { id: 'purify_row', title: 'Purify Sebaris', badge: 'Utilitas', color: '#FDE047', desc: 'Menghapus debuff poin negatif dan melepas status Lock di seluruh baris sendiri + bonus Armor.' },
  { id: 'boost_per_element', title: 'Sinergi per Elemen', badge: 'Sinergi', color: '#A78BFA', desc: 'Menambah Power permanen untuk setiap sekutu berelemen sama di baris sendiri.' },
  { id: 'boost_per_tag', title: 'Sinergi per Tag', badge: 'Sinergi', color: '#FBBF24', desc: 'Menambah Power permanen untuk setiap sekutu bertag sama (misal Knight / Automaton) di papan sendiri.' },
  { id: 'clone_self', title: 'Klon Diri', badge: 'Swarm', color: '#E879F9', desc: 'Menciptakan salinan klon unit ini di baris yang sama (maksimal 1 klon aktif per baris).' },
  { id: 'consume_ally_choose', title: 'Makan Sekutu (Consume)', badge: 'Korban', color: '#F43F5E', desc: 'Menelan 1 sekutu di papan (memicu Deathwish-nya) dan menyerap seluruh poinnya + bonus.' },
  { id: 'devour_hand_choose', title: 'Makan Kartu Tangan (Devour)', badge: 'Korban', color: '#BE123C', desc: 'Melahap 1 kartu dari tangan sendiri untuk menyerap Power-nya + bonus.' },
  { id: 'summon_graveyard', title: 'Bangkitkan Kuburan Sendiri', badge: 'Summon', color: '#A855F7', desc: 'Memilih & membangkitkan 1 unit dari kuburan sendiri (Power ≤ Nilai Efek) langsung ke papan.' },
  { id: 'summon_any_graveyard', title: 'Bangkitkan Kuburan Mana Saja', badge: 'Summon', color: '#C084FC', desc: 'Memilih & membangkitkan 1 unit dari kuburan sendiri ataupun kuburan lawan (Power ≤ Nilai Efek).' },
  { id: 'summon_deck', title: 'Panggil dari Deck', badge: 'Summon', color: '#38BDF8', desc: 'Memanggil 1 unit langsung dari deck sendiri ke papan.' },
  { id: 'summon_faction_card', title: 'Ciptakan Kartu Faksi', badge: 'Summon', color: '#F59E0B', desc: 'Memilih & menciptakan 1 unit dari katalog faksi sendiri langsung ke papan.' },
  { id: 'spy_draw', title: 'Spy (Mata-Mata)', badge: 'Tempo', color: '#94A3B8', desc: 'Masuk ke tengah Baris Depan lawan untuk memutus Spatial Link mereka dan menarik +1 atau +2 kartu baru.' },
  { id: 'mark_bounty', title: 'Pasang Bounty', badge: 'Tempo', color: '#FBBF24', desc: 'Menandai 1 unit lawan; jika unit itu gugur, Anda langsung mendapat bonus Power besar.' },
  { id: 'berserk_self', title: 'Berserk', badge: 'Agresif', color: '#EF4444', desc: 'Memperkuat diri berdasarkan jumlah unit musuh di baris seberang + bonus TP.' },
  { id: 'engine_neighbor', title: 'Engine Tetangga', badge: 'Engine', color: '#34D399', desc: 'Setiap akhir giliran, memberi buff Power permanen ke tetangga kiri dan kanan di baris ini.' },
  { id: 'engine_damage', title: 'Engine Serang', badge: 'Engine', color: '#FB7185', desc: 'Setiap akhir giliran, menembak unit terkuat lawan secara otomatis.' },
];

const ORDER_AND_DEATHWISH_ENTRIES: CodexEntry[] = [
  { id: 'order_last_stand', title: 'Order: Pengorbanan Terakhir (last_stand_scorch)', badge: 'Order • Aldric', color: '#F59E0B', desc: 'Ambang Scorch Area berskala dari kehilangan HP + total serangan/kurasan yang diterima (di 1 Power = Power Dasar ×4 + Absorbed). Jika ambang > 2000, BARIS DEPAN & BELAKANG musuh ikut hangus sekaligus! Setelah meledak, unit gugur.' },
  { id: 'order_temporal_stasis', title: 'Order: Temporal Stasis (temporal_stasis)', badge: 'Order • Dimitri', color: '#38BDF8', desc: 'Membekukan & mengunci (Lock) seluruh unit non-immune di 1 baris musuh, menghapus seluruh TP mereka (→ 0), dan memberi kerusakan.' },
  { id: 'order_execute_enemy', title: 'Order: Eksekusi Lawan (execute_enemy)', badge: 'Order • Shuten-dōji', color: '#DC2626', desc: 'Mengeksekusi langsung 1 unit lawan di papan (terhalang Shield/Immortal, langsung mengklaim Bounty jika target bertanda Bounty!).' },
  { id: 'order_damage_enemy', title: 'Order: Serang Lawan (damage_enemy)', badge: 'Order', color: '#EF4444', desc: 'Menembakkan kerusakan langsung sebesar Nilai Order ke 1 unit lawan (atau Goblin Boss).' },
  { id: 'order_buff_ally', title: 'Order: Perkuat Sekutu (buff_ally)', badge: 'Order', color: '#22C55E', desc: 'Memberikan bonus Power permanen ke 1 sekutu terkuat (atau diri sendiri jika sendirian).' },
  { id: 'order_armor_self', title: 'Order: Armor & Shield Diri (armor_self)', badge: 'Order', color: '#60A5FA', desc: 'Menambahkan Armor sebesar Nilai Order dan mengaktifkan Shield 1x pada diri sendiri.' },
  { id: 'order_grant_tp_ally', title: 'Order: Beri TP Sekutu (grant_tp_ally)', badge: 'Order', color: '#38BDF8', desc: 'Memberikan Temporary Power (TP) sebesar Nilai Order ke sekutu terkuat.' },
  { id: 'order_clone_self', title: 'Order: Klon Diri (clone_self)', badge: 'Order • 1x', color: '#E879F9', desc: 'Menciptakan klon diri 75% Power di baris yang sama (dibatasi 1x seumur hidup unit).' },
  { id: 'dw_damage_enemy_top', title: 'Wasiat: Serang Terkuat Lawan', badge: 'Deathwish', color: '#F87171', desc: 'Saat unit gugur, langsung menembak unit terbuka terkuat lawan.' },
  { id: 'dw_buff_neighbors', title: 'Wasiat: Buff Tetangga', badge: 'Deathwish', color: '#4ADE80', desc: 'Saat unit gugur, memberi buff Power permanen ke tetangga kiri dan kanan.' },
  { id: 'dw_grant_tp_neighbors', title: 'Wasiat: Beri TP Tetangga', badge: 'Deathwish', color: '#38BDF8', desc: 'Saat unit gugur, memberi Temporary Power (TP) ke tetangga kiri dan kanan.' },
  { id: 'dw_draw_card', title: 'Wasiat: Tarik Kartu', badge: 'Deathwish', color: '#FBBF24', desc: 'Saat unit gugur, langsung menarik kartu baru dari deck.' },
  { id: 'dw_summon_graveyard', title: 'Wasiat: Bangkitkan Kuburan', badge: 'Deathwish', color: '#C084FC', desc: 'Saat unit gugur, membangkitkan unit lain dari kuburan ke papan.' },
];

const KEYWORD_ENTRIES: CodexEntry[] = [
  { id: 'kw_deploy', title: 'Deploy (Efek Turun)', badge: 'Konsep Dasar', color: '#FDE68A', desc: 'Efek utama kartu yang langsung aktif otomatis tepat saat kartu diturunkan ke papan.' },
  { id: 'kw_order', title: 'Order (Skill Aktif Papan)', badge: 'Konsep Dasar', color: '#F59E0B', desc: 'Kemampuan aktif manual pada unit di papan. Normalnya siap dipakai mulai giliran berikutnya (ikon petir menyala) dan 1x pakai — kecuali unit memiliki Repeat Order atau disegarkan Leader.' },
  { id: 'kw_deathwish', title: 'Deathwish (Wasiat Terakhir)', badge: 'Konsep Dasar', color: '#FB7185', desc: 'Efek yang otomatis aktif saat unit gugur/hancur masuk ke Kuburan. Tidak aktif jika unit sedang terkena Lock atau dilenyapkan oleh Banish / Chronobreak.' },
  { id: 'kw_bounty', title: 'Bounty (Buronan)', badge: 'Status', color: '#FBBF24', desc: 'Tanda buronan yang dipasang pada 1 unit lawan. Jika unit bertanda Bounty itu gugur atau hancur, pemain pemasang Bounty langsung mendapat bonus Power permanen besar!' },
  { id: 'kw_lock', title: 'Lock (Terkunci)', badge: 'Status Debuff', color: '#94A3B8', desc: 'Menyegel 1 unit: menonaktifkan Engine, Order, Deathwish, Resilient, Taunt, dan Kebal Overload. Status Lock dapat dihapus menggunakan Purify.' },
  { id: 'kw_purify', title: 'Purify (Pemurnian)', badge: 'Utilitas', color: '#FDE047', desc: 'Menghapus status negatif (Lock, Bounty) dan memulihkan pengurangan poin negatif (debuff) pada unit atau seluruh baris sendiri.' },
  { id: 'kw_banish', title: 'Banish (Lenyapkan)', badge: 'Removal', color: '#7C3AED', desc: 'Menghapus kartu secara permanen dari permainan — tidak masuk Kuburan (tidak bisa dibangkitkan) dan tidak memicu Deathwish.' },
  { id: 'kw_scorch', title: 'Scorch (Hanguskan)', badge: 'Removal', color: '#EF4444', desc: 'Menghancurkan langsung unit lawan yang skornya memenuhi syarat/terkuat di baris masuk ke Kuburan (ditangkis Shield kecuali Piercing Row Scorch / Pengorbanan Terakhir 1 poin).' },
  { id: 'kw_execute', title: 'Execute (Eksekusi)', badge: 'Removal', color: '#DC2626', desc: 'Membunuh langsung 1 target unit tanpa peduli sisa HP/Armor (terhalang Shield, Immune, Immortal, dan dipaksa ke Taunt jika ada).' },
  { id: 'kw_drain', title: 'Drain (Kuras)', badge: 'Mekanik', color: '#10B981', desc: 'Mengurangi poin target lalu menyerap jumlah yang sama menjadi tambahan Power permanen bagi pengguna skill.' },
  { id: 'kw_seize', title: 'Seize (Rebut Unit)', badge: 'Kontrol', color: '#EC4899', desc: 'Merebut unit lawan agar berpindah ke papan Anda beserta seluruh buff-nya (terhalang Shield, Immune, Immortal, dan unit 1x per Duel).' },
  { id: 'kw_consume_devour', title: 'Consume & Devour (Makan)', badge: 'Mekanik', color: '#F43F5E', desc: 'Consume mengorbankan 1 sekutu di papan (memicu Deathwish-nya) untuk menyerap poinnya; Devour melahap 1 kartu langsung dari tangan Anda.' },
  { id: 'kw_engine', title: 'Engine (Efek Tiap Giliran)', badge: 'Pasif', color: '#34D399', desc: 'Efek pasif yang otomatis berjalan setiap akhir giliran Anda (misal memberi buff tetangga atau menembak lawan) selama unit hidup dan tidak di-Lock.' },
  { id: 'kw_immortal', title: 'Immortal (Abadi)', badge: 'Pasif Mutlak', color: '#F472B6', desc: 'Unit tak dapat disingkirkan dari baris oleh Scorch, Piercing Scorch, Execute, Cleaner, Banish, Seize, Transform, Chronobreak, maupun pergantian ronde — tetap bertahan lintas ronde membawa akumulasi buff!' },
  { id: 'kw_adaptive', title: 'Adaptasi', badge: 'Pasif Scaling', color: '#34D399', desc: 'Terus beradaptasi: menambah +60 Power permanen di akhir setiap giliran dan +50 Power permanen setiap kali terkena serangan.' },
  { id: 'kw_repeat_order', title: 'Repeat Order', badge: 'Pasif Order', color: '#C084FC', desc: 'Kemampuan Order tidak pernah habis permanen — otomatis terisi ulang (siap pakai) setiap akhir giliran.' },
  { id: 'kw_chrono_immune', title: 'Kebal Chronobreak', badge: 'Pasif Waktu', color: '#38BDF8', desc: 'Tetap utuh dengan semua buff, TP, Armor, dan Shield saat Chronobreak memutar balik waktu.' },
  { id: 'kw_multi_skill', title: 'Multi-Skill Deploy', badge: 'Sistem Kartu', color: '#FDE68A', desc: 'Kartu Mythic & kartu kustom dapat memiliki hingga 4 skill Deploy (1 utama + maks 3 skill tambahan) yang semuanya aktif sekaligus saat diturunkan.' },
  { id: 'kw_resilient', title: 'Resilient (RES)', badge: 'Bertahan Ronde', color: '#10B981', desc: 'Tetap bertahan di papan saat berpindah ke ronde berikutnya (1x carry-over, status kembali ke dasar kecuali Immortal).' },
  { id: 'kw_shield', title: 'Shield (SHD)', badge: 'Perisai 1x', color: '#60A5FA', desc: 'Menangkis 1x serangan, kutukan, Execute, atau Seize sepenuhnya sebelum pecah (ditembus oleh Piercing Row Scorch & There is No God).' },
  { id: 'kw_taunt', title: 'Taunt (TNT)', badge: 'Pelindung', color: '#F59E0B', desc: 'Memaksa skill target tunggal lawan (Damage, Execute, Lock, Drain, Curse) menyerang unit ini terlebih dahulu.' },
  { id: 'kw_immune', title: 'Immune (Kebal Target)', badge: 'Pelindung', color: '#A78BFA', desc: 'Tidak dapat dipilih sebagai target langsung skill lawan (masih terkena efek area/cuaca kecuali Immortal).' },
  { id: 'kw_overload', title: 'Overload & Kebal Overload (OVI)', badge: 'Aturan Baris', color: '#2DD4BF', desc: 'Jika skor total 1 baris melampaui batas Overload, unit terkuat di baris itu terkena penalti pengurangan skor. Unit Kebal Overload / baris terstabilisasi terhindar dari penalti.' },
  { id: 'kw_armor_tp', title: 'Armor & Temporary Power (TP)', badge: 'Lapisan HP', color: '#94A3B8', desc: 'Urutan serapan kerusakan: Shield → TP → Armor → Power Permanen. TP juga ikut menambah total skor baris selama belum terkikis!' },
  { id: 'kw_spatial_link', title: 'Spatial Link & Elemental Resonance', badge: 'Posisi', color: '#FBBF24', desc: 'Unit berelemen sama yang bersebelahan mendapat bonus Spatial Link; elemen berpasangan mendapat Elemental Resonance (bisa diputus oleh Spy / Move / Swap).' },
  { id: 'kw_scars', title: 'Row Scars (Bekas Luka Baris)', badge: 'Aturan Ronde', color: '#FB923C', desc: 'Jejak elemen dari ronde sebelumnya di suatu baris. Unit pertama yang turun di baris ber-Scar langsung menyerapnya menjadi bonus skor.' },
  { id: 'kw_phantom_overclock', title: 'Phantom Bluff & Chrono Overclock', badge: 'Taktik', color: '#E879F9', desc: 'Phantom Bluff: turunkan kartu tertutup (bisa ditantang lawan). Chrono Overclock: mainkan 2 kartu dalam 1 giliran dengan hutang -1 tarik kartu di ronde berikutnya.' },
  { id: 'kw_mulligan_ban', title: 'Ban Draft & Mulligan Anti-Brick', badge: 'Persiapan', color: '#60A5FA', desc: 'Ban Draft melarang kartu lawan sebelum duel; Mulligan menukar kartu awal yang kurang cocok tanpa memunculkan ulang kartu yang sudah dibuang.' },
  { id: 'kw_pass_round', title: 'Pass & Sistem Ronde (Best-of-3)', badge: 'Aturan Duel', color: '#D4A351', desc: 'Memilih Pass menghentikan aksi Anda di ronde berjalan untuk menghemat kartu. Pemenang 2 ronde memenangkan Duel Klasik.' },
  { id: 'kw_power_card', title: 'Kartu Power & Resonansi Kontrak', badge: 'Orchestrator', color: '#C084FC', desc: 'Kartu sihir/kuasa tanpa tubuh di papan yang langsung memicu efek sekali pakai dan memperkuat unit Orchestrator lewat Resonansi Kontrak.' },
  { id: 'kw_conquest', title: 'Perang Lord (Battle Wilayah)', badge: 'Mode Peta', color: '#F59E0B', desc: 'Perang wilayah hingga 6 pemain dengan Ibu Kota, Gold & War Shop, Council Vote, Tech Tree, Koalisi, Goblin Boss Raid, dan Ending Sinematik Faksi.' },
  { id: 'kw_rarity', title: 'Rarity (Common → Mythic)', badge: 'Tingkatan', color: '#FDE68A', desc: 'Tingkatan kekuatan kartu: Common, Rare, Epic, Legendary, hingga Mythic (puncak faksi dengan 2 Skill Deploy).' },
  { id: 'kw_eternal_loop', title: 'Loop Abadi & The Null', badge: 'Event Kosmik', color: '#DC2626', desc: 'There is No God memicu Loop Abadi (batas baris ∞, tangan terisi ulang). Kumpulkan segel kartu tertinggi tiap faksi untuk memanggil The Null dan memutus Loop Abadi.' },
];

const WEATHER_ENTRIES: CodexEntry[] = [
  { id: 'w_frost', title: 'Frost (Es)', badge: 'Debuff Lawan', color: '#38BDF8', desc: 'Menurunkan skor seluruh unit terbuka di baris lawan (-55 Kosmik / -2 Klasik).' },
  { id: 'w_corrosion', title: 'Corrosion (Korosi)', badge: 'DoT Lawan', color: '#84CC16', desc: 'Setiap awal giliran, mengikis unit terkuat di baris lawan (-45 Kosmik / -1 Klasik).' },
  { id: 'w_storm', title: 'Storm (Badai)', badge: '2 Giliran', color: '#60A5FA', desc: 'Selama 2 giliran, menyambar unit paling kiri & kanan di baris lawan (-65 Kosmik / -2 Klasik).' },
  { id: 'w_eclipse', title: 'Eclipse (Gerhana)', badge: 'Anti-Sinergi', color: '#A855F7', desc: 'Mematikan seluruh bonus Spatial Link & Elemental Resonance di baris tersebut.' },
  { id: 'w_rally', title: 'Rally (Sorak)', badge: 'Buff Sendiri', color: '#F59E0B', desc: 'Memberi bonus skor (+55 Kosmik / +2 Klasik) ke seluruh unit terbuka di baris sendiri.' },
  { id: 'w_bloodmoon', title: 'Bloodmoon (Bulan Darah)', badge: 'High Risk', color: '#EF4444', desc: 'Bonus skor besar (+85 Kosmik / +3 Klasik), tetapi ambang Overload baris menjadi lebih rendah!' },
  { id: 'w_clear', title: 'Clear Skies (Cerah)', badge: 'Pembersih', color: '#FDE68A', desc: 'Menghapus seluruh efek cuaca aktif di seluruh papan.' },
];

export function CodexModal({
  open,
  onClose,
  contextLabel = 'Player Codex',
}: CodexModalProps) {
  const [activeTab, setActiveTab] = useState<CodexTab>('keywords');
  const [query, setQuery] = useState('');
  const { elementLogoUrls } = useUiSettings();

  const q = query.trim().toLowerCase();

  const elementsList = useMemo(() => {
    const keys = Object.keys(ELEMENT_META) as ElementType[];
    return keys
      .map((el) => {
        const meta = ELEMENT_META[el];
        const partners = keys
          .filter((other) => getElementChain(el, other)?.kind === 'resonance')
          .map((other) => ELEMENT_META[other]?.label ?? other);
        return { el, meta, partners };
      })
      .filter(
        ({ el, meta, partners }) =>
          !q ||
          el.toLowerCase().includes(q) ||
          meta.label.toLowerCase().includes(q) ||
          partners.some((p) => p.toLowerCase().includes(q))
      );
  }, [q]);

  const filterEntries = (list: CodexEntry[]) =>
    !q
      ? list
      : list.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.id.toLowerCase().includes(q) ||
            item.badge.toLowerCase().includes(q) ||
            item.desc.toLowerCase().includes(q)
        );

  const filteredEffects = useMemo(() => filterEntries(DEPLOY_EFFECT_ENTRIES), [q]);
  const filteredOrders = useMemo(() => filterEntries(ORDER_AND_DEATHWISH_ENTRIES), [q]);
  const filteredKeywords = useMemo(() => filterEntries(KEYWORD_ENTRIES), [q]);
  const filteredWeathers = useMemo(() => filterEntries(WEATHER_ENTRIES), [q]);
  const filteredLeaders = useMemo(() => {
    const list: CodexEntry[] = Object.entries(LEADER_EFFECT_META).map(([id, m]) => ({
      id,
      title: m.label,
      badge: `Leader • ${id}`,
      color: '#D4A351',
      desc: m.summary,
    }));
    return filterEntries(list);
  }, [q]);
  const filteredAnomalies = useMemo(() => {
    const list: CodexEntry[] = Object.values(COSMIC_ANOMALIES).map((a) => ({
      id: a.id,
      title: a.name,
      badge: a.badge,
      color: a.color,
      desc: a.description,
    }));
    return filterEntries(list);
  }, [q]);

  if (!open) return null;

  const tabs: Array<{ id: CodexTab; label: string; icon: typeof BookOpen; count: number }> = [
    { id: 'keywords', label: 'Istilah & Konsep', icon: Shield, count: filteredKeywords.length },
    { id: 'elements', label: 'Elemen', icon: Flame, count: elementsList.length },
    { id: 'effects', label: 'Skill Deploy', icon: Swords, count: filteredEffects.length },
    { id: 'orders', label: 'Order & Wasiat', icon: Zap, count: filteredOrders.length },
    {
      id: 'world',
      label: 'Leader & Cuaca',
      icon: Crown,
      count: filteredLeaders.length + filteredWeathers.length + filteredAnomalies.length,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/85 flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[90vh] sm:h-[85vh] rounded-2xl border-2 border-[#D4A351]/80 bg-[#141212] text-[#FFFDF7] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="shrink-0 px-4 py-3 border-b border-[#3C3C3C] bg-gradient-to-r from-[#221415] via-[#181515] to-[#211A12] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg border border-[#D4A351]/70 bg-[#2A1D14] flex items-center justify-center text-[#FDE68A] shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-gothic text-lg sm:text-xl text-[#FDE68A] leading-tight truncate">
                Codex Ensiklopedia Literary Board
              </h2>
              <p className="text-[10px] sm:text-xs text-[#D9D9D9]/70 truncate">
                {contextLabel} • Panduan lengkap elemen, efek kartu, Order, kata kunci, cuaca &amp; Leader
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#3C3C3C] bg-[#1C1818] hover:border-[#D4A351] flex items-center justify-center text-[#D9D9D9] hover:text-white cursor-pointer shrink-0"
            aria-label="Tutup Codex"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Search + Tabs */}
        <div className="shrink-0 px-4 py-2.5 border-b border-[#2C2828] bg-[#181515] space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#A6834B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari elemen, efek (misal: chronobreak, immortal, kuras, scorch, adaptasi)..."
              className="w-full rounded-lg border border-[#3C3C3C] focus:border-[#D4A351] bg-[#100F0F] pl-8 pr-3 py-1.5 text-xs text-[#FFFDF7] placeholder:text-[#D9D9D9]/45 outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-0.5">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#7E2422] text-[#FFFDF7] border border-[#D4A351]/80 shadow'
                      : 'bg-[#1D1A1A] text-[#D9D9D9]/75 border border-[#332E2E] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  <span className="rounded bg-black/30 px-1 py-0.2 text-[9px] font-mono opacity-85">
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3 sm:p-4 space-y-3">
          {activeTab === 'elements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {elementsList.map(({ el, meta, partners }) => (
                <div
                  key={el}
                  className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 flex items-start gap-3"
                >
                  {elementLogoUrls?.[el] ? (
                    <img
                      src={elementLogoUrls[el]}
                      alt={meta.label}
                      className="w-10 h-10 object-contain shrink-0"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full border-2 flex items-center justify-center shrink-0 bg-[#121010]"
                      style={{ borderColor: meta.color, color: meta.color }}
                    >
                      <ElementGlyph element={el} className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-sm" style={{ color: meta.color }}>
                        {meta.label}
                      </span>
                      <span className="font-mono text-[9px] text-[#D9D9D9]/55">
                        {el}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#D9D9D9]/80 leading-snug">
                      Spatial Link dengan sesama <strong className="text-[#FFFDF7]">{meta.label}</strong>.
                      {partners.length > 0 && (
                        <>
                          {' '}
                          Resonansi dengan:{' '}
                          <span className="text-[#FDE68A] font-semibold">
                            {partners.join(', ')}
                          </span>
                          .
                        </>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'effects' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredEffects.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm text-[#FFFDF7]">
                      {item.title}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 border"
                      style={{
                        color: item.color,
                        borderColor: `${item.color}66`,
                        backgroundColor: `${item.color}18`,
                      }}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#A6834B]">{item.id}</div>
                  <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#D4A351]/50 bg-[#211A13] p-3 space-y-1">
                  <div className="text-xs font-extrabold text-[#FDE68A]">
                    ⚡ Apa itu Order?
                  </div>
                  <p className="text-[11px] text-[#EAE6DF]/90 leading-relaxed">
                    <strong>Order</strong> adalah skill aktif manual milik unit yang sudah berada di papan. Normalnya Order baru bisa diklik mulai giliran berikutnya setelah unit turun (ikon petir menyala) dan hanya bisa dipakai 1x — kecuali unit memiliki pasif <strong>Repeat Order</strong> (terisi ulang tiap giliran). Tidak bisa dipakai saat terkena <strong>Lock</strong>.
                  </p>
                </div>
                <div className="rounded-xl border border-[#FB7185]/45 bg-[#221317] p-3 space-y-1">
                  <div className="text-xs font-extrabold text-[#FDA4AF]">
                    💀 Apa itu Deathwish (Wasiat)?
                  </div>
                  <p className="text-[11px] text-[#EAE6DF]/90 leading-relaxed">
                    <strong>Deathwish (Wasiat Terakhir)</strong> adalah efek otomatis yang langsung aktif begitu unit gugur atau hancur masuk ke Kuburan (termasuk saat dimakan <em>Consume</em>). Deathwish <strong>tidak aktif</strong> jika unit sedang di-<strong>Lock</strong> atau dilenyapkan oleh <strong>Banish / Chronobreak</strong>.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredOrders.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs sm:text-sm text-[#FDE68A]">
                        {item.title}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 border"
                        style={{
                          color: item.color,
                          borderColor: `${item.color}66`,
                          backgroundColor: `${item.color}18`,
                        }}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'keywords' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredKeywords.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm" style={{ color: item.color }}>
                      {item.title}
                    </span>
                    <span className="rounded bg-[#262020] border border-[#3C3C3C] px-1.5 py-0.5 text-[9px] font-bold text-[#D9D9D9]/80 shrink-0">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'world' && (
            <div className="space-y-4">
              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#FDE68A]">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Skill Pemimpin (Leader Skills)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredLeaders.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1"
                    >
                      <div className="font-bold text-xs text-[#FDE68A]">{item.title}</div>
                      <div className="font-mono text-[9px] text-[#A6834B]">{item.id}</div>
                      <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#7DD3FC]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Efek Cuaca Baris</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredWeathers.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs" style={{ color: item.color }}>
                          {item.title}
                        </span>
                        <span className="text-[9px] text-[#D9D9D9]/65">{item.badge}</span>
                      </div>
                      <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#C084FC]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Anomali Kosmik Ronde</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredAnomalies.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#3C3C3C] bg-[#1A1717] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs" style={{ color: item.color }}>
                          {item.title}
                        </span>
                        <span className="text-[9px] font-bold" style={{ color: item.color }}>
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#D9D9D9]/85 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
