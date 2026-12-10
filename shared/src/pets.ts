import type { BaseStats, MonsterId } from './types';

export type PetId = 'pet_poring' | 'pet_lunatic' | 'pet_bat' | 'pet_king_eggy';

export interface PetDef {
  id: PetId;
  name: string;
  spriteKey: string;
  tameItemId: string;
  description: string;
  lines: string[];
  statBonuses?: Partial<BaseStats>;
  atkBonus?: number;
  matkBonus?: number;
  hpBonus?: number;
  spBonus?: number;
  critBonus?: number;
  fleeBonus?: number;
  bossDmgPct?: number;
  zenyBonusPct?: number;
  summary: string;
}

export const PETS: Record<PetId, PetDef> = {
  pet_poring: {
    id: 'pet_poring',
    name: 'Bouncy Poring Pet',
    spriteKey: 'mob_poring',
    tameItemId: 'tame_apple',
    description: 'A cheerful pink Tamago Poring that bounces beside you and sniffs out extra Zeny!',
    lines: ['Piyo~ ♡', 'Squishy!', 'Shiny Zeny!', 'Boing boing~'],
    statBonuses: { luk: 5 },
    fleeBonus: 6,
    zenyBonusPct: 15,
    summary: '+5 LUK, +6 FLEE, +15% Zeny Drops',
  },
  pet_lunatic: {
    id: 'pet_lunatic',
    name: 'Clover Bunny Pet',
    spriteKey: 'mob_lunatic',
    tameItemId: 'tame_clover',
    description: 'A lucky fluff-bunny bringing rapid agility and critical strikes!',
    lines: ['Hop hop! 🍀', 'Lucky day!', 'Go master!', 'Fluffy power!'],
    statBonuses: { agi: 5, dex: 3 },
    critBonus: 7,
    summary: '+5 AGI, +3 DEX, +7% CRIT',
  },
  pet_bat: {
    id: 'pet_bat',
    name: 'Twilight Batling Pet',
    spriteKey: 'mob_shadow_bat',
    tameItemId: 'tame_crystal',
    description: 'A mischievous crystal-cavern batling radiating arcane mana.',
    lines: ['Squeak! ✨', 'More magic!', 'So sparkly~', 'Flap flap!'],
    matkBonus: 16,
    spBonus: 75,
    statBonuses: { int: 4 },
    summary: '+16 MATK, +75 SP, +4 INT',
  },
  pet_king_eggy: {
    id: 'pet_king_eggy',
    name: 'Mini King Eggy Pet',
    spriteKey: 'mob_king_eggy',
    tameItemId: 'tame_crown_cookie',
    description: 'A pint-sized royal sovereign who inspires heroic might against MVPs!',
    lines: ['Bow down! 👑', 'Royal strike!', 'For Tamago!', 'Majestic~'],
    atkBonus: 18,
    matkBonus: 18,
    hpBonus: 180,
    bossDmgPct: 12,
    summary: '+18 ATK/MATK, +180 HP, +12% Boss DMG',
  },
};

export const PET_ORDER: PetId[] = ['pet_poring', 'pet_lunatic', 'pet_bat', 'pet_king_eggy'];

export interface TowerFloorDef {
  floor: number;
  title: string;
  isBossFloor: boolean;
  mobs: { defId: MonsterId; count: number }[];
  rewardZeny: number;
  rewardExp: number;
  rewardItem?: { itemId: string; quantity: number };
}

export function getTowerFloorDef(floor: number): TowerFloorDef {
  const f = Math.max(1, Math.min(20, floor));
  if (f === 5) {
    return {
      floor: 5,
      title: '5F · Royal Yolk Throne',
      isBossFloor: true,
      mobs: [
        { defId: 'king_eggy', count: 1 },
        { defId: 'lunatic', count: 2 },
      ],
      rewardZeny: 900,
      rewardExp: 750,
      rewardItem: { itemId: 'oridecon', quantity: 2 },
    };
  }
  if (f === 10) {
    return {
      floor: 10,
      title: '10F · Frozen Crystal Apex',
      isBossFloor: true,
      mobs: [
        { defId: 'arch_marin', count: 1 },
        { defId: 'crystal_golem', count: 2 },
      ],
      rewardZeny: 2200,
      rewardExp: 2000,
      rewardItem: { itemId: 'sakura_crown', quantity: 1 },
    };
  }
  if (f === 15) {
    return {
      floor: 15,
      title: '15F · Solar Pyramid Chamber',
      isBossFloor: true,
      mobs: [
        { defId: 'egg_sphinx', count: 1 },
        { defId: 'desert_scorpion', count: 2 },
      ],
      rewardZeny: 4200,
      rewardExp: 4200,
      rewardItem: { itemId: 'tame_crown_cookie', quantity: 1 },
    };
  }
  if (f === 20) {
    return {
      floor: 20,
      title: '20F · Summit of Emperor Bapho-Chick',
      isBossFloor: true,
      mobs: [
        { defId: 'emperor_bapho', count: 1 },
        { defId: 'wraith_chick', count: 2 },
      ],
      rewardZeny: 12000,
      rewardExp: 10000,
      rewardItem: { itemId: 'angel_halo', quantity: 1 },
    };
  }

  // Standard escalating waves between boss floors
  if (f < 5) {
    return {
      floor: f,
      title: `${f}F · Meadow Trial`,
      isBossFloor: false,
      mobs: [
        { defId: f <= 2 ? 'poring' : 'fabre', count: 3 },
        { defId: f >= 3 ? 'drops' : 'fabre', count: 2 },
      ],
      rewardZeny: 180 + f * 60,
      rewardExp: 140 + f * 55,
      rewardItem: f === 3 ? { itemId: 'phracon', quantity: 2 } : undefined,
    };
  }
  if (f < 10) {
    return {
      floor: f,
      title: `${f}F · Cavern Gauntlet`,
      isBossFloor: false,
      mobs: [
        { defId: f <= 7 ? 'poporing' : 'spore_chick', count: 3 },
        { defId: f >= 8 ? 'crystal_golem' : 'lunatic', count: 2 },
      ],
      rewardZeny: 420 + f * 85,
      rewardExp: 380 + f * 95,
      rewardItem: f === 8 ? { itemId: 'elunium', quantity: 2 } : undefined,
    };
  }
  if (f < 15) {
    return {
      floor: f,
      title: `${f}F · Dune Crucible`,
      isBossFloor: false,
      mobs: [
        { defId: f <= 12 ? 'sand_peco' : 'cactus_muka', count: 3 },
        { defId: f >= 13 ? 'desert_scorpion' : 'shadow_bat', count: 2 },
      ],
      rewardZeny: 850 + f * 120,
      rewardExp: 900 + f * 150,
      rewardItem: f === 12 ? { itemId: 'oridecon', quantity: 2 } : undefined,
    };
  }
  return {
    floor: f,
    title: `${f}F · Abyssal Spire`,
    isBossFloor: false,
    mobs: [
      { defId: f <= 17 ? 'cursed_knight' : 'wraith_chick', count: 3 },
      { defId: 'abyss_chimera', count: f >= 18 ? 2 : 1 },
    ],
    rewardZeny: 1600 + f * 180,
    rewardExp: 1800 + f * 240,
    rewardItem: f === 18 ? { itemId: 'yggdrasil_berry', quantity: 3 } : undefined,
  };
}
