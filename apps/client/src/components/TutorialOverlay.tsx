import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Crown,
  Flame,
  GraduationCap,
  Layers,
  Play,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { markTutorialCompleted } from '../utils/playerProfile';

interface TutorialOverlayProps {
  open: boolean;
  onClose: () => void;
  onStartBeginnerMatch?: () => void;
}

interface TutorialStep {
  title: string;
  badge: string;
  icon: typeof Layers;
  accent: string;
  summary: string;
  points: string[];
  tip: string;
}

const STEPS: TutorialStep[] = [
  {
    title: 'Tujuan & Skor Ronde',
    badge: 'Langkah 1 / 5',
    icon: Layers,
    accent: '#D4A351',
    summary:
      'Menangkan ronde dengan mengumpulkan total poin tertinggi dari Baris Depan + Baris Belakang Anda.',
    points: [
      'Duel dimainkan Best-of-3 (raih 2 Permata Kemenangan).',
      'Perang Wilayah (Conquest) memperebutkan wilayah di peta tiap ronde (4–6 ronde).',
      'Jika Anda merasa sudah unggul dan ingin menghemat kartu untuk ronde berikutnya, tekan Pass.',
    ],
    tip: 'Jangan habiskan semua kartu kuat di Ronde 1 — simpan sebagian untuk ronde penentuan!',
  },
  {
    title: 'Menurunkan Kartu & Memilih Target',
    badge: 'Langkah 2 / 5',
    icon: Crosshair,
    accent: '#38BDF8',
    summary:
      'Memainkan kartu selalu 2 langkah sederhana: taruh di papan Anda dulu, lalu klik target lawan jika kartu punya efek target.',
    points: [
      'Klik atau seret kartu dari tangan ke Baris Depan / Belakang Anda yang menyala emas.',
      'Jika kartu punya skill serangan/eksekusi/kutukan, unit atau baris lawan akan menyala merah untuk dipilih.',
      'Salah klik kartu? Tekan tombol Batal atau tombol Esc di keyboard kapan saja.',
    ],
    tip: 'Unit berikon Taunt (Tameng Oranye) wajib ditarget lebih dulu oleh skill single-target.',
  },
  {
    title: 'Sinergi Elemen & Bahaya Overload',
    badge: 'Langkah 3 / 5',
    icon: Flame,
    accent: '#F59E0B',
    summary:
      'Posisi kartu di baris menentukan bonus rantai elemen — tetapi jangan sampai satu baris kelebihan beban.',
    points: [
      'Spatial Link (+2 atau skala Kosmik): taruh unit berelemen sama bersebelahan.',
      'Elemental Resonance (+1 atau skala Kosmik): taruh pasangan rantai elemen berbeda yang selaras (misal Api + Angin).',
      'Overload: jika total poin 1 baris melampaui batas (18 normal / 380 Kosmik), 1 unit paling awal terkena penalti!',
    ],
    tip: 'Bagi unit kuat Anda secara merata antara Baris Depan dan Belakang agar terhindar dari Overload.',
  },
  {
    title: 'Skill Khusus: Leader, Order, Deathwish & Phantom',
    badge: 'Langkah 4 / 5',
    icon: Crown,
    accent: '#A78BFA',
    summary:
      'Selain poin dasar, setiap faksi membawa kemampuan taktis untuk membalikkan keadaan.',
    points: [
      'Leader Skill: kemampuan pemimpin faksi (1x per match atau 1x per ronde).',
      'Order (ORD): aktif 1 giliran setelah unit turun dan bisa dipakai GRATIS tanpa menghabiskan giliran!',
      'Deathwish (DW): otomatis aktif saat unit hancur. Gunakan Lock untuk membungkam skill/Order/DW musuh.',
      'Phantom: taruh 1 unit tertutup untuk mengecoh lawan; lawan bisa menantang jika curiga.',
    ],
    tip: 'Di mode Conquest, buka Toko Wilayah saat fase Break / Dewan untuk beli bonus skor & TP.',
  },
  {
    title: 'Event Puncak: There is No God & Loop Abadi',
    badge: 'Langkah 5 / 5',
    icon: Sparkles,
    accent: '#E879F9',
    summary:
      'Jika Event There is No God aktif dan kartu terlarang ini turun, aturan normal hancur dan Loop Abadi dimulai.',
    points: [
      'There is No God kebal mutlak — tidak bisa dihancurkan oleh Scorch, Execute, Banish, maupun skill lawan.',
      'Saat Loop Abadi aktif: tombol PASS TERKUNCI dan batas baris menjadi tak terbatas (∞).',
      'Untuk memutus Loop, pemain harus mengumpulkan Segel Pantheon (kartu Apex/Mythic) hingga tombol "Panggil The Null" menyala!',
    ],
    tip: 'Hanya The Null yang mampu melenyapkan There is No God dan mengizinkan pemain kembali Pass.',
  },
];

