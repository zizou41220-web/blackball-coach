'use client';

import { useEffect, useState } from 'react';
import { Eye, Hand, Target, CheckCircle2, X } from 'lucide-react';
import { GOAL_LABELS } from '@/data/drills';
import { ALL_GOALS } from '@/lib/drillGenerator';
import { DEFAULT_PROFILE, getProfile, saveProfile } from '@/lib/storage';
import type { DominantEye, PlayerGoal, PlayerProfile, ShootingHand } from '@/types';

export function OnboardingModal() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [dominantEye, setDominantEye] = useState<DominantEye>('right');
  const [shootingHand, setShootingHand] = useState<ShootingHand>('right');
  const [goals, setGoals] = useState<PlayerGoal[]>(['arm_stability']);

  useEffect(() => {
    const profile = getProfile();
    if (!profile.onboardingCompleted) {
      setName(profile.name === DEFAULT_PROFILE.name ? '' : profile.name);
      setDominantEye(profile.dominantEye);
      setShootingHand(profile.shootingHand);
      setGoals(profile.goals.length > 0 ? profile.goals : ['arm_stability']);
      setOpen(true);
    }
  }, []);

  if (!open) return null;

  const toggleGoal = (g: PlayerGoal) => {
    setGoals((prev) => {
      if (prev.includes(g)) {
        return prev.length > 1 ? prev.filter((item) => item !== g) : prev;
      }
      return [...prev, g];
    });
  };

  const selectAllGoals = () => {
    setGoals([...ALL_GOALS]);
  };

  const persist = (completed: boolean) => {
    const next: PlayerProfile = {
      name: name.trim() || 'Joueur',
      dominantEye,
      shootingHand,
      goals: goals.length > 0 ? goals : ['arm_stability'],
      onboardingCompleted: completed,
      updatedAt: new Date().toISOString(),
    };
    saveProfile(next);
    window.dispatchEvent(new Event('blackball-profile-updated'));
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-felt-700/80 bg-anthracite-900 p-5 shadow-2xl sm:rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
              Configuration initiale
            </p>
            <h2 id="onboarding-title" className="mt-1 text-xl font-bold text-white">
              Personnalisez votre coach Blackball
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Ces repères permettent d’analyser précisément l’axe de votre tête et de votre bras.
            </p>
          </div>
          <button
            type="button"
            onClick={() => persist(true)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-anthracite-800 hover:text-white"
            aria-label="Configurer plus tard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Name */}
          <div>
            <label htmlFor="onboarding-name" className="block text-xs font-medium text-slate-300">
              Prénom ou pseudo (optionnel)
            </label>
            <input
              id="onboarding-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Alex"
              className="mt-1.5 w-full rounded-xl border border-anthracite-700 bg-anthracite-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cuegold-500 focus:outline-none"
            />
          </div>

          {/* Dominant eye */}
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Eye className="h-3.5 w-3.5 text-cuegold-400" />
              Œil directeur
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {(['left', 'right'] as DominantEye[]).map((eye) => {
                const selected = dominantEye === eye;
                return (
                  <button
                    key={eye}
                    type="button"
                    onClick={() => setDominantEye(eye)}
                    className={`rounded-xl border px-3.5 py-3 text-sm font-semibold transition ${
                      selected
                        ? 'border-cuegold-500 bg-felt-800/90 text-cuegold-400 shadow-glow'
                        : 'border-anthracite-700 bg-anthracite-950/70 text-slate-300 hover:border-felt-700'
                    }`}
                  >
                    {eye === 'left' ? 'Œil gauche' : 'Œil droit'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shooting hand */}
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Hand className="h-3.5 w-3.5 text-emerald-400" />
              Bras de frappe
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {(['right', 'left'] as ShootingHand[]).map((hand) => {
                const selected = shootingHand === hand;
                return (
                  <button
                    key={hand}
                    type="button"
                    onClick={() => setShootingHand(hand)}
                    className={`rounded-xl border px-3.5 py-3 text-sm font-semibold transition ${
                      selected
                        ? 'border-emerald-500/80 bg-felt-800/90 text-emerald-300'
                        : 'border-anthracite-700 bg-anthracite-950/70 text-slate-300 hover:border-felt-700'
                    }`}
                  >
                    {hand === 'right' ? 'Droitier' : 'Gaucher'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Goals (multi-select) */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Target className="h-3.5 w-3.5 text-cuegold-400" />
                Objectifs ({goals.length}/{ALL_GOALS.length})
              </p>
              <button
                type="button"
                onClick={selectAllGoals}
                className="text-[11px] font-semibold text-cuegold-400 hover:text-cuegold-300"
              >
                {goals.length === ALL_GOALS.length ? 'Tous sélectionnés' : 'Tout sélectionner'}
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALL_GOALS.map((g) => {
                const selected = goals.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleGoal(g)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-cuegold-500/80 bg-felt-900/90 text-white'
                        : 'border-anthracite-700 bg-anthracite-950/70 text-slate-300 hover:border-felt-700'
                    }`}
                  >
                    <p className={`text-xs font-semibold ${selected ? 'text-cuegold-400' : ''}`}>
                      {GOAL_LABELS[g].label}
                    </p>
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 transition ${
                        selected ? 'text-cuegold-400 opacity-100' : 'text-slate-600 opacity-40'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Choisissez un ou plusieurs objectifs : les vidéos valideront chaque point et l’app générera les exercices.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => persist(true)}
            className="btn-secondary text-xs sm:text-sm"
          >
            Configurer plus tard
          </button>
          <button
            type="button"
            onClick={() => persist(true)}
            className="btn-gold text-xs sm:text-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            Enregistrer mon profil
          </button>
        </div>
      </div>
    </div>
  );
}
