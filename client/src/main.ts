import Phaser from 'phaser';
import './styles.css';
import { WorldScene } from './game/WorldScene';
import { GameNetwork, type WorldInitPayload } from './network';
import { HudController } from './ui/HudController';

const scene = new WorldScene();
let pendingInit: { payload: WorldInitPayload; mapChanged: boolean } | null = null;
let sceneReady = false;

let hud!: HudController;

const net = new GameNetwork({
  onWorldInit: (data) => {
    hud.onEnteredWorld(data.self);
    if (sceneReady) {
      scene.loadWorld(data.self, data.players, data.monsters, data.loots, false);
    } else {
      pendingInit = { payload: data, mapChanged: false };
    }
  },
  onMapChanged: (data) => {
    hud.updateSelf(data.self);
    hud.setTargetMonster(null);
    if (sceneReady) {
      scene.loadWorld(data.self, data.players, data.monsters, data.loots, true);
    } else {
      pendingInit = { payload: data, mapChanged: true };
    }
  },
  onSnapshot: (snap) => {
    if (sceneReady) {
      scene.applySnapshot(snap.players, snap.monsters);
    }
  },
  onSelfUpdate: (self) => {
    hud.updateSelf(self);
    if (sceneReady) {
      scene.updateSelfState(self);
    }
  },
  onPlayerLeft: (id) => {
    if (sceneReady) scene.removePlayer(id);
  },
  onLootSpawn: (loot) => {
    if (sceneReady) scene.spawnLoot(loot);
  },
  onLootRemove: (uid) => {
    if (sceneReady) scene.removeLoot(uid);
  },
  onCombatEvent: (ev) => {
    if (sceneReady) scene.handleCombatEvent(ev);
  },
  onBossTelegraph: (tg) => {
    if (sceneReady) scene.showBossTelegraph(tg);
  },
  onBossStatus: (statuses) => {
    hud.updateBossStatuses(statuses);
  },
  onTowerState: (tower) => {
    hud.updateTowerState(tower);
  },
  onLeaderboard: (entries) => {
    hud.updateLeaderboard(entries);
  },
  onAuthError: (msg) => {
    hud.showAuthError(msg);
  },
  onChatMessage: (msg) => {
    hud.pushChat(msg);
    if (sceneReady && msg.channel !== 'system') {
      scene.showChatBubble(msg);
    }
  },
});

scene.bindCallbacks({
  onReady: () => {
    sceneReady = true;
    if (pendingInit) {
      const { payload, mapChanged } = pendingInit;
      pendingInit = null;
      scene.loadWorld(payload.self, payload.players, payload.monsters, payload.loots, mapChanged);
    }
  },
  onMoveTo: (x, y) => net.moveTo(x, y),
  onMoveDir: (dx, dy) => net.moveDir(dx, dy),
  onAttackMonster: (uid) => net.attack(uid),
  onPickupLoot: (uid) => net.pickup(uid),
  onInteractNpc: (npc) => hud.openNpcDialog(npc),
  onTargetChanged: (m) => hud.setTargetMonster(m),
});

const uiRoot = document.getElementById('ui-root')!;
hud = new HudController(uiRoot, net, scene);

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#75c465',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [scene],
  render: {
    antialias: true,
    roundPixels: false,
  },
});
