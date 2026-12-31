'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  RotateCcw,
  Trophy,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { FirstPersonAimView } from '@/components/FirstPersonAimView';
import {
  BAULK_X,
  CUE_BALL_DIAMETER_MM,
  CUE_BALL_RADIUS,
  DEFAULT_CUE_BALL,
  DEFAULT_OBJECT_BALL,
  DEFAULT_POCKET,
  OBJECT_BALL_DIAMETER_MM,
  OBJECT_BALL_RADIUS,
  POCKETS,
  RAIL_MARGIN,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  clampBallPosition,
  computeAimSolution,
  computeBankShotSolution,
  findBestPlayablePocket,
  generateQuizShot,
} from '@/lib/aimMath';
import { recordAimQuizAnswer } from '@/lib/storage';
import type { PocketId, Point2D, QuizFraction } from '@/types';

const QUIZ_OPTIONS: { value: QuizFraction; label: string; angle: string }[] = [
  { value: '1/1', label: '1/1 (Plein)', angle: '~0°' },
  { value: '3/4', label: '3/4 bille', angle: '~15°' },
  { value: '1/2', label: '1/2 bille', angle: '~31°' },
  { value: '1/4', label: '1/4 bille', angle: '~50°' },
];

type DragTarget = 'cue' | 'object' | null;

