'use client';

import { useState } from 'react';
import type { AnalysisSession } from '@/types';

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function ScoreChart({ sessions }: { sessions: AnalysisSession[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Chronological order (oldest -> newest)
  const ordered = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  if (ordered.length === 0) return null;

  const width = 640;
  const height = 210;
  const padLeft = 36;
  const padRight = 22;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (i: number) =>
    ordered.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (ordered.length - 1)) * plotW;
  const getY = (score: number) => padTop + ((100 - Math.max(0, Math.min(100, score))) / 100) * plotH;

  const points = ordered.map((s, i) => ({
    x: getX(i),
    y: getY(s.overallScore),
    session: s,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const active = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Séance affichée :{' '}
          <strong className="text-slate-200">{formatShortDate(active.session.date)}</strong>
          {' · '}
          <strong className="text-cuegold-400">{active.session.overallScore}/100</strong>
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            ≥ 80
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-cuegold-400" />
            55–79
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            &lt; 55
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-anthracite-700/70 bg-anthracite-950/70 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Graphique d’évolution du score global"
        >
          <defs>
            <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e6b84c" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0f3627" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Grid lines & thresholds */}
          {[0, 55, 80, 100].map((val) => {
            const y = getY(val);
            const isThreshold = val === 55 || val === 80;
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={
                    val === 80
                      ? 'rgba(52, 211, 153, 0.28)'
                      : val === 55
                        ? 'rgba(245, 207, 101, 0.25)'
                        : 'rgba(148, 163, 184, 0.12)'
                  }
                  strokeDasharray={isThreshold ? '5 5' : undefined}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill={val === 80 ? '#6ee7b7' : val === 55 ? '#f5cf65' : '#64748b'}
                  fontSize="11"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#scoreAreaGrad)" />}
          {points.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#e6b84c"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {points.map((p, i) => {
            const score = p.session.overallScore;
            const fill =
              score >= 80 ? '#34d399' : score >= 55 ? '#f5cf65' : '#f87171';
            const isSelected = hoveredIdx === i || (hoveredIdx === null && i === points.length - 1);
            return (
              <g
                key={p.session.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(i)}
              >
                {isSelected && (
                  <circle cx={p.x} cy={p.y} r="10" fill={fill} fillOpacity="0.22" />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSelected ? '5.5' : '4'}
                  fill={fill}
                  stroke="#090c0b"
                  strokeWidth="2"
                />
                <text
                  x={p.x}
                  y={height - 10}
                  textAnchor="middle"
                  fill={isSelected ? '#f8fafc' : '#94a3b8'}
                  fontSize="10.5"
                >
                  {formatShortDate(p.session.date)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
