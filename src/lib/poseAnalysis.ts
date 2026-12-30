import type {
  AnalysisSession,
  FaultKey,
  KeyframeCapture,
  KeyframePhase,
  KeyTimestamps,
  Landmark2D,
  MetricResult,
  MetricStatus,
  PlayerProfile,
  PoseFrameSample,
} from '@/types';
import { getDrillsForFault } from '@/data/drills';

// MediaPipe BlazePose landmark indices
export const POSE_INDEX = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
} as const;

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const CDN_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';

type PoseLandmarkerInstance = {
  detectForVideo(
    video: HTMLVideoElement,
    timestampMs: number
  ): { landmarks?: Landmark2D[][] };
  close(): void;
};

let cachedLandmarker: PoseLandmarkerInstance | null = null;
let monotonicTimestampMs = 0;

function nextMonotonicMs(rawMs: number): number {
  const candidate = Math.max(Math.round(rawMs), monotonicTimestampMs + 1);
  monotonicTimestampMs = candidate;
  return candidate;
}

export async function initPoseLandmarker(): Promise<PoseLandmarkerInstance> {
  if (cachedLandmarker) return cachedLandmarker;

  const vision = await import('@mediapipe/tasks-vision');
  const { FilesetResolver, PoseLandmarker } = vision;

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  let fileset;
  try {
    fileset = await FilesetResolver.forVisionTasks(`${basePath}/mediapipe/wasm`);
  } catch {
    fileset = await FilesetResolver.forVisionTasks(CDN_WASM_URL);
  }

  let landmarker: PoseLandmarkerInstance;
  try {
    landmarker = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch {
    landmarker = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }

  cachedLandmarker = landmarker;
  return landmarker;
}

function seekVideo(video: HTMLVideoElement, targetTimeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(video.duration || 0, targetTimeSec));
    if (Math.abs(video.currentTime - clamped) < 0.008 && video.readyState >= 2) {
      resolve();
      return;
    }

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    const onSeeked = () => finish();
    const timer = window.setTimeout(finish, 900);

    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = clamped;
  });
}

export async function extractPoseTimeline(
  video: HTMLVideoElement,
  landmarker: PoseLandmarkerInstance,
  onProgress?: (ratio: number, statusLabel: string) => void
): Promise<PoseFrameSample[]> {
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0.1) {
    throw new Error('Durée vidéo invalide ou illisible.');
  }

  const maxSamples = 240;
  const targetFps = 15;
  const stepSec = Math.max(1 / targetFps, duration / maxSamples);
  const totalSteps = Math.max(1, Math.floor(duration / stepSec));

  const samples: PoseFrameSample[] = [];
  const wasPaused = video.paused;
  const prevTime = video.currentTime;
  video.pause();

  for (let i = 0; i <= totalSteps; i++) {
    const t = Math.min(duration - 0.02, i * stepSec);
    if (t < 0) continue;
    await seekVideo(video, t);

    try {
      const result = landmarker.detectForVideo(video, nextMonotonicMs(t * 1000));
      if (result.landmarks && result.landmarks.length > 0) {
        samples.push({
          timestampSec: t,
          landmarks: result.landmarks[0].map((lm) => ({
            x: lm.x,
            y: lm.y,
            z: lm.z,
            visibility: lm.visibility,
          })),
        });
      }
    } catch {
      // Ignore single-frame detection glitch and continue
    }

    onProgress?.(
      Math.min(0.92, (i + 1) / (totalSteps + 1)),
      `Analyse image par image… ${Math.round(((i + 1) / (totalSteps + 1)) * 100)} %`
    );
  }

  await seekVideo(video, prevTime);
  if (!wasPaused) {
    void video.play().catch(() => undefined);
  }

  return samples;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clamp(Math.floor(p * (sorted.length - 1)), 0, sorted.length - 1);
  return sorted[idx];
}

function smoothSeries(points: { x: number; y: number }[]): { x: number; y: number }[] {
  return points.map((_, i) => {
    const start = Math.max(0, i - 1);
    const end = Math.min(points.length - 1, i + 1);
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (let j = start; j <= end; j++) {
      sx += points[j].x;
      sy += points[j].y;
      count += 1;
    }
    return { x: sx / count, y: sy / count };
  });
}

