import type {
  AimFraction,
  AimSolution,
  CushionId,
  PocketDefinition,
  PocketId,
  Point2D,
  QuizFraction,
} from '@/types';

export const TABLE_WIDTH = 800;
export const TABLE_HEIGHT = 400;
export const RAIL_MARGIN = 26;

// Official Blackball (English pool) ball diameters
export const OBJECT_BALL_DIAMETER_MM = 50.8; // 2"
export const CUE_BALL_DIAMETER_MM = 47.6; // 1 7/8"
export const CUE_TO_OBJECT_RATIO = CUE_BALL_DIAMETER_MM / OBJECT_BALL_DIAMETER_MM;

export const OBJECT_BALL_RADIUS = 14;
export const CUE_BALL_RADIUS = Number((OBJECT_BALL_RADIUS * CUE_TO_OBJECT_RATIO).toFixed(3));
export const CONTACT_DISTANCE = OBJECT_BALL_RADIUS + CUE_BALL_RADIUS;
/** Backward-compatible alias for object ball radius */
export const BALL_RADIUS = OBJECT_BALL_RADIUS;

export const BLACK_SPOT: Point2D = { x: 632, y: 200 };
export const BAULK_X = 186;
export const DEFAULT_CUE_BALL: Point2D = { x: 245, y: 258 };
export const DEFAULT_OBJECT_BALL: Point2D = { ...BLACK_SPOT };
export const DEFAULT_POCKET: PocketId = 'TR';

export const POCKETS: PocketDefinition[] = [
  { id: 'TL', label: 'Haut gauche', shortLabel: 'HG', position: { x: RAIL_MARGIN, y: RAIL_MARGIN } },
  { id: 'TC', label: 'Milieu haut', shortLabel: 'MH', position: { x: TABLE_WIDTH / 2, y: RAIL_MARGIN - 4 } },
  { id: 'TR', label: 'Haut droit', shortLabel: 'HD', position: { x: TABLE_WIDTH - RAIL_MARGIN, y: RAIL_MARGIN } },
  { id: 'BL', label: 'Bas gauche', shortLabel: 'BG', position: { x: RAIL_MARGIN, y: TABLE_HEIGHT - RAIL_MARGIN } },
  { id: 'BC', label: 'Milieu bas', shortLabel: 'MB', position: { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - RAIL_MARGIN + 4 } },
  { id: 'BR', label: 'Bas droit', shortLabel: 'BD', position: { x: TABLE_WIDTH - RAIL_MARGIN, y: TABLE_HEIGHT - RAIL_MARGIN } },
];

export const FRACTION_META: Record<
  AimFraction,
  { label: string; approxAngle: string; shortDesc: string }
> = {
  '1/1': {
    label: 'Plein centre (1/1)',
    approxAngle: '~0°',
    shortDesc: 'Choc frontal droit',
  },
  '3/4': {
    label: '3/4 de bille',
    approxAngle: '~15°',
    shortDesc: 'Coupe légère',
  },
  '1/2': {
    label: '1/2 bille',
    approxAngle: '~31°',
    shortDesc: 'Coupe intermédiaire classique',
  },
  '1/4': {
    label: '1/4 de bille',
    approxAngle: '~50°',
    shortDesc: 'Coupe prononcée',
  },
  thin: {
    label: 'Finesse (< 1/4)',
    approxAngle: '> 60°',
    shortDesc: 'Effleurement très fin',
  },
};

export function getPocketById(id: PocketId): PocketDefinition {
  return POCKETS.find((p) => p.id === id) ?? POCKETS[2];
}

function normalize(v: Point2D): Point2D {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-6) return { x: 1, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

function dot(a: Point2D, b: Point2D): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Point2D, b: Point2D): number {
  return a.x * b.y - a.y * b.x;
}

