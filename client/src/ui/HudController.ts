import {
  getNpcsOnMap,
  getSkillsForJob,
  getStatUpgradeCost,
  ITEMS,
  JOB_ORDER,
  JOBS,
  MAPS,
  QUESTS,
  SHOP_STOCK,
  SKILLS,
  type ChatMessage,
  type Direction,
  type JobId,
  type MapId,
  type MonsterInstance,
  type NpcDef,
  type PlayerState,
  type StatKey,
} from '@tamago/shared';
import type { GameNetwork } from '../network';
import type { WorldScene } from '../game/WorldScene';
import { sound } from '../sound';

type OpenWindow = 'none' | 'status' | 'inventory' | 'skills' | 'quests' | 'npc';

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
  private messages: ChatMessage[] = [];
  private openWin: OpenWindow = 'none';
  private activeNpc: NpcDef | null = null;

  // Login screen state
  private loggedIn = false;
  private selectedStarterJob: JobId = 'novice';
  private previewDir: Direction = 'front';
  private enteredName = '';

  // Persistent DOM containers so chat/minimap don't flicker
  private loginEl: HTMLElement;
  private hudWrap: HTMLElement;
  private basicEl: HTMLElement;
  private targetEl: HTMLElement;
  private minimapTitleEl: HTMLElement;
  private minimapBadgeEl: HTMLElement;
  private minimapCanvas: HTMLCanvasElement;
  private questTrackerEl: HTMLElement;
  private chatLogEl: HTMLElement;
  private chatInputEl: HTMLInputElement;
  private hotbarEl: HTMLElement;
  private windowHostEl: HTMLElement;
  private respawnHostEl: HTMLElement;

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

    this.targetEl = document.createElement('div');

    // Top-right column: Minimap + Quest Tracker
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
    this.minimapCanvas.height = 138;
    mapBox.append(mapHead, this.minimapCanvas);

    this.questTrackerEl = document.createElement('div');
    this.questTrackerEl.className = 'quest-tracker';
    topRight.append(mapBox, this.questTrackerEl);

    // Bottom-left Chat
    const chatBox = document.createElement('div');
    chatBox.className = 'chat-box';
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
    hint.textContent = 'Click or WASD: Move  •  Click Monster: Attack  •  Keys 1-9: Skills/Items  •  Space: Pick Loot  •  X: Sit';
    hotbarWrap.append(this.hotbarEl, hint);

    this.windowHostEl = document.createElement('div');
    this.respawnHostEl = document.createElement('div');

    this.hudWrap.append(this.basicEl, this.targetEl, topRight, chatBox, hotbarWrap, this.windowHostEl, this.respawnHostEl);
    this.root.append(this.loginEl, this.hudWrap);

    this.renderLoginScreen();
    this.bindGlobalHotkeys();
    this.startMinimapLoop();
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
      if (lower === 'c') {
        this.toggleWindow('status');
      } else if (lower === 'i' || lower === 'e') {
        this.toggleWindow('inventory');
      } else if (lower === 'k') {
        this.toggleWindow('skills');
      } else if (lower === 'q') {
        this.toggleWindow('quests');
      } else if (lower === 'x' || e.key === 'Insert') {
        sound.click();
        this.net.toggleSit();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.scene.pickupNearestLoot();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        this.activateHotbarSlot(idx);
      }
    });
  }

  private activateHotbarSlot(index: number): void {
    if (!this.self) return;
    const entry = this.self.hotbar[index];
    if (!entry) return;
    if (entry.startsWith('skill:')) {
      const skillId = entry.slice(6);
      this.net.castSkill(skillId, this.scene.getSelectedTargetUid());
    } else if (entry.startsWith('item:')) {
      const itemId = entry.slice(5);
      sound.click();
      this.net.useItem(itemId);
    }
  }

  private renderLoginScreen(): void {
    const job = JOBS[this.selectedStarterJob];
    const skills = getSkillsForJob(this.selectedStarterJob);

    this.loginEl.innerHTML = `
      <div class="login-overlay">
        <div class="login-card">
          <div class="login-banner">
            <div class="login-badge">✨ RAGNAROK-INSPIRED CUTE 2D MMORPG ✨</div>
            <h1 class="login-title">Tamago Kingdom Online</h1>
            <p class="login-subtitle">Choose your cute Tamago chick class, battle Porings & King Eggy [MVP], and adventure with friends!</p>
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
              <div style="font-size:11.5px;font-weight:800;color:#4a351d;margin-bottom:6px;">${job.title}</div>
              <div class="preview-job-desc">
                <div>${job.description}</div>
                <div style="margin-top:6px;font-weight:800;color:#1e4a2b;">
                  Skills: ${skills.map((s) => `${s.icon} ${s.name}`).join(' · ')}
                </div>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="font-family:'Fredoka',sans-serif;font-size:15px;margin-bottom:8px;color:#4a331d;">
                  Select Starter Class (you can also Job Change anytime at Elder Cluck!):
                </div>
                <div class="job-picker-grid">
                  ${JOB_ORDER.map(
                    (jid) => `
                    <button type="button" class="job-tile ${jid === this.selectedStarterJob ? 'selected' : ''}" data-job="${jid}">
                      <img src="/assets/characters/${jid}_front.png" alt="${JOBS[jid].name}" />
                      <div class="job-tile-label">${JOBS[jid].name}</div>
                    </button>
                  `,
                  ).join('')}
                </div>
              </div>

              <div>
                <form id="login-form" class="login-form-row">
                  <input id="char-name-input" class="ro-input" type="text" maxlength="18" placeholder="Enter your Chick Adventurer Name..." value="${this.escapeHtml(this.enteredName)}" required />
                  <button type="submit" class="ro-btn-primary">Enter Kingdom ▶</button>
                </form>
                <div class="login-tip">
                  💾 Tip: Progress saves automatically by name! Open a 2nd browser tab with another name to test live multiplayer!
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const nameInput = this.loginEl.querySelector<HTMLInputElement>('#char-name-input');
    nameInput?.addEventListener('input', () => {
      this.enteredName = nameInput.value;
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
      sound.levelUp();
      this.enteredName = val;
      this.net.join(val, this.selectedStarterJob);
    });
  }

  public onEnteredWorld(self: PlayerState): void {
    this.loggedIn = true;
    this.loginEl.style.display = 'none';
    this.hudWrap.style.display = 'block';
    this.updateSelf(self);
  }

  public updateSelf(self: PlayerState): void {
    this.self = self;
    this.renderBasicHud();
    this.renderHotbar();
    this.renderQuestTracker();
    this.renderRespawn();
    if (this.openWin !== 'none') {
      this.renderWindow();
    }
  }

  public setTargetMonster(m: MonsterInstance | null): void {
    this.targetMonster = m;
    if (!m) {
      this.targetEl.innerHTML = '';
      return;
    }
    const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
    this.targetEl.innerHTML = `
      <div class="target-bar ${m.isMvp ? 'mvp' : ''}">
        <img src="/assets/monsters/mob_${m.defId}.png" alt="${m.name}" />
        <div style="flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong style="font-family:'Fredoka',sans-serif;font-size:15px;color:${m.isMvp ? '#ffe066' : '#fff'}">${
              m.isMvp ? '👑 ' : ''
            }${m.name}</strong>
            <span style="font-size:11.5px;color:#ffd6e0;font-weight:800;">Lv.${m.level}</span>
          </div>
          <div class="bar-track" style="height:14px;">
            <div class="bar-fill hp low" style="width:${pct}%;background:${
              m.isMvp ? 'linear-gradient(90deg,#f59f00,#ffe066)' : 'linear-gradient(90deg,#e63946,#ff758f)'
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
    this.renderWindow();
    this.renderBasicHud();
  }

  private toggleWindow(win: OpenWindow): void {
    sound.click();
    this.openWin = this.openWin === win ? 'none' : win;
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

    this.basicEl.innerHTML = `
      <div class="hud-basic-top">
        <div class="hud-avatar">
          <img src="/assets/characters/${s.job}_front.png" alt="${job.name}" />
        </div>
        <div class="hud-name-block">
          <div class="hud-char-name">${this.escapeHtml(s.name)} ${s.sitting ? '<span style="font-size:11px;color:#3867d6;">(Sitting)</span>' : ''}</div>
          <div class="hud-job-row">
            <span style="color:${job.accentColor};">${job.name}</span>
            <span class="hud-zeny">🪙 ${s.zeny.toLocaleString()}z</span>
          </div>
          <div style="font-size:11px;font-weight:800;color:#5a4632;margin-top:2px;">
            Base Lv.${s.baseLv} &nbsp;·&nbsp; Job Lv.${s.jobLv}
          </div>
        </div>
      </div>

      <div class="bar-row">
        <div class="bar-label">HP</div>
        <div class="bar-track">
          <div class="bar-fill hp ${hpPct < 30 ? 'low' : ''}" style="width:${hpPct}%"></div>
          <div class="bar-val">${s.hp} / ${s.derived.maxHp}</div>
        </div>
      </div>
      <div class="bar-row">
        <div class="bar-label">SP</div>
        <div class="bar-track">
          <div class="bar-fill sp" style="width:${spPct}%"></div>
          <div class="bar-val">${s.sp} / ${s.derived.maxSp}</div>
        </div>
      </div>
      <div class="bar-row" style="margin-bottom:3px;">
        <div class="bar-label" style="font-size:10px;">Base</div>
        <div class="bar-track thin">
          <div class="bar-fill bexp" style="width:${bexpPct}%"></div>
        </div>
        <div style="font-size:10px;font-weight:800;width:34px;text-align:right;">${Math.floor(bexpPct)}%</div>
      </div>
      <div class="bar-row" style="margin-bottom:0;">
        <div class="bar-label" style="font-size:10px;">Job</div>
        <div class="bar-track thin">
          <div class="bar-fill jexp" style="width:${jexpPct}%"></div>
        </div>
        <div style="font-size:10px;font-weight:800;width:34px;text-align:right;">${Math.floor(jexpPct)}%</div>
      </div>

      <div class="hud-menu-row">
        <button class="hud-pill-btn ${this.openWin === 'status' ? 'active' : ''}" data-win="status">
          Stats${hasStatPts ? '<span class="pill-dot"></span>' : ''}
        </button>
        <button class="hud-pill-btn ${this.openWin === 'inventory' ? 'active' : ''}" data-win="inventory">Bag</button>
        <button class="hud-pill-btn ${this.openWin === 'skills' ? 'active' : ''}" data-win="skills">Skills</button>
        <button class="hud-pill-btn ${this.openWin === 'quests' ? 'active' : ''}" data-win="quests">Quests</button>
        <button class="hud-pill-btn" data-act="sit">${s.sitting ? 'Stand' : 'Sit'}</button>
        <button class="hud-pill-btn" data-act="mute">${sound.muted ? '🔇' : '🔊'}</button>
      </div>
    `;

    this.basicEl.querySelectorAll<HTMLButtonElement>('[data-win]').forEach((b) => {
      b.addEventListener('click', () => this.toggleWindow(b.dataset.win as OpenWindow));
    });
    this.basicEl.querySelector('[data-act="sit"]')?.addEventListener('click', () => {
      sound.click();
      this.net.toggleSit();
    });
    this.basicEl.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      sound.muted = !sound.muted;
      this.renderBasicHud();
    });
  }

  private renderHotbar(): void {
    const s = this.self;
    if (!s) return;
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
            title = `${sk.name} (SP ${sk.spCost}) — ${sk.description}`;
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
      btn.addEventListener('click', () => this.activateHotbarSlot(Number(btn.dataset.slot)));
    });
  }

  private renderQuestTracker(): void {
    const s = this.self;
    if (!s) return;
    const active = Object.values(s.quests).filter((q) => !q.turnedIn);
    if (active.length === 0) {
      this.questTrackerEl.innerHTML = `
        <h4>📜 Quest Guide</h4>
        <div class="qt-item">Talk to <strong>Captain Yolk</strong> in Tamago Prontera for bounty quests, or walk East to <strong>Sunny Meadow</strong>!</div>
      `;
      return;
    }
    this.questTrackerEl.innerHTML = `
      <h4>📜 Active Quests</h4>
      ${active
        .map((qp) => {
          const def = QUESTS[qp.questId];
          if (!def) return '';
          return `
            <div class="qt-item">
              <div><strong>${def.title}</strong></div>
              <div class="${qp.completed ? 'qt-done' : ''}">
                ${
                  qp.completed
                    ? '✅ Ready! Turn in to Captain Yolk'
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
    if (!this.self || this.self.hp > 0) {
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
                <div class="stat-row"><span>Attack Speed</span><span>${(1000 / d.attackCooldownMs).toFixed(2)}/s</span></div>
              </div>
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
    } else if (this.openWin === 'inventory') {
      const slots: { key: keyof PlayerState['equipment']; label: string }[] = [
        { key: 'weapon', label: 'Weapon' },
        { key: 'armor', label: 'Armor' },
        { key: 'headgear', label: 'Headgear' },
        { key: 'accessory', label: 'Accessory' },
      ];
      this.windowHostEl.innerHTML = `
        <div class="ro-window wide">
          <div class="ro-win-head">
            <h3 class="ro-win-title">🎒 Equipment & Inventory (🪙 ${s.zeny.toLocaleString()}z)</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            <div style="font-family:'Fredoka',sans-serif;font-size:14px;margin-bottom:6px;">Equipped Gear</div>
            <div class="equip-grid">
              ${slots
                .map((sl) => {
                  const itemId = s.equipment[sl.key];
                  const item = itemId ? ITEMS[itemId] : null;
                  return `
                    <div class="equip-card">
                      <span style="font-size:24px;">${item ? item.icon : '▫️'}</span>
                      <div style="flex:1;min-width:0;">
                        <div style="font-size:10.5px;color:#786552;font-weight:800;">${sl.label}</div>
                        <div style="font-weight:800;font-size:13px;">${item ? item.name : 'Empty'}</div>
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
                  ? '<div style="grid-column:1/-1;color:#7a6754;padding:12px;">Your backpack is empty! Hunt Porings or visit Pippin\'s Shop!</div>'
                  : s.inventory
                      .map((entry) => {
                        const item = ITEMS[entry.itemId];
                        if (!item) return '';
                        const actLabel =
                          item.category === 'equipment'
                            ? 'Equip'
                            : item.category === 'consumable'
                              ? 'Use'
                              : null;
                        return `
                          <div class="inv-card">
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
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-use]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.net.useItem(b.dataset.use!);
        });
      });
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-unequip]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          this.net.unequip(b.dataset.unequip as keyof PlayerState['equipment']);
        });
      });
    } else if (this.openWin === 'skills') {
      const skills = getSkillsForJob(s.job);
      this.windowHostEl.innerHTML = `
        <div class="ro-window">
          <div class="ro-win-head">
            <h3 class="ro-win-title">✨ Skills — ${JOBS[s.job].name}</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            ${skills
              .map(
                (sk) => `
              <div class="inv-card" style="margin-bottom:9px;">
                <span style="font-size:28px;">${sk.icon}</span>
                <div style="flex:1;">
                  <div style="font-weight:800;font-size:14px;">${sk.name} <span style="color:#3867d6;font-size:12px;">(${sk.spCost} SP${
                    sk.zenyCost ? ` · ${sk.zenyCost}z` : ''
                  })</span></div>
                  <div style="font-size:12px;color:#665748;">${sk.description}</div>
                </div>
                <button class="mini-btn gold" data-cast="${sk.id}">Cast</button>
              </div>
            `,
              )
              .join('')}
          </div>
        </div>
      `;
      this.windowHostEl.querySelectorAll<HTMLButtonElement>('[data-cast]').forEach((b) => {
        b.addEventListener('click', () => {
          this.net.castSkill(b.dataset.cast!, this.scene.getSelectedTargetUid());
        });
      });
    } else if (this.openWin === 'quests') {
      this.windowHostEl.innerHTML = `
        <div class="ro-window">
          <div class="ro-win-head">
            <h3 class="ro-win-title">📜 Adventurer Quest Log</h3>
            <button class="ro-close" data-close>✕</button>
          </div>
          <div class="ro-win-body">
            ${Object.values(QUESTS)
              .map((q) => {
                const prog = s.quests[q.id];
                const status = !prog
                  ? 'Available at Captain Yolk'
                  : prog.turnedIn
                    ? '✅ Completed & Claimed'
                    : prog.completed
                      ? '🌟 Ready to Turn In at Captain Yolk!'
                      : `In Progress: ${prog.progress} / ${q.objective.required} ${q.objective.targetName}`;
                return `
                  <div class="inv-card" style="margin-bottom:9px;display:block;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong style="font-family:'Fredoka',sans-serif;font-size:15px;">${q.title}</strong>
                      <span style="font-size:11.5px;font-weight:800;color:#b85c00;">+${q.rewardExp} EXP · +${q.rewardZeny}z</span>
                    </div>
                    <div style="font-size:12px;color:#5a4a3a;margin:4px 0;">${q.description}</div>
                    <div style="font-size:12px;font-weight:800;color:${prog?.completed ? '#237032' : '#3867d6'};">${status}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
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
      bodyHtml = `
        <div class="npc-action-grid">
          <button class="npc-card-btn" data-npc="kafra_heal">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#237032;">💚 Free Full HP & SP Restore</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Instantly refresh your chick back to 100%!</div>
          </button>
          <button class="npc-card-btn" data-npc="kafra_save">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#3867d6;">📍 Set Save Point Here</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Butterfly Wings & Respawn bring you to Prontera.</div>
          </button>
          <button class="npc-card-btn" data-warp="sunny_field">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#b85c00;">🌿 Warp → Sunny Meadow (Lv 1–4)</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Hunt Tamago Porings & Leafy Fabres!</div>
          </button>
          <button class="npc-card-btn" data-warp="sakura_shrine">
            <div style="font-family:'Fredoka',sans-serif;font-size:15px;color:#c9184a;">🌸 Warp → Sakura Shrine (Lv 5–10 MVP)</div>
            <div style="font-size:12px;color:#625343;margin-top:3px;">Battle Clover Lunatics & King Eggy [MVP]!</div>
          </button>
        </div>
      `;
    } else if (npc.role === 'jobmaster') {
      bodyHtml = `
        <div style="font-size:12.5px;font-weight:700;margin-bottom:10px;color:#5a4632;">
          Click any Tamago class below to switch immediately — includes class skills & starter weapon!
        </div>
        <div class="job-change-grid">
          ${JOB_ORDER.map((jid) => {
            const j = JOBS[jid];
            const isCur = s.job === jid;
            return `
              <button class="job-tile ${isCur ? 'selected' : ''}" data-change-job="${jid}">
                <img src="/assets/characters/${jid}_front.png" alt="${j.name}" />
                <div class="job-tile-label">${j.name}</div>
                <div style="font-size:10.5px;color:${isCur ? '#b85c00' : '#3867d6'};font-weight:800;margin-top:3px;">
                  ${isCur ? '★ Current' : 'Switch Job'}
                </div>
              </button>
            `;
          }).join('')}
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
    } else if (npc.role === 'quest') {
      bodyHtml = Object.values(QUESTS)
        .map((q) => {
          const prog = s.quests[q.id];
          let actionBtn = `<button class="mini-btn gold" data-q-accept="${q.id}">Accept Quest</button>`;
          if (prog?.turnedIn) {
            actionBtn = `<span style="font-size:12px;font-weight:800;color:#237032;">✅ Claimed</span>`;
          } else if (prog?.completed) {
            actionBtn = `<button class="mini-btn green" data-q-turnin="${q.id}">🎁 Claim Reward!</button>`;
          } else if (prog) {
            actionBtn = `<span style="font-size:12px;font-weight:800;color:#3867d6;">${prog.progress}/${q.objective.required}</span>`;
          }
          return `
            <div class="inv-card" style="margin-bottom:9px;">
              <div style="flex:1;">
                <div style="font-family:'Fredoka',sans-serif;font-size:15px;">${q.title}</div>
                <div style="font-size:12px;color:#5e4d3e;">${q.description}</div>
                <div style="font-size:11.5px;font-weight:800;color:#b85c00;margin-top:3px;">
                  Rewards: +${q.rewardExp} Base EXP · +${q.rewardJobExp} Job EXP · +${q.rewardZeny}z${
                    q.rewardItems ? ' · ' + q.rewardItems.map((r) => `${r.quantity}x ${ITEMS[r.itemId]?.name}`).join(', ') : ''
                  }
                </div>
              </div>
              <div>${actionBtn}</div>
            </div>
          `;
        })
        .join('');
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

    // Wire NPC interactive buttons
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
    this.windowHostEl.querySelector('[data-sell-junk]')?.addEventListener('click', () => {
      sound.coin();
      this.net.npcAction({ action: 'shop_sell_junk' });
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

  private startMinimapLoop(): void {
    const draw = () => {
      if (this.loggedIn) {
        const state = this.scene.getMinimapState();
        const map = MAPS[state.mapId];
        this.minimapTitleEl.textContent = map.name.split(' (')[0];
        this.minimapBadgeEl.textContent = map.safeZone ? 'SAFE' : 'COMBAT';
        this.minimapBadgeEl.className = `zone-badge ${map.safeZone ? 'safe' : 'combat'}`;

        const ctx = this.minimapCanvas.getContext('2d');
        if (ctx) {
          const cw = this.minimapCanvas.width;
          const ch = this.minimapCanvas.height;
          ctx.clearRect(0, 0, cw, ch);

          // Background by theme
          ctx.fillStyle = map.theme === 'town' ? '#86ce72' : map.theme === 'meadow' ? '#7ac962' : '#96d48a';
          ctx.fillRect(0, 0, cw, ch);

          const sx = cw / map.width;
          const sy = ch / map.height;

          // Town plaza or shrine circle marker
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
            ctx.arc(800 * sx, 450 * sy, 260 * sx, 0, Math.PI * 2);
            ctx.fill();
          }

          // Portals (cyan rings)
          for (const p of map.portals) {
            ctx.fillStyle = '#00b4d8';
            ctx.beginPath();
            ctx.arc(p.x * sx, p.y * sy, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // NPCs (royal blue squares)
          for (const npc of getNpcsOnMap(map.id)) {
            ctx.fillStyle = '#3a86ff';
            ctx.fillRect(npc.x * sx - 3, npc.y * sy - 3, 6, 6);
          }

          // Monsters (red dots, gold star for MVP!)
          for (const m of state.monsters) {
            ctx.fillStyle = m.isMvp ? '#ffd700' : '#ff4d6d';
            ctx.beginPath();
            ctx.arc(m.x * sx, m.y * sy, m.isMvp ? 5 : 2.6, 0, Math.PI * 2);
            ctx.fill();
          }

          // Other multiplayer players (white/cyan dots)
          for (const pl of state.players) {
            if (this.self && pl.id === this.self.id) continue;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(pl.x * sx, pl.y * sy, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Self (bright gold dot with outline)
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
