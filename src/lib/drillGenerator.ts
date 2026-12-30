import type {
  AimQuizStats,
  AnalysisSession,
  CheckpointEvaluation,
  CheckpointKey,
  GeneratedDrill,
  MetricResult,
  PlayerGoal,
  PlayerProfile,
  ValidationStatus,
} from '@/types';

export const ALL_GOALS: PlayerGoal[] = [
  'arm_stability',
  'alignment',
  'aiming',
  'consistency',
];

function videoStatus(metric: MetricResult | undefined): ValidationStatus {
  if (!metric) return 'untested';
  if (metric.score >= 80) return 'ok';
  if (metric.score >= 55) return 'improve';
  return 'not_ok';
}

function aimQuizEvaluation(
  isSelectedGoal: boolean,
  aimStats?: AimQuizStats
): CheckpointEvaluation {
  const recent = aimStats?.recentResults ?? [];
  const totalRecent = recent.length;
  if (totalRecent < 4) {
    return {
      id: 'aiming',
      label: 'Visée (fractions de bille)',
      shortLabel: 'Visée 2D',
      goal: 'aiming',
      isSelectedGoal,
      source: 'aim_quiz',
      status: 'untested',
      score: null,
      measuredDisplay: totalRecent > 0 ? `${totalRecent}/4 rép.` : 'Non testé',
      targetLabel: '≥ 75 % (4 rép. min.)',
      summary:
        totalRecent === 0
          ? 'Répondez à au moins 4 questions du Quiz Visée 2D pour valider cet objectif.'
          : `Encore ${4 - totalRecent} question(s) de Quiz pour établir votre niveau de visée.`,
      lastCheckedAt: aimStats?.updatedAt ?? null,
    };
  }

  const hits = recent.filter(Boolean).length;
  const pct = Math.round((hits / totalRecent) * 100);
  const status: ValidationStatus = pct >= 75 ? 'ok' : pct >= 50 ? 'improve' : 'not_ok';

  return {
    id: 'aiming',
    label: 'Visée (fractions de bille)',
    shortLabel: 'Visée 2D',
    goal: 'aiming',
    isSelectedGoal,
    source: 'aim_quiz',
    status,
    score: pct,
    measuredDisplay: `${pct} %`,
    targetLabel: '≥ 75 %',
    summary:
      status === 'ok'
        ? `Excellente lecture des angles : ${hits}/${totalRecent} bonnes réponses récentes.`
        : status === 'improve'
          ? `Reconnaissance en progrès (${hits}/${totalRecent}) : consolidez les coupes à 1/2 et 1/4.`
          : `Lecture des fractions à retravailler (${hits}/${totalRecent} récentes).`,
    lastCheckedAt: aimStats?.updatedAt ?? null,
  };
}

