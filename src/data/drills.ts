import type { Drill, FaultKey, PlayerGoal } from '@/types';

export const FAULT_LABELS: Record<
  FaultKey,
  { short: string; title: string; description: string }
> = {
  elbow_drift: {
    short: 'Coude instable',
    title: 'Coude qui s’écarte / coup de piston',
    description:
      'Le coude arrière sort de l’axe vertical pendant le limage ou la frappe, ce qui crée des effets latéraux involontaires.',
  },
  head_tilt: {
    short: 'Tête penchée',
    title: 'Tête inclinée à l’adresse',
    description:
      'La ligne des yeux n’est pas horizontale pendant la visée, faussant la perception de la trajectoire et du point d’impact.',
  },
  no_pause: {
    short: 'Pause absente',
    title: 'Absence de pause / limage saccadé',
    description:
      'L’enchaînement entre le recul arrière et la frappe est précipité, provoquant un à-coup et une perte de précision.',
  },
  early_rise: {
    short: 'Relèvement rapide',
    title: 'Relèvement trop rapide (statue)',
    description:
      'La tête ou le bras remonte avant que la bille blanche n’ait parcouru sa ligne, déviant la fin du passage de bras.',
  },
};

export const GOAL_LABELS: Record<PlayerGoal, { label: string; description: string }> = {
  arm_stability: {
    label: 'Stabilité du bras',
    description: 'Obtenir un mouvement de pendule pur et reproductible.',
  },
  alignment: {
    label: 'Alignement',
    description: 'Placer systématiquement la flèche sous l’œil directeur.',
  },
  aiming: {
    label: 'Visée',
    description: 'Maîtriser les fractions de bille (1/1, 3/4, 1/2, 1/4).',
  },
  consistency: {
    label: 'Régularité',
    description: 'Ancrer une routine de pause et une statue de 2 secondes.',
  },
};

