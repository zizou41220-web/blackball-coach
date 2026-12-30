'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Hand,
  Target,
  CheckCircle2,
  Download,
  Upload,
  Trash2,
  Database,
  Info,
} from 'lucide-react';
import { GOAL_LABELS } from '@/data/drills';
import { ALL_GOALS } from '@/lib/drillGenerator';
import {
  clearSessions,
  exportDataJson,
  getProfile,
  getSessions,
  getStorageUsageKb,
  importDataJson,
  saveProfile,
} from '@/lib/storage';
import type { DominantEye, PlayerGoal, ShootingHand } from '@/types';

export default function SettingsPage() {
  const [name, setName] = useState('');
  const [dominantEye, setDominantEye] = useState<DominantEye>('right');
  const [shootingHand, setShootingHand] = useState<ShootingHand>('right');
  const [goals, setGoals] = useState<PlayerGoal[]>(['arm_stability']);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [usageKb, setUsageKb] = useState(0);
  const [sessionCount, setSessionCount] = useState(0);
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const refreshStats = () => {
    setUsageKb(getStorageUsageKb());
    setSessionCount(getSessions().length);
  };

  useEffect(() => {
    const p = getProfile();
    setName(p.name === 'Joueur' ? '' : p.name);
    setDominantEye(p.dominantEye);
    setShootingHand(p.shootingHand);
    setGoals(p.goals.length > 0 ? p.goals : ['arm_stability']);
    refreshStats();
  }, []);

  const toggleGoal = (g: PlayerGoal) => {
    setGoals((prev) => {
      if (prev.includes(g)) {
        return prev.length > 1 ? prev.filter((item) => item !== g) : prev;
      }
      return [...prev, g];
    });
  };

  const handleSelectAllGoals = () => {
    setGoals([...ALL_GOALS]);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfile({
      name: name.trim() || 'Joueur',
      dominantEye,
      shootingHand,
      goals: goals.length > 0 ? goals : ['arm_stability'],
      onboardingCompleted: true,
      updatedAt: new Date().toISOString(),
    });
    window.dispatchEvent(new Event('blackball-profile-updated'));
    setSavedFeedback(true);
    refreshStats();
    window.setTimeout(() => setSavedFeedback(false), 2600);
  };

  const handleExport = () => {
    const json = exportDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blackball-coach-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDataMessage('Sauvegarde JSON téléchargée.');
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const result = importDataJson(text);
    if (result.ok) {
      const p = getProfile();
      setName(p.name === 'Joueur' ? '' : p.name);
      setDominantEye(p.dominantEye);
      setShootingHand(p.shootingHand);
      setGoals(p.goals.length > 0 ? p.goals : ['arm_stability']);
      window.dispatchEvent(new Event('blackball-profile-updated'));
      refreshStats();
      setDataMessage(`Import réussi (${result.sessionCount ?? 0} séance(s)).`);
    } else {
      setDataMessage(result.error || 'Échec de l’import.');
    }
  };

  const handleClearHistory = () => {
    if (!window.confirm('Supprimer définitivement tout l’historique local des séances ?')) {
      return;
    }
    clearSessions();
    refreshStats();
    setDataMessage('Historique local effacé.');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
          Profil joueur & confidentialité
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Paramètres</h1>
      </div>

      <form onSubmit={handleSaveProfile} className="card-surface p-5 sm:p-6 space-y-6">
        <div>
          <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">
            Prénom ou pseudo
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex. Alex"
            className="mt-1.5 w-full max-w-sm rounded-xl border border-anthracite-700 bg-anthracite-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cuegold-500 focus:outline-none"
          />
        </div>

        {/* Dominant eye */}
        <div className="space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Eye className="h-4 w-4 text-cuegold-400" />
            Œil directeur
          </p>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            {(['left', 'right'] as DominantEye[]).map((eye) => {
              const selected = dominantEye === eye;
              return (
                <button
                  key={eye}
                  type="button"
                  onClick={() => setDominantEye(eye)}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    selected
                      ? 'border-cuegold-500 bg-felt-800 text-cuegold-400 shadow-glow'
                      : 'border-anthracite-700 bg-anthracite-950 text-slate-300 hover:border-felt-700'
                  }`}
                >
                  {eye === 'left' ? 'Œil gauche' : 'Œil droit'}
                </button>
              );
            })}
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-anthracite-700/70 bg-anthracite-950/70 p-3 text-xs text-slate-400 max-w-xl">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cuegold-400" />
            <p>
              <strong className="text-slate-200">Test rapide :</strong> tendez les bras, formez un triangle avec vos pouces et index autour d’un objet lointain, puis fermez un œil après l’autre. L’œil avec lequel l’objet reste centré est votre œil directeur.
            </p>
          </div>
        </div>

        {/* Shooting hand */}
        <div className="space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Hand className="h-4 w-4 text-emerald-400" />
            Bras de frappe
          </p>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            {(['right', 'left'] as ShootingHand[]).map((hand) => {
              const selected = shootingHand === hand;
              return (
                <button
                  key={hand}
                  type="button"
                  onClick={() => setShootingHand(hand)}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    selected
                      ? 'border-emerald-500/80 bg-felt-800 text-emerald-300'
                      : 'border-anthracite-700 bg-anthracite-950 text-slate-300 hover:border-felt-700'
                  }`}
                >
                  {hand === 'right' ? 'Droitier' : 'Gaucher'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Goals (multi-select) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Target className="h-4 w-4 text-cuegold-400" />
              Objectifs actifs ({goals.length}/{ALL_GOALS.length})
            </p>
            <button
              type="button"
              onClick={handleSelectAllGoals}
              className="rounded-lg border border-cuegold-500/40 bg-cuegold-500/10 px-2.5 py-1 text-xs font-semibold text-cuegold-400 transition hover:bg-cuegold-500/20"
            >
              {goals.length === ALL_GOALS.length ? 'Tous sélectionnés' : 'Tout sélectionner'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {ALL_GOALS.map((g) => {
              const selected = goals.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleGoal(g)}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-cuegold-500 bg-felt-900/90'
                      : 'border-anthracite-700 bg-anthracite-950/70 hover:border-felt-700'
                  }`}
                >
                  <div>
                    <p className={`text-sm font-semibold ${selected ? 'text-cuegold-400' : 'text-white'}`}>
                      {GOAL_LABELS[g].label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{GOAL_LABELS[g].description}</p>
                  </div>
                  <CheckCircle2
                    className={`mt-0.5 h-5 w-5 shrink-0 transition ${
                      selected ? 'text-cuegold-400 opacity-100' : 'text-slate-600 opacity-35'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-400">
            Sélectionnez un, plusieurs ou tous les objectifs (minimum 1). Les vidéos valideront automatiquement les points OK et généreront des exercices pour ceux qui restent à travailler.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-anthracite-700/70">
          <button type="submit" className="btn-gold">
            Enregistrer le profil
          </button>
          {savedFeedback && (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Profil mis à jour
            </span>
          )}
        </div>
      </form>

      {/* Local storage management */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-cuegold-400" />
            <div>
              <h2 className="text-base font-bold text-white">Données locales (localStorage)</h2>
              <p className="text-xs text-slate-400">
                Stockage ultra-léger sur cet appareil. Prêt pour une future synchronisation Supabase / Firebase.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-anthracite-700 bg-anthracite-950 px-3 py-1.5 text-xs tabular-nums text-slate-300">
            <strong className="text-white">{sessionCount}</strong> séance(s) ·{' '}
            <strong className="text-cuegold-400">{usageKb.toFixed(1).replace('.', ',')} Ko</strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={handleExport} className="btn-secondary">
            <Download className="h-4 w-4" />
            Exporter en JSON
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => void handleImport(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" />
            Importer JSON
          </button>
          <button
            type="button"
            onClick={handleClearHistory}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" />
            Effacer l’historique
          </button>
        </div>

        {dataMessage && (
          <p className="text-xs font-medium text-emerald-300">{dataMessage}</p>
        )}
      </section>
    </div>
  );
}