function statusFromScore(score: number): MetricStatus {
  if (score >= 80) return 'good';
  if (score >= 55) return 'warning';
  return 'critical';
}

function formatFrenchNumber(value: number, decimals = 1): string {
  return value.toFixed(decimals).replace('.', ',');
}

function computeEyeTiltDeg(landmarks: Landmark2D[]): number {
  const leftEye = landmarks[POSE_INDEX.LEFT_EYE];
  const rightEye = landmarks[POSE_INDEX.RIGHT_EYE];
  if (!leftEye || !rightEye) return 0;
  const dx = leftEye.x - rightEye.x;
  const dy = leftEye.y - rightEye.y;
  if (Math.hypot(dx, dy) < 1e-4) return 0;
  // Normalize angle to [0, 90] degrees relative to horizontal line
  const rawDeg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
  return Math.min(rawDeg, Math.abs(180 - rawDeg));
}

function getArmIndices(shootingHand: PlayerProfile['shootingHand']) {
  if (shootingHand === 'left') {
    return {
      shoulder: POSE_INDEX.LEFT_SHOULDER,
      elbow: POSE_INDEX.LEFT_ELBOW,
      wrist: POSE_INDEX.LEFT_WRIST,
      bridgeShoulder: POSE_INDEX.RIGHT_SHOULDER,
      bridgeElbow: POSE_INDEX.RIGHT_ELBOW,
      bridgeWrist: POSE_INDEX.RIGHT_WRIST,
    };
  }
  return {
    shoulder: POSE_INDEX.RIGHT_SHOULDER,
    elbow: POSE_INDEX.RIGHT_ELBOW,
    wrist: POSE_INDEX.RIGHT_WRIST,
    bridgeShoulder: POSE_INDEX.LEFT_SHOULDER,
    bridgeElbow: POSE_INDEX.LEFT_ELBOW,
    bridgeWrist: POSE_INDEX.LEFT_WRIST,
  };
}

