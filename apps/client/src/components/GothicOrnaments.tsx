import type { ReactNode } from 'react';

export function CrimsonStar({ className = 'w-3 h-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={`text-[#7E2422] shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
    </svg>
  );
}

export function TowerCrest({ className = 'w-12 h-14' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 72"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Outer pointed lancet arch */}
      <path
        d="M8 66V30C8 17 20 7 32 3C44 7 56 17 56 30V66H8Z"
        stroke="#551414"
        strokeWidth="1.5"
        fill="#141313"
      />
      {/* Woodcut tower silhouette */}
      <path
        d="M22 60V32L19 29V21H24V25H29V21H35V25H40V21H45V29L42 32V60H22Z"
        stroke="#FFFDF7"
        strokeWidth="1.5"
        fill="#1E1C1C"
      />
      {/* Central lancet gate */}
      <path
        d="M28 60V46C28 42.5 30 40 32 38.5C34 40 36 42.5 36 46V60"
        fill="#7E2422"
        stroke="#FFFDF7"
        strokeWidth="1.2"
      />
      {/* Upper crimson star */}
      <path
        d="M32 9L33.8 14.2L39 16L33.8 17.8L32 23L30.2 17.8L25 16L30.2 14.2L32 9Z"
        fill="#7E2422"
      />
    </svg>
  );
}

export function FiligreeDivider({
  dark = false,
  className = '',
}: {
  dark?: boolean;
  className?: string;
}) {
  const stroke = dark ? '#551414' : '#3C3C3C';
  const accent = '#7E2422';
  return (
    <svg
      viewBox="0 0 180 14"
      fill="none"
      className={`w-full h-3 ${className}`}
      aria-hidden="true"
    >
      <line x1="6" y1="7" x2="74" y2="7" stroke={stroke} strokeWidth="0.9" opacity="0.65" />
      <line x1="106" y1="7" x2="174" y2="7" stroke={stroke} strokeWidth="0.9" opacity="0.65" />
      <path
        d="M78 7C81 3.5 84 3.5 87 7C84 10.5 81 10.5 78 7Z"
        stroke={stroke}
        strokeWidth="1"
      />
      <path
        d="M102 7C99 3.5 96 3.5 93 7C96 10.5 99 10.5 102 7Z"
        stroke={stroke}
        strokeWidth="1"
      />
      <path d="M90 2L94 7L90 12L86 7L90 2Z" fill={accent} />
    </svg>
  );
}

export function ThornyMedallion({
  children,
  size = 'md',
}: {
  children: ReactNode;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  return (
    <div className={`relative inline-flex items-center justify-center ${dim} shrink-0`}>
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className="absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <circle cx="24" cy="24" r="20" stroke="#551414" strokeWidth="1.5" fill="#141313" />
        <circle
          cx="24"
          cy="24"
          r="16.5"
          stroke="#7E2422"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        {/* 4 thorn spikes */}
        <path d="M24 1L26 5H22L24 1Z" fill="#7E2422" />
        <path d="M24 47L26 43H22L24 47Z" fill="#7E2422" />
        <path d="M1 24L5 22V26L1 24Z" fill="#7E2422" />
        <path d="M47 24L43 22V26L47 24Z" fill="#7E2422" />
      </svg>
      <span className="relative z-10 font-gothic text-sm text-[#FFFDF7]">
        {children}
      </span>
    </div>
  );
}

export function LancetArchBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 80"
      fill="none"
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M8 78V52C8 28 96 10 200 4C304 10 392 28 392 52V78"
        stroke="#551414"
        strokeWidth="1.2"
      />
      <path
        d="M24 78V55C24 34 106 17 200 12C294 17 376 34 376 55V78"
        stroke="#3C3C3C"
        strokeWidth="0.8"
        strokeDasharray="4 4"
      />
    </svg>
  );
}
