import type {
  BaseStats,
  DerivedStats,
  ElementType,
  EquipSlot,
  EquipmentCardState,
  EquipmentRefineState,
  EquipmentState,
  JobId,
  SkillDef,
} from './types';
import { ITEMS } from './items';
import { PETS, type PetId } from './pets';

export const ELEMENT_META: Record<ElementType, { label: string; icon: string; color: string }> = {
  neutral: { label: 'Neutral', icon: '⚪', color: '#cbd5e1' },
  water: { label: 'Water', icon: '💧', color: '#38bdf8' },
  earth: { label: 'Earth', icon: '🌿', color: '#4ade80' },
  fire: { label: 'Fire', icon: '🔥', color: '#fb923c' },
  wind: { label: 'Wind', icon: '⚡', color: '#facc15' },
  holy: { label: 'Holy', icon: '✨', color: '#fef08a' },
  shadow: { label: 'Shadow', icon: '🌑', color: '#c084fc' },
};

const ELEMENT_TABLE: Record<ElementType, Partial<Record<ElementType, number>>> = {
  neutral: { shadow: 0.9 },
  water: { fire: 1.5, water: 0.65, wind: 0.85 },
  earth: { wind: 1.5, earth: 0.65, fire: 0.8 },
  fire: { earth: 1.5, fire: 0.65, water: 0.75, shadow: 1.15 },
  wind: { water: 1.5, wind: 0.65, earth: 0.75 },
  holy: { shadow: 1.6, holy: 0.6 },
  shadow: { holy: 1.35, shadow: 0.55 },
};

export function getElementMultiplier(attackEl: ElementType, defenderEl: ElementType): number {
  return ELEMENT_TABLE[attackEl]?.[defenderEl] ?? 1.0;
}

export interface JobDef {
  id: JobId;
  name: string;
  title: string;
  tier: 0 | 1 | 2;
  accentColor: string;
  description: string;
  hpFactor: number;
  spFactor: number;
  atkBonus: number;
  matkBonus: number;
  attackRange: number;
  recommendedStats: string;
  starterWeapon: string;
}

export const JOBS: Record<JobId, JobDef> = {
  novice: {
    id: 'novice',
    name: 'Novice',
    title: 'Hatchling Adventurer',
    tier: 0,
    accentColor: '#5B9BD5',
    description: 'A brave little chick taking their very first steps across Tamago Kingdom.',
    hpFactor: 1.0,
    spFactor: 1.0,
    atkBonus: 4,
    matkBonus: 2,
    attackRange: 64,
    recommendedStats: 'Balanced — ready to choose any path!',
    starterWeapon: 'wooden_dagger',
  },
  swordsman: {
    id: 'swordsman',
    name: 'Swordsman / Knight',
    title: 'Plumed Blade Guardian',
    tier: 1,
    accentColor: '#D9534F',
    description: 'Armored front-line hero wielding sword & shield with devastating melee slashes.',
    hpFactor: 1.65,
    spFactor: 0.9,
    atkBonus: 14,
    matkBonus: 0,
    attackRange: 72,
    recommendedStats: 'STR, VIT, DEX',
    starterWeapon: 'iron_sword',
  },
  acolyte: {
    id: 'acolyte',
    name: 'Acolyte / Priest',
    title: 'Halo Light Keeper',
    tier: 1,
    accentColor: '#F0AD4E',
    description: 'Blessed healer who restores allies with Holy Light, Heal, and divine Blessings.',
    hpFactor: 1.15,
    spFactor: 1.7,
    atkBonus: 6,
    matkBonus: 14,
    attackRange: 170,
    recommendedStats: 'INT, VIT, DEX',
    starterWeapon: 'holy_rod',
  },
  archer: {
    id: 'archer',
    name: 'Archer / Hunter',
    title: 'Forest Feather Marksman',
    tier: 1,
    accentColor: '#5CB85C',
    description: 'Nimble ranged sharpshooter accompanied by a loyal robin, firing rapid arrows.',
    hpFactor: 1.15,
    spFactor: 1.2,
    atkBonus: 13,
    matkBonus: 2,
    attackRange: 240,
    recommendedStats: 'DEX, AGI, LUK',
    starterWeapon: 'hunters_bow',
  },
  mage: {
    id: 'mage',
    name: 'Mage / Wizard',
    title: 'Arcane Crystal Scholar',
    tier: 1,
    accentColor: '#8E63CE',
    description: 'Master of elemental crystal magic who rains Fire Bolts and Arcane Novas on foes.',
    hpFactor: 0.95,
    spFactor: 1.9,
    atkBonus: 3,
    matkBonus: 18,
    attackRange: 230,
    recommendedStats: 'INT, DEX',
    starterWeapon: 'crystal_staff',
  },
  merchant: {
    id: 'merchant',
    name: 'Merchant',
    title: 'Golden Cart Tycoon',
    tier: 1,
    accentColor: '#C98A4B',
    description: 'Resourceful trader packing a massive cart and crushing foes with Zeny-powered Mammonite.',
    hpFactor: 1.35,
    spFactor: 1.1,
    atkBonus: 12,
    matkBonus: 2,
    attackRange: 70,
    recommendedStats: 'STR, VIT, LUK',
    starterWeapon: 'smith_hammer',
  },
  thief: {
    id: 'thief',
    name: 'Thief / Assassin',
    title: 'Shadow Twin-Blade',
    tier: 1,
    accentColor: '#4A4E69',
    description: 'Lightning-fast dual-dagger striker with sky-high Flee, Crit, and Venom Strikes.',
    hpFactor: 1.2,
    spFactor: 1.1,
    atkBonus: 13,
    matkBonus: 2,
    attackRange: 66,
    recommendedStats: 'AGI, STR, LUK',
    starterWeapon: 'shadow_daggers',
  },
  crusader: {
    id: 'crusader',
    name: 'Crusader / Paladin',
    title: 'Winged Golden Champion',
    tier: 2,
    accentColor: '#E5B80B',
    description: 'Radiant winged paladin combining steel defense with radiant Grand Cross smites.',
    hpFactor: 1.85,
    spFactor: 1.35,
    atkBonus: 16,
    matkBonus: 12,
    attackRange: 80,
    recommendedStats: 'VIT, STR, INT',
    starterWeapon: 'radiant_spear',
  },
};

