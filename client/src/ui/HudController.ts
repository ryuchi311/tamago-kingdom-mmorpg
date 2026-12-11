import {
  CRAFT_RECIPES,
  ELEMENT_META,
  getJobTrialQuest,
  getNpcsOnMap,
  getRefineCost,
  getRefineSuccessRate,
  getSkillEffectiveMultiplier,
  getSkillsForJob,
  getStatUpgradeCost,
  ITEMS,
  JOB_ORDER,
  JOBS,
  MAP_ORDER,
  MAPS,
  MONSTERS,
  PET_ORDER,
  PETS,
  QUESTS,
  SCOUT_SHOP_STOCK,
  SHOP_STOCK,
  SKILLS,
  type BossStatusEntry,
  type ChatMessage,
  type Direction,
  type EquipSlot,
  type JobId,
  type LeaderboardEntry,
  type MapId,
  type MonsterInstance,
  type NpcDef,
  type PlayerState,
  type StatKey,
  type TowerStatePayload,
} from '@tamago/shared';
import type { GameNetwork } from '../network';
import type { WorldScene } from '../game/WorldScene';
import { sound } from '../sound';

type OpenWindow = 'none' | 'status' | 'inventory' | 'skills' | 'quests' | 'worldmap' | 'npc';
type BlacksmithTab = 'refine' | 'craft' | 'cards';

const STAT_META: { key: StatKey; label: string; hint: string }[] = [
  { key: 'str', label: 'STR', hint: 'Melee ATK & Carry' },
  { key: 'agi', label: 'AGI', hint: 'FLEE, ASPD & Speed' },
  { key: 'vit', label: 'VIT', hint: 'Max HP & DEF' },
  { key: 'int', label: 'INT', hint: 'MATK, Max SP & Heal' },
  { key: 'dex', label: 'DEX', hint: 'HIT, Bow ATK & Cast' },
  { key: 'luk', label: 'LUK', hint: 'CRIT% & Fortune' },
];

export class HudController {
  private root: HTMLElement;
  private self: PlayerState | null = null;
  private targetMonster: MonsterInstance | null = null;
  private bossStatuses: BossStatusEntry[] = [];
  private towerState: TowerStatePayload | null = null;
  private leaderboard: LeaderboardEntry[] = [];
  private messages: ChatMessage[] = [];
  private openWin: OpenWindow = 'none';
  private activeNpc: NpcDef | null = null;
  private blacksmithTab: BlacksmithTab = 'refine';
  private questNpcTab: 'main' | 'bounty' = 'main';
  private bagTab: 'bag' | 'pets' = 'bag';
  private worldTab: 'map' | 'leaderboard' = 'map';

  private loggedIn = false;
  private selectedStarterJob: JobId = 'novice';
  private previewDir: Direction = 'front';
  private enteredName = '';
  private enteredPin = '';
  private authErrorMsg = '';

  private loginEl: HTMLElement;
  private hudWrap: HTMLElement;
  private basicEl: HTMLElement;
  private towerBannerEl: HTMLElement;
  private targetEl: HTMLElement;
  private minimapTitleEl: HTMLElement;
  private minimapBadgeEl: HTMLElement;
  private minimapCanvas: HTMLCanvasElement;
  private questTrackerEl: HTMLElement;
  private chatBoxEl: HTMLElement;
  private chatLogEl: HTMLElement;
  private chatInputEl: HTMLInputElement;
  private hotbarEl: HTMLElement;
  private windowHostEl: HTMLElement;
  private respawnHostEl: HTMLElement;
  private mobileChatOpen = false;
  private lastHotbarSig = '';
  private lastQuestSig = '';
  private lastTowerSig = '';
  private lastWindowSig = '';
  private lastTargetSig = '';
  private lastRespawnDead: boolean | null = null;
  private basicDomReady = false;

