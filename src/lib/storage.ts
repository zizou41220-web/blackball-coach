import type {
  AimQuizStats,
  AnalysisSession,
  AppBackupData,
  DrillProgressMap,
  FaultKey,
  PlayerGoal,
  PlayerProfile,
} from '@/types';

const KEYS = {
  profile: 'blackball_coach_profile_v1',
  sessions: 'blackball_coach_sessions_v1',
  drills: 'blackball_coach_drills_v1',
  aimStats: 'blackball_coach_aim_stats_v1',
} as const;

const VALID_GOALS: PlayerGoal[] = ['arm_stability', 'alignment', 'aiming', 'consistency'];

export const DEFAULT_PROFILE: PlayerProfile = {
  name: 'Joueur',
  dominantEye: 'right',
  shootingHand: 'right',
  goals: ['arm_stability'],
  onboardingCompleted: false,
  updatedAt: new Date(0).toISOString(),
};

export const DEFAULT_AIM_QUIZ_STATS: AimQuizStats = {
  total: 0,
  correct: 0,
  currentStreak: 0,
  bestStreak: 0,
  recentResults: [],
  updatedAt: new Date(0).toISOString(),
};

function normalizeProfile(raw: (Partial<PlayerProfile> & { goal?: PlayerGoal }) | null): PlayerProfile {
  if (!raw) return DEFAULT_PROFILE;

  let goals: PlayerGoal[] = [];
  if (Array.isArray(raw.goals)) {
    goals = Array.from(
      new Set(raw.goals.filter((g): g is PlayerGoal => VALID_GOALS.includes(g)))
    );
  } else if (raw.goal && VALID_GOALS.includes(raw.goal)) {
    // Transparent migration from legacy single-goal profile
    goals = [raw.goal];
  }

  if (goals.length === 0) {
    goals = [...DEFAULT_PROFILE.goals];
  }

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : DEFAULT_PROFILE.name,
    dominantEye: raw.dominantEye === 'left' || raw.dominantEye === 'right' ? raw.dominantEye : DEFAULT_PROFILE.dominantEye,
    shootingHand: raw.shootingHand === 'left' || raw.shootingHand === 'right' ? raw.shootingHand : DEFAULT_PROFILE.shootingHand,
    goals,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : DEFAULT_PROFILE.updatedAt,
  };
}

/**
 * Modular storage interface to keep V1 localStorage cleanly replaceable
 * by a remote backend (Supabase / Firebase) in a future version.
 */
