import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeDerivedStats,
  CRAFT_RECIPES,
  EMPTY_CARDS,
  EMPTY_REFINES,
  getElementMultiplier,
  getJobTrialQuest,
  getRefineCost,
  getRefineSuccessRate,
  getSkillEffectiveMultiplier,
  getTowerFloorDef,
  ITEMS,
  JOB_ORDER,
  MAP_ORDER,
  MAPS,
  MONSTERS,
  NPCS,
  PET_ORDER,
  PETS,
  QUESTS,
  SKILLS,
} from '../shared/src/index';

// 1. Verify Elemental Damage Matrix
assert.equal(getElementMultiplier('fire', 'earth'), 1.5, 'Fire should deal 1.5x to Earth');
assert.equal(getElementMultiplier('water', 'fire'), 1.5, 'Water should deal 1.5x to Fire');
assert.equal(getElementMultiplier('wind', 'water'), 1.5, 'Wind should deal 1.5x to Water');
assert.equal(getElementMultiplier('holy', 'shadow'), 1.6, 'Holy should deal 1.6x to Shadow');
assert.equal(getElementMultiplier('water', 'water'), 0.65, 'Water vs Water should resist');

// 2. Verify Refine & Monster Card stat scaling
const baseStats = { str: 10, agi: 10, vit: 10, int: 10, dex: 10, luk: 10 };
const eq = { weapon: 'iron_sword', armor: 'eggshell_mail', headgear: 'king_eggy_crown', accessory: 'clover_charm' };
const plain = computeDerivedStats('swordsman', 10, baseStats, eq, undefined, Date.now(), EMPTY_REFINES, EMPTY_CARDS);
const refined = computeDerivedStats(
  'swordsman',
  10,
  baseStats,
  eq,
  undefined,
  Date.now(),
  { weapon: 7, armor: 5, headgear: 0, accessory: 0 },
  { weapon: 'card_bapho', armor: 'card_golemlet', headgear: null, accessory: null },
);
assert.ok(refined.atk > plain.atk + 60, `Expected +7 weapon & Bapho card to significantly raise ATK (${plain.atk} -> ${refined.atk})`);
assert.ok(refined.def > plain.def + 20, `Expected +5 armor & Golem card to significantly raise DEF (${plain.def} -> ${refined.def})`);
assert.equal(refined.bossDmgPct, 25, 'Bapho Card should grant +25% Boss DMG');

// 3. Verify Refine Safe Rates & Ore Tiers
assert.equal(getRefineSuccessRate(0), 1.0);
assert.equal(getRefineSuccessRate(3), 1.0);
assert.ok(getRefineSuccessRate(4) < 1.0 && getRefineSuccessRate(9) > 0);
assert.equal(getRefineCost('weapon', 3).oreId, 'phracon');
assert.equal(getRefineCost('weapon', 4).oreId, 'oridecon');
assert.equal(getRefineCost('armor', 2).oreId, 'elunium');

// 4. Verify Pets, Passives & Endless Tower 1F-20F
assert.equal(PET_ORDER.length, 4, 'Should have 4 adoptable Pets');
for (const pid of PET_ORDER) {
  const pet = PETS[pid];
  assert.ok(ITEMS[pet.tameItemId], `Pet ${pid} missing tame item ${pet.tameItemId}`);
}
const withPetAndPassives = computeDerivedStats(
  'swordsman',
  10,
  baseStats,
  eq,
  undefined,
  Date.now(),
  EMPTY_REFINES,
  EMPTY_CARDS,
  { passive_hp_regen: 5, passive_double_atk: 5, passive_owl_eye: 5 },
  'pet_king_eggy',
);
assert.ok(withPetAndPassives.maxHp > plain.maxHp + 200, 'HP Mastery + Mini King Eggy should boost MaxHP');
assert.equal(withPetAndPassives.doubleAttackChance, 45, 'Lv.5 Double Strike should give 45% chance');
assert.ok(getSkillEffectiveMultiplier(SKILLS.bash, 5) > getSkillEffectiveMultiplier(SKILLS.bash, 1));

