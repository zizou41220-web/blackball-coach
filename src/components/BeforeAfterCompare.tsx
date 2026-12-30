'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, CameraOff, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { AnalysisSession, KeyframePhase } from '@/types';

function formatSessionOption(s: AnalysisSession): string {
  const date = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
  }).format(new Date(s.date));
  return `${date} · ${s.overallScore}/100${s.label ? ` — ${s.label}` : ''}`;
}

const PHASES: { phase: KeyframePhase; label: string }[] = [
  { phase: 'aim_pause', label: '1. Visée / Pause' },
  { phase: 'impact', label: '2. Impact' },
  { phase: 'statue', label: '3. Statue finale' },
];

export function BeforeAfterCompare({ sessions }: { sessions: AnalysisSession[] }) {
  // Sessions come sorted newest first -> default Before = oldest, After = newest
  const [beforeId, setBeforeId] = useState<string>(sessions[sessions.length - 1]?.id ?? '');
  const [afterId, setAfterId] = useState<string>(sessions[0]?.id ?? '');

  useEffect(() => {
    if (sessions.length < 2) return;
    if (!sessions.some((s) => s.id === beforeId)) {
      setBeforeId(sessions[sessions.length - 1].id);
    }
    if (!sessions.some((s) => s.id === afterId)) {
      setAfterId(sessions[0].id);
    }
  }, [sessions, beforeId, afterId]);

  if (sessions.length < 2) return null;

  const before = sessions.find((s) => s.id === beforeId) ?? sessions[sessions.length - 1];
  const after = sessions.find((s) => s.id === afterId) ?? sessions[0];

  const metricRows = [
    {
      label: 'Score global',
      beforeVal: `${before.overallScore}/100`,
      afterVal: `${after.overallScore}/100`,
      delta: after.overallScore - before.overallScore,
      unit: ' pts',
    },
    {
      label: 'Stabilité du coude',
      beforeVal: before.metrics.elbowStability.displayValue,
      afterVal: after.metrics.elbowStability.displayValue,
      delta: Math.round((before.metrics.elbowStability.value - after.metrics.elbowStability.value) * 10) / 10,
      unit: ' %',
      lowerIsBetter: true,
      rawDelta: Math.round((after.metrics.elbowStability.value - before.metrics.elbowStability.value) * 10) / 10,
    },
    {
      label: 'Inclinaison tête',
      beforeVal: before.metrics.headTilt.displayValue,
      afterVal: after.metrics.headTilt.displayValue,
      delta: Math.round((before.metrics.headTilt.value - after.metrics.headTilt.value) * 10) / 10,
      unit: '°',
      lowerIsBetter: true,
      rawDelta: Math.round((after.metrics.headTilt.value - before.metrics.headTilt.value) * 10) / 10,
    },
    {
      label: 'Durée de pause',
      beforeVal: before.metrics.pauseTempo.displayValue,
      afterVal: after.metrics.pauseTempo.displayValue,
      delta: Math.round((after.metrics.pauseTempo.value - before.metrics.pauseTempo.value) * 100) / 100,
      unit: ' s',
    },
    {
      label: 'Statue finale',
      beforeVal: before.metrics.finalStatue.displayValue,
      afterVal: after.metrics.finalStatue.displayValue,
      delta: Math.round((after.metrics.finalStatue.value - before.metrics.finalStatue.value) * 100) / 100,
      unit: ' s',
    },
  ];

  const getKeyframe = (s: AnalysisSession, phase: KeyframePhase) =>
    s.keyframes.find((k) => k.phase === phase);

  return (
    <section className="card-surface p-5 sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
            Comparaison visuelle
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">Vue « Avant / Après »</h2>
        </div>
        <p className="text-xs text-slate-400">
          Comparez vos métriques et vos 3 captures clés annotées.
        </p>
      </div>

      {/* Session selectors */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div>
          <label htmlFor="select-before" className="block text-xs font-medium text-slate-400">
            Séance « Avant »
          </label>
          <select
            id="select-before"
            value={before.id}
            onChange={(e) => setBeforeId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-anthracite-700 bg-anthracite-950 px-3 py-2 text-sm text-slate-100 focus:border-cuegold-500 focus:outline-none"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {formatSessionOption(s)}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden pb-2 text-slate-500 sm:flex sm:justify-center">
          <ArrowRight className="h-5 w-5" />
        </div>

        <div>
          <label htmlFor="select-after" className="block text-xs font-medium text-slate-400">
            Séance « Après »
          </label>
          <select
            id="select-after"
            value={after.id}
            onChange={(e) => setAfterId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-felt-600/80 bg-anthracite-950 px-3 py-2 text-sm text-slate-100 focus:border-cuegold-500 focus:outline-none"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {formatSessionOption(s)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Metrics delta table */}
      <div className="mt-5 overflow-x-auto rounded-xl border border-anthracite-700/80">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="bg-anthracite-950/90 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3.5 py-2.5">Métrique</th>
              <th className="px-3.5 py-2.5">Avant</th>
              <th className="px-3.5 py-2.5">Après</th>
              <th className="px-3.5 py-2.5 text-right">Évolution</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-anthracite-700/60 bg-anthracite-900/50">
            {metricRows.map((row) => {
              const improved = row.delta > 0.01;
              const regressed = row.delta < -0.01;
              const displayedNum = row.lowerIsBetter ? row.rawDelta ?? 0 : row.delta;
              const sign = displayedNum > 0 ? '+' : '';
              return (
                <tr key={row.label} className={row.label === 'Score global' ? 'bg-felt-950/40 font-semibold' : ''}>
                  <td className="px-3.5 py-2.5 text-slate-200">{row.label}</td>
                  <td className="px-3.5 py-2.5 tabular-nums text-slate-400">{row.beforeVal}</td>
                  <td className="px-3.5 py-2.5 tabular-nums text-white">{row.afterVal}</td>
                  <td className="px-3.5 py-2.5 text-right tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        improved
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : regressed
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-anthracite-800 text-slate-400'
                      }`}
                    >
                      {improved ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : regressed ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : (
                        <Minus className="h-3.5 w-3.5" />
                      )}
                      {sign}
                      {String(displayedNum).replace('.', ',')}
                      {row.unit}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 3 annotated keyframes side-by-side */}
      <div className="mt-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Captures clés annotées (Avant vs Après)
        </h3>
        {PHASES.map(({ phase, label }) => {
          const kfBefore = getKeyframe(before, phase);
          const kfAfter = getKeyframe(after, phase);
          return (
            <div
              key={phase}
              className="rounded-xl border border-anthracite-700/70 bg-anthracite-950/60 p-3"
            >
              <p className="mb-2.5 text-xs font-semibold text-cuegold-400">{label}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[{ tag: 'Avant', kf: kfBefore }, { tag: 'Après', kf: kfAfter }].map(
                  ({ tag, kf }) => (
                    <div key={tag} className="overflow-hidden rounded-lg border border-anthracite-700/70 bg-anthracite-900">
                      <div className="flex items-center justify-between border-b border-anthracite-700/60 px-2.5 py-1 text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-200">{tag}</span>
                        {kf && <span>{kf.timestampSec.toFixed(2).replace('.', ',')} s</span>}
                      </div>
                      {kf ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={kf.dataUrl}
                          alt={`${tag} — ${label}`}
                          className="aspect-video w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-video w-full flex-col items-center justify-center gap-1 text-xs text-slate-500">
                          <CameraOff className="h-5 w-5" />
                          <span>Capture non enregistrée</span>
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