  constructor(
    root: HTMLElement,
    private net: GameNetwork,
    private scene: WorldScene,
  ) {
    this.root = root;

    this.loginEl = document.createElement('div');
    this.hudWrap = document.createElement('div');
    this.hudWrap.style.display = 'none';

    this.basicEl = document.createElement('div');
    this.basicEl.className = 'hud-basic';

    this.towerBannerEl = document.createElement('div');
    this.targetEl = document.createElement('div');

    // Top-right column: Minimap + World Map Button + Quest Tracker
    const topRight = document.createElement('div');
    topRight.className = 'top-right-col';

    const mapBox = document.createElement('div');
    mapBox.className = 'minimap-box';
    const mapHead = document.createElement('div');
    mapHead.className = 'minimap-head';
    this.minimapTitleEl = document.createElement('div');
    this.minimapTitleEl.className = 'minimap-title';
    this.minimapBadgeEl = document.createElement('span');
    this.minimapBadgeEl.className = 'zone-badge safe';
    mapHead.append(this.minimapTitleEl, this.minimapBadgeEl);

    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'minimap-canvas';
    this.minimapCanvas.width = 202;
    this.minimapCanvas.height = 134;

    const mapBtn = document.createElement('button');
    mapBtn.className = 'hud-pill-btn';
    mapBtn.style.width = '100%';
    mapBtn.style.marginTop = '6px';
    mapBtn.textContent = '🗺️ World Map & MVP Tracker [M]';
    mapBtn.addEventListener('click', () => {
      this.net.requestBossStatus();
      this.net.requestLeaderboard();
      this.toggleWindow('worldmap');
    });

    mapBox.append(mapHead, this.minimapCanvas, mapBtn);

    this.questTrackerEl = document.createElement('div');
    this.questTrackerEl.className = 'quest-tracker';
    topRight.append(mapBox, this.questTrackerEl);

    // Bottom-left Chat
    const chatBox = document.createElement('div');
    chatBox.className = 'chat-box';
    this.chatBoxEl = chatBox;
    this.chatLogEl = document.createElement('div');
    this.chatLogEl.className = 'chat-log';
    const chatForm = document.createElement('form');
    chatForm.className = 'chat-form';
    this.chatInputEl = document.createElement('input');
    this.chatInputEl.className = 'chat-input';
    this.chatInputEl.placeholder = 'Press Enter to chat with Tamago adventurers...';
    this.chatInputEl.maxLength = 130;
    const chatBtn = document.createElement('button');
    chatBtn.className = 'chat-send';
    chatBtn.type = 'submit';
    chatBtn.textContent = 'Send';
    chatForm.append(this.chatInputEl, chatBtn);
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInputEl.value.trim();
      if (text) {
        this.net.sendChat(text, 'world');
        this.chatInputEl.value = '';
      }
      this.chatInputEl.blur();
    });
    chatBox.append(this.chatLogEl, chatForm);

    // Bottom-center Hotbar
    const hotbarWrap = document.createElement('div');
    hotbarWrap.className = 'hotbar-wrap';
    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'hotbar';
    const hint = document.createElement('div');
    hint.className = 'controls-hint';
    hint.textContent = 'Click/WASD: Move • Click Mob: Fight • 1-9: Skills/Items • Space: Loot • M: World Map • X: Sit';
    hotbarWrap.append(this.hotbarEl, hint);

    this.windowHostEl = document.createElement('div');
    this.respawnHostEl = document.createElement('div');

    // Mobile Virtual Thumbstick & Action Buttons (auto-shown on touch/small screens)
    const mobileControls = this.createMobileControls();

    this.hudWrap.append(
      this.basicEl,
      this.towerBannerEl,
      this.targetEl,
      topRight,
      chatBox,
      hotbarWrap,
      mobileControls,
      this.windowHostEl,
      this.respawnHostEl,
    );
    this.root.append(this.loginEl, this.hudWrap);

    this.renderLoginScreen();
    this.bindGlobalHotkeys();
    this.startMinimapLoop();
  }

  private createMobileControls(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'mobile-controls';

    // Left Virtual Thumbstick
    const joy = document.createElement('div');
    joy.className = 'mobile-joystick';
    const knob = document.createElement('div');
    knob.className = 'mobile-joystick-knob';
    joy.appendChild(knob);

    let activePointerId: number | null = null;
    const maxRadius = 36;
    let lastEmit = 0;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxRadius) {
        dx = (dx / d) * maxRadius;
        dy = (dy / d) * maxRadius;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;

      const now = performance.now();
      if (d < 8) {
        this.scene.setPredictedDir(0, 0);
      } else {
        this.scene.setPredictedDir(dx / maxRadius, dy / maxRadius);
      }
      if (now - lastEmit > 45) {
        lastEmit = now;
        if (d < 8) {
          this.net.moveDir(0, 0);
        } else {
          this.net.moveDir(dx / maxRadius, dy / maxRadius);
        }
      }
    };

    const resetStick = () => {
      activePointerId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.scene.setPredictedDir(0, 0);
      this.net.moveDir(0, 0);
    };

    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      activePointerId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    joy.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });
    joy.addEventListener('pointerup', (e) => {
      if (activePointerId !== e.pointerId) return;
      resetStick();
    });
    joy.addEventListener('pointercancel', (e) => {
      if (activePointerId !== e.pointerId) return;
      resetStick();
    });

    // Right Thumb Action Cluster (Attack Nearest, Loot, Chat toggle)
    const pad = document.createElement('div');
    pad.className = 'mobile-action-pad';

    const topRow = document.createElement('div');
    topRow.className = 'mobile-action-row';

    const chatBtn = document.createElement('button');
    chatBtn.type = 'button';
    chatBtn.className = 'mobile-act-btn mobile-chat-toggle';
    chatBtn.innerHTML = '<span style="font-size:18px;">💬</span><span>Chat</span>';
    chatBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sound.click();
      this.mobileChatOpen = !this.mobileChatOpen;
      this.chatBoxEl.classList.toggle('mobile-open', this.mobileChatOpen);
    });

    const lootBtn = document.createElement('button');
    lootBtn.type = 'button';
    lootBtn.className = 'mobile-act-btn loot';
    lootBtn.innerHTML = '<span style="font-size:18px;">🪙</span><span>Loot</span>';
    lootBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.scene.pickupNearestLoot();
    });

    topRow.append(chatBtn, lootBtn);

    const bottomRow = document.createElement('div');
    bottomRow.className = 'mobile-action-row';

    const skill1Btn = document.createElement('button');
    skill1Btn.type = 'button';
    skill1Btn.className = 'mobile-act-btn';
    skill1Btn.innerHTML = '<span style="font-size:18px;">✨</span><span>Skill</span>';
    skill1Btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activateHotbarSlot(0);
    });

    const atkBtn = document.createElement('button');
    atkBtn.type = 'button';
    atkBtn.className = 'mobile-act-btn atk';
    atkBtn.innerHTML = '<span style="font-size:22px;">⚔️</span><span>ATK</span>';
    atkBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sound.click();
      this.scene.attackNearestMonster();
    });

    bottomRow.append(skill1Btn, atkBtn);
    pad.append(topRow, bottomRow);

    wrap.append(joy, pad);
    return wrap;
  }

  private bindGlobalHotkeys(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.loggedIn) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.key === 'Escape') (document.activeElement as HTMLElement).blur();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        this.chatInputEl.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (this.openWin !== 'none') {
          this.openWin = 'none';
          this.renderWindow();
          this.renderBasicHud();
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'c') this.toggleWindow('status');
      else if (lower === 'i' || lower === 'e') this.toggleWindow('inventory');
      else if (lower === 'k') this.toggleWindow('skills');
      else if (lower === 'q') this.toggleWindow('quests');
      else if (lower === 'm') {
        this.net.requestBossStatus();
        this.toggleWindow('worldmap');
      } else if (lower === 'x' || e.key === 'Insert') {
        sound.click();
        this.net.toggleSit();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.scene.pickupNearestLoot();
      } else if (e.key >= '1' && e.key <= '9') {
        this.activateHotbarSlot(Number(e.key) - 1);
      }
    });
  }

  private activateHotbarSlot(index: number): void {
    if (!this.self) return;
    const entry = this.self.hotbar[index];
    if (!entry) return;
    if (entry.startsWith('skill:')) {
      this.net.castSkill(entry.slice(6), this.scene.getSelectedTargetUid());
    } else if (entry.startsWith('item:')) {
      sound.click();
      this.net.useItem(entry.slice(5));
    }
  }

  private renderLoginScreen(): void {
    const job = JOBS[this.selectedStarterJob];
    const skills = getSkillsForJob(this.selectedStarterJob).filter((s) => !s.isPassive);
    const trial = getJobTrialQuest(this.selectedStarterJob);

    this.loginEl.innerHTML = `
      <div class="login-overlay">
        <div class="login-card">
          <div class="login-banner">
            <div class="login-badge">🐣 CLASSIC RAGNAROK PROGRESSION · NOVICE → JOB CHANGE TRIALS 🐣</div>
            <h1 class="login-title">Tamago Kingdom Online</h1>
            <p class="login-subtitle">Every new adventurer starts as a <strong>Novice</strong>! Reach <strong>Base Lv.5</strong> (Lv.10 for Paladin) and complete your chosen Job's unique Trial Quest at Elder Cluck!</p>
          </div>

          <div class="login-grid">
            <div class="preview-stage">
              <div class="dir-switcher">
                ${(['front', 'threequarter', 'side', 'back'] as Direction[])
                  .map(
                    (d) =>
                      `<button type="button" class="dir-btn ${this.previewDir === d ? 'active' : ''}" data-dir="${d}">${
                        d === 'threequarter' ? '3/4' : d.toUpperCase()
                      }</button>`,
                  )
                  .join('')}
              </div>
              <div class="preview-pedestal">
                <img class="preview-sprite" src="/assets/characters/${this.selectedStarterJob}_${this.previewDir}.png" alt="${job.name}" />
              </div>
              <div class="preview-job-name">${job.name}</div>
              <div style="font-size:11.5px;font-weight:800;color:#4a351d;margin-bottom:6px;">
                ${trial ? `Unlock at Base Lv.${trial.minLevel} via Job Trial` : '★ Starting Class for All New Chicks'}
              </div>
              <div class="preview-job-desc">
                <div>${job.description}</div>
                ${
                  trial
                    ? `<div style="margin-top:5px;font-weight:800;color:#6d28d9;">Trial: ${trial.objective.type === 'kill' ? 'Defeat' : trial.objective.type === 'collect' ? 'Collect' : 'Discover'} ${trial.objective.required > 1 ? `${trial.objective.required}x ` : ''}${trial.objective.targetName}</div>`
                    : ''
                }
                <div style="margin-top:4px;font-weight:800;color:#1e4a2b;">
                  Skills: ${skills.map((s) => `${s.icon} ${s.name}`).join(' · ')}
                </div>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="font-family:'Fredoka',sans-serif;font-size:15px;margin-bottom:8px;color:#4a331d;">
                  Preview Job Paths (All new characters begin as Novice):
                </div>
                <div class="job-picker-grid">
                  ${JOB_ORDER.map((jid) => {
                    const tr = getJobTrialQuest(jid);
                    return `
                      <button type="button" class="job-tile ${jid === this.selectedStarterJob ? 'selected' : ''}" data-job="${jid}">
                        <img src="/assets/characters/${jid}_front.png" alt="${JOBS[jid].name}" />
                        <div class="job-tile-label">${JOBS[jid].name}</div>
                        <div style="font-size:9.5px;font-weight:800;color:${tr ? '#6d28d9' : '#2b8a3e'};">${tr ? `Lv.${tr.minLevel} Trial` : 'Start Class'}</div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <div>
                <form id="login-form" class="login-form-row" style="flex-wrap:wrap;">
                  <input id="char-name-input" class="ro-input" type="text" maxlength="18" placeholder="Chick Adventurer Name..." value="${this.escapeHtml(this.enteredName)}" required />
                  <input id="char-pin-input" class="ro-input" style="max-width:165px;" type="password" maxlength="16" placeholder="PIN (optional)" value="${this.escapeHtml(this.enteredPin)}" />
                  <button type="submit" class="ro-btn-primary">Start as Novice ▶</button>
                </form>
                ${this.authErrorMsg ? `<div class="auth-error">${this.escapeHtml(this.authErrorMsg)}</div>` : ''}
                <div class="login-tip">
                  💾 New chicks start as Novice · Existing saved names resume their saved job & level!
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const nameInput = this.loginEl.querySelector<HTMLInputElement>('#char-name-input');
    const pinInput = this.loginEl.querySelector<HTMLInputElement>('#char-pin-input');
    nameInput?.addEventListener('input', () => {
      this.enteredName = nameInput.value;
    });
    pinInput?.addEventListener('input', () => {
      this.enteredPin = pinInput.value;
    });

    this.loginEl.querySelectorAll<HTMLButtonElement>('[data-job]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.click();
        this.selectedStarterJob = btn.dataset.job as JobId;
        this.renderLoginScreen();
      });
    });

    this.loginEl.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.click();
        this.previewDir = btn.dataset.dir as Direction;
        this.renderLoginScreen();
      });
    });

    const form = this.loginEl.querySelector<HTMLFormElement>('#login-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = (nameInput?.value ?? '').trim() || 'TamagoHero';
      const pinVal = (pinInput?.value ?? '').trim();
      this.authErrorMsg = '';
      sound.levelUp();
      this.enteredName = val;
      this.enteredPin = pinVal;
      this.net.join(val, this.selectedStarterJob, pinVal || undefined);
    });
  }

  public showAuthError(msg: string): void {
    this.authErrorMsg = msg;
    this.renderLoginScreen();
  }

  public updateTowerState(tower: TowerStatePayload): void {
    this.towerState = tower;
    this.renderTowerBanner();
  }

  public updateLeaderboard(entries: LeaderboardEntry[]): void {
    this.leaderboard = entries;
    if (this.openWin === 'worldmap' && this.worldTab === 'leaderboard') {
      this.renderWindow();
    }
  }

  private renderTowerBanner(): void {
    if (!this.self || this.self.mapId !== 'endless_tower' || !this.towerState) {
      if (this.lastTowerSig !== '') {
        this.lastTowerSig = '';
        this.towerBannerEl.innerHTML = '';
      }
      return;
    }
    const t = this.towerState;
    const sig = `${t.floor}:${t.remainingMobs}:${t.cleared}`;
    if (sig === this.lastTowerSig) return;
    this.lastTowerSig = sig;
    this.towerBannerEl.innerHTML = `
      <div class="tower-banner">
        <div>
          <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#ffd166;">🏆 ${t.title}</div>
          <div style="font-size:11.5px;color:#e2e8f0;font-weight:700;">
            ${t.cleared ? '✅ Floor Cleared! Claimed Bonus EXP & Zeny!' : `Monsters Remaining: ${t.remainingMobs}`}
          </div>
        </div>
        ${
          t.cleared
            ? `<button class="mini-btn green" data-tower-next>▶ ${t.floor >= 20 ? 'Restart 1F' : `Advance to ${t.floor + 1}F`}</button>`
            : ''
        }
        <button class="mini-btn" data-tower-restart title="Reset to Floor 1F">↺ 1F</button>
      </div>
    `;
    this.towerBannerEl.querySelector('[data-tower-next]')?.addEventListener('click', () => {
      sound.warp();
      this.net.towerAction('next');
    });
    this.towerBannerEl.querySelector('[data-tower-restart]')?.addEventListener('click', () => {
      sound.click();
      this.net.towerAction('restart');
    });
  }

  public onEnteredWorld(self: PlayerState): void {
    this.loggedIn = true;
    this.loginEl.style.display = 'none';
    this.hudWrap.style.display = 'block';
    this.updateSelf(self);
  }

  private computeWindowSignature(s: PlayerState): string {
    // Only re-render open modals when actual modal-relevant fields change (NEVER on HP/SP regen!)
    return JSON.stringify({
      win: this.openWin,
      npc: this.activeNpc?.id,
      bsTab: this.blacksmithTab,
      qTab: this.questNpcTab,
      bagTab: this.bagTab,
      wTab: this.worldTab,
      job: s.job,
      mapId: s.mapId,
      baseLv: s.baseLv,
      jobLv: s.jobLv,
      zeny: s.zeny,
      spPts: s.statPoints,
      skPts: s.skillPoints,
      stats: s.stats,
      eq: s.equipment,
      ref: s.equipmentRefines,
      cards: s.equipmentCards,
      inv: s.inventory,
      sk: s.learnedSkills,
      q: s.quests,
      disc: s.discoveredMaps,
      pets: s.ownedPets,
      pet: s.activePetId,
      pin: s.hasPin,
      bosses: this.openWin === 'worldmap' ? this.bossStatuses : null,
      lb: this.openWin === 'worldmap' && this.worldTab === 'leaderboard' ? this.leaderboard : null,
    });
  }

  public updateSelf(self: PlayerState): void {
    this.self = self;
    this.renderBasicHud();
    this.renderHotbar();
    this.renderQuestTracker();
    this.renderTowerBanner();
    this.renderRespawn();
    if (this.openWin !== 'none') {
      const nextSig = this.computeWindowSignature(self);
      if (nextSig !== this.lastWindowSig) {
        this.lastWindowSig = nextSig;
        this.renderWindow();
      }
    }
  }

  public updateBossStatuses(statuses: BossStatusEntry[]): void {
    this.bossStatuses = statuses;
    if (this.openWin === 'worldmap' && this.self) {
      const nextSig = this.computeWindowSignature(this.self);
      if (nextSig !== this.lastWindowSig) {
        this.lastWindowSig = nextSig;
        this.renderWindow();
      }
    }
  }

  public setTargetMonster(m: MonsterInstance | null): void {
    this.targetMonster = m;
    const sig = m ? `${m.uid}:${m.hp}:${m.maxHp}` : '';
    if (sig === this.lastTargetSig) return;
    this.lastTargetSig = sig;
    if (!m) {
      this.targetEl.innerHTML = '';
      return;
    }
    const def = MONSTERS[m.defId];
    const el = ELEMENT_META[m.element];
    const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
    const tags: string[] = [];
    if (def.aggroRange > 0) tags.push('Aggro');
    if (def.assistRange) tags.push('Assist');
    if (def.rangedVfx) tags.push('Ranged');
    if (def.telegraphAoe) tags.push('AoE Boss');

    this.targetEl.innerHTML = `
      <div class="target-bar ${m.isMvp ? 'mvp' : ''}">
        <img src="/assets/monsters/mob_${m.defId}.png" alt="${m.name}" />
        <div style="flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px;">
            <strong style="font-family:'Fredoka',sans-serif;font-size:15px;color:${m.isMvp ? '#ffe066' : m.isMiniBoss ? '#7dd3fc' : '#fff'}">${
              m.isMvp ? '👑 ' : m.isMiniBoss ? '⭐ ' : ''
            }${m.name}</strong>
            <span style="font-size:11.5px;color:#ffd6e0;font-weight:800;">Lv.${m.level}</span>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:5px;">
            <span class="elem-pill" style="color:${el.color};">${el.icon} ${el.label}</span>
            ${tags.map((t) => `<span class="elem-pill">${t}</span>`).join('')}
          </div>
          <div class="bar-track" style="height:14px;">
            <div class="bar-fill hp low" style="width:${pct}%;background:${
              m.isMvp
                ? 'linear-gradient(90deg,#f59f00,#ffe066)'
                : m.isMiniBoss
                  ? 'linear-gradient(90deg,#0284c7,#38bdf8)'
                  : 'linear-gradient(90deg,#e63946,#ff758f)'
            }"></div>
            <div class="bar-val">${m.hp} / ${m.maxHp}</div>
          </div>
        </div>
      </div>
    `;
  }

  public pushChat(msg: ChatMessage): void {
    this.messages.push(msg);
    if (this.messages.length > 60) this.messages.shift();
    const div = document.createElement('div');
    div.className = `chat-msg ${msg.channel}`;
    if (msg.channel === 'system') {
      div.innerHTML = `✦ ${this.escapeHtml(msg.text)}`;
    } else {
      div.innerHTML = `<span class="sender">${this.escapeHtml(msg.senderName)}:</span> ${this.escapeHtml(msg.text)}`;
    }
    this.chatLogEl.appendChild(div);
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  public openNpcDialog(npc: NpcDef): void {
    this.activeNpc = npc;
    this.openWin = 'npc';
    this.lastWindowSig = '';
    this.renderWindow();
    this.renderBasicHud();
  }

  private toggleWindow(win: OpenWindow): void {
    sound.click();
    this.openWin = this.openWin === win ? 'none' : win;
    this.lastWindowSig = '';
    this.renderWindow();
    this.renderBasicHud();
  }

  private renderBasicHud(): void {
    const s = this.self;
    if (!s) return;
    const job = JOBS[s.job];
    const hpPct = Math.max(0, Math.min(100, (s.hp / Math.max(1, s.derived.maxHp)) * 100));
    const spPct = Math.max(0, Math.min(100, (s.sp / Math.max(1, s.derived.maxSp)) * 100));
    const bexpPct = Math.max(0, Math.min(100, (s.baseExp / Math.max(1, s.baseExpNext)) * 100));
    const jexpPct = Math.max(0, Math.min(100, (s.jobExp / Math.max(1, s.jobExpNext)) * 100));
    const hasStatPts = s.statPoints >= 2;
    const hasSkillPts = s.skillPoints >= 1;

    // Build DOM skeleton ONCE so HUD buttons are NEVER destroyed mid-click during HP/SP ticks!
    if (!this.basicDomReady) {
      this.basicDomReady = true;
      this.basicEl.innerHTML = `
        <div class="hud-basic-top">
          <div class="hud-avatar"><img data-b-avatar alt="" /></div>
          <div class="hud-name-block">
            <div class="hud-char-name" data-b-name></div>
            <div class="hud-job-row">
              <span data-b-job></span>
              <span class="hud-zeny" data-b-zeny></span>
            </div>
            <div style="font-size:11px;font-weight:800;color:#5a4632;margin-top:2px;" data-b-lv></div>
            <div class="coop-pill" data-b-coop style="display:none;"></div>
          </div>
        </div>
        <div class="bar-row">
          <div class="bar-label">HP</div>
          <div class="bar-track">
            <div class="bar-fill hp" data-b-hp-fill></div>
            <div class="bar-val" data-b-hp-val></div>
          </div>
        </div>
        <div class="bar-row">
          <div class="bar-label">SP</div>
          <div class="bar-track">
            <div class="bar-fill sp" data-b-sp-fill></div>
            <div class="bar-val" data-b-sp-val></div>
          </div>
        </div>
        <div class="bar-row" style="margin-bottom:3px;">
          <div class="bar-label" style="font-size:10px;">Base</div>
          <div class="bar-track thin"><div class="bar-fill bexp" data-b-bexp-fill></div></div>
          <div style="font-size:10px;font-weight:800;width:34px;text-align:right;" data-b-bexp-val></div>
        </div>
        <div class="bar-row" style="margin-bottom:0;">
          <div class="bar-label" style="font-size:10px;">Job</div>
          <div class="bar-track thin"><div class="bar-fill jexp" data-b-jexp-fill></div></div>
          <div style="font-size:10px;font-weight:800;width:34px;text-align:right;" data-b-jexp-val></div>
        </div>
        <div class="hud-menu-row">
          <button class="hud-pill-btn" data-win="status">Stats<span class="pill-dot" data-dot-stat style="display:none;"></span></button>
          <button class="hud-pill-btn" data-win="inventory">Bag</button>
          <button class="hud-pill-btn" data-win="skills">Skills<span class="pill-dot" data-dot-skill style="display:none;"></span></button>
          <button class="hud-pill-btn" data-win="quests">Quests</button>
          <button class="hud-pill-btn" data-act="sit">Sit</button>
          <button class="hud-pill-btn" data-act="bgm" title="Toggle Biome Music">🎵</button>
          <button class="hud-pill-btn" data-act="mute" title="Mute All Sound">🔊</button>
        </div>
      `;
      this.basicEl.querySelectorAll<HTMLButtonElement>('[data-win]').forEach((b) => {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.toggleWindow(b.dataset.win as OpenWindow);
        });
      });
      this.basicEl.querySelector('[data-act="sit"]')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        sound.click();
        this.net.toggleSit();
      });
      this.basicEl.querySelector('[data-act="bgm"]')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        sound.toggleBgm();
        this.renderBasicHud();
      });
      this.basicEl.querySelector('[data-act="mute"]')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        sound.muted = !sound.muted;
        this.renderBasicHud();
      });
    }

    // Fast in-place updates (zero DOM teardown!)
    const avatarImg = this.basicEl.querySelector<HTMLImageElement>('[data-b-avatar]');
    const wantSrc = `/assets/characters/${s.job}_front.png`;
    if (avatarImg && !avatarImg.src.endsWith(wantSrc)) avatarImg.src = wantSrc;

    const nameEl = this.basicEl.querySelector<HTMLElement>('[data-b-name]');
    if (nameEl) nameEl.textContent = `${s.name}${s.sitting ? ' (Sitting)' : ''}`;

    const jobEl = this.basicEl.querySelector<HTMLElement>('[data-b-job]');
    if (jobEl) {
      jobEl.textContent = job.name;
      jobEl.style.color = job.accentColor;
    }
    const zenyEl = this.basicEl.querySelector<HTMLElement>('[data-b-zeny]');
    if (zenyEl) zenyEl.textContent = `🪙 ${s.zeny.toLocaleString()}z`;

    const lvEl = this.basicEl.querySelector<HTMLElement>('[data-b-lv]');
    if (lvEl) lvEl.textContent = `Base Lv.${s.baseLv} · Job Lv.${s.jobLv}`;

    const coopEl = this.basicEl.querySelector<HTMLElement>('[data-b-coop]');
    if (coopEl) {
      if (s.coopBonusPct) {
        coopEl.style.display = 'inline-block';
        coopEl.textContent = `🤝 Co-op Party +${s.coopBonusPct}% EXP`;
      } else {
        coopEl.style.display = 'none';
      }
    }

    const hpFill = this.basicEl.querySelector<HTMLElement>('[data-b-hp-fill]');
    if (hpFill) {
      hpFill.style.width = `${hpPct}%`;
      hpFill.classList.toggle('low', hpPct < 30);
    }
    const hpVal = this.basicEl.querySelector<HTMLElement>('[data-b-hp-val]');
    if (hpVal) hpVal.textContent = `${s.hp} / ${s.derived.maxHp}`;

    const spFill = this.basicEl.querySelector<HTMLElement>('[data-b-sp-fill]');
    if (spFill) spFill.style.width = `${spPct}%`;
    const spVal = this.basicEl.querySelector<HTMLElement>('[data-b-sp-val]');
    if (spVal) spVal.textContent = `${s.sp} / ${s.derived.maxSp}`;

    const bexpFill = this.basicEl.querySelector<HTMLElement>('[data-b-bexp-fill]');
    if (bexpFill) bexpFill.style.width = `${bexpPct}%`;
    const bexpVal = this.basicEl.querySelector<HTMLElement>('[data-b-bexp-val]');
    if (bexpVal) bexpVal.textContent = `${Math.floor(bexpPct)}%`;

    const jexpFill = this.basicEl.querySelector<HTMLElement>('[data-b-jexp-fill]');
    if (jexpFill) jexpFill.style.width = `${jexpPct}%`;
    const jexpVal = this.basicEl.querySelector<HTMLElement>('[data-b-jexp-val]');
    if (jexpVal) jexpVal.textContent = `${Math.floor(jexpPct)}%`;

    this.basicEl.querySelectorAll<HTMLButtonElement>('[data-win]').forEach((b) => {
      b.classList.toggle('active', this.openWin === b.dataset.win);
    });
    const dotStat = this.basicEl.querySelector<HTMLElement>('[data-dot-stat]');
    if (dotStat) dotStat.style.display = hasStatPts ? 'block' : 'none';
    const dotSkill = this.basicEl.querySelector<HTMLElement>('[data-dot-skill]');
    if (dotSkill) dotSkill.style.display = hasSkillPts ? 'block' : 'none';

    const sitBtn = this.basicEl.querySelector<HTMLElement>('[data-act="sit"]');
    if (sitBtn) sitBtn.textContent = s.sitting ? 'Stand' : 'Sit';
    const bgmBtn = this.basicEl.querySelector<HTMLElement>('[data-act="bgm"]');
    if (bgmBtn) bgmBtn.textContent = sound.bgmMuted ? '🎵✕' : '🎵';
    const muteBtn = this.basicEl.querySelector<HTMLElement>('[data-act="mute"]');
    if (muteBtn) muteBtn.textContent = sound.muted ? '🔇' : '🔊';
  }

  private renderHotbar(): void {
    const s = this.self;
    if (!s) return;
    const sig = s.hotbar
      .map((e) => {
        if (!e) return '';
        if (e.startsWith('item:')) {
          const qty = s.inventory.find((i) => i.itemId === e.slice(5))?.quantity ?? 0;
          return `${e}:${qty}`;
        }
        return e;
      })
      .join('|');
    if (sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;

    this.hotbarEl.innerHTML = s.hotbar
      .map((entry, idx) => {
        let icon = '';
        let meta = '';
        let title = `Slot ${idx + 1} (Empty)`;
        if (entry?.startsWith('skill:')) {
          const sk = SKILLS[entry.slice(6)];
          if (sk) {
            icon = sk.icon;
            meta = `${sk.spCost}sp`;
            title = `${sk.name} [${ELEMENT_META[sk.element].label}] (SP ${sk.spCost}) — ${sk.description}`;
          }
        } else if (entry?.startsWith('item:')) {
          const itemId = entry.slice(5);
          const item = ITEMS[itemId];
          const qty = s.inventory.find((i) => i.itemId === itemId)?.quantity ?? 0;
          if (item) {
            icon = item.icon;
            meta = `x${qty}`;
            title = `${item.name} (x${qty}) — ${item.description}`;
          }
        }
        return `
          <button class="hotbar-slot" data-slot="${idx}" title="${this.escapeHtml(title)}">
            <span class="hotbar-key">${idx + 1}</span>
            <span class="hotbar-icon">${icon}</span>
            <span class="hotbar-meta">${meta}</span>
          </button>
        `;
      })
      .join('');

    this.hotbarEl.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.activateHotbarSlot(Number(btn.dataset.slot));
      });
    });
  }

  private renderQuestTracker(): void {
    const s = this.self;
    if (!s) return;
    const sig = JSON.stringify(s.quests);
    if (sig === this.lastQuestSig) return;
    this.lastQuestSig = sig;
    const active = Object.values(s.quests).filter((q) => !q.turnedIn);
    if (active.length === 0) {
      this.questTrackerEl.innerHTML = `
        <h4>📜 Story & Bounty Guide</h4>
        <div class="qt-item">Talk to <strong>Captain Yolk</strong> for the Main Story & Eden Bounties, or <strong>Vulcan Chick</strong> to refine gear up to +10!</div>
      `;
      return;
    }
    this.questTrackerEl.innerHTML = `
      <h4>📜 Active Quests (${active.length})</h4>
      ${active
        .slice(0, 4)
        .map((qp) => {
          const def = QUESTS[qp.questId];
          if (!def) return '';
          const turnNpc =
            def.turnInNpcId === 'npc_job_town'
              ? 'Elder Cluck'
              : def.turnInNpcId === 'npc_scout_cavern'
                ? 'Scout Pebble'
                : def.turnInNpcId === 'npc_scout_desert'
                  ? 'Nomad Sunny'
                  : def.turnInNpcId === 'npc_scout_citadel'
                    ? 'Paladin Vesper'
                    : 'Captain Yolk';
          return `
            <div class="qt-item">
              <div><span class="quest-tag ${def.category}">${def.category.toUpperCase()}</span><strong>${def.title}</strong></div>
              <div class="${qp.completed ? 'qt-done' : ''}">
                ${
                  qp.completed
                    ? `✅ Ready! Return to ${turnNpc}`
                    : `${def.objective.targetName}: ${qp.progress} / ${def.objective.required}`
                }
              </div>
            </div>
          `;
        })
        .join('')}
    `;
  }

  private renderRespawn(): void {
    const isDead = Boolean(this.self && this.self.hp <= 0);
    if (this.lastRespawnDead === isDead) return;
    this.lastRespawnDead = isDead;
    if (!isDead) {
      this.respawnHostEl.innerHTML = '';
      return;
    }
    this.respawnHostEl.innerHTML = `
      <div class="respawn-modal">
        <div class="ro-window" style="position:relative;top:auto;left:auto;transform:none;width:360px;">
          <div class="ro-win-head"><h3 class="ro-win-title">💫 Your Chick Fainted!</h3></div>
          <div class="ro-win-body" style="text-align:center;">
            <img src="/assets/npcs/npc_kafra.png" style="width:96px;height:96px;object-fit:contain;" />
            <p style="font-weight:700;margin:8px 0 16px;">Don't worry! Kafra Pip can whisk you safely back to Tamago Prontera.</p>
            <button id="btn-respawn" class="ro-btn-primary">Return to Save Point</button>
          </div>
        </div>
      </div>
    `;
    this.respawnHostEl.querySelector('#btn-respawn')?.addEventListener('click', () => {
      sound.heal();
      this.net.respawn();
    });
  }

  private renderWindow(): void {
    const s = this.self;
    if (!s || this.openWin === 'none') {
      this.windowHostEl.innerHTML = '';
      return;
    }

    if (this.openWin === 'status') {
      const d = s.derived;
      this.windowHostEl.innerHTML = `
        <div class="ro-window">
          <div class="ro-win-head">
            <h3 class="ro-win-title">📊 Character Status — ${this.escapeHtml(s.name)}</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;background:#fff8db;border:2px solid #e7c067;padding:8px 12px;border-radius:11px;">
              <span><strong>${JOBS[s.job].name}</strong> · Base Lv.${s.baseLv} / Job Lv.${s.jobLv}</span>
              <span style="font-family:'Fredoka',sans-serif;color:#b85c00;">Stat Points: ${s.statPoints}</span>
            </div>
            <div class="stats-layout">
              <div>
                ${STAT_META.map((st) => {
                  const val = s.stats[st.key];
                  const cost = getStatUpgradeCost(val);
                  const canUp = s.statPoints >= cost && val < 99;
                  return `
                    <div class="stat-row">
                      <div>
                        <strong>${st.label}</strong> <span style="color:#3867d6;font-size:15px;margin-left:4px;">${val}</span>
                        <div style="font-size:10.5px;color:#786552;font-weight:600;">${st.hint}</div>
                      </div>
                      <button class="stat-up-btn" data-stat="${st.key}" ${canUp ? '' : 'disabled'}>+1 (${cost}pt)</button>
                    </div>
                  `;
                }).join('')}
              </div>
              <div>
                <div class="stat-row"><span>Physical ATK</span><span>${d.atk}</span></div>
                <div class="stat-row"><span>Magic MATK</span><span>${d.matk}</span></div>
                <div class="stat-row"><span>Defense DEF</span><span>${d.def}</span></div>
                <div class="stat-row"><span>Magic DEF</span><span>${d.mdef}</span></div>
                <div class="stat-row"><span>Accuracy HIT</span><span>${d.hit}</span></div>
                <div class="stat-row"><span>Evasion FLEE</span><span>${d.flee}</span></div>
                <div class="stat-row"><span>Critical CRIT</span><span>${d.crit}%</span></div>
                <div class="stat-row"><span>Boss DMG Bonus</span><span>+${d.bossDmgPct ?? 0}%</span></div>
                <div class="stat-row"><span>Double Strike</span><span>${d.doubleAttackChance ?? 0}%</span></div>
              </div>
            </div>
            <div style="margin-top:12px;padding-top:10px;border-top:2px solid #e6d2aa;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:800;color:#4f3d2b;">${s.hasPin ? '🔒 PIN Protected' : '🔓 Protect Character with PIN:'}</span>
              <input id="status-pin-input" class="ro-input" style="padding:5px 10px;font-size:12.5px;max-width:170px;" type="password" maxlength="16" placeholder="New 4+ char PIN" />
              <button class="mini-btn gold" id="btn-save-pin">${s.hasPin ? 'Update PIN' : 'Set PIN'}</button>
            </div>
          </div>
        </div>
      `;
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-stat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.click();
          this.net.statUp(btn.dataset.stat as StatKey);
        });
      });
      this.windowHostEl.querySelector('#btn-save-pin')?.addEventListener('click', () => {
        const inp = this.windowHostEl.querySelector<HTMLInputElement>('#status-pin-input');
        sound.click();
        this.net.setPin(inp?.value ?? '');
        if (inp) inp.value = '';
      });
    } else if (this.openWin === 'inventory') {
      const slots: { key: EquipSlot; label: string }[] = [
        { key: 'weapon', label: 'Weapon' },
        { key: 'armor', label: 'Armor' },
        { key: 'headgear', label: 'Headgear' },
        { key: 'accessory', label: 'Accessory' },
      ];
      const bagTabBar = `
        <div class="tab-bar">
          <button class="tab-btn ${this.bagTab === 'bag' ? 'active' : ''}" data-bag-tab="bag">🎒 Gear & Backpack</button>
          <button class="tab-btn ${this.bagTab === 'pets' ? 'active' : ''}" data-bag-tab="pets">🐾 Cute Pets (${s.ownedPets?.length ?? 0}/4)</button>
        </div>
      `;

      if (this.bagTab === 'pets') {
        this.windowHostEl.innerHTML = `
          <div class="ro-window wide">
            <div class="ro-win-head">
              <h3 class="ro-win-title">🐾 Cute Pet Companions</h3>
              <button class="ro-close" data-close>✕</button>
            </div>
            <div class="ro-win-body">
              ${bagTabBar}
              <div style="font-size:12px;color:#5a4632;font-weight:700;margin-bottom:10px;">
                💡 Buy Taming Treats at Pippin's Shop or hunt monsters for drops, then click "Adopt" in your Bag! Your active Pet follows you in multiplayer and grants passive bonuses!
              </div>
              <div class="pet-grid">
                ${PET_ORDER.map((pid) => {
                  const pet = PETS[pid];
                  const owned = s.ownedPets?.includes(pid);
                  const isActive = s.activePetId === pid;
                  const treat = ITEMS[pet.tameItemId];
                  return `
                    <div class="pet-card ${isActive ? 'active' : ''}" style="opacity:${owned ? '1' : '0.74'};">
                      <img src="/assets/monsters/${pet.spriteKey}.png" alt="${pet.name}" />
                      <div style="flex:1;">
                        <div style="font-family:'Fredoka',sans-serif;font-size:14.5px;">${pet.name}</div>
                        <div style="font-size:11px;color:#5e4d3e;margin:2px 0;">${pet.description}</div>
                        <div style="font-size:11px;font-weight:800;color:#2b8a3e;margin-bottom:6px;">✨ ${pet.summary}</div>
                        ${
                          owned
                            ? isActive
                              ? `<button class="mini-btn" data-pet-set="">Rest Pet</button>`
                              : `<button class="mini-btn green" data-pet-set="${pid}">🐾 Summon!</button>`
                            : `<span style="font-size:11px;font-weight:800;color:#8c5200;">Needs: ${treat?.icon} ${treat?.name}</span>`
                        }
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        this.windowHostEl.innerHTML = `
          <div class="ro-window wide">
            <div class="ro-win-head">
              <h3 class="ro-win-title">🎒 Equipment, Cards & Backpack (🪙 ${s.zeny.toLocaleString()}z)</h3>
              <button class="ro-close" data-close>✕</button>
            </div>
            <div class="ro-win-body">
              ${bagTabBar}
              <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:6px;">Equipped Gear (Visual Headgears show live on your Chick!)</div>
              <div class="equip-grid">
                ${slots
                  .map((sl) => {
                    const itemId = s.equipment[sl.key];
                    const item = itemId ? ITEMS[itemId] : null;
                    const refLv = s.equipmentRefines?.[sl.key] ?? 0;
                    const cardId = s.equipmentCards?.[sl.key];
                    const card = cardId ? ITEMS[cardId] : null;
                    return `
                      <div class="equip-card">
                        <span style="font-size:26px;">${item ? item.icon : '▫️'}</span>
                        <div style="flex:1;min-width:0;">
                          <div style="font-size:10.5px;color:#786552;font-weight:800;">${sl.label}</div>
                          <div style="font-weight:800;font-size:13px;">
                            ${refLv > 0 ? `<span class="refine-badge ${refLv >= 7 ? 'high' : ''}">+${refLv}</span>` : ''}
                            ${item ? item.name : 'Empty'}
                          </div>
                          ${card ? `<div class="card-tag">🃏 ${card.name} (${card.cardEffect?.summary})</div>` : ''}
                        </div>
                        ${item ? `<button class="mini-btn" data-unequip="${sl.key}">Remove</button>` : ''}
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:6px;">Backpack (${s.inventory.length} stacks)</div>
              <div class="inv-grid">
                ${
                  s.inventory.length === 0
                    ? '<div style="grid-column:1/-1;color:#7a6754;padding:12px;">Your backpack is empty!</div>'
                    : s.inventory
                        .map((entry) => {
                          const item = ITEMS[entry.itemId];
                          if (!item) return '';
                          const actLabel =
                            item.category === 'equipment'
                              ? 'Equip'
                              : item.category === 'consumable'
                                ? 'Use'
                                : item.category === 'tame'
                                  ? 'Adopt!'
                                  : null;
                          return `
                            <div class="inv-card" style="${item.category === 'card' ? 'border-color:#c084fc;background:#faf5ff;' : item.category === 'tame' ? 'border-color:#52b788;background:#f0fdf4;' : ''}">
                              <span style="font-size:24px;">${item.icon}</span>
                              <div style="flex:1;min-width:0;">
                                <div style="font-weight:800;font-size:13px;">${item.name} <span style="color:#3867d6;">x${entry.quantity}</span></div>
                                <div style="font-size:11px;color:#6c5c4c;">${item.description}</div>
                              </div>
                              ${actLabel ? `<button class="mini-btn green" data-use="${item.id}">${actLabel}</button>` : ''}
                            </div>
                          `;
                        })
                        .join('')
                }
              </div>
            </div>
          </div>
        `;
      }
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-bag-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.bagTab = b.dataset.bagTab as 'bag' | 'pets';
          this.renderWindow();
        });
      });
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-pet-set]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.heal();
          this.net.setPet(b.dataset.petSet || null);
        });
      });
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-use]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.net.useItem(b.dataset.use!);
        });
      });
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-unequip]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.net.unequip(b.dataset.unequip as EquipSlot);
        });
      });
    } else if (this.openWin === 'skills') {
      const skills = getSkillsForJob(s.job);
      const activeSkills = skills.filter((sk) => !sk.isPassive);
      const passiveSkills = skills.filter((sk) => sk.isPassive);
      this.windowHostEl.innerHTML = `
        <div class="ro-window wide">
          <div class="ro-win-head">
            <h3 class="ro-win-title">✨ Skill Tree & Passives — ${JOBS[s.job].name}</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;background:#fff8db;border:2px solid #e7c067;padding:8px 12px;border-radius:11px;">
              <span style="font-size:12px;font-weight:700;">💡 🔥 Fire→🌿 Earth · 💧 Water→🔥 Fire · ⚡ Wind→💧 Water · ✨ Holy→🌑 Shadow</span>
              <span style="font-family:'Fredoka',sans-serif;color:#b85c00;white-space:nowrap;">Skill Points: ${s.skillPoints}</span>
            </div>

            <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:6px;">⚔️ Active Job Skills (Max Lv 5)</div>
            ${activeSkills
              .map((sk) => {
                const el = ELEMENT_META[sk.element];
                const lv = s.learnedSkills[sk.id] ?? 0;
                const maxLv = sk.maxLevel ?? 5;
                const canUp = s.skillPoints >= 1 && lv < maxLv;
                const effPct = Math.round(getSkillEffectiveMultiplier(sk, Math.max(1, lv)) * 100);
                return `
                  <div class="inv-card" style="margin-bottom:8px;">
                    <span style="font-size:28px;">${sk.icon}</span>
                    <div style="flex:1;">
                      <div style="font-weight:800;font-size:14px;">
                        ${sk.name} <span class="refine-badge">Lv.${lv}/${maxLv}</span>
                        <span style="font-size:11px;color:#4f3d2b;background:#f4e8cd;padding:1px 6px;border-radius:6px;">${el.icon} ${el.label}</span>
                        <span style="color:#3867d6;font-size:12px;"> (${sk.spCost} SP · ${effPct}% Power)</span>
                      </div>
                      <div style="font-size:12px;color:#665748;">${sk.description}</div>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button class="stat-up-btn" data-skill-up="${sk.id}" ${canUp ? '' : 'disabled'}>+1 Up</button>
                      <button class="mini-btn gold" data-cast="${sk.id}">Cast</button>
                    </div>
                  </div>
                `;
              })
              .join('')}

            <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin:12px 0 6px;">🌟 Passive Mastery Skills (Always Active!)</div>
            <div class="inv-grid">
              ${passiveSkills
                .map((sk) => {
                  const lv = s.learnedSkills[sk.id] ?? 0;
                  const maxLv = sk.maxLevel ?? 5;
                  const canUp = s.skillPoints >= 1 && lv < maxLv;
                  return `
                    <div class="inv-card">
                      <span style="font-size:26px;">${sk.icon}</span>
                      <div style="flex:1;">
                        <div style="font-weight:800;font-size:13px;">${sk.name} <span class="refine-badge ${lv >= 5 ? 'high' : ''}">Lv.${lv}/${maxLv}</span></div>
                        <div style="font-size:11px;color:#665748;">${sk.description}</div>
                      </div>
                      <button class="stat-up-btn" data-skill-up="${sk.id}" ${canUp ? '' : 'disabled'}>+1</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-skill-up]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.levelUp();
          this.net.skillUp(b.dataset.skillUp!);
        });
      });
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-cast]').forEach((b) => {
        b.addEventListener('click', () => {
          this.net.castSkill(b.dataset.cast!, this.scene.getSelectedTargetUid());
        });
      });
    } else if (this.openWin === 'quests') {
      const allQuests = Object.values(QUESTS);
      this.windowHostEl.innerHTML = `
        <div class="ro-window wide">
          <div class="ro-win-head">
            <h3 class="ro-win-title">📜 Adventurer Quest Log (Main Story & Eden Bounties)</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            ${allQuests
              .map((q) => {
                const prog = s.quests[q.id];
                const locked = q.prereqQuestId && !s.quests[q.prereqQuestId]?.turnedIn;
                const status = locked
                  ? `🔒 Requires "${QUESTS[q.prereqQuestId!]?.title}"`
                  : !prog
                    ? `Available (Lv.${q.minLevel}+)`
                    : prog.turnedIn
                      ? q.repeatable
                        ? `✅ Completed ${prog.timesCompleted ?? 1}x (Repeatable!)`
                        : '✅ Completed & Claimed'
                      : prog.completed
                        ? '🌟 Ready to Turn In!'
                        : `In Progress: ${prog.progress} / ${q.objective.required} ${q.objective.targetName}`;
                return `
                  <div class="inv-card" style="margin-bottom:8px;display:block;opacity:${locked ? '0.62' : '1'};">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <span class="quest-tag ${q.category}">${q.category.toUpperCase()}</span>
                        <strong style="font-family:'Fredoka',sans-serif;font-size:14.5px;">${q.title}</strong>
                      </div>
                      <span style="font-size:11.5px;font-weight:800;color:#b85c00;">+${q.rewardExp} EXP · +${q.rewardZeny}z</span>
                    </div>
                    <div style="font-size:12px;color:#5a4a3a;margin:3px 0;">${q.description}</div>
                    <div style="font-size:12px;font-weight:800;color:${prog?.completed ? '#237032' : '#3867d6'};">${status}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } else if (this.openWin === 'worldmap') {
      const tabBar = `
        <div class="tab-bar">
          <button class="tab-btn ${this.worldTab === 'map' ? 'active' : ''}" data-world-tab="map">🗺️ World Map & Live MVPs</button>
          <button class="tab-btn ${this.worldTab === 'leaderboard' ? 'active' : ''}" data-world-tab="leaderboard">🏆 Endless Tower Leaderboard</button>
        </div>
      `;
      if (this.worldTab === 'leaderboard') {
        this.windowHostEl.innerHTML = `
          <div class="ro-window wide">
            <div class="ro-win-head">
              <h3 class="ro-win-title">🏆 Endless Tower & Hero Leaderboard</h3>
              <button class="ro-close" data-close>✕</button>
            </div>
            <div class="ro-win-body">
              ${tabBar}
              <div style="font-size:12px;color:#5a4632;font-weight:700;margin-bottom:10px;">
                Enter the golden <strong>Endless Tower</strong> portal on the West side of Tamago Prontera! Clear 10F for the <strong>🌸 Sakura Blossom Crown</strong> and 20F for the <strong>👼 Celestial Angel Halo</strong>!
              </div>
              ${
                this.leaderboard.length === 0
                  ? '<div style="padding:12px;color:#7a6754;">No climbers ranked yet — be the first!</div>'
                  : this.leaderboard
                      .map((entry, idx) => {
                        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                        return `
                          <div class="lb-row">
                            <span style="font-family:'Fredoka',sans-serif;font-size:16px;width:30px;">${medal}</span>
                            <img src="/assets/characters/${entry.job}_front.png" style="width:40px;height:40px;object-fit:contain;" />
                            <div style="flex:1;">
                              <div style="font-family:'Fredoka',sans-serif;font-size:14.5px;">${this.escapeHtml(entry.name)}</div>
                              <div style="font-size:11.5px;color:#625242;">${JOBS[entry.job].name} · Base Lv.${entry.baseLv}</div>
                            </div>
                            <span class="zone-badge safe">🏆 Best: ${entry.highestTowerFloor}F</span>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          </div>
        `;
      } else {
        this.windowHostEl.innerHTML = `
          <div class="ro-window wide">
            <div class="ro-win-head">
              <h3 class="ro-win-title">🗺️ Tamago Kingdom World Map & Live MVP Tracker</h3>
              <button class="ro-close" data-close>✕</button>
            </div>
            <div class="ro-win-body">
              ${tabBar}
              <div style="font-family:'Fredoka',sans-serif;font-size:15px;margin-bottom:8px;">🌍 Escalating Progression Ladder (7 Zones)</div>
              <div class="world-map-grid">
                ${MAP_ORDER.map((mid) => {
                  const m = MAPS[mid];
                  const discovered = s.discoveredMaps.includes(mid);
                  const isHere = s.mapId === mid;
                  const mobNames = m.monsterSpawns.map((ms) => `${MONSTERS[ms.defId].name} (Lv.${MONSTERS[ms.defId].level})`).join(', ');
                  return `
                    <div class="map-node-card ${isHere ? 'current' : ''} ${discovered ? '' : 'locked'}">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-family:'Fredoka',sans-serif;font-size:14px;">${m.id === 'endless_tower' ? '🏆' : m.tier === 0 ? '🏰' : `T${m.tier}`} ${m.name.split(' (')[0]}</strong>
                        <span class="zone-badge ${m.safeZone ? 'safe' : 'combat'}">${m.recommendedLv}</span>
                      </div>
                      <div style="font-size:11.5px;color:#5e4d3e;margin:4px 0;">${m.subtitle}</div>
                      <div style="font-size:11px;color:#3f553c;font-weight:700;">${mobNames || (m.id === 'endless_tower' ? '20-Floor Co-op Boss Rush Arena' : 'Safe Town · 5 NPCs')}</div>
                      <div style="margin-top:6px;font-size:11px;font-weight:800;color:${isHere ? '#244594' : discovered ? '#2b8a3e' : '#868e96'};">
                        ${isHere ? '📍 You are here' : discovered ? '✓ Discovered (Kafra Warp Unlocked)' : '🔒 Walk through portal to discover'}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>

              <div style="font-family:'Fredoka',sans-serif;font-size:15px;margin-bottom:8px;">👑 Live MVP & Mini-Boss Status</div>
              ${
                this.bossStatuses.length === 0
                  ? '<div style="font-size:12px;color:#6c5c4c;">Loading boss status...</div>'
                  : this.bossStatuses
                      .map(
                        (b) => `
                    <div class="boss-row">
                      <div style="display:flex;align-items:center;gap:10px;">
                        <img src="/assets/monsters/mob_${b.defId}.png" style="width:42px;height:42px;object-fit:contain;" />
                        <div>
                          <div style="font-family:'Fredoka',sans-serif;font-size:14px;">${b.isMvp ? '👑 ' : '⭐ '}${b.name} (Lv.${b.level})</div>
                          <div style="font-size:11.5px;color:#645444;">Location: <strong>${b.mapName}</strong></div>
                        </div>
                      </div>
                      <span class="${b.alive ? 'status-alive' : 'status-dead'}">
                        ${b.alive ? '● ALIVE NOW' : `⏳ Respawns in ${b.respawnInSec}s`}
                      </span>
                    </div>
                  `,
                      )
                      .join('')
              }
            </div>
          </div>
        `;
      }
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-world-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.worldTab = b.dataset.worldTab as 'map' | 'leaderboard';
          if (this.worldTab === 'leaderboard') this.net.requestLeaderboard();
          this.renderWindow();
        });
      });
    } else if (this.openWin === 'npc' && this.activeNpc) {
      this.renderNpcModal(this.activeNpc, s);
    }

    this.windowHostEl.querySelector('[data-close]')?.addEventListener('click', () => {
      sound.click();
      this.openWin = 'none';
      this.renderWindow();
      this.renderBasicHud();
    });
  }

  private renderNpcModal(npc: NpcDef, s: PlayerState): void {
    let bodyHtml = '';

    if (npc.role === 'kafra') {
      const warpTargets = MAP_ORDER.filter((id) => id !== 'tamago_town');
      bodyHtml = `
        <div class="npc-action-grid" style="margin-bottom:12px;">
          <button class="npc-card-btn" data-npc="kafra_heal">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#237032;">💚 Free Full HP & SP Restore</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Instantly refresh your chick back to 100%!</div>
          </button>
          <button class="npc-card-btn" data-npc="kafra_save">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#3867d6;">📍 Set Save Point Here</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Butterfly Wings & Respawn bring you to Prontera.</div>
          </button>
        </div>
        <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:7px;">✨ Kafra Warp Service (Discover maps on foot to unlock!)</div>
        <div class="npc-action-grid">
          ${warpTargets
            .map((mid) => {
              const m = MAPS[mid];
              const unlocked = s.discoveredMaps.includes(mid);
              const canPay = s.zeny >= m.warpCost;
              return `
                <button class="npc-card-btn" data-warp="${mid}" ${unlocked && canPay ? '' : 'disabled'} style="opacity:${unlocked ? '1' : '0.6'};">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-family:'Fredoka',sans-serif;font-size:14px;">${unlocked ? '🌀' : '🔒'} ${m.name.split(' (')[0]}</span>
                    <span style="font-size:11px;font-weight:800;color:#b85c00;">${m.warpCost === 0 ? 'FREE' : `${m.warpCost}z`}</span>
                  </div>
                  <div style="font-size:11.5px;color:#625343;margin-top:2px;">${m.recommendedLv} · ${unlocked ? 'Click to Warp' : 'Walk through portal to unlock'}</div>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (npc.role === 'jobmaster') {
      const targetJobs = JOB_ORDER.filter((j) => j !== 'novice');
      bodyHtml = `
        <div style="font-size:12.5px;font-weight:700;margin-bottom:10px;background:#fff8db;border:2px solid #e7c067;border-radius:10px;padding:8px 11px;color:#5a4632;">
          🐣 <strong>Current: ${JOBS[s.job].name} (Base Lv.${s.baseLv})</strong> — Choose a Job below at the required level, complete its unique Trial Quest, then return here to promote!
        </div>
        <div class="job-trial-grid">
          ${targetJobs
            .map((jid) => {
              const j = JOBS[jid];
              const trial = getJobTrialQuest(jid)!;
              const prog = s.quests[trial.id];
              const isCur = s.job === jid;
              const lvMet = s.baseLv >= trial.minLevel;

              let cardCls = '';
              let btnHtml = '';
              if (isCur) {
                cardCls = 'current';
                btnHtml = `<span style="font-size:11.5px;font-weight:800;color:#b85c00;">★ Current Job</span>`;
              } else if (prog?.turnedIn) {
                btnHtml = `<button class="mini-btn" data-change-job="${jid}">🔄 Switch (Trial Done)</button>`;
              } else if (prog?.completed) {
                cardCls = 'ready';
                btnHtml = `<button class="mini-btn green" data-q-turnin="${trial.id}">👑 Complete & Promote!</button>`;
              } else if (prog) {
                cardCls = 'active';
                btnHtml = `<span style="font-size:11.5px;font-weight:800;color:#6d28d9;">⏳ Trial: ${prog.progress} / ${trial.objective.required}</span>`;
              } else if (!lvMet) {
                btnHtml = `<button class="mini-btn" disabled>🔒 Requires Base Lv.${trial.minLevel}</button>`;
              } else {
                btnHtml = `<button class="mini-btn gold" data-q-accept="${trial.id}">📜 Start Job Trial</button>`;
              }

              const objVerb =
                trial.objective.type === 'kill'
                  ? 'Defeat'
                  : trial.objective.type === 'collect'
                    ? 'Collect'
                    : 'Discover';

              return `
                <div class="job-trial-card ${cardCls}" style="opacity:${lvMet || prog || isCur ? '1' : '0.72'};">
                  <img src="/assets/characters/${jid}_front.png" alt="${j.name}" />
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                      <strong style="font-family:'Fredoka',sans-serif;font-size:14px;color:${j.accentColor};">${j.name}</strong>
                      <span class="zone-badge ${lvMet ? 'safe' : 'combat'}">Lv.${trial.minLevel}+</span>
                    </div>
                    <div style="font-size:11px;font-weight:800;color:#4f3d2b;margin:2px 0;">
                      ${trial.title}
                    </div>
                    <div style="font-size:11px;color:#665544;margin-bottom:6px;">
                      Trial: <strong>${objVerb} ${trial.objective.required > 1 ? `${trial.objective.required}x ` : ''}${trial.objective.targetName}</strong>
                    </div>
                    <div>${btnHtml}</div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (npc.role === 'shop') {
      const junkCount = s.inventory
        .filter((e) => ITEMS[e.itemId]?.category === 'etc')
        .reduce((acc, e) => acc + e.quantity, 0);
      bodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span style="font-family:'Fredoka',sans-serif;font-size:15px;">Your Zeny: 🪙 ${s.zeny.toLocaleString()}z</span>
          <button class="mini-btn gold" data-sell-junk>💰 Sell All Etc Loot (${junkCount})</button>
        </div>
        <div class="shop-list">
          ${SHOP_STOCK.map((itemId) => {
            const item = ITEMS[itemId];
            if (!item) return '';
            const affordable = s.zeny >= item.price;
            return `
              <div class="inv-card">
                <span style="font-size:24px;">${item.icon}</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:13px;">${item.name}</div>
                  <div style="font-size:11px;color:#685747;">${item.description}</div>
                </div>
                <button class="mini-btn ${affordable ? 'green' : ''}" data-buy="${item.id}" ${affordable ? '' : 'disabled'}>
                  ${item.price}z
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (npc.role === 'blacksmith') {
      const tabHeader = `
        <div class="tab-bar">
          <button class="tab-btn ${this.blacksmithTab === 'refine' ? 'active' : ''}" data-bs-tab="refine">⚒️ Refine (+1..+10)</button>
          <button class="tab-btn ${this.blacksmithTab === 'craft' ? 'active' : ''}" data-bs-tab="craft">🔥 Craft Epic Gear</button>
          <button class="tab-btn ${this.blacksmithTab === 'cards' ? 'active' : ''}" data-bs-tab="cards">🃏 Slot Monster Cards</button>
          <span style="margin-left:auto;font-family:'Fredoka',sans-serif;font-size:14px;align-self:center;">🪙 ${s.zeny.toLocaleString()}z</span>
        </div>
      `;

      if (this.blacksmithTab === 'refine') {
        const slots: { key: EquipSlot; label: string }[] = [
          { key: 'weapon', label: 'Weapon' },
          { key: 'armor', label: 'Armor' },
          { key: 'headgear', label: 'Headgear' },
          { key: 'accessory', label: 'Accessory' },
        ];
        bodyHtml = `
          ${tabHeader}
          <div style="font-size:12px;color:#5a4632;margin-bottom:10px;font-weight:700;">
            ✨ Safe +1 to +4 (100% success!). +5 to +10 boosts power dramatically — failed attempts drop -1 refine level and NEVER destroy your gear!
          </div>
          <div class="inv-grid">
            ${slots
              .map((sl) => {
                const eqId = s.equipment[sl.key];
                const item = eqId ? ITEMS[eqId] : null;
                const lv = s.equipmentRefines?.[sl.key] ?? 0;
                const { oreId, zeny } = getRefineCost(sl.key, lv);
                const ore = ITEMS[oreId];
                const ownedOre = s.inventory.find((i) => i.itemId === oreId)?.quantity ?? 0;
                const ratePct = Math.round(getRefineSuccessRate(lv) * 100);
                const canRefine = Boolean(item && lv < 10 && ownedOre >= 1 && s.zeny >= zeny);
                return `
                  <div class="inv-card" style="display:block;">
                    <div style="display:flex;align-items:center;gap:9px;margin-bottom:6px;">
                      <span style="font-size:26px;">${item ? item.icon : '▫️'}</span>
                      <div style="flex:1;">
                        <div style="font-size:10.5px;color:#786552;font-weight:800;">${sl.label}</div>
                        <div style="font-weight:800;font-size:13.5px;">
                          ${lv > 0 ? `<span class="refine-badge ${lv >= 7 ? 'high' : ''}">+${lv}</span>` : ''}
                          ${item ? item.name : 'Nothing Equipped'}
                        </div>
                      </div>
                    </div>
                    ${
                      item && lv < 10
                        ? `
                      <div style="font-size:11.5px;color:#5e4d3e;margin-bottom:6px;">
                        Cost: <strong>1x ${ore?.icon} ${ore?.name}</strong> (own ${ownedOre}) · <strong>${zeny}z</strong><br/>
                        Success to +${lv + 1}: <strong style="color:${ratePct === 100 ? '#2b8a3e' : '#d9480f'};">${ratePct}%</strong>
                      </div>
                      <button class="mini-btn ${canRefine ? 'gold' : ''}" style="width:100%;" data-refine="${sl.key}" ${canRefine ? '' : 'disabled'}>
                        ⚒️ Refine to +${lv + 1}
                      </button>
                    `
                        : `<div style="font-size:11.5px;color:#868e96;font-weight:700;">${item ? '🌟 MAX +10 REACHED!' : 'Equip gear to refine'}</div>`
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
      } else if (this.blacksmithTab === 'craft') {
        bodyHtml = `
          ${tabHeader}
          <div class="inv-grid">
            ${CRAFT_RECIPES.map((rec) => {
              const res = ITEMS[rec.resultItemId];
              const canCraft =
                s.zeny >= rec.zenyCost &&
                rec.ingredients.every(
                  (ing) => (s.inventory.find((i) => i.itemId === ing.itemId)?.quantity ?? 0) >= ing.quantity,
                );
              return `
                <div class="inv-card" style="display:block;">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;">
                    <span style="font-size:26px;">${res?.icon}</span>
                    <div>
                      <div style="font-weight:800;font-size:13.5px;">[T${rec.tier}] ${res?.name}</div>
                      <div style="font-size:11px;color:#6c5c4c;">${res?.description}</div>
                    </div>
                  </div>
                  <div style="font-size:11px;color:#4f3d2b;margin-bottom:7px;">
                    ${rec.ingredients
                      .map((ing) => {
                        const own = s.inventory.find((i) => i.itemId === ing.itemId)?.quantity ?? 0;
                        const ok = own >= ing.quantity;
                        return `<span style="color:${ok ? '#2b8a3e' : '#c92a2a'};font-weight:800;">${ITEMS[ing.itemId]?.icon}${ITEMS[ing.itemId]?.name} ${own}/${ing.quantity}</span>`;
                      })
                      .join(' · ')}
                    &nbsp;· <strong>${rec.zenyCost}z</strong>
                  </div>
                  <button class="mini-btn ${canCraft ? 'green' : ''}" style="width:100%;" data-craft="${rec.id}" ${canCraft ? '' : 'disabled'}>
                    🔥 Forge ${res?.name}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else {
        const ownedCards = s.inventory.filter((e) => ITEMS[e.itemId]?.category === 'card' && e.quantity > 0);
        const slots: EquipSlot[] = ['weapon', 'armor', 'headgear', 'accessory'];
        bodyHtml = `
          ${tabHeader}
          <div style="font-size:12px;color:#5a4632;margin-bottom:10px;font-weight:700;">
            🃏 Hunt monsters & MVPs for rare Monster Cards, then slot them into any equipped gear piece!
          </div>
          ${
            ownedCards.length === 0
              ? '<div style="padding:18px;text-align:center;color:#7a6754;background:#fff;border:2px dashed #d9c39b;border-radius:12px;">No Monster Cards in your backpack yet! Defeat Porings, Lunatics, Crystal Golems, or MVPs to find rare Cards!</div>'
              : ownedCards
                  .map((entry) => {
                    const card = ITEMS[entry.itemId];
                    return `
                      <div class="inv-card" style="margin-bottom:8px;display:block;border-color:#c084fc;background:#faf5ff;">
                        <div style="font-weight:800;font-size:14px;color:#581c87;">🃏 ${card.name} (x${entry.quantity})</div>
                        <div style="font-size:12px;color:#6b21a8;margin:3px 0 8px;">Effect: <strong>${card.cardEffect?.summary}</strong></div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          ${slots
                            .map((sl) => {
                              const hasEq = Boolean(s.equipment[sl]);
                              return `<button class="mini-btn gold" data-slot-card="${card.id}" data-target-slot="${sl}" ${hasEq ? '' : 'disabled'}>Slot into ${sl.toUpperCase()}</button>`;
                            })
                            .join('')}
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        `;
      }
    } else if (npc.role === 'quest') {
      const quests = Object.values(QUESTS).filter(
        (q) =>
          (q.giverNpcId === npc.id || q.turnInNpcId === npc.id) &&
          (this.questNpcTab === 'main' ? q.category === 'main' : q.category !== 'main'),
      );
      bodyHtml = `
        <div class="tab-bar">
          <button class="tab-btn ${this.questNpcTab === 'main' ? 'active' : ''}" data-q-tab="main">⭐ Main Story (8 Chapters)</button>
          <button class="tab-btn ${this.questNpcTab === 'bounty' ? 'active' : ''}" data-q-tab="bounty">🎯 Repeatable Bounties & Supplies</button>
        </div>
        ${quests.map((q) => this.renderQuestCardHtml(q, s)).join('')}
      `;
    } else if (npc.role === 'scout') {
      const localQuests = Object.values(QUESTS).filter((q) => q.giverNpcId === npc.id || q.turnInNpcId === npc.id);
      bodyHtml = `
        <div style="display:flex;gap:10px;margin-bottom:12px;">
          <button class="mini-btn green" data-npc="kafra_heal">💚 Free Outpost HP/SP Rest</button>
          <span style="margin-left:auto;font-family:'Fredoka',sans-serif;font-size:14px;">🪙 ${s.zeny.toLocaleString()}z</span>
        </div>
        ${
          localQuests.length > 0
            ? `<div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:6px;">📜 Local Zone Quests</div>
               ${localQuests.map((q) => this.renderQuestCardHtml(q, s)).join('')}`
            : ''
        }
        <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin:10px 0 6px;">🧪 Emergency Field Supplies</div>
        <div class="shop-list">
          ${SCOUT_SHOP_STOCK.map((itemId) => {
            const item = ITEMS[itemId];
            if (!item) return '';
            const affordable = s.zeny >= item.price;
            return `
              <div class="inv-card">
                <span style="font-size:22px;">${item.icon}</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:12.5px;">${item.name}</div>
                  <div style="font-size:10.5px;color:#685747;">${item.description}</div>
                </div>
                <button class="mini-btn ${affordable ? 'green' : ''}" data-scout-buy="${item.id}" ${affordable ? '' : 'disabled'}>
                  ${item.price}z
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    this.windowHostEl.innerHTML = `
      <div class="ro-window wide">
        <div class="ro-win-head">
          <h3 class="ro-win-title">💬 ${npc.name} &lt;${npc.title}&gt;</h3>
          <button class="ro-close" data-close>✕</button>
        </div>
        <div class="ro-win-body">
          <div class="npc-header-row">
            <img class="npc-portrait" src="/assets/npcs/${npc.spriteKey}.png" alt="${npc.name}" />
            <div class="npc-speech">“${npc.greeting}”</div>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    // Wire all NPC action listeners
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-npc]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.heal();
        this.net.npcAction({ action: b.dataset.npc as 'kafra_heal' | 'kafra_save' });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-warp]').forEach((b) => {
      b.addEventListener('click', () => {
        this.openWin = 'none';
        this.renderWindow();
        this.net.npcAction({ action: 'kafra_warp', targetMapId: b.dataset.warp as MapId });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-change-job]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.levelUp();
        this.net.npcAction({ action: 'job_change', jobId: b.dataset.changeJob as JobId });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.coin();
        this.net.npcAction({ action: 'shop_buy', itemId: b.dataset.buy!, quantity: 1 });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-scout-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.coin();
        this.net.npcAction({ action: 'scout_buy', itemId: b.dataset.scoutBuy!, quantity: 1 });
      });
    });
    this.windowHostEl.querySelector('[data-sell-junk]')?.addEventListener('click', () => {
      sound.coin();
      this.net.npcAction({ action: 'shop_sell_junk' });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-bs-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        this.blacksmithTab = b.dataset.bsTab as BlacksmithTab;
        this.renderWindow();
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-q-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        this.questNpcTab = b.dataset.qTab as 'main' | 'bounty';
        this.renderWindow();
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-refine]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        this.net.npcAction({ action: 'blacksmith_refine', slot: b.dataset.refine as EquipSlot });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-craft]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.levelUp();
        this.net.npcAction({ action: 'blacksmith_craft', recipeId: b.dataset.craft! });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-slot-card]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.heal();
        this.net.npcAction({
          action: 'blacksmith_slot_card',
          cardItemId: b.dataset.slotCard!,
          slot: b.dataset.targetSlot as EquipSlot,
        });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-q-accept]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        this.net.npcAction({ action: 'quest_accept', questId: b.dataset.qAccept! });
      });
    });
    this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-q-turnin]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.levelUp();
        this.net.npcAction({ action: 'quest_turnin', questId: b.dataset.qTurnin! });
      });
    });
  }

  private renderQuestCardHtml(q: (typeof QUESTS)[string], s: PlayerState): string {
    const prog = s.quests[q.id];
    const locked = Boolean(q.prereqQuestId && !s.quests[q.prereqQuestId]?.turnedIn);

    let actionBtn = `<button class="mini-btn gold" data-q-accept="${q.id}">Accept</button>`;
    if (locked) {
      actionBtn = `<span style="font-size:11px;font-weight:800;color:#868e96;">🔒 Locked</span>`;
    } else if (prog?.turnedIn) {
      actionBtn = q.repeatable
        ? `<button class="mini-btn gold" data-q-accept="${q.id}">Repeat (${prog.timesCompleted ?? 1}x)</button>`
        : `<span style="font-size:12px;font-weight:800;color:#237032;">✅ Done</span>`;
    } else if (prog?.completed) {
      actionBtn = `<button class="mini-btn green" data-q-turnin="${q.id}">🎁 Claim!</button>`;
    } else if (prog) {
      actionBtn = `<span style="font-size:12px;font-weight:800;color:#3867d6;">${prog.progress}/${q.objective.required}</span>`;
    }

    return `
      <div class="inv-card" style="margin-bottom:8px;opacity:${locked ? '0.62' : '1'};">
        <div style="flex:1;">
          <div style="font-family:'Fredoka',sans-serif;font-size:14.5px;">
            <span class="quest-tag ${q.category}">${q.category.toUpperCase()}</span>${q.title}
          </div>
          <div style="font-size:12px;color:#5e4d3e;">${q.description}</div>
          <div style="font-size:11px;font-weight:800;color:#b85c00;margin-top:3px;">
            +${q.rewardExp} Base · +${q.rewardJobExp} Job · +${q.rewardZeny}z${
              q.rewardItems ? ' · ' + q.rewardItems.map((r) => `${r.quantity}x ${ITEMS[r.itemId]?.name}`).join(', ') : ''
            }
          </div>
        </div>
        <div>${actionBtn}</div>
      </div>
    `;
  }

  private startMinimapLoop(): void {
    const draw = () => {
      if (this.loggedIn) {
        const state = this.scene.getMinimapState();
        const map = MAPS[state.mapId];
        this.minimapTitleEl.textContent = map.name.split(' (')[0];
        this.minimapBadgeEl.textContent = map.safeZone ? 'SAFE' : map.recommendedLv;
        this.minimapBadgeEl.className = `zone-badge ${map.safeZone ? 'safe' : 'combat'}`;

        const ctx = this.minimapCanvas.getContext('2d');
        if (ctx) {
          const cw = this.minimapCanvas.width;
          const ch = this.minimapCanvas.height;
          ctx.clearRect(0, 0, cw, ch);

          const bgMap: Record<string, string> = {
            town: '#86ce72',
            meadow: '#7ac962',
            sakura: '#96d48a',
            cavern: '#273454',
            desert: '#e8bc6d',
            citadel: '#2d2342',
            tower: '#c7ddfa',
          };
          ctx.fillStyle = bgMap[map.theme] ?? '#7ac962';
          ctx.fillRect(0, 0, cw, ch);

          const sx = cw / map.width;
          const sy = ch / map.height;

          if (map.theme === 'town') {
            ctx.fillStyle = '#efe0be';
            ctx.fillRect(725 * sx, 110 * sy, 150 * sx, 990 * sy);
            ctx.fillRect(180 * sx, 575 * sy, 1310 * sx, 150 * sy);
            ctx.beginPath();
            ctx.arc(800 * sx, 650 * sy, 315 * sx, 0, Math.PI * 2);
            ctx.fill();
          } else if (map.theme === 'sakura') {
            ctx.fillStyle = '#f2d9e6';
            ctx.beginPath();
            ctx.arc(800 * sx, 480 * sy, 260 * sx, 0, Math.PI * 2);
            ctx.fill();
          } else if (map.theme === 'cavern') {
            ctx.fillStyle = 'rgba(103, 232, 249, 0.35)';
            ctx.beginPath();
            ctx.arc(850 * sx, 560 * sy, 220 * sx, 0, Math.PI * 2);
            ctx.fill();
          } else if (map.theme === 'desert') {
            ctx.fillStyle = '#48cae4';
            ctx.beginPath();
            ctx.ellipse(565 * sx, 955 * sy, 150 * sx, 90 * sy, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (map.theme === 'citadel') {
            ctx.fillStyle = '#7f1d3a';
            ctx.fillRect(790 * sx, 360 * sy, 120 * sx, 810 * sy);
          }

          for (const p of map.portals) {
            ctx.fillStyle = '#00b4d8';
            ctx.beginPath();
            ctx.arc(p.x * sx, p.y * sy, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          for (const npc of getNpcsOnMap(map.id)) {
            ctx.fillStyle = '#3a86ff';
            ctx.fillRect(npc.x * sx - 3, npc.y * sy - 3, 6, 6);
          }

          for (const m of state.monsters) {
            ctx.fillStyle = m.isMvp ? '#ffd700' : m.isMiniBoss ? '#38bdf8' : '#ff4d6d';
            ctx.beginPath();
            ctx.arc(m.x * sx, m.y * sy, m.isMvp ? 5.2 : m.isMiniBoss ? 4.2 : 2.5, 0, Math.PI * 2);
            ctx.fill();
          }

          for (const pl of state.players) {
            if (this.self && pl.id === this.self.id) continue;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(pl.x * sx, pl.y * sy, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }

          if (state.self) {
            ctx.fillStyle = '#ffbe0b';
            ctx.strokeStyle = '#222';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(state.self.x * sx, state.self.y * sy, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