export const JOB_ORDER: JobId[] = [
  'novice',
  'swordsman',
  'acolyte',
  'archer',
  'mage',
  'merchant',
  'thief',
  'crusader',
];

export const SKILLS: Record<string, SkillDef> = {
  first_aid: {
    id: 'first_aid',
    name: 'First Aid',
    job: 'novice',
    element: 'holy',
    description: 'Patch yourself up for instant HP recovery.',
    spCost: 5,
    cooldownMs: 3000,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 1.0,
    isMagic: false,
    isHeal: true,
    vfx: 'heal',
    icon: '🩹',
    color: '#66d98c',
    reqJobLv: 1,
  },
  bash: {
    id: 'bash',
    name: 'Bash',
    job: 'swordsman',
    element: 'neutral',
    description: 'Heavy armored sword strike dealing 220% ATK physical damage.',
    spCost: 8,
    cooldownMs: 2200,
    castTimeMs: 0,
    range: 85,
    targetType: 'enemy',
    powerMultiplier: 2.2,
    isMagic: false,
    vfx: 'slash',
    icon: '⚔️',
    color: '#ff6b6b',
    reqJobLv: 1,
  },
  magnum_break: {
    id: 'magnum_break',
    name: 'Magnum Break',
    job: 'swordsman',
    element: 'fire',
    description: 'Fiery radial shockwave (Fire) hitting all nearby monsters for 240% ATK.',
    spCost: 16,
    cooldownMs: 5000,
    castTimeMs: 350,
    range: 145,
    targetType: 'aoe_self',
    powerMultiplier: 2.4,
    isMagic: false,
    vfx: 'fire',
    icon: '🔥',
    color: '#ff8833',
    reqJobLv: 2,
  },
  heal: {
    id: 'heal',
    name: 'Heal',
    job: 'acolyte',
    element: 'holy',
    description: 'Channel sacred light to recover a large amount of HP based on INT & Base Lv.',
    spCost: 12,
    cooldownMs: 2200,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 2.5,
    isMagic: true,
    isHeal: true,
    vfx: 'heal',
    icon: '✨',
    color: '#7ef2a6',
    reqJobLv: 1,
  },
  holy_light: {
    id: 'holy_light',
    name: 'Holy Light',
    job: 'acolyte',
    element: 'holy',
    description: 'Smite an enemy from afar with Holy damage (230% MATK — 1.6x vs Shadow!).',
    spCost: 12,
    cooldownMs: 2500,
    castTimeMs: 450,
    range: 250,
    targetType: 'enemy',
    powerMultiplier: 2.3,
    isMagic: true,
    vfx: 'holy',
    icon: '🌟',
    color: '#ffe066',
    reqJobLv: 1,
  },
  blessing: {
    id: 'blessing',
    name: 'Blessing',
    job: 'acolyte',
    element: 'holy',
    description: 'Grants +8 STR/INT/DEX & +10 AGI for 45 seconds with a golden halo.',
    spCost: 18,
    cooldownMs: 8000,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 1.0,
    isMagic: true,
    isBuff: true,
    vfx: 'buff',
    icon: '😇',
    color: '#ffd166',
    reqJobLv: 2,
  },
  double_strafe: {
    id: 'double_strafe',
    name: 'Double Strafe',
    job: 'archer',
    element: 'wind',
    description: 'Fire twin Wind-charged precision arrows for 240% ATK (1.5x vs Water!).',
    spCost: 10,
    cooldownMs: 2000,
    castTimeMs: 0,
    range: 270,
    targetType: 'enemy',
    powerMultiplier: 2.4,
    isMagic: false,
    vfx: 'arrow',
    icon: '🏹',
    color: '#63d471',
    reqJobLv: 1,
  },
  arrow_shower: {
    id: 'arrow_shower',
    name: 'Arrow Shower',
    job: 'archer',
    element: 'wind',
    description: 'Rain Wind-enchanted arrows around the target area for 210% ATK AoE.',
    spCost: 16,
    cooldownMs: 4800,
    castTimeMs: 400,
    range: 260,
    targetType: 'aoe_enemy',
    powerMultiplier: 2.1,
    isMagic: false,
    vfx: 'arrow',
    icon: '🌧️',
    color: '#43aa8b',
    reqJobLv: 2,
  },
  fire_bolt: {
    id: 'fire_bolt',
    name: 'Fire Bolt',
    job: 'mage',
    element: 'fire',
    description: 'Summon blazing Fire bolts from the sky dealing 280% MATK (1.5x vs Earth!).',
    spCost: 14,
    cooldownMs: 2400,
    castTimeMs: 650,
    range: 280,
    targetType: 'enemy',
    powerMultiplier: 2.8,
    isMagic: true,
    vfx: 'fire',
    icon: '☄️',
    color: '#ff595e',
    reqJobLv: 1,
  },
  storm_gust: {
    id: 'storm_gust',
    name: 'Arcane Nova',
    job: 'mage',
    element: 'water',
    description: 'Unleash a frosty Water/Ice explosion hitting all foes near target (250% MATK — 1.5x vs Fire!).',
    spCost: 22,
    cooldownMs: 5500,
    castTimeMs: 800,
    range: 270,
    targetType: 'aoe_enemy',
    powerMultiplier: 2.5,
    isMagic: true,
    vfx: 'holy',
    icon: '❄️',
    color: '#72a8ff',
    reqJobLv: 2,
  },
  mammonite: {
    id: 'mammonite',
    name: 'Mammonite',
    job: 'merchant',
    element: 'neutral',
    description: 'Spend 35 Zeny to smash a foe with golden fury for 310% ATK!',
    spCost: 8,
    cooldownMs: 2200,
    castTimeMs: 0,
    range: 85,
    targetType: 'enemy',
    powerMultiplier: 3.1,
    isMagic: false,
    zenyCost: 35,
    vfx: 'coin',
    icon: '💰',
    color: '#ffd166',
    reqJobLv: 1,
  },
  cart_revolution: {
    id: 'cart_revolution',
    name: 'Cart Revolution',
    job: 'merchant',
    element: 'earth',
    description: 'Swing your loaded merchant pack for heavy Earth AoE damage (230% ATK).',
    spCost: 14,
    cooldownMs: 4500,
    castTimeMs: 250,
    range: 140,
    targetType: 'aoe_self',
    powerMultiplier: 2.3,
    isMagic: false,
    vfx: 'coin',
    icon: '🛒',
    color: '#f4a261',
    reqJobLv: 2,
  },
  sonic_blow: {
    id: 'sonic_blow',
    name: 'Sonic Blow',
    job: 'thief',
    element: 'shadow',
    description: 'Blindingly fast twin-dagger combo striking for 275% ATK with bonus Crit.',
    spCost: 12,
    cooldownMs: 2200,
    castTimeMs: 0,
    range: 80,
    targetType: 'enemy',
    powerMultiplier: 2.75,
    isMagic: false,
    vfx: 'poison',
    icon: '🗡️',
    color: '#9b72cf',
    reqJobLv: 1,
  },
  envenom: {
    id: 'envenom',
    name: 'Venom Slash',
    job: 'thief',
    element: 'earth',
    description: 'Toxic shadow whirl around yourself dealing 220% ATK to nearby foes.',
    spCost: 14,
    cooldownMs: 4200,
    castTimeMs: 0,
    range: 130,
    targetType: 'aoe_self',
    powerMultiplier: 2.2,
    isMagic: false,
    vfx: 'poison',
    icon: '☠️',
    color: '#8ac926',
    reqJobLv: 2,
  },
  holy_cross: {
    id: 'holy_cross',
    name: 'Holy Cross',
    job: 'crusader',
    element: 'holy',
    description: 'Carve a blazing twin cross of Holy light dealing 260% hybrid ATK+MATK (1.6x vs Shadow!).',
    spCost: 12,
    cooldownMs: 2400,
    castTimeMs: 250,
    range: 95,
    targetType: 'enemy',
    powerMultiplier: 2.6,
    isMagic: false,
    vfx: 'grand_cross',
    icon: '✝️',
    color: '#ffd700',
    reqJobLv: 1,
  },
  grand_cross: {
    id: 'grand_cross',
    name: 'Grand Cross',
    job: 'crusader',
    element: 'holy',
    description: 'Call down a massive golden Paladin Holy cross around you (290% hybrid AoE)!',
    spCost: 24,
    cooldownMs: 5500,
    castTimeMs: 700,
    range: 175,
    targetType: 'aoe_self',
    powerMultiplier: 2.9,
    isMagic: true,
    vfx: 'grand_cross',
    icon: '👑',
    color: '#ffdf4d',
    reqJobLv: 2,
    maxLevel: 5,
  },

  // ==================== UNIVERSAL PASSIVE SKILLS (UPGRADE WITH SKILL POINTS!) ====================
  passive_hp_regen: {
    id: 'passive_hp_regen',
    name: 'HP Mastery [Passive]',
    job: 'novice',
    element: 'holy',
    description: 'Passive: +7% Max HP and faster natural HP recovery per skill level (Max Lv 5).',
    spCost: 0,
    cooldownMs: 0,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 0,
    isMagic: false,
    isPassive: true,
    maxLevel: 5,
    vfx: 'heal',
    icon: '❤️',
    color: '#ff595e',
    reqJobLv: 1,
  },
  passive_sp_regen: {
    id: 'passive_sp_regen',
    name: 'Arcane Flow [Passive]',
    job: 'novice',
    element: 'water',
    description: 'Passive: +8% Max SP and faster SP recovery per skill level (Max Lv 5).',
    spCost: 0,
    cooldownMs: 0,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 0,
    isMagic: true,
    isPassive: true,
    maxLevel: 5,
    vfx: 'buff',
    icon: '💙',
    color: '#38bdf8',
    reqJobLv: 1,
  },
  passive_owl_eye: {
    id: 'passive_owl_eye',
    name: "Owl's Eye [Passive]",
    job: 'novice',
    element: 'wind',
    description: 'Passive: +3 DEX, +5 HIT, and +2% CRIT per skill level (Max Lv 5).',
    spCost: 0,
    cooldownMs: 0,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 0,
    isMagic: false,
    isPassive: true,
    maxLevel: 5,
    vfx: 'buff',
    icon: '🦉',
    color: '#facc15',
    reqJobLv: 1,
  },
  passive_double_atk: {
    id: 'passive_double_atk',
    name: 'Double Strike [Passive]',
    job: 'novice',
    element: 'neutral',
    description: 'Passive: +9% chance per level on basic attacks to trigger a 1.75x Double Strike! (Max Lv 5)',
    spCost: 0,
    cooldownMs: 0,
    castTimeMs: 0,
    range: 0,
    targetType: 'self',
    powerMultiplier: 0,
    isMagic: false,
    isPassive: true,
    maxLevel: 5,
    vfx: 'slash',
    icon: '⚡',
    color: '#fb923c',
    reqJobLv: 1,
  },
};