// Adjusted for official Blackball ball sizes (cue 47.6 mm vs object 50.8 mm):
// 1/2 ball: asin(50.8 / 98.4) ≈ 31.1°, 1/4 ball: asin(0.75 * 50.8 / 49.2) ≈ 50.7°
export function angleToFraction(cutAngleDeg: number): AimFraction {
  if (cutAngleDeg <= 7.5) return '1/1';
  if (cutAngleDeg <= 23) return '3/4';
  if (cutAngleDeg <= 40.5) return '1/2';
  if (cutAngleDeg <= 60) return '1/4';
  return 'thin';
}

function buildVisualCueText(
  fraction: AimFraction,
  cutSide: 'center' | 'left' | 'right',
  isImpossible: boolean
): string {
  if (isImpossible) {
    return 'Coup trop fermé ou bille fantôme hors tapis : choisissez une autre poche ou déplacez la bille blanche.';
  }
  const sideWord = cutSide === 'right' ? 'droite' : 'gauche';
  switch (fraction) {
    case '1/1':
      return 'Le centre de ta blanche vise pile le centre de la bille cible (coup droit plein centre).';
    case '3/4':
      return `Le centre de ta blanche vise entre le centre et le bord ${sideWord} de la bille cible (recouvrement de 3/4).`;
    case '1/2':
      return `Le centre de ta blanche vise pile le bord extérieur ${sideWord} de la bille cible.`;
    case '1/4':
      return `Le bord intérieur de ta blanche frôle la zone médiane ${sideWord} : coupe fine à 1/4 de bille.`;
    case 'thin':
      return `Coupe très fine à ${sideWord} : les deux billes se chevauchent à peine, le contact se fait tout près du bord extérieur.`;
  }
}

export function computeAimSolution(
  cueBall: Point2D,
  objectBall: Point2D,
  pocketId: PocketId,
  objectRadius: number = OBJECT_BALL_RADIUS,
  cueRadius: number = CUE_BALL_RADIUS
): AimSolution {
  const pocket = getPocketById(pocketId);
  const contactDist = objectRadius + cueRadius;
  const objectToPocketDir = normalize({
    x: pocket.position.x - objectBall.x,
    y: pocket.position.y - objectBall.y,
  });

  const ghostBall: Point2D = {
    x: objectBall.x - objectToPocketDir.x * contactDist,
    y: objectBall.y - objectToPocketDir.y * contactDist,
  };

  const cueToGhostDir = normalize({
    x: ghostBall.x - cueBall.x,
    y: ghostBall.y - cueBall.y,
  });

  const cosTheta = Math.max(-1, Math.min(1, dot(cueToGhostDir, objectToPocketDir)));
  const cutAngleRad = Math.acos(cosTheta);
  const cutAngleDeg = (cutAngleRad * 180) / Math.PI;

  // Cross product determines which side of the object ball the player aims at.
  // In screen coordinates (+x right, +y down), cross(cueToGhost, cueToObject) > 0
  // means the object ball lies clockwise (right) of the cue aim line, so we aim LEFT of its center.
  const cueToObject = normalize({
    x: objectBall.x - cueBall.x,
    y: objectBall.y - cueBall.y,
  });
  const c = cross(cueToGhostDir, cueToObject);
  const absSin = Math.sin(cutAngleRad);
  const cutSide: 'center' | 'left' | 'right' =
    cutAngleDeg <= 3 ? 'center' : c >= 0 ? 'left' : 'right';

  // Signed lateral offset for first-person view: - = aim left of target center, + = aim right
  const lateralOffsetRatio =
    cutSide === 'center' ? 0 : cutSide === 'right' ? absSin : -absSin;

  const overlapPercent = Math.round(Math.max(0, Math.min(1, 1 - absSin)) * 100);
  const fraction = angleToFraction(cutAngleDeg);
  const meta = FRACTION_META[fraction];

  const ghostOutOfBounds =
    ghostBall.x < RAIL_MARGIN + cueRadius * 0.4 ||
    ghostBall.x > TABLE_WIDTH - RAIL_MARGIN - cueRadius * 0.4 ||
    ghostBall.y < RAIL_MARGIN + cueRadius * 0.4 ||
    ghostBall.y > TABLE_HEIGHT - RAIL_MARGIN - cueRadius * 0.4;

  const impossibleReason =
    cutAngleDeg > 80
      ? 'Angle supérieur à 80° (la bille cible bloque l’accès au point d’impact).'
      : ghostOutOfBounds
        ? 'La bille fantôme sort des limites du tapis.'
        : undefined;

  const isImpossible = Boolean(impossibleReason);
  const safeOverlapPercent =
    isImpossible || cutAngleDeg >= 90 ? 0 : overlapPercent;
  const safeLateralOffsetRatio =
    isImpossible || cutAngleDeg >= 90 ? 0 : lateralOffsetRatio;

  return {
    pocket,
    ghostBall,
    cutAngleDeg: Math.round(cutAngleDeg * 10) / 10,
    overlapPercent: safeOverlapPercent,
    fraction,
    fractionLabel: isImpossible ? 'Coup impossible' : meta.label,
    approxAngleLabel: isImpossible ? 'Impossible' : meta.approxAngle,
    cutSide: isImpossible ? 'center' : cutSide,
    lateralOffsetRatio: safeLateralOffsetRatio,
    isImpossible,
    impossibleReason,
    visualCueText: buildVisualCueText(fraction, cutSide, isImpossible),
    objectToPocketDir,
    cueToGhostDir,
  };
}

