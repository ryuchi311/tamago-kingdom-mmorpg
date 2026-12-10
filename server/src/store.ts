import fs from 'node:fs';
import path from 'node:path';
import {
  computeDerivedStats,
  getBaseExpForNextLevel,
  getJobExpForNextLevel,
  JOBS,
  MAPS,
  SKILLS,
  type JobId,
  type PlayerState,
} from '@tamago/shared';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SAVE_FILE = path.join(DATA_DIR, 'characters.json');

export class CharacterStore {
  private characters = new Map<string, PlayerState>();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(SAVE_FILE)) return;
      const raw = fs.readFileSync(SAVE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, PlayerState>;
      for (const [key, char] of Object.entries(parsed)) {
        // Recompute derived stats in case balance changed
        char.derived = computeDerivedStats(char.job, char.baseLv, char.stats, char.equipment, char.buffs);
        char.hp = Math.min(char.hp, char.derived.maxHp);
        char.sp = Math.min(char.sp, char.derived.maxSp);
        char.castingSkillId = null;
        char.castEndTime = 0;
        this.characters.set(key.toLowerCase(), char);
      }
      console.log(`[Store] Loaded ${this.characters.size} saved Tamago characters.`);
    } catch (err) {
      console.warn('[Store] Could not read characters.json, starting fresh:', err);
    }
  }

  public scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 800);
  }

  public flush(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, PlayerState> = {};
      for (const [key, char] of this.characters.entries()) {
        obj[key] = char;
      }
      const tmp = `${SAVE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf-8');
      fs.renameSync(tmp, SAVE_FILE);
    } catch (err) {
      console.error('[Store] Failed to save characters:', err);
    }
  }

  public getOrCreate(rawName: string, requestedJob: JobId = 'novice'): PlayerState {
    const cleanName = rawName.trim().slice(0, 18) || 'TamagoChick';
    const key = cleanName.toLowerCase();
    const existing = this.characters.get(key);
    if (existing) {
      existing.derived = computeDerivedStats(existing.job, existing.baseLv, existing.stats, existing.equipment, existing.buffs);
      if (existing.hp <= 0) existing.hp = Math.floor(existing.derived.maxHp * 0.6);
      return existing;
    }

    const job: JobId = JOBS[requestedJob] ? requestedJob : 'novice';
    const jobDef = JOBS[job];
    const spawnMap = MAPS.tamago_town;

    const stats = { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 };
    // Subtle tailored starter stats for non-novice starter picks
    if (job === 'swordsman') { stats.str = 8; stats.vit = 7; }
    else if (job === 'acolyte') { stats.int = 8; stats.vit = 6; }
    else if (job === 'archer') { stats.dex = 8; stats.agi = 7; }
    else if (job === 'mage') { stats.int = 9; stats.dex = 6; }
    else if (job === 'merchant') { stats.str = 7; stats.luk = 7; }
    else if (job === 'thief') { stats.agi = 8; stats.luk = 7; }
    else if (job === 'crusader') { stats.vit = 8; stats.str = 7; stats.int = 6; }

    const equipment = {
      weapon: jobDef.starterWeapon,
      armor: 'cotton_tunic',
      headgear: null,
      accessory: null,
    };

    const learnedSkills: Record<string, number> = { first_aid: 1 };
    const hotbar: (string | null)[] = new Array(9).fill(null);
    const jobSkills = Object.values(SKILLS).filter((s) => s.job === job);
    for (const s of jobSkills) {
      learnedSkills[s.id] = 1;
    }
    if (jobSkills[0]) hotbar[0] = `skill:${jobSkills[0].id}`;
    if (jobSkills[1]) hotbar[1] = `skill:${jobSkills[1].id}`;
    if (jobSkills[2]) hotbar[2] = `skill:${jobSkills[2].id}`;
    hotbar[3] = 'skill:first_aid';
    hotbar[4] = 'item:red_potion';
    hotbar[5] = 'item:blue_potion';
    hotbar[6] = 'item:butterfly_wing';

    const derived = computeDerivedStats(job, 1, stats, equipment);

    const fresh: PlayerState = {
      id: key,
      name: cleanName,
      job,
      mapId: 'tamago_town',
      x: spawnMap.spawnX + (Math.random() * 80 - 40),
      y: spawnMap.spawnY + (Math.random() * 50 - 25),
      targetX: spawnMap.spawnX,
      targetY: spawnMap.spawnY,
      dir: 'front',
      flipX: false,
      sitting: false,
      baseLv: 1,
      baseExp: 0,
      baseExpNext: getBaseExpForNextLevel(1),
      jobLv: 1,
      jobExp: 0,
      jobExpNext: getJobExpForNextLevel(1),
      statPoints: 12,
      skillPoints: 2,
      stats,
      derived,
      hp: derived.maxHp,
      sp: derived.maxSp,
      zeny: 350,
      inventory: [
        { itemId: 'red_potion', quantity: 10 },
        { itemId: 'blue_potion', quantity: 5 },
        { itemId: 'butterfly_wing', quantity: 2 },
      ],
      equipment,
      learnedSkills,
      hotbar,
      quests: {},
      saveMapId: 'tamago_town',
      castingSkillId: null,
      castEndTime: 0,
      buffs: {},
    };

    this.characters.set(key, fresh);
    this.scheduleSave();
    return fresh;
  }

  public savePlayer(player: PlayerState): void {
    this.characters.set(player.name.toLowerCase(), player);
    this.scheduleSave();
  }
}
