import { useEffect, useMemo, useRef, useState } from 'react';
import {
  runIntroResourcePreload,
  type PreloadProgress,
} from '../utils/resourcePreloader';

interface IntroLoadingSceneProps {
  onComplete: () => void;
}

const INTRO_TIPS = [
  'Kartu Mythic kini menyimpan 2 Skill Deploy dan kisah Lore mendalam.',
  'Gunakan Codex di Home atau Lobby untuk melihat seluruh istilah, elemen & efek.',
  'Combo Lady Isolde & Sir Aldric: kuras poin lalu ledakkan Last Stand Scorch > 2000.',
  'Helena Finch bersifat Immortal — tidak dapat disingkirkan oleh Scorch maupun Execute.',
  'Cek tombol Patch Note untuk melacak buff, nerf, dan pembaruan terbaru.',
];

const RING_RADIUS = 112;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function IntroLoadingScene({ onComplete }: IntroLoadingSceneProps) {
  const [progress, setProgress] = useState<PreloadProgress>({
    percent: 4,
    phaseLabel: 'Memetakan Dunia Literaryboard...',
    detailLabel: 'Menginisialisasi kartografi arena...',
    loadedAssets: 0,
    totalAssets: 0,
    readyToSkip: false,
    done: false,
  });
  const [displayPercent, setDisplayPercent] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [tipIndex, setTipIndex] = useState(() =>
    Math.floor(Math.random() * INTRO_TIPS.length)
  );
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Trigger smooth exit once
  const triggerExit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 620);
  };

  // Run actual resource preloader
  useEffect(() => {
    const controller = new AbortController();
    const minDisplayStart = performance.now();

    // Safety ceiling so slow networks never trap the user indefinitely
    const safetyTimer = window.setTimeout(() => {
      setProgress((prev) => ({
        ...prev,
        percent: 100,
        phaseLabel: 'Arena Siap Dimasuki',
        readyToSkip: true,
        done: true,
      }));
    }, 10_000);

    void runIntroResourcePreload((next) => {
      setProgress(next);
    }, controller.signal).finally(() => {
      window.clearTimeout(safetyTimer);
      const elapsed = performance.now() - minDisplayStart;
      // Ensure at least ~1.1s so the cartographic animation feels intentional & smooth
      const holdMs = Math.max(260, 1150 - elapsed);
      window.setTimeout(() => {
        if (!controller.signal.aborted) {
          setProgress((prev) => ({ ...prev, percent: 100, done: true }));
        }
      }, holdMs);
    });

    return () => {
      window.clearTimeout(safetyTimer);
      controller.abort();
    };
  }, []);

  // Rotate tip gently every 3.4s
  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % INTRO_TIPS.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, []);

  // Smoothly interpolate displayed percentage (60fps rAF, lightweight)
  useEffect(() => {
    let raf = 0;
    const step = () => {
      setDisplayPercent((current) => {
        const target = progress.percent;
        if (current >= target) return current;
        const delta = Math.max(0.8, (target - current) * 0.14);
        const next = Math.min(target, current + delta);
        return next;
      });
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [progress.percent]);

  // Auto-exit smoothly once displayPercent reaches 100 and preload is done
  useEffect(() => {
    if (progress.done && displayPercent >= 99.5) {
      const t = window.setTimeout(() => {
        triggerExit();
      }, 280);
      return () => window.clearTimeout(t);
    }
  }, [progress.done, displayPercent]);

  const roundedPercent = Math.min(100, Math.round(displayPercent));
  const strokeDashoffset =
    RING_CIRCUMFERENCE * (1 - Math.min(100, displayPercent) / 100);

  // Precomputed 36 compass degree ticks (every 10 deg)
  const degreeTicks = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const angle = i * 10;
        const major = i % 3 === 0;
        return { angle, major };
      }),
    []
  );

  return (
    <div
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-700 ease-out ${
        exiting
          ? 'opacity-0 scale-105 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 45%, #221614 0%, #141111 48%, #090808 100%)',
      }}
      role="status"
      aria-live="polite"
      aria-label={`Memuat Literaryboard ${roundedPercent}%`}
    >
      {/* Subtle Cartographic Meridian Grid & Topographic Contour Lines (Pure SVG) */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-70"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="nw-vignette-gold" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#D4A351" stopOpacity="0.16" />
            <stop offset="60%" stopColor="#7E2422" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#090808" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#nw-vignette-gold)" />

        {/* Subtle latitude / longitude hairlines */}
        <g stroke="#A6834B" strokeOpacity="0.09" strokeWidth="1" fill="none">
          <line x1="0" y1="450" x2="1440" y2="450" />
          <line x1="720" y1="0" x2="720" y2="900" />
          <circle cx="720" cy="450" r="240" strokeDasharray="4 8" />
          <circle cx="720" cy="450" r="390" strokeDasharray="2 10" />
          <circle cx="720" cy="450" r="560" strokeOpacity="0.06" />
        </g>

        {/* Sweeping New-World-style topographic contour curves */}
        <g fill="none" stroke="#D4A351" strokeWidth="1.1">
          <path
            className="nw-contour-path"
            d="M -60 220 C 180 150, 340 310, 580 260 S 980 120, 1220 230 S 1420 340, 1520 270"
            style={{ animationDelay: '0s' }}
          />
          <path
            className="nw-contour-path"
            d="M -80 650 C 210 560, 410 740, 690 660 S 1060 540, 1280 650 S 1440 720, 1520 670"
            style={{ animationDelay: '0.25s' }}
          />
          <path
            className="nw-contour-path"
            d="M 120 -40 C 220 210, 80 390, 260 560 S 520 790, 420 960"
            stroke="#7E2422"
            style={{ animationDelay: '0.45s' }}
          />
          <path
            className="nw-contour-path"
            d="M 1320 -40 C 1180 180, 1340 400, 1140 590 S 940 780, 1020 960"
            stroke="#7E2422"
            style={{ animationDelay: '0.6s' }}
          />
        </g>

        {/* Corner cartographic coordinates */}
        <g
          fill="#D4A351"
          fillOpacity="0.28"
          fontFamily="monospace"
          fontSize="11"
          letterSpacing="2"
        >
          <text x="36" y="42">
            LAT 51°28&apos;N · AETHERIUM CHART
          </text>
          <text x="1220" y="42">
            LON 00°00&apos;E · ARCANA
          </text>
          <text x="36" y="870">
            SECTOR IV · OBSIDIAN SANCTUM
          </text>
          <text x="1210" y="870">
            REALM SYNC · READY
          </text>
        </g>
      </svg>

      {/* Center Cartographic Astrolabe & Compass Rose */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="relative flex items-center justify-center w-60 h-60 sm:w-72 sm:h-72">
          <svg
            viewBox="0 0 280 280"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="nw-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="55%" stopColor="#D4A351" />
                <stop offset="100%" stopColor="#9E2A2B" />
              </linearGradient>
            </defs>

            {/* Outer rotating astrolabe degree ring */}
            <g className="nw-spin-cw">
              <circle
                cx="140"
                cy="140"
                r="130"
                fill="none"
                stroke="#D4A351"
                strokeOpacity="0.24"
                strokeWidth="1"
              />
              <circle
                cx="140"
                cy="140"
                r="122"
                fill="none"
                stroke="#D4A351"
                strokeOpacity="0.16"
                strokeWidth="1"
                strokeDasharray="2 6"
              />
              {degreeTicks.map(({ angle, major }) => (
                <line
                  key={angle}
                  x1="140"
                  y1={major ? '10' : '14'}
                  x2="140"
                  y2="20"
                  stroke={major ? '#FDE68A' : '#A6834B'}
                  strokeOpacity={major ? '0.65' : '0.32'}
                  strokeWidth={major ? '1.4' : '0.9'}
                  transform={`rotate(${angle} 140 140)`}
                />
              ))}
            </g>

            {/* Counter-rotating inner gothic compass filigree */}
            <g className="nw-spin-ccw">
              <circle
                cx="140"
                cy="140"
                r="92"
                fill="none"
                stroke="#A6834B"
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="10 6"
              />
              <polygon
                points="140,56 148,132 224,140 148,148 140,224 132,148 56,140 132,132"
                fill="none"
                stroke="#D4A351"
                strokeOpacity="0.22"
                strokeWidth="1"
              />
              <polygon
                points="140,78 145,135 202,140 145,145 140,202 135,145 78,140 135,135"
                fill="none"
                stroke="#9E2A2B"
                strokeOpacity="0.35"
                strokeWidth="1"
                transform="rotate(45 140 140)"
              />
            </g>

            {/* Track circle */}
            <circle
              cx="140"
              cy="140"
              r={RING_RADIUS}
              fill="none"
              stroke="#3C322B"
              strokeOpacity="0.45"
              strokeWidth="2.5"
            />

            {/* Real progress circular arc */}
            <circle
              cx="140"
              cy="140"
              r={RING_RADIUS}
              fill="none"
              stroke="url(#nw-ring-grad)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 140 140)"
            />

            {/* Cardinal N / E / S / W markers */}
            <g
              fill="#FDE68A"
              fillOpacity="0.72"
              fontFamily="Georgia, serif"
              fontSize="10"
              fontWeight="bold"
              textAnchor="middle"
            >
              <text x="140" y="34">
                N
              </text>
              <text x="249" y="143">
                E
              </text>
              <text x="140" y="254">
                S
              </text>
              <text x="31" y="143">
                W
              </text>
            </g>

            {/* Pulsing center emblem behind percentage */}
            <g className="nw-core-breathe">
              <circle
                cx="140"
                cy="140"
                r="52"
                fill="#191312"
                fillOpacity="0.88"
                stroke="#7E2422"
                strokeOpacity="0.75"
                strokeWidth="1.2"
              />
            </g>
          </svg>

          {/* Center Percentage Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-quill text-4xl sm:text-5xl font-bold tracking-tight text-[#FDE68A] tabular-nums drop-shadow-[0_2px_10px_rgba(212,163,81,0.35)]">
              {String(roundedPercent).padStart(2, '0')}
              <span className="text-lg sm:text-xl text-[#D4A351]/80 ml-0.5">%</span>
            </span>
            <span className="mt-0.5 text-[9px] uppercase tracking-[0.28em] text-[#D9D9D9]/55">
              Aether Sync
            </span>
          </div>
        </div>

        {/* Title & Live Status */}
        <h1 className="mt-5 font-gothic text-3xl sm:text-4xl tracking-[0.14em] text-[#FFFDF7] drop-shadow-[0_2px_16px_rgba(126,36,34,0.45)]">
          LITERARYBOARD
        </h1>

        <div className="mt-2 flex items-center gap-3 w-56 sm:w-64">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D4A351]/60" />
          <span className="h-1.5 w-1.5 rotate-45 bg-[#D4A351]" />
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D4A351]/60" />
        </div>

        <p className="mt-3 text-xs sm:text-sm font-medium tracking-wide text-[#FDE68A]/95">
          {progress.phaseLabel}
        </p>
        <p className="mt-1 text-[11px] font-mono text-[#D9D9D9]/60">
          {progress.detailLabel}
        </p>

        {/* Subtle Lore / Gameplay Tip */}
        <p className="mt-6 max-w-md font-quill italic text-sm sm:text-base text-[#D9D9D9]/75 min-h-[2.5rem] transition-opacity duration-500">
          “{INTRO_TIPS[tipIndex]}”
        </p>

        {/* Optional Skip once core APIs are ready */}
        <div className="mt-4 h-8 flex items-center justify-center">
          {progress.readyToSkip && !exiting && (
            <button
              type="button"
              onClick={triggerExit}
              className="rounded-full border border-[#A6834B]/50 bg-[#1B1514]/80 hover:border-[#FDE68A] hover:bg-[#271C19] px-4 py-1 text-[11px] font-semibold tracking-wider uppercase text-[#FDE68A]/90 transition cursor-pointer"
            >
              Masuk Sekarang →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