export function getSkillEffectiveMultiplier(skill: SkillDef, level: number): number {
  const lv = Math.max(1, Math.min(skill.maxLevel ?? 5, level));
  return skill.powerMultiplier * (1 + (lv - 1) * 0.22);
}

export function getSkillEffectiveCooldown(skill: SkillDef, level: number): number {
  const lv = Math.max(1, Math.min(skill.maxLevel ?? 5, level));
  return Math.max(600, Math.floor(skill.cooldownMs * (1 - (lv - 1) * 0.08)));
}

export function getSkillsForJob(job: JobId): SkillDef[] {
  return Object.values(SKILLS).filter((s) => s.job === job || s.job === 'novice');
}

export function getBaseExpForNextLevel(level: number): number {
  return Math.floor(45 * Math.pow(level, 1.55) + 35);
}

export function getJobExpForNextLevel(level: number): number {
  return Math.floor(35 * Math.pow(level, 1.48) + 25);
}

export function getStatUpgradeCost(currentValue: number): number {
  return Math.max(2, Math.floor((currentValue - 1) / 10) + 2);
}

export const EMPTY_REFINES: EquipmentRefineState = {
  weapon: 0,
  armor: 0,
  headgear: 0,
  accessory: 0,
};

export const EMPTY_CARDS: EquipmentCardState = {
  weapon: null,
  armor: null,
  headgear: null,
  accessory: null,
};

