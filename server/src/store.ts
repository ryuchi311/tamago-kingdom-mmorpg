import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeDerivedStats,
  EMPTY_CARDS,
  EMPTY_REFINES,
  getBaseExpForNextLevel,
  getJobExpForNextLevel,
  JOBS,
  MAPS,
  SKILLS,
  type JobId,
  type LeaderboardEntry,
  type MapId,
  type PlayerState,
} from '@tamago/shared';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SAVE_FILE = path.join(DATA_DIR, 'characters.json');
const PIN_FILE = path.join(DATA_DIR, 'pins.json');

interface PinRecord {
  salt: string;
  hash: string;
}

function hashPin(pin: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
}

export class CharacterStore {
  private characters = new Map<string, PlayerState>();
  private pins = new Map<string, PinRecord>();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.load();
  }

  private migrateCharacter(char: PlayerState): PlayerState {
    const key = char.name.toLowerCase();
    if (!char.equipmentRefines) char.equipmentRefines = { ...EMPTY_REFINES };
    if (!char.equipmentCards) char.equipmentCards = { ...EMPTY_CARDS };
    if (!Array.isArray(char.ownedPets)) char.ownedPets = [];
    if (char.activePetId === undefined) char.activePetId = null;
    if (typeof char.highestTowerFloor !== 'number') char.highestTowerFloor = 0;

    if (!Array.isArray(char.discoveredMaps) || char.discoveredMaps.length === 0) {
      const discovered = new Set<MapId>(['tamago_town', 'sunny_field', 'endless_tower']);
      if (MAPS[char.mapId]) discovered.add(char.mapId);
      char.discoveredMaps = Array.from(discovered);
    } else if (!char.discoveredMaps.includes('endless_tower')) {
      char.discoveredMaps.push('endless_tower');
    }

    if (!MAPS[char.mapId] || char.mapId === 'endless_tower') {
      char.mapId = 'tamago_town';
      char.x = MAPS.tamago_town.spawnX;
      char.y = MAPS.tamago_town.spawnY;
    }
    if (!MAPS[char.saveMapId]) char.saveMapId = 'tamago_town';

    char.hasPin = this.pins.has(key);
    char.derived = computeDerivedStats(
      char.job,
      char.baseLv,
      char.stats,
      char.equipment,
      char.buffs,
      Date.now(),
      char.equipmentRefines,
      char.equipmentCards,
      char.learnedSkills,
      char.activePetId,
    );
    char.hp = Math.min(char.hp, char.derived.maxHp);
    char.sp = Math.min(char.sp, char.derived.maxSp);
    char.castingSkillId = null;
    char.castEndTime = 0;
    char.coopBonusPct = 0;
    return char;
  }

  private load(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(PIN_FILE)) {
        const rawPins = JSON.parse(fs.readFileSync(PIN_FILE, 'utf-8')) as Record<string, PinRecord>;
        for (const [k, v] of Object.entries(rawPins)) {
          this.pins.set(k.toLowerCase(), v);
        }
      }
      if (!fs.existsSync(SAVE_FILE)) return;
      const raw = fs.readFileSync(SAVE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, PlayerState>;
      for (const [key, char] of Object.entries(parsed)) {
        this.characters.set(key.toLowerCase(), this.migrateCharacter(char));
      }
      console.log(`[Store] Loaded & migrated ${this.characters.size} saved Tamago characters.`);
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

      const pinObj: Record<string, PinRecord> = {};
      for (const [key, rec] of this.pins.entries()) {
        pinObj[key] = rec;
      }
      const tmpPin = `${PIN_FILE}.tmp`;
      fs.writeFileSync(tmpPin, JSON.stringify(pinObj, null, 2), 'utf-8');
      fs.renameSync(tmpPin, PIN_FILE);
    } catch (err) {
      console.error('[Store] Failed to save characters:', err);
    }
  }

  public verifyOrRegisterPin(rawName: string, rawPin?: string): { ok: boolean; error?: string } {
    const cleanName = rawName.trim().slice(0, 18) || 'TamagoChick';
    const key = cleanName.toLowerCase();
    const cleanPin = (rawPin ?? '').trim().slice(0, 16);
    const existingPin = this.pins.get(key);

    if (existingPin) {
      if (!cleanPin) {
        return { ok: false, error: `🔒 "${cleanName}" is PIN-protected! Enter your PIN to log in.` };
      }
      if (hashPin(cleanPin, existingPin.salt) !== existingPin.hash) {
        return { ok: false, error: `❌ Incorrect PIN for "${cleanName}". Please try again!` };
      }
      return { ok: true };
    }

    // New character or previously unprotected character registering an optional PIN
    if (cleanPin.length >= 4 && !this.characters.has(key)) {
      const salt = crypto.randomBytes(8).toString('hex');
      this.pins.set(key, { salt, hash: hashPin(cleanPin, salt) });
      this.scheduleSave();
    }
    return { ok: true };
  }

  public setPinForCharacter(charKey: string, rawPin: string): { ok: boolean; message: string } {
    const key = charKey.toLowerCase();
    const clean = rawPin.trim().slice(0, 16);
    if (!clean) {
      this.pins.delete(key);
      const ch = this.characters.get(key);
      if (ch) ch.hasPin = false;
      this.scheduleSave();
      return { ok: true, message: '🔓 PIN protection removed from your character.' };
    }
    if (clean.length < 4) {
      return { ok: false, message: 'PIN must be at least 4 characters (digits or letters).' };
    }
    const salt = crypto.randomBytes(8).toString('hex');
    this.pins.set(key, { salt, hash: hashPin(clean, salt) });
    const ch = this.characters.get(key);
    if (ch) ch.hasPin = true;
    this.scheduleSave();
    return { ok: true, message: '🔒 Character PIN updated! Your chick is now protected.' };
  }

  public getLeaderboard(): LeaderboardEntry[] {
    const list: LeaderboardEntry[] = [];
    for (const c of this.characters.values()) {
      list.push({
        name: c.name,
        job: c.job,
        baseLv: c.baseLv,
        highestTowerFloor: c.highestTowerFloor ?? 0,
      });
    }
    list.sort((a, b) => b.highestTowerFloor - a.highestTowerFloor || b.baseLv - a.baseLv);
    return list.slice(0, 12);
  }

  public getOrCreate(rawName: string, requestedJob: JobId = 'novice'): PlayerState {
    const cleanName = rawName.trim().slice(0, 18) || 'TamagoChick';
    const key = cleanName.toLowerCase();
    const existing = this.characters.get(key);
    if (existing) {
      this.migrateCharacter(existing);
      if (existing.hp <= 0) existing.hp = Math.floor(existing.derived.maxHp * 0.6);
      return existing;
    }

    const job: JobId = JOBS[requestedJob] ? requestedJob : 'novice';
    const jobDef = JOBS[job];
    const spawnMap = MAPS.tamago_town;

    const stats = { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 };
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
    const equipmentRefines = { ...EMPTY_REFINES };
    const equipmentCards = { ...EMPTY_CARDS };

    const learnedSkills: Record<string, number> = { first_aid: 1 };
    const hotbar: (string | null)[] = new Array(9).fill(null);
    const jobSkills = Object.values(SKILLS).filter((s) => s.job === job && !s.isPassive);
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

    const derived = computeDerivedStats(
      job,
      1,
      stats,
      equipment,
      undefined,
      Date.now(),
      equipmentRefines,
      equipmentCards,
      learnedSkills,
      null,
    );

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
      skillPoints: 3,
      stats,
      derived,
      hp: derived.maxHp,
      sp: derived.maxSp,
      zeny: 450,
      inventory: [
        { itemId: 'red_potion', quantity: 10 },
        { itemId: 'blue_potion', quantity: 5 },
        { itemId: 'butterfly_wing', quantity: 2 },
        { itemId: 'phracon', quantity: 2 },
      ],
      equipment,
      equipmentRefines,
      equipmentCards,
      discoveredMaps: ['tamago_town', 'sunny_field', 'endless_tower'],
      learnedSkills,
      hotbar,
      quests: {},
      saveMapId: 'tamago_town',
      castingSkillId: null,
      castEndTime: 0,
      buffs: {},
      coopBonusPct: 0,
      ownedPets: [],
      activePetId: null,
      highestTowerFloor: 0,
      hasPin: this.pins.has(key),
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