export function analyzePoseSequence(
  samples: PoseFrameSample[],
  profile: PlayerProfile,
  videoDurationSec: number
): AnalysisSession {
  if (samples.length < 6) {
    throw new Error(
      'Pas assez de postures détectées dans la vidéo. Assurez-vous que le haut du corps (tête, épaules, coude et poignet arrière) est bien visible.'
    );
  }

  const arm = getArmIndices(profile.shootingHand);
  const times = samples.map((s) => s.timestampSec);

  const rawWrist = samples.map((s) => ({
    x: s.landmarks[arm.wrist]?.x ?? 0.5,
    y: s.landmarks[arm.wrist]?.y ?? 0.5,
  }));
  const rawElbow = samples.map((s) => ({
    x: s.landmarks[arm.elbow]?.x ?? 0.5,
    y: s.landmarks[arm.elbow]?.y ?? 0.5,
  }));
  const rawNose = samples.map((s) => ({
    x: s.landmarks[POSE_INDEX.NOSE]?.x ?? 0.5,
    y: s.landmarks[POSE_INDEX.NOSE]?.y ?? 0.5,
  }));
  const eyeTilts = samples.map((s) => computeEyeTiltDeg(s.landmarks));

  const wrist = smoothSeries(rawWrist);
  const elbow = smoothSeries(rawElbow);
  const nose = smoothSeries(rawNose);

  const spans = samples
    .map((s) => {
      const ls = s.landmarks[POSE_INDEX.LEFT_SHOULDER];
      const rs = s.landmarks[POSE_INDEX.RIGHT_SHOULDER];
      if (!ls || !rs) return 0;
      return Math.hypot(ls.x - rs.x, ls.y - rs.y);
    })
    .filter((d) => d > 0.03);
  const shoulderSpan = spans.length > 0 ? median(spans) : 0.18;

  // Wrist speed in shoulderSpans / second
  const wristSpeed: number[] = [0];
  for (let i = 1; i < samples.length; i++) {
    const dt = Math.max(0.016, times[i] - times[i - 1]);
    const d = Math.hypot(wrist[i].x - wrist[i - 1].x, wrist[i].y - wrist[i - 1].y);
    wristSpeed.push(d / shoulderSpan / dt);
  }

  // Smooth speed slightly to avoid single-frame jitter spikes
  const smoothSpeed = wristSpeed.map((_, i) => {
    const a = wristSpeed[Math.max(0, i - 1)];
    const b = wristSpeed[i];
    const c = wristSpeed[Math.min(wristSpeed.length - 1, i + 1)];
    return (a + b + c) / 3;
  });

  // 1. Detect impact index (peak wrist speed excluding extreme first/last frame)
  const searchStart = Math.min(2, samples.length - 1);
  const searchEnd = Math.max(searchStart, samples.length - 2);
  let impactIdx = searchStart;
  let maxSpeed = -1;
  for (let i = searchStart; i <= searchEnd; i++) {
    if (smoothSpeed[i] > maxSpeed) {
      maxSpeed = smoothSpeed[i];
      impactIdx = i;
    }
  }
  const impactSec = times[impactIdx];

  // 2. Detect final acceleration start & pause plateau before impact
  const pauseSpeedThreshold = Math.max(0.28, maxSpeed * 0.22);
  let strokeStartIdx = Math.max(0, impactIdx - 1);
  while (strokeStartIdx > 0 && smoothSpeed[strokeStartIdx] >= pauseSpeedThreshold) {
    strokeStartIdx -= 1;
  }

  // Search backward from strokeStartIdx up to 2.5s for contiguous low-speed pause
  let pauseStartIdx = strokeStartIdx;
  const maxPauseWindowStart = Math.max(0, impactSec - 2.5);
  for (let i = strokeStartIdx; i >= 0; i--) {
    if (times[i] < maxPauseWindowStart) break;
    if (smoothSpeed[i] < pauseSpeedThreshold) {
      pauseStartIdx = i;
    } else if (strokeStartIdx - i >= 2) {
      break;
    }
  }

  const strokeStartSec = times[strokeStartIdx];
  const pauseDurationSec = Math.max(0, strokeStartSec - times[pauseStartIdx]);
  const aimPauseIdx = Math.round((pauseStartIdx + strokeStartIdx) / 2);
  const aimPauseSec = times[aimPauseIdx];

  // 3. Metric 1: Rear elbow stability (% of shoulderSpan)
  // Focus on final feathering, pause, stroke acceleration, and short follow-through
  // so a brief "coup de piston" during the stroke is never washed out by a long quiet pause.
  const elbowWindowStart = Math.max(impactSec - 2.0, strokeStartSec - 0.6);
  const elbowWindowEnd = impactSec + 0.3;
  const elbowWindowPts = elbow.filter(
    (_, i) => times[i] >= elbowWindowStart && times[i] <= elbowWindowEnd
  );
  const activeElbowPts = elbowWindowPts.length >= 3 ? elbowWindowPts : elbow;
  const medEx = median(activeElbowPts.map((p) => p.x));
  const medEy = median(activeElbowPts.map((p) => p.y));
  const elbowDevsPct = activeElbowPts.map(
    (p) => (Math.hypot(p.x - medEx, p.y - medEy) / shoulderSpan) * 100
  );
  // Use the peak of the already 3-frame-smoothed trajectory during the stroke
  // combined with the 95th percentile of the full window for noise resilience.
  const strokePts = elbow.filter(
    (_, i) => times[i] >= strokeStartSec - 0.05 && times[i] <= impactSec + 0.25
  );
  const strokePeakPct =
    strokePts.length > 0
      ? Math.max(
          ...strokePts.map((p) => (Math.hypot(p.x - medEx, p.y - medEy) / shoulderSpan) * 100)
        )
      : 0;
  const elbowDevPct = Math.max(percentile(elbowDevsPct, 0.95), strokePeakPct);

  let elbowScore: number;
  if (elbowDevPct <= 8) {
    elbowScore = Math.round(100 - (elbowDevPct / 8) * 18); // 82..100
  } else if (elbowDevPct <= 16) {
    elbowScore = Math.round(80 - ((elbowDevPct - 8) / 8) * 25); // 55..80
  } else {
    elbowScore = Math.round(clamp(54 - ((elbowDevPct - 16) / 14) * 44, 10, 54));
  }
  const elbowStatus = statusFromScore(elbowScore);

  // 4. Metric 2: Head tilt during aiming/pause phase (degrees)
  const aimStartSec = Math.max(0, aimPauseSec - 0.8);
  const aimTilts = eyeTilts.filter(
    (_, i) => times[i] >= aimStartSec && times[i] <= strokeStartSec + 0.1
  );
  const headTiltDeg =
    aimTilts.length > 0 ? median(aimTilts) : median(eyeTilts.slice(0, impactIdx + 1));

  let headScore: number;
  if (headTiltDeg <= 5) {
    headScore = Math.round(100 - (headTiltDeg / 5) * 18); // 82..100
  } else if (headTiltDeg <= 11) {
    headScore = Math.round(80 - ((headTiltDeg - 5) / 6) * 25); // 55..80
  } else {
    headScore = Math.round(clamp(54 - ((headTiltDeg - 11) / 12) * 44, 10, 54));
  }
  const headStatus = statusFromScore(headScore);
  const eyeLabel = profile.dominantEye === 'left' ? 'gauche' : 'droit';

  // 5. Metric 3: Pause & tempo score
  let pauseScore: number;
  if (pauseDurationSec >= 0.7) {
    const bonus = Math.min(1, (pauseDurationSec - 0.7) / 0.45);
    pauseScore = Math.round(82 + bonus * 18); // 82..100
  } else if (pauseDurationSec >= 0.35) {
    pauseScore = Math.round(55 + ((pauseDurationSec - 0.35) / 0.35) * 25); // 55..80
  } else {
    pauseScore = Math.round(clamp(18 + (pauseDurationSec / 0.35) * 36, 15, 54));
  }
  const pauseStatus = statusFromScore(pauseScore);

  // 6. Metric 4: Final statue (head + wrist stillness after impact)
  const postAvailableSec = Math.max(0, (videoDurationSec || times[times.length - 1]) - impactSec);
  const settleIdx = samples.findIndex((_, i) => times[i] >= impactSec + 0.25);
  let statueHoldSec = 0;
  let statueIdx = Math.min(samples.length - 1, impactIdx + 1);
  if (settleIdx !== -1) {
    const refNose = nose[settleIdx];
    const refWrist = wrist[settleIdx];
    const maxHoldEnd = impactSec + 2.0;
    let lastStillIdx = settleIdx;

    for (let i = settleIdx; i < samples.length; i++) {
      if (times[i] > maxHoldEnd) break;
      const headMove =
        Math.hypot(nose[i].x - refNose.x, nose[i].y - refNose.y) / shoulderSpan;
      const wristMove =
        Math.hypot(wrist[i].x - refWrist.x, wrist[i].y - refWrist.y) / shoulderSpan;
      if (headMove < 0.1 && wristMove < 0.12) {
        lastStillIdx = i;
      } else {
        break;
      }
    }
    statueHoldSec = Math.max(0, times[lastStillIdx] - times[settleIdx]);
    // Include the initial follow-through frame if completely still
    if (lastStillIdx === samples.length - 1 && postAvailableSec > 0.25) {
      statueHoldSec = Math.max(statueHoldSec, Math.min(2.0, postAvailableSec - 0.15));
    }
    statueIdx = Math.min(
      samples.length - 1,
      Math.max(settleIdx, Math.round((settleIdx + lastStillIdx) / 2))
    );
  }
  const statueSec = times[statueIdx];

  let statueScore: number;
  if (statueHoldSec >= 1.4) {
    statueScore = Math.round(82 + Math.min(1, (statueHoldSec - 1.4) / 0.5) * 18);
  } else if (statueHoldSec >= 0.7) {
    statueScore = Math.round(55 + ((statueHoldSec - 0.7) / 0.7) * 25);
  } else {
    statueScore = Math.round(clamp(18 + (statueHoldSec / 0.7) * 36, 15, 54));
  }
  const statueStatus = statusFromScore(statueScore);

  const statueTruncatedNote =
    postAvailableSec < 1.2
      ? ' (la vidéo s’arrête tôt après l’impact : filmez ~2 secondes de plus).'
      : '.';

  const metrics: AnalysisSession['metrics'] = {
    elbowStability: {
      key: 'elbow_drift',
      label: 'Stabilité du coude',
      score: elbowScore,
      value: Math.round(elbowDevPct * 10) / 10,
      unit: '%',
      displayValue: `${formatFrenchNumber(elbowDevPct, 1)} %`,
      targetLabel: '≤ 8 %',
      status: elbowStatus,
      summary:
        elbowStatus === 'good'
          ? 'Mouvement de pendule très propre : le coude arrière reste verrouillé.'
          : elbowStatus === 'warning'
            ? 'Légère dérive du coude arrière pendant le limage ou la traversée.'
            : 'Le coude s’écarte nettement (coup de piston) et dévie l’axe de frappe.',
      advice:
        elbowStatus === 'good'
          ? 'Conservez ce relâchement de l’épaule sur les coups puissants.'
          : 'Exécutez l’exercice de la ligne droite pour que la blanche revienne sur le procédé.',
    },
    headTilt: {
      key: 'head_tilt',
      label: 'Inclinaison de la tête',
      score: headScore,
      value: Math.round(headTiltDeg * 10) / 10,
      unit: '°',
      displayValue: `${formatFrenchNumber(headTiltDeg, 1)}°`,
      targetLabel: '≤ 5°',
      status: headStatus,
      summary:
        headStatus === 'good'
          ? `Ligne des yeux bien horizontale pendant la visée (œil directeur ${eyeLabel}).`
          : headStatus === 'warning'
            ? `Tête légèrement inclinée, ce qui peut décaler votre repère sous l’œil directeur ${eyeLabel}.`
            : `Tête nettement penchée : votre vision binoculaire fausse l’axe de la queue.`,
      advice:
        headStatus === 'good'
          ? 'Repère de tête fiable, continuez à descendre menton parallèle au tapis.'
          : `Adoptez la routine debout → descente lente → menton décalé sous l’œil ${eyeLabel}.`,
    },
    pauseTempo: {
      key: 'no_pause',
      label: 'Pause & tempo',
      score: pauseScore,
      value: Math.round(pauseDurationSec * 100) / 100,
      unit: 's',
      displayValue: `${formatFrenchNumber(pauseDurationSec, 2)} s`,
      targetLabel: '≥ 0,7 s',
      status: pauseStatus,
      summary:
        pauseStatus === 'good'
          ? 'Pause nette détectée avant l’accélération finale vers la bille blanche.'
          : pauseStatus === 'warning'
            ? 'Pause présente mais un peu courte pour stabiliser totalement le limage.'
            : 'Absence de vraie pause : la transition recul → frappe est précipitée.',
      advice:
        pauseStatus === 'good'
          ? 'Tempo posé et régulier, excellent contrôle de la transition.'
          : 'Travaillez la routine 2 limages lents + arrêt net d’une seconde complète.',
    },
    finalStatue: {
      key: 'early_rise',
      label: 'Statue finale',
      score: statueScore,
      value: Math.round(statueHoldSec * 100) / 100,
      unit: 's',
      displayValue: `${formatFrenchNumber(statueHoldSec, 2)} s`,
      targetLabel: '≥ 1,4 s',
      status: statueStatus,
      summary:
        statueStatus === 'good'
          ? `Immobilité finale solide après l’impact${statueTruncatedNote}`
          : statueStatus === 'warning'
            ? `Tenue correcte mais un peu brève${statueTruncatedNote}`
            : `Relèvement trop rapide de la tête ou du bras après la frappe${statueTruncatedNote}`,
      advice:
        statueStatus === 'good'
          ? 'Excellente finition : gardez cette habitude même sous pression.'
          : 'Pratiquez la « statue de 2 secondes » en restant figé jusqu’au bruit de la poche.',
    },
  };

  // Weighted overall score: 30% elbow, 20% head, 25% pause, 25% statue
  const overallScore = Math.round(
    elbowScore * 0.3 + headScore * 0.2 + pauseScore * 0.25 + statueScore * 0.25
  );

  // Identify primary fault (lowest metric below 80)
  const metricList: MetricResult[] = [
    metrics.elbowStability,
    metrics.headTilt,
    metrics.pauseTempo,
    metrics.finalStatue,
  ].sort((a, b) => a.score - b.score);

  const primaryFault: FaultKey | null =
    metricList[0].score < 80 ? metricList[0].key : null;

  const recommendedSet = new Set<string>();
  for (const m of metricList) {
    if (m.score < 80) {
      for (const drill of getDrillsForFault(m.key)) {
        recommendedSet.add(drill.id);
      }
    }
  }
  if (recommendedSet.size === 0) {
    recommendedSet.add('drill-statue-2s');
    recommendedSet.add('drill-straight-line');
  }

  const timestamps: KeyTimestamps = {
    aimPauseSec,
    strokeStartSec,
    impactSec,
    statueSec,
    pauseDurationSec: Math.round(pauseDurationSec * 100) / 100,
    statueHoldSec: Math.round(statueHoldSec * 100) / 100,
    videoDurationSec: Math.round((videoDurationSec || times[times.length - 1]) * 100) / 100,
  };

  return {
    id: `session-${Date.now()}`,
    date: new Date().toISOString(),
    overallScore,
    metrics,
    primaryFault,
    recommendedDrillIds: Array.from(recommendedSet).slice(0, 3),
    timestamps,
    keyframes: [],
  };
}