/**
 * Finds the playable pocket (!isImpossible) with the smallest cut angle
 * for the given cue and object ball positions.
 */
export function findBestPlayablePocket(
  cueBall: Point2D,
  objectBall: Point2D
): PocketDefinition | null {
  let bestPocket: PocketDefinition | null = null;
  let bestAngle = Infinity;

  for (const pocket of POCKETS) {
    const sol = computeAimSolution(cueBall, objectBall, pocket.id);
    if (!sol.isImpossible && sol.cutAngleDeg < bestAngle) {
      bestAngle = sol.cutAngleDeg;
      bestPocket = pocket;
    }
  }

  return bestPocket;
}

const CUSHION_LABELS: Record<CushionId, string> = {
  top: 'Bande haute',
  bottom: 'Bande basse',
  left: 'Bande gauche',
  right: 'Bande droite',
};

function pointToSegmentDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

/**
 * Computes the best single-cushion bank shot (doublé 1 bande) by mirroring
 * the target pocket across each of the 4 cushions.
 */
export function computeBankShotSolution(
  cueBall: Point2D,
  objectBall: Point2D,
  pocketId: PocketId,
  objectRadius: number = OBJECT_BALL_RADIUS,
  cueRadius: number = CUE_BALL_RADIUS
): AimSolution | null {
  const pocket = getPocketById(pocketId);
  const contactDist = objectRadius + cueRadius;

  const minRailX = RAIL_MARGIN + objectRadius;
  const maxRailX = TABLE_WIDTH - RAIL_MARGIN - objectRadius;
  const minRailY = RAIL_MARGIN + objectRadius;
  const maxRailY = TABLE_HEIGHT - RAIL_MARGIN - objectRadius;

  const cushions: {
    id: CushionId;
    axis: 'x' | 'y';
    coord: number;
  }[] = [
    { id: 'top', axis: 'y', coord: minRailY },
    { id: 'bottom', axis: 'y', coord: maxRailY },
    { id: 'left', axis: 'x', coord: minRailX },
    { id: 'right', axis: 'x', coord: maxRailX },
  ];

  let bestSolution: AimSolution | null = null;
  let bestScore = Infinity;

  for (const c of cushions) {
    // Mirror target pocket across the cushion rebound line
    const mirrored: Point2D =
      c.axis === 'x'
        ? { x: 2 * c.coord - pocket.position.x, y: pocket.position.y }
        : { x: pocket.position.x, y: 2 * c.coord - pocket.position.y };

    const denom =
      c.axis === 'x' ? mirrored.x - objectBall.x : mirrored.y - objectBall.y;
    if (Math.abs(denom) < 1e-4) continue;

    const t =
      c.axis === 'x'
        ? (c.coord - objectBall.x) / denom
        : (c.coord - objectBall.y) / denom;
    if (t <= 0 || t >= 1) continue;

    const bouncePoint: Point2D = {
      x: objectBall.x + t * (mirrored.x - objectBall.x),
      y: objectBall.y + t * (mirrored.y - objectBall.y),
    };

    // Ensure bounce lies on playable cushion away from corner and middle pocket jaws
    if (c.axis === 'x') {
      const clearOfCorners =
        bouncePoint.y >= RAIL_MARGIN + 34 && bouncePoint.y <= TABLE_HEIGHT - RAIL_MARGIN - 34;
      if (!clearOfCorners) continue;
    } else {
      const clearOfCorners =
        bouncePoint.x >= RAIL_MARGIN + 34 && bouncePoint.x <= TABLE_WIDTH - RAIL_MARGIN - 34;
      const clearOfMiddle = Math.abs(bouncePoint.x - TABLE_WIDTH / 2) >= 24;
      if (!clearOfCorners || !clearOfMiddle) continue;
    }

    const distToBounce = Math.hypot(bouncePoint.x - objectBall.x, bouncePoint.y - objectBall.y);
    const distFromBounceToPocket = Math.hypot(
      pocket.position.x - bouncePoint.x,
      pocket.position.y - bouncePoint.y
    );
    if (distToBounce < objectRadius * 2.2 || distFromBounceToPocket < objectRadius * 2.2) {
      continue;
    }

    const objectToBounceDir = normalize({
      x: bouncePoint.x - objectBall.x,
      y: bouncePoint.y - objectBall.y,
    });
    const ghostBall: Point2D = {
      x: objectBall.x - objectToBounceDir.x * contactDist,
      y: objectBall.y - objectToBounceDir.y * contactDist,
    };

    const ghostOutOfBounds =
      ghostBall.x < RAIL_MARGIN + cueRadius * 0.4 ||
      ghostBall.x > TABLE_WIDTH - RAIL_MARGIN - cueRadius * 0.4 ||
      ghostBall.y < RAIL_MARGIN + cueRadius * 0.4 ||
      ghostBall.y > TABLE_HEIGHT - RAIL_MARGIN - cueRadius * 0.4;
    if (ghostOutOfBounds) continue;

    const cueToGhostDir = normalize({
      x: ghostBall.x - cueBall.x,
      y: ghostBall.y - cueBall.y,
    });

    const cosTheta = Math.max(-1, Math.min(1, dot(cueToGhostDir, objectToBounceDir)));
    const cutAngleRad = Math.acos(cosTheta);
    const cutAngleDeg = (cutAngleRad * 180) / Math.PI;
    if (cutAngleDeg > 75) continue;

    const cueToObject = normalize({
      x: objectBall.x - cueBall.x,
      y: objectBall.y - cueBall.y,
    });
    const cr = cross(cueToGhostDir, cueToObject);
    const absSin = Math.sin(cutAngleRad);
    const cutSide: 'center' | 'left' | 'right' =
      cutAngleDeg <= 3 ? 'center' : cr >= 0 ? 'left' : 'right';
    const lateralOffsetRatio =
      cutSide === 'center' ? 0 : cutSide === 'right' ? absSin : -absSin;
    const overlapPercent = Math.round(Math.max(0, Math.min(1, 1 - absSin)) * 100);
    const fraction = angleToFraction(cutAngleDeg);
    const meta = FRACTION_META[fraction];
    const bankCushionLabel = CUSHION_LABELS[c.id];

    const returnBlocked =
      pointToSegmentDistance(cueBall, bouncePoint, pocket.position) <
      objectRadius + cueRadius;
    const candidateScore = cutAngleDeg + (returnBlocked ? 100 : 0);

    if (candidateScore < bestScore) {
      bestScore = candidateScore;
      const baseCueText = buildVisualCueText(fraction, cutSide, false);
      bestSolution = {
        pocket,
        ghostBall,
        cutAngleDeg: Math.round(cutAngleDeg * 10) / 10,
        overlapPercent,
        fraction,
        fractionLabel: meta.label,
        approxAngleLabel: meta.approxAngle,
        cutSide,
        lateralOffsetRatio,
        isImpossible: false,
        visualCueText: `Doublé (${bankCushionLabel}) — ${baseCueText}`,
        objectToPocketDir: objectToBounceDir,
        cueToGhostDir,
        isBankShot: true,
        bankCushion: c.id,
        bankCushionLabel,
        bankBouncePoint: bouncePoint,
      };
    }
  }

  return bestSolution;
}

