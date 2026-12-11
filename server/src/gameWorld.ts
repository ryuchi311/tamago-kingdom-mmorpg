import crypto from 'node:crypto';
import {
  computeDerivedStats,
  CRAFT_RECIPES,
  getBaseExpForNextLevel,
  getElementMultiplier,
  getJobExpForNextLevel,
  getJobTrialQuest,
  getRefineCost,
  getRefineSuccessRate,
  getSkillEffectiveCooldown,
  getSkillEffectiveMultiplier,
  getStatUpgradeCost,
  getTowerFloorDef,
  ITEMS,
  JOBS,
  MAPS,
  MONSTERS,
  PETS,
  QUESTS,
  SCOUT_SHOP_STOCK,
  SHOP_STOCK,
  SKILLS,
  type BossStatusEntry,
  type BossTelegraphEvent,
  type ChatMessage,
  type CombatEvent,
  type Direction,
  type ElementType,
  type EquipSlot,
  type GroundLoot,
  type JobId,
  type LeaderboardEntry,
  type MapId,
  type MonsterId,
  type MonsterInstance,
  type PetId,
  type PlayerState,
  type PublicPlayer,
  type StatKey,
  type TowerStatePayload,
} from '@tamago/shared';
import type { CharacterStore } from './store';

interface RuntimePlayer {
  socketId: string;
  state: PlayerState;
  moveInput: { dx: number; dy: number } | null;
  targetMonsterUid: string | null;
  lastAttackTime: number;
  skillCooldowns: Record<string, number>;
  pendingCast: {
    skillId: string;
    targetUid: string | null;
    endTime: number;
  } | null;
  lastRegenTime: number;
  lastPortalTime: number;
  lastActivityAt: number;
}

interface PendingTelegraph {
  uid: string;
  x: number;
  y: number;
  radius: number;
  damageMult: number;
  label: string;
  color: string;
  resolveAt: number;
}

interface RuntimeMonster extends MonsterInstance {
  spawnX: number;
  spawnY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  wanderTargetX: number;
  wanderTargetY: number;
  nextWanderTime: number;
  lastAttackTime: number;
  lastTelegraphTime: number;
  pendingTelegraph: PendingTelegraph | null;
  summonedAdds: boolean;
  isTemporaryAdd?: boolean;
  respawnAt: number;
}

export interface WorldCallbacks {
  emitToSocket: (socketId: string, event: string, payload: unknown) => void;
  emitToMap: (mapId: MapId, event: string, payload: unknown) => void;
  emitAll: (event: string, payload: unknown) => void;
  disconnectSocket?: (socketId: string) => void;
}

const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // 1 hour inactivity timeout

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function directionFromDelta(dx: number, dy: number): { dir: Direction; flipX: boolean } {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < 0.01 && absY < 0.01) return { dir: 'front', flipX: false };
  if (dy < 0 && absY > absX * 1.15) return { dir: 'back', flipX: false };
  if (dy > 0 && absY > absX * 1.5) return { dir: 'front', flipX: false };
  if (dy > 0 && absX >= absY * 0.4 && absX <= absY * 1.6) {
    return { dir: 'threequarter', flipX: dx < 0 };
  }
  return { dir: 'side', flipX: dx < 0 };
}

export class GameWorld {
  private players = new Map<string, RuntimePlayer>();
  private monsters = new Map<string, RuntimeMonster>();
  private loots = new Map<string, GroundLoot>();
  private tickHandle: NodeJS.Timeout | null = null;
  private lastTickTime = Date.now();
  private tickCount = 0;
  private towerFloor = 1;
  private towerCleared = false;
  private towerActive = false;

  constructor(
    private store: CharacterStore,
    private cb: WorldCallbacks,
  ) {
    this.initMonsters();
  }

  private initMonsters(): void {
    for (const map of Object.values(MAPS)) {
      for (const spawner of map.monsterSpawns) {
        const def = MONSTERS[spawner.defId];
        for (let i = 0; i < spawner.count; i++) {
          const sx = spawner.minX + Math.random() * (spawner.maxX - spawner.minX);
          const sy = spawner.minY + Math.random() * (spawner.maxY - spawner.minY);
          const uid = `mob_${map.id}_${spawner.defId}_${i}`;
          this.monsters.set(uid, {
            uid,
            defId: spawner.defId,
            name: def.name,
            level: def.level,
            element: def.element,
            mapId: map.id,
            x: sx,
            y: sy,
            hp: def.maxHp,
            maxHp: def.maxHp,
            flipX: Math.random() < 0.5,
            isMvp: def.isMvp,
            isMiniBoss: def.isMiniBoss,
            state: 'idle',
            targetPlayerId: null,
            spawnX: sx,
            spawnY: sy,
            minX: spawner.minX,
            maxX: spawner.maxX,
            minY: spawner.minY,
            maxY: spawner.maxY,
            wanderTargetX: sx,
            wanderTargetY: sy,
            nextWanderTime: Date.now() + 1000 + Math.random() * 3500,
            lastAttackTime: 0,
            lastTelegraphTime: 0,
            pendingTelegraph: null,
            summonedAdds: false,
            respawnAt: 0,
          });
        }
      }
    }
  }

  public start(): void {
    if (this.tickHandle) return;
    this.lastTickTime = Date.now();
    this.tickHandle = setInterval(() => this.tick(), 33);
  }

  public stop(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    this.store.flush();
  }

  public getBossStatuses(): BossStatusEntry[] {
    const now = Date.now();
    const out: BossStatusEntry[] = [];
    for (const m of this.monsters.values()) {
      if (!m.isMvp && !m.isMiniBoss) continue;
      out.push({
        defId: m.defId,
        name: m.name,
        level: m.level,
        mapId: m.mapId,
        mapName: MAPS[m.mapId].name.split(' (')[0],
        isMvp: Boolean(m.isMvp),
        alive: m.state !== 'dead',
        respawnInSec: m.state === 'dead' ? Math.max(1, Math.ceil((m.respawnAt - now) / 1000)) : 0,
      });
    }
    out.sort((a, b) => a.level - b.level);
    return out;
  }

  public toPublicPlayer(p: PlayerState): PublicPlayer {
    return {
      id: p.id,
      name: p.name,
      job: p.job,
      mapId: p.mapId,
      x: Math.round(p.x),
      y: Math.round(p.y),
      targetX: Math.round(p.targetX),
      targetY: Math.round(p.targetY),
      dir: p.dir,
      flipX: p.flipX,
      sitting: p.sitting,
      baseLv: p.baseLv,
      hp: p.hp,
      maxHp: p.derived.maxHp,
      weaponRefine: p.equipmentRefines?.weapon ?? 0,
      headgearId: p.equipment.headgear,
      activePetId: p.activePetId ?? null,
      castingSkillId: p.castingSkillId,
      castEndTime: p.castEndTime,
      buffs: p.buffs,
    };
  }

  public getTowerState(): TowerStatePayload {
    const def = getTowerFloorDef(this.towerFloor);
    let rem = 0;
    for (const m of this.monsters.values()) {
      if (m.mapId === 'endless_tower' && m.state !== 'dead') rem++;
    }
    return {
      floor: this.towerFloor,
      title: def.title,
      isBossFloor: def.isBossFloor,
      remainingMobs: rem,
      cleared: this.towerCleared,
    };
  }

  public getLeaderboard(): LeaderboardEntry[] {
    return this.store.getLeaderboard();
  }

  private spawnTowerFloor(floor: number): void {
    // Clear existing tower mobs
    for (const [uid, m] of this.monsters.entries()) {
      if (m.mapId === 'endless_tower') this.monsters.delete(uid);
    }
    this.towerFloor = Math.max(1, Math.min(20, floor));
    this.towerCleared = false;
    this.towerActive = true;
    const def = getTowerFloorDef(this.towerFloor);
    let idx = 0;
    for (const group of def.mobs) {
      const mDef = MONSTERS[group.defId];
      if (!mDef) continue;
      for (let i = 0; i < group.count; i++) {
        idx++;
        const uid = `tower_f${this.towerFloor}_${group.defId}_${idx}`;
        const sx = 280 + Math.random() * 640;
        const sy = 210 + Math.random() * 380;
        // Scale tower mob stats smoothly with floor!
        const floorMult = 1 + (this.towerFloor - 1) * 0.08;
        const scaledHp = Math.floor(mDef.maxHp * floorMult);
        this.monsters.set(uid, {
          uid,
          defId: group.defId,
          name: `${mDef.name} [${this.towerFloor}F]`,
          level: Math.max(mDef.level, this.towerFloor + 1),
          element: mDef.element,
          mapId: 'endless_tower',
          x: sx,
          y: sy,
          hp: scaledHp,
          maxHp: scaledHp,
          flipX: Math.random() < 0.5,
          isMvp: mDef.isMvp,
          isMiniBoss: mDef.isMiniBoss,
          state: 'idle',
          targetPlayerId: null,
          spawnX: sx,
          spawnY: sy,
          minX: 160,
          maxX: 1040,
          minY: 160,
          maxY: 740,
          wanderTargetX: sx,
          wanderTargetY: sy,
          nextWanderTime: Date.now() + 800,
          lastAttackTime: 0,
          lastTelegraphTime: 0,
          pendingTelegraph: null,
          summonedAdds: false,
          isTemporaryAdd: true,
          respawnAt: 0,
        });
      }
    }
    this.cb.emitToMap('endless_tower', 'tower:state', this.getTowerState());
  }

