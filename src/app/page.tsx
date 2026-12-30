'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Video,
  Crosshair,
  Dumbbell,
  ArrowRight,
  Sparkles,
  Trash2,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Camera,
} from 'lucide-react';
import { BeforeAfterCompare } from '@/components/BeforeAfterCompare';
import { ScoreBadge } from '@/components/ScoreBadge';
import { ScoreChart } from '@/components/ScoreChart';
import { FAULT_LABELS, GOAL_LABELS } from '@/data/drills';
import {
  ALL_GOALS,
  evaluateCheckpoints,
  generatePersonalizedDrills,
} from '@/lib/drillGenerator';
import {
  DEFAULT_AIM_QUIZ_STATS,
  DEFAULT_PROFILE,
  createDemoSessions,
  deleteSession,
  getAimQuizStats,
  getProfile,
  getSessions,
  saveSession,
} from '@/lib/storage';
import type { AimQuizStats, AnalysisSession, PlayerProfile, ValidationStatus } from '@/types';

function formatDateFr(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusPill(status: ValidationStatus) {
  switch (status) {
    case 'ok':
      return {
        label: 'OK',
        cls: 'badge-good',
        Icon: CheckCircle2,
      };
    case 'improve':
      return {
        label: 'À consolider',
        cls: 'badge-warning',
        Icon: AlertTriangle,
      };
    case 'not_ok':
      return {
        label: 'Non OK',
        cls: 'badge-critical',
        Icon: XCircle,
      };
    case 'untested':
      return {
        label: 'À valider',
        cls: 'border-anthracite-700 bg-anthracite-800/80 text-slate-300',
        Icon: Clock,
      };
  }
}

export default function DashboardPage() {
  const [profile, setProfile] = useState<PlayerProfile>(DEFAULT_PROFILE);
  const [sessions, setSessions] = useState<AnalysisSession[]>([]);
  const [aimStats, setAimStats] = useState<AimQuizStats>(DEFAULT_AIM_QUIZ_STATS);
  const [loaded, setLoaded] = useState(false);

  const refresh = () => {
    setProfile(getProfile());
    setSessions(getSessions());
    setAimStats(getAimQuizStats());
    setLoaded(true);
  };

  useEffect(() => {
    refresh();
    window.addEventListener('blackball-profile-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('blackball-profile-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const handleLoadDemo = () => {
    const demos = createDemoSessions();
    for (const s of [...demos].reverse()) {
      saveSession(s);
    }
    refresh();
  };

  const handleDelete = (id: string) => {
    deleteSession(id);
    refresh();
  };

  const latest = sessions[0] ?? null;
  const oldest = sessions.length > 1 ? sessions[sessions.length - 1] : null;
  const averageScore =
    sessions.length > 0
      ? Math.round(sessions.reduce((acc, s) => acc + s.overallScore, 0) / sessions.length)
      : null;
  const deltaTotal = latest && oldest ? latest.overallScore - oldest.overallScore : null;

  const checkpoints = useMemo(
    () => evaluateCheckpoints(profile, sessions, aimStats),
    [profile, sessions, aimStats]
  );
  const generatedDrills = useMemo(
    () => generatePersonalizedDrills(profile, sessions, aimStats, 0),
    [profile, sessions, aimStats]
  );
  const topDrill = generatedDrills[0] ?? null;

  const okCount = checkpoints.filter((c) => c.status === 'ok').length;
  const toWorkCount = checkpoints.filter(
    (c) => c.status === 'not_ok' || c.status === 'improve'
  ).length;
  const untestedSelectedCount = checkpoints.filter(
    (c) => c.status === 'untested' && c.isSelectedGoal
  ).length;

  return (
    <div className="space-y-6">
      {/* Hero / Welcome */}
      <section className="card-felt p-5 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
              Tableau de bord · Blackball
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Bonjour{profile.name && profile.name !== 'Joueur' ? ` ${profile.name}` : ''}, prêt pour la table ?
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="text-slate-400">
                {profile.goals.length === ALL_GOALS.length
                  ? `Tous les objectifs (${ALL_GOALS.length}/${ALL_GOALS.length}) :`
                  : `Objectifs actifs (${profile.goals.length}/${ALL_GOALS.length}) :`}
              </span>
              {profile.goals.map((g) => (
                <span
                  key={g}
                  className="rounded-md border border-cuegold-500/40 bg-cuegold-500/10 px-2 py-0.5 font-semibold text-cuegold-400"
                >
                  {GOAL_LABELS[g].label}
                </span>
              ))}
              <Link
                href="/settings"
                className="text-slate-400 underline hover:text-white"
              >
                Modifier
              </Link>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Œil directeur{' '}
              <strong className="text-slate-200">
                {profile.dominantEye === 'left' ? 'gauche' : 'droit'}
              </strong>
              {' · '}Bras{' '}
              <strong className="text-slate-200">
                {profile.shootingHand === 'left' ? 'gaucher' : 'droitier'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link href="/analyze" className="btn-gold">
              <Video className="h-4 w-4" />
              Analyser une vidéo
            </Link>
            <Link href="/aim-trainer" className="btn-secondary">
              <Crosshair className="h-4 w-4" />
              Simulateur 2D
            </Link>
          </div>
        </div>

        {/* 3 quick module cards */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/analyze"
            className="group rounded-xl border border-anthracite-700/80 bg-anthracite-950/70 p-4 transition hover:border-cuegold-500/70 hover:bg-anthracite-900"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-felt-800 text-cuegold-400">
                <Video className="h-5 w-5" />
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cuegold-400" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">Analyse Vidéo IA</h2>
            <p className="mt-1 text-xs text-slate-400">
              Validez automatiquement quels points sont OK ou à travailler à partir de votre vidéo.
            </p>
          </Link>

          <Link
            href="/aim-trainer"
            className="group rounded-xl border border-anthracite-700/80 bg-anthracite-950/70 p-4 transition hover:border-cuegold-500/70 hover:bg-anthracite-900"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-felt-800 text-emerald-300">
                <Crosshair className="h-5 w-5" />
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cuegold-400" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">Simulateur de visée 2D</h2>
            <p className="mt-1 text-xs text-slate-400">
              Fractions de bille (1/1, 3/4, 1/2, 1/4) et Quiz rapide pour valider votre visée.
            </p>
          </Link>

          <Link
            href="/drills"
            className="group rounded-xl border border-anthracite-700/80 bg-anthracite-950/70 p-4 transition hover:border-cuegold-500/70 hover:bg-anthracite-900"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-felt-800 text-amber-300">
                <Dumbbell className="h-5 w-5" />
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cuegold-400" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-white">Exercices générés</h2>
            <p className="mt-1 text-xs text-slate-400">
              Programme sur mesure créé par l’application selon vos objectifs et vos vidéos.
            </p>
          </Link>
        </div>
      </section>

      {/* Checkpoint validation overview (always visible) */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
              Suivi par vidéo & quiz
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-white">
              Validation de vos points (OK / À travailler)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
              {okCount} OK
            </span>
            <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-semibold text-amber-200">
              {toWorkCount} à travailler
            </span>
            {untestedSelectedCount > 0 && (
              <span className="rounded-full border border-anthracite-700 bg-anthracite-800 px-2.5 py-0.5 font-medium text-slate-300">
                {untestedSelectedCount} à valider
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {checkpoints.map((cp) => {
            const pill = statusPill(cp.status);
            const StatusIcon = pill.Icon;
            const needsWork = cp.status === 'not_ok' || cp.status === 'improve';
            const actionHref = needsWork
              ? cp.id === 'aiming'
                ? '/drills'
                : `/drills?fault=${cp.id}`
              : cp.source === 'aim_quiz'
                ? '/aim-trainer'
                : '/analyze';
            const actionLabel = needsWork
              ? 'Exercice généré'
              : cp.status === 'untested'
                ? cp.source === 'aim_quiz'
                  ? 'Tester au Quiz'
                  : 'Valider en vidéo'
                : cp.source === 'aim_quiz'
                  ? 'Maintenir (Quiz)'
                  : 'Revalider';

            return (
              <div
                key={cp.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  cp.isSelectedGoal
                    ? 'border-felt-600/80 bg-anthracite-950/80'
                    : 'border-anthracite-700/70 bg-anthracite-950/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-white">{cp.shortLabel}</p>
                        {cp.isSelectedGoal && (
                          <span className="rounded bg-felt-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                            Objectif
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {cp.measuredDisplay} · cible {cp.targetLabel}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pill.cls}`}
                    >
                      <StatusIcon className="h-3.5 w-3.5" />
                      {pill.label}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{cp.summary}</p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-anthracite-700/60">
                  <Link
                    href={actionHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cuegold-400 hover:text-cuegold-300"
                  >
                    {actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Empty state */}
      {loaded && sessions.length === 0 && (
        <section className="card-surface p-6 text-center sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-felt-700 bg-felt-900/80 text-cuegold-400">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-white">
            Aucune séance vidéo analysée pour le moment
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Importez une courte vidéo pour valider automatiquement vos points techniques et générer vos exercices sur mesure. Aucune vidéo complète n’est stockée.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/analyze" className="btn-gold">
              <Video className="h-4 w-4" />
              Analyser ma première vidéo
            </Link>
            <button type="button" onClick={handleLoadDemo} className="btn-secondary">
              Charger 3 séances d’exemple
            </button>
          </div>
        </section>
      )}

      {/* Stats & Weekly focus */}
      {sessions.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Next generated drill priority */}
            <section className="card-surface flex flex-col justify-between p-5 lg:col-span-1">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
                  Prochain exercice généré
                </p>
                {topDrill ? (
                  <div className="mt-3 flex items-start gap-2.5">
                    <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-cuegold-400" />
                    <div>
                      <span className="inline-block rounded-md border border-felt-700 bg-felt-950 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        {topDrill.badgeLabel}
                      </span>
                      <h2 className="mt-1.5 text-base font-bold text-white">{topDrill.title}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {topDrill.reason}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    <div>
                      <h2 className="text-base font-bold text-white">Tous les points sont OK !</h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Poursuivez avec des exercices de maintien ou ajoutez de nouveaux objectifs.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-anthracite-700/70">
                <Link
                  href="/drills"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-cuegold-400 hover:text-cuegold-300"
                >
                  Ouvrir mon programme généré
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </section>

            {/* KPIs + evolution chart */}
            <section className="card-surface p-5 lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Progression globale
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-white">
                    Évolution de votre score technique
                  </h2>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Séances</p>
                    <p className="text-lg font-bold tabular-nums text-white">{sessions.length}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Moyenne</p>
                    <p className="text-lg font-bold tabular-nums text-white">{averageScore}</p>
                  </div>
                  {deltaTotal !== null && (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Progrès</p>
                      <p
                        className={`inline-flex items-center gap-0.5 text-lg font-bold tabular-nums ${
                          deltaTotal >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        <TrendingUp className="h-4 w-4" />
                        {deltaTotal >= 0 ? '+' : ''}
                        {deltaTotal}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <ScoreChart sessions={sessions} />
            </section>
          </div>

          {/* Before / After comparison */}
          {sessions.length >= 2 && <BeforeAfterCompare sessions={sessions} />}

          {/* Recent sessions list */}
          <section className="card-surface p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Historique des séances</h2>
              <span className="text-xs text-slate-400">
                Métriques JSON uniquement (zéro vidéo stockée)
              </span>
            </div>

            <div className="space-y-3">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col gap-3 rounded-xl border border-anthracite-700/70 bg-anthracite-950/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4">
                    <ScoreBadge score={s.overallScore} size="sm" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-white">
                          {s.label || 'Séance d’analyse'}
                        </p>
                        {s.isDemo && (
                          <span className="rounded-md border border-cuegold-500/30 bg-cuegold-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cuegold-400">
                            Exemple
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {formatDateFr(s.date)}
                        {s.primaryFault ? ` · Priorité : ${FAULT_LABELS[s.primaryFault].short}` : ' · Aucun défaut critique'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg border border-anthracite-700 bg-anthracite-900 px-2.5 py-1 text-slate-300 tabular-nums">
                      Coude {s.metrics.elbowStability.displayValue}
                    </span>
                    <span className="rounded-lg border border-anthracite-700 bg-anthracite-900 px-2.5 py-1 text-slate-300 tabular-nums">
                      Tête {s.metrics.headTilt.displayValue}
                    </span>
                    <span className="rounded-lg border border-anthracite-700 bg-anthracite-900 px-2.5 py-1 text-slate-300 tabular-nums">
                      Pause {s.metrics.pauseTempo.displayValue}
                    </span>
                    <span className="rounded-lg border border-anthracite-700 bg-anthracite-900 px-2.5 py-1 text-slate-300 tabular-nums">
                      Statue {s.metrics.finalStatue.displayValue}
                    </span>
                    {s.keyframes.length > 0 && (
                      <span
                        className="inline-flex items-center gap-1 rounded-lg border border-felt-700 bg-felt-950/70 px-2 py-1 text-emerald-300"
                        title="Captures clés enregistrées"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {s.keyframes.length}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                      aria-label="Supprimer cette séance"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
