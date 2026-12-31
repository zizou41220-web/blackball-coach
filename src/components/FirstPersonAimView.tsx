import type { AimSolution } from '@/types';
import {
  CUE_BALL_DIAMETER_MM,
  CUE_TO_OBJECT_RATIO,
  OBJECT_BALL_DIAMETER_MM,
} from '@/lib/aimMath';

export function FirstPersonAimView({
  solution,
  hidden = false,
}: {
  solution: AimSolution;
  hidden?: boolean;
}) {
  const width = 320;
  const height = 165;
  const cx = width / 2;
  const cy = 76;
  const objectR = 39; // 50.8 mm object ball
  const cueR = objectR * CUE_TO_OBJECT_RATIO; // 47.6 mm smaller Blackball cue ball
  const cueCy = cy + (objectR - cueR) + 4;

  // Offset the target ball laterally relative to the player's cue aim line (which always stays centered)
  // Using (objectR + cueR) matches the true Blackball contact distance.
  const clampedOffset = Math.max(-0.98, Math.min(0.98, solution.lateralOffsetRatio));
  const objectX = cx - clampedOffset * (objectR + cueR);

  return (
    <div className="rounded-xl border border-anthracite-700/80 bg-anthracite-950/90 p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
          Vue subjective (derrière la blanche)
        </p>
        {!hidden &&
          (solution.isImpossible ? (
            <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
              Coup impossible
            </span>
          ) : (
            <div className="flex items-center gap-1.5">
              {solution.isBankShot && (
                <span className="rounded-md border border-cuegold-500/40 bg-cuegold-500/15 px-2 py-0.5 text-[11px] font-semibold text-cuegold-400">
                  1 bande
                </span>
              )}
              <span className="rounded-md bg-felt-900 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                Recouvrement {solution.overlapPercent} %
              </span>
            </div>
          ))}
      </div>

      <div className="relative overflow-hidden rounded-lg border border-felt-800 bg-gradient-to-b from-anthracite-950 via-felt-950 to-felt-900">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
          {/* Table horizon & felt strip */}
          <rect x="0" y="96" width={width} height="69" fill="#0f3627" fillOpacity="0.65" />
          <line x1="0" y1="96" x2={width} y2="96" stroke="#1e6b4c" strokeWidth="1.5" />

          {hidden ? (
            <g>
              <text
                x={cx}
                y={height / 2 - 4}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="13"
                fontWeight="600"
              >
                Masqué pendant le Quiz
              </text>
              <text x={cx} y={height / 2 + 16} textAnchor="middle" fill="#64748b" fontSize="11">
                Choisissez la bonne fraction ci-dessous
              </text>
            </g>
          ) : solution.isImpossible ? (
            <g>
              <text
                x={cx}
                y={height / 2 - 6}
                textAnchor="middle"
                fill="#fda4af"
                fontSize="13.5"
                fontWeight="700"
              >
                Coup direct impossible
              </text>
              <text x={cx} y={height / 2 + 15} textAnchor="middle" fill="#cbd5e1" fontSize="10.5">
                La bille cible bloque l’accès au point d’impact (angle &gt; 80°)
              </text>
            </g>
          ) : (
            <>
              {/* Target / object ball (red blackball ball) */}
              <defs>
                <radialGradient id="fpRedBall" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#f87171" />
                  <stop offset="55%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#7f1d1d" />
                </radialGradient>
                <radialGradient id="fpCueBall" cx="38%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
                  <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.48" />
                </radialGradient>
              </defs>

              {/* Center reference line of object ball */}
              <line
                x1={objectX}
                y1={20}
                x2={objectX}
                y2={128}
                stroke="rgba(248, 113, 113, 0.35)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {/* Object ball (50.8 mm) */}
              <circle cx={objectX} cy={cy} r={objectR} fill="url(#fpRedBall)" stroke="#fca5a5" strokeOpacity="0.45" strokeWidth="1.2" />
              <ellipse cx={objectX - 11} cy={cy - 14} rx="8" ry="4" transform={`rotate(-25 ${objectX - 11} ${cy - 14})`} fill="#fff" fillOpacity="0.28" />

              {/* Ghost / cue ball (47.6 mm, slightly smaller) aligned with the player's aim center */}
              <circle
                cx={cx}
                cy={cueCy}
                r={cueR}
                fill="url(#fpCueBall)"
                stroke="#f5cf65"
                strokeWidth="2"
                strokeDasharray="5 3"
              />

              {/* Center aim crosshair */}
              <line
                x1={cx}
                y1={14}
                x2={cx}
                y2={height}
                stroke="#e6b84c"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                strokeOpacity="0.85"
              />
              <circle cx={cx} cy={cueCy} r="3.5" fill="#e6b84c" />

              {/* Cue shaft pointing up toward center */}
              <polygon
                points={`${cx - 3.5},${cueCy + cueR - 2} ${cx + 3.5},${cueCy + cueR - 2} ${cx + 7.5},${height} ${cx - 7.5},${height}`}
                fill="#d4a359"
                stroke="#090c0b"
                strokeWidth="1"
              />
              <rect x={cx - 3.5} y={cueCy + cueR - 5} width="7" height="4" rx="1" fill="#38bdf8" />
            </>
          )}
        </svg>
      </div>

      {!hidden && (
        <div className="mt-2.5 space-y-1">
          <p className="text-xs leading-relaxed text-slate-300">{solution.visualCueText}</p>
          <p className="text-[11px] text-slate-500">
            Proportions réelles Blackball : blanche {String(CUE_BALL_DIAMETER_MM).replace('.', ',')} mm · cible {String(OBJECT_BALL_DIAMETER_MM).replace('.', ',')} mm
          </p>
        </div>
      )}
    </div>
  );
}
