import { useState } from 'react';
import { Award, CheckCircle2, HelpCircle, RotateCcw, Swords, X, XCircle } from 'lucide-react';

const PUZZLE_STORAGE_KEY = 'lb_puzzles_v1';

interface PuzzleOption {
  id: string;
  title: string;
  desc: string;
  isCorrect: boolean;
  feedback: string;
}

interface PuzzleDefinition {
  id: string;
  title: string;
  difficulty: 'Pemula' | 'Menengah' | 'Taktis';
  scenario: string;
  boardSummary: {
    enemyRow: string;
    yourRow: string;
    hand: string;
  };
  goal: string;
  options: PuzzleOption[];
}

const PUZZLES: PuzzleDefinition[] = [
  {
    id: 'puz_taunt',
    title: 'Menembus Tembok Taunt',
    difficulty: 'Pemula',
    scenario:
      'Lawan punya Shoggoth Guardian (160 + TAUNT) dan Elder Seer (340) di Baris Depan (total 500). Skor Anda di papan saat ini 220.',
    boardSummary: {
      enemyRow: 'Shoggoth (160 • TAUNT) + Elder Seer (340) = 500',
      yourRow: 'Deep One (220)',
      hand: 'Hunter of Yharnam (190 • Damage Pilih Target 150) & Night-Gaunt (150)',
    },
    goal: 'Skor Anda tertinggal 280 poin dengan sisa 2 kartu. Mana urutan langkah yang paling unggul?',
    options: [
      {
        id: 'opt_a',
        title: 'Tembak Elder Seer (340) dengan Hunter -> lalu Night-Gaunt',
        desc: 'Langsung mengincar unit terkuat lawan (340).',
        isCorrect: false,
        feedback:
          'Ditolak! Lawan memiliki Shoggoth TAUNT aktif, sehingga skill target tunggal wajib mengenai Shoggoth (160) terlebih dahulu.',
      },
      {
        id: 'opt_b',
        title: 'Turunkan Hunter (190) tembak Shoggoth (-150) -> Night-Gaunt (150)',
        desc: 'Patahkan skor & kejar selisih +340 poin.',
        isCorrect: true,
        feedback:
          'Tepat! Hunter menambah +190 dan memotong Shoggoth -150 (total swing +340), lalu Night-Gaunt menutup +150 sehingga skormu jadi 560 vs 350 — menang bersih!',
      },
      {
        id: 'opt_c',
        title: 'Pass sekarang untuk menghemat kartu',
        desc: 'Menyerah ronde ini dan bawa 2 kartu ke ronde depan.',
        isCorrect: false,
        feedback:
          'Jika ini ronde penentuan atau kamu masih bisa menang 2 kartu vs papan lawan yang hampir habis, Pass malah membuang kemenangan mudah.',
      },
    ],
  },
  {
    id: 'puz_overload',
    title: 'Hindari Overload & Picu Sinergi',
    difficulty: 'Menengah',
    scenario:
      'Mekanik Overload (>350/unit) & Spatial Link (+20/tetangga ID sama) aktif. Di Baris Depan Anda sudah ada 1 Abyssal Herald (340, Void). Baris Belakang kosong.',
    boardSummary: {
      enemyRow: 'Total Lawan: 390',
      yourRow: 'Depan: Abyssal Herald (340, Void) | Belakang: Kosong',
      hand: 'Abyssal Herald (340, Void • Posisi Bebas)',
    },
    goal: 'Anda punya 1 kartu terakhir yang sama (Abyssal Herald 340, Bebas). Taruh di baris mana agar skor total Anda mengalahkan 390 tanpa kena Overload?',
    options: [
      {
        id: 'opt_a',
        title: 'Taruh di Baris Depan di sebelah Abyssal Herald',
        desc: 'Mengaktifkan Spatial Link (+20 per kartu) -> 340 + 20 = 360 masing-masing.',
        isCorrect: false,
        feedback:
          'Hati-hati! Karena Spatial Link menaikkan keduanya dari 340 menjadi 360 (>350), KEDUANYA langsung terkena penalti Overload dan turun drastis!',
      },
      {
        id: 'opt_b',
        title: 'Taruh di Baris Belakang yang masih kosong',
        desc: 'Pisahkan baris -> Depan tetap 340, Belakang 340.',
        isCorrect: true,
        feedback:
          'Jenius! Total papan Anda menjadi 340 + 340 = 680 (>390) dan tidak ada satu pun yang melewati batas Overload 350.',
      },
    ],
  },
  {
    id: 'puz_jade',
    title: 'Kutukan Jade Emperor & Shield',
    difficulty: 'Taktis',
    scenario:
      'Di Baris Belakang lawan ada Ruin Haunter (360 + SHIELD aktif) dan Satyr Bard (265). Di deck lawan masih ada unit lemah (100).',
    boardSummary: {
      enemyRow: 'Belakang: Ruin Haunter (360 • SHD) + Satyr Bard (265) = 625',
      yourRow: 'Depan: Deep One (140)',
      hand: 'Jade Emperor (420 • Kutukan unit terkuat) & Spark Mage (120 • Damage 40)',
    },
    goal: 'Bagaimana cara memastikan Kutukan Jade Emperor berhasil mengubah Ruin Haunter menjadi unit 100?',
    options: [
      {
        id: 'opt_a',
        title: 'Langsung pakai Jade Emperor ke Ruin Haunter, lalu Spark Mage',
        desc: 'Keluarkan kartu Mythic terkuat dulu.',
        isCorrect: false,
        feedback:
          'Sayang sekali! Ruin Haunter masih punya SHIELD (SHD), sehingga Kutukan Jade Emperor habis hanya untuk memecahkan Shield dan Ruin Haunter tetap 360!',
      },
      {
        id: 'opt_b',
        title: 'Pakai Spark Mage pecahkan Shield Ruin Haunter -> lalu Jade Emperor kutuk Ruin Haunter',
        desc: 'Pancing & pecahkan Shield dengan damage kecil terlebih dahulu.',
        isCorrect: true,
        feedback:
          'Sempurna! Spark Mage (40 dmg) diserap Shield tanpa merusak giliran besar, lalu Jade Emperor (420) langsung mengubah Ruin Haunter menjadi unit 100 dari deck lawan!',
      },
      {
        id: 'opt_c',
        title: 'Pakai Jade Emperor menargetkan Satyr Bard (265)',
        desc: 'Satyr Bard tidak punya Shield.',
        isCorrect: false,
        feedback:
          'Tidak bisa! Kutukan Jade Emperor hanya dapat menargetkan unit TERKUAT (non-immune/unik) di baris tersebut, yaitu Ruin Haunter (360).',
      },
    ],
  },
];

function loadSolvedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PUZZLE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSolvedIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PUZZLE_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

interface PuzzleChallengeModalProps {
  open: boolean;
  onClose: () => void;
}

export function PuzzleChallengeModal({
  open,
  onClose,
}: PuzzleChallengeModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [pickedOptionId, setPickedOptionId] = useState<string | null>(null);
  const [solvedIds, setSolvedIds] = useState<string[]>(() => loadSolvedIds());

  if (!open) return null;

  const puzzle = PUZZLES[activeIndex] ?? PUZZLES[0];
  const picked = puzzle.options.find((o) => o.id === pickedOptionId) ?? null;

  const handleSelectOption = (opt: PuzzleOption) => {
    setPickedOptionId(opt.id);
    if (opt.isCorrect && !solvedIds.includes(puzzle.id)) {
      const next = [...solvedIds, puzzle.id];
      setSolvedIds(next);
      saveSolvedIds(next);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#0D0B0C]/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] rounded-2xl border-2 border-[#A6834B]/80 bg-[#141313] shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-4 sm:px-5 py-2 sm:py-3 short-ls-compact-py border-b border-[#3C3C3C] bg-gradient-to-r from-[#1D1415] via-[#191514] to-[#141313] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2A1D12] border border-[#D4A351]/70 flex items-center justify-center shrink-0">
              <Swords className="w-4 h-4 text-[#D4A351]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-gothic text-lg sm:text-xl text-[#FFFDF7] leading-none truncate">
                Puzzle Taktis 1 Ronde ({solvedIds.length}/{PUZZLES.length} Selesai)
              </h2>
              <p className="text-[11px] text-[#D9D9D9]/75 mt-0.5 short-ls-hide">
                Latih kombinasi Taunt, Overload, Sinergi, Shield, dan Kutukan dalam skenario cepat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#3C3C3C] bg-[#181515] hover:bg-[#551414]/50 p-1.5 text-[#D9D9D9] cursor-pointer shrink-0"
            aria-label="Tutup Puzzle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Puzzle Tabs */}
        <div className="shrink-0 px-4 sm:px-5 py-1.5 sm:py-2 border-b border-[#2C2828] bg-[#161414] flex flex-nowrap overflow-x-auto slim-scroll gap-1.5">
          {PUZZLES.map((p, idx) => {
            const solved = solvedIds.includes(p.id);
            const active = idx === activeIndex;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPickedOptionId(null);
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                  active
                    ? 'border-[#D4A351] bg-[#2B2014] text-[#FDE68A] shadow'
                    : 'border-[#3C3C3C] bg-[#141313] text-[#D9D9D9]/80 hover:border-[#A6834B]'
                }`}
              >
                {solved ? (
                  <Award className="w-3.5 h-3.5 text-[#86EFAC]" />
                ) : (
                  <HelpCircle className="w-3.5 h-3.5 text-[#D4A351]" />
                )}
                <span>
                  #{idx + 1} {p.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body: 2-Column Tactical Arena on Landscape & Desktop */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll p-3 sm:p-4 gap-3 sm:gap-4">
          {/* Left Column: Arena Snapshot */}
          <div className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll rounded-xl border border-[#3C3C3C] bg-[#171414] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-gothic text-lg text-[#FDE68A]">
                {puzzle.title}
              </h3>
              <span className="rounded-full border border-[#A6834B]/70 bg-[#211A14] px-2.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                Tingkat: {puzzle.difficulty}
              </span>
            </div>

            <p className="text-xs text-[#EAE6DF] leading-relaxed">
              {puzzle.scenario}
            </p>

            <div className="space-y-1.5 text-[11px]">
              <div className="rounded-lg border border-[#7E2422]/60 bg-[#1F1213] px-2.5 py-2">
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#FCA5A5]">
                  Papan Lawan
                </div>
                <div className="text-[#EAE6DF] mt-0.5">{puzzle.boardSummary.enemyRow}</div>
              </div>
              <div className="rounded-lg border border-[#4B6352]/60 bg-[#121D16] px-2.5 py-2">
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#86EFAC]">
                  Papan Anda
                </div>
                <div className="text-[#EAE6DF] mt-0.5">{puzzle.boardSummary.yourRow}</div>
              </div>
              <div className="rounded-lg border border-[#A6834B]/60 bg-[#1D1711] px-2.5 py-2">
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
                  Di Tangan Anda
                </div>
                <div className="text-[#EAE6DF] mt-0.5">{puzzle.boardSummary.hand}</div>
              </div>
            </div>

            <div className="rounded-lg border border-[#7E2422]/80 bg-gradient-to-r from-[#2D1315] to-[#1D1314] px-3 py-2 text-xs font-semibold text-[#FFFDF7]">
              Target: {puzzle.goal}
            </div>
          </div>

          {/* Right Column: Tactical Choices & Verdict */}
          <div className="shrink-0 landscape:shrink md:shrink landscape:col-span-6 md:col-span-6 landscape:overflow-y-auto md:overflow-y-auto slim-scroll flex flex-col gap-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#D4A351]">
              Pilih Langkah Taktis
            </div>
            <div className="space-y-2">
              {puzzle.options.map((opt, oIdx) => {
                const isPicked = pickedOptionId === opt.id;
                const letter = String.fromCharCode(65 + oIdx);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className={`w-full text-left rounded-xl border p-2.5 sm:p-3 transition cursor-pointer flex items-start gap-2.5 ${
                      isPicked
                        ? opt.isCorrect
                          ? 'border-[#4ADE80] bg-[#14261A] ring-1 ring-[#86EFAC]/50'
                          : 'border-[#EF4444] bg-[#2D1415] ring-1 ring-[#FCA5A5]/40'
                        : 'border-[#3C3C3C] bg-[#181515] hover:border-[#A6834B]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md border flex items-center justify-center text-[11px] font-extrabold shrink-0 mt-0.5 ${
                        isPicked
                          ? 'border-[#FDE68A] bg-[#7E2422] text-[#FFFDF7]'
                          : 'border-[#3C3C3C] bg-[#141313] text-[#D4A351]'
                      }`}
                    >
                      {letter}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#FFFDF7]">{opt.title}</div>
                      <div className="text-[11px] text-[#D9D9D9]/75 mt-0.5">{opt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {picked && (
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed flex items-start gap-2 ${
                  picked.isCorrect
                    ? 'border-[#4B6352] bg-[#132419] text-[#BBF7D0]'
                    : 'border-[#7E2422] bg-[#2B1214] text-[#FECACA]'
                }`}
              >
                {picked.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#86EFAC]" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FCA5A5]" />
                )}
                <div className="flex-1">
                  <div className="font-bold mb-0.5">
                    {picked.isCorrect ? 'Jawaban Tepat!' : 'Belum Tepat'}
                  </div>
                  <p>{picked.feedback}</p>
                </div>
                {!picked.isCorrect && (
                  <button
                    type="button"
                    onClick={() => setPickedOptionId(null)}
                    className="inline-flex items-center gap-1 rounded border border-[#FCA5A5]/50 px-2 py-0.5 text-[10px] font-semibold cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Coba Lagi
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