  public handleTowerAction(socketId: string, action: 'next' | 'restart' | 'jump', floor?: number): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.mapId !== 'endless_tower') return;
    if (action === 'restart') {
      this.spawnTowerFloor(1);
      this.sendNotice(rp, '🏆 Endless Tower reset to Floor 1F! Good luck!');
    } else if (action === 'next') {
      if (!this.towerCleared) {
        this.sendNotice(rp, 'Defeat all remaining monsters on this floor first!');
        return;
      }
      const nextFloor = this.towerFloor >= 20 ? 1 : this.towerFloor + 1;
      this.spawnTowerFloor(nextFloor);
      this.cb.emitToMap('endless_tower', 'chat:message', {
        id: crypto.randomUUID().slice(0, 8),
        channel: 'system',
        senderName: 'Endless Tower',
        text: `⚔️ Floor ${nextFloor}F (${getTowerFloorDef(nextFloor).title}) has begun!`,
        timestamp: Date.now(),
      } satisfies ChatMessage);
    } else if (action === 'jump' && floor) {
      const maxAllowed = Math.min(20, Math.max(1, rp.state.highestTowerFloor + 1));
      const targetFloor = Math.max(1, Math.min(maxAllowed, floor));
      this.spawnTowerFloor(targetFloor);
    }
  }

  public addPlayer(socketId: string, name: string, starterJob: JobId, pin?: string): RuntimePlayer | null {
    const auth = this.store.verifyOrRegisterPin(name, pin);
    if (!auth.ok) {
      this.cb.emitToSocket(socketId, 'auth:error', { message: auth.error });
      return null;
    }

    const cleanKey = (name.trim().slice(0, 18) || 'TamagoChick').toLowerCase();
    for (const [sid, rp] of this.players.entries()) {
      if (rp.state.id === cleanKey) {
        this.removePlayer(sid);
      }
    }

    const state = this.store.getOrCreate(name, starterJob);
    state.targetX = state.x;
    state.targetY = state.y;
    state.castingSkillId = null;
    state.castEndTime = 0;
    this.refreshCollectAndExploreQuests(state);

    const rp: RuntimePlayer = {
      socketId,
      state,
      moveInput: null,
      targetMonsterUid: null,
      lastAttackTime: 0,
      skillCooldowns: {},
      pendingCast: null,
      lastRegenTime: Date.now(),
      lastPortalTime: Date.now(),
      lastActivityAt: Date.now(),
    };

    this.players.set(socketId, rp);
    this.sendFullState(rp);
    this.broadcastSystem(`${state.name} (${JOBS[state.job].name}) entered Tamago Kingdom!`);
    return rp;
  }

  public removePlayer(socketId: string): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    this.store.savePlayer(rp.state);
    this.players.delete(socketId);
    this.cb.emitToMap(rp.state.mapId, 'player:left', { id: rp.state.id });
  }

  public getPlayer(socketId: string): RuntimePlayer | undefined {
    return this.players.get(socketId);
  }

  public sendFullState(rp: RuntimePlayer): void {
    const mapId = rp.state.mapId;
    this.cb.emitToSocket(rp.socketId, 'world:init', {
      self: rp.state,
      players: this.getPublicPlayersOnMap(mapId),
      monsters: this.getMonstersOnMap(mapId),
      loots: this.getLootsOnMap(mapId),
    });
    this.cb.emitToSocket(rp.socketId, 'world:boss_status', this.getBossStatuses());
    this.cb.emitToSocket(rp.socketId, 'world:leaderboard', this.getLeaderboard());
    if (mapId === 'endless_tower') {
      this.cb.emitToSocket(rp.socketId, 'tower:state', this.getTowerState());
    }
  }

  public getPublicPlayersOnMap(mapId: MapId): PublicPlayer[] {
    const out: PublicPlayer[] = [];
    for (const rp of this.players.values()) {
      if (rp.state.mapId === mapId) {
        out.push(this.toPublicPlayer(rp.state));
      }
    }
    return out;
  }

  public getMonstersOnMap(mapId: MapId): MonsterInstance[] {
    const out: MonsterInstance[] = [];
    for (const m of this.monsters.values()) {
      if (m.mapId === mapId && m.state !== 'dead') {
        out.push({
          uid: m.uid,
          defId: m.defId,
          name: m.name,
          level: m.level,
          element: m.element,
          mapId: m.mapId,
          x: Math.round(m.x),
          y: Math.round(m.y),
          hp: m.hp,
          maxHp: m.maxHp,
          flipX: m.flipX,
          isMvp: m.isMvp,
          isMiniBoss: m.isMiniBoss,
          state: m.state,
          targetPlayerId: m.targetPlayerId,
        });
      }
    }
    return out;
  }

  public getLootsOnMap(mapId: MapId): GroundLoot[] {
    const out: GroundLoot[] = [];
    for (const l of this.loots.values()) {
      if (l.mapId === mapId) out.push(l);
    }
    return out;
  }

  public handleMoveTo(socketId: string, x: number, y: number): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    rp.lastActivityAt = Date.now();
    const map = MAPS[rp.state.mapId];
    rp.state.sitting = false;
    rp.moveInput = null;
    rp.targetMonsterUid = null;
    rp.pendingCast = null;
    rp.state.castingSkillId = null;
    rp.state.targetX = clamp(x, 45, map.width - 45);
    rp.state.targetY = clamp(y, 55, map.height - 45);
  }

  public handleMoveDir(socketId: string, dx: number, dy: number): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    rp.lastActivityAt = Date.now();
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
      rp.moveInput = null;
      rp.state.targetX = rp.state.x;
      rp.state.targetY = rp.state.y;
    } else {
      rp.state.sitting = false;
      rp.targetMonsterUid = null;
      rp.pendingCast = null;
      rp.state.castingSkillId = null;
      const len = Math.hypot(dx, dy);
      rp.moveInput = { dx: dx / len, dy: dy / len };
    }
  }

  public handleToggleSit(socketId: string): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    rp.state.sitting = !rp.state.sitting;
    if (rp.state.sitting) {
      rp.moveInput = null;
      rp.targetMonsterUid = null;
      rp.state.targetX = rp.state.x;
      rp.state.targetY = rp.state.y;
    }
    this.syncSelf(rp);
  }

  public handleAttackMonster(socketId: string, monsterUid: string): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    rp.lastActivityAt = Date.now();
    const m = this.monsters.get(monsterUid);
    if (!m || m.mapId !== rp.state.mapId || m.state === 'dead') return;
    rp.state.sitting = false;
    rp.moveInput = null;
    rp.targetMonsterUid = monsterUid;

    // Trigger immediate first attack if already in range & off cooldown (0ms wait!)
    const now = Date.now();
    const s = rp.state;
    const range = JOBS[s.job].attackRange;
    if (dist(s.x, s.y, m.x, m.y) <= range && now - rp.lastAttackTime >= s.derived.attackCooldownMs) {
      rp.lastAttackTime = now;
      s.targetX = s.x;
      s.targetY = s.y;
      const facing = directionFromDelta(m.x - s.x, m.y - s.y);
      s.dir = facing.dir;
      s.flipX = facing.flipX;
      const isCaster = s.job === 'mage' || s.job === 'acolyte';
      const autoEl: ElementType =
        s.job === 'acolyte' || s.job === 'crusader' ? 'holy' : s.job === 'mage' ? 'fire' : 'neutral';
      const vfx =
        s.job === 'archer' ? 'arrow' : s.job === 'mage' ? 'fire' : s.job === 'acolyte' ? 'holy' : 'slash';
      const isDouble = Math.random() * 100 < (s.derived.doubleAttackChance ?? 0);
      this.applyPlayerDamageToMonster(rp, m, isDouble ? 1.75 : 1.0, isCaster, autoEl, vfx);
      if (isDouble) {
        this.emitCombatEvent({
          type: 'skill',
          mapId: s.mapId,
          sourceId: s.id,
          x: m.x,
          y: m.y,
          label: '⚡ DOUBLE!',
          vfx: 'slash',
        });
      }
    }
  }

  public handleCastSkill(socketId: string, skillId: string, targetUid: string | null): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    rp.lastActivityAt = Date.now();
    const skill = SKILLS[skillId];
    if (!skill || skill.isPassive) return;
    if (!rp.state.learnedSkills[skillId]) {
      this.sendNotice(rp, `You haven't learned ${skill.name} yet.`);
      return;
    }
    const now = Date.now();
    if ((rp.skillCooldowns[skillId] ?? 0) > now) return;
    if (rp.state.sp < skill.spCost) {
      this.sendNotice(rp, 'Not enough SP! Sit down (X) or drink a Blue Potion.');
      return;
    }
    if (skill.zenyCost && rp.state.zeny < skill.zenyCost) {
      this.sendNotice(rp, `Need ${skill.zenyCost} Zeny for ${skill.name}!`);
      return;
    }

    let resolvedTargetUid = targetUid ?? rp.targetMonsterUid;
    if (skill.targetType === 'enemy' || skill.targetType === 'aoe_enemy') {
      let target = resolvedTargetUid ? this.monsters.get(resolvedTargetUid) : undefined;
      if (!target || target.mapId !== rp.state.mapId || target.state === 'dead') {
        let bestDist = skill.range + 115;
        let best: RuntimeMonster | undefined;
        for (const m of this.monsters.values()) {
          if (m.mapId !== rp.state.mapId || m.state === 'dead') continue;
          const d = dist(rp.state.x, rp.state.y, m.x, m.y);
          if (d < bestDist) {
            bestDist = d;
            best = m;
          }
        }
        target = best;
        resolvedTargetUid = best?.uid ?? null;
      }
      if (!target) {
        this.sendNotice(rp, 'No monster in range!');
        return;
      }
      if (dist(rp.state.x, rp.state.y, target.x, target.y) > skill.range + 45) {
        rp.targetMonsterUid = target.uid;
        rp.state.targetX = target.x;
        rp.state.targetY = target.y;
        this.sendNotice(rp, `Moving closer to cast ${skill.name}...`);
        return;
      }
      const facing = directionFromDelta(target.x - rp.state.x, target.y - rp.state.y);
      rp.state.dir = facing.dir;
      rp.state.flipX = facing.flipX;
    }

    rp.state.sitting = false;
    rp.moveInput = null;
    rp.state.targetX = rp.state.x;
    rp.state.targetY = rp.state.y;

    if (skill.castTimeMs > 0) {
      const dexReduction = Math.max(0.45, 1 - rp.state.stats.dex * 0.012);
      const actualCastMs = Math.floor(skill.castTimeMs * dexReduction);
      rp.pendingCast = {
        skillId,
        targetUid: resolvedTargetUid,
        endTime: now + actualCastMs,
      };
      rp.state.castingSkillId = skillId;
      rp.state.castEndTime = now + actualCastMs;
      this.syncSelf(rp);
    } else {
      this.executeSkill(rp, skillId, resolvedTargetUid);
    }
  }

  private executeSkill(rp: RuntimePlayer, skillId: string, targetUid: string | null): void {
    const skill = SKILLS[skillId];
    if (!skill) return;
    const now = Date.now();
    if (rp.state.sp < skill.spCost) return;
    if (skill.zenyCost && rp.state.zeny < skill.zenyCost) return;

    const skillLv = rp.state.learnedSkills[skillId] ?? 1;
    const effMult = getSkillEffectiveMultiplier(skill, skillLv);
    const effCd = getSkillEffectiveCooldown(skill, skillLv);

    rp.state.sp -= skill.spCost;
    if (skill.zenyCost) rp.state.zeny -= skill.zenyCost;
    rp.skillCooldowns[skillId] = now + effCd;
    rp.pendingCast = null;
    rp.state.castingSkillId = null;
    rp.state.castEndTime = 0;

    if (skill.isHeal) {
      const healAmount = Math.floor(
        (rp.state.baseLv * 10 + rp.state.stats.int * 7 + rp.state.derived.matk * 1.5 + 32) * effMult,
      );
      rp.state.hp = Math.min(rp.state.derived.maxHp, rp.state.hp + healAmount);
      this.emitCombatEvent({
        type: 'heal',
        mapId: rp.state.mapId,
        sourceId: rp.state.id,
        targetId: rp.state.id,
        x: rp.state.x,
        y: rp.state.y,
        amount: healAmount,
        label: skill.name,
        vfx: 'heal',
        isPlayerTarget: true,
      });
      this.syncSelf(rp);
      return;
    }

    if (skill.isBuff) {
      rp.state.buffs = {
        ...rp.state.buffs,
        blessingUntil: now + 45000,
        agiUpUntil: now + 45000,
      };
      this.recomputeStats(rp);
      this.emitCombatEvent({
        type: 'buff',
        mapId: rp.state.mapId,
        sourceId: rp.state.id,
        targetId: rp.state.id,
        x: rp.state.x,
        y: rp.state.y,
        label: `${skill.name}!`,
        vfx: 'buff',
        isPlayerTarget: true,
      });
      this.syncSelf(rp);
      return;
    }

    const hitTargets: RuntimeMonster[] = [];
    let effectX = rp.state.x;
    let effectY = rp.state.y;

    if (skill.targetType === 'aoe_self') {
      for (const m of this.monsters.values()) {
        if (m.mapId !== rp.state.mapId || m.state === 'dead') continue;
        if (dist(rp.state.x, rp.state.y, m.x, m.y) <= skill.range) {
          hitTargets.push(m);
        }
      }
    } else if (skill.targetType === 'enemy' || skill.targetType === 'aoe_enemy') {
      const primary = targetUid ? this.monsters.get(targetUid) : undefined;
      if (primary && primary.mapId === rp.state.mapId && primary.state !== 'dead') {
        effectX = primary.x;
        effectY = primary.y;
        if (skill.targetType === 'enemy') {
          hitTargets.push(primary);
        } else {
          for (const m of this.monsters.values()) {
            if (m.mapId !== rp.state.mapId || m.state === 'dead') continue;
            if (dist(primary.x, primary.y, m.x, m.y) <= 145) {
              hitTargets.push(m);
            }
          }
        }
      }
    }

    this.emitCombatEvent({
      type: 'skill',
      mapId: rp.state.mapId,
      sourceId: rp.state.id,
      x: effectX,
      y: effectY,
      label: `${skill.name}!`,
      vfx: skill.vfx,
    });

    for (const target of hitTargets) {
      this.applyPlayerDamageToMonster(rp, target, effMult, skill.isMagic, skill.element, skill.vfx);
    }

    this.syncSelf(rp);
  }

  private applyPlayerDamageToMonster(
    rp: RuntimePlayer,
    monster: RuntimeMonster,
    multiplier: number,
    isMagic: boolean,
    attackElement: ElementType,
    vfx?: CombatEvent['vfx'],
  ): void {
    const def = MONSTERS[monster.defId];
    const d = rp.state.derived;
    const isCrit = !isMagic && Math.random() * 100 < d.crit;

    if (!isMagic && !isCrit) {
      const hitChance = clamp(88 + (d.hit - (80 + def.flee)), 45, 98);
      if (Math.random() * 100 > hitChance) {
        this.emitCombatEvent({
          type: 'miss',
          mapId: monster.mapId,
          sourceId: rp.state.id,
          targetId: monster.uid,
          x: monster.x,
          y: monster.y,
        });
        return;
      }
    }

    const basePower = isMagic
      ? d.matk + (rp.state.job === 'crusader' ? d.atk * 0.55 : 0)
      : d.atk + (rp.state.job === 'crusader' && vfx === 'grand_cross' ? d.matk * 0.55 : 0);

    const elemMult = getElementMultiplier(attackElement, def.element);
    const bossMult = def.isMvp || def.isMiniBoss ? 1 + (d.bossDmgPct ?? 0) / 100 : 1;
    const variance = 0.9 + Math.random() * 0.22;

    let dmg = Math.floor(basePower * multiplier * elemMult * bossMult * variance);
    if (isCrit) {
      dmg = Math.floor(dmg * 1.48);
    } else {
      dmg = Math.max(1, dmg - Math.floor(def.def * (isMagic ? 0.42 : 0.85)));
    }

    monster.hp = Math.max(0, monster.hp - dmg);
    monster.targetPlayerId = rp.state.id;
    monster.state = 'chase';

    // Assist AI! Nearby allies of the same species rush in!
    if (def.assistRange && def.assistRange > 0) {
      for (const ally of this.monsters.values()) {
        if (ally.uid === monster.uid || ally.mapId !== monster.mapId || ally.state === 'dead') continue;
        if (ally.defId === monster.defId && !ally.targetPlayerId) {
          if (dist(monster.x, monster.y, ally.x, ally.y) <= def.assistRange) {
            ally.targetPlayerId = rp.state.id;
            ally.state = 'chase';
          }
        }
      }
    }

    // Half-HP Boss Summon Phase (e.g. Emperor Bapho-Chick summons 2 Shadow Batlings!)
    if (def.summonAtHalfHp && !monster.summonedAdds && monster.hp > 0 && monster.hp <= monster.maxHp * 0.5) {
      monster.summonedAdds = true;
      this.summonBossAdds(monster, def.summonAtHalfHp, rp.state.id);
    }

    const elementNote = elemMult >= 1.35 ? 'weakness' : elemMult <= 0.75 ? 'resist' : undefined;
    this.emitCombatEvent({
      type: isCrit ? 'crit' : 'damage',
      mapId: monster.mapId,
      sourceId: rp.state.id,
      targetId: monster.uid,
      x: monster.x,
      y: monster.y,
      amount: dmg,
      vfx,
      elementNote,
    });

    if (monster.hp <= 0) {
      this.handleMonsterDeath(rp, monster);
    }
  }

  private summonBossAdds(boss: RuntimeMonster, addId: MonsterId, targetPlayerId: string): void {
    const addDef = MONSTERS[addId];
    if (!addDef) return;
    const map = MAPS[boss.mapId];
    for (let i = 0; i < 2; i++) {
      const uid = `add_${crypto.randomUUID().slice(0, 8)}`;
      const ax = clamp(boss.x + (i === 0 ? -90 : 90), 80, map.width - 80);
      const ay = clamp(boss.y + 40, 80, map.height - 80);
      this.monsters.set(uid, {
        uid,
        defId: addId,
        name: addDef.name,
        level: addDef.level,
        element: addDef.element,
        mapId: boss.mapId,
        x: ax,
        y: ay,
        hp: addDef.maxHp,
        maxHp: addDef.maxHp,
        flipX: false,
        state: 'chase',
        targetPlayerId,
        spawnX: ax,
        spawnY: ay,
        minX: boss.minX,
        maxX: boss.maxX,
        minY: boss.minY,
        maxY: boss.maxY,
        wanderTargetX: ax,
        wanderTargetY: ay,
        nextWanderTime: Date.now() + 2000,
        lastAttackTime: 0,
        lastTelegraphTime: 0,
        pendingTelegraph: null,
        summonedAdds: false,
        isTemporaryAdd: true,
        respawnAt: 0,
      });
    }
    this.cb.emitToMap(boss.mapId, 'chat:message', {
      id: crypto.randomUUID().slice(0, 8),
      channel: 'system',
      senderName: 'Boss Alert',
      text: `😈 ${boss.name} summoned 2 ${addDef.name}s!`,
      timestamp: Date.now(),
    } satisfies ChatMessage);
  }

  private handleMonsterDeath(killer: RuntimePlayer, monster: RuntimeMonster): void {
    const def = MONSTERS[monster.defId];
    monster.pendingTelegraph = null;

    if (monster.isTemporaryAdd) {
      this.monsters.delete(monster.uid);
    } else {
      monster.state = 'dead';
      monster.targetPlayerId = null;
      monster.summonedAdds = false;
      monster.respawnAt = Date.now() + (def.isMvp ? 45000 : def.isMiniBoss ? 30000 : 8500);
    }

    if (killer.targetMonsterUid === monster.uid) {
      killer.targetMonsterUid = null;
    }

    // Co-op Party EXP Aura! Nearby allies on same map boost EXP (+20% per ally, max +60%) and share 40% EXP!
    const nearbyAllies: RuntimePlayer[] = [];
    for (const other of this.players.values()) {
      if (other.socketId === killer.socketId) continue;
      if (other.state.mapId === killer.state.mapId && other.state.hp > 0) {
        if (dist(killer.state.x, killer.state.y, other.state.x, other.state.y) <= 480) {
          nearbyAllies.push(other);
        }
      }
    }
    const coopMult = 1 + Math.min(0.6, nearbyAllies.length * 0.2);
    this.grantExp(killer, Math.floor(def.baseExp * coopMult), Math.floor(def.jobExp * coopMult));
    for (const ally of nearbyAllies) {
      this.grantExp(ally, Math.floor(def.baseExp * 0.45), Math.floor(def.jobExp * 0.45));
      this.updateKillQuests(ally, monster.defId);
      this.syncSelf(ally);
    }

    this.updateKillQuests(killer, monster.defId);

    // Spawn Zeny drop (boosted by Bouncy Poring Pet!)
    const rawZeny = def.zenyMin + Math.floor(Math.random() * (def.zenyMax - def.zenyMin + 1));
    const zeny = Math.floor(rawZeny * (1 + (killer.state.derived.zenyBonusPct ?? 0) / 100));
    this.spawnLoot(monster.mapId, monster.x + (Math.random() * 36 - 18), monster.y + (Math.random() * 28 - 14), {
      zeny,
      label: `${zeny}z`,
      color: '#ffd166',
      icon: '🪙',
    });

    // Spawn Item & Rare Card drops!
    for (const drop of def.drops) {
      if (Math.random() <= drop.chance) {
        const itemDef = ITEMS[drop.itemId];
        if (!itemDef) continue;
        const isCard = itemDef.category === 'card';
        const lx = monster.x + (Math.random() * 58 - 29);
        const ly = monster.y + (Math.random() * 44 - 22);
        this.spawnLoot(monster.mapId, lx, ly, {
          itemId: drop.itemId,
          quantity: 1,
          label: itemDef.name,
          color: itemDef.color,
          icon: itemDef.icon,
          isRareCard: isCard,
        });
        if (isCard) {
          this.emitCombatEvent({
            type: 'card_drop',
            mapId: monster.mapId,
            x: lx,
            y: ly,
            label: `🃏 ${itemDef.name}!`,
          });
          this.broadcastSystem(`🃏 RARE CARD DROP! ${killer.state.name} uncovered a [${itemDef.name}]!`);
        }
      }
    }

    if (def.isMvp || def.isMiniBoss) {
      this.emitCombatEvent({
        type: 'mvp',
        mapId: monster.mapId,
        sourceId: killer.state.id,
        x: killer.state.x,
        y: killer.state.y,
        label: def.isMvp ? `👑 MVP! ${killer.state.name}` : `⭐ MINI-BOSS! ${killer.state.name}`,
      });
      this.broadcastSystem(`👑 ${killer.state.name} defeated ${def.name} in ${MAPS[monster.mapId].name.split(' (')[0]}!`);
      this.cb.emitAll('world:boss_status', this.getBossStatuses());
    }

    // Check Endless Tower wave clear!
    if (monster.mapId === 'endless_tower') {
      const ts = this.getTowerState();
      if (ts.remainingMobs === 0 && !this.towerCleared) {
        this.handleTowerFloorCleared();
      } else {
        this.cb.emitToMap('endless_tower', 'tower:state', ts);
      }
    }

    this.store.savePlayer(killer.state);
    this.syncSelf(killer);
  }

  private handleTowerFloorCleared(): void {
    this.towerCleared = true;
    const fDef = getTowerFloorDef(this.towerFloor);
    for (const rp of this.players.values()) {
      if (rp.state.mapId !== 'endless_tower' || rp.state.hp <= 0) continue;
      rp.state.zeny += fDef.rewardZeny;
      this.grantExp(rp, fDef.rewardExp, Math.floor(fDef.rewardExp * 0.8));
      if (fDef.rewardItem) {
        this.addItemToInventory(rp.state, fDef.rewardItem.itemId, fDef.rewardItem.quantity);
      }
      if (this.towerFloor > rp.state.highestTowerFloor) {
        rp.state.highestTowerFloor = this.towerFloor;
      }
      this.emitCombatEvent({
        type: 'levelup',
        mapId: 'endless_tower',
        targetId: rp.state.id,
        x: rp.state.x,
        y: rp.state.y,
        label: `🏆 ${this.towerFloor}F CLEARED!`,
        isPlayerTarget: true,
      });
      this.sendNotice(
        rp,
        `🏆 Floor ${this.towerFloor}F Cleared! +${fDef.rewardExp} EXP, +${fDef.rewardZeny}z${
          fDef.rewardItem ? ` & ${fDef.rewardItem.quantity}x ${ITEMS[fDef.rewardItem.itemId]?.name}!` : '!'
        }`,
      );
      this.store.savePlayer(rp.state);
      this.syncSelf(rp);
    }
    if (fDef.isBossFloor) {
      this.broadcastSystem(`🏆 Endless Tower Floor ${this.towerFloor}F (${fDef.title}) has been conquered!`);
    }
    this.cb.emitToMap('endless_tower', 'tower:state', this.getTowerState());
    this.cb.emitAll('world:leaderboard', this.getLeaderboard());
  }

  private updateKillQuests(rp: RuntimePlayer, killedDefId: MonsterId): void {
    for (const qProgress of Object.values(rp.state.quests)) {
      if (qProgress.turnedIn || qProgress.completed) continue;
      const qDef = QUESTS[qProgress.questId];
      if (!qDef || qDef.objective.type !== 'kill') continue;
      if (qDef.objective.targetId === killedDefId) {
        qProgress.progress = Math.min(qDef.objective.required, qProgress.progress + 1);
        if (qProgress.progress >= qDef.objective.required) {
          qProgress.completed = true;
          this.sendNotice(rp, `✅ Quest Ready: "${qDef.title}"! Turn it in for your reward!`);
        }
      }
    }
  }

  private refreshCollectAndExploreQuests(state: PlayerState): void {
    for (const qp of Object.values(state.quests)) {
      if (qp.turnedIn) continue;
      const qDef = QUESTS[qp.questId];
      if (!qDef) continue;
      if (qDef.objective.type === 'collect') {
        const owned = state.inventory.find((i) => i.itemId === qDef.objective.targetId)?.quantity ?? 0;
        qp.progress = Math.min(qDef.objective.required, owned);
        qp.completed = owned >= qDef.objective.required;
      } else if (qDef.objective.type === 'explore') {
        const visited = state.discoveredMaps.includes(qDef.objective.targetId as MapId);
        if (visited) {
          qp.progress = 1;
          qp.completed = true;
        }
      }
    }
  }

  private spawnLoot(
    mapId: MapId,
    x: number,
    y: number,
    data: {
      itemId?: string;
      quantity?: number;
      zeny?: number;
      label: string;
      color: string;
      icon: string;
      isRareCard?: boolean;
    },
  ): void {
    const map = MAPS[mapId];
    const loot: GroundLoot = {
      uid: `loot_${crypto.randomUUID().slice(0, 8)}`,
      mapId,
      x: clamp(x, 60, map.width - 60),
      y: clamp(y, 60, map.height - 60),
      ...data,
      createdAt: Date.now(),
    };
    this.loots.set(loot.uid, loot);
    this.cb.emitToMap(mapId, 'loot:spawn', loot);
  }

  public handlePickupLoot(socketId: string, lootUid: string): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    const loot = this.loots.get(lootUid);
    if (!loot || loot.mapId !== rp.state.mapId) return;
    if (dist(rp.state.x, rp.state.y, loot.x, loot.y) > 165) {
      rp.state.targetX = loot.x;
      rp.state.targetY = loot.y;
      return;
    }

    this.loots.delete(lootUid);
    this.cb.emitToMap(loot.mapId, 'loot:remove', { uid: lootUid });

    if (loot.zeny) {
      rp.state.zeny += loot.zeny;
      this.sendNotice(rp, `Picked up ${loot.zeny} Zeny!`);
    } else if (loot.itemId) {
      this.addItemToInventory(rp.state, loot.itemId, loot.quantity ?? 1);
      const item = ITEMS[loot.itemId];
      this.sendNotice(rp, `Picked up ${item?.name ?? loot.itemId}!`);
      this.refreshCollectAndExploreQuests(rp.state);
    }

    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  private grantExp(rp: RuntimePlayer, baseExp: number, jobExp: number): void {
    const s = rp.state;
    s.baseExp += baseExp;
    s.jobExp += jobExp;

    let leveledBase = false;
    while (s.baseExp >= s.baseExpNext && s.baseLv < 99) {
      s.baseExp -= s.baseExpNext;
      s.baseLv += 1;
      s.baseExpNext = getBaseExpForNextLevel(s.baseLv);
      s.statPoints += 4 + Math.floor(s.baseLv / 5);
      leveledBase = true;
    }

    let leveledJob = false;
    while (s.jobExp >= s.jobExpNext && s.jobLv < 50) {
      s.jobExp -= s.jobExpNext;
      s.jobLv += 1;
      s.jobExpNext = getJobExpForNextLevel(s.jobLv);
      s.skillPoints += 1;
      leveledJob = true;
    }

    if (leveledBase) {
      this.recomputeStats(rp);
      s.hp = s.derived.maxHp;
      s.sp = s.derived.maxSp;
      this.emitCombatEvent({
        type: 'levelup',
        mapId: s.mapId,
        targetId: s.id,
        x: s.x,
        y: s.y,
        label: `BASE LV ${s.baseLv}!`,
        isPlayerTarget: true,
      });
    }
    if (leveledJob) {
      this.emitCombatEvent({
        type: 'jobup',
        mapId: s.mapId,
        targetId: s.id,
        x: s.x,
        y: s.y - 24,
        label: `JOB LV ${s.jobLv}!`,
        isPlayerTarget: true,
      });
    }
  }

  public handleStatUp(socketId: string, stat: StatKey): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    const valid: StatKey[] = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
    if (!valid.includes(stat)) return;
    const current = rp.state.stats[stat];
    if (current >= 99) return;
    const cost = getStatUpgradeCost(current);
    if (rp.state.statPoints < cost) return;
    rp.state.statPoints -= cost;
    rp.state.stats[stat] += 1;
    this.recomputeStats(rp);
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleSkillUp(socketId: string, skillId: string): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    const sk = SKILLS[skillId];
    if (!sk) return;
    if (sk.job !== rp.state.job && sk.job !== 'novice') return;
    const curLv = rp.state.learnedSkills[skillId] ?? 0;
    const maxLv = sk.maxLevel ?? 5;
    if (curLv >= maxLv || rp.state.skillPoints < 1) return;
    rp.state.skillPoints -= 1;
    rp.state.learnedSkills[skillId] = curLv + 1;
    this.recomputeStats(rp);
    this.sendNotice(rp, `✨ Upgraded ${sk.name} to Lv.${curLv + 1}!`);
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleSetPet(socketId: string, petId: string | null): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    if (petId === null) {
      rp.state.activePetId = null;
      this.recomputeStats(rp);
      this.sendNotice(rp, '🐾 Pet returned to cozy rest.');
    } else if (rp.state.ownedPets.includes(petId) && PETS[petId as PetId]) {
      rp.state.activePetId = petId;
      this.recomputeStats(rp);
      this.sendNotice(rp, `🐾 ${PETS[petId as PetId].name} is now following you!`);
    }
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleSetPin(socketId: string, rawPin: string): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    const res = this.store.setPinForCharacter(rp.state.id, rawPin);
    this.sendNotice(rp, res.message);
    this.syncSelf(rp);
  }

  public handleUseItem(socketId: string, itemId: string): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp <= 0) return;
    const item = ITEMS[itemId];
    if (!item) return;

    const slot = rp.state.inventory.find((i) => i.itemId === itemId && i.quantity > 0);
    if (!slot) return;

    if (item.category === 'equipment' && item.slot) {
      this.equipItem(rp, itemId);
      return;
    }

    if (item.category === 'tame' && item.tamePetId && PETS[item.tamePetId as PetId]) {
      const petId = item.tamePetId as PetId;
      if (rp.state.ownedPets.includes(petId)) {
        rp.state.activePetId = petId;
        this.recomputeStats(rp);
        this.sendNotice(rp, `🐾 You already adopted ${PETS[petId].name}! Summoned it beside you!`);
        this.syncSelf(rp);
        return;
      }
      this.consumeItem(rp.state, itemId, 1);
      rp.state.ownedPets.push(petId);
      rp.state.activePetId = petId;
      this.recomputeStats(rp);
      this.emitCombatEvent({
        type: 'levelup',
        mapId: rp.state.mapId,
        targetId: rp.state.id,
        x: rp.state.x,
        y: rp.state.y,
        label: `🐾 ADOPTED ${PETS[petId].name}!`,
        isPlayerTarget: true,
      });
      this.sendNotice(rp, `🐾 Adopted ${PETS[petId].name}! (${PETS[petId].summary})`);
      this.store.savePlayer(rp.state);
      this.syncSelf(rp);
      return;
    }

    if (item.category !== 'consumable') return;

    slot.quantity -= 1;
    if (slot.quantity <= 0) {
      rp.state.inventory = rp.state.inventory.filter((i) => i.quantity > 0);
    }

    if (item.hpRestore) {
      rp.state.hp = Math.min(rp.state.derived.maxHp, rp.state.hp + item.hpRestore);
      this.emitCombatEvent({
        type: 'heal',
        mapId: rp.state.mapId,
        targetId: rp.state.id,
        x: rp.state.x,
        y: rp.state.y,
        amount: item.hpRestore,
        vfx: 'heal',
        isPlayerTarget: true,
      });
    }
    if (item.spRestore) {
      rp.state.sp = Math.min(rp.state.derived.maxSp, rp.state.sp + item.spRestore);
      this.sendNotice(rp, `Restored ${item.spRestore} SP!`);
    }
    if (item.warpTown) {
      const dest = MAPS[rp.state.saveMapId];
      this.warpPlayer(rp, dest.id, dest.spawnX, dest.spawnY);
      return;
    }

    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  private equipItem(rp: RuntimePlayer, itemId: string): void {
    const item = ITEMS[itemId];
    if (!item || !item.slot) return;
    const invIdx = rp.state.inventory.findIndex((i) => i.itemId === itemId && i.quantity > 0);
    if (invIdx === -1) return;

    const prevId = rp.state.equipment[item.slot];
    rp.state.inventory[invIdx].quantity -= 1;
    if (rp.state.inventory[invIdx].quantity <= 0) {
      rp.state.inventory.splice(invIdx, 1);
    }
    if (prevId) {
      this.addItemToInventory(rp.state, prevId, 1);
    }
    rp.state.equipment[item.slot] = itemId;
    this.recomputeStats(rp);
    this.sendNotice(rp, `Equipped ${item.name}!`);
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleUnequip(socketId: string, slot: EquipSlot): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    const itemId = rp.state.equipment[slot];
    if (!itemId) return;
    rp.state.equipment[slot] = null;
    this.addItemToInventory(rp.state, itemId, 1);
    this.recomputeStats(rp);
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleSetHotbar(socketId: string, index: number, value: string | null): void {
    const rp = this.players.get(socketId);
    if (!rp || index < 0 || index >= 9) return;
    rp.state.hotbar[index] = value;
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleNpcAction(
    socketId: string,
    payload: {
      action:
        | 'kafra_heal'
        | 'kafra_save'
        | 'kafra_warp'
        | 'job_change'
        | 'shop_buy'
        | 'scout_buy'
        | 'shop_sell'
        | 'shop_sell_junk'
        | 'quest_accept'
        | 'quest_turnin'
        | 'blacksmith_refine'
        | 'blacksmith_craft'
        | 'blacksmith_slot_card';
      targetMapId?: MapId;
      jobId?: JobId;
      itemId?: string;
      quantity?: number;
      questId?: string;
      slot?: EquipSlot;
      recipeId?: string;
      cardItemId?: string;
    },
  ): void {
    const rp = this.players.get(socketId);
    if (!rp) return;

    switch (payload.action) {
      case 'kafra_heal': {
        rp.state.hp = rp.state.derived.maxHp;
        rp.state.sp = rp.state.derived.maxSp;
        this.emitCombatEvent({
          type: 'heal',
          mapId: rp.state.mapId,
          targetId: rp.state.id,
          x: rp.state.x,
          y: rp.state.y,
          amount: rp.state.derived.maxHp,
          label: 'Full Recovery!',
          vfx: 'heal',
          isPlayerTarget: true,
        });
        this.sendNotice(rp, 'Your HP & SP were fully restored!');
        this.syncSelf(rp);
        break;
      }
      case 'kafra_save': {
        rp.state.saveMapId = rp.state.mapId;
        this.sendNotice(rp, `Save Point set to ${MAPS[rp.state.mapId].name}!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'kafra_warp': {
        const destId = payload.targetMapId;
        if (!destId || !MAPS[destId]) return;
        const dest = MAPS[destId];
        if (!rp.state.discoveredMaps.includes(destId)) {
          this.sendNotice(rp, `Walk into ${dest.name.split(' (')[0]} on foot first to unlock this Kafra Warp!`);
          return;
        }
        if (rp.state.zeny < dest.warpCost) {
          this.sendNotice(rp, `Need ${dest.warpCost}z for Kafra Warp to ${dest.name.split(' (')[0]}.`);
          return;
        }
        rp.state.zeny -= dest.warpCost;
        this.warpPlayer(rp, dest.id, dest.spawnX, dest.spawnY);
        break;
      }
      case 'job_change': {
        // Direct job change is now ONLY allowed after completing that job's unique Trial Quest!
        const nextJob = payload.jobId;
        if (!nextJob || nextJob === 'novice' || !JOBS[nextJob]) return;
        const trial = getJobTrialQuest(nextJob);
        if (!trial) return;
        if (rp.state.baseLv < trial.minLevel) {
          this.sendNotice(rp, `Reach Base Lv.${trial.minLevel} before starting the ${JOBS[nextJob].name} Trial!`);
          return;
        }
        const prog = rp.state.quests[trial.id];
        if (!prog || !prog.completed) {
          this.sendNotice(
            rp,
            `You must accept and complete "${trial.title}" before becoming a ${JOBS[nextJob].name}!`,
          );
          return;
        }
        if (!prog.turnedIn) {
          // Turning in the completed job trial performs the promotion!
          this.handleNpcAction(socketId, { action: 'quest_turnin', questId: trial.id });
        } else {
          // Already completed this job's trial previously — allow switching to unlocked job
          this.promotePlayerToJob(rp, nextJob);
        }
        break;
      }
      case 'shop_buy':
      case 'scout_buy': {
        const itemId = payload.itemId;
        const qty = Math.max(1, Math.min(20, payload.quantity ?? 1));
        const stock = payload.action === 'scout_buy' ? SCOUT_SHOP_STOCK : SHOP_STOCK;
        if (!itemId || !stock.includes(itemId)) return;
        const item = ITEMS[itemId];
        if (!item) return;
        const totalCost = item.price * qty;
        if (rp.state.zeny < totalCost) {
          this.sendNotice(rp, `Not enough Zeny! Need ${totalCost}z.`);
          return;
        }
        rp.state.zeny -= totalCost;
        this.addItemToInventory(rp.state, itemId, qty);
        this.refreshCollectAndExploreQuests(rp.state);
        this.sendNotice(rp, `Bought ${qty}x ${item.name} for ${totalCost}z!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'shop_sell': {
        const itemId = payload.itemId;
        if (!itemId) return;
        const item = ITEMS[itemId];
        if (!item) return;
        if (!this.consumeItem(rp.state, itemId, 1)) return;
        rp.state.zeny += item.sellPrice;
        this.refreshCollectAndExploreQuests(rp.state);
        this.sendNotice(rp, `Sold ${item.name} for ${item.sellPrice}z!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'shop_sell_junk': {
        let earned = 0;
        let count = 0;
        // Sell etc loot items (keeps ores, cards, potions, and gear safe!)
        rp.state.inventory = rp.state.inventory.filter((entry) => {
          const item = ITEMS[entry.itemId];
          if (item?.category === 'etc') {
            earned += item.sellPrice * entry.quantity;
            count += entry.quantity;
            return false;
          }
          return true;
        });
        if (count > 0) {
          rp.state.zeny += earned;
          this.refreshCollectAndExploreQuests(rp.state);
          this.sendNotice(rp, `Sold ${count} Etc loot items for ${earned} Zeny!`);
          this.store.savePlayer(rp.state);
          this.syncSelf(rp);
        } else {
          this.sendNotice(rp, 'No Etc loot items to sell!');
        }
        break;
      }
      case 'blacksmith_refine': {
        const slot = payload.slot;
        if (!slot || !rp.state.equipment[slot]) {
          this.sendNotice(rp, 'Equip an item in that slot first!');
          return;
        }
        const curLv = rp.state.equipmentRefines[slot] ?? 0;
        if (curLv >= 10) {
          this.sendNotice(rp, 'That gear is already at maximum +10 refine!');
          return;
        }
        const { oreId, zeny } = getRefineCost(slot, curLv);
        const oreName = ITEMS[oreId]?.name ?? oreId;
        if (rp.state.zeny < zeny) {
          this.sendNotice(rp, `Need ${zeny}z to refine!`);
          return;
        }
        if (this.getItemCount(rp.state, oreId) < 1) {
          this.sendNotice(rp, `Need 1x ${oreName} to refine!`);
          return;
        }

        rp.state.zeny -= zeny;
        this.consumeItem(rp.state, oreId, 1);

        const rate = getRefineSuccessRate(curLv);
        const success = Math.random() <= rate;
        const itemName = ITEMS[rp.state.equipment[slot]!]?.name ?? slot;
        if (success) {
          rp.state.equipmentRefines[slot] = curLv + 1;
          this.recomputeStats(rp);
          this.emitCombatEvent({
            type: 'levelup',
            mapId: rp.state.mapId,
            targetId: rp.state.id,
            x: rp.state.x,
            y: rp.state.y,
            label: `⚒️ +${curLv + 1} SUCCESS!`,
            isPlayerTarget: true,
          });
          this.sendNotice(rp, `⚒️ CLANG! Refined ${itemName} to +${curLv + 1}!`);
          if (curLv + 1 >= 7) {
            this.broadcastSystem(`⚒️ ${rp.state.name} forged a glowing +${curLv + 1} ${itemName}!`);
          }
        } else {
          // Safe-fail rule: drops -1 refine level instead of destroying gear!
          rp.state.equipmentRefines[slot] = Math.max(0, curLv - 1);
          this.recomputeStats(rp);
          this.sendNotice(
            rp,
            `💨 Refine missed! Your ${itemName} stayed intact and slipped to +${rp.state.equipmentRefines[slot]}.`,
          );
        }
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'blacksmith_craft': {
        const recipe = CRAFT_RECIPES.find((r) => r.id === payload.recipeId);
        if (!recipe) return;
        if (rp.state.zeny < recipe.zenyCost) {
          this.sendNotice(rp, `Need ${recipe.zenyCost}z to craft!`);
          return;
        }
        for (const ing of recipe.ingredients) {
          if (this.getItemCount(rp.state, ing.itemId) < ing.quantity) {
            this.sendNotice(rp, `Missing ${ITEMS[ing.itemId]?.name ?? ing.itemId}!`);
            return;
          }
        }
        rp.state.zeny -= recipe.zenyCost;
        for (const ing of recipe.ingredients) {
          this.consumeItem(rp.state, ing.itemId, ing.quantity);
        }
        this.addItemToInventory(rp.state, recipe.resultItemId, 1);
        this.refreshCollectAndExploreQuests(rp.state);
        const resItem = ITEMS[recipe.resultItemId];
        this.emitCombatEvent({
          type: 'levelup',
          mapId: rp.state.mapId,
          targetId: rp.state.id,
          x: rp.state.x,
          y: rp.state.y,
          label: `⚒️ CRAFTED!`,
          isPlayerTarget: true,
        });
        this.sendNotice(rp, `⚒️ Forged [${resItem?.name ?? recipe.resultItemId}]! Open Bag to equip it!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'blacksmith_slot_card': {
        const slot = payload.slot;
        const cardId = payload.cardItemId;
        if (!slot || !cardId) return;
        const cardItem = ITEMS[cardId];
        if (!cardItem || cardItem.category !== 'card') return;
        if (!rp.state.equipment[slot]) {
          this.sendNotice(rp, `Equip an item in your ${slot} slot first!`);
          return;
        }
        if (!this.consumeItem(rp.state, cardId, 1)) {
          this.sendNotice(rp, `You don't have ${cardItem.name} in your bag.`);
          return;
        }
        const prevCard = rp.state.equipmentCards[slot];
        if (prevCard) {
          this.addItemToInventory(rp.state, prevCard, 1);
        }
        rp.state.equipmentCards[slot] = cardId;
        this.recomputeStats(rp);
        this.emitCombatEvent({
          type: 'buff',
          mapId: rp.state.mapId,
          targetId: rp.state.id,
          x: rp.state.x,
          y: rp.state.y,
          label: `🃏 CARD SLOTTED!`,
          isPlayerTarget: true,
        });
        this.sendNotice(rp, `🃏 Slotted [${cardItem.name}] into your ${slot}!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'quest_accept': {
        const qId = payload.questId;
        const qDef = qId ? QUESTS[qId] : undefined;
        if (!qId || !qDef) return;
        const existing = rp.state.quests[qId];
        if (existing && !existing.turnedIn) return;
        if (existing && existing.turnedIn && !qDef.repeatable) return;
        if (qDef.category === 'job') {
          if (rp.state.baseLv < qDef.minLevel) {
            this.sendNotice(rp, `🔒 Reach Base Lv.${qDef.minLevel} to start "${qDef.title}"!`);
            return;
          }
          // Only 1 active Job Trial at a time — replace any other uncompleted job trial cleanly
          for (const [otherId, otherProg] of Object.entries(rp.state.quests)) {
            if (!otherProg.turnedIn && QUESTS[otherId]?.category === 'job' && otherId !== qId) {
              delete rp.state.quests[otherId];
            }
          }
        }
        if (qDef.prereqQuestId && !rp.state.quests[qDef.prereqQuestId]?.turnedIn) {
          this.sendNotice(rp, `Complete "${QUESTS[qDef.prereqQuestId]?.title}" first!`);
          return;
        }
        rp.state.quests[qId] = {
          questId: qId,
          progress: 0,
          completed: false,
          turnedIn: false,
          timesCompleted: existing?.timesCompleted ?? 0,
        };
        this.refreshCollectAndExploreQuests(rp.state);
        this.sendNotice(rp, `📜 Accepted ${qDef.category === 'job' ? 'Job Trial' : 'Quest'}: "${qDef.title}"!`);
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
      case 'quest_turnin': {
        const qId = payload.questId;
        if (!qId || !QUESTS[qId]) return;
        this.refreshCollectAndExploreQuests(rp.state);
        const qp = rp.state.quests[qId];
        const qDef = QUESTS[qId];
        if (!qp || !qp.completed || qp.turnedIn) return;

        // Consume collect items on delivery
        if (qDef.objective.type === 'collect') {
          if (!this.consumeItem(rp.state, qDef.objective.targetId, qDef.objective.required)) {
            this.sendNotice(rp, `Need ${qDef.objective.required}x ${qDef.objective.targetName} in bag!`);
            return;
          }
        }

        qp.turnedIn = true;
        qp.timesCompleted = (qp.timesCompleted ?? 0) + 1;
        rp.state.zeny += qDef.rewardZeny;
        this.grantExp(rp, qDef.rewardExp, qDef.rewardJobExp);
        if (qDef.rewardItems) {
          for (const ri of qDef.rewardItems) {
            this.addItemToInventory(rp.state, ri.itemId, ri.quantity);
          }
        }

        // If this was a Job Change Trial Quest -> PROMOTE THE PLAYER TO THEIR CHOSEN JOB!
        if (qDef.category === 'job' && qDef.targetJobId) {
          this.promotePlayerToJob(rp, qDef.targetJobId);
          return;
        }

        this.refreshCollectAndExploreQuests(rp.state);
        this.sendNotice(
          rp,
          `🎉 Quest Completed! +${qDef.rewardExp} Base EXP, +${qDef.rewardJobExp} Job EXP, +${qDef.rewardZeny}z!`,
        );
        this.store.savePlayer(rp.state);
        this.syncSelf(rp);
        break;
      }
    }
  }

  private promotePlayerToJob(rp: RuntimePlayer, nextJob: JobId): void {
    rp.state.job = nextJob;
    const jobDef = JOBS[nextJob];
    const jobSkills = Object.values(SKILLS).filter((s) => s.job === nextJob && !s.isPassive);
    for (const sk of jobSkills) {
      if (!rp.state.learnedSkills[sk.id]) {
        rp.state.learnedSkills[sk.id] = 1;
      }
    }
    rp.state.hotbar[0] = jobSkills[0] ? `skill:${jobSkills[0].id}` : 'skill:first_aid';
    rp.state.hotbar[1] = jobSkills[1] ? `skill:${jobSkills[1].id}` : rp.state.hotbar[1];
    if (jobSkills[2]) rp.state.hotbar[2] = `skill:${jobSkills[2].id}`;

    // Give a small celebratory job bonus + starter weapon!
    rp.state.skillPoints += 2;
    const hasWeapon =
      rp.state.equipment.weapon === jobDef.starterWeapon ||
      rp.state.inventory.some((i) => i.itemId === jobDef.starterWeapon);
    if (!hasWeapon) {
      this.addItemToInventory(rp.state, jobDef.starterWeapon, 1);
      this.equipItem(rp, jobDef.starterWeapon);
    }

    this.recomputeStats(rp);
    rp.state.hp = rp.state.derived.maxHp;
    rp.state.sp = rp.state.derived.maxSp;
    this.emitCombatEvent({
      type: 'levelup',
      mapId: rp.state.mapId,
      targetId: rp.state.id,
      x: rp.state.x,
      y: rp.state.y,
      label: `👑 JOB: ${jobDef.name}!`,
      isPlayerTarget: true,
    });
    this.broadcastSystem(`🎉 ${rp.state.name} completed their Job Trial and became a ${jobDef.name}!`);
    this.store.savePlayer(rp.state);
    this.syncSelf(rp);
  }

  public handleRespawn(socketId: string): void {
    const rp = this.players.get(socketId);
    if (!rp || rp.state.hp > 0) return;
    const dest = MAPS[rp.state.saveMapId];
    rp.state.hp = Math.floor(rp.state.derived.maxHp * 0.75);
    rp.state.sp = Math.floor(rp.state.derived.maxSp * 0.75);
    this.warpPlayer(rp, dest.id, dest.spawnX, dest.spawnY);
  }

  public handleChat(socketId: string, text: string, channel: 'local' | 'world' = 'world'): void {
    const rp = this.players.get(socketId);
    if (!rp) return;
    rp.lastActivityAt = Date.now();
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    const msg: ChatMessage = {
      id: crypto.randomUUID().slice(0, 8),
      channel,
      senderId: rp.state.id,
      senderName: rp.state.name,
      text: clean,
      timestamp: Date.now(),
    };
    if (channel === 'local') {
      this.cb.emitToMap(rp.state.mapId, 'chat:message', msg);
    } else {
      this.cb.emitAll('chat:message', msg);
    }
  }

  private warpPlayer(rp: RuntimePlayer, targetMapId: MapId, targetX: number, targetY: number): void {
    const oldMap = rp.state.mapId;
    if (oldMap !== targetMapId) {
      this.cb.emitToMap(oldMap, 'player:left', { id: rp.state.id });
    }
    rp.state.mapId = targetMapId;
    rp.state.x = targetX;
    rp.state.y = targetY;
    rp.state.targetX = targetX;
    rp.state.targetY = targetY;
    rp.moveInput = null;
    rp.targetMonsterUid = null;
    rp.pendingCast = null;
    rp.state.castingSkillId = null;
    rp.lastPortalTime = Date.now();

    // Auto-discover map for Kafra Warps + Explore quests!
    if (!rp.state.discoveredMaps.includes(targetMapId)) {
      rp.state.discoveredMaps.push(targetMapId);
      this.sendNotice(rp, `🗺️ Discovered ${MAPS[targetMapId].name.split(' (')[0]}! Kafra Warp unlocked!`);
    }
    this.refreshCollectAndExploreQuests(rp.state);

    // If entering Endless Tower and no floor active yet, start Floor 1F!
    if (targetMapId === 'endless_tower' && !this.towerActive) {
      this.spawnTowerFloor(1);
    }

    this.store.savePlayer(rp.state);
    this.cb.emitToSocket(rp.socketId, 'world:map_changed', {
      self: rp.state,
      players: this.getPublicPlayersOnMap(targetMapId),
      monsters: this.getMonstersOnMap(targetMapId),
      loots: this.getLootsOnMap(targetMapId),
    });
    this.cb.emitToSocket(rp.socketId, 'world:boss_status', this.getBossStatuses());
    this.cb.emitToSocket(rp.socketId, 'world:leaderboard', this.getLeaderboard());
    if (targetMapId === 'endless_tower') {
      this.cb.emitToSocket(rp.socketId, 'tower:state', this.getTowerState());
    }
  }

  private getItemCount(state: PlayerState, itemId: string): number {
    return state.inventory.find((i) => i.itemId === itemId)?.quantity ?? 0;
  }

  private consumeItem(state: PlayerState, itemId: string, quantity: number): boolean {
    const entry = state.inventory.find((i) => i.itemId === itemId);
    if (!entry || entry.quantity < quantity) return false;
    entry.quantity -= quantity;
    if (entry.quantity <= 0) {
      state.inventory = state.inventory.filter((i) => i.quantity > 0);
    }
    return true;
  }

  private addItemToInventory(state: PlayerState, itemId: string, quantity: number): void {
    const existing = state.inventory.find((i) => i.itemId === itemId);
    if (existing) {
      existing.quantity += quantity;
    } else {
      state.inventory.push({ itemId, quantity });
    }
  }

  private recomputeStats(rp: RuntimePlayer): void {
    rp.state.derived = computeDerivedStats(
      rp.state.job,
      rp.state.baseLv,
      rp.state.stats,
      rp.state.equipment,
      rp.state.buffs,
      Date.now(),
      rp.state.equipmentRefines,
      rp.state.equipmentCards,
      rp.state.learnedSkills,
      rp.state.activePetId,
    );
    rp.state.hp = Math.min(rp.state.hp, rp.state.derived.maxHp);
    rp.state.sp = Math.min(rp.state.sp, rp.state.derived.maxSp);
  }

  private resolveCollisions(mapId: MapId, x: number, y: number): { x: number; y: number } {
    const map = MAPS[mapId];
    let nx = clamp(x, 45, map.width - 45);
    let ny = clamp(y, 55, map.height - 45);
    for (const prop of map.props) {
      if (!prop.collides || !prop.radius) continue;
      const dx = nx - prop.x;
      const dy = ny - prop.y;
      const d = Math.hypot(dx, dy);
      const minD = prop.radius + 18;
      if (d < minD && d > 0.001) {
        nx = prop.x + (dx / d) * minD;
        ny = prop.y + (dy / d) * minD;
      }
    }
    return { x: nx, y: ny };
  }

  private tick(): void {
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickTime) / 1000);
    this.lastTickTime = now;
    this.tickCount++;

    // 1. Update players (and check 1-hour idle session timeout every ~5s)
    if (this.tickCount % 150 === 0) {
      for (const [sid, rp] of this.players.entries()) {
        if (now - rp.lastActivityAt >= IDLE_TIMEOUT_MS) {
          this.sendNotice(rp, '⏱️ Session ended after 1 hour of inactivity. Your progress has been saved!');
          this.cb.emitToSocket(sid, 'session:timeout', { reason: 'idle_1hr' });
          this.removePlayer(sid);
          this.cb.disconnectSocket?.(sid);
        }
      }
    }

    for (const rp of this.players.values()) {
      const s = rp.state;

      // Update live co-op aura percentage every ~1s
      if (this.tickCount % 20 === 0) {
        let allies = 0;
        for (const other of this.players.values()) {
          if (other.socketId === rp.socketId) continue;
          if (other.state.mapId === s.mapId && other.state.hp > 0 && dist(s.x, s.y, other.state.x, other.state.y) <= 480) {
            allies++;
          }
        }
        const nextPct = Math.min(60, allies * 20);
        if (s.coopBonusPct !== nextPct) {
          s.coopBonusPct = nextPct;
          this.syncSelf(rp);
        }
      }

      // Expire buffs
      let buffsChanged = false;
      if (s.buffs.blessingUntil && s.buffs.blessingUntil <= now) {
        s.buffs.blessingUntil = undefined;
        buffsChanged = true;
      }
      if (s.buffs.agiUpUntil && s.buffs.agiUpUntil <= now) {
        s.buffs.agiUpUntil = undefined;
        buffsChanged = true;
      }
      if (buffsChanged) {
        this.recomputeStats(rp);
        this.syncSelf(rp);
      }

      if (s.hp <= 0) continue;

      if (rp.pendingCast) {
        if (now >= rp.pendingCast.endTime) {
          this.executeSkill(rp, rp.pendingCast.skillId, rp.pendingCast.targetUid);
        }
        continue;
      }

      // Natural HP/SP regen (boosted by Sit, Town Safe Zone & HP Mastery / Arcane Flow Passives!)
      const regenInterval = s.sitting ? 1400 : 3200;
      if (now - rp.lastRegenTime >= regenInterval) {
        rp.lastRegenTime = now;
        const map = MAPS[s.mapId];
        const mult = (s.sitting ? 3 : 1) * (map.safeZone ? 2 : 1);
        const hpPassBonus = 1 + (s.learnedSkills.passive_hp_regen ?? 0) * 0.2;
        const spPassBonus = 1 + (s.learnedSkills.passive_sp_regen ?? 0) * 0.25;
        let changed = false;
        if (s.hp < s.derived.maxHp) {
          s.hp = Math.min(s.derived.maxHp, s.hp + Math.max(4, Math.floor(s.derived.maxHp * 0.03 * mult * hpPassBonus)));
          changed = true;
        }
        if (s.sp < s.derived.maxSp) {
          s.sp = Math.min(s.derived.maxSp, s.sp + Math.max(3, Math.floor(s.derived.maxSp * 0.04 * mult * spPassBonus)));
          changed = true;
        }
        if (changed) this.syncSelf(rp);
      }

      // Auto-attack pursuit
      if (rp.targetMonsterUid) {
        const target = this.monsters.get(rp.targetMonsterUid);
        if (!target || target.mapId !== s.mapId || target.state === 'dead') {
          rp.targetMonsterUid = null;
        } else {
          const range = JOBS[s.job].attackRange;
          const d = dist(s.x, s.y, target.x, target.y);
          if (d <= range) {
            s.targetX = s.x;
            s.targetY = s.y;
            const facing = directionFromDelta(target.x - s.x, target.y - s.y);
            s.dir = facing.dir;
            s.flipX = facing.flipX;

            if (now - rp.lastAttackTime >= s.derived.attackCooldownMs) {
              rp.lastAttackTime = now;
              const isCaster = s.job === 'mage' || s.job === 'acolyte';
              const autoEl: ElementType =
                s.job === 'acolyte' || s.job === 'crusader'
                  ? 'holy'
                  : s.job === 'mage'
                    ? 'fire'
                    : 'neutral';
              const vfx =
                s.job === 'archer'
                  ? 'arrow'
                  : s.job === 'mage'
                    ? 'fire'
                    : s.job === 'acolyte'
                      ? 'holy'
                      : 'slash';
              const isDouble = Math.random() * 100 < (s.derived.doubleAttackChance ?? 0);
              this.applyPlayerDamageToMonster(rp, target, isDouble ? 1.75 : 1.0, isCaster, autoEl, vfx);
              if (isDouble) {
                this.emitCombatEvent({
                  type: 'skill',
                  mapId: s.mapId,
                  sourceId: s.id,
                  x: target.x,
                  y: target.y,
                  label: '⚡ DOUBLE!',
                  vfx: 'slash',
                });
              }
            }
          } else {
            s.targetX = target.x;
            s.targetY = target.y;
          }
        }
      }

      // Movement
      let moveDx = 0;
      let moveDy = 0;
      if (rp.moveInput) {
        moveDx = rp.moveInput.dx * s.derived.moveSpeed * dt;
        moveDy = rp.moveInput.dy * s.derived.moveSpeed * dt;
        s.targetX = s.x + moveDx * 4;
        s.targetY = s.y + moveDy * 4;
      } else {
        const dx = s.targetX - s.x;
        const dy = s.targetY - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          const step = Math.min(d, s.derived.moveSpeed * dt);
          moveDx = (dx / d) * step;
          moveDy = (dy / d) * step;
        }
      }

      if (Math.abs(moveDx) > 0.05 || Math.abs(moveDy) > 0.05) {
        const resolved = this.resolveCollisions(s.mapId, s.x + moveDx, s.y + moveDy);
        s.x = resolved.x;
        s.y = resolved.y;
        const facing = directionFromDelta(moveDx, moveDy);
        s.dir = facing.dir;
        s.flipX = facing.flipX;

        if (now - rp.lastPortalTime > 1500) {
          const map = MAPS[s.mapId];
          for (const portal of map.portals) {
            if (dist(s.x, s.y, portal.x, portal.y) < 48) {
              this.warpPlayer(rp, portal.targetMapId, portal.targetX, portal.targetY);
              break;
            }
          }
        }
      }
    }

    // 2. Update monsters & telegraphed MVP AoEs
    let bossStateChanged = false;
    for (const m of this.monsters.values()) {
      const def = MONSTERS[m.defId];
      if (m.state === 'dead') {
        if (now >= m.respawnAt) {
          m.state = 'idle';
          m.hp = def.maxHp;
          m.x = m.minX + Math.random() * (m.maxX - m.minX);
          m.y = m.minY + Math.random() * (m.maxY - m.minY);
          m.targetPlayerId = null;
          m.summonedAdds = false;
          m.pendingTelegraph = null;
          m.nextWanderTime = now + 1000 + Math.random() * 2000;
          if (def.isMvp || def.isMiniBoss) {
            bossStateChanged = true;
            this.broadcastSystem(`👑 ${def.name} has awakened in ${MAPS[m.mapId].name.split(' (')[0]}!`);
          }
        }
        continue;
      }

      // Resolve pending boss telegraphed AoE slam!
      if (m.pendingTelegraph) {
        if (now >= m.pendingTelegraph.resolveAt) {
          const tg = m.pendingTelegraph;
          m.pendingTelegraph = null;
          this.resolveBossTelegraph(m, tg);
        }
        continue; // Boss pauses briefly while winding up slam
      }

      let targetRp: RuntimePlayer | undefined;
      if (m.targetPlayerId) {
        for (const rp of this.players.values()) {
          if (rp.state.id === m.targetPlayerId && rp.state.mapId === m.mapId && rp.state.hp > 0) {
            targetRp = rp;
            break;
          }
        }
        if (!targetRp || dist(m.x, m.y, targetRp.state.x, targetRp.state.y) > 500) {
          m.targetPlayerId = null;
          targetRp = undefined;
          m.state = 'idle';
        }
      }

      if (!targetRp && def.aggroRange > 0) {
        let bestDist = def.aggroRange;
        for (const rp of this.players.values()) {
          if (rp.state.mapId !== m.mapId || rp.state.hp <= 0) continue;
          const d = dist(m.x, m.y, rp.state.x, rp.state.y);
          if (d < bestDist) {
            bestDist = d;
            targetRp = rp;
          }
        }
        if (targetRp) {
          m.targetPlayerId = targetRp.state.id;
          m.state = 'chase';
        }
      }

      if (targetRp) {
        const d = dist(m.x, m.y, targetRp.state.x, targetRp.state.y);

        // Trigger telegraphed Boss AoE when off cooldown!
        if (def.telegraphAoe && d <= def.telegraphAoe.radius + 95 && now - m.lastTelegraphTime >= def.telegraphAoe.cooldownMs) {
          m.lastTelegraphTime = now;
          const tgUid = `tg_${crypto.randomUUID().slice(0, 8)}`;
          const tx = targetRp.state.x;
          const ty = targetRp.state.y;
          m.pendingTelegraph = {
            uid: tgUid,
            x: tx,
            y: ty,
            radius: def.telegraphAoe.radius,
            damageMult: def.telegraphAoe.damageMult,
            label: def.telegraphAoe.label,
            color: def.telegraphAoe.color,
            resolveAt: now + def.telegraphAoe.windupMs,
          };
          this.cb.emitToMap(m.mapId, 'boss:telegraph', {
            uid: tgUid,
            mapId: m.mapId,
            x: tx,
            y: ty,
            radius: def.telegraphAoe.radius,
            windupMs: def.telegraphAoe.windupMs,
            label: def.telegraphAoe.label,
            color: def.telegraphAoe.color,
          } satisfies BossTelegraphEvent);
          continue;
        }

        if (d <= def.attackRange) {
          m.state = 'attack';
          m.flipX = targetRp.state.x < m.x;
          if (now - m.lastAttackTime >= def.attackCooldownMs) {
            m.lastAttackTime = now;
            this.applyMonsterAttackToPlayer(m, targetRp, 1.0);
          }
        } else {
          m.state = 'chase';
          const step = def.moveSpeed * 1.15 * dt;
          const dx = targetRp.state.x - m.x;
          const dy = targetRp.state.y - m.y;
          const mx = (dx / d) * step;
          const my = (dy / d) * step;
          const resolved = this.resolveCollisions(m.mapId, m.x + mx, m.y + my);
          m.x = resolved.x;
          m.y = resolved.y;
          m.flipX = dx < 0;
        }
      } else {
        if (now >= m.nextWanderTime) {
          m.wanderTargetX = clamp(m.x + (Math.random() * 220 - 110), m.minX, m.maxX);
          m.wanderTargetY = clamp(m.y + (Math.random() * 180 - 90), m.minY, m.maxY);
          m.nextWanderTime = now + 2600 + Math.random() * 3500;
          m.state = 'wander';
        }
        const dx = m.wanderTargetX - m.x;
        const dy = m.wanderTargetY - m.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const step = Math.min(d, def.moveSpeed * 0.65 * dt);
          const resolved = this.resolveCollisions(m.mapId, m.x + (dx / d) * step, m.y + (dy / d) * step);
          m.x = resolved.x;
          m.y = resolved.y;
          m.flipX = dx < 0;
        } else {
          m.state = 'idle';
        }
      }
    }

    if (bossStateChanged || this.tickCount % 60 === 0) {
      this.cb.emitAll('world:boss_status', this.getBossStatuses());
    }

    // 3. Expire old ground loots after 75s
    for (const [uid, loot] of this.loots.entries()) {
      if (now - loot.createdAt > 75000) {
        this.loots.delete(uid);
        this.cb.emitToMap(loot.mapId, 'loot:remove', { uid });
      }
    }

    // 4. Broadcast snapshots per active map
    const activeMaps = new Set<MapId>();
    for (const rp of this.players.values()) {
      activeMaps.add(rp.state.mapId);
    }
    for (const mapId of activeMaps) {
      this.cb.emitToMap(mapId, 'world:snapshot', {
        players: this.getPublicPlayersOnMap(mapId),
        monsters: this.getMonstersOnMap(mapId),
      });
    }
  }

  private resolveBossTelegraph(boss: RuntimeMonster, tg: PendingTelegraph): void {
    this.emitCombatEvent({
      type: 'boss_aoe',
      mapId: boss.mapId,
      sourceId: boss.uid,
      x: tg.x,
      y: tg.y,
      radius: tg.radius,
      label: tg.label,
    });
    for (const rp of this.players.values()) {
      if (rp.state.mapId !== boss.mapId || rp.state.hp <= 0) continue;
      if (dist(rp.state.x, rp.state.y, tg.x, tg.y) <= tg.radius) {
        this.applyMonsterAttackToPlayer(boss, rp, tg.damageMult, true);
      }
    }
  }

  private applyMonsterAttackToPlayer(
    monster: RuntimeMonster,
    rp: RuntimePlayer,
    mult = 1.0,
    unavoidable = false,
  ): void {
    const def = MONSTERS[monster.defId];
    const d = rp.state.derived;

    if (!unavoidable) {
      const fleeChance = clamp(d.flee - (45 + def.level * 4), 5, 65);
      if (Math.random() * 100 < fleeChance) {
        this.emitCombatEvent({
          type: 'miss',
          mapId: rp.state.mapId,
          sourceId: monster.uid,
          targetId: rp.state.id,
          x: rp.state.x,
          y: rp.state.y,
          isPlayerTarget: true,
        });
        return;
      }
    }

    const dmg = Math.max(1, Math.floor(def.atk * mult * (0.85 + Math.random() * 0.28) - d.def * 0.65));
    rp.state.hp = Math.max(0, rp.state.hp - dmg);
    rp.state.sitting = false;

    this.emitCombatEvent({
      type: 'damage',
      mapId: rp.state.mapId,
      sourceId: monster.uid,
      targetId: rp.state.id,
      x: rp.state.x,
      y: rp.state.y,
      amount: dmg,
      vfx: def.rangedVfx,
      isPlayerTarget: true,
    });

    if (rp.state.hp <= 0) {
      rp.targetMonsterUid = null;
      rp.moveInput = null;
      rp.pendingCast = null;
      rp.state.castingSkillId = null;
      this.sendNotice(rp, 'Oh no, you fainted! Click "Return to Save Point" to respawn in town.');
    }
    this.syncSelf(rp);
  }

  private emitCombatEvent(event: CombatEvent): void {
    this.cb.emitToMap(event.mapId, 'combat:event', event);
  }

  private syncSelf(rp: RuntimePlayer): void {
    this.cb.emitToSocket(rp.socketId, 'player:self', rp.state);
  }

  private sendNotice(rp: RuntimePlayer, text: string): void {
    this.cb.emitToSocket(rp.socketId, 'chat:message', {
      id: crypto.randomUUID().slice(0, 8),
      channel: 'system',
      senderName: 'System',
      text,
      timestamp: Date.now(),
    } satisfies ChatMessage);
  }

  private broadcastSystem(text: string): void {
    this.cb.emitAll('chat:message', {
      id: crypto.randomUUID().slice(0, 8),
      channel: 'system',
      senderName: 'Tamago World',
      text,
      timestamp: Date.now(),
    } satisfies ChatMessage);
  }
}
