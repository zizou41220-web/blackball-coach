'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Crosshair,
  Eye,
  RefreshCw,
  Sparkles,
  Video,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { FAULT_LABELS } from '@/data/drills';
import {
  evaluateCheckpoints,
  generatePersonalizedDrills,
} from '@/lib/drillGenerator';
import {
  DEFAULT_AIM_QUIZ_STATS,
  DEFAULT_PROFILE,
  getAimQuizStats,
  getDrillProgress,
  getProfile,
  getSessions,
  recordDrillPractice,
} from '@/lib/storage';
import type {
  AimQuizStats,
  AnalysisSession,
  DrillProgressMap,
  FaultKey,
  GeneratedDrill,
  PlayerProfile,
} from '@/types';

type ViewFilter = 'work' | 'all' | 'ok';

function priorityBadgeStyle(priority: GeneratedDrill['priority']): string {
  switch (priority) {
    case 'high':
      return 'badge-critical';
    case 'medium':
      return 'badge-warning';
    case 'starter':
      return 'border-anthracite-700 bg-anthracite-800/90 text-slate-200';
    case 'maintenance':
      return 'badge-good';
  }
}

function DrillsContent() {
  const searchParams = useSearchParams();
  const faultParam = searchParams.get('fault') as FaultKey | null;
  const activeFaultFilter =
    faultParam && faultParam in FAULT_LABELS ? faultParam : null;

  const [profile, setProfile] = useState<PlayerProfile>(DEFAULT_PROFILE);
  const [sessions, setSessions] = useState<AnalysisSession[]>([]);
  const [aimStats, setAimStats] = useState<AimQuizStats>(DEFAULT_AIM_QUIZ_STATS);
  const [progress, setProgress] = useState<DrillProgressMap>({});
  const [variantSeed, setVariantSeed] = useState(0);
  const [viewFilter, setViewFilter] = useState<ViewFilter>('all');

  useEffect(() => {
    const sync = () => {
      setProfile(getProfile());
      setSessions(getSessions());
      setAimStats(getAimQuizStats());
      setProgress(getDrillProgress());
    };
    sync();
    window.addEventListener('blackball-profile-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('blackball-profile-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const checkpoints = useMemo(
    () => evaluateCheckpoints(profile, sessions, aimStats),
    [profile, sessions, aimStats]
  );

  const generatedDrills = useMemo(
    () => generatePersonalizedDrills(profile, sessions, aimStats, variantSeed),
    [profile, sessions, aimStats, variantSeed]
  );

  const visibleDrills = useMemo(() => {
    let list = generatedDrills;
    if (activeFaultFilter) {
      list = list.filter((d) => d.checkpoint === activeFaultFilter);
    }
    if (viewFilter === 'work') {
      return list.filter((d) => d.priority !== 'maintenance');
    }
    if (viewFilter === 'ok') {
      return list.filter((d) => d.priority === 'maintenance');
    }
    return list;
  }, [generatedDrills, viewFilter, activeFaultFilter]);

  const handleMarkDone = (drillId: string) => {
    setProgress(recordDrillPractice(drillId));
  };

  const okCount = checkpoints.filter((c) => c.status === 'ok').length;
  const workCount = checkpoints.filter(
    (c) => c.status === 'not_ok' || c.status === 'improve'
  ).length;
  const untestedCount = checkpoints.filter(
    (c) => c.status === 'untested' && c.isSelectedGoal
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
            Programme généré automatiquement
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Mes exercices sur mesure</h1>
          <p className="mt-1 text-sm text-slate-400">
            Créés par l’application selon vos objectifs actifs et les résultats de vos vidéos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setVariantSeed((s) => s + 1)}
            className="btn-secondary px-3.5 py-2 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5 text-cuegold-400" />
            Nouvelles variantes
          </button>
          <Link href="/analyze" className="btn-gold px-3.5 py-2 text-xs">
            <Video className="h-3.5 w-3.5" />
            Filmer pour revalider
          </Link>
        </div>
      </div>

      {/* Live validation summary strip */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {okCount} OK
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-semibold text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5" />
              {workCount} à travailler
            </span>
            {untestedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-anthracite-700 bg-anthracite-800 px-2.5 py-0.5 font-medium text-slate-300">
                <Clock className="h-3.5 w-3.5" />
                {untestedCount} à tester
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Tous générés' },
                { id: 'work', label: 'À travailler' },
                { id: 'ok', label: 'Maintien (OK)' },
              ] as { id: ViewFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  viewFilter === tab.id
                    ? 'border-cuegold-500 bg-felt-800 text-cuegold-400'
                    : 'border-anthracite-700 bg-anthracite-950 text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {checkpoints.map((cp) => {
            const cls =
              cp.status === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : cp.status === 'improve'
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                  : cp.status === 'not_ok'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : 'border-anthracite-700 bg-anthracite-950 text-slate-400';
            const Icon =
              cp.status === 'ok'
                ? CheckCircle2
                : cp.status === 'improve'
                  ? AlertTriangle
                  : cp.status === 'not_ok'
                    ? XCircle
                    : Clock;
            return (
              <span
                key={cp.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${cls}`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cp.shortLabel} ({cp.measuredDisplay})
              </span>
            );
          })}
        </div>

        {activeFaultFilter && (
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span>
              Filtre actif :{' '}
              <strong className="text-cuegold-400">
                {FAULT_LABELS[activeFaultFilter].title}
              </strong>
            </span>
            <Link href="/drills" className="text-slate-400 underline hover:text-white">
              Afficher tout le programme
            </Link>
          </div>
        )}
      </section>

      {/* Generated drills grid */}
      {visibleDrills.length === 0 ? (
        <section className="card-surface p-8 text-center space-y-3">
          <Sparkles className="mx-auto h-7 w-7 text-cuegold-400" />
          <p className="text-sm font-semibold text-white">
            Aucun exercice dans cette catégorie pour le moment.
          </p>
          <p className="text-xs text-slate-400">
            Changez de filtre ou ajoutez des objectifs dans vos paramètres pour générer de nouveaux exercices.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setViewFilter('all')}
              className="btn-secondary text-xs"
            >
              Voir tous les exercices générés
            </button>
            <Link href="/settings" className="btn-gold text-xs">
              Gérer mes objectifs
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleDrills.map((drill) => {
            const completions = progress[drill.id]?.completions ?? 0;
            const isAim = drill.checkpoint === 'aiming';

            return (
              <article
                key={drill.id}
                className={`card-surface flex flex-col justify-between p-5 sm:p-6 ${
                  drill.priority === 'high' ? 'border-rose-500/45' : drill.priority === 'medium' ? 'border-cuegold-500/45' : ''
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${priorityBadgeStyle(drill.priority)}`}
                      >
                        {drill.badgeLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="h-3 w-3" />
                        {drill.durationMinutes} min · {drill.level}
                      </span>
                      <span className="rounded-md bg-anthracite-950 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {drill.targetReps}
                      </span>
                    </div>
                    <h2 className="mt-2.5 text-lg font-bold text-white">{drill.title}</h2>
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-cuegold-400/95">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{drill.reason}</span>
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Mise en place
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-300">{drill.setup}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Consignes pas à pas
                    </p>
                    <ol className="mt-1.5 space-y-1.5 text-sm text-slate-200 list-decimal list-inside">
                      {drill.steps.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl border border-cuegold-500/35 bg-cuegold-500/10 p-3 text-xs text-cuegold-200">
                    <Eye className="mt-0.5 h-4 w-4 shrink-0 text-cuegold-400" />
                    <p>{drill.profileCue}</p>
                  </div>

                  <div className="rounded-xl border border-anthracite-700/80 bg-anthracite-950/70 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Critère de revalidation
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {drill.validationCriteria}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-anthracite-700/70 pt-4">
                  <span className="text-xs text-slate-400">
                    Validé <strong className="text-white tabular-nums">{completions}</strong> fois
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={isAim ? '/aim-trainer' : '/analyze'}
                      className="btn-secondary px-3 py-2 text-xs"
                    >
                      {isAim ? (
                        <Crosshair className="h-3.5 w-3.5 text-cuegold-400" />
                      ) : (
                        <Video className="h-3.5 w-3.5 text-cuegold-400" />
                      )}
                      {isAim ? 'Ouvrir le Quiz' : 'Revalider'}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleMarkDone(drill.id)}
                      className="btn-secondary px-3 py-2 text-xs hover:border-emerald-500/60"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Fait (+1)
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DrillsPage() {
  return (
    <Suspense
      fallback={
        <div className="card-surface p-8 text-center text-sm text-slate-400">
          Génération de votre programme d’exercices…
        </div>
      }
    >
      <DrillsContent />
    </Suspense>
  );
}