for (let f = 1; f <= 20; f++) {
  const tf = getTowerFloorDef(f);
  assert.ok(tf.mobs.length > 0, `Tower floor ${f} must spawn monsters`);
  if (tf.rewardItem) assert.ok(ITEMS[tf.rewardItem.itemId], `Tower floor ${f} reward invalid`);
}

// Verify all 7 non-novice jobs have a unique Job Trial Quest
const trialTargets = new Set<string>();
for (const jid of JOB_ORDER) {
  if (jid === 'novice') continue;
  const t = getJobTrialQuest(jid);
  assert.ok(t, `Missing Job Trial quest for ${jid}`);
  const sig = `${t.objective.type}:${t.objective.targetId}`;
  assert.ok(!trialTargets.has(sig), `Job Trial for ${jid} should have a unique objective (${sig})`);
  trialTargets.add(sig);
}

// 5. Verify All 7 Maps, Portals, NPCs, Monsters, Sprites, Recipes & Quests have ZERO dangling references
assert.equal(MAP_ORDER.length, 7, 'Should have 7 interconnected maps including Endless Tower');
const assetRoot = path.resolve(process.cwd(), 'client', 'public', 'assets');

for (const mid of MAP_ORDER) {
  const m = MAPS[mid];
  assert.ok(m, `Missing map ${mid}`);
  for (const p of m.portals) {
    assert.ok(MAPS[p.targetMapId], `Portal ${p.id} points to invalid map ${p.targetMapId}`);
  }
  for (const ms of m.monsterSpawns) {
    assert.ok(MONSTERS[ms.defId], `Map ${mid} spawns invalid monster ${ms.defId}`);
  }
}

for (const mobId of Object.keys(MONSTERS)) {
  const mob = MONSTERS[mobId as keyof typeof MONSTERS];
  const sprPath = path.join(assetRoot, 'monsters', `mob_${mobId}.png`);
  assert.ok(fs.existsSync(sprPath), `Missing monster sprite: ${sprPath}`);
  for (const d of mob.drops) {
    assert.ok(ITEMS[d.itemId], `Monster ${mobId} drops invalid item ${d.itemId}`);
  }
}

for (const npc of NPCS) {
  assert.ok(MAPS[npc.mapId], `NPC ${npc.id} on invalid map ${npc.mapId}`);
  const sprPath = path.join(assetRoot, 'npcs', `${npc.spriteKey}.png`);
  assert.ok(fs.existsSync(sprPath), `Missing NPC sprite: ${sprPath}`);
}

for (const rec of CRAFT_RECIPES) {
  assert.ok(ITEMS[rec.resultItemId], `Recipe ${rec.id} produces invalid item ${rec.resultItemId}`);
  for (const ing of rec.ingredients) {
    assert.ok(ITEMS[ing.itemId], `Recipe ${rec.id} uses invalid ingredient ${ing.itemId}`);
  }
}

for (const q of Object.values(QUESTS)) {
  if (q.prereqQuestId) {
    assert.ok(QUESTS[q.prereqQuestId], `Quest ${q.id} has invalid prereq ${q.prereqQuestId}`);
  }
  if (q.objective.type === 'kill') {
    assert.ok(MONSTERS[q.objective.targetId as keyof typeof MONSTERS], `Quest ${q.id} targets invalid monster`);
  } else if (q.objective.type === 'collect') {
    assert.ok(ITEMS[q.objective.targetId], `Quest ${q.id} collects invalid item`);
  } else if (q.objective.type === 'explore') {
    assert.ok(MAPS[q.objective.targetId as keyof typeof MAPS], `Quest ${q.id} explores invalid map`);
  }
  for (const ri of q.rewardItems ?? []) {
    assert.ok(ITEMS[ri.itemId], `Quest ${q.id} rewards invalid item ${ri.itemId}`);
  }
}

console.log(
  `✅ ALL CHECKS PASSED! Verified 6 maps, ${Object.keys(MONSTERS).length} monsters, ${NPCS.length} NPCs, ${Object.keys(ITEMS).length} items, ${CRAFT_RECIPES.length} recipes, and ${Object.keys(QUESTS).length} quests + all sprites on disk!`,
);
