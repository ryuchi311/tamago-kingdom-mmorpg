import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import type { EquipSlot, JobId, MapId, StatKey } from '@tamago/shared';
import { CharacterStore } from './store';
import { GameWorld } from './gameWorld';

const PORT = Number(process.env.PORT ?? 3001);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, game: 'Tamago Kingdom Online', maps: 6, bosses: world.getBossStatuses() });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 25000,
  pingTimeout: 120000,
  connectionStateRecovery: {
    maxDisconnectionDuration: 60 * 60 * 1000, // 1 hour session recovery
    skipMiddlewares: true,
  },
});

const store = new CharacterStore();

const world = new GameWorld(store, {
  emitToSocket: (socketId, event, payload) => {
    io.to(socketId).emit(event, payload);
  },
  emitToMap: (mapId, event, payload) => {
    io.to(`map:${mapId}`).emit(event, payload);
  },
  emitAll: (event, payload) => {
    io.emit(event, payload);
  },
  disconnectSocket: (socketId) => {
    io.sockets.sockets.get(socketId)?.disconnect(true);
  },
});

world.start();

io.on('connection', (socket) => {
  let currentMap: MapId | null = null;

  const syncRoom = (nextMap: MapId) => {
    if (currentMap && currentMap !== nextMap) {
      socket.leave(`map:${currentMap}`);
    }
    currentMap = nextMap;
    socket.join(`map:${nextMap}`);
  };

  socket.on('player:join', (payload: { name: string; starterJob?: JobId; pin?: string }) => {
    const rp = world.addPlayer(socket.id, payload?.name || 'TamagoChick', payload?.starterJob || 'novice', payload?.pin);
    if (rp) syncRoom(rp.state.mapId);
  });

  socket.on('player:move_to', (payload: { x: number; y: number }) => {
    world.handleMoveTo(socket.id, payload.x, payload.y);
  });

  socket.on('player:move_dir', (payload: { dx: number; dy: number }) => {
    world.handleMoveDir(socket.id, payload.dx, payload.dy);
  });

  socket.on('player:sit', () => {
    world.handleToggleSit(socket.id);
  });

  socket.on('player:attack', (payload: { monsterUid: string }) => {
    world.handleAttackMonster(socket.id, payload.monsterUid);
  });

  socket.on('player:skill', (payload: { skillId: string; targetUid?: string | null }) => {
    world.handleCastSkill(socket.id, payload.skillId, payload.targetUid ?? null);
  });

  socket.on('player:pickup', (payload: { lootUid: string }) => {
    world.handlePickupLoot(socket.id, payload.lootUid);
  });

  socket.on('player:stat_up', (payload: { stat: StatKey }) => {
    world.handleStatUp(socket.id, payload.stat);
  });

  socket.on('player:skill_up', (payload: { skillId: string }) => {
    world.handleSkillUp(socket.id, payload.skillId);
  });

  socket.on('player:set_pet', (payload: { petId: string | null }) => {
    world.handleSetPet(socket.id, payload.petId ?? null);
  });

  socket.on('player:set_pin', (payload: { pin: string }) => {
    world.handleSetPin(socket.id, payload.pin ?? '');
  });

  socket.on('tower:action', (payload: { action: 'next' | 'restart' | 'jump'; floor?: number }) => {
    world.handleTowerAction(socket.id, payload.action, payload.floor);
  });

  socket.on('leaderboard:request', () => {
    socket.emit('world:leaderboard', world.getLeaderboard());
  });

  socket.on('player:use_item', (payload: { itemId: string }) => {
    world.handleUseItem(socket.id, payload.itemId);
  });

  socket.on('player:unequip', (payload: { slot: EquipSlot }) => {
    world.handleUnequip(socket.id, payload.slot);
  });

  socket.on('player:set_hotbar', (payload: { index: number; value: string | null }) => {
    world.handleSetHotbar(socket.id, payload.index, payload.value);
  });

  socket.on('player:npc_action', (payload: Parameters<GameWorld['handleNpcAction']>[1]) => {
    const beforeMap = world.getPlayer(socket.id)?.state.mapId;
    world.handleNpcAction(socket.id, payload);
    const afterMap = world.getPlayer(socket.id)?.state.mapId;
    if (afterMap && afterMap !== beforeMap) {
      syncRoom(afterMap);
    }
  });

  socket.on('player:respawn', () => {
    const beforeMap = world.getPlayer(socket.id)?.state.mapId;
    world.handleRespawn(socket.id);
    const afterMap = world.getPlayer(socket.id)?.state.mapId;
    if (afterMap && afterMap !== beforeMap) {
      syncRoom(afterMap);
    }
  });

  socket.on('chat:send', (payload: { text: string; channel?: 'local' | 'world' }) => {
    world.handleChat(socket.id, payload.text, payload.channel ?? 'world');
  });

  socket.on('boss:request_status', () => {
    socket.emit('world:boss_status', world.getBossStatuses());
  });

  const roomWatcher = setInterval(() => {
    const rp = world.getPlayer(socket.id);
    if (rp && rp.state.mapId !== currentMap) {
      syncRoom(rp.state.mapId);
    }
  }, 150);

  socket.on('disconnect', () => {
    clearInterval(roomWatcher);
    world.removePlayer(socket.id);
  });
});

process.on('SIGINT', () => {
  world.stop();
  process.exit(0);
});

server.listen(PORT, () => {
  console.log(`[Tamago Server] Running on http://localhost:${PORT} (6 Maps, 18 Mobs, 16 Quests)`);
});