export function clampBallPosition(
  pos: Point2D,
  otherBall: Point2D,
  movingRadius: number = CUE_BALL_RADIUS,
  otherRadius: number = OBJECT_BALL_RADIUS
): Point2D {
  const minX = RAIL_MARGIN + movingRadius;
  const maxX = TABLE_WIDTH - RAIL_MARGIN - movingRadius;
  const minY = RAIL_MARGIN + movingRadius;
  const maxY = TABLE_HEIGHT - RAIL_MARGIN - movingRadius;

  let x = Math.max(minX, Math.min(maxX, pos.x));
  let y = Math.max(minY, Math.min(maxY, pos.y));

  const dx = x - otherBall.x;
  const dy = y - otherBall.y;
  const dist = Math.hypot(dx, dy);
  const minDist = (movingRadius + otherRadius) * 1.04;

  if (dist < minDist) {
    const dir = dist > 1e-4 ? { x: dx / dist, y: dy / dist } : { x: -1, y: 0 };
    x = Math.max(minX, Math.min(maxX, otherBall.x + dir.x * minDist));
    y = Math.max(minY, Math.min(maxY, otherBall.y + dir.y * minDist));
  }

  return { x, y };
}

const QUIZ_ANGLE_RANGES: Record<QuizFraction, [number, number]> = {
  '1/1': [0, 4],
  '3/4': [12, 18],
  '1/2': [28, 34],
  '1/4': [46, 53],
};