export function evaluateCheckpoints(
  profile: PlayerProfile,
  sessions: AnalysisSession[],
  aimStats?: AimQuizStats
): CheckpointEvaluation[] {
  const latest = sessions[0] ?? null;
  const selected = new Set<PlayerGoal>(profile.goals ?? []);

  const elbow = latest?.metrics.elbowStability;
  const head = latest?.metrics.headTilt;
  const pause = latest?.metrics.pauseTempo;
  const statue = latest?.metrics.finalStatue;

  return [
    {
      id: 'elbow_drift',
      label: 'Stabilité du coude (pendule)',
      shortLabel: 'Coude',
      goal: 'arm_stability',
      isSelectedGoal: selected.has('arm_stability'),
      source: 'video',
      status: videoStatus(elbow),
      score: elbow ? elbow.score : null,
      measuredDisplay: elbow ? elbow.displayValue : 'Non testé',
      targetLabel: elbow ? elbow.targetLabel : '≤ 8 %',
      summary: elbow
        ? elbow.summary
        : 'Importez une vidéo de votre coup pour valider la stabilité du coude arrière.',
      lastCheckedAt: latest?.date ?? null,
    },
    {
      id: 'head_tilt',
      label: 'Horizontalité de la tête & œil directeur',
      shortLabel: 'Tête',
      goal: 'alignment',
      isSelectedGoal: selected.has('alignment'),
      source: 'video',
      status: videoStatus(head),
      score: head ? head.score : null,
      measuredDisplay: head ? head.displayValue : 'Non testé',
      targetLabel: head ? head.targetLabel : '≤ 5°',
      summary: head
        ? head.summary
        : 'Importez une vidéo pour vérifier que la ligne des yeux reste horizontale.',
      lastCheckedAt: latest?.date ?? null,
    },
    {
      id: 'no_pause',
      label: 'Pause d’arrêt avant frappe',
      shortLabel: 'Pause 1 s',
      goal: 'consistency',
      isSelectedGoal: selected.has('consistency'),
      source: 'video',
      status: videoStatus(pause),
      score: pause ? pause.score : null,
      measuredDisplay: pause ? pause.displayValue : 'Non testé',
      targetLabel: pause ? pause.targetLabel : '≥ 0,7 s',
      summary: pause
        ? pause.summary
        : 'Importez une vidéo pour mesurer votre pause entre le recul et l’accélération.',
      lastCheckedAt: latest?.date ?? null,
    },
    {
      id: 'early_rise',
      label: 'Statue finale post-impact',
      shortLabel: 'Statue 2 s',
      goal: 'consistency',
      isSelectedGoal: selected.has('consistency'),
      source: 'video',
      status: videoStatus(statue),
      score: statue ? statue.score : null,
      measuredDisplay: statue ? statue.displayValue : 'Non testé',
      targetLabel: statue ? statue.targetLabel : '≥ 1,4 s',
      summary: statue
        ? statue.summary
        : 'Filmez 2 secondes après l’impact pour valider votre immobilité finale.',
      lastCheckedAt: latest?.date ?? null,
    },
    aimQuizEvaluation(selected.has('aiming'), aimStats),
  ];
}

interface DrillBlueprint {
  title: string;
  durationMinutes: number;
  targetReps: string;
  setup: string;
  steps: string[];
  validationCriteria: string;
}

function getProfileCue(checkpoint: CheckpointKey, profile: PlayerProfile): string {
  const eye = profile.dominantEye === 'left' ? 'gauche' : 'droit';
  const oppSide = profile.dominantEye === 'left' ? 'droite' : 'gauche';
  const hand = profile.shootingHand === 'left' ? 'gauche' : 'droit';
  const bridgeHand = profile.shootingHand === 'left' ? 'droit' : 'gauche';

  switch (checkpoint) {
    case 'elbow_drift':
      return `Bras de frappe ${hand} : gardez l’épaule ${hand} totalement passive et laissez uniquement l’avant-bras osciller autour du coude.`;
    case 'head_tilt':
      return `Œil directeur ${eye} : décalez légèrement le menton vers votre ${oppSide} pour placer la flèche pile sous l’œil ${eye}, sans pencher l’oreille.`;
    case 'no_pause':
      return `Main de frappe ${hand} : relâchez légèrement les doigts à l’arrêt pour éviter tout crispement avant la traversée.`;
    case 'early_rise':
      return `Après l’impact, gardez votre main de chevalet (${bridgeHand}) collée au tapis et votre menton verrouillé 2 secondes.`;
    case 'aiming':
      return `Avant de descendre, placez votre œil directeur ${eye} sur la ligne blanche → bille fantôme, puis descendez sans quitter ce repère.`;
  }
}

