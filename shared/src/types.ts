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
}

export type MapId = 'tamago_town' | 'sunny_field' | 'sakura_shrine';

export type EquipSlot = 'weapon' | 'armor' | 'headgear' | 'accessory';

export type ItemCategory = 'consumable' | 'equipment' | 'etc';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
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

export type SkillTargetType = 'enemy' | 'self' | 'aoe_self' | 'aoe_enemy';

export interface SkillDef {
  id: string;
  name: string;
  job: JobId;
  description: string;
  spCost: number;
  cooldownMs: number;
  castTimeMs: number;
  range: number;
  targetType: SkillTargetType;
  powerMultiplier: number; // multiplier on ATK or MATK, or flat heal multiplier
  isMagic: boolean;
  isHeal?: boolean;
  isBuff?: boolean;
  zenyCost?: number;
  vfx: 'slash' | 'fire' | 'holy' | 'arrow' | 'poison' | 'coin' | 'grand_cross' | 'heal' | 'buff';
  icon: string;
  color: string;
  reqJobLv: number;
}

export interface QuestObjective {
  type: 'kill' | 'collect';
  targetId: string; // monsterDefId or itemId
  targetName: string;
  required: number;
}

export interface QuestDef {
  id: string;
  title: string;
  giverNpcId: string;
  description: string;
  minLevel: number;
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
  learnedSkills: Record<string, number>;
  hotbar: (string | null)[]; // item:<id> or skill:<id>
  quests: Record<string, PlayerQuestProgress>;
  saveMapId: MapId;
  castingSkillId: string | null;
  castEndTime: number;
  buffs: {
    blessingUntil?: number;
    agiUpUntil?: number;
  };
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
  castingSkillId: string | null;
  castEndTime: number;
  buffs: {
    blessingUntil?: number;
    agiUpUntil?: number;
  };
}

export type MonsterId = 'poring' | 'fabre' | 'lunatic' | 'king_eggy';

export interface MonsterDef {
  id: MonsterId;
  name: string;
  level: number;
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
  scale: number;
  drops: { itemId: string; chance: number }[];
}

export interface MonsterInstance {
  uid: string;
  defId: MonsterId;
  name: string;
  level: number;
  mapId: MapId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  flipX: boolean;
  isMvp?: boolean;
  state: 'idle' | 'wander' | 'chase' | 'attack' | 'dead';
  targetPlayerId: string | null;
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
  createdAt: number;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  spriteKey: 'npc_kafra' | 'npc_jobmaster' | 'npc_shop' | 'npc_quest';
  role: 'kafra' | 'jobmaster' | 'shop' | 'quest';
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
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  safeZone: boolean;
  theme: 'town' | 'meadow' | 'sakura';
  spawnX: number;
  spawnY: number;
  portals: WarpPortalDef[];
  props: MapPropDef[];
  monsterSpawns: { defId: MonsterId; count: number; minX: number; maxX: number; minY: number; maxY: number }[];
}

export interface CombatEvent {
  type: 'damage' | 'heal' | 'miss' | 'crit' | 'levelup' | 'jobup' | 'skill' | 'buff' | 'mvp';
  mapId: MapId;
  sourceId?: string;
  targetId?: string;
  x: number;
  y: number;
  amount?: number;
  label?: string;
  vfx?: SkillDef['vfx'];
  isPlayerTarget?: boolean;
}

export interface ChatMessage {
  id: string;
  channel: 'local' | 'world' | 'system';
  senderId?: string;
  senderName: string;
  text: string;
  timestamp: number;
}