export function generateQuizShot(
  targetFraction?: QuizFraction
): {
  cueBall: Point2D;
  objectBall: Point2D;
  pocketId: PocketId;
  fraction: QuizFraction;
  solution: AimSolution;
} {
  const fractions: QuizFraction[] = ['1/1', '3/4', '1/2', '1/4'];
  const chosenFraction =
    targetFraction ?? fractions[Math.floor(Math.random() * fractions.length)];
  const [minAngle, maxAngle] = QUIZ_ANGLE_RANGES[chosenFraction];
  const cornerPockets: PocketId[] = ['TR', 'BR', 'TL', 'BL'];

  for (let attempt = 0; attempt < 80; attempt++) {
    const pocketId = cornerPockets[Math.floor(Math.random() * cornerPockets.length)];
    const pocket = getPocketById(pocketId);

    // Place object ball comfortably inside the right or left half depending on pocket
    const objectBall: Point2D = {
      x: 190 + Math.random() * (TABLE_WIDTH - 380),
      y: 90 + Math.random() * (TABLE_HEIGHT - 180),
    };

    const distToPocket = Math.hypot(
      pocket.position.x - objectBall.x,
      pocket.position.y - objectBall.y
    );
    if (distToPocket < 120 || distToPocket > 440) continue;

    const opDir = normalize({
      x: pocket.position.x - objectBall.x,
      y: pocket.position.y - objectBall.y,
    });
    const ghostBall: Point2D = {
      x: objectBall.x - opDir.x * CONTACT_DISTANCE,
      y: objectBall.y - opDir.y * CONTACT_DISTANCE,
    };

    const angleDeg = minAngle + Math.random() * (maxAngle - minAngle);
    const sign = Math.random() < 0.5 ? 1 : -1;
    const rad = (angleDeg * Math.PI * sign) / 180;

    // Rotate -opDir by rad to obtain direction from ghostBall back to cueBall
    const baseBack = { x: -opDir.x, y: -opDir.y };
    const cueDir = {
      x: baseBack.x * Math.cos(rad) - baseBack.y * Math.sin(rad),
      y: baseBack.x * Math.sin(rad) + baseBack.y * Math.cos(rad),
    };

    const distance = 150 + Math.random() * 190;
    const cueBall: Point2D = {
      x: ghostBall.x + cueDir.x * distance,
      y: ghostBall.y + cueDir.y * distance,
    };

    const minX = RAIL_MARGIN + BALL_RADIUS * 2.2;
    const maxX = TABLE_WIDTH - RAIL_MARGIN - BALL_RADIUS * 2.2;
    const minY = RAIL_MARGIN + BALL_RADIUS * 2.2;
    const maxY = TABLE_HEIGHT - RAIL_MARGIN - BALL_RADIUS * 2.2;

    if (
      cueBall.x < minX ||
      cueBall.x > maxX ||
      cueBall.y < minY ||
      cueBall.y > maxY
    ) {
      continue;
    }
    if (Math.hypot(cueBall.x - objectBall.x, cueBall.y - objectBall.y) < BALL_RADIUS * 5) {
      continue;
    }

    const solution = computeAimSolution(cueBall, objectBall, pocketId);
    if (!solution.isImpossible && solution.fraction === chosenFraction) {
      return { cueBall, objectBall, pocketId, fraction: chosenFraction, solution };
    }
  }

  // Deterministic safe fallback for each fraction
  const fallbackMap: Record<QuizFraction, { cue: Point2D; obj: Point2D; pocket: PocketId }> = {
    '1/1': { cue: { x: 280, y: 200 }, obj: { x: 560, y: 200 }, pocket: 'TR' },
    '3/4': { cue: { x: 270, y: 255 }, obj: { x: 590, y: 180 }, pocket: 'TR' },
    '1/2': { cue: { x: 310, y: 290 }, obj: { x: 580, y: 150 }, pocket: 'TR' },
    '1/4': { cue: { x: 380, y: 315 }, obj: { x: 560, y: 120 }, pocket: 'TR' },
  };
  const fb = fallbackMap[chosenFraction];
  // Compute exact geometry around black spot so fallback is always spot-on
  const pocket = getPocketById('TR');
  const obj = { x: 560, y: 150 };
  const opDir = normalize({ x: pocket.position.x - obj.x, y: pocket.position.y - obj.y });
  const ghost = { x: obj.x - opDir.x * CONTACT_DISTANCE, y: obj.y - opDir.y * CONTACT_DISTANCE };
  const targetDeg = (minAngle + maxAngle) / 2;
  const rad = (targetDeg * Math.PI) / 180;
  const back = { x: -opDir.x, y: -opDir.y };
  const cueDir = {
    x: back.x * Math.cos(rad) - back.y * Math.sin(rad),
    y: back.x * Math.sin(rad) + back.y * Math.cos(rad),
  };
  const cue = { x: ghost.x + cueDir.x * 200, y: ghost.y + cueDir.y * 200 };
  const sol = computeAimSolution(cue, obj, 'TR');
  if (!sol.isImpossible && sol.fraction === chosenFraction) {
    return { cueBall: cue, objectBall: obj, pocketId: 'TR', fraction: chosenFraction, solution: sol };
  }
  return {
    cueBall: fb.cue,
    objectBall: fb.obj,
    pocketId: fb.pocket,
    fraction: chosenFraction,
    solution: computeAimSolution(fb.cue, fb.obj, fb.pocket),
  };
}