function buildRemediationBlueprints(
  checkpoint: CheckpointKey,
  level: 'Fondation' | 'Progression'
): DrillBlueprint[] {
  const isFoundation = level === 'Fondation';
  switch (checkpoint) {
    case 'elbow_drift':
      return isFoundation
        ? [
            {
              title: 'Ligne droite retour sur le procédé',
              durationMinutes: 10,
              targetReps: '2 séries de 10 essais',
              setup:
                'Placez la bille blanche face à la bande courte opposée, au centre de la table.',
              steps: [
                'Alignez la queue strictement perpendiculaire à la bande d’en face.',
                'Jouez un coulé doux sans aucun effet latéral en gardant le coude fixe sur son axe.',
                'Restez figé en bas et vérifiez si la blanche revient toucher le centre du procédé.',
              ],
              validationCriteria:
                'Revalidez avec une vidéo de profil : visez une déviation du coude ≤ 8 % (7 retours droits / 10).',
            },
            {
              title: 'Pendule pur sur billes courtes',
              durationMinutes: 8,
              targetReps: '12 billes droites consécutives',
              setup:
                'Disposez une bille cible à 30 cm d’une poche de coin et la blanche alignée droit derrière à 40 cm.',
              steps: [
                'Faites 2 limages très lents en sentant uniquement la flexion du coude.',
                'Interdisez toute chute d’épaule jusqu’après le passage de la blanche.',
                'Accompagnez la queue sur 12 cm droit dans la ligne.',
              ],
              validationCriteria:
                'Empocher 10/12 puis filmer un coup pour confirmer que le coude reste dans l’anneau doré.',
            },
          ]
        : [
            {
              title: 'Goulot rectiligne & sortie droite',
              durationMinutes: 10,
              targetReps: '20 passages sans frottement',
              setup:
                'Posez une bouteille en plastique vide couchée sur le tapis, goulot face à votre chevalet (ou deux billes écartées de la largeur de la flèche).',
              steps: [
                'Placez le chevalet devant l’ouverture étroite.',
                'Traversez 10 fois lentement, puis 10 fois à vitesse de frappe réelle sans toucher les bords.',
                'Terminez par 5 vraies billes droites pour fixer la sensation.',
              ],
              validationCriteria:
                'Zero contact parasite, puis nouvelle analyse vidéo sous le seuil de 8 %.',
            },
            {
              title: 'Ligne droite avec tempo progressif',
              durationMinutes: 10,
              targetReps: '3 séries de 5 coups (doux, moyen, appuyé)',
              setup:
                'Reprenez la bille blanche face à la bande courte opposée.',
              steps: [
                'Jouez 5 retours doux sur le procédé en vérifiant la rectitude.',
                'Augmentez progressivement la vitesse sur la 2ᵉ et la 3ᵉ série sans laisser le coude s’écarter.',
                'Si la blanche dévie, redescendez immédiatement à vitesse douce.',
              ],
              validationCriteria:
                'Garder un retour rectiligne même à vitesse moyenne, puis revalider en vidéo.',
            },
          ];

    case 'head_tilt':
      return isFoundation
        ? [
            {
              title: 'Descente horizontale contrôlée',
              durationMinutes: 8,
              targetReps: '10 descentes complètes',
              setup:
                'Utilisez une bille droite simple face à une poche de coin, avec un repère visuel horizontal (la bande du fond).',
              steps: [
                'Debout, repérez l’alignement complet en gardant les deux yeux bien parallèles à la bande du fond.',
                'Descendez lentement en maintenant le menton strictement horizontal.',
                'Vérifiez que la ligne des yeux ne bascule pas avant de frapper.',
              ],
              validationCriteria:
                'Filmez-vous légèrement de face/3/4 : l’inclinaison mesurée doit descendre à ≤ 5°.',
            },
            {
              title: 'Verrouillage du menton sous l’œil directeur',
              durationMinutes: 10,
              targetReps: '12 billes droites à mi-distance',
              setup:
                'Alignez blanche, cible et poche de coin à 1 mètre de distance totale.',
              steps: [
                'Entrez sur la ligne en posant d’abord votre pied d’appui sur l’axe.',
                'Abaissez la tête sans tourner le cou, puis glissez la queue sous l’œil directeur.',
                'Frappez uniquement si la trajectoire paraît parfaitement droite sans corriger la tête.',
              ],
              validationCriteria:
                'Obtenir une inclinaison ≤ 5° validée par l’overlay « ligne des yeux » en vidéo.',
            },
          ]
        : [
            {
              title: 'Routine d’alignement 3 temps',
              durationMinutes: 8,
              targetReps: '10 coups variés (angles 0° à 20°)',
              setup:
                'Répartissez 10 billes faciles autour de la zone centrale.',
              steps: [
                'Temps 1 (debout) : figez la ligne d’empochage.',
                'Temps 2 (descente) : gardez la ligne des yeux à plat jusqu’au contact du menton.',
                'Temps 3 (contrôle) : vérifiez que la flèche ne paraît pas « de travers » en bas.',
              ],
              validationCriteria:
                'Revalidez en vidéo avec un angle moyen des yeux ≤ 5°.',
            },
            {
              title: 'Contrôle yeux horizontaux sur coupes 3/4',
              durationMinutes: 10,
              targetReps: '2 séries de 6 coupes légères',
              setup:
                'Alternez 6 coupes à droite et 6 coupes à gauche à environ 15° (3/4 de bille).',
              steps: [
                'Avant chaque coupe, comparez votre ligne des yeux avec l’horizontale de la bande.',
                'Ne penchez jamais la tête pour « mieux voir » le côté de la coupe.',
                'Exécutez le coup après une courte vérification en bas.',
              ],
              validationCriteria:
                'Empocher 9/12 tout en restant ≤ 5° d’inclinaison sur la capture vidéo.',
            },
          ];

    case 'no_pause':
      return isFoundation
        ? [
            {
              title: 'Pause obligatoire « mille-et-un »',
              durationMinutes: 8,
              targetReps: '15 coups à tempo strict',
              setup:
                'Placez 6 à 8 billes faciles en position centrale (plein centre et 3/4).',
              steps: [
                'Réalisez exactement 2 limages lents et identiques.',
                'Au point de recul maximal, marquez un arrêt total en comptant « mille-et-un » (~1 seconde).',
                'Démarrez l’accélération progressivement, sans à-coup.',
              ],
              validationCriteria:
                'Revalidez en vidéo : la pause mesurée doit atteindre ≥ 0,70 s.',
            },
            {
              title: 'Transition silencieuse arrière → avant',
              durationMinutes: 8,
              targetReps: '12 coups droits rythmés',
              setup:
                'Placez la blanche au milieu et visez la bande d’en face (pas besoin de poche).',
              steps: [
                'Reculez la queue doucement et immobilisez-la 1 seconde complète.',
                'Pendant l’arrêt, vérifiez que votre regard est posé sur le point de contact.',
                'Laissez repartir le bras comme un ressort détendu (accélération douce).',
              ],
              validationCriteria:
                'Supprimer tout limage saccadé et dépasser 0,70 s d’arrêt net sur l’analyse IA.',
            },
          ]
        : [
            {
              title: 'Métronome 2-1-1 sur billes d’angles',
              durationMinutes: 10,
              targetReps: '12 billes consécutives',
              setup:
                'Disposez des billes faciles à mi-distance autour de la table.',
              steps: [
                'Comptez « 1, 2 » sur deux limages amples et réguliers.',
                'Comptez « stop-et-un » (~0,9 s) au recul final.',
                'Accélérez sans brusquerie puis restez en bas.',
              ],
              validationCriteria:
                'Atteindre une pause stable entre 0,75 s et 1,10 s sur la prochaine vidéo.',
            },
            {
              title: 'Routine anti-précipitation enchaînée',
              durationMinutes: 10,
              targetReps: '2 séries de 5 billes sans manquer',
              setup:
                'Alignez 5 billes accessibles en demi-cercle autour d’une poche de coin.',
              steps: [
                'Jouez les 5 billes en imposant un arrêt visible d’une seconde avant chaque frappe.',
                'Si vous sentez que vous vous précipitez, relevez-vous et reprenez la routine debout.',
                'Validez la série uniquement si les 5 pauses sont identiques.',
              ],
              validationCriteria:
                'Conserver une pause ≥ 0,70 s même lorsque les coups s’enchaînent.',
            },
          ];

    case 'early_rise':
      return isFoundation
        ? [
            {
              title: 'La statue stricte de 2 secondes',
              durationMinutes: 8,
              targetReps: '10 coups avec décompte',
              setup:
                'Placez 8 billes simples devant différentes poches de coin.',
              steps: [
                'Jouez votre coup normalement.',
                'À l’impact, figez menton, épaules, chevalet et poignet arrière.',
                'Attendez le bruit de la poche et comptez « un, deux » avant de vous relever.',
              ],
              validationCriteria:
                'Filmez en laissant tourner 2 s après l’impact : immobilité mesurée ≥ 1,40 s.',
            },
            {
              title: 'Regard verrouillé jusqu’au fond de poche',
              durationMinutes: 8,
              targetReps: '12 billes moyennes',
              setup:
                'Disposez des billes à 60 cm d’une poche.',
              steps: [
                'Gardez la queue dans la ligne de tir après l’impact sans la relever.',
                'Observez la bille cible tomber sans lever la tête ni tourner les épaules.',
                'Ne vous relevez qu’après arrêt complet du mouvement.',
              ],
              validationCriteria:
                'Obtenir une tenue finale ≥ 1,40 s validée par la capture « Statue finale ».',
            },
          ]
        : [
            {
              title: 'Statue & lecture de fin de queue',
              durationMinutes: 10,
              targetReps: '12 billes variées',
              setup:
                'Allez autour de la table en jouant 12 billes faciles à moyennes.',
              steps: [
                'Après chaque impact, maintenez la position figée 2 secondes complètes.',
                'Profitez de l’arrêt pour observer où pointe exactement votre procédé.',
                'Corriger l’alignement sur le coup suivant si la queue a dérivé.',
              ],
              validationCriteria:
                'Valider une statue ≥ 1,40 s sur l’analyse vidéo suivante.',
            },
            {
              title: 'Statue sous contrainte de distance',
              durationMinutes: 10,
              targetReps: '2 séries de 5 coups longs',
              setup:
                'Placez la blanche assez loin de la bille cible (≥ 1 m) pour tester votre envie de vous relever tôt.',
              steps: [
                'Gardez le buste immobile pendant toute la course de la blanche vers la cible.',
                'Restez figé encore 1 seconde après le contact entre les billes.',
                'Enregistrez un coup en vidéo pour vérifier que la tête ne saute pas.',
              ],
              validationCriteria:
                'Immobilité tête + poignet ≥ 1,40 s même sur coups longs.',
            },
          ];

    case 'aiming':
      return isFoundation
        ? [
            {
              title: 'Calibration 1/2 bille & 1/4 de bille (Quiz)',
              durationMinutes: 6,
              targetReps: '8 questions en mode Quiz 2D',
              setup:
                'Ouvrez le module Visée 2D en mode Entraînement libre puis Quiz rapide.',
              steps: [
                'Testez d’abord l’angle 30° (1/2 bille) et observez le repère « centre blanche sur bord cible ».',
                'Enchaînez ensuite 8 questions de Quiz rapide sans hésiter trop longtemps.',
                'À chaque erreur, regardez la vue subjective révélée pour corriger votre repère visuel.',
              ],
              validationCriteria:
                'Atteindre ≥ 75 % de bonnes réponses sur les 4+ dernières questions du Quiz 2D.',
            },
            {
              title: 'Transfert table : coupes à 30° (1/2 bille)',
              durationMinutes: 10,
              targetReps: '10 coupes (5 gauche, 5 droite)',
              setup:
                'Placez une bille cible à mi-distance de la poche de coin et formez un angle d’environ 30°.',
              steps: [
                'Debout, visualisez le bord extérieur exact de la bille cible.',
                'Alignez le centre de votre blanche pile sur ce bord extérieur.',
                'Jouez à vitesse douce sans effet pour mémoriser le point de contact.',
              ],
              validationCriteria:
                'Empocher 7/10 et valider ≥ 75 % au Quiz rapide 2D.',
            },
          ]
        : [
            {
              title: 'Enchaînement 3/4 → 1/2 → 1/4',
              durationMinutes: 10,
              targetReps: '3 cycles complets + 6 questions Quiz',
              setup:
                'Générez 3 angles différents sur le simulateur 2D puis reproduisez-les sur la table.',
              steps: [
                'Jouez une coupe 3/4 (~15°), puis 1/2 (~30°), puis 1/4 (~45°).',
                'Comparez votre perception en vue subjective avant chaque frappe.',
                'Validez la séance par 6 questions en mode Quiz rapide.',
              ],
              validationCriteria:
                'Maintenir ≥ 75 % de réussite récente au Quiz Visée 2D.',
            },
            {
              title: 'Défi Quiz série de 5',
              durationMinutes: 5,
              targetReps: 'Viser 5 bonnes réponses consécutives',
              setup:
                'Lancez le mode Quiz rapide dans le simulateur de visée 2D.',
              steps: [
                'Repérez la poche éclairée en or et tracez mentalement la bille fantôme.',
                'Estimez le recouvrement (1/1, 3/4, 1/2 ou 1/4) avant de cliquer.',
                'Analysez systématiquement l’angle réel affiché après chaque réponse.',
              ],
              validationCriteria:
                'Franchir la barre des 75 % de précision récente.',
            },
          ];
  }
}

