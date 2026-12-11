import Phaser from 'phaser';
import {
  ELEMENT_META,
  getNpcsOnMap,
  JOB_ORDER,
  MAPS,
  MONSTERS,
  PETS,
  type BossTelegraphEvent,
  type ChatMessage,
  type CombatEvent,
  type Direction,
  type GroundLoot,
  type MapId,
  type MonsterInstance,
  type NpcDef,
  type PetId,
  type PlayerState,
  type PublicPlayer,
} from '@tamago/shared';
import { ensureMapGroundTexture } from './mapRenderer';
import { sound } from '../sound';

export interface SceneCallbacks {
  onReady?: () => void;
  onMoveTo: (x: number, y: number) => void;
  onMoveDir: (dx: number, dy: number) => void;
  onAttackMonster: (uid: string) => void;
  onPickupLoot: (uid: string) => void;
  onInteractNpc: (npc: NpcDef) => void;
  onTargetChanged?: (monster: MonsterInstance | null) => void;
}

interface PlayerVisual {
  id: string;
  data: PublicPlayer;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  auraRing: Phaser.GameObjects.Arc;
  castCircle: Phaser.GameObjects.Graphics;
  sprite: Phaser.GameObjects.Image;
  hatContainer: Phaser.GameObjects.Container;
  renderedHatId: string | null;
  petContainer: Phaser.GameObjects.Container;
  petSprite: Phaser.GameObjects.Image;
  petBubble: Phaser.GameObjects.Text;
  petBubbleUntil: number;
  nextPetTalkAt: number;
  renderedPetId: string | null;
  nameText: Phaser.GameObjects.Text;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  castBarBg: Phaser.GameObjects.Rectangle;
  castBarFill: Phaser.GameObjects.Rectangle;
  chatBubble: Phaser.GameObjects.Container | null;
  chatExpireAt: number;
  bobPhase: number;
  lastX: number;
  lastY: number;
  lungeUntil: number;
  hurtUntil: number;
}

interface MonsterVisual {
  uid: string;
  data: MonsterInstance;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  mvpRing?: Phaser.GameObjects.Arc;
  sprite: Phaser.GameObjects.Image;
  nameText: Phaser.GameObjects.Text;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  bobPhase: number;
  hurtUntil: number;
}

interface LootVisual {
  uid: string;
  data: GroundLoot;
  container: Phaser.GameObjects.Container;
  bobPhase: number;
}

interface PetalParticle {
  gfx: Phaser.GameObjects.Ellipse;
  vx: number;
  vy: number;
  rotSpeed: number;
  phase: number;
}

const DIRECTIONS: Direction[] = ['front', 'threequarter', 'side', 'back'];

export class WorldScene extends Phaser.Scene {
  private cb!: SceneCallbacks;
  private currentMapId: MapId = 'tamago_town';
  private selfId: string | null = null;
  private selfState: PlayerState | null = null;

  private groundImage: Phaser.GameObjects.Image | null = null;
  private mapStaticObjects: Phaser.GameObjects.GameObject[] = [];
  private portalRings: Phaser.GameObjects.Arc[] = [];
  private npcContainers: { npc: NpcDef; container: Phaser.GameObjects.Container; sprite: Phaser.GameObjects.Image; badge: Phaser.GameObjects.Text }[] = [];

  private playerVisuals = new Map<string, PlayerVisual>();
  private monsterVisuals = new Map<string, MonsterVisual>();
  private lootVisuals = new Map<string, LootVisual>();

  private selectedMonsterUid: string | null = null;
  private targetReticle: Phaser.GameObjects.Arc | null = null;
  private clickMarker: Phaser.GameObjects.Arc | null = null;

  private petals: PetalParticle[] = [];
  private wasdKeys: { w: Phaser.Input.Keyboard.Key; a: Phaser.Input.Keyboard.Key; s: Phaser.Input.Keyboard.Key; d: Phaser.Input.Keyboard.Key } | null = null;
  private lastWasd = { dx: 0, dy: 0 };
  private predictedTarget: { x: number; y: number } | null = null;
  private predictedDir: { dx: number; dy: number } | null = null;
  private cameraTargetReady = false;
  private readyFired = false;

  constructor() {
    super({ key: 'WorldScene' });
  }

  public bindCallbacks(cb: SceneCallbacks): void {
    this.cb = cb;
  }

  public preload(): void {
    for (const job of JOB_ORDER) {
      for (const dir of DIRECTIONS) {
        this.load.image(`char_${job}_${dir}`, `/assets/characters/${job}_${dir}.png`);
      }
    }

    // All 6 NPC sprites
    for (const key of ['npc_kafra', 'npc_jobmaster', 'npc_shop', 'npc_quest', 'npc_blacksmith', 'npc_scout']) {
      this.load.image(key, `/assets/npcs/${key}.png`);
    }

    // All 18 escalating Monster & MVP sprites
    for (const mobId of Object.keys(MONSTERS)) {
      this.load.image(`mob_${mobId}`, `/assets/monsters/mob_${mobId}.png`);
    }

    // 6 Environment Props
    this.load.image('prop_fountain', '/assets/props/prop_fountain.png');
    this.load.image('prop_cottage', '/assets/props/prop_cottage.png');
    this.load.image('prop_oak_tree', '/assets/props/prop_oak_tree.png');
    this.load.image('prop_sakura_tree', '/assets/props/prop_sakura_tree.png');
    this.load.image('prop_market_stall', '/assets/props/prop_market_stall.png');
    this.load.image('prop_portal_arch', '/assets/props/prop_portal_arch.png');
  }