export default function AimTrainerPage() {
  const [mode, setMode] = useState<'free' | 'quiz'>('free');
  const [shotType, setShotType] = useState<'direct' | 'bank'>('direct');
  const [cueBall, setCueBall] = useState<Point2D>(DEFAULT_CUE_BALL);
  const [objectBall, setObjectBall] = useState<Point2D>(DEFAULT_OBJECT_BALL);
  const [pocketId, setPocketId] = useState<PocketId>(DEFAULT_POCKET);
  const [showGhost, setShowGhost] = useState<boolean>(true);
  const [dragging, setDragging] = useState<DragTarget>(null);

  // Quiz state
  const [quizTarget, setQuizTarget] = useState<QuizFraction>('1/2');
  const [quizGuess, setQuizGuess] = useState<QuizFraction | null>(null);
  const [quizScore, setQuizScore] = useState<{ correct: number; total: number; streak: number }>({
    correct: 0,
    total: 0,
    streak: 0,
  });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const directSolution = useMemo(
    () => computeAimSolution(cueBall, objectBall, pocketId),
    [cueBall, objectBall, pocketId]
  );
  const bankSolution = useMemo(
    () => computeBankShotSolution(cueBall, objectBall, pocketId),
    [cueBall, objectBall, pocketId]
  );
  const isBankActive = mode === 'free' && shotType === 'bank';
  const solution = useMemo(() => {
    if (!isBankActive) return directSolution;
    if (bankSolution) return bankSolution;
    return {
      ...directSolution,
      isImpossible: true,
      fractionLabel: 'Doublé indisponible',
      approxAngleLabel: 'Impossible',
      overlapPercent: 0,
      lateralOffsetRatio: 0,
      impossibleReason:
        'Aucun doublé simple (1 bande) n’est jouable vers cette poche depuis cette position.',
      visualCueText:
        'Aucun doublé simple (1 bande) n’est jouable : déplacez une bille ou changez de poche.',
    };
  }, [isBankActive, bankSolution, directSolution]);
  const bestPlayablePocket = useMemo(
    () => (directSolution.isImpossible ? findBestPlayablePocket(cueBall, objectBall) : null),
    [directSolution.isImpossible, cueBall, objectBall]
  );

  const quizRevealed = mode === 'quiz' && quizGuess !== null;
  const hideSolution = mode === 'quiz' && !quizRevealed;

  const toTableCoords = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * TABLE_WIDTH,
      y: ((clientY - rect.top) / rect.height) * TABLE_HEIGHT,
    };
  };

  const handlePointerDown = (target: DragTarget, e: React.PointerEvent<SVGCircleElement>) => {
    if (mode === 'quiz') return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragging(target);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || mode === 'quiz') return;
    const pt = toTableCoords(e.clientX, e.clientY);
    if (!pt) return;
    if (dragging === 'cue') {
      setCueBall(clampBallPosition(pt, objectBall, CUE_BALL_RADIUS, OBJECT_BALL_RADIUS));
    } else if (dragging === 'object') {
      setObjectBall(clampBallPosition(pt, cueBall, OBJECT_BALL_RADIUS, CUE_BALL_RADIUS));
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const loadNewQuizShot = () => {
    const shot = generateQuizShot();
    setCueBall(shot.cueBall);
    setObjectBall(shot.objectBall);
    setPocketId(shot.pocketId);
    setQuizTarget(shot.fraction);
    setQuizGuess(null);
  };

  const switchMode = (next: 'free' | 'quiz') => {
    setMode(next);
    setShotType('direct');
    if (next === 'quiz') {
      loadNewQuizShot();
    } else {
      setCueBall(DEFAULT_CUE_BALL);
      setObjectBall(DEFAULT_OBJECT_BALL);
      setPocketId(DEFAULT_POCKET);
      setQuizGuess(null);
    }
  };

  const handleQuizAnswer = (choice: QuizFraction) => {
    if (quizGuess !== null) return;
    setQuizGuess(choice);
    const isCorrect = choice === quizTarget;
    recordAimQuizAnswer(isCorrect);
    setQuizScore((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      total: prev.total + 1,
      streak: isCorrect ? prev.streak + 1 : 0,
    }));
  };

  const resetFree = () => {
    setShotType('direct');
    setCueBall(DEFAULT_CUE_BALL);
    setObjectBall(DEFAULT_OBJECT_BALL);
    setPocketId(DEFAULT_POCKET);
  };

  return (
    <div className="space-y-6">
      {/* Header & mode switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
            Système des fractions de bille
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Simulateur de Visée 2D</h1>
        </div>

        <div className="inline-flex rounded-xl border border-anthracite-700 bg-anthracite-900 p-1">
          <button
            type="button"
            onClick={() => switchMode('free')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              mode === 'free'
                ? 'bg-felt-800 text-cuegold-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Entraînement libre
          </button>
          <button
            type="button"
            onClick={() => switchMode('quiz')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              mode === 'quiz'
                ? 'bg-felt-800 text-cuegold-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Quiz rapide
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        {/* Interactive Blackball table */}
        <section className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">
              {mode === 'free'
                ? 'Glissez la blanche ou la bille rouge, et cliquez une poche pour changer la cible.'
                : 'Observez l’angle entre la blanche, la rouge et la poche éclairée en or.'}
            </span>
            {mode === 'free' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-anthracite-700 bg-anthracite-950 p-0.5">
                  <button
                    type="button"
                    onClick={() => setShotType('direct')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      shotType === 'direct'
                        ? 'bg-felt-800 text-cuegold-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Tir direct
                  </button>
                  <button
                    type="button"
                    onClick={() => setShotType('bank')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      shotType === 'bank'
                        ? 'bg-felt-800 text-cuegold-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Doublé (1 bande)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGhost((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    showGhost
                      ? 'border-cuegold-500/60 bg-cuegold-500/15 text-cuegold-400'
                      : 'border-anthracite-700 bg-anthracite-950 text-slate-400'
                  }`}
                >
                  {showGhost ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  Bille fantôme
                </button>
                <button
                  type="button"
                  onClick={resetFree}
                  className="inline-flex items-center gap-1 rounded-lg border border-anthracite-700 bg-anthracite-950 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Réinitialiser
                </button>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border-[10px] border-[#3b291e] bg-felt-900 shadow-table">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${TABLE_WIDTH} ${TABLE_HEIGHT}`}
              className="block h-auto w-full select-none"
              style={{ touchAction: 'none' }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
            >
              <defs>
                <radialGradient id="tableFelt" cx="50%" cy="50%" r="72%">
                  <stop offset="0%" stopColor="#1c6848" />
                  <stop offset="70%" stopColor="#114430" />
                  <stop offset="100%" stopColor="#09291d" />
                </radialGradient>
                <radialGradient id="cueBallGrad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="70%" stopColor="#e2e8f0" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </radialGradient>
                <radialGradient id="objBallGrad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#fca5a5" />
                  <stop offset="45%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#7f1d1d" />
                </radialGradient>
              </defs>

              {/* Outer cushion frame */}
              <rect width={TABLE_WIDTH} height={TABLE_HEIGHT} fill="#0c3123" />
              {/* Playable felt */}
              <rect
                x={RAIL_MARGIN}
                y={RAIL_MARGIN}
                width={TABLE_WIDTH - RAIL_MARGIN * 2}
                height={TABLE_HEIGHT - RAIL_MARGIN * 2}
                rx="6"
                fill="url(#tableFelt)"
                stroke="#0a241a"
                strokeWidth="2"
              />

              {/* Baulk line & D zone */}
              <line
                x1={BAULK_X}
                y1={RAIL_MARGIN}
                x2={BAULK_X}
                y2={TABLE_HEIGHT - RAIL_MARGIN}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.5"
              />
              <path
                d={`M ${BAULK_X} ${TABLE_HEIGHT / 2 - 58} A 58 58 0 0 0 ${BAULK_X} ${TABLE_HEIGHT / 2 + 58}`}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.5"
              />
              {/* Black spot marker */}
              <circle cx="632" cy="200" r="3.5" fill="#090c0b" fillOpacity="0.6" />

              {/* Pockets */}
              {POCKETS.map((p) => {
                const isSelected = p.id === pocketId;
                return (
                  <g
                    key={p.id}
                    className={mode === 'free' ? 'cursor-pointer' : ''}
                    onClick={() => mode === 'free' && setPocketId(p.id)}
                  >
                    {isSelected && (
                      <circle
                        cx={p.position.x}
                        cy={p.position.y}
                        r="26"
                        fill="#e6b84c"
                        fillOpacity="0.24"
                        stroke="#f5cf65"
                        strokeWidth="2.2"
                      />
                    )}
                    <circle
                      cx={p.position.x}
                      cy={p.position.y}
                      r="17"
                      fill="#050706"
                      stroke={isSelected ? '#f5cf65' : '#334155'}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                    />
                  </g>
                );
              })}

              {/* Guide lines (hidden during unanswered quiz) */}
              {!hideSolution &&
                (solution.isImpossible ? (
                  <>
                    {/* Show potting line only as a subtle red dashed reference; never draw cue->ghost through the object ball */}
                    <line
                      x1={objectBall.x}
                      y1={objectBall.y}
                      x2={solution.pocket.position.x}
                      y2={solution.pocket.position.y}
                      stroke="#f87171"
                      strokeWidth="2"
                      strokeDasharray="6 6"
                      strokeOpacity="0.6"
                    />
                    <g pointerEvents="none">
                      <rect
                        x={TABLE_WIDTH / 2 - 148}
                        y={RAIL_MARGIN + 14}
                        width="296"
                        height="28"
                        rx="14"
                        fill="#090c0b"
                        fillOpacity="0.86"
                        stroke="#f87171"
                        strokeOpacity="0.55"
                        strokeWidth="1.2"
                      />
                      <text
                        x={TABLE_WIDTH / 2}
                        y={RAIL_MARGIN + 32}
                        textAnchor="middle"
                        fill="#fda4af"
                        fontSize="12"
                        fontWeight="700"
                      >
                        {isBankActive ? 'Aucun doublé 1 bande disponible' : 'Coup direct impossible (angle > 80°)'}
                      </text>
                    </g>
                  </>
                ) : (
                  <>
                    {/* Object ball -> Bounce -> Pocket (bank shot) OR direct potting line */}
                    {solution.isBankShot && solution.bankBouncePoint ? (
                      <>
                        <line
                          x1={objectBall.x}
                          y1={objectBall.y}
                          x2={solution.bankBouncePoint.x}
                          y2={solution.bankBouncePoint.y}
                          stroke="#34d399"
                          strokeWidth="2.5"
                          strokeDasharray="8 6"
                          strokeOpacity="0.9"
                        />
                        <line
                          x1={solution.bankBouncePoint.x}
                          y1={solution.bankBouncePoint.y}
                          x2={solution.pocket.position.x}
                          y2={solution.pocket.position.y}
                          stroke="#38bdf8"
                          strokeWidth="2.5"
                          strokeDasharray="7 5"
                          strokeOpacity="0.9"
                        />
                        <circle
                          cx={solution.bankBouncePoint.x}
                          cy={solution.bankBouncePoint.y}
                          r="6.5"
                          fill="#f5cf65"
                          fillOpacity="0.28"
                          stroke="#f5cf65"
                          strokeWidth="2"
                        />
                        <circle
                          cx={solution.bankBouncePoint.x}
                          cy={solution.bankBouncePoint.y}
                          r="2.2"
                          fill="#f5cf65"
                        />
                      </>
                    ) : (
                      <line
                        x1={objectBall.x}
                        y1={objectBall.y}
                        x2={solution.pocket.position.x}
                        y2={solution.pocket.position.y}
                        stroke="#34d399"
                        strokeWidth="2.5"
                        strokeDasharray="8 6"
                        strokeOpacity="0.88"
                      />
                    )}

                    {/* Cue ball -> Ghost ball aiming line */}
                    <line
                      x1={cueBall.x}
                      y1={cueBall.y}
                      x2={solution.ghostBall.x}
                      y2={solution.ghostBall.y}
                      stroke="#f5cf65"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      strokeOpacity="0.92"
                    />

                    {/* Ghost ball (same reduced size as the Blackball cue ball: 47.6 mm) */}
                    {(showGhost || quizRevealed) && (
                      <g>
                        <circle
                          cx={solution.ghostBall.x}
                          cy={solution.ghostBall.y}
                          r={CUE_BALL_RADIUS}
                          fill="#ffffff"
                          fillOpacity="0.22"
                          stroke="#f5cf65"
                          strokeWidth="2"
                          strokeDasharray="4 3"
                        />
                        <circle
                          cx={solution.ghostBall.x}
                          cy={solution.ghostBall.y}
                          r="2.5"
                          fill="#f5cf65"
                        />
                      </g>
                    )}
                  </>
                ))}

              {/* Subtle cue->object line during quiz so user can gauge angle */}
              {hideSolution && (
                <line
                  x1={objectBall.x}
                  y1={objectBall.y}
                  x2={solution.pocket.position.x}
                  y2={solution.pocket.position.y}
                  stroke="#f5cf65"
                  strokeWidth="1.5"
                  strokeDasharray="5 7"
                  strokeOpacity="0.35"
                />
              )}

              {/* Object ball (Red - 50.8 mm / 2") */}
              <g>
                <circle
                  cx={objectBall.x + 2}
                  cy={objectBall.y + 3}
                  r={OBJECT_BALL_RADIUS}
                  fill="#000"
                  fillOpacity="0.35"
                />
                <circle
                  cx={objectBall.x}
                  cy={objectBall.y}
                  r={OBJECT_BALL_RADIUS}
                  fill="url(#objBallGrad)"
                  stroke="#fecaca"
                  strokeWidth="1"
                  strokeOpacity="0.5"
                  className={mode === 'free' ? 'cursor-grab active:cursor-grabbing' : ''}
                  onPointerDown={(e) => handlePointerDown('object', e)}
                />
              </g>

              {/* Cue ball (White - 47.6 mm / 1 7/8", smaller in Blackball) */}
              <g>
                <circle
                  cx={cueBall.x + 2}
                  cy={cueBall.y + 3}
                  r={CUE_BALL_RADIUS}
                  fill="#000"
                  fillOpacity="0.35"
                />
                <circle
                  cx={cueBall.x}
                  cy={cueBall.y}
                  r={CUE_BALL_RADIUS}
                  fill="url(#cueBallGrad)"
                  stroke={dragging === 'cue' ? '#f5cf65' : '#cbd5e1'}
                  strokeWidth={dragging === 'cue' ? '2.5' : '1'}
                  className={mode === 'free' ? 'cursor-grab active:cursor-grabbing' : ''}
                  onPointerDown={(e) => handlePointerDown('cue', e)}
                />
                <circle cx={cueBall.x} cy={cueBall.y} r="2.2" fill="#0f3627" fillOpacity="0.4" />
              </g>
            </svg>
          </div>

          {/* Quick pocket buttons for mobile friendliness */}
          {mode === 'free' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-slate-400">Poche :</span>
              {POCKETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPocketId(p.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    pocketId === p.id
                      ? 'border-cuegold-500 bg-felt-800 text-cuegold-400'
                      : 'border-anthracite-700 bg-anthracite-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right panel: Readout OR Quiz controls + First-person view */}
        <aside className="space-y-4">
          {mode === 'quiz' ? (
            <section className="card-felt p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
                    Mode Quiz rapide
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-white">
                    Quelle fraction viser ?
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold tabular-nums text-cuegold-400">
                    {quizScore.correct}/{quizScore.total}
                  </p>
                  <p className="text-[11px] text-slate-400">Série : {quizScore.streak}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {QUIZ_OPTIONS.map((opt) => {
                  const isPicked = quizGuess === opt.value;
                  const isTarget = quizTarget === opt.value;
                  let cls =
                    'border-anthracite-700 bg-anthracite-950 text-slate-100 hover:border-cuegold-500/70';
                  if (quizRevealed) {
                    if (isTarget) {
                      cls = 'border-emerald-400 bg-emerald-500/20 text-emerald-200';
                    } else if (isPicked) {
                      cls = 'border-rose-400 bg-rose-500/20 text-rose-200';
                    } else {
                      cls = 'border-anthracite-800 bg-anthracite-950/50 text-slate-500';
                    }
                  }
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={quizRevealed}
                      onClick={() => handleQuizAnswer(opt.value)}
                      className={`rounded-xl border px-3 py-3.5 text-center transition ${cls}`}
                    >
                      <p className="text-sm font-bold">{opt.label}</p>
                      {quizRevealed && (
                        <p className="mt-0.5 text-[11px] opacity-80">{opt.angle}</p>
                      )}
                    </button>
                  );
                })}
              </div>

              {quizRevealed && (
                <div className="space-y-3 pt-1">
                  <div
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
                      quizGuess === quizTarget
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    {quizGuess === quizTarget ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                    )}
                    <div>
                      <p className="font-bold">
                        {quizGuess === quizTarget ? 'Bien vu !' : `La bonne réponse était ${quizTarget}`}
                      </p>
                      <p className="text-xs opacity-90">
                        Angle réel : {solution.cutAngleDeg.toFixed(1).replace('.', ',')}° ({solution.fractionLabel})
                      </p>
                    </div>
                  </div>
                  <button type="button" onClick={loadNewQuizShot} className="btn-gold w-full">
                    Coup suivant
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="card-felt p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
                      Repère calculé
                    </p>
                    {solution.isBankShot && solution.bankCushionLabel && (
                      <span className="rounded-md border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                        Doublé · {solution.bankCushionLabel}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    {solution.fractionLabel}
                  </h2>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cuegold-500/50 bg-felt-800 text-cuegold-400">
                  <Crosshair className="h-6 w-6" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-anthracite-700/70 bg-anthracite-950/70 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Angle de coupe</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-white">
                    {solution.cutAngleDeg.toFixed(1).replace('.', ',')}°
                  </p>
                </div>
                <div className="rounded-xl border border-anthracite-700/70 bg-anthracite-950/70 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Référence</p>
                  <p className="mt-1 text-lg font-bold text-cuegold-400">
                    {solution.approxAngleLabel}
                  </p>
                </div>
              </div>

              {solution.isBankShot && !solution.isImpossible && (
                <p className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3 text-xs leading-relaxed text-sky-200">
                  En jeu réel, l’angle de rebond varie légèrement selon la vitesse et l’effet : jouez à vitesse moyenne sans effet latéral.
                </p>
              )}

              {solution.isImpossible && solution.impossibleReason && (
                <div className="space-y-2.5">
                  <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                    {solution.impossibleReason}
                  </p>
                  {!isBankActive && bankSolution && (
                    <button
                      type="button"
                      onClick={() => setShotType('bank')}
                      className="btn-gold w-full text-xs"
                    >
                      Tester en doublé ({bankSolution.bankCushionLabel} · {bankSolution.fraction})
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                  {bestPlayablePocket && (
                    <button
                      type="button"
                      onClick={() => {
                        setShotType('direct');
                        setPocketId(bestPlayablePocket.id);
                      }}
                      className="btn-secondary w-full text-xs"
                    >
                      Viser la poche jouable ({bestPlayablePocket.label})
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1 rounded-md bg-anthracite-950 px-2 py-1">
                  <Sparkles className="h-3 w-3 text-cuegold-400" />
                  1/1 ≈ 0°
                </span>
                <span className="rounded-md bg-anthracite-950 px-2 py-1">3/4 ≈ 15°</span>
                <span className="rounded-md bg-anthracite-950 px-2 py-1">1/2 ≈ 31°</span>
                <span className="rounded-md bg-anthracite-950 px-2 py-1">1/4 ≈ 50°</span>
              </div>
              <p className="rounded-lg border border-felt-700/70 bg-felt-950/60 px-3 py-2 text-[11px] text-emerald-200/90">
                Norme Blackball : blanche {String(CUE_BALL_DIAMETER_MM).replace('.', ',')} mm (1⅞&quot;) · billes {String(OBJECT_BALL_DIAMETER_MM).replace('.', ',')} mm (2&quot;)
              </p>
            </section>
          )}

          {/* First-person perspective view */}
          <FirstPersonAimView solution={solution} hidden={hideSolution} />
        </aside>
      </div>
    </div>
  );
}