function buildStarterDrill(
  cp: CheckpointEvaluation,
  profile: PlayerProfile
): GeneratedDrill {
  const isAim = cp.source === 'aim_quiz';
  return {
    id: `gen-${cp.id}-starter`,
    checkpoint: cp.id,
    goal: cp.goal,
    priority: 'starter',
    badgeLabel: 'À valider',
    title: isAim
      ? 'Diagnostic initial : 4 fractions au Quiz 2D'
      : `Diagnostic vidéo : tester « ${cp.shortLabel} »`,
    reason: isAim
      ? 'Vous avez sélectionné l’objectif Visée, mais moins de 4 réponses récentes sont enregistrées.'
      : `Objectif actif non encore évalué en vidéo : filmez un coup pour vérifier si « ${cp.label} » est OK ou à travailler.`,
    level: 'Fondation',
    durationMinutes: isAim ? 4 : 5,
    targetReps: isAim ? '4 questions minimum' : '1 vidéo de 4 à 8 s',
    setup: isAim
      ? 'Ouvrez le simulateur 2D en mode Quiz rapide.'
      : 'Posez votre téléphone stable de côté (ou 3/4 arrière) afin de voir tête, épaules, coude et poignet arrière.',
    steps: isAim
      ? [
          'Observez l’angle entre la bille blanche, la bille rouge et la poche dorée.',
          'Répondez à au moins 4 situations aléatoires (1/1, 3/4, 1/2, 1/4).',
          'Revenez ici : l’app validera l’objectif ou générera des exercices ciblés.',
        ]
      : [
          'Filmez un coup droit ou une coupe simple en gardant la position 2 s après l’impact.',
          'Importez la vidéo dans l’onglet Analyser (traitement 100 % local).',
          'L’application marquera automatiquement ce point OK ou À travailler et créera vos exercices.',
        ],
    profileCue: getProfileCue(cp.id, profile),
    validationCriteria: isAim
      ? 'Au moins 4 réponses enregistrées (validation OK à partir de 75 %).'
      : `Première mesure obtenue avec objectif ${cp.targetLabel}.`,
    variantIndex: 0,
  };
}

