export type JobId =
  | 'novice'
  | 'swordsman'
  | 'acolyte'
  | 'archer'
  | 'mage'
  | 'merchant'
  | 'thief'
  | 'crusader';

export type Direction = 'front' | 'threequarter' | 'side' | 'back';

export type FacingState = {
  dir: Direction;
  flipX: boolean;
};

export type StatKey = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';

export type ElementType = 'neutral' | 'water' | 'earth' | 'fire' | 'wind' | 'holy' | 'shadow';

export interface BaseStats {
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
}

export interface DerivedStats {
  maxHp: number;
  maxSp: number;
  atk: number;
  matk: number;
  def: number;
  mdef: number;
  hit: number;
  flee: number;
  crit: number;
  attackCooldownMs: number;
  moveSpeed: number;
  bossDmgPct: number;
  doubleAttackChance: number;
  zenyBonusPct: number;
  elementBonus?: Partial<Record<ElementType, number>>;
}

export type MapId =
  | 'tamago_town'
  | 'sunny_field'
  | 'sakura_shrine'
  | 'crystal_cavern'
  | 'amber_desert'
  | 'obsidian_citadel'
  | 'endless_tower';

export type EquipSlot = 'weapon' | 'armor' | 'headgear' | 'accessory';

export type ItemCategory = 'consumable' | 'equipment' | 'etc' | 'ore' | 'card' | 'tame';

export interface CardEffect {
  targetSlot: EquipSlot | 'any';
  atkBonus?: number;
  matkBonus?: number;
  defBonus?: number;
  hpBonus?: number;
  spBonus?: number;
  critBonus?: number;
  fleeBonus?: number;
  bossDmgPct?: number;
  statBonuses?: Partial<BaseStats>;
  summary: string;
}

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  tier?: 1 | 2 | 3 | 4;
  description: string;
  price: number;
  sellPrice: number;
  icon: string;
  color: string;
  slot?: EquipSlot;
  reqJobs?: JobId[];
  hpRestore?: number;
  spRestore?: number;
  warpTown?: boolean;
  atkBonus?: number;
  matkBonus?: number;
  defBonus?: number;
  statBonuses?: Partial<BaseStats>;
  cardEffect?: CardEffect;
  tamePetId?: string;
}

export interface CraftRecipeDef {
  id: string;
  resultItemId: string;
  zenyCost: number;
  tier: 2 | 3 | 4;
  ingredients: { itemId: string; quantity: number }[];
}

export interface InventoryItem {
  itemId: string;
  quantity: number;
}

export interface EquipmentState {
  weapon: string | null;
  armor: string | null;
  headgear: string | null;
  accessory: string | null;
}

export type EquipmentRefineState = Record<EquipSlot, number>;
export type EquipmentCardState = Record<EquipSlot, string | null>;

export type SkillTargetType = 'enemy' | 'self' | 'aoe_self' | 'aoe_enemy';

export interface SkillDef {
  id: string;
  name: string;
  job: JobId;
  element: ElementType;
  description: string;
  spCost: number;
  cooldownMs: number;
  castTimeMs: number;
  range: number;
  targetType: SkillTargetType;
  powerMultiplier: number;
  isMagic: boolean;
  isHeal?: boolean;
  isBuff?: boolean;
  zenyCost?: number;
  vfx: 'slash' | 'fire' | 'holy' | 'arrow' | 'poison' | 'coin' | 'grand_cross' | 'heal' | 'buff';
  icon: string;
  color: string;
  reqJobLv: number;
  isPassive?: boolean;
  maxLevel?: number;
}

export type QuestCategory = 'main' | 'bounty' | 'side' | 'job';

export interface QuestObjective {
  type: 'kill' | 'collect' | 'explore' | 'talk';
  targetId: string; // monsterDefId, itemId, mapId, or npcId
  targetName: string;
  required: number;
}

export interface QuestDef {
  id: string;
  title: string;
  category: QuestCategory;
  chapter?: number;
  targetJobId?: JobId;
  giverNpcId: string;
  turnInNpcId?: string;
  description: string;
  minLevel: number;
  prereqQuestId?: string;
  repeatable?: boolean;
  objective: QuestObjective;
  rewardExp: number;
  rewardJobExp: number;
  rewardZeny: number;
  rewardItems?: { itemId: string; quantity: number }[];
}

export interface PlayerQuestProgress {
  questId: string;
  progress: number;
  completed: boolean;
  turnedIn: boolean;
  timesCompleted?: number;
}

export interface PlayerState {
  id: string;
  name: string;
  job: JobId;
  mapId: MapId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  dir: Direction;
  flipX: boolean;
  sitting: boolean;
  baseLv: number;
  baseExp: number;
  baseExpNext: number;
  jobLv: number;
  jobExp: number;
  jobExpNext: number;
  statPoints: number;
  skillPoints: number;
  stats: BaseStats;
  derived: DerivedStats;
  hp: number;
  sp: number;
  zeny: number;
  inventory: InventoryItem[];
  equipment: EquipmentState;
  equipmentRefines: EquipmentRefineState;
  equipmentCards: EquipmentCardState;
  discoveredMaps: MapId[];
  learnedSkills: Record<string, number>;
  hotbar: (string | null)[];
  quests: Record<string, PlayerQuestProgress>;
  saveMapId: MapId;
  castingSkillId: string | null;
  castEndTime: number;
  buffs: {
    blessingUntil?: number;
    agiUpUntil?: number;
  };
  coopBonusPct?: number;
  ownedPets: string[];
  activePetId: string | null;
  highestTowerFloor: number;
  hasPin?: boolean;
}

