import type { BalanceStatus } from '@aetherboard/shared';

const STATUS_STYLES: Record<BalanceStatus, string> = {
  buff: 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300',
  nerf: 'border-rose-500/60 bg-rose-950/60 text-rose-300',
  adjust: 'border-amber-500/60 bg-amber-950/60 text-amber-300',
};

const STATUS_LABELS: Record<BalanceStatus, string> = {
  buff: 'BUFF',
  nerf: 'NERF',
  adjust: 'ADJUST',
};

export function BalanceStatusBadge({
  status,
  title,
}: {
  status: BalanceStatus;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wider ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