export function TutorialOverlay({
  open,
  onClose,
  onStartBeginnerMatch,
}: TutorialOverlayProps) {
  const [stepIdx, setStepIdx] = useState(0);
  if (!open) return null;

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === STEPS.length - 1;

  const handleClose = () => {
    markTutorialCompleted();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#141313]/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-3xl max-h-[94dvh] rounded-2xl border-2 border-[#A6834B]/80 bg-[#141313] shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2 sm:py-3 short-ls-compact-py border-b border-[#551414] bg-gradient-to-r from-[#1D1415] via-[#181515] to-[#141313]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#2A1D12] border border-[#D4A351]/70 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4 text-[#D4A351]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest text-[#D4A351] font-bold">
                Panduan Pemula Interaktif • {step.badge}
              </div>
              <h2 className="font-gothic text-lg sm:text-xl leading-none truncate">
                {step.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg bg-[#1A1717] border border-[#3C3C3C] text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Codex Body: Diamond Step Rail + Content */}
        <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-hidden">
          <aside className="landscape:col-span-4 md:col-span-4 shrink-0 border-b landscape:border-b-0 md:border-b-0 landscape:border-r md:border-r border-[#8F7A52]/25 bg-[#0C0F0F]/75 px-3 py-1.5 landscape:py-3 md:py-4 flex landscape:flex-col md:flex-col items-center landscape:items-stretch md:items-stretch gap-1.5 overflow-x-auto slim-scroll relative">
            <div className="hidden landscape:block md:block absolute left-[22px] top-6 bottom-6 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/40 to-transparent pointer-events-none" />
            {STEPS.map((s, idx) => {
              const active = idx === stepIdx;
              const visited = idx < stepIdx;
              return (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`relative z-10 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[11px] sm:text-xs font-semibold transition whitespace-nowrap landscape:whitespace-normal md:whitespace-normal cursor-pointer ${
                    active
                      ? 'text-[#86EFAC] bg-gradient-to-r from-[#1A3B32]/85 to-transparent'
                      : visited
                        ? 'text-[#FDE68A]/85 hover:text-[#FFFDF7]'
                        : 'text-[#D9D9D9]/65 hover:text-[#FFFDF7]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                      active
                        ? 'bg-[#86EFAC] border-[#BBF7D0] shadow-[0_0_8px_rgba(134,239,172,0.85)]'
                        : visited
                          ? 'bg-[#D4A351] border-[#FDE68A]'
                          : 'bg-[#141717] border-[#8F7A52]/70'
                    }`}
                  />
                  <span className="truncate">{s.title}</span>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 min-h-0 landscape:col-span-8 md:col-span-8 overflow-y-auto slim-scroll p-3 sm:p-4 space-y-2.5 sm:space-y-3">
            <div
              className="rounded-xl border p-3 flex items-start gap-3"
              style={{
                borderColor: `${step.accent}66`,
                backgroundColor: '#191616',
              }}
            >
              <div
                className="p-2 rounded-lg shrink-0 border"
                style={{
                  borderColor: `${step.accent}88`,
                  backgroundColor: `${step.accent}18`,
                }}
              >
                <Icon className="w-5 h-5" style={{ color: step.accent }} />
              </div>
              <p className="text-xs sm:text-sm text-[#FFFDF7] leading-relaxed">
                {step.summary}
              </p>
            </div>

            <ul className="space-y-2">
              {step.points.map((pt, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-xl border border-[#2F2A2A] bg-[#181616] px-3 py-2 text-xs text-[#D9D9D9] leading-relaxed"
                >
                  <span
                    className="shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold mt-0.5"
                    style={{ backgroundColor: '#2A2118', color: step.accent }}
                  >
                    {i + 1}
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-[#4B6352] bg-[#152018] px-3 py-2 flex items-start gap-2 text-xs text-[#BBF7D0]">
              <ShieldAlert className="w-4 h-4 shrink-0 text-[#4ADE80] mt-0.5" />
              <div>
                <strong>Tips Taktik:</strong> {step.tip}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:py-3 short-ls-compact-py border-t border-[#551414] bg-[#181515]">
          <button
            type="button"
            onClick={handleClose}
            className="text-xs text-[#D9D9D9]/75 hover:text-[#FFFDF7] cursor-pointer"
          >
            Lewati Panduan
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#1F1B1B] border border-[#3C3C3C] text-xs font-semibold text-[#D9D9D9] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Sebelumnya
            </button>
            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded bg-[#7E2422] hover:bg-[#551414] text-xs font-semibold text-[#FFFDF7] cursor-pointer"
              >
                Lanjut
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {onStartBeginnerMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      markTutorialCompleted();
                      onClose();
                      onStartBeginnerMatch();
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded bg-[#B45309] hover:bg-[#92400E] border border-[#FBBF24] text-xs font-bold text-[#FFFDF7] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Coba Duel 1v1 Bot
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-1.5 rounded bg-[#7E2422] hover:bg-[#551414] text-xs font-semibold text-[#FFFDF7] cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
