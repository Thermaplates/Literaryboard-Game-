import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, GraduationCap, X } from 'lucide-react';
import type { GamePhase } from '@aetherboard/shared';

export interface BadgeGlossaryItem {
  code: string;
  name: string;
  desc: string;
  tone: string;
}

export const BADGE_GLOSSARY: BadgeGlossaryItem[] = [
  {
    code: 'SHD',
    name: 'Shield',
    desc: 'Menangkis 1x serangan, kutukan, atau penghancur.',
    tone: 'bg-[#0369A1] text-[#FFFDF7]',
  },
  {
    code: 'TP',
    name: 'Temporary Points',
    desc: 'Perisai angka sementara; menahan damage sebelum power asli berkurang.',
    tone: 'bg-[#0F766E] text-[#ECFEFF]',
  },
  {
    code: 'TAUNT',
    name: 'Taunt',
    desc: 'Memaksa skill target tunggal lawan menyerang unit ini terlebih dahulu.',
    tone: 'bg-[#B45309] text-[#FFFDF7]',
  },
  {
    code: 'DW',
    name: 'Deathwish',
    desc: 'Efek wasiat aktif saat kartu ini hancur atau masuk Kuburan.',
    tone: 'bg-[#6D28D9] text-[#FFFDF7]',
  },
  {
    code: 'ORD',
    name: 'Order',
    desc: 'Skill manual; klik tombol Order di kartu saat berkilau emas.',
    tone: 'bg-[#D4A351] text-[#141313]',
  },
  {
    code: 'RES',
    name: 'Resilient',
    desc: 'Bertahan di papan saat berganti ke ronde berikutnya.',
    tone: 'bg-[#4B6352] text-[#FFFDF7]',
  },
  {
    code: 'STBL',
    name: 'Stabil / Kebal OL',
    desc: 'Unit dan barisnya kebal terhadap penalti Overload (-3 / -30).',
    tone: 'bg-[#A6834B] text-[#141313]',
  },
  {
    code: 'IMM',
    name: 'Immune',
    desc: 'Tidak bisa dipilih sebagai target langsung skill lawan.',
    tone: 'bg-[#5B21B6] text-[#FFFDF7]',
  },
  {
    code: 'LOCK',
    name: 'Locked',
    desc: 'Skill Order, Deathwish, Taunt, dan efek pasif unit ini dimatikan.',
    tone: 'bg-[#551414] border border-[#E06D6B] text-[#FFFDF7]',
  },
  {
    code: 'LINK / RNT',
    name: 'Sinergi Baris',
    desc: 'Kartu sebelah dengan ID sama (Link) atau elemen berantai (Resonance) memberi bonus poin.',
    tone: 'bg-[#1E3A3A] text-[#99F6E4]',
  },
];

interface InMatchCoachProps {
  phase: GamePhase;
  round: number;
  isMyTurn: boolean;
  mePassed: boolean;
  hasSelectedCard: boolean;
  isPickingTarget: boolean;
  oppPassedAndWeLead: boolean;
  onDismiss: () => void;
}

export function InMatchCoach({
  phase,
  round,
  isMyTurn,
  mePassed,
  hasSelectedCard,
  isPickingTarget,
  oppPassedAndWeLead,
  onDismiss,
}: InMatchCoachProps) {
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  if (phase === 'match_over') return null;

  let title = 'Coach 1v1';
  let tip = 'Perhatikan giliran dan skor baris sebelum bertindak.';
  let accent = 'border-[#A6834B]/70 bg-[#1B1713]/95';

  if (phase === 'ban_draft') {
    title = 'Fase Ban Kartu (30 Detik)';
    tip =
      'Pilih maksimal 1 kartu kuat lawan untuk dilarang di duel ini, atau klik Lewati. There is No God & The Null tidak bisa di-ban.';
  } else if (phase === 'mulligan') {
    title = `Ronde ${round} • Tahap Mulligan`;
    tip =
      'Tukar kartu di tangan yang kurang cocok (atau ber-power kecil), lalu tekan "Selesai Mulligan" untuk mulai bermain.';
  } else if (phase === 'round_summary') {
    title = `Akhir Ronde ${round}`;
    tip =
      'Pemain dengan skor tertinggi memenangkan ronde ini. Unit bertanda RES bertahan ke ronde berikutnya.';
  } else if (phase === 'playing') {
    if (mePassed) {
      title = 'Menunggu Lawan';
      tip =
        'Kamu sudah Pass. Kartu yang tersisa di tangan disimpan aman untuk ronde selanjutnya.';
    } else if (!isMyTurn) {
      title = 'Giliran Lawan';
      tip =
        'Sambil menunggu lawan bergerak, klik kartu mana saja untuk membaca efeknya atau cek Kamus Badge di kanan.';
    } else if (isPickingTarget) {
      title = 'Langkah 3/3 • Pilih Target';
      tip =
        'Klik kartu/baris lawan yang bercahaya merah dengan tanda bidikan untuk menyelesaikan skill.';
      accent = 'border-[#EF4444]/70 bg-[#261213]/95';
    } else if (hasSelectedCard) {
      title = 'Langkah 2/2 • Taruh ke Baris';
      tip =
        'Klik baris yang menyala emas (Baris Depan / Belakang Anda, atau baris lawan jika kartu Spy/Cuaca).';
      accent = 'border-[#D4A351] bg-[#211B13]/95';
    } else if (oppPassedAndWeLead) {
      title = 'Saran Taktis • Saatnya Pass!';
      tip =
        'Lawan sudah Pass dan skormu sudah unggul! Tekan tombol PASS agar tidak membuang kartu untuk ronde berikutnya.';
      accent = 'border-[#4B6352] bg-[#162019]/95';
    } else {
      title = 'Langkah 1/2 • Pilih Kartu';
      tip =
        'Klik 1 kartu di tanganmu di bawah, atau seret langsung ke baris. Tujuan: menang 2 dari 3 ronde dengan skor total lebih tinggi.';
      accent = 'border-[#4B6352] bg-[#171C18]/95';
    }
  }

  return (
    <div
      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] shadow-md transition ${accent}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <GraduationCap className="w-4 h-4 text-[#D4A351] shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0 leading-snug">
            <span className="font-bold text-[#FDE68A] mr-1.5">{title}:</span>
            <span className="text-[#EAE6DF]">{tip}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setGlossaryOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-[#A6834B]/60 bg-[#141313]/80 hover:bg-[#241E1E] px-2 py-0.5 text-[10px] font-semibold text-[#FDE68A] cursor-pointer"
          >
            <BookOpen className="w-3 h-3" />
            <span>Kamus Badge</span>
            {glossaryOpen ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded p-0.5 text-[#D9D9D9]/70 hover:text-[#FFFDF7] cursor-pointer"
            title="Sembunyikan Coach"
            aria-label="Sembunyikan Coach"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {glossaryOpen && (
        <div className="mt-2 pt-2 border-t border-[#3C3C3C]/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
          {BADGE_GLOSSARY.map((item) => (
            <div
              key={item.code}
              className="rounded border border-[#3C3C3C]/70 bg-[#141313]/85 px-2 py-1 text-[10px] leading-tight"
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className={`px-1 py-0.2 rounded text-[8px] font-extrabold ${item.tone}`}>
                  {item.code}
                </span>
                <span className="font-semibold text-[#FFFDF7]">{item.name}</span>
              </div>
              <p className="text-[#D9D9D9]/80">{item.desc}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
