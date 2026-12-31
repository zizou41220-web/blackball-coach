export type DominantEye = 'left' | 'right';
export type ShootingHand = 'left' | 'right';
export type PlayerGoal = 'arm_stability' | 'alignment' | 'aiming' | 'consistency';

export interface PlayerProfile {
  name: string;
  dominantEye: DominantEye;
  shootingHand: ShootingHand;
  goals: PlayerGoal[];
  onboardingCompleted: boolean;
  updatedAt: string;
}

export type CheckpointKey = FaultKey | 'aiming';
export type ValidationStatus = 'ok' | 'improve' | 'not_ok' | 'untested';

export interface CheckpointEvaluation {
  id: CheckpointKey;
  label: string;
  shortLabel: string;
  goal: PlayerGoal;
  isSelectedGoal: boolean;
  source: 'video' | 'aim_quiz';
  status: ValidationStatus;
  score: number | null;
  measuredDisplay: string;
  targetLabel: string;
  summary: string;
  lastCheckedAt: string | null;
}

export interface GeneratedDrill {
  id: string;
  checkpoint: CheckpointKey;
  goal: PlayerGoal;
  priority: 'high' | 'medium' | 'starter' | 'maintenance';
  badgeLabel: string;
  title: string;
  reason: string;
  level: 'Fondation' | 'Progression' | 'Match';
  durationMinutes: number;
  targetReps: string;
  setup: string;
  steps: string[];
  profileCue: string;
  validationCriteria: string;
  variantIndex: number;
}

export interface AimQuizStats {
  total: number;
  correct: number;
  currentStreak: number;
  bestStreak: number;
  recentResults: boolean[];
  updatedAt: string;
}

export type MetricStatus = 'good' | 'warning' | 'critical';
export type FaultKey = 'elbow_drift' | 'head_tilt' | 'no_pause' | 'early_rise';

export interface MetricResult {
  key: FaultKey;
  label: string;
  score: number; // 0-100
  value: number;
  unit: string;
  displayValue: string;
  targetLabel: string;
  status: MetricStatus;
  summary: string;
  advice: string;
}

export type KeyframePhase = 'aim_pause' | 'impact' | 'statue';

export interface KeyframeCapture {
  phase: KeyframePhase;
  label: string;
  timestampSec: number;
  dataUrl: string; // Lightweight compressed JPEG data URL
  approxKb: number;
}

export interface KeyTimestamps {
  aimPauseSec: number;
  impactSec: number;
  statueSec: number;
  strokeStartSec: number;
  pauseDurationSec: number;
  statueHoldSec: number;
  videoDurationSec: number;
}

export interface AnalysisSession {
  id: string;
  date: string; // ISO string
  label?: string;
  overallScore: number; // 0-100
  metrics: {
    elbowStability: MetricResult;
    headTilt: MetricResult;
    pauseTempo: MetricResult;
    finalStatue: MetricResult;
  };
  primaryFault: FaultKey | null;
  recommendedDrillIds: string[];
  timestamps: KeyTimestamps;
  keyframes: KeyframeCapture[];
  isDemo?: boolean;
  notes?: string;
}

export interface Landmark2D {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface PoseFrameSample {
  timestampSec: number;
  landmarks: Landmark2D[];
}

export type AimFraction = '1/1' | '3/4' | '1/2' | '1/4' | 'thin';
export type QuizFraction = '1/1' | '3/4' | '1/2' | '1/4';
export type PocketId = 'TL' | 'TC' | 'TR' | 'BL' | 'BC' | 'BR';
export type CushionId = 'top' | 'bottom' | 'left' | 'right';

export interface Point2D {
  x: number;
  y: number;
}

export interface PocketDefinition {
  id: PocketId;
  label: string;
  shortLabel: string;
  position: Point2D;
}

export interface AimSolution {
  pocket: PocketDefinition;
  ghostBall: Point2D;
  cutAngleDeg: number;
  overlapPercent: number; // 0..100
  fraction: AimFraction;
  fractionLabel: string;
  approxAngleLabel: string;
  cutSide: 'center' | 'left' | 'right';
  lateralOffsetRatio: number; // signed sin(theta), -1..+1
  isImpossible: boolean;
  impossibleReason?: string;
  visualCueText: string;
  objectToPocketDir: Point2D;
  cueToGhostDir: Point2D;
  isBankShot?: boolean;
  bankCushion?: CushionId;
  bankCushionLabel?: string;
  bankBouncePoint?: Point2D;
}

export interface Drill {
  id: string;
  title: string;
  shortTitle: string;
  fault: FaultKey;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  durationMinutes: number;
  setup: string;
  steps: string[];
  successCriteria: string;
  tipByProfile?: {
    leftEye: string;
    rightEye: string;
  };
}

export interface DrillProgressEntry {
  completions: number;
  lastPracticedAt: string;
}

export type DrillProgressMap = Record<string, DrillProgressEntry>;

export interface AppBackupData {
  version: 1 | 2;
  exportedAt: string;
  profile: PlayerProfile;
  sessions: AnalysisSession[];
  drillProgress: DrillProgressMap;
  aimQuizStats?: AimQuizStats;
}