export function computeDerivedStats(
  jobId: JobId,
  baseLv: number,
  stats: BaseStats,
  equipment: EquipmentState,
  buffs?: { blessingUntil?: number; agiUpUntil?: number },
  now = Date.now(),
  refines: EquipmentRefineState = EMPTY_REFINES,
  cards: EquipmentCardState = EMPTY_CARDS,
  learnedSkills?: Record<string, number>,
  activePetId?: string | null,
): DerivedStats {
  const job = JOBS[jobId];
  const bonus: BaseStats = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  let eqAtk = 0;
  let eqMatk = 0;
  let eqDef = 0;
  let bonusHp = 0;
  let bonusSp = 0;
  let bonusCrit = 0;
  let bonusFlee = 0;
  let bonusHit = 0;
  let bossDmgPct = 0;
  let zenyBonusPct = 0;

  const slots: EquipSlot[] = ['weapon', 'armor', 'headgear', 'accessory'];
  for (const slot of slots) {
    const itemId = equipment[slot];
    if (!itemId) continue;
    const item = ITEMS[itemId];
    if (!item) continue;

    eqAtk += item.atkBonus ?? 0;
    eqMatk += item.matkBonus ?? 0;
    eqDef += item.defBonus ?? 0;
    if (item.statBonuses) {
      for (const [k, v] of Object.entries(item.statBonuses)) {
        bonus[k as keyof BaseStats] += v ?? 0;
      }
    }

    const refLv = Math.max(0, Math.min(10, refines?.[slot] ?? 0));
    if (refLv > 0) {
      const overBonus = refLv >= 9 ? 14 : refLv >= 7 ? 8 : refLv >= 5 ? 4 : 0;
      if (slot === 'weapon') {
        eqAtk += refLv * 4 + overBonus;
        eqMatk += refLv * 4 + overBonus;
      } else {
        eqDef += refLv * 2 + Math.floor(overBonus / 2);
        bonusHp += refLv * 28 + overBonus * 8;
      }
    }

    const cardId = cards?.[slot];
    if (cardId) {
      const card = ITEMS[cardId]?.cardEffect;
      if (card) {
        eqAtk += card.atkBonus ?? 0;
        eqMatk += card.matkBonus ?? 0;
        eqDef += card.defBonus ?? 0;
        bonusHp += card.hpBonus ?? 0;
        bonusSp += card.spBonus ?? 0;
        bonusCrit += card.critBonus ?? 0;
        bonusFlee += card.fleeBonus ?? 0;
        bossDmgPct += card.bossDmgPct ?? 0;
        if (card.statBonuses) {
          for (const [k, v] of Object.entries(card.statBonuses)) {
            bonus[k as keyof BaseStats] += v ?? 0;
          }
        }
      }
    }
  }

  // Active Cute Pet Companion Bonuses!
  if (activePetId && PETS[activePetId as PetId]) {
    const pet = PETS[activePetId as PetId];
    eqAtk += pet.atkBonus ?? 0;
    eqMatk += pet.matkBonus ?? 0;
    bonusHp += pet.hpBonus ?? 0;
    bonusSp += pet.spBonus ?? 0;
    bonusCrit += pet.critBonus ?? 0;
    bonusFlee += pet.fleeBonus ?? 0;
    bossDmgPct += pet.bossDmgPct ?? 0;
    zenyBonusPct += pet.zenyBonusPct ?? 0;
    if (pet.statBonuses) {
      for (const [k, v] of Object.entries(pet.statBonuses)) {
        bonus[k as keyof BaseStats] += v ?? 0;
      }
    }
  }

  // Passive Skill Bonuses!
  const hpPassLv = learnedSkills?.passive_hp_regen ?? 0;
  const spPassLv = learnedSkills?.passive_sp_regen ?? 0;
  const owlLv = learnedSkills?.passive_owl_eye ?? 0;
  const dblLv = learnedSkills?.passive_double_atk ?? 0;
  if (owlLv > 0) {
    bonus.dex += owlLv * 3;
    bonusHit += owlLv * 5;
    bonusCrit += owlLv * 2;
  }

  if (buffs?.blessingUntil && buffs.blessingUntil > now) {
    bonus.str += 8;
    bonus.int += 8;
    bonus.dex += 8;
  }
  if (buffs?.agiUpUntil && buffs.agiUpUntil > now) {
    bonus.agi += 10;
  }

  const str = stats.str + bonus.str;
  const agi = stats.agi + bonus.agi;
  const vit = stats.vit + bonus.vit;
  const intStat = stats.int + bonus.int;
  const dex = stats.dex + bonus.dex;
  const luk = stats.luk + bonus.luk;

  const isRanged = jobId === 'archer';
  const primaryPhys = isRanged ? dex : str;

  const rawMaxHp = Math.floor((95 + baseLv * 26 + vit * 15) * job.hpFactor) + bonusHp;
  const rawMaxSp = Math.floor((35 + baseLv * 9 + intStat * 7.5) * job.spFactor) + bonusSp;
  const maxHp = Math.floor(rawMaxHp * (1 + hpPassLv * 0.07));
  const maxSp = Math.floor(rawMaxSp * (1 + spPassLv * 0.08));
  const atk = Math.floor(job.atkBonus + primaryPhys * 2.5 + Math.floor(primaryPhys / 10) * 7 + dex * 0.45 + eqAtk);
  const matk = Math.floor(job.matkBonus + intStat * 2.9 + Math.floor(intStat / 8) * 8 + eqMatk);
  const def = Math.floor(vit * 0.95 + eqDef);
  const mdef = Math.floor(intStat * 0.85 + vit * 0.35);
  const hit = Math.floor(100 + baseLv * 1.4 + dex * 1.6 + bonusHit);
  const flee = Math.floor(12 + baseLv * 1.2 + agi * 1.65 + bonusFlee);
  const crit = Math.min(85, Math.floor(5 + luk * 0.85 + (jobId === 'thief' ? 12 : 0) + bonusCrit));
  const attackCooldownMs = Math.max(340, Math.floor(1020 - agi * 11 - dex * 3 - (jobId === 'thief' ? 110 : 0)));
  const moveSpeed = Math.min(285, Math.floor(178 + agi * 1.15 + (buffs?.agiUpUntil && buffs.agiUpUntil > now ? 30 : 0)));
  const doubleAttackChance = Math.min(55, dblLv * 9);

  return {
    maxHp,
    maxSp,
    atk,
    matk,
    def,
    mdef,
    hit,
    flee,
    crit,
    attackCooldownMs,
    moveSpeed,
    bossDmgPct,
    doubleAttackChance,
    zenyBonusPct,
  };
}