export const DRILLS: Drill[] = [
  {
    id: 'drill-straight-line',
    title: 'Exercice de la ligne droite (bande retour)',
    shortTitle: 'Ligne droite',
    fault: 'elbow_drift',
    difficulty: 'Débutant',
    durationMinutes: 10,
    setup:
      'Placez la bille blanche sur le point central de la ligne de baulk (ou au milieu de la table) parfaitement face à la bande courte opposée.',
    steps: [
      'Prenez votre posture normale en alignant la queue strictement perpendiculaire à la bande d’en face.',
      'Effectuez un coup droit coulé doux vers la bande opposée sans aucun effet latéral.',
      'Restez en position basse sans bouger la queue ni le chevalet.',
      'Observez le retour de la bille blanche : elle doit venir toucher le centre exact de votre procédé.',
    ],
    successCriteria:
      'Réussir 7 retours francs sur le procédé sur 10 essais consécutifs. Si la blanche dévie à droite ou à gauche, vérifiez votre coude arrière et l’absence d’effet parasite.',
  },
  {
    id: 'drill-pendulum-lock',
    title: 'Pendule verrouillé (épaule fixe)',
    shortTitle: 'Pendule verrouillé',
    fault: 'elbow_drift',
    difficulty: 'Intermédiaire',
    durationMinutes: 8,
    setup:
      'Disposez 5 billes en ligne droite entre le point de départ et une poche d’angle facile, à distance moyenne (30–50 cm de la poche).',
    steps: [
      'Une fois descendu sur le coup, imaginez votre coude arrière posé sur un rail horizontal invisible.',
      'Ne faites travailler que l’avant-bras (flexion pure du coude), sans jamais abaisser l’épaule.',
      'Accompagnez la queue sur 12 à 15 cm après l’impact en gardant le coude fixe jusqu’à la fin.',
      'Ne déclenchez la tombée de coude que tout à la fin du mouvement si le coup exige un fort suivi.',
    ],
    successCriteria:
      'Empocher 8 billes sur 10 sans sentir de crispation dans le poignet ni de rotation de l’épaule arrière.',
  },
  {
    id: 'drill-bottle-neck',
    title: 'Le goulot de bouteille',
    shortTitle: 'Goulot rectiligne',
    fault: 'elbow_drift',
    difficulty: 'Avancé',
    durationMinutes: 10,
    setup:
      'Posez une bouteille en plastique vide couchée sur le tapis (avec l’accord du club), goulot orienté face à vous à la place de la bille blanche.',
    steps: [
      'Positionnez votre chevalet devant le goulot comme pour un coup classique.',
      'Réalisez 15 passages de bras lents en faisant entrer la flèche de la queue au centre du goulot sans toucher les bords.',
      'Ajoutez une pause d’une seconde au point de recul avant chaque traversée.',
      'Terminez chaque série en revenant sur une vraie bille blanche pour transférer la sensation.',
    ],
    successCriteria:
      '20 passages consécutifs totalement silencieux, sans aucun frottement du procédé contre le plastique.',
  },
  {
    id: 'drill-dominant-eye',
    title: 'Routine d’alignement sous l’œil directeur',
    shortTitle: 'Œil directeur',
    fault: 'head_tilt',
    difficulty: 'Débutant',
    durationMinutes: 10,
    setup:
      'Prenez une série de 10 billes droites faciles à mi-distance de la poche de coin.',
    steps: [
      'Debout derrière la bille blanche, visualisez la ligne d’empochage complète avec les deux yeux bien horizontaux.',
      'Avancez le pied d’appui sur cette ligne puis descendez lentement le buste en gardant le menton parallèle au sol.',
      'Décalez subtilement le menton pour que la flèche de la queue passe exactement sous votre œil directeur.',
      'Vérifiez que la ligne des yeux reste horizontale (ne penchez pas l’oreille vers l’épaule).',
    ],
    successCriteria:
      'Sentir immédiatement que la ligne blanche–cible–poche ne forme qu’un seul rail droit sans devoir corriger la tête en bas.',
    tipByProfile: {
      leftEye:
        'Profil œil directeur GAUCHE : décalez légèrement la tête vers votre droite afin que l’axe de la queue passe nettement sous l’œil gauche.',
      rightEye:
        'Profil œil directeur DROIT : décalez légèrement la tête vers votre gauche afin que l’axe de la queue passe nettement sous l’œil droit.',
    },
  },
  {
    id: 'drill-mandatory-pause',
    title: 'La pause obligatoire de 1 seconde',
    shortTitle: 'Pause 1 seconde',
    fault: 'no_pause',
    difficulty: 'Débutant',
    durationMinutes: 8,
    setup:
      'Utilisez 6 à 8 billes réparties autour de la zone centrale à des angles doux (plein centre et 3/4 de bille).',
    steps: [
      'Exécutez exactement 2 limages lents, fluides et de même amplitude.',
      'Ramenez la queue en arrière et marquez un ARRÊT COMPLET en comptant « mille-et-un » dans votre tête (~1 seconde).',
      'Gardez les yeux verrouillés sur le point de visée de la bille cible pendant la pause.',
      'Démarrez l’accélération finale progressivement, sans jamais donner de coup brusque.',
    ],
    successCriteria:
      'Enchaîner 10 coups d’affilée avec un tempo identique : 2 limages lents → stop net 1 s → accélération fluide.',
  },
  {
    id: 'drill-statue-2s',
    title: 'La statue de 2 secondes',
    shortTitle: 'Statue 2s',
    fault: 'early_rise',
    difficulty: 'Débutant',
    durationMinutes: 8,
    setup:
      'Placez 8 billes faciles devant différentes poches. Idéalement, demandez à un partenaire de compter ou filmez-vous de profil.',
    steps: [
      'Jouez votre coup avec votre routine habituelle.',
      'À l’instant précis de l’impact, figez le menton, les épaules, le chevalet et le poignet arrière.',
      'Écoutez ou regardez la bille tomber dans la poche tout en restant totalement immobile (environ 2 secondes).',
      'Ne vous relevez qu’une fois le décompte terminé : votre queue doit toujours pointer vers le point d’impact initial.',
    ],
    successCriteria:
      'Rester parfaitement immobile jusqu’au bruit de la poche sur 10 coups sur 10, même sur les coups qui ratent.',
  },
];

export function getDrillsForFault(fault: FaultKey): Drill[] {
  return DRILLS.filter((d) => d.fault === fault);
}

export function getDrillById(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id);
}