export interface PublicPlayer {
  id: string;
  name: string;
  job: JobId;
  mapId: MapId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  dir: Direction;
  flipX: boolean;
  sitting: boolean;
  baseLv: number;
  hp: number;
  maxHp: number;
  weaponRefine: number;
  headgearId: string | null;
  activePetId: string | null;
  castingSkillId: string | null;
  castEndTime: number;
  buffs: {
    blessingUntil?: number;
    agiUpUntil?: number;
  };
}

export interface TowerStatePayload {
  floor: number;
  title: string;
  isBossFloor: boolean;
  remainingMobs: number;
  cleared: boolean;
}

export interface LeaderboardEntry {
  name: string;
  job: JobId;
  baseLv: number;
  highestTowerFloor: number;
}

export type MonsterId =
  | 'poring'
  | 'fabre'
  | 'drops'
  | 'lunatic'
  | 'poporing'
  | 'king_eggy'
  | 'spore_chick'
  | 'crystal_golem'
  | 'shadow_bat'
  | 'arch_marin'
  | 'sand_peco'
  | 'cactus_muka'
  | 'desert_scorpion'
  | 'egg_sphinx'
  | 'cursed_knight'
  | 'wraith_chick'
  | 'abyss_chimera'
  | 'emperor_bapho';

export interface MonsterDef {
  id: MonsterId;
  name: string;
  level: number;
  element: ElementType;
  maxHp: number;
  atk: number;
  def: number;
  flee: number;
  moveSpeed: number;
  aggroRange: number;
  attackRange: number;
  attackCooldownMs: number;
  baseExp: number;
  jobExp: number;
  zenyMin: number;
  zenyMax: number;
  isMvp?: boolean;
  isMiniBoss?: boolean;
  assistRange?: number;
  rangedVfx?: 'thorn' | 'shadow' | 'sand' | 'water';
  telegraphAoe?: {
    cooldownMs: number;
    radius: number;
    windupMs: number;
    damageMult: number;
    label: string;
    color: string;
  };
  summonAtHalfHp?: MonsterId;
  scale: number;
  drops: { itemId: string; chance: number }[];
}

export interface MonsterInstance {
  uid: string;
  defId: MonsterId;
  name: string;
  level: number;
  element: ElementType;
  mapId: MapId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  flipX: boolean;
  isMvp?: boolean;
  isMiniBoss?: boolean;
  state: 'idle' | 'wander' | 'chase' | 'attack' | 'dead';
  targetPlayerId: string | null;
}

export interface BossStatusEntry {
  defId: MonsterId;
  name: string;
  level: number;
  mapId: MapId;
  mapName: string;
  isMvp: boolean;
  alive: boolean;
  respawnInSec: number;
}

export interface BossTelegraphEvent {
  uid: string;
  mapId: MapId;
  x: number;
  y: number;
  radius: number;
  windupMs: number;
  label: string;
  color: string;
}

export interface GroundLoot {
  uid: string;
  mapId: MapId;
  x: number;
  y: number;
  itemId?: string;
  quantity?: number;
  zeny?: number;
  label: string;
  color: string;
  icon: string;
  isRareCard?: boolean;
  createdAt: number;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  spriteKey: 'npc_kafra' | 'npc_jobmaster' | 'npc_shop' | 'npc_quest' | 'npc_blacksmith' | 'npc_scout';
  role: 'kafra' | 'jobmaster' | 'shop' | 'quest' | 'blacksmith' | 'scout';
  mapId: MapId;
  x: number;
  y: number;
  greeting: string;
}

export interface WarpPortalDef {
  id: string;
  mapId: MapId;
  x: number;
  y: number;
  targetMapId: MapId;
  targetX: number;
  targetY: number;
  label: string;
}

export interface MapPropDef {
  type: 'fountain' | 'cottage' | 'oak_tree' | 'sakura_tree' | 'market_stall' | 'portal_arch';
  x: number;
  y: number;
  scale?: number;
  collides?: boolean;
  radius?: number;
  tint?: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  recommendedLv: string;
  warpCost: number;
  width: number;
  height: number;
  safeZone: boolean;
  theme: 'town' | 'meadow' | 'sakura' | 'cavern' | 'desert' | 'citadel' | 'tower';
  spawnX: number;
  spawnY: number;
  portals: WarpPortalDef[];
  props: MapPropDef[];
  monsterSpawns: { defId: MonsterId; count: number; minX: number; maxX: number; minY: number; maxY: number }[];
}

export interface CombatEvent {
  type: 'damage' | 'heal' | 'miss' | 'crit' | 'levelup' | 'jobup' | 'skill' | 'buff' | 'mvp' | 'card_drop' | 'boss_aoe';
  mapId: MapId;
  sourceId?: string;
  targetId?: string;
  x: number;
  y: number;
  amount?: number;
  label?: string;
  vfx?: SkillDef['vfx'] | 'thorn' | 'shadow' | 'sand' | 'water';
  elementNote?: 'weakness' | 'resist';
  isPlayerTarget?: boolean;
  radius?: number;
}

export interface ChatMessage {
  id: string;
  channel: 'local' | 'world' | 'system';
  senderId?: string;
  senderName: string;
  text: string;
  timestamp: number;
}
