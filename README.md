# Tamago Kingdom Online — Cute Ragnarok-Inspired 2D MMORPG

A playable, real-time multiplayer 2D MMORPG inspired by **Ragnarok Online**, starring the 8 cute **Tamago Kingdom** chick classes!

## Features
- **8 Playable Tamago Classes** (4-direction sprites extracted directly from your reference sheet): Novice, Swordsman / Knight, Acolyte / Priest, Archer / Hunter, Mage / Wizard, Merchant, Thief / Assassin, and Crusader / Paladin.
- **6 Interconnected Escalating Maps (Lv 1 → Lv 35+ Endgame)**:
  - **Tamago Prontera** (Safe Town Hub · 5 NPCs: Kafra Pip, Elder Cluck, Pippin, Captain Yolk & Vulcan Chick)
  - **Tier 1 — Sunny Meadow (`prt_fild01`, Lv 1–5)**: Tamago Poring, Leafy Fabre, Sunny Drops
  - **Tier 2 — Sakura Shrine (`pay_fild04`, Lv 6–12)**: Clover Lunatic, Sakura Poporing, **King Eggy [MVP]**
  - **Tier 3 — Crystal Cavern (`pay_dun01`, Lv 12–19)**: Spore Chickshroom, Crystal Golemlet, Shadow Batling, **Arch-Slime Marin [Mini-Boss]** + Scout Pebble
  - **Tier 4 — Sograt Amber Dunes (`moc_fild07`, Lv 19–26)**: Sand Peco-Pup, Cactus Muka, Desert Scorpion, **Pharaoh Egg-Sphinx [MVP]** + Nomad Sunny
  - **Tier 5 — Glast Eggheim Citadel (`gl_chyard`, Lv 26–35+)**: Cursed Egg Knight, Wraith Chick, Abyssal Chimera, **Emperor Bapho-Chick [ENDGAME MVP]** + Paladin Vesper
  - **Endless Tower (`e_tower`, 1F–20F Boss Rush)**: Climb 20 escalating waves solo or co-op for exclusive headgears (*Sakura Blossom Crown* at 10F, *Celestial Angel Halo* at 20F) and global **🏆 Leaderboard** ranks!
- **Cute Progression, Pets & Polish**:
  - **Cute Pet Companions**: Adopt *Bouncy Poring*, *Clover Bunny*, *Twilight Batling*, or *Mini King Eggy* — they follow live behind you with cute bubbles & passive stat buffs!
  - **Visual Headgears**: Equipped crowns, halos, horns, and Poring hats render live atop your chick across multiplayer!
  - **Skill Tree & 4 Passives**: Spend Skill Points to level active skills (`Lv 1–5`) and passives (*HP Mastery*, *Arcane Flow*, *Owl's Eye*, *Double Strike*)!
  - **Biome BGM & Mobile Controls**: Looping WebAudio fantasy music per zone (`🎵` toggle), optional **PIN Protection** for public servers, and full **Mobile Touch Controls** (virtual thumbstick + `ATK`/`Skill`/`Loot` pad)!
- **Ragnarok Game Ecosystem**:
  - **7 Elements** (`Neutral`, `Water`, `Earth`, `Fire`, `Wind`, `Holy`, `Shadow`) with authentic weakness multipliers (`1.5x`–`1.6x`)
  - **Blacksmith Refining (`+1` to `+10`)**: Safe `+1..+4` (100%), `-1` safe-fail on `+5..+10` (never destroys gear!), glowing player aura at `+5/+7+`
  - **Epic Gear Crafting**: Forge 7 Tier 2–4 weapons, armor, and accessories from zone materials + ores
  - **10 Rare Slottable Monster Cards** with iconic golden beam drop VFX & stat/boss-damage bonuses
  - **Smart Escalating AI & Boss Mechanics**: Assist aggro, ranged projectiles, **telegraphed red AoE boss slams** you can dodge, half-HP minion summons, and a **Live World Map & MVP Tracker (`M`)**
  - **Co-op Party EXP Aura**: Fight alongside nearby players for `+20%` to `+60%` bonus EXP & shared quest credit
  - **16 Quests**: 8-chapter **Main Story**, 5 repeatable **Eden Bounties**, and material/exploration side quests
  - **Kafra Discovery Warps**: Walk into any new map once to permanently unlock Kafra Warp service

## How to Run Locally (Windows)

Double-click **`run.bat`** (auto-installs dependencies if needed and opens **http://localhost:5173**), or run:

```powershell
npm.cmd run dev
```

## Controls
- **Left-Click Ground** or **WASD**: Move
- **Click Monster**: Target & Auto-Attack
- **Keys `1`–`9`**: Cast Skills / Use Potions / Butterfly Wing
- **Click NPC**: Talk to Kafra, Job Master, Shop, Quest Guild, Blacksmith, or Field Scouts
- **`Space`** or **Click Loot**: Pick up Zeny, items & Rare Cards
- **`M`**: Open World Map & Live MVP Tracker
- **`C`** / **`I`** / **`K`** / **`Q`**: Toggle Status / Bag / Skills / Quests
- **`X`** or **`Insert`**: Sit / Stand (3x HP & SP regen)
- **`Enter`**: Focus Chat
