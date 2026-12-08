import { useState } from 'react';
import {
  BookOpen,
  CloudLightning,
  CloudSnow,
  Crosshair,
  Droplets,
  Flame,
  HelpCircle,
  Link2,
  Moon,
  Shield,
  Skull,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import {
  ELEMENT_META,
  ELEMENT_RESONANCE_PAIRS,
  MAX_ROW_CARDS,
} from '@aetherboard/shared';
import { ElementGlyph } from './CardView';
import { CrimsonStar } from './GothicOrnaments';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'flow' | 'chains' | 'mechanics' | 'weather' | 'conquest' | 'cosmic';

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  const [tab, setTab] = useState<GuideTab>('flow');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141313]/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#141313] border-2 border-[#A6834B]/80 rounded-2xl shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2A1D12] border border-[#D4A351]/70 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4 text-[#D4A351]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-gothic text-lg sm:text-2xl leading-none truncate">
                Codex &amp; Hint Medan Duel
              </h2>
              <p className="text-[11px] font-quill italic text-[#D9D9D9]/75 mt-0.5 short-ls-hide">
                Tata cara main, rantai elemen, mekanik unit, dan cuaca papan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#1F1A1A] hover:bg-[#551414] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer shrink-0"
            aria-label="Tutup panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Codex Body: Diamond Rail + Scrollable Chapter */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-hidden">
          <aside className="landscape:col-span-3 md:col-span-3 shrink-0 border-b landscape:border-b-0 md:border-b-0 landscape:border-r md:border-r border-[#8F7A52]/25 bg-[#0C0F0F]/75 px-3 py-1.5 landscape:py-3 md:py-4 flex landscape:flex-col md:flex-col items-center landscape:items-stretch md:items-stretch gap-1.5 overflow-x-auto slim-scroll relative">
            <div className="hidden landscape:block md:block absolute left-[22px] top-6 bottom-6 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/40 to-transparent pointer-events-none" />
            {(
              [
                { id: 'flow', label: 'Alur Duel', icon: BookOpen },
                { id: 'chains', label: 'Rantai Elemen', icon: Link2 },
                { id: 'mechanics', label: 'Mekanik Unit', icon: Zap },
                { id: 'weather', label: '6 Cuaca Papan', icon: CloudLightning },
                { id: 'conquest', label: 'Perang Lord', icon: Sparkles },
                { id: 'cosmic', label: 'Loop & The Null', icon: Flame },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative z-10 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'text-[#86EFAC] bg-gradient-to-r from-[#1A3B32]/85 to-transparent'
                      : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rotate-45 border shrink-0 transition ${
                      active
                        ? 'bg-[#86EFAC] border-[#BBF7D0] shadow-[0_0_8px_rgba(134,239,172,0.85)]'
                        : 'bg-[#141717] border-[#8F7A52]/70'
                    }`}
                  />
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Content */}
          <div className="flex-1 min-h-0 landscape:col-span-9 md:col-span-9 overflow-y-auto slim-scroll p-3 sm:p-5 space-y-3 sm:space-y-4 text-xs sm:text-[13px]">
          {tab === 'flow' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    step: '01',
                    title: 'Mulligan Awal (8 / 12 Kartu)',
                    body: 'Sebelum Ronde 1, tukar hingga 2 kartu kurang cocok (atau 3 dari 12 kartu di mode All of One) ke deck sebelum menekan Siap.',
                  },
                  {
                    step: '02',
                    title: 'Mainkan 1 Kartu / Giliran',
                    body: `Pilih atau seret kartu ke Baris Depan / Belakang (maks. ${MAX_ROW_CARDS} kartu/baris). Jika kartu butuh target, klik unit lawan yang menyala merah.`,
                  },
                  {
                    step: '03',
                    title: 'Order & Skill Pemimpin (Aksi Bebas)',
                    body: 'Unit bertanda ORD ⚡ siap dipakai 1 giliran setelah turun tanpa menghabiskan jatah main kartu! Arahkan kursor / ketuk ikon info pemimpin untuk cek efeknya.',
                  },
                  {
                    step: '04',
                    title: 'Pass & Best-of-3 Permata',
                    body: 'Tekan Pass jika skor unggul atau ingin hemat kartu. Pemain dengan skor tertinggi memenangkan ronde (+1 Permata). Raih 2 Permata untuk menang!',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-lg border border-[#551414]/80 bg-[#181515] p-3 space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-gothic text-lg text-[#D4A351] leading-none">
                        {item.step}
                      </span>
                      <span className="font-semibold text-[#FFFDF7]">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[#D9D9D9]/85 leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[#A6834B]/60 bg-[#1B1712] px-3.5 py-2.5 flex items-start gap-2.5">
                <CrimsonStar className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <p className="text-[#D9D9D9] leading-relaxed">
                  <strong className="text-[#D4A351]">Tips Pemula:</strong>{' '}
                  Jangan habiskan semua kartu di Ronde 1 jika tertinggal jauh. Gunakan Pass lebih awal agar punya keunggulan jumlah kartu di Ronde 2 & 3!
                </p>
              </div>
            </div>
          )}

          {tab === 'chains' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#4B6352] bg-[#151C17] p-3 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#FFFDF7]">
                  <Link2 className="w-4 h-4 text-[#7AA384]" />
                  Rantai Sama Elemen (+2 Poin / Kosmik +50)
                </div>
                <p className="text-[#D9D9D9]/85 leading-relaxed">
                  Saat mekanik <strong>Spatial Link</strong> aktif, dua unit terbuka yang bersebelahan dengan{' '}
                  <strong>elemen identik</strong> (mis. Api + Api) terhubung oleh rantai hijau menyala dan masing-masing mendapat{' '}
                  <strong className="text-[#7AA384]">+50 poin</strong> di Arena Kosmik (atau +2 poin di mode klasik).
                </p>
              </div>

              <div className="rounded-lg border border-[#A6834B]/70 bg-[#1B1713] p-3 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-[#FFFDF7]">
                  <Zap className="w-4 h-4 text-[#D4A351]" />
                  Reaksi Elemen Komplementer & Chaos Surge (+35 Poin)
                </div>
                <p className="text-[#D9D9D9]/85 leading-relaxed">
                  Pasangan elemen berbeda di bawah ini membentuk jembatan energi saat bersebelahan dan memberi{' '}
                  <strong className="text-[#D4A351]">+35 poin</strong> di Arena Kosmik (+1 di klasik). Selain itu, di Pertarungan Kosmik setiap unit yang turun memicu{' '}
                  <strong className="text-[#F59E0B]">Elemental Chaos Surge</strong> sesuai elemennya!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {ELEMENT_RESONANCE_PAIRS.map((pair) => {
                    const metaA = ELEMENT_META[pair.a];
                    const metaB = ELEMENT_META[pair.b];
                    return (
                      <div
                        key={pair.name}
                        className="rounded-md border border-[#3C3C3C] bg-[#141313] px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className="inline-flex items-center gap-1 font-semibold text-[11px]"
                              style={{ color: metaA.color }}
                            >
                              <ElementGlyph element={pair.a} className="w-3 h-3" />
                              {metaA.label}
                            </span>
                            <span className="text-[#D4A351] text-[10px]">⇄</span>
                            <span
                              className="inline-flex items-center gap-1 font-semibold text-[11px]"
                              style={{ color: metaB.color }}
                            >
                              <ElementGlyph element={pair.b} className="w-3 h-3" />
                              {metaB.label}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-[#FFFDF7]">
                            {pair.name}
                          </div>
                          <div className="text-[10px] text-[#D9D9D9]/70 leading-snug">
                            {pair.desc}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-[#A6834B]/20 border border-[#A6834B]/70 text-[#D4A351]">
                          +{pair.bonus}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'mechanics' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  badge: 'TAUNT 🛡',
                  tone: 'bg-[#B45309] text-[#FFFDF7]',
                  title: 'Taunt (Pelindung Barisan)',
                  desc: 'Unit bertanda TAUNT memaksa seluruh serangan & debuff tunggal lawan (termasuk Lock, Drain, Bounty, Execute) mengarah ke unit ini terlebih dahulu selama belum terkunci.',
                },
                {
                  badge: 'TP ✨',
                  tone: 'bg-[#0F766E] text-[#ECFEFF]',
                  title: 'Temporary Points (TP)',
                  desc: 'Poin pelindung sementara (TP) menyerap damage sebelum Armor/poin utama DAN menahan debuff (Lock, Bounty, Pindah Baris, Cuaca negatif) dengan mengurangi TP.',
                },
                {
                  badge: 'SCORCH / EXEC',
                  tone: 'bg-[#991B1B] text-[#FFFDF7]',
                  title: 'Scorch Pilih Baris & Execute',
                  desc: 'Scorch memungkinkan Anda memilih deck/baris lawan mana yang disasar untuk menghanguskan unit terkuatnya. Execute memilih langsung 1 unit target untuk dihancurkan.',
                },
                {
                  badge: 'KLON / PANGGIL',
                  tone: 'bg-[#4B6352] text-[#FFFDF7]',
                  title: 'Klon, Panggil Deck/Faksi & Pilih Kuburan',
                  desc: 'Efek Klon menggandakan diri ke baris yang sama. Efek Panggil Deck, Panggil Faksi, maupun Bangkitkan Kuburan (sendiri atau semua lawan) kini membuka menu pemilih agar Anda bebas memilih kartu yang dipanggil!',
                },
                {
                  badge: 'RARITY',
                  tone: 'bg-[#7E22CE] text-[#FFFDF7]',
                  title: '5 Tingkat Rarity & 20 Elemen',
                  desc: 'Biasa (Abu), Langka (Biru Safir ◆), Epik (Ungu Ametis ❖), Legendaris (Emas ♛), dan Mitos (Prismatik ✦) kini punya bingkai & aura berbeda. Total 20 elemen dengan resonansi unik!',
                },
                {
                  badge: 'ORD ⚡',
                  tone: 'bg-[#A6834B] text-[#141313]',
                  title: 'Order (Skill Papan Aktif)',
                  desc: 'Siap pada giliran berikutnya setelah turun. Klik tombol "Order" di kartu untuk menembak lawan, memperkuat sekutu, atau menambah Armor/Shield tanpa menghabiskan jatah main kartu.',
                },
                {
                  badge: 'DW ☠',
                  tone: 'bg-[#6D28D9] text-[#FFFDF7]',
                  title: 'Deathwish (Wasiat Terakhir)',
                  desc: 'Aktif 1x saat unit hancur (Scorch) atau poin efektifnya turun hingga batas minimal (1) akibat serangan. Dapat dibungkam oleh status Lock.',
                },
                {
                  badge: 'CHAOS SURGE ✦',
                  tone: 'bg-[#BE123C] text-[#FFFDF7]',
                  title: 'Skala Kosmik Ekstrem (100–666) & Chaos Surge',
                  desc: 'Kartu bertarung dalam skala ratusan hingga 666 poin (God Is Gone). Setiap unit yang mendarat di Arena Kosmik langsung meledakkan Elemental Chaos Surge unik sesuai elemennya (meteor acak, guncangan mental, rantai badai, gempa baris, hingga anomali realitas)!',
                },
                {
                  badge: 'BAN / BANISH',
                  tone: 'bg-[#7F1D1D] text-[#FCA5A5]',
                  title: 'Sistem Ban Kartu & Banish',
                  desc: 'Host di Lobi dapat mem-Ban kartu mana pun sebelum duel dimulai agar tidak masuk deck/panggilan. Efek Banish di papan melenyapkan unit target langsung ke tumpukan Banish tanpa masuk Kuburan & tanpa memicu Deathwish!',
                },
                {
                  badge: 'CURI / REBUT',
                  tone: 'bg-[#6B21A8] text-[#F3E8FF]',
                  title: 'Curi Kartu Tangan & Rebut Unit',
                  desc: 'Efek Curi Tangan mengambil 1 kartu acak langsung dari tangan (atau deck) lawan. Efek Rebut Unit memindahkan unit lawan (≤ batas poin) ke barisan papan Anda!',
                },
                {
                  badge: 'MAKAN / CONSUME',
                  tone: 'bg-[#9A3412] text-[#FFEDD5]',
                  title: 'Makan Sekutu & Makan Kartu Tangan',
                  desc: 'Consume Sekutu menelan 1 unit sendiri di papan untuk menyerap seluruh poinnya (+Deathwish/Shield/TP sekutu). Devour Tangan memakan 1 kartu pilihan di tangan Anda untuk menambah Power kartu tersebut secara permanen!',
                },
                {
                  badge: 'ANOMALI ✦',
                  tone: 'bg-[#1E1B4B] text-[#C7D2FE]',
                  title: 'Anomali Kosmik, Nova & Ascend',
                  desc: 'Setiap ronde kosmik menghadirkan 1 Anomali global acak (Fluks Supernova, Singularitas Jurang, Pasang Gerhana Darah, Dilasi Krono, Retakan Anarki, atau Gravitasi Titan). Nova menyerang seluruh lawan & +TP sekutu; Ascend menggandakan buff + Shield + Kebal Overload.',
                },
                {
                  badge: 'BNT 🎯',
                  tone: 'bg-[#7E2422] text-[#FFFDF7]',
                  title: 'Bounty (Target Buruan)',
                  desc: 'Unit lawan yang ditandai Buruan akan memberi +1 kartu (tarik deck) dan +60 permanen (klasik +2) ke sekutu terkuat Anda saat unit itu hancur atau jatuh ke 1 poin.',
                },
                {
                  badge: 'KUBUR',
                  tone: 'bg-[#4B6352] text-[#FFFDF7]',
                  title: 'Panggil dari Kuburan',
                  desc: 'Membangkitkan unit terkuat (≤ nilai batas) yang sudah masuk tumpukan buangan dari ronde sebelumnya ke baris sendiri.',
                },
                {
                  badge: 'OL / STBL',
                  tone: 'bg-[#3C3C3C] text-[#FFFDF7]',
                  title: 'Overload > 450 & Stabil',
                  desc: 'Di Arena Kosmik, jika total mentah baris > 450 (atau > 350 saat Bulan Darah; klasik > 18 / > 14), unit terkuat terkena -75 poin (-3 klasik). Kartu berstatus Kebal Overload (STBL) kebal penalti ini.',
                },
                {
                  badge: 'SHD / ARM / RES / LOCK',
                  tone: 'bg-[#1E293B] text-[#FFFDF7]',
                  title: 'Status Unit Dasar',
                  desc: 'Shield menahan 1x serangan penuh; Armor menyerap damage sebelum poin; Resilient bertahan ke ronde berikut; Lock mematikan semua efek pasif/Order/Deathwish.',
                },
                {
                  badge: 'PHANTOM',
                  tone: 'bg-[#551414] text-[#FFFDF7]',
                  title: 'Phantom Bluff',
                  desc: '1x/ronde taruh kartu tertutup dengan klaim ≥200 atau ≤199 (klasik ≥6/≤5). Jika ditantang dan jujur, unit terbuka & dapat +100 bonus (+4 klasik); jika bohong langsung hangus.',
                },
                {
                  badge: 'OVERCLOCK / SCARS',
                  tone: 'bg-[#2B2218] text-[#D4A351]',
                  title: 'Chrono Overclock & Scars',
                  desc: 'Overclock (1x/duel): main 2 kartu dalam 1 giliran dengan hutang -1 kartu di ronde berikut. Board Scars meninggalkan jejak elemen (+2 cocok / +1 beda) antar ronde.',
                },
              ].map((m) => (
                <div
                  key={m.title}
                  className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${m.tone}`}
                    >
                      {m.badge}
                    </span>
                    <span className="font-semibold text-[#FFFDF7]">
                      {m.title}
                    </span>
                  </div>
                  <p className="text-[#D9D9D9]/80 leading-snug">{m.desc}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'weather' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  icon: CloudSnow,
                  color: '#67E8F9',
                  name: 'Frost (Beku)',
                  desc: 'Semua unit terbuka di baris lawan terdampak mendapat -55 poin (klasik -2, dibatasi min. 1 poin).',
                },
                {
                  icon: Sun,
                  color: '#FBBF24',
                  name: 'Rally (Sorak Api)',
                  desc: 'Menghangatkan baris sendiri: semua unit terbuka di baris target mendapat +55 poin (klasik +2).',
                },
                {
                  icon: Droplets,
                  color: '#A3E635',
                  name: 'Korosi (Asam Beracun)',
                  desc: 'Setiap awal giliran pemilik baris, unit terkuat di baris itu terkena -45 poin permanen (klasik -1).',
                },
                {
                  icon: CloudLightning,
                  color: '#38BDF8',
                  name: 'Badai Petir (2 Giliran)',
                  desc: 'Menyambar unit paling kiri & paling kanan di baris lawan sebesar -65 poin (klasik -2) tiap awal giliran selama 2 giliran.',
                },
                {
                  icon: Flame,
                  color: '#EF4444',
                  name: 'Bulan Darah (Bloodmoon)',
                  desc: 'Memberi +85 poin ke semua unit baris sendiri (klasik +3), namun menurunkan ambang Overload dari 450 menjadi 350!',
                },
                {
                  icon: Moon,
                  color: '#A855F7',
                  name: 'Gerhana (Eclipse)',
                  desc: 'Bayangan, Hampa, Darah & Psikis mendapat +70; sedangkan Api, Biologis, Cahaya & Alam terkena -70 (klasik ±2).',
                },
                {
                  icon: Shield,
                  color: '#CBD5E1',
                  name: 'Clear / Stasis Cuaca',
                  desc: 'Membersihkan seluruh efek cuaca aktif dari keempat baris di papan sekaligus.',
                },
                {
                  icon: Crosshair,
                  color: '#D4A351',
                  name: 'Taktik Cuaca & Skil Pemimpin',
                  desc: 'Sebagian Pemimpin dapat menghapus cuaca negatif (Frost/Korosi/Badai) pada barisnya sambil melukai lawan.',
                },
              ].map((w) => {
                const Icon = w.icon;
                return (
                  <div
                    key={w.name}
                    className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 flex items-start gap-2.5"
                  >
                    <div
                      className="p-2 rounded-md bg-[#121111] border border-[#3C3C3C] shrink-0"
                      style={{ color: w.color }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[#FFFDF7]">{w.name}</div>
                      <p className="text-[#D9D9D9]/80 leading-snug">{w.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'conquest' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    title: '1 Papan Melingkar (3–6 Lord)',
                    desc: 'Semua Lord & kartunya tampil bersamaan mengelilingi Wilayah tengah. Anda dapat mengganti tata letak uji coba (Ringkas / 2-Baris / Hybrid) di bar atas.',
                  },
                  {
                    title: 'Dewan Wilayah & Eliminasi',
                    desc: 'Tiap ronde (5–10 ronde), semua Lord mem-vote 1 wilayah di peta. Pemilik wilayah bertahan mendapat Bonus Tuan Rumah. Lord dengan 0 wilayah akan tereliminasi.',
                  },
                  {
                    title: 'Teknologi & Curi Kartu Lawan',
                    desc: 'Mulai Ronde 2, pilih 1 dari 3 Teknologi/Rampasan (termasuk menyalin kartu unit lawan atau menarik kartu acak lintas faksi). Kuburan otomatis dikocok ulang bila deck habis!',
                  },
                  {
                    title: 'Event Lingkungan & Serbuan Goblin',
                    desc: 'Tiap ronde memicu Event Alam acak. Jika Event Goblin muncul, Goblin Boss menyerang Lord acak tiap putaran penuh — serang Boss untuk meraih Jarahan atau perebutan wilayah bisa direbut Goblin!',
                  },
                  {
                    title: 'Berbagi Kartu (3–6 Pemain)',
                    desc: 'Saat bermain lebih dari 2 pemain, tiap Lord bisa mengirim 1 kartu dari tangannya ke Lord aktif lain per ronde (saat Dewan Wilayah atau Pertempuran) tanpa memakan giliran. Isi kartu hanya terlihat pengirim & penerima.',
                  },
                  {
                    title: 'Mode All of One (2P & 3–6P)',
                    desc: 'Aktifkan di halaman awal atau Lobi: semua pemain mendapat 32 kartu acak gabungan seluruh faksi, 12 kartu awal (3x Mulligan), dan +4 kartu setiap ronde dengan daur ulang kuburan otomatis.',
                  },
                  {
                    title: 'Toko Wilayah & Waktu Break',
                    desc: 'Tiap akhir ronde Anda mendapat Koin Perang (+2/wilayah, +2 pemenang, +2 pembantai Boss) untuk membeli kartu/buff di Toko Wilayah. Fase Break & Dewan bebas waktu hingga semua pemain siap.',
                  },
                  {
                    title: 'Skala Kosmik & Ban Kartu',
                    desc: 'Saat faksi Kosmik (ratusan poin) aktif, seluruh bonus Wilayah, Koalisi, Teknologi, Jejak (Scars), Goblin Boss, dan Item Toko otomatis ikut diskalakan besar! Host juga dapat mem-ban kartu sebelum bertanding di Lobi.',
                  },
                ].map((c) => (
                  <div
                    key={c.title}
                    className="rounded-lg border border-[#A6834B]/60 bg-[#181515] p-3 space-y-1"
                  >
                    <div className="font-semibold text-[#D4A351]">{c.title}</div>
                    <p className="text-[#D9D9D9]/85 leading-snug">{c.desc}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-[#551414] bg-[#1A1515] px-3 py-2 text-[11px] text-[#D9D9D9]">
                <strong>Catatan Admin:</strong> Jumlah ronde bawaan, wilayah netral, timer voting/teknologi, kekuatan Goblin, serta mode layout mana saja yang aktif dapat disesuaikan di panel <span className="text-[#D4A351] font-mono">/admin</span>.
              </div>
            </div>
          )}

          {tab === 'cosmic' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#7E2422] bg-[#1D1216] p-3.5 space-y-1.5">
                <div className="font-semibold text-[#F43F5E] text-sm">
                  ✦ Anomali Kosmik & 20 Elemen Chaos Surge
                </div>
                <p className="text-[#D9D9D9]/85 leading-relaxed">
                  Setiap ronde di Pertarungan Kosmik memicu 1 dari <strong>6 Anomali Kosmik</strong> acak (<em>Fluks Supernova, Singularitas Jurang, Pasang Gerhana Darah, Dilasi Krono, Retakan Anarki, Gravitasi Titan</em>) dan tiap kartu unit yang turun meledakkan efek <strong>Chaos Surge</strong> sesuai elemennya (20 elemen).
                </p>
              </div>

              <div className="rounded-lg border border-[#F59E0B]/70 bg-[#1B1611] p-3.5 space-y-1.5">
                <div className="font-semibold text-[#FDE68A] text-sm">
                  ∞ Rahasia Mode Wilayah: There is No God & Loop Abadi
                </div>
                <p className="text-[#D9D9D9]/85 leading-relaxed">
                  Kartu Mitos <strong>There is No God</strong> (10.000 Poin) hanya muncul sangat langka (<strong>5% peluang</strong>, maks. 1 salinan di <strong>Mode Wilayah</strong>, 1x/permainan). Ketika diturunkan, ia menghancurkan seluruh 1 baris lawan dan memicu <strong>Loop Abadi</strong>: tak ada pemenang saat Pass, batas baris menjadi <strong>∞</strong>, dan tangan yang kosong terus terisi otomatis!
                </p>
              </div>

              <div className="rounded-lg border border-[#E879F9]/70 bg-[#191124] p-3.5 space-y-1.5">
                <div className="font-semibold text-[#F5D0FE] text-sm">
                  ∞ Pemutus Loop: The Null (Outer Void Pantheon)
                </div>
                <p className="text-[#D9D9D9]/85 leading-relaxed">
                  <strong>The Null (Poin ∞)</strong> tidak ada di deck mana pun. Ia hanya bisa dipanggil saat <strong>Loop Abadi</strong> aktif setelah pemain mengumpulkan <strong>Segel Kartu Angka Tertinggi</strong> tiap faksi (<strong>5 kartu tertinggi faksi berbeda</strong> di All of One, atau kartu tertinggi semua Lord aktif di Wilayah Biasa). Tekan tombol <strong>∞ PANGGIL THE NULL</strong> untuk membanish There is No God selamanya — ronde langsung berakhir <strong>Seri Kehampaan</strong> dan pemanggilnya tidak dihitung menang.
                </p>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2 sm:py-2.5 short-ls-compact-py border-t border-[#551414] bg-[#181515] shrink-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#D9D9D9]/75">
            <Sparkles className="w-3.5 h-3.5 text-[#D4A351]" />
            <Skull className="w-3.5 h-3.5 text-[#C084FC]" />
            Gunakan efek rantai & cuaca untuk membalikkan papan!
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#7E2422] hover:bg-[#551414] px-4 py-1.5 text-xs font-semibold text-[#FFFDF7] cursor-pointer"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
}
