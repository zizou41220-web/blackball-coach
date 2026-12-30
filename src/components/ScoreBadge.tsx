import type { MetricStatus } from '@/types';

export function getStatusFromScore(score: number): MetricStatus {
  if (score >= 80) return 'good';
  if (score >= 55) return 'warning';
  return 'critical';
}

export function ScoreBadge({
  score,
  size = 'md',
}: {
  score: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const status = getStatusFromScore(score);
  const strokeColor =
    status === 'good'
      ? '#34d399'
      : status === 'warning'
        ? '#f5cf65'
        : '#f87171';
  const textColor =
    status === 'good'
      ? 'text-emerald-300'
      : status === 'warning'
        ? 'text-cuegold-400'
        : 'text-rose-300';

  const dimensions =
    size === 'lg'
      ? { box: 108, r: 44, stroke: 8, text: 'text-3xl' }
      : size === 'sm'
        ? { box: 48, r: 19, stroke: 4, text: 'text-sm' }
        : { box: 72, r: 29, stroke: 6, text: 'text-xl' };

  const circumference = 2 * Math.PI * dimensions.r;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: dimensions.box, height: dimensions.box }}
      aria-label={`Score global ${clamped} sur 100`}
    >
      <svg
        width={dimensions.box}
        height={dimensions.box}
        viewBox={`0 0 ${dimensions.box} ${dimensions.box}`}
        className="-rotate-90"
      >
        <circle
          cx={dimensions.box / 2}
          cy={dimensions.box / 2}
          r={dimensions.r}
          fill="none"
          stroke="rgba(36, 48, 45, 0.9)"
          strokeWidth={dimensions.stroke}
        />
        <circle
          cx={dimensions.box / 2}
          cy={dimensions.box / 2}
          r={dimensions.r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={dimensions.stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`font-bold tabular-nums ${dimensions.text} ${textColor}`}>
          {clamped}
        </span>
        {size !== 'sm' && (
          <span className="mt-0.5 text-[10px] font-medium text-slate-400">/100</span>
        )}
      </div>
    </div>
  );
}