function buildMaintenanceDrill(
  cp: CheckpointEvaluation,
  profile: PlayerProfile,
  variantSeed: number
): GeneratedDrill {
  const idx = Math.abs(variantSeed) % 2;
  const isAim = cp.source === 'aim_quiz';
  return {
    id: `gen-${cp.id}-maint-${idx}`,
    checkpoint: cp.id,
    goal: cp.goal,
    priority: 'maintenance',
    badgeLabel: 'Maintien (OK)',
    title: isAim
      ? idx === 0
        ? 'Maintien visée : angles inversés (gauche/droite)'
        : 'Maintien visée : série rapide sous pression'
      : idx === 0
        ? `Maintien « ${cp.shortLabel} » en condition match`
        : `Consolidation « ${cp.shortLabel} » sur coups variés`,
    reason: `Point validé (${cp.measuredDisplay}, cible ${cp.targetLabel}) — cet exercice entretient votre niveau acquis.`,
    level: 'Match',
    durationMinutes: 6,
    targetReps: isAim ? '6 questions Quiz' : '10 billes consécutives',
    setup: isAim
      ? 'Activez le Quiz rapide sur le simulateur 2D.'
      : 'Enchaînez des billes variées autour de la table en respectant exactement votre routine validée.',
    steps: isAim
      ? [
          'Donnez votre réponse en moins de 5 secondes pour entraîner l’œil instinctif.',
          'Vérifiez que votre précision récente reste supérieure à 75 %.',
        ]
      : [
          'Gardez exactement le même tempo et le même repère corporel sur des coups doux et appuyés.',
          'Terminez par une courte vidéo témoin pour confirmer que le score reste ≥ 80/100.',
        ],
    profileCue: getProfileCue(cp.id, profile),
    validationCriteria: isAim
      ? 'Conserver ≥ 75 % de bonnes réponses récentes.'
      : `Rester dans la zone verte (${cp.targetLabel}).`,
    variantIndex: idx,
  };
}

