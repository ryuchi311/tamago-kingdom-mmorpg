import { io, type Socket } from 'socket.io-client';
import type {
  BossStatusEntry,
  BossTelegraphEvent,
  ChatMessage,
  CombatEvent,
  EquipSlot,
  GroundLoot,
  JobId,
  LeaderboardEntry,
  MapId,
  MonsterInstance,
  PlayerState,
  PublicPlayer,
  StatKey,
  TowerStatePayload,
} from '@tamago/shared';

export interface WorldInitPayload {
  self: PlayerState;
  players: PublicPlayer[];
  monsters: MonsterInstance[];
  loots: GroundLoot[];
}

export interface WorldSnapshotPayload {
  players: PublicPlayer[];
  monsters: MonsterInstance[];
}

export interface NetworkHandlers {
  onConnect?: () => void;
  onDisconnect?: () => void;
  onWorldInit?: (data: WorldInitPayload) => void;
  onMapChanged?: (data: WorldInitPayload) => void;
  onSnapshot?: (data: WorldSnapshotPayload) => void;
  onSelfUpdate?: (self: PlayerState) => void;
  onPlayerLeft?: (id: string) => void;
  onLootSpawn?: (loot: GroundLoot) => void;
  onLootRemove?: (uid: string) => void;
  onCombatEvent?: (event: CombatEvent) => void;
  onBossTelegraph?: (tg: BossTelegraphEvent) => void;
  onBossStatus?: (statuses: BossStatusEntry[]) => void;
  onTowerState?: (tower: TowerStatePayload) => void;
  onLeaderboard?: (entries: LeaderboardEntry[]) => void;
  onAuthError?: (message: string) => void;
  onChatMessage?: (msg: ChatMessage) => void;
}

export class GameNetwork {
  private socket: Socket;
  private lastJoin: { name: string; starterJob: JobId; pin?: string } | null = null;
  private timedOut = false;

  constructor(private handlers: NetworkHandlers) {
    const url = window.location.origin;
    this.socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.socket.on('connect', () => {
      this.handlers.onConnect?.();
      // Auto-rejoin seamlessly if mobile screen locked or network blipped within the 1-hour session
      if (this.lastJoin && !this.timedOut && !this.socket.recovered) {
        this.socket.emit('player:join', this.lastJoin);
      }
    });
    this.socket.on('disconnect', () => this.handlers.onDisconnect?.());
    this.socket.on('session:timeout', () => {
      this.timedOut = true;
      this.lastJoin = null;
    });
    this.socket.on('world:init', (d: WorldInitPayload) => this.handlers.onWorldInit?.(d));
    this.socket.on('world:map_changed', (d: WorldInitPayload) => this.handlers.onMapChanged?.(d));
    this.socket.on('world:snapshot', (d: WorldSnapshotPayload) => this.handlers.onSnapshot?.(d));
    this.socket.on('player:self', (s: PlayerState) => this.handlers.onSelfUpdate?.(s));
    this.socket.on('player:left', (d: { id: string }) => this.handlers.onPlayerLeft?.(d.id));
    this.socket.on('loot:spawn', (l: GroundLoot) => this.handlers.onLootSpawn?.(l));
    this.socket.on('loot:remove', (d: { uid: string }) => this.handlers.onLootRemove?.(d.uid));
    this.socket.on('combat:event', (e: CombatEvent) => this.handlers.onCombatEvent?.(e));
    this.socket.on('boss:telegraph', (tg: BossTelegraphEvent) => this.handlers.onBossTelegraph?.(tg));
    this.socket.on('world:boss_status', (st: BossStatusEntry[]) => this.handlers.onBossStatus?.(st));
    this.socket.on('tower:state', (tw: TowerStatePayload) => this.handlers.onTowerState?.(tw));
    this.socket.on('world:leaderboard', (lb: LeaderboardEntry[]) => this.handlers.onLeaderboard?.(lb));
    this.socket.on('auth:error', (e: { message: string }) => this.handlers.onAuthError?.(e.message));
    this.socket.on('chat:message', (m: ChatMessage) => this.handlers.onChatMessage?.(m));
  }

  public join(name: string, starterJob: JobId, pin?: string): void {
    this.timedOut = false;
    this.lastJoin = { name, starterJob, pin };
    this.socket.emit('player:join', { name, starterJob, pin });
  }

  public moveTo(x: number, y: number): void {
    this.socket.emit('player:move_to', { x, y });
  }

  public moveDir(dx: number, dy: number): void {
    this.socket.emit('player:move_dir', { dx, dy });
  }

  public toggleSit(): void {
    this.socket.emit('player:sit');
  }

  public attack(monsterUid: string): void {
    this.socket.emit('player:attack', { monsterUid });
  }

  public castSkill(skillId: string, targetUid?: string | null): void {
    this.socket.emit('player:skill', { skillId, targetUid: targetUid ?? null });
  }

  public pickup(lootUid: string): void {
    this.socket.emit('player:pickup', { lootUid });
  }

  public statUp(stat: StatKey): void {
    this.socket.emit('player:stat_up', { stat });
  }

  public skillUp(skillId: string): void {
    this.socket.emit('player:skill_up', { skillId });
  }

  public setPet(petId: string | null): void {
    this.socket.emit('player:set_pet', { petId });
  }

  public setPin(pin: string): void {
    this.socket.emit('player:set_pin', { pin });
  }

  public towerAction(action: 'next' | 'restart' | 'jump', floor?: number): void {
    this.socket.emit('tower:action', { action, floor });
  }

  public requestLeaderboard(): void {
    this.socket.emit('leaderboard:request');
  }

  public useItem(itemId: string): void {
    this.socket.emit('player:use_item', { itemId });
  }

  public unequip(slot: EquipSlot): void {
    this.socket.emit('player:unequip', { slot });
  }

  public setHotbar(index: number, value: string | null): void {
    this.socket.emit('player:set_hotbar', { index, value });
  }

  public npcAction(payload: {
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
  }): void {
    this.socket.emit('player:npc_action', payload);
  }

  public requestBossStatus(): void {
    this.socket.emit('boss:request_status');
  }

  public respawn(): void {
    this.socket.emit('player:respawn');
  }

  public sendChat(text: string, channel: 'local' | 'world' = 'world'): void {
    this.socket.emit('chat:send', { text, channel });
  }
}
