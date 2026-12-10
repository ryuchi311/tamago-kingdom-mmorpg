import type { BaseStats, DerivedStats, EquipmentState, JobId, SkillDef } from './types';
import { ITEMS } from './items';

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
    description: 'Fiery radial shockwave hitting all nearby monsters for 240% ATK.',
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
    description: 'Smite an enemy from afar with radiant angelic light (230% MATK).',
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
    description: 'Grants +8 STR/INT/DEX for 45 seconds with a golden halo.',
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
    description: 'Fire twin precision arrows simultaneously for 240% ATK.',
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
    description: 'Rain enchanted arrows around the target area for 210% ATK AoE.',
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
    description: 'Summon blazing bolts from the sky dealing 280% MATK damage.',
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
    description: 'Unleash a dazzling crystal explosion hitting all foes near the target (250% MATK).',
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
    description: 'Swing your loaded merchant pack to blast all nearby monsters (230% ATK).',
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
    description: 'Shadowy whirl around yourself dealing 220% ATK to nearby foes.',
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
    description: 'Carve a blazing twin cross of sacred light dealing 260% hybrid ATK+MATK.',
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
    description: 'Call down a massive golden Paladin cross around you (290% hybrid AoE)!',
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
  },
};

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

export function computeDerivedStats(
  jobId: JobId,
  baseLv: number,
  stats: BaseStats,
  equipment: EquipmentState,
  buffs?: { blessingUntil?: number; agiUpUntil?: number },
  now = Date.now(),
): DerivedStats {
  const job = JOBS[jobId];
  const bonus: BaseStats = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  let eqAtk = 0;
  let eqMatk = 0;
  let eqDef = 0;

  for (const itemId of Object.values(equipment)) {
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

  const maxHp = Math.floor((95 + baseLv * 24 + vit * 14) * job.hpFactor);
  const maxSp = Math.floor((35 + baseLv * 8 + intStat * 7) * job.spFactor);
  const atk = Math.floor(job.atkBonus + primaryPhys * 2.4 + Math.floor(primaryPhys / 10) * 6 + dex * 0.4 + eqAtk);
  const matk = Math.floor(job.matkBonus + intStat * 2.8 + Math.floor(intStat / 8) * 7 + eqMatk);
  const def = Math.floor(vit * 0.9 + eqDef);
  const mdef = Math.floor(intStat * 0.8 + vit * 0.3);
  const hit = Math.floor(100 + baseLv + dex * 1.5);
  const flee = Math.floor(12 + baseLv + agi * 1.6);
  const crit = Math.min(75, Math.floor(5 + luk * 0.8 + (jobId === 'thief' ? 12 : 0)));
  const attackCooldownMs = Math.max(360, Math.floor(1020 - agi * 11 - dex * 3 - (jobId === 'thief' ? 110 : 0)));
  const moveSpeed = Math.min(275, Math.floor(178 + agi * 1.15 + (buffs?.agiUpUntil && buffs.agiUpUntil > now ? 30 : 0)));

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
  };
}