export interface StorageRepository {
  getProfile(): PlayerProfile;
  saveProfile(profile: PlayerProfile): void;
  getSessions(): AnalysisSession[];
  saveSession(session: AnalysisSession): { saved: boolean; trimmedKeyframes: boolean };
  deleteSession(id: string): void;
  clearSessions(): void;
  getDrillProgress(): DrillProgressMap;
  recordDrillPractice(drillId: string): DrillProgressMap;
  getAimQuizStats(): AimQuizStats;
  recordAimQuizAnswer(isCorrect: boolean): AimQuizStats;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sortSessionsNewestFirst(sessions: AnalysisSession[]): AnalysisSession[] {
  return [...sessions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

function isQuotaError(err: unknown): boolean {
  return (
    err instanceof DOMException &&
    (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}

function writeSessionsSafely(sessions: AnalysisSession[]): boolean {
  if (!isBrowser()) return false;
  const sorted = sortSessionsNewestFirst(sessions);
  try {
    window.localStorage.setItem(KEYS.sessions, JSON.stringify(sorted));
    return false;
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    // Progressively strip keyframes from oldest sessions while preserving metrics
    const copy: AnalysisSession[] = sorted.map((s) => ({ ...s, keyframes: [...s.keyframes] }));
    for (let i = copy.length - 1; i >= 0; i--) {
      if (copy[i].keyframes.length > 0) {
        copy[i].keyframes = [];
        try {
          window.localStorage.setItem(KEYS.sessions, JSON.stringify(copy));
          return true;
        } catch (retryErr) {
          if (!isQuotaError(retryErr)) throw retryErr;
        }
      }
    }
    throw err;
  }
}

export const localStorageRepository: StorageRepository = {
  getProfile(): PlayerProfile {
    if (!isBrowser()) return DEFAULT_PROFILE;
    const stored = safeParse<(Partial<PlayerProfile> & { goal?: PlayerGoal }) | null>(
      window.localStorage.getItem(KEYS.profile),
      null
    );
    return normalizeProfile(stored);
  },

  saveProfile(profile: PlayerProfile): void {
    if (!isBrowser()) return;
    const normalized = normalizeProfile(profile);
    const payload: PlayerProfile = {
      ...normalized,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(KEYS.profile, JSON.stringify(payload));
  },

  getSessions(): AnalysisSession[] {
    if (!isBrowser()) return [];
    const list = safeParse<AnalysisSession[]>(
      window.localStorage.getItem(KEYS.sessions),
      []
    );
    return Array.isArray(list) ? sortSessionsNewestFirst(list) : [];
  },

  saveSession(session: AnalysisSession): { saved: boolean; trimmedKeyframes: boolean } {
    if (!isBrowser()) return { saved: false, trimmedKeyframes: false };
    const existing = this.getSessions().filter((s) => s.id !== session.id);
    const trimmedKeyframes = writeSessionsSafely([session, ...existing]);
    return { saved: true, trimmedKeyframes };
  },

  deleteSession(id: string): void {
    if (!isBrowser()) return;
    const filtered = this.getSessions().filter((s) => s.id !== id);
    window.localStorage.setItem(KEYS.sessions, JSON.stringify(filtered));
  },

  clearSessions(): void {
    if (!isBrowser()) return;
    window.localStorage.removeItem(KEYS.sessions);
  },

  getDrillProgress(): DrillProgressMap {
    if (!isBrowser()) return {};
    return safeParse<DrillProgressMap>(
      window.localStorage.getItem(KEYS.drills),
      {}
    );
  },

  recordDrillPractice(drillId: string): DrillProgressMap {
    if (!isBrowser()) return {};
    const current = this.getDrillProgress();
    const prev = current[drillId];
    const next: DrillProgressMap = {
      ...current,
      [drillId]: {
        completions: (prev?.completions ?? 0) + 1,
        lastPracticedAt: new Date().toISOString(),
      },
    };
    window.localStorage.setItem(KEYS.drills, JSON.stringify(next));
    return next;
  },

  getAimQuizStats(): AimQuizStats {
    if (!isBrowser()) return DEFAULT_AIM_QUIZ_STATS;
    const stored = safeParse<Partial<AimQuizStats> | null>(
      window.localStorage.getItem(KEYS.aimStats),
      null
    );
    if (!stored) return DEFAULT_AIM_QUIZ_STATS;
    return {
      total: typeof stored.total === 'number' ? stored.total : 0,
      correct: typeof stored.correct === 'number' ? stored.correct : 0,
      currentStreak: typeof stored.currentStreak === 'number' ? stored.currentStreak : 0,
      bestStreak: typeof stored.bestStreak === 'number' ? stored.bestStreak : 0,
      recentResults: Array.isArray(stored.recentResults)
        ? stored.recentResults.slice(-12).map(Boolean)
        : [],
      updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : DEFAULT_AIM_QUIZ_STATS.updatedAt,
    };
  },

  recordAimQuizAnswer(isCorrect: boolean): AimQuizStats {
    if (!isBrowser()) return DEFAULT_AIM_QUIZ_STATS;
    const prev = this.getAimQuizStats();
    const currentStreak = isCorrect ? prev.currentStreak + 1 : 0;
    const next: AimQuizStats = {
      total: prev.total + 1,
      correct: prev.correct + (isCorrect ? 1 : 0),
      currentStreak,
      bestStreak: Math.max(prev.bestStreak, currentStreak),
      recentResults: [...prev.recentResults, isCorrect].slice(-12),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(KEYS.aimStats, JSON.stringify(next));
    return next;
  },
};

export function getProfile(): PlayerProfile {
  return localStorageRepository.getProfile();
}

export function saveProfile(profile: PlayerProfile): void {
  localStorageRepository.saveProfile(profile);
}

export function getSessions(): AnalysisSession[] {
  return localStorageRepository.getSessions();
}

export function saveSession(session: AnalysisSession): {
  saved: boolean;
  trimmedKeyframes: boolean;
} {
  return localStorageRepository.saveSession(session);
}

export function deleteSession(id: string): void {
  localStorageRepository.deleteSession(id);
}

export function clearSessions(): void {
  localStorageRepository.clearSessions();
}

export function getDrillProgress(): DrillProgressMap {
  return localStorageRepository.getDrillProgress();
}

export function recordDrillPractice(drillId: string): DrillProgressMap {
  return localStorageRepository.recordDrillPractice(drillId);
}

export function getAimQuizStats(): AimQuizStats {
  return localStorageRepository.getAimQuizStats();
}

export function recordAimQuizAnswer(isCorrect: boolean): AimQuizStats {
  return localStorageRepository.recordAimQuizAnswer(isCorrect);
}

export function getStorageUsageKb(): number {
  if (!isBrowser()) return 0;
  let totalBytes = 0;
  for (const key of Object.values(KEYS)) {
    const val = window.localStorage.getItem(key);
    if (val) totalBytes += val.length * 2; // UTF-16 code units
  }
  return Math.round((totalBytes / 1024) * 10) / 10;
}

export function exportDataJson(): string {
  const payload: AppBackupData = {
    version: 2,
    exportedAt: new Date().toISOString(),
    profile: getProfile(),
    sessions: getSessions(),
    drillProgress: getDrillProgress(),
    aimQuizStats: getAimQuizStats(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importDataJson(rawJson: string): {
  ok: boolean;
  error?: string;
  sessionCount?: number;
} {
  if (!isBrowser()) return { ok: false, error: 'Indisponible côté serveur.' };
  try {
    const parsed = JSON.parse(rawJson) as Partial<AppBackupData> & {
      profile?: Partial<PlayerProfile> & { goal?: PlayerGoal };
    };
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Format JSON invalide.' };
    }
    if (parsed.profile) {
      saveProfile(normalizeProfile(parsed.profile));
    }
    let sessionCount = 0;
    if (Array.isArray(parsed.sessions)) {
      writeSessionsSafely(parsed.sessions);
      sessionCount = parsed.sessions.length;
    }
    if (parsed.drillProgress && typeof parsed.drillProgress === 'object') {
      window.localStorage.setItem(KEYS.drills, JSON.stringify(parsed.drillProgress));
    }
    if (parsed.aimQuizStats && typeof parsed.aimQuizStats === 'object') {
      window.localStorage.setItem(KEYS.aimStats, JSON.stringify(parsed.aimQuizStats));
    }
    return { ok: true, sessionCount };
  } catch {
    return { ok: false, error: 'Impossible de lire ce fichier JSON.' };
  }
}

export function computeMostFrequentFault(sessions: AnalysisSession[]): FaultKey | null {
  const counts: Record<FaultKey, number> = {
    elbow_drift: 0,
    head_tilt: 0,
    no_pause: 0,
    early_rise: 0,
  };
  const recent = sessions.slice(0, 5);
  for (const s of recent) {
    if (s.primaryFault) counts[s.primaryFault] += 1;
  }
  let best: FaultKey | null = null;
  let bestCount = 0;
  for (const [fault, count] of Object.entries(counts) as [FaultKey, number][]) {
    if (count > bestCount) {
      best = fault;
      bestCount = count;
    }
  }
  return best;
}

function buildDemoSvgDataUrl(
  label: string,
  score: number,
  elbowOffsetPx: number,
  headTiltDeg: number
): string {
  const color = score >= 80 ? '#34d399' : score >= 55 ? '#f5cf65' : '#f87171';
  const tiltRad = (headTiltDeg * Math.PI) / 180;
  const eyeDy = Math.sin(tiltRad) * 14;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#101514"/>
        <stop offset="100%" stop-color="#0b2219"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#bg)"/>
    <line x1="20" y1="145" x2="300" y2="145" stroke="#1e6b4c" stroke-width="4"/>
    <line x1="65" y1="138" x2="255" y2="128" stroke="#e6b84c" stroke-width="3" stroke-linecap="round"/>
    <line x1="90" y1="62" x2="230" y2="62" stroke="#64748b" stroke-dasharray="4 4" stroke-width="1"/>
    <line x1="146" y1="${62 - eyeDy}" x2="174" y2="${62 + eyeDy}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="160" cy="62" r="18" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="0.7"/>
    <line x1="140" y1="90" x2="205" y2="90" stroke="#94a3b8" stroke-width="3"/>
    <line x1="205" y1="90" x2="${218 + elbowOffsetPx}" y2="108" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>
    <line x1="${218 + elbowOffsetPx}" y1="108" x2="225" y2="132" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="${218 + elbowOffsetPx}" cy="108" r="7" fill="none" stroke="#e6b84c" stroke-width="2"/>
    <text x="14" y="24" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="13" font-weight="700">${label}</text>
    <text x="306" y="24" text-anchor="end" fill="${color}" font-family="system-ui,sans-serif" font-size="13" font-weight="700">${score}/100</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createDemoSessions(): AnalysisSession[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const s1: AnalysisSession = {
    id: 'demo-session-1',
    date: new Date(now - 14 * day).toISOString(),
    label: 'Séance découverte (exemple)',
    overallScore: 62,
    isDemo: true,
    primaryFault: 'elbow_drift',
    recommendedDrillIds: ['drill-straight-line', 'drill-mandatory-pause'],
    metrics: {
      elbowStability: {
        key: 'elbow_drift',
        label: 'Stabilité du coude',
        score: 48,
        value: 18.4,
        unit: '%',
        displayValue: '18,4 %',
        targetLabel: '≤ 8 %',
        status: 'critical',
        summary: 'Écart latéral marqué du coude arrière pendant l’accélération.',
        advice: 'Travaillez l’exercice de la ligne droite pour verrouiller le pendule.',
      },
      headTilt: {
        key: 'head_tilt',
        label: 'Inclinaison de la tête',
        score: 72,
        value: 7.5,
        unit: '°',
        displayValue: '7,5°',
        targetLabel: '≤ 5°',
        status: 'warning',
        summary: 'Tête légèrement penchée vers le côté à l’adresse.',
        advice: 'Gardez la ligne des yeux horizontale lors de la descente.',
      },
      pauseTempo: {
        key: 'no_pause',
        label: 'Pause & tempo',
        score: 58,
        value: 0.38,
        unit: 's',
        displayValue: '0,38 s',
        targetLabel: '≥ 0,7 s',
        status: 'warning',
        summary: 'Transition trop rapide entre le dernier recul et la frappe.',
        advice: 'Ajoutez une pause complète d’une seconde avant de déclencher.',
      },
      finalStatue: {
        key: 'early_rise',
        label: 'Statue finale',
        score: 70,
        value: 0.92,
        unit: 's',
        displayValue: '0,92 s',
        targetLabel: '≥ 1,4 s',
        status: 'warning',
        summary: 'Relèvement un peu précoce juste après l’impact.',
        advice: 'Restez figé en bas jusqu’à entendre la bille tomber.',
      },
    },
    timestamps: {
      aimPauseSec: 2.1,
      strokeStartSec: 2.48,
      impactSec: 2.8,
      statueSec: 3.7,
      pauseDurationSec: 0.38,
      statueHoldSec: 0.92,
      videoDurationSec: 4.5,
    },
    keyframes: [
      {
        phase: 'aim_pause',
        label: 'Visée / Pause',
        timestampSec: 2.1,
        dataUrl: buildDemoSvgDataUrl('Visée / Pause', 62, 10, 7.5),
        approxKb: 1.5,
      },
      {
        phase: 'impact',
        label: 'Impact',
        timestampSec: 2.8,
        dataUrl: buildDemoSvgDataUrl('Impact', 62, 16, 8),
        approxKb: 1.5,
      },
      {
        phase: 'statue',
        label: 'Statue finale',
        timestampSec: 3.7,
        dataUrl: buildDemoSvgDataUrl('Statue finale', 62, 12, 10),
        approxKb: 1.5,
      },
    ],
  };

  const s2: AnalysisSession = {
    id: 'demo-session-2',
    date: new Date(now - 7 * day).toISOString(),
    label: 'Travail pendule (exemple)',
    overallScore: 74,
    isDemo: true,
    primaryFault: 'no_pause',
    recommendedDrillIds: ['drill-mandatory-pause', 'drill-straight-line'],
    metrics: {
      elbowStability: {
        key: 'elbow_drift',
        label: 'Stabilité du coude',
        score: 73,
        value: 11.2,
        unit: '%',
        displayValue: '11,2 %',
        targetLabel: '≤ 8 %',
        status: 'warning',
        summary: 'Nette amélioration : l’écart du coude diminue.',
        advice: 'Continuez l’exercice de la ligne droite pour descendre sous les 8 %.',
      },
      headTilt: {
        key: 'head_tilt',
        label: 'Inclinaison de la tête',
        score: 82,
        value: 4.2,
        unit: '°',
        displayValue: '4,2°',
        targetLabel: '≤ 5°',
        status: 'good',
        summary: 'Ligne des yeux stable et proche de l’horizontale.',
        advice: 'Bon alignement, conservez ce repère à la descente.',
      },
      pauseTempo: {
        key: 'no_pause',
        label: 'Pause & tempo',
        score: 64,
        value: 0.49,
        unit: 's',
        displayValue: '0,49 s',
        targetLabel: '≥ 0,7 s',
        status: 'warning',
        summary: 'Pause présente mais encore un peu courte.',
        advice: 'Comptez « mille-et-un » au point de recul avant de frapper.',
      },
      finalStatue: {
        key: 'early_rise',
        label: 'Statue finale',
        score: 78,
        value: 1.25,
        unit: 's',
        displayValue: '1,25 s',
        targetLabel: '≥ 1,4 s',
        status: 'warning',
        summary: 'Tenue correcte, proche de l’objectif des 1,5 à 2 secondes.',
        advice: 'Prolongez l’immobilité d’une demi-seconde après l’impact.',
      },
    },
    timestamps: {
      aimPauseSec: 2.0,
      strokeStartSec: 2.49,
      impactSec: 2.82,
      statueSec: 4.0,
      pauseDurationSec: 0.49,
      statueHoldSec: 1.25,
      videoDurationSec: 4.8,
    },
    keyframes: [
      {
        phase: 'aim_pause',
        label: 'Visée / Pause',
        timestampSec: 2.0,
        dataUrl: buildDemoSvgDataUrl('Visée / Pause', 74, 5, 4.2),
        approxKb: 1.5,
      },
      {
        phase: 'impact',
        label: 'Impact',
        timestampSec: 2.82,
        dataUrl: buildDemoSvgDataUrl('Impact', 74, 9, 4.5),
        approxKb: 1.5,
      },
      {
        phase: 'statue',
        label: 'Statue finale',
        timestampSec: 4.0,
        dataUrl: buildDemoSvgDataUrl('Statue finale', 74, 6, 5),
        approxKb: 1.5,
      },
    ],
  };

  const s3: AnalysisSession = {
    id: 'demo-session-3',
    date: new Date(now - 1 * day).toISOString(),
    label: 'Coup droit validé (exemple)',
    overallScore: 88,
    isDemo: true,
    primaryFault: null,
    recommendedDrillIds: ['drill-statue-2s'],
    metrics: {
      elbowStability: {
        key: 'elbow_drift',
        label: 'Stabilité du coude',
        score: 89,
        value: 6.1,
        unit: '%',
        displayValue: '6,1 %',
        targetLabel: '≤ 8 %',
        status: 'good',
        summary: 'Excellente stabilité : mouvement de pendule très propre.',
        advice: 'Maintenez ce relâchement sur les coups appuyés.',
      },
      headTilt: {
        key: 'head_tilt',
        label: 'Inclinaison de la tête',
        score: 91,
        value: 2.4,
        unit: '°',
        displayValue: '2,4°',
        targetLabel: '≤ 5°',
        status: 'good',
        summary: 'Tête parfaitement horizontale et centrée sur la visée.',
        advice: 'Alignement de référence acquis.',
      },
      pauseTempo: {
        key: 'no_pause',
        label: 'Pause & tempo',
        score: 86,
        value: 0.94,
        unit: 's',
        displayValue: '0,94 s',
        targetLabel: '≥ 0,7 s',
        status: 'good',
        summary: 'Pause nette proche de la seconde idéale avant l’accélération.',
        advice: 'Excellent tempo, continuez à l’appliquer en match.',
      },
      finalStatue: {
        key: 'early_rise',
        label: 'Statue finale',
        score: 85,
        value: 1.65,
        unit: 's',
        displayValue: '1,65 s',
        targetLabel: '≥ 1,4 s',
        status: 'good',
        summary: 'Très bonne immobilité finale après l’impact.',
        advice: 'Solide maîtrise post-impact.',
      },
    },
    timestamps: {
      aimPauseSec: 2.1,
      strokeStartSec: 3.04,
      impactSec: 3.35,
      statueSec: 4.85,
      pauseDurationSec: 0.94,
      statueHoldSec: 1.65,
      videoDurationSec: 5.2,
    },
    keyframes: [
      {
        phase: 'aim_pause',
        label: 'Visée / Pause',
        timestampSec: 2.1,
        dataUrl: buildDemoSvgDataUrl('Visée / Pause', 88, 1, 2.4),
        approxKb: 1.5,
      },
      {
        phase: 'impact',
        label: 'Impact',
        timestampSec: 3.35,
        dataUrl: buildDemoSvgDataUrl('Impact', 88, 2, 2.2),
        approxKb: 1.5,
      },
      {
        phase: 'statue',
        label: 'Statue finale',
        timestampSec: 4.85,
        dataUrl: buildDemoSvgDataUrl('Statue finale', 88, 1, 2.6),
        approxKb: 1.5,
      },
    ],
  };

  return [s3, s2, s1];
}