  public create(): void {
    this.cameras.main.setBackgroundColor('#75c465');

    this.targetReticle = this.add.circle(0, 0, 34, 0xff4d6d, 0.16);
    this.targetReticle.setStrokeStyle(3, 0xff4d6d, 0.9);
    this.targetReticle.setScale(1, 0.56);
    this.targetReticle.setVisible(false);
    this.targetReticle.setDepth(5);

    this.clickMarker = this.add.circle(0, 0, 18, 0x4cc9f0, 0.18);
    this.clickMarker.setStrokeStyle(2.5, 0xfff3b0, 0.95);
    this.clickMarker.setScale(1, 0.56);
    this.clickMarker.setVisible(false);
    this.clickMarker.setDepth(4);

    if (this.input.keyboard) {
      this.wasdKeys = {
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
      };
    }

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      if (!this.selfId) return;
      if (pointer.event.target !== this.game.canvas) return;
      if (pointer.rightButtonDown()) return;
      if (currentlyOver.length > 0) return;

      const wx = pointer.worldX;
      const wy = pointer.worldY;

      // Forgiving mobile/desktop tap snap: if user tapped near an NPC, Monster, or Loot, engage it directly!
      for (const lv of this.lootVisuals.values()) {
        if (Phaser.Math.Distance.Between(wx, wy, lv.container.x, lv.container.y) <= 34) {
          sound.coin();
          this.cb?.onPickupLoot(lv.uid);
          return;
        }
      }
      for (const item of this.npcContainers) {
        if (Phaser.Math.Distance.Between(wx, wy, item.container.x, item.container.y - 28) <= 44) {
          sound.click();
          this.cb?.onInteractNpc(item.npc);
          return;
        }
      }
      for (const mv of this.monsterVisuals.values()) {
        if (Phaser.Math.Distance.Between(wx, wy, mv.container.x, mv.container.y - 24) <= 42) {
          this.selectedMonsterUid = mv.uid;
          this.predictedTarget = null;
          this.predictedDir = null;
          this.cb?.onTargetChanged?.(mv.data);
          this.cb?.onAttackMonster(mv.uid);
          return;
        }
      }

      // Instant 0ms local movement prediction + ground marker!
      this.selectedMonsterUid = null;
      this.cb?.onTargetChanged?.(null);
      this.predictedDir = null;
      this.predictedTarget = { x: wx, y: wy };
      this.showClickMarker(wx, wy);
      this.cb?.onMoveTo(wx, wy);
    });

    this.buildMap('tamago_town');
    this.cameras.main.centerOn(800, 660);

    if (!this.readyFired) {
      this.readyFired = true;
      this.cb?.onReady?.();
    }
  }

  private showClickMarker(x: number, y: number): void {
    if (!this.clickMarker) return;
    this.clickMarker.setPosition(x, y);
    this.clickMarker.setVisible(true);
    this.clickMarker.setAlpha(0.95);
    this.clickMarker.setScale(0.65, 0.36);
    this.tweens.killTweensOf(this.clickMarker);
    this.tweens.add({
      targets: this.clickMarker,
      scaleX: 1.4,
      scaleY: 0.78,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.easeOut',
      onComplete: () => this.clickMarker?.setVisible(false),
    });
  }

  public loadWorld(
    self: PlayerState,
    players: PublicPlayer[],
    monsters: MonsterInstance[],
    loots: GroundLoot[],
    mapChanged = false,
  ): void {
    this.selfId = self.id;
    this.selfState = self;

    if (mapChanged || this.currentMapId !== self.mapId || !this.groundImage) {
      this.predictedTarget = null;
      this.predictedDir = null;
      this.clearDynamicEntities();
      this.buildMap(self.mapId);
      if (mapChanged) {
        sound.warp();
        this.cameras.main.flash(320, 220, 245, 255, true);
      }
      sound.setBiomeBgm(MAPS[self.mapId].theme);
    }

    this.applySnapshot(players, monsters);
    for (const l of loots) {
      this.spawnLoot(l);
    }

    const selfVis = this.playerVisuals.get(self.id);
    if (selfVis) {
      this.cameras.main.startFollow(selfVis.container, true, 0.14, 0.14);
      if (!this.cameraTargetReady || mapChanged) {
        this.cameras.main.centerOn(selfVis.container.x, selfVis.container.y);
        this.cameraTargetReady = true;
      }
    }
  }

  public updateSelfState(self: PlayerState): void {
    this.selfState = self;
    this.updateNpcQuestBadges();
  }

  public setPredictedDir(dx: number, dy: number): void {
    this.predictedTarget = null;
    this.predictedDir = Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05 ? null : { dx, dy };
  }

  public getSelectedTargetUid(): string | null {
    return this.selectedMonsterUid;
  }

  public getMinimapState(): {
    mapId: MapId;
    self: { x: number; y: number } | null;
    players: { id: string; x: number; y: number }[];
    monsters: { x: number; y: number; isMvp?: boolean; isMiniBoss?: boolean }[];
  } {
    const selfVis = this.selfId ? this.playerVisuals.get(this.selfId) : undefined;
    const players: { id: string; x: number; y: number }[] = [];
    for (const p of this.playerVisuals.values()) {
      players.push({ id: p.id, x: p.container.x, y: p.container.y });
    }
    const monsters: { x: number; y: number; isMvp?: boolean; isMiniBoss?: boolean }[] = [];
    for (const m of this.monsterVisuals.values()) {
      monsters.push({ x: m.container.x, y: m.container.y, isMvp: m.data.isMvp, isMiniBoss: m.data.isMiniBoss });
    }
    return {
      mapId: this.currentMapId,
      self: selfVis ? { x: selfVis.container.x, y: selfVis.container.y } : null,
      players,
      monsters,
    };
  }

  public pickupNearestLoot(): boolean {
    if (!this.selfId) return false;
    const selfVis = this.playerVisuals.get(this.selfId);
    if (!selfVis) return false;
    let bestUid: string | null = null;
    let bestD = 195;
    for (const lv of this.lootVisuals.values()) {
      const d = Phaser.Math.Distance.Between(selfVis.container.x, selfVis.container.y, lv.container.x, lv.container.y);
      if (d < bestD) {
        bestD = d;
        bestUid = lv.uid;
      }
    }
    if (bestUid) {
      this.cb?.onPickupLoot(bestUid);
      sound.coin();
      return true;
    }
    return false;
  }

  public attackNearestMonster(): boolean {
    if (!this.selfId) return false;
    const selfVis = this.playerVisuals.get(this.selfId);
    if (!selfVis) return false;
    let best: MonsterVisual | null = null;
    let bestD = 420;
    for (const mv of this.monsterVisuals.values()) {
      const d = Phaser.Math.Distance.Between(selfVis.container.x, selfVis.container.y, mv.container.x, mv.container.y);
      if (d < bestD) {
        bestD = d;
        best = mv;
      }
    }
    if (best) {
      this.selectedMonsterUid = best.uid;
      this.cb?.onTargetChanged?.(best.data);
      this.cb?.onAttackMonster(best.uid);
      return true;
    }
    return false;
  }

  private clearDynamicEntities(): void {
    for (const p of this.playerVisuals.values()) {
      p.container.destroy();
      p.petContainer.destroy();
    }
    this.playerVisuals.clear();
    for (const m of this.monsterVisuals.values()) m.container.destroy();
    this.monsterVisuals.clear();
    for (const l of this.lootVisuals.values()) l.container.destroy();
    this.lootVisuals.clear();
    this.selectedMonsterUid = null;
    this.targetReticle?.setVisible(false);
  }

  private buildMap(mapId: MapId): void {
    this.currentMapId = mapId;
    const map = MAPS[mapId];

    for (const obj of this.mapStaticObjects) obj.destroy();
    this.mapStaticObjects = [];
    this.portalRings = [];
    this.npcContainers = [];
    for (const p of this.petals) p.gfx.destroy();
    this.petals = [];

    if (this.groundImage) {
      this.groundImage.destroy();
      this.groundImage = null;
    }

    const bgHex =
      map.theme === 'cavern'
        ? '#1a233b'
        : map.theme === 'desert'
          ? '#d9a452'
          : map.theme === 'citadel'
            ? '#1a1428'
            : map.theme === 'tower'
              ? '#5878b8'
              : '#75c465';
    this.cameras.main.setBackgroundColor(bgHex);

    const groundKey = ensureMapGroundTexture(this, map);
    this.groundImage = this.add.image(0, 0, groundKey).setOrigin(0, 0).setDepth(0);
    this.cameras.main.setBounds(0, 0, map.width, map.height);

    // 1. Place Props
    for (const prop of map.props) {
      const scale = prop.scale ?? 1.0;
      const shadowW = prop.type === 'cottage' ? 195 * scale : prop.type === 'fountain' ? 165 * scale : 110 * scale;
      const shadowH = shadowW * 0.42;
      const shadow = this.add.ellipse(prop.x, prop.y + 8, shadowW, shadowH, 0x101820, 0.28);
      shadow.setDepth(2);
      this.mapStaticObjects.push(shadow);

      const img = this.add.image(prop.x, prop.y + 18, `prop_${prop.type}`);
      img.setOrigin(0.5, 0.88);
      img.setScale(scale);
      if (prop.tint) img.setTint(prop.tint);
      img.setDepth(prop.y);
      this.mapStaticObjects.push(img);
    }

    // 2. Place Glowing Warp Portals
    for (const portal of map.portals) {
      const outer = this.add.circle(portal.x, portal.y, 44, 0x48cae4, 0.24);
      outer.setStrokeStyle(3, 0x90e0ef, 0.95);
      outer.setScale(1, 0.58);
      outer.setDepth(6);

      const inner = this.add.circle(portal.x, portal.y, 26, 0xcaf0f8, 0.35);
      inner.setScale(1, 0.58);
      inner.setDepth(7);

      const label = this.add
        .text(portal.x, portal.y - 86, portal.label, {
          fontFamily: 'Fredoka, sans-serif',
          fontSize: '14px',
          color: '#ffffff',
          backgroundColor: 'rgba(20, 42, 74, 0.82)',
          padding: { x: 10, y: 4 },
          stroke: '#0b1e36',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(portal.y + 180);

      this.portalRings.push(outer, inner);
      this.mapStaticObjects.push(outer, inner, label);
    }

    // 3. Place Interactive NPCs
    for (const npc of getNpcsOnMap(mapId)) {
      const container = this.add.container(npc.x, npc.y);
      container.setDepth(npc.y);

      const shadow = this.add.ellipse(0, 4, 54, 22, 0x1a2e1a, 0.3);
      const glow = this.add.circle(0, 2, 34, npc.role === 'blacksmith' ? 0xff9f1c : 0xffe066, 0.16);
      glow.setScale(1, 0.52);

      const sprite = this.add.image(0, 6, npc.spriteKey);
      sprite.setOrigin(0.5, 0.92);
      sprite.setScale(0.76);

      const titleText = this.add
        .text(0, 14, `${npc.name}`, {
          fontFamily: 'Fredoka, sans-serif',
          fontSize: '13px',
          color: '#fff6c2',
          stroke: '#3a2210',
          strokeThickness: 3.5,
        })
        .setOrigin(0.5, 0);

      const subText = this.add
        .text(0, 30, `<${npc.title}>`, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '11px',
          color: '#9bf6ff',
          stroke: '#182b44',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0);

      const badgeIcon =
        npc.role === 'quest' || npc.role === 'scout'
          ? '!'
          : npc.role === 'blacksmith'
            ? '⚒️'
            : '💬';
      const badge = this.add
        .text(0, -104, badgeIcon, {
          fontFamily: 'Fredoka, sans-serif',
          fontSize: badgeIcon === '!' ? '26px' : '19px',
          color: '#ffd60a',
          stroke: '#5a2d00',
          strokeThickness: 4,
        })
        .setOrigin(0.5);

      container.add([shadow, glow, sprite, titleText, subText, badge]);

      sprite.setInteractive({ useHandCursor: true });
      sprite.on('pointerover', () => {
        sprite.setTint(0xfffbe0);
        sprite.setScale(0.82);
      });
      sprite.on('pointerout', () => {
        sprite.clearTint();
        sprite.setScale(0.76);
      });
      sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (!this.selfId) return;
        if (pointer.event.target !== this.game.canvas) return;
        sound.click();
        this.cb?.onInteractNpc(npc);
      });

      this.mapStaticObjects.push(container);
      this.npcContainers.push({ npc, container, sprite, badge });
    }

    this.updateNpcQuestBadges();

    // 4. Biome-Specific Ambient Particles
    const count = map.theme === 'sakura' || map.theme === 'citadel' ? 36 : 24;
    for (let i = 0; i < count; i++) {
      let color = 0xfff8b8;
      let vx = -14 - Math.random() * 18;
      let vy = 14 + Math.random() * 20;
      if (map.theme === 'sakura' || (map.theme === 'town' && i % 2 === 0)) {
        color = i % 3 === 0 ? 0xffb3c6 : 0xffd6e0;
      } else if (map.theme === 'cavern') {
        color = i % 2 === 0 ? 0x72efdd : 0x90e0ef;
        vx = (Math.random() - 0.5) * 10;
        vy = -10 - Math.random() * 14; // floating cyan crystal dust rising!
      } else if (map.theme === 'desert') {
        color = i % 2 === 0 ? 0xffe5b4 : 0xffd166;
        vx = 32 + Math.random() * 34; // warm desert breeze blowing east!
        vy = 4 + Math.random() * 10;
      } else if (map.theme === 'citadel') {
        color = i % 2 === 0 ? 0xe879f9 : 0xfb7185;
        vx = (Math.random() - 0.5) * 14;
        vy = -18 - Math.random() * 22; // rising arcane embers!
      }

      const gfx = this.add.ellipse(
        Math.random() * map.width,
        Math.random() * map.height,
        map.theme === 'sakura' ? 8 : 5,
        5,
        color,
        0.78,
      );
      gfx.setDepth(5000);
      this.petals.push({
        gfx,
        vx,
        vy,
        rotSpeed: (Math.random() - 0.5) * 3,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateNpcQuestBadges(): void {
    if (!this.selfState) return;
    for (const item of this.npcContainers) {
      if (item.npc.role !== 'quest' && item.npc.role !== 'scout') continue;
      const quests = Object.values(this.selfState.quests);
      const hasTurnin = quests.some((q) => q.completed && !q.turnedIn);
      if (hasTurnin && item.npc.role === 'quest') {
        item.badge.setText('?');
        item.badge.setColor('#52ff9b');
      } else {
        item.badge.setText('!');
        item.badge.setColor('#ffd60a');
      }
    }
  }

  public showBossTelegraph(tg: BossTelegraphEvent): void {
    if (tg.mapId !== this.currentMapId) return;
    const colNum = Phaser.Display.Color.HexStringToColor(tg.color || '#ff4d6d').color;

    const outer = this.add.circle(tg.x, tg.y, tg.radius, 0xff2a55, 0.14).setDepth(8);
    outer.setStrokeStyle(3.5, colNum, 0.95);
    outer.setScale(1, 0.62);

    const inner = this.add.circle(tg.x, tg.y, tg.radius, colNum, 0.34).setDepth(9);
    inner.setScale(0.08, 0.05);

    const warn = this.add
      .text(tg.x, tg.y - 44, `⚠️ ${tg.label}`, {
        fontFamily: 'Fredoka, sans-serif',
        fontSize: '16px',
        color: '#fff3b0',
        stroke: '#590d22',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(4900);

    this.tweens.add({
      targets: inner,
      scaleX: 1.0,
      scaleY: 0.62,
      duration: tg.windupMs,
      ease: 'Linear',
      onComplete: () => {
        outer.destroy();
        inner.destroy();
        warn.destroy();
      },
    });
  }

  public applySnapshot(players: PublicPlayer[], monsters: MonsterInstance[]): void {
    const seenPlayers = new Set<string>();
    for (const p of players) {
      seenPlayers.add(p.id);
      let pv = this.playerVisuals.get(p.id);
      if (!pv) {
        pv = this.createPlayerVisual(p);
        this.playerVisuals.set(p.id, pv);
      } else {
        pv.data = p;
      }
    }
    for (const [id, pv] of this.playerVisuals.entries()) {
      if (!seenPlayers.has(id)) {
        pv.container.destroy();
        pv.petContainer.destroy();
        this.playerVisuals.delete(id);
      }
    }

    const seenMonsters = new Set<string>();
    for (const m of monsters) {
      seenMonsters.add(m.uid);
      let mv = this.monsterVisuals.get(m.uid);
      if (!mv) {
        mv = this.createMonsterVisual(m);
        this.monsterVisuals.set(m.uid, mv);
      } else {
        mv.data = m;
      }
      if (this.selectedMonsterUid === m.uid) {
        this.cb?.onTargetChanged?.(m);
      }
    }
    for (const [uid, mv] of this.monsterVisuals.entries()) {
      if (!seenMonsters.has(uid)) {
        mv.container.destroy();
        this.monsterVisuals.delete(uid);
        if (this.selectedMonsterUid === uid) {
          this.selectedMonsterUid = null;
          this.targetReticle?.setVisible(false);
          this.cb?.onTargetChanged?.(null);
        }
      }
    }
  }

  private rebuildHeadgearVisual(container: Phaser.GameObjects.Container, hatId: string | null): void {
    container.removeAll(true);
    if (!hatId) return;

    if (hatId === 'poring_hat') {
      const mini = this.add.image(0, -4, 'mob_poring').setScale(0.28);
      container.add(mini);
    } else if (hatId === 'king_eggy_crown') {
      const g = this.add.graphics();
      g.fillStyle(0xffd700, 1);
      g.lineStyle(2.5, 0x5c3614, 1);
      g.beginPath();
      g.moveTo(-14, 4);
      g.lineTo(-16, -10);
      g.lineTo(-7, -3);
      g.lineTo(0, -14);
      g.lineTo(7, -3);
      g.lineTo(16, -10);
      g.lineTo(14, 4);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.fillStyle(0xe63946, 1);
      g.fillCircle(0, -2, 3);
      container.add(g);
    } else if (hatId === 'bapho_horns') {
      const g = this.add.graphics();
      g.fillStyle(0xf2c94c, 1);
      g.lineStyle(2.5, 0x482b1e, 1);
      // Left & right curved majestic horns
      g.fillTriangle(-12, 2, -28, -14, -22, 6);
      g.strokeTriangle(-12, 2, -28, -14, -22, 6);
      g.fillTriangle(12, 2, 28, -14, 22, 6);
      g.strokeTriangle(12, 2, 28, -14, 22, 6);
      g.fillStyle(0xc084fc, 1);
      g.fillCircle(0, -2, 4);
      container.add(g);
    } else if (hatId === 'sakura_crown') {
      const g = this.add.graphics();
      g.lineStyle(2, 0x5c3614, 1);
      const pts = [
        [-14, 2],
        [-7, -3],
        [0, -5],
        [7, -3],
        [14, 2],
      ];
      for (const [px, py] of pts) {
        g.fillStyle(0xffb3c6, 1);
        g.fillCircle(px, py, 5.5);
        g.strokeCircle(px, py, 5.5);
        g.fillStyle(0xffe066, 1);
        g.fillCircle(px, py, 2);
      }
      container.add(g);
    } else if (hatId === 'angel_halo') {
      const g = this.add.graphics();
      g.lineStyle(4, 0xfff3b0, 0.95);
      g.strokeEllipse(0, -10, 34, 10);
      g.lineStyle(2, 0xffd700, 1);
      g.strokeEllipse(0, -10, 34, 10);
      // Tiny celestial side wings
      g.fillStyle(0xffffff, 0.96);
      g.lineStyle(1.8, 0x90e0ef, 1);
      g.fillEllipse(-22, 2, 14, 8);
      g.strokeEllipse(-22, 2, 14, 8);
      g.fillEllipse(22, 2, 14, 8);
      g.strokeEllipse(22, 2, 14, 8);
      container.add(g);
    }
  }

  public removePlayer(id: string): void {
    const pv = this.playerVisuals.get(id);
    if (pv) {
      pv.container.destroy();
      pv.petContainer.destroy();
      this.playerVisuals.delete(id);
    }
  }

  private createPlayerVisual(p: PublicPlayer): PlayerVisual {
    const container = this.add.container(p.x, p.y);
    container.setDepth(p.y);

    const shadow = this.add.ellipse(0, 4, 48, 20, 0x1a2e1a, 0.3);
    const auraRing = this.add.circle(0, 2, 34, 0xffdf4d, 0.14);
    auraRing.setStrokeStyle(2.5, 0xffe066, 0.85);
    auraRing.setScale(1, 0.54);
    auraRing.setVisible(false);

    const castCircle = this.add.graphics();
    castCircle.setVisible(false);

    const sprite = this.add.image(0, 6, `char_${p.job}_${p.dir}`);
    sprite.setOrigin(0.5, 0.92);
    sprite.setScale(0.76);
    sprite.setFlipX(p.flipX);

    const hatContainer = this.add.container(0, -68);

    // Live Following Cute Pet Companion!
    const petContainer = this.add.container(p.x - 46, p.y + 10);
    petContainer.setDepth(p.y - 1);
    const petShadow = this.add.ellipse(0, 4, 30, 12, 0x1a2e1a, 0.28);
    const petSprite = this.add.image(0, 4, 'mob_poring').setOrigin(0.5, 0.9).setScale(0.36);
    const petBubble = this.add
      .text(0, -44, '', {
        fontFamily: 'Fredoka, sans-serif',
        fontSize: '10.5px',
        color: '#3a2210',
        backgroundColor: 'rgba(255, 253, 240, 0.92)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    petContainer.add([petShadow, petSprite, petBubble]);
    petContainer.setVisible(Boolean(p.activePetId));

    const isSelf = p.id === this.selfId;
    const nameText = this.add
      .text(0, 14, `${p.name} [Lv.${p.baseLv}]`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: isSelf ? '#ffffff' : '#d8f3ff',
        stroke: '#1b2838',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5, 0);

    const hpBg = this.add.rectangle(0, 32, 54, 6, 0x1b263b, 0.85);
    hpBg.setStrokeStyle(1, 0xffffff, 0.45);
    const hpFill = this.add.rectangle(-26, 32, 52, 4, isSelf ? 0x52e078 : 0x60d394, 1).setOrigin(0, 0.5);

    const castBarBg = this.add.rectangle(0, -96, 62, 8, 0x16213e, 0.9).setVisible(false);
    castBarBg.setStrokeStyle(1, 0x90e0ef, 0.9);
    const castBarFill = this.add.rectangle(-30, -96, 60, 6, 0x4cc9f0, 1).setOrigin(0, 0.5).setVisible(false);

    container.add([shadow, auraRing, castCircle, sprite, hatContainer, nameText, hpBg, hpFill, castBarBg, castBarFill]);

    return {
      id: p.id,
      data: p,
      container,
      shadow,
      auraRing,
      castCircle,
      sprite,
      hatContainer,
      renderedHatId: null,
      petContainer,
      petSprite,
      petBubble,
      petBubbleUntil: 0,
      nextPetTalkAt: Date.now() + 3000 + Math.random() * 6000,
      renderedPetId: null,
      nameText,
      hpBg,
      hpFill,
      castBarBg,
      castBarFill,
      chatBubble: null,
      chatExpireAt: 0,
      bobPhase: Math.random() * Math.PI * 2,
      lastX: p.x,
      lastY: p.y,
      lungeUntil: 0,
      hurtUntil: 0,
    };
  }

  private createMonsterVisual(m: MonsterInstance): MonsterVisual {
    const def = MONSTERS[m.defId];
    const container = this.add.container(m.x, m.y);
    container.setDepth(m.y);

    const s = def.scale;
    const shadow = this.add.ellipse(0, 4, 48 * s, 20 * s, 0x121822, 0.3);

    let mvpRing: Phaser.GameObjects.Arc | undefined;
    if (m.isMvp || m.isMiniBoss) {
      const rCol = m.isMvp ? 0xffd700 : 0x38bdf8;
      mvpRing = this.add.circle(0, 2, m.isMvp ? 60 : 48, rCol, 0.16);
      mvpRing.setStrokeStyle(3.5, rCol, 0.95);
      mvpRing.setScale(1, 0.54);
      container.add(mvpRing);
    }

    const sprite = this.add.image(0, 8, `mob_${m.defId}`);
    sprite.setOrigin(0.5, 0.9);
    sprite.setScale(0.68 * s);
    sprite.setFlipX(m.flipX);

    const elemIcon = ELEMENT_META[m.element]?.icon ?? '';
    const nameColor = m.isMvp ? '#ffe066' : m.isMiniBoss ? '#7dd3fc' : def.aggroRange > 0 ? '#ffadad' : '#ffffff';
    const nameText = this.add
      .text(0, 14, `${elemIcon} ${m.name} Lv.${m.level}`, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: m.isMvp || m.isMiniBoss ? '13px' : '11.5px',
        fontStyle: 'bold',
        color: nameColor,
        stroke: '#24141c',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5, 0);

    const barW = m.isMvp ? 92 : m.isMiniBoss ? 72 : 52;
    const hpBg = this.add.rectangle(0, 31, barW, 6, 0x261218, 0.85);
    hpBg.setStrokeStyle(1, 0xffffff, 0.45);
    const hpFill = this.add
      .rectangle(-barW / 2 + 1, 31, barW - 2, 4, m.isMvp ? 0xffbe0b : m.isMiniBoss ? 0x38bdf8 : 0xff5964, 1)
      .setOrigin(0, 0.5);

    container.add([shadow, sprite, nameText, hpBg, hpFill]);

    sprite.setInteractive({ useHandCursor: true });
    sprite.on('pointerover', () => sprite.setTint(0xffeedd));
    sprite.on('pointerout', () => sprite.clearTint());
    sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.event.target !== this.game.canvas) return;
      this.selectedMonsterUid = m.uid;
      this.predictedTarget = null;
      this.predictedDir = null;
      this.cb?.onTargetChanged?.(m);
      this.cb?.onAttackMonster(m.uid);
    });

    return {
      uid: m.uid,
      data: m,
      container,
      shadow,
      mvpRing,
      sprite,
      nameText,
      hpBg,
      hpFill,
      bobPhase: Math.random() * Math.PI * 2,
      hurtUntil: 0,
    };
  }

  public spawnLoot(loot: GroundLoot): void {
    if (this.lootVisuals.has(loot.uid)) return;
    const container = this.add.container(loot.x, loot.y);
    container.setDepth(loot.y - 2);

    const shadow = this.add.ellipse(0, 8, 28, 12, 0x1a2e1a, 0.28);
    const glow = this.add.circle(
      0,
      -4,
      loot.isRareCard ? 24 : 16,
      Phaser.Display.Color.HexStringToColor(loot.color).color,
      loot.isRareCard ? 0.42 : 0.28,
    );

    const itemsToAdd: Phaser.GameObjects.GameObject[] = [shadow, glow];
    if (loot.isRareCard) {
      // Iconic Ragnarok Rare Card golden light beam!
      const beam = this.add.rectangle(0, -110, 22, 220, 0xffdf4d, 0.36);
      itemsToAdd.push(beam);
    }

    const icon = this.add.text(0, -8, loot.icon, { fontSize: loot.isRareCard ? '28px' : '22px' }).setOrigin(0.5);
    const label = this.add
      .text(0, 11, loot.isRareCard ? `★ ${loot.label} ★` : loot.label, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: loot.isRareCard ? '12px' : '11px',
        fontStyle: 'bold',
        color: loot.isRareCard ? '#ffd700' : '#fff8d6',
        backgroundColor: loot.isRareCard ? 'rgba(64, 24, 92, 0.88)' : 'rgba(20, 24, 38, 0.72)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 0);

    itemsToAdd.push(icon, label);
    container.add(itemsToAdd);

    icon.setY(-36);
    this.tweens.add({
      targets: icon,
      y: -8,
      duration: 380,
      ease: 'Bounce.easeOut',
    });

    const hitZone = this.add.zone(0, -4, 52, 48).setInteractive({ useHandCursor: true });
    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.event.target !== this.game.canvas) return;
      sound.coin();
      this.cb?.onPickupLoot(loot.uid);
    });
    container.add(hitZone);

    this.lootVisuals.set(loot.uid, {
      uid: loot.uid,
      data: loot,
      container,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  public removeLoot(uid: string): void {
    const lv = this.lootVisuals.get(uid);
    if (!lv) return;
    this.lootVisuals.delete(uid);
    this.tweens.add({
      targets: lv.container,
      y: lv.container.y - 24,
      alpha: 0,
      duration: 180,
      onComplete: () => lv.container.destroy(),
    });
  }

  public showChatBubble(msg: ChatMessage): void {
    if (!msg.senderId) return;
    const pv = this.playerVisuals.get(msg.senderId);
    if (!pv) return;

    if (pv.chatBubble) {
      pv.chatBubble.destroy();
      pv.chatBubble = null;
    }

    const bubble = this.add.container(0, -106);
    const txt = this.add
      .text(0, 0, msg.text, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#222b38',
        wordWrap: { width: 175 },
        align: 'center',
      })
      .setOrigin(0.5);

    const bw = Math.max(54, txt.width + 18);
    const bh = txt.height + 12;
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff, 0.95);
    bg.lineStyle(2, 0x456282, 0.9);
    bg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 10);
    bg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 10);
    bg.fillTriangle(-5, bh / 2 - 1, 5, bh / 2 - 1, 0, bh / 2 + 7);

    bubble.add([bg, txt]);
    pv.container.add(bubble);
    pv.chatBubble = bubble;
    pv.chatExpireAt = Date.now() + 4800;
  }

  public handleCombatEvent(ev: CombatEvent): void {
    const now = Date.now();

    if (ev.sourceId) {
      const attacker = this.playerVisuals.get(ev.sourceId);
      if (attacker) attacker.lungeUntil = now + 180;
    }

    if (ev.targetId && (ev.type === 'damage' || ev.type === 'crit')) {
      if (ev.isPlayerTarget) {
        const pv = this.playerVisuals.get(ev.targetId);
        if (pv) pv.hurtUntil = now + 180;
      } else {
        const mv = this.monsterVisuals.get(ev.targetId);
        if (mv) mv.hurtUntil = now + 170;
      }
    }

    const isNearSelf =
      ev.sourceId === this.selfId ||
      ev.targetId === this.selfId ||
      ev.type === 'mvp' ||
      ev.type === 'card_drop' ||
      ev.type === 'boss_aoe' ||
      ev.type === 'levelup';
    if (isNearSelf) {
      if (ev.type === 'crit') sound.hit(true);
      else if (ev.type === 'damage') sound.hit(false);
      else if (ev.type === 'heal' || ev.type === 'buff') sound.heal();
      else if (ev.type === 'skill' || ev.type === 'boss_aoe') sound.magic();
      else if (ev.type === 'levelup' || ev.type === 'jobup' || ev.type === 'mvp' || ev.type === 'card_drop') sound.levelUp();
    }

    if (ev.type === 'boss_aoe') {
      const r = ev.radius ?? 160;
      const shock = this.add.circle(ev.x, ev.y, 26, 0xff4d6d, 0.38).setStrokeStyle(5, 0xffd166, 0.95).setDepth(4500);
      shock.setScale(1, 0.62);
      this.tweens.add({
        targets: shock,
        scaleX: r / 24,
        scaleY: (r / 24) * 0.62,
        alpha: 0,
        duration: 460,
        ease: 'Cubic.easeOut',
        onComplete: () => shock.destroy(),
      });
      this.cameras.main.shake(220, 0.008);
      this.spawnImpactBurst(ev.x, ev.y - 16, 0xffbe0b, 16);
      return;
    }

    if (ev.type === 'card_drop') {
      this.spawnLevelUpPillar(ev.x, ev.y, 0xffdf4d, 0.85);
      this.spawnFloatingText(ev.x, ev.y - 84, ev.label || '🃏 CARD DROP!', '#ffd700', 20, true);
      return;
    }

    if (ev.type === 'levelup' || ev.type === 'jobup' || ev.type === 'mvp') {
      this.spawnLevelUpPillar(ev.x, ev.y, ev.type === 'mvp' ? 0xffd700 : ev.type === 'jobup' ? 0x72efdd : 0xffe066);
      this.spawnFloatingText(
        ev.x,
        ev.y - 78,
        ev.label || 'LEVEL UP!',
        ev.type === 'mvp' ? '#ffd700' : '#fff3b0',
        22,
        true,
      );
      return;
    }

    if (ev.type === 'skill' && ev.vfx) {
      this.spawnSkillVfx(ev);
      if (ev.label) {
        this.spawnFloatingText(ev.x, ev.y - 84, ev.label, '#9bf6ff', 15, false);
      }
      return;
    }

    if (ev.type === 'heal') {
      this.spawnHealSparkles(ev.x, ev.y);
      this.spawnFloatingText(ev.x, ev.y - 54, `+${ev.amount ?? 0}`, '#5ef28e', 18, false);
      return;
    }

    if (ev.type === 'buff') {
      this.spawnLevelUpPillar(ev.x, ev.y, 0xffe066, 0.55);
      this.spawnFloatingText(ev.x, ev.y - 72, ev.label || 'BLESSING!', '#ffe066', 16, false);
      return;
    }

    if (ev.type === 'miss') {
      this.spawnFloatingText(ev.x, ev.y - 46, 'MISS', '#cbd5e1', 14, false);
      return;
    }

    if (ev.type === 'damage' || ev.type === 'crit') {
      if (ev.vfx) this.spawnHitSpark(ev.sourceId, ev.x, ev.y, ev.vfx, ev.isPlayerTarget);
      const color = ev.isPlayerTarget
        ? '#ff595e'
        : ev.type === 'crit'
          ? '#ffdf4d'
          : ev.elementNote === 'weakness'
            ? '#72efdd'
            : '#ffffff';
      const suffix = ev.type === 'crit' ? '! CRIT' : ev.elementNote === 'weakness' ? ' WEAK!' : ev.elementNote === 'resist' ? ' (res)' : '';
      this.spawnFloatingText(
        ev.x,
        ev.y - 48,
        `${ev.amount}${suffix}`,
        color,
        ev.type === 'crit' || ev.elementNote === 'weakness' ? 20 : 16,
        ev.type === 'crit' || ev.elementNote === 'weakness',
      );
    }
  }

  private spawnHitSpark(
    sourceId: string | undefined,
    tx: number,
    ty: number,
    vfx: NonNullable<CombatEvent['vfx']>,
    isPlayerTarget?: boolean,
  ): void {
    const srcPos = isPlayerTarget
      ? sourceId
        ? this.monsterVisuals.get(sourceId)?.container
        : undefined
      : sourceId
        ? this.playerVisuals.get(sourceId)?.container
        : undefined;

    const projectileColors: Record<string, number> = {
      arrow: 0xc7f9cc,
      fire: 0xff7b00,
      holy: 0xffe066,
      thorn: 0x4ade80,
      shadow: 0xc084fc,
      sand: 0xfbbf24,
      water: 0x38bdf8,
    };

    if (projectileColors[vfx] && srcPos) {
      const color = projectileColors[vfx];
      const proj = this.add.circle(srcPos.x, srcPos.y - 34, 7, color, 0.95).setDepth(4500);
      this.tweens.add({
        targets: proj,
        x: tx,
        y: ty - 28,
        duration: 160,
        ease: 'Linear',
        onComplete: () => {
          proj.destroy();
          this.spawnImpactBurst(tx, ty - 28, color, 6);
        },
      });
    } else {
      const color =
        vfx === 'coin'
          ? 0xffd166
          : vfx === 'poison'
            ? 0x9b5de5
            : vfx === 'grand_cross'
              ? 0xffdf4d
              : 0xfff3b0;
      this.spawnImpactBurst(tx, ty - 28, color, 7);
    }
  }

  private spawnSkillVfx(ev: CombatEvent): void {
    const x = ev.x;
    const y = ev.y;
    const vfx = ev.vfx;

    if (vfx === 'fire') {
      const ring = this.add.circle(x, y - 8, 22, 0xff595e, 0.25).setStrokeStyle(4, 0xff9f1c, 0.95).setDepth(4400);
      ring.setScale(1, 0.58);
      this.tweens.add({
        targets: ring,
        scaleX: 5.5,
        scaleY: 3.2,
        alpha: 0,
        duration: 460,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
      for (let i = 0; i < 4; i++) {
        const bx = x + (Math.random() * 70 - 35);
        const orb = this.add.circle(bx, y - 190 - i * 30, 12, 0xff6b00, 0.95).setDepth(4500);
        this.tweens.add({
          targets: orb,
          y: y - 18,
          duration: 240 + i * 50,
          ease: 'Quad.easeIn',
          onComplete: () => {
            orb.destroy();
            this.spawnImpactBurst(bx, y - 18, 0xff9f1c, 6);
          },
        });
      }
    } else if (vfx === 'grand_cross' || vfx === 'holy') {
      const barH = this.add.rectangle(x, y - 20, 210, 26, 0xffe066, 0.85).setDepth(4400);
      const barV = this.add.rectangle(x, y - 20, 26, 150, 0xffe066, 0.85).setDepth(4400);
      this.tweens.add({
        targets: [barH, barV],
        alpha: 0,
        scaleX: 1.35,
        scaleY: 1.35,
        duration: 520,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          barH.destroy();
          barV.destroy();
        },
      });
      this.spawnImpactBurst(x, y - 24, 0xfff3b0, 12);
    } else if (vfx === 'coin') {
      for (let i = 0; i < 10; i++) {
        const c = this.add.text(x, y - 28, '🪙', { fontSize: '18px' }).setOrigin(0.5).setDepth(4500);
        const a = (i / 10) * Math.PI * 2;
        this.tweens.add({
          targets: c,
          x: x + Math.cos(a) * (45 + Math.random() * 45),
          y: y - 28 + Math.sin(a) * (25 + Math.random() * 30) - 24,
          alpha: 0,
          duration: 520,
          ease: 'Cubic.easeOut',
          onComplete: () => c.destroy(),
        });
      }
    } else if (vfx === 'arrow') {
      for (let i = 0; i < 6; i++) {
        const ax = x + (Math.random() * 90 - 45);
        const arrow = this.add.rectangle(ax, y - 160, 4, 24, 0x80ed99, 0.95).setDepth(4500);
        this.tweens.add({
          targets: arrow,
          y: y - 12,
          alpha: 0.2,
          duration: 210 + i * 35,
          onComplete: () => {
            arrow.destroy();
            this.spawnImpactBurst(ax, y - 12, 0x80ed99, 4);
          },
        });
      }
    } else {
      const col = vfx === 'poison' ? 0x9b5de5 : 0xff6b6b;
      const slash = this.add.circle(x, y - 14, 26, col, 0.22).setStrokeStyle(4, col, 0.95).setDepth(4400);
      slash.setScale(1, 0.6);
      this.tweens.add({
        targets: slash,
        scaleX: 4.2,
        scaleY: 2.5,
        alpha: 0,
        duration: 360,
        onComplete: () => slash.destroy(),
      });
      this.spawnImpactBurst(x, y - 24, col, 10);
    }
  }

  private spawnImpactBurst(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.add.circle(x, y, 4 + Math.random() * 4, color, 0.95).setDepth(4600);
      const a = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 34;
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist,
        scale: 0.2,
        alpha: 0,
        duration: 260 + Math.random() * 140,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnHealSparkles(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const sp = this.add
        .text(x + (Math.random() * 54 - 27), y - 8 - Math.random() * 25, '✦', {
          fontSize: `${12 + Math.floor(Math.random() * 8)}px`,
          color: i % 2 === 0 ? '#69f0ae' : '#fff59d',
        })
        .setOrigin(0.5)
        .setDepth(4600);
      this.tweens.add({
        targets: sp,
        y: sp.y - 52,
        alpha: 0,
        duration: 620 + Math.random() * 220,
        ease: 'Sine.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  private spawnLevelUpPillar(x: number, y: number, color: number, alphaPeak = 0.72): void {
    const pillar = this.add.rectangle(x, y - 160, 74, 340, color, alphaPeak).setDepth(4500);
    const core = this.add.rectangle(x, y - 160, 32, 340, 0xffffff, alphaPeak).setDepth(4501);
    const ring = this.add.circle(x, y, 22, color, 0.25).setStrokeStyle(4, 0xffffff, 0.95).setDepth(4502);
    ring.setScale(1, 0.56);

    this.tweens.add({
      targets: [pillar, core],
      scaleX: 0.1,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        pillar.destroy();
        core.destroy();
      },
    });
    this.tweens.add({
      targets: ring,
      scaleX: 4.5,
      scaleY: 2.5,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    size: number,
    isBig: boolean,
  ): void {
    const jitter = Math.random() * 26 - 13;
    const t = this.add
      .text(x + jitter, y, text, {
        fontFamily: 'Fredoka, sans-serif',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#1a1423',
        strokeThickness: isBig ? 5 : 4,
      })
      .setOrigin(0.5)
      .setDepth(4800);

    if (isBig) {
      t.setScale(0.6);
      this.tweens.add({
        targets: t,
        scale: 1.15,
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }

    this.tweens.add({
      targets: t,
      y: y - (isBig ? 64 : 44),
      alpha: 0,
      duration: isBig ? 1050 : 780,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  public update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const now = Date.now();
    const map = MAPS[this.currentMapId];

    if (this.selfId && this.wasdKeys) {
      const activeTag = document.activeElement?.tagName;
      const typing = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      let dx = 0;
      let dy = 0;
      if (!typing) {
        if (this.wasdKeys.a.isDown) dx -= 1;
        if (this.wasdKeys.d.isDown) dx += 1;
        if (this.wasdKeys.w.isDown) dy -= 1;
        if (this.wasdKeys.s.isDown) dy += 1;
      }
      if (dx !== this.lastWasd.dx || dy !== this.lastWasd.dy) {
        this.lastWasd = { dx, dy };
        this.predictedTarget = null;
        this.predictedDir = dx === 0 && dy === 0 ? null : { dx, dy };
        this.cb?.onMoveDir(dx, dy);
      }
    }

    for (let i = 0; i < this.portalRings.length; i++) {
      const r = this.portalRings[i];
      const pulse = 1 + Math.sin(time * 0.004 + i) * 0.1;
      r.setScale(pulse, pulse * 0.58);
    }

    for (let i = 0; i < this.npcContainers.length; i++) {
      const item = this.npcContainers[i];
      const breath = Math.sin(time * 0.003 + i * 1.4) * 0.025;
      if (!item.sprite.isTinted) {
        item.sprite.setScale(0.76 + breath * 0.6, 0.76 - breath);
      }
      item.badge.setY(-104 + Math.sin(time * 0.005 + i) * 5);
    }

    for (const pv of this.playerVisuals.values()) {
      const p = pv.data;
      const isSelf = p.id === this.selfId;

      if (isSelf && p.hp > 0 && !p.sitting && (!p.castingSkillId || p.castEndTime <= now)) {
        // Instant 0ms client-side movement prediction + smooth server reconciliation!
        const speed = this.selfState?.derived.moveSpeed ?? 185;
        let predDx = 0;
        let predDy = 0;
        if (this.predictedDir) {
          const len = Math.hypot(this.predictedDir.dx, this.predictedDir.dy) || 1;
          predDx = (this.predictedDir.dx / len) * speed * dt;
          predDy = (this.predictedDir.dy / len) * speed * dt;
        } else if (this.predictedTarget) {
          const dx = this.predictedTarget.x - pv.container.x;
          const dy = this.predictedTarget.y - pv.container.y;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            const step = Math.min(d, speed * dt);
            predDx = (dx / d) * step;
            predDy = (dy / d) * step;
          } else {
            this.predictedTarget = null;
          }
        }

        if (predDx !== 0 || predDy !== 0) {
          pv.container.x = Phaser.Math.Clamp(pv.container.x + predDx, 45, map.width - 45);
          pv.container.y = Phaser.Math.Clamp(pv.container.y + predDy, 55, map.height - 45);
          // Immediately flip & face predicted direction on frame 0!
          const absX = Math.abs(predDx);
          const absY = Math.abs(predDy);
          const predDir: Direction =
            predDy < 0 && absY > absX * 1.15
              ? 'back'
              : predDy > 0 && absY > absX * 1.5
                ? 'front'
                : predDy > 0 && absX >= absY * 0.4 && absX <= absY * 1.6
                  ? 'threequarter'
                  : 'side';
          const predTex = `char_${p.job}_${predDir}`;
          if (pv.sprite.texture.key !== predTex && this.textures.exists(predTex)) {
            pv.sprite.setTexture(predTex);
          }
          pv.sprite.setFlipX(predDx < 0 && predDir !== 'front' && predDir !== 'back');

          // Gentle reconciliation with authoritative server position
          const err = Math.hypot(p.x - pv.container.x, p.y - pv.container.y);
          const recon = err > 95 ? 1 - Math.exp(-18 * dt) : 1 - Math.exp(-4.5 * dt);
          pv.container.x = Phaser.Math.Linear(pv.container.x, p.x, recon);
          pv.container.y = Phaser.Math.Linear(pv.container.y, p.y, recon);
        } else {
          const lerp = 1 - Math.exp(-22 * dt);
          pv.container.x = Phaser.Math.Linear(pv.container.x, p.x, lerp);
          pv.container.y = Phaser.Math.Linear(pv.container.y, p.y, lerp);
        }
      } else {
        const lerp = 1 - Math.exp(-18 * dt);
        pv.container.x = Phaser.Math.Linear(pv.container.x, p.x, lerp);
        pv.container.y = Phaser.Math.Linear(pv.container.y, p.y, lerp);
      }
      pv.container.setDepth(pv.container.y);

      const movedDist = Math.hypot(pv.container.x - pv.lastX, pv.container.y - pv.lastY);
      const isMoving = movedDist > 0.35;
      pv.lastX = pv.container.x;
      pv.lastY = pv.container.y;

      if (!isSelf || (!this.predictedTarget && !this.predictedDir)) {
        const texKey = `char_${p.job}_${p.dir}`;
        if (pv.sprite.texture.key !== texKey && this.textures.exists(texKey)) {
          pv.sprite.setTexture(texKey);
        }
        pv.sprite.setFlipX(p.flipX);
      }

      const refTag = p.weaponRefine >= 5 ? ` +${p.weaponRefine}` : '';
      pv.nameText.setText(`${p.name} [Lv.${p.baseLv}]${refTag}`);
      const hpRatio = Phaser.Math.Clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
      pv.hpFill.setDisplaySize(52 * hpRatio, 4);

      const hasBuff = Boolean(p.buffs?.blessingUntil && p.buffs.blessingUntil > now);
      const highRefine = p.weaponRefine >= 5;
      pv.auraRing.setVisible(hasBuff || highRefine);
      if (hasBuff || highRefine) {
        const ringCol = p.weaponRefine >= 7 || hasBuff ? 0xffe066 : 0x38bdf8;
        pv.auraRing.setStrokeStyle(2.5, ringCol, 0.9);
        const s = 1 + Math.sin(time * 0.006) * 0.08;
        pv.auraRing.setScale(s, s * 0.54);
      }

      if (p.castingSkillId && p.castEndTime > now) {
        pv.castCircle.setVisible(true);
        pv.castCircle.clear();
        pv.castCircle.lineStyle(2.5, 0x4cc9f0, 0.9);
        pv.castCircle.strokeEllipse(0, 2, 76, 42);
        pv.castCircle.lineStyle(1.8, 0xffe066, 0.85);
        const angle = time * 0.005;
        for (let k = 0; k < 4; k++) {
          const a = angle + (k * Math.PI) / 2;
          pv.castCircle.strokeCircle(Math.cos(a) * 32, 2 + Math.sin(a) * 17, 4);
        }
        pv.castBarBg.setVisible(true);
        pv.castBarFill.setVisible(true);
        const rem = Math.max(0, p.castEndTime - now);
        const progress = Phaser.Math.Clamp(1 - rem / 800, 0.08, 1);
        pv.castBarFill.setDisplaySize(60 * progress, 6);
      } else {
        pv.castCircle.setVisible(false);
        pv.castBarBg.setVisible(false);
        pv.castBarFill.setVisible(false);
      }

      if (p.hp <= 0) {
        pv.sprite.setAngle(90);
        pv.sprite.setY(10);
        pv.sprite.setScale(0.72);
        pv.sprite.setTint(0x9ca3af);
      } else {
        pv.sprite.setAngle(0);
        if (pv.hurtUntil > now) {
          pv.sprite.setTint(0xff8888);
        } else {
          pv.sprite.clearTint();
        }

        if (pv.lungeUntil > now) {
          pv.sprite.setScale(0.84, 0.72);
          pv.sprite.setY(2);
        } else if (p.sitting) {
          pv.bobPhase += dt * 3;
          const b = Math.sin(pv.bobPhase) * 0.02;
          pv.sprite.setScale(0.8 + b, 0.62 - b);
          pv.sprite.setY(14);
        } else if (isMoving) {
          pv.bobPhase += dt * 15;
          const hop = Math.abs(Math.sin(pv.bobPhase));
          pv.sprite.setY(6 - hop * 9);
          pv.sprite.setScale(0.76 - hop * 0.05, 0.76 + hop * 0.06);
          pv.sprite.setAngle(Math.sin(pv.bobPhase) * 4.5);
        } else {
          pv.bobPhase += dt * 3.2;
          const breath = Math.sin(pv.bobPhase) * 0.025;
          pv.sprite.setY(6);
          pv.sprite.setScale(0.76 + breath, 0.76 - breath);
        }
      }

      if (pv.chatBubble && now >= pv.chatExpireAt) {
        pv.chatBubble.destroy();
        pv.chatBubble = null;
      }

      // Update Visual Headgear rendered live atop the chick's head!
      if (pv.renderedHatId !== (p.headgearId ?? null)) {
        pv.renderedHatId = p.headgearId ?? null;
        this.rebuildHeadgearVisual(pv.hatContainer, pv.renderedHatId);
      }
      pv.hatContainer.setY(pv.sprite.y - (p.sitting ? 58 : 74));
      pv.hatContainer.setAngle(pv.sprite.angle);

      // Update Cute Following Pet Companion!
      if (p.activePetId && PETS[p.activePetId as PetId]) {
        const petDef = PETS[p.activePetId as PetId];
        pv.petContainer.setVisible(true);
        if (pv.renderedPetId !== p.activePetId) {
          pv.renderedPetId = p.activePetId;
          if (this.textures.exists(petDef.spriteKey)) {
            pv.petSprite.setTexture(petDef.spriteKey);
          }
          pv.petSprite.setScale(p.activePetId === 'pet_king_eggy' ? 0.25 : 0.36);
        }
        const desiredX = pv.container.x + (p.flipX ? 48 : -48);
        const desiredY = pv.container.y + 8;
        const petLerp = 1 - Math.exp(-6.5 * dt);
        const prevPx = pv.petContainer.x;
        pv.petContainer.x = Phaser.Math.Linear(pv.petContainer.x, desiredX, petLerp);
        pv.petContainer.y = Phaser.Math.Linear(pv.petContainer.y, desiredY, petLerp);
        pv.petContainer.setDepth(pv.petContainer.y - 1);
        if (Math.abs(pv.petContainer.x - prevPx) > 0.2) {
          pv.petSprite.setFlipX(pv.petContainer.x > desiredX);
        }
        const petHop = Math.abs(Math.sin(time * 0.008 + pv.bobPhase));
        pv.petSprite.setY(4 - petHop * 7);

        if (now >= pv.nextPetTalkAt) {
          pv.nextPetTalkAt = now + 9000 + Math.random() * 9000;
          const line = petDef.lines[Math.floor(Math.random() * petDef.lines.length)];
          pv.petBubble.setText(line).setVisible(true);
          pv.petBubbleUntil = now + 2600;
        }
        if (pv.petBubble.visible && now >= pv.petBubbleUntil) {
          pv.petBubble.setVisible(false);
        }
      } else {
        pv.petContainer.setVisible(false);
      }
    }

    let selectedVis: MonsterVisual | undefined;
    for (const mv of this.monsterVisuals.values()) {
      const m = mv.data;
      const def = MONSTERS[m.defId];
      const lerp = 1 - Math.exp(-13 * dt);
      mv.container.x = Phaser.Math.Linear(mv.container.x, m.x, lerp);
      mv.container.y = Phaser.Math.Linear(mv.container.y, m.y, lerp);
      mv.container.setDepth(mv.container.y);

      mv.sprite.setFlipX(m.flipX);
      const hpRatio = Phaser.Math.Clamp(m.hp / Math.max(1, m.maxHp), 0, 1);
      const barW = m.isMvp ? 90 : m.isMiniBoss ? 70 : 50;
      mv.hpFill.setDisplaySize(barW * hpRatio, 4);

      const speedMult = m.state === 'chase' || m.state === 'attack' ? 11 : m.state === 'wander' ? 7 : 3.8;
      mv.bobPhase += dt * speedMult;
      const hop = Math.abs(Math.sin(mv.bobPhase));
      const baseScale = 0.68 * def.scale;
      mv.sprite.setY(8 - hop * (m.state === 'idle' ? 3.5 : 10));
      mv.sprite.setScale(baseScale * (1 + (1 - hop) * 0.07), baseScale * (1 - (1 - hop) * 0.06));

      if (mv.hurtUntil > now) {
        mv.sprite.setTint(0xff6b6b);
      } else if (mv.hurtUntil > 0 && mv.hurtUntil <= now) {
        mv.hurtUntil = 0;
        mv.sprite.clearTint();
      }

      if (mv.mvpRing) {
        const s = 1 + Math.sin(time * 0.005) * 0.09;
        mv.mvpRing.setScale(s, s * 0.54);
      }

      if (this.selectedMonsterUid === m.uid) {
        selectedVis = mv;
      }
    }

    if (this.targetReticle) {
      if (selectedVis) {
        this.targetReticle.setVisible(true);
        this.targetReticle.setPosition(selectedVis.container.x, selectedVis.container.y + 4);
        const pulse = (selectedVis.data.isMvp ? 1.55 : selectedVis.data.isMiniBoss ? 1.3 : 1.0) + Math.sin(time * 0.008) * 0.08;
        this.targetReticle.setScale(pulse, pulse * 0.56);
      } else {
        this.targetReticle.setVisible(false);
      }
    }

    for (const lv of this.lootVisuals.values()) {
      lv.bobPhase += dt * 4;
      const iconObj = lv.container.list.find((o) => o instanceof Phaser.GameObjects.Text) as Phaser.GameObjects.Text | undefined;
      if (iconObj) {
        iconObj.setY(-8 + Math.sin(lv.bobPhase) * 3.5);
      }
    }

    for (const p of this.petals) {
      p.phase += dt * 2.2;
      p.gfx.x += (p.vx + Math.sin(p.phase) * 14) * dt;
      p.gfx.y += p.vy * dt;
      p.gfx.rotation += p.rotSpeed * dt;
      if (p.gfx.x < -20) p.gfx.x = map.width + 20;
      if (p.gfx.x > map.width + 20) p.gfx.x = -20;
      if (p.gfx.y > map.height + 20) {
        p.gfx.y = -20;
        p.gfx.x = Math.random() * map.width;
      }
      if (p.gfx.y < -20) {
        p.gfx.y = map.height + 20;
        p.gfx.x = Math.random() * map.width;
      }
    }
  }
}
