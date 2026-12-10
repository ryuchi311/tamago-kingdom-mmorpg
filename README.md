# Tamago Kingdom Online — Cute Ragnarok-Inspired 2D MMORPG

A playable, real-time multiplayer 2D MMORPG inspired by **Ragnarok Online**, starring the 8 cute **Tamago Kingdom** chick classes!

## Features
- **8 Playable Tamago Classes** (extracted directly from your 4-direction reference sheet): Novice, Swordsman / Knight, Acolyte / Priest, Archer / Hunter, Mage / Wizard, Merchant, Thief / Assassin, and Crusader / Paladin.
- **3 Interconnected Maps**:
  - **Tamago Prontera** (Safe Town Hub with Prontera Fountain, cottages, sakura trees, market stalls & 4 interactive NPCs)
  - **Sunny Meadow (`prt_fild01`)** (Tamago Porings & Leafy Fabres)
  - **Sakura Shrine (`pay_fild04`)** (Clover Lunatics & **King Eggy [MVP]**)
- **Classic Ragnarok Mechanics**:
  - 6 Stats (`STR`, `AGI`, `VIT`, `INT`, `DEX`, `LUK`) with derived `ATK`, `MATK`, `DEF`, `HIT`, `FLEE`, `CRIT%`, and `ASPD`
  - Dual leveling (**Base Level** + **Job Level**) with angelic level-up pillar VFX
  - Job-specific skills with magic cast circles, cast bars, AoE spells, heals, and buffs (`Bash`, `Magnum Break`, `Heal`, `Holy Light`, `Blessing`, `Double Strafe`, `Arrow Shower`, `Fire Bolt`, `Arcane Nova`, `Mammonite`, `Cart Revolution`, `Sonic Blow`, `Venom Slash`, `Holy Cross`, `Grand Cross`)
  - Real-time multiplayer movement, overhead chat bubbles, ground loot drops, NPC shop, Kafra service, Job Master, Bounty Quests, and live Minimap
  - Persistent character saves stored automatically in `server/data/characters.json`

## How to Run Locally (Windows)

```powershell
# Start both the multiplayer server (port 3001) and game client (port 5173):
npm.cmd run dev
```

Then open **http://localhost:5173/** in your browser! Open a **second browser tab** with a different character name to see live multiplayer sync, chat bubbles, and co-op monster hunting.

## Controls
- **Left-Click Ground** or **WASD**: Move
- **Click Monster**: Target & Auto-Attack
- **Keys `1`–`9`**: Cast Skills / Use Potions / Butterfly Wing
- **Click NPC**: Talk to Kafra Pip, Elder Cluck (Job Master), Pippin (Shop), or Captain Yolk (Quests)
- **`Space`** or **Click Loot**: Pick up Zeny & dropped items
- **`X`** or **`Insert`**: Sit / Stand (3x HP & SP regen!)
- **`C`** / **`I`** / **`K`** / **`Q`**: Toggle Status / Bag / Skills / Quests
- **`Enter`**: Focus Chat