export function generatePersonalizedDrills(
  profile: PlayerProfile,
  sessions: AnalysisSession[],
  aimStats?: AimQuizStats,
  variantSeed = 0
): GeneratedDrill[] {
  const checkpoints = evaluateCheckpoints(profile, sessions, aimStats);
  const generated: GeneratedDrill[] = [];

  for (const cp of checkpoints) {
    if (cp.status === 'not_ok' || cp.status === 'improve') {
      const level = cp.status === 'not_ok' ? 'Fondation' : 'Progression';
      const blueprints = buildRemediationBlueprints(cp.id, level);
      const variantIndex = Math.abs(variantSeed) % blueprints.length;
      const bp = blueprints[variantIndex];

      generated.push({
        id: `gen-${cp.id}-${cp.status}-${variantIndex}`,
        checkpoint: cp.id,
        goal: cp.goal,
        priority: cp.status === 'not_ok' ? 'high' : 'medium',
        badgeLabel: cp.status === 'not_ok' ? 'Priorité · Non OK' : 'À consolider',
        title: bp.title,
        reason: `Généré car « ${cp.label} » est mesuré à ${cp.measuredDisplay} (cible ${cp.targetLabel})${
          cp.isSelectedGoal ? ' · objectif actif' : ' · détecté sur votre dernière vidéo'
        }.`,
        level,
        durationMinutes: bp.durationMinutes,
        targetReps: bp.targetReps,
        setup: bp.setup,
        steps: bp.steps,
        profileCue: getProfileCue(cp.id, profile),
        validationCriteria: bp.validationCriteria,
        variantIndex,
      });
    } else if (cp.status === 'untested' && cp.isSelectedGoal) {
      generated.push(buildStarterDrill(cp, profile));
    } else if (cp.status === 'ok' && cp.isSelectedGoal) {
      generated.push(buildMaintenanceDrill(cp, profile, variantSeed));
    }
  }

  const priorityRank: Record<GeneratedDrill['priority'], number> = {
    high: 0,
    medium: 1,
    starter: 2,
    maintenance: 3,
  };

  return generated.sort((a, b) => {
    const rankDiff = priorityRank[a.priority] - priorityRank[b.priority];
    if (rankDiff !== 0) return rankDiff;
    const aGoal = profile.goals.includes(a.goal) ? 0 : 1;
    const bGoal = profile.goals.includes(b.goal) ? 0 : 1;
    return aGoal - bGoal;
  });
}