export interface OverlayDrawOptions {
  showSkeleton: boolean;
  showGuides: boolean;
  phaseLabel?: string;
}

export function drawPoseOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sample: PoseFrameSample | null,
  profile: PlayerProfile,
  options: OverlayDrawOptions
): void {
  ctx.clearRect(0, 0, width, height);
  if (!sample) return;

  const lm = sample.landmarks;
  const pt = (idx: number) => {
    const p = lm[idx];
    if (!p) return null;
    return { x: p.x * width, y: p.y * height };
  };

  const arm = getArmIndices(profile.shootingHand);
  const leftEye = pt(POSE_INDEX.LEFT_EYE);
  const rightEye = pt(POSE_INDEX.RIGHT_EYE);
  const nose = pt(POSE_INDEX.NOSE);
  const lShoulder = pt(POSE_INDEX.LEFT_SHOULDER);
  const rShoulder = pt(POSE_INDEX.RIGHT_SHOULDER);
  const sElbow = pt(arm.elbow);
  const sWrist = pt(arm.wrist);
  const sShoulder = pt(arm.shoulder);
  const bElbow = pt(arm.bridgeElbow);
  const bWrist = pt(arm.bridgeWrist);
  const bShoulder = pt(arm.bridgeShoulder);

  const eyeTilt = computeEyeTiltDeg(lm);
  const eyeColor = eyeTilt <= 5 ? '#34d399' : eyeTilt <= 11 ? '#f5cf65' : '#f87171';

  const drawSegment = (
    a: { x: number; y: number } | null,
    b: { x: number; y: number } | null,
    color: string,
    lineWidth: number
  ) => {
    if (!a || !b) return;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  const drawJoint = (
    p: { x: number; y: number } | null,
    radius: number,
    fill: string,
    stroke = '#090c0b'
  ) => {
    if (!p) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  if (options.showGuides && leftEye && rightEye) {
    // Horizontal eye reference line
    const midY = (leftEye.y + rightEye.y) / 2;
    const midX = (leftEye.x + rightEye.x) / 2;
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(midX - width * 0.14, midY);
    ctx.lineTo(midX + width * 0.14, midY);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Dominant eye vertical plumb line
    const domEye = profile.dominantEye === 'left' ? leftEye : rightEye;
    ctx.beginPath();
    ctx.moveTo(domEye.x, domEye.y - 20);
    ctx.lineTo(domEye.x, Math.min(height, domEye.y + height * 0.35));
    ctx.strokeStyle = 'rgba(230, 184, 76, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Eye tilt badge
    ctx.save();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(9, 12, 11, 0.72)';
    ctx.fillRect(midX - 32, midY - 34, 64, 18);
    ctx.fillStyle = eyeColor;
    ctx.textAlign = 'center';
    ctx.fillText(`${formatFrenchNumber(eyeTilt, 1)}°`, midX, midY - 21);
    ctx.restore();
  }

  if (options.showGuides && sElbow) {
    // Stability target ring on rear elbow
    ctx.beginPath();
    ctx.arc(sElbow.x, sElbow.y, 18, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230, 184, 76, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Vertical pendulum reference line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sElbow.x, sElbow.y - 26);
    ctx.lineTo(sElbow.x, Math.min(height, sElbow.y + 72));
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  if (options.showSkeleton) {
    // Bridge arm (subtle slate)
    drawSegment(bShoulder, bElbow, 'rgba(148, 163, 184, 0.55)', 3);
    drawSegment(bElbow, bWrist, 'rgba(148, 163, 184, 0.55)', 3);

    // Shoulder line
    drawSegment(lShoulder, rShoulder, 'rgba(52, 211, 153, 0.75)', 3.5);

    // Eye line colored by tilt
    drawSegment(leftEye, rightEye, eyeColor, 3);

    // Shooting arm highlighted in gold
    drawSegment(sShoulder, sElbow, '#e6b84c', 4.5);
    drawSegment(sElbow, sWrist, '#f5cf65', 4.5);

    // Joints
    drawJoint(lShoulder, 5, '#34d399');
    drawJoint(rShoulder, 5, '#34d399');
    drawJoint(bElbow, 4, '#94a3b8');
    drawJoint(bWrist, 4, '#94a3b8');
    drawJoint(sElbow, 6.5, '#f5cf65');
    drawJoint(sWrist, 6, '#e6b84c');
    drawJoint(leftEye, 4, profile.dominantEye === 'left' ? '#e6b84c' : '#f8fafc');
    drawJoint(rightEye, 4, profile.dominantEye === 'right' ? '#e6b84c' : '#f8fafc');
    drawJoint(nose, 3.5, '#f8fafc');
  }

  if (options.phaseLabel) {
    ctx.save();
    ctx.font = '700 12px system-ui, sans-serif';
    const textW = ctx.measureText(options.phaseLabel).width;
    ctx.fillStyle = 'rgba(9, 12, 11, 0.78)';
    ctx.fillRect(10, 10, textW + 20, 26);
    ctx.strokeStyle = 'rgba(230, 184, 76, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, textW + 20, 26);
    ctx.fillStyle = '#f5cf65';
    ctx.fillText(options.phaseLabel, 20, 27);
    ctx.restore();
  }
}

export function findNearestPoseSample(
  samples: PoseFrameSample[],
  timeSec: number
): PoseFrameSample | null {
  if (samples.length === 0) return null;
  let best = samples[0];
  let bestDiff = Math.abs(samples[0].timestampSec - timeSec);
  for (let i = 1; i < samples.length; i++) {
    const diff = Math.abs(samples[i].timestampSec - timeSec);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = samples[i];
    }
  }
  return best;
}

export async function captureAnnotatedKeyframes(
  video: HTMLVideoElement,
  samples: PoseFrameSample[],
  timestamps: KeyTimestamps,
  profile: PlayerProfile
): Promise<KeyframeCapture[]> {
  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 360;
  const outW = Math.min(480, srcW);
  const outH = Math.round((srcH / srcW) * outW);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const targets: { phase: KeyframePhase; label: string; timeSec: number }[] = [
    { phase: 'aim_pause', label: 'Visée / Pause', timeSec: timestamps.aimPauseSec },
    { phase: 'impact', label: 'Impact', timeSec: timestamps.impactSec },
    { phase: 'statue', label: 'Statue finale', timeSec: timestamps.statueSec },
  ];

  const prevTime = video.currentTime;
  const captures: KeyframeCapture[] = [];

  for (const target of targets) {
    await seekVideo(video, target.timeSec);
    ctx.clearRect(0, 0, outW, outH);
    ctx.drawImage(video, 0, 0, outW, outH);
    const sample = findNearestPoseSample(samples, target.timeSec);
    drawPoseOverlay(ctx, outW, outH, sample, profile, {
      showSkeleton: true,
      showGuides: true,
      phaseLabel: target.label,
    });
    const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    const approxKb = Math.round(((dataUrl.length * 0.75) / 1024) * 10) / 10;
    captures.push({
      phase: target.phase,
      label: target.label,
      timestampSec: Math.round(target.timeSec * 100) / 100,
      dataUrl,
      approxKb,
    });
  }

  await seekVideo(video, prevTime);
  return captures;
}
