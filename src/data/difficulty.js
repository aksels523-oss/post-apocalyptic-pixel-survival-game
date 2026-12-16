// Difficulty presets. Multipliers read by systems; chosen per world (changeable in settings).
// needs: hunger/thirst/energy drain. enemyRate: spawn & raid frequency. enemyDmg: damage dealt to
// the player and the base. death: 'keep' (keep items) | 'bag' (drop a backpack you can recover).
export const DIFFICULTIES = {
  creative: {
    key: 'creative', name: 'Creative', desc: 'Build anything for free. No needs, no hostiles. Pure sandbox.',
    needs: 0, enemyRate: 0, enemyDmg: 0, raids: false, death: 'keep', freeBuild: true, nightLight: 1.35,
    hostiles: false, wildlifeHostile: false, startKit: 'creative',
  },
  cozy: {
    key: 'cozy', name: 'Cozy', desc: 'Gentle needs, few and weak ghouls, no raids. Keep your items when you faint.',
    needs: 0.5, enemyRate: 0.35, enemyDmg: 0.5, raids: false, death: 'keep', freeBuild: false, nightLight: 1.25,
    hostiles: true, wildlifeHostile: false, startKit: 'cozy',
  },
  balanced: {
    key: 'balanced', name: 'Balanced', desc: 'The intended experience. Needs matter, nights are tense, small raids test your walls.',
    needs: 1, enemyRate: 1, enemyDmg: 1, raids: true, death: 'bag', freeBuild: false, nightLight: 1,
    hostiles: true, wildlifeHostile: true, startKit: 'basic',
  },
  tough: {
    key: 'tough', name: 'Tough', desc: 'Hungrier, colder, more ghouls, bigger raids. For those who like a fight.',
    needs: 1.35, enemyRate: 1.6, enemyDmg: 1.4, raids: true, death: 'bag', freeBuild: false, nightLight: 0.9,
    hostiles: true, wildlifeHostile: true, startKit: 'basic',
  },
};
export const DIFFICULTY_ORDER = ['creative', 'cozy', 'balanced', 'tough'];

export const START_KITS = {
  basic: [['bread', 3], ['clean_water', 3], ['torch', 2], ['bandage', 1]],
  cozy: [['bread', 5], ['clean_water', 5], ['torch', 3], ['bandage', 2], ['axe_stone', 1], ['pick_stone', 1]],
  creative: [],
};
