import { FUSE_ORDER, MATERIALS } from '../data/items';
import { BLUEPRINT_ORDER, BLUEPRINTS } from '../data/recipes';
import { consumeDish, cookIngredients, eatRawAppleFallback, isCookableFood, resolveCookedDish } from '../sim/cooking';
import { cycleEquippedWeapon, fuseMaterialOntoEquipped, getEffectiveWeaponStats, getEquippedWeapon, unfuseEquippedWeapon } from '../sim/fuse';
import type { BlueprintId, FuseMaterialId, MaterialId, WildsWorldState } from '../sim/types';
import { spawnBlueprintAtPlayer } from '../sim/ultrahand';
import type { WildsSimCallbacks } from '../sim/world';
import { getTerrainHeight, SHRINE_DEFS } from '../world/terrain';

export type BagTab = 'cook' | 'weapons' | 'blueprints' | 'map';

export class WildsModals {
  private readonly modalBag: HTMLElement;
  private readonly modalBody: HTMLElement;
  private readonly modalVictory: HTMLElement;
  private readonly victorySummary: HTMLElement;
  private currentTab: BagTab = 'cook';
  private potIngredients: MaterialId[] = [];

  private readonly getState: () => WildsWorldState;
  private readonly cb: WildsSimCallbacks;

  constructor(
    getState: () => WildsWorldState,
    cb: WildsSimCallbacks
  ) {
    this.getState = getState;
    this.cb = cb;
    this.modalBag = document.getElementById('bag-modal')!;
    this.modalBody = document.getElementById('bag-modal-body')!;
    this.modalVictory = document.getElementById('victory-modal')!;
    this.victorySummary = document.getElementById('victory-summary')!;

    document.getElementById('btn-close-bag')?.addEventListener('click', () => this.closeBag());
    document.querySelectorAll<HTMLButtonElement>('[data-bag-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentTab = btn.dataset.bagTab as BagTab;
        this.renderBag();
      });
    });

    document.getElementById('btn-victory-continue')?.addEventListener('click', () => {
      this.modalVictory.classList.add('hidden');
      this.getState().phase = 'playing';
    });
  }

  public isAnyOpen(): boolean {
    return !this.modalBag.classList.contains('hidden') || !this.modalVictory.classList.contains('hidden');
  }

  public openBag(tab: BagTab = 'cook'): void {
    this.currentTab = tab;
    this.modalBag.classList.remove('hidden');
    this.renderBag();
  }

  public closeBag(): void {
    this.modalBag.classList.add('hidden');
  }

  public toggleBag(defaultTab: BagTab = 'cook'): void {
    if (this.modalBag.classList.contains('hidden')) {
      this.openBag(defaultTab);
    } else {
      this.closeBag();
    }
  }

  public showVictory(): void {
    const s = this.getState();
    const mins = Math.floor(s.stats.elapsedSec / 60);
    const secs = Math.floor(s.stats.elapsedSec % 60);
    this.victorySummary.innerHTML = `
      <div class="vstat">⏱️ クリア時間: <strong>${mins}分${secs}秒</strong></div>
      <div class="vstat">⛩️ 祠踏破: <strong>${s.stats.shrinesCleared} / ${SHRINE_DEFS.length}</strong></div>
      <div class="vstat">🏴 敵砦制圧: <strong>${s.stats.outpostsCleared} / ${s.outposts.length}</strong></div>
      <div class="vstat">🚙 クラフト数: <strong>${s.stats.contraptionsBuilt}</strong></div>
      <div class="vstat">🍲 料理数: <strong>${s.stats.dishesCooked}</strong></div>
      <div class="vstat">⚡ ラッシュ発動: <strong>${s.stats.flurryRushes}回</strong></div>
    `;
    this.modalVictory.classList.remove('hidden');
  }

  public renderBag(): void {
    const state = this.getState();
    document.querySelectorAll<HTMLButtonElement>('[data-bag-tab]').forEach((btn) => {
      btn.classList.toggle('tab-active', btn.dataset.bagTab === this.currentTab);
    });

    if (this.currentTab === 'cook') {
      this.renderCookTab(state);
    } else if (this.currentTab === 'weapons') {
      this.renderWeaponsTab(state);
    } else if (this.currentTab === 'blueprints') {
      this.renderBlueprintsTab(state);
    } else {
      this.renderMapTab(state);
    }
  }

  private renderCookTab(state: WildsWorldState): void {
    const nearFire = state.campfires.some(
      (cf) => cf.lit && Math.hypot(cf.x - state.player.x, cf.z - state.player.z) < 4.5 && Math.abs(cf.y - state.player.y) < 3.0
    );
    const preview = this.potIngredients.length > 0 ? resolveCookedDish(this.potIngredients) : null;

    const foodIds = (Object.keys(MATERIALS) as MaterialId[]).filter((id) => isCookableFood(id));
    const foodButtons = foodIds
      .map((id) => {
        const def = MATERIALS[id];
        const count = state.materials[id] ?? 0;
        const usedInPot = this.potIngredients.filter((x) => x === id).length;
        const avail = Math.max(0, count - usedInPot);
        return `<button class="bag-chip" data-add-ing="${id}" ${avail <= 0 || this.potIngredients.length >= 5 ? 'disabled' : ''}>
          <span>${def.icon} ${def.nameJa}</span><strong>×${avail}</strong>
        </button>`;
      })
      .join('');

    const potSlots = [0, 1, 2, 3, 4]
      .map((idx) => {
        const id = this.potIngredients[idx];
        return `<span class="pot-slot">${id ? MATERIALS[id].icon : '・'}</span>`;
      })
      .join('');

    const dishCards =
      state.dishes.length > 0
        ? state.dishes
            .map(
              (d) => `<div class="bag-item-row">
                <div><strong>${d.icon} ${d.nameJa}</strong> ×${d.count}<br><small>❤️+${(d.healQuarters / 4).toFixed(1)} ${d.buffKind ? `✨${d.buffKind}` : ''}</small></div>
                <button class="action-pill-btn" data-eat-dish="${d.id}">食べる</button>
              </div>`
            )
            .join('')
        : '<p class="bag-empty">まだ料理がありません。焚き火の近くで食材を選んで調理しよう！</p>';

    this.modalBody.innerHTML = `
      <div class="bag-section">
        <div class="bag-sec-title">🍳 焚き火料理 ${nearFire ? '<span class="badge-ok">焚き火接続OK</span>' : '<span class="badge-warn">焚き火に近づくと調理可能</span>'}</div>
        <div class="pot-bar">${potSlots}
          ${preview ? `<span class="pot-preview">→ ${preview.icon} ${preview.nameJa}</span>` : ''}
        </div>
        <div class="bag-chips">${foodButtons}</div>
        <div class="bag-row-actions">
          <button id="btn-do-cook" class="primary-sm-btn" ${!nearFire || this.potIngredients.length === 0 ? 'disabled' : ''}>🔥 鍋で調理する！</button>
          <button id="btn-clear-pot" class="secondary-sm-btn">やり直し</button>
          <button id="btn-eat-raw-apple" class="secondary-sm-btn" ${state.materials.apple <= 0 ? 'disabled' : ''}>🍎 生リンゴ齧る</button>
        </div>
      </div>
      <div class="bag-section">
        <div class="bag-sec-title">🍱 所持中の携帯料理</div>
        ${dishCards}
      </div>
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-add-ing]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.addIng as MaterialId;
        if (this.potIngredients.length < 5) {
          this.potIngredients.push(id);
          this.renderBag();
        }
      });
    });
    document.getElementById('btn-clear-pot')?.addEventListener('click', () => {
      this.potIngredients = [];
      this.renderBag();
    });
    document.getElementById('btn-do-cook')?.addEventListener('click', () => {
      const res = cookIngredients(state, this.potIngredients);
      if (res.ok && res.dish) {
        this.potIngredients = [];
        state.toastText = `🍳 『${res.dish.nameJa}』が完成！`;
        state.toastTimer = 2.6;
        this.cb.onSfx?.('cook');
        this.cb.onSave?.(state);
        this.renderBag();
      }
    });
    document.getElementById('btn-eat-raw-apple')?.addEventListener('click', () => {
      if (eatRawAppleFallback(state)) {
        this.cb.onSfx?.('pickup');
        this.renderBag();
      }
    });
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-eat-dish]').forEach((b) => {
      b.addEventListener('click', () => {
        if (consumeDish(state, b.dataset.eatDish!).ok) {
          this.cb.onSfx?.('cook');
          this.cb.onSave?.(state);
          this.renderBag();
        }
      });
    });
  }

  private renderWeaponsTab(state: WildsWorldState): void {
    const eq = getEquippedWeapon(state);
    const st = getEffectiveWeaponStats(eq);

    const wList = state.player.weapons
      .map((w, idx) => {
        const ws = getEffectiveWeaponStats(w);
        const active = idx === state.player.equippedWeaponIndex;
        return `<div class="bag-item-row">
          <div><strong>${active ? '✅ ' : ''}${ws.displayName}</strong><br><small>威力 ${ws.attack} / 耐久 ${w.durability}/${w.maxDurability}</small></div>
          ${active ? '<span class="badge-ok">装備中</span>' : `<button class="action-pill-btn" data-equip-idx="${idx}">装備</button>`}
        </div>`;
      })
      .join('');

    const fuseOpts = FUSE_ORDER.map((id) => {
      const m = MATERIALS[id];
      const c = state.materials[id] ?? 0;
      return `<button class="bag-chip" data-fuse-mat="${id}" ${c <= 0 ? 'disabled' : ''}>
        <span>${m.icon} ${m.nameJa}</span><strong>×${c}</strong>
      </button>`;
    }).join('');

    this.modalBody.innerHTML = `
      <div class="bag-section">
        <div class="bag-sec-title">⚒️ スクラビルド（装備武器「${st.displayName}」に合体）</div>
        <div class="bag-chips">${fuseOpts}</div>
        <div class="bag-row-actions">
          <button id="btn-unfuse" class="secondary-sm-btn" ${!eq?.fuseId ? 'disabled' : ''}>合体解除</button>
          <button id="btn-cycle-wpn" class="secondary-sm-btn">次の武器へ</button>
        </div>
      </div>
      <div class="bag-section">
        <div class="bag-sec-title">⚔️ 所持武器一覧</div>
        ${wList}
      </div>
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-fuse-mat]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = fuseMaterialOntoEquipped(state, b.dataset.fuseMat as FuseMaterialId);
        if (res.ok) {
          this.cb.onSfx?.('fuse');
          this.cb.onSave?.(state);
          this.renderBag();
        }
      });
    });
    document.getElementById('btn-unfuse')?.addEventListener('click', () => {
      if (unfuseEquippedWeapon(state)) this.renderBag();
    });
    document.getElementById('btn-cycle-wpn')?.addEventListener('click', () => {
      cycleEquippedWeapon(state);
      this.renderBag();
    });
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-equip-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        state.player.equippedWeaponIndex = Number(b.dataset.equipIdx);
        this.renderBag();
      });
    });
  }

  private renderBlueprintsTab(state: WildsWorldState): void {
    const cards = BLUEPRINT_ORDER.map((id) => {
      const bp = BLUEPRINTS[id];
      return `<div class="bag-item-row">
        <div><strong>${bp.icon} ${bp.nameJa}</strong><br><small>${bp.description}</small></div>
        <button class="primary-sm-btn" data-spawn-bp="${id}">召喚</button>
      </div>`;
    }).join('');

    this.modalBody.innerHTML = `
      <div class="bag-section">
        <div class="bag-sec-title">📐 ブループリント自動組み立て（ウルトラハンド）</div>
        <p class="bag-hint">召喚後は近くで <strong>Eキー / 搭乗ボタン</strong> で操縦、<strong>Fキー</strong> で動力ON/OFFができます！</p>
        ${cards}
      </div>
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-spawn-bp]').forEach((b) => {
      b.addEventListener('click', () => {
        spawnBlueprintAtPlayer(state, b.dataset.spawnBp as BlueprintId);
        this.cb.onSfx?.('glue');
        this.closeBag();
      });
    });
  }

  private renderMapTab(state: WildsWorldState): void {
    const shrineRows = state.shrines
      .map((s) => {
        return `<div class="bag-item-row">
          <div><strong>${s.completed ? '💠' : '⛩️'} ${s.nameJa}</strong> (${s.biome})<br><small>${s.completed ? 'クリア済（ワープ可能）' : '未発見 — 祈ってハートの器+1'}</small></div>
          ${s.completed ? `<button class="action-pill-btn" data-warp-x="${s.x}" data-warp-z="${s.z}">ワープ</button>` : ''}
        </div>`;
      })
      .join('');

    const outpostRows = state.outposts
      .map((o) => `<div class="bag-item-row"><div><strong>${o.cleared ? '🏴' : '⚔️'} ${o.nameJa}</strong><br><small>${o.cleared ? '制圧完了' : '敵拠点 — 制圧して宝箱を奪え！'}</small></div></div>`)
      .join('');

    const boss = state.enemies.find((e) => e.kind === 'sky_boss');
    const bossDone = !boss || boss.state === 'dead';

    this.modalBody.innerHTML = `
      <div class="bag-section">
        <div class="bag-sec-title">🎯 冒険の目的</div>
        <div class="bag-item-row">
          <div><strong>👑 天空の古代機神「ゾナウ・ゴリアテ」討伐</strong><br><small>上昇気流とパラセール（またはエアバイク）で上空のアリーナへ！</small></div>
          <span class="${bossDone ? 'badge-ok' : 'badge-warn'}">${bossDone ? '撃破済！' : '上空y=62m'}</span>
        </div>
        <button id="btn-warp-camp" class="secondary-sm-btn">⛺ 始まりの焚き火へファストトラベル</button>
      </div>
      <div class="bag-section">
        <div class="bag-sec-title">⛩️ 試練の祠 (${state.stats.shrinesCleared}/${SHRINE_DEFS.length})</div>
        ${shrineRows}
      </div>
      <div class="bag-section">
        <div class="bag-sec-title">🏴 敵拠点 (${state.stats.outpostsCleared}/${state.outposts.length})</div>
        ${outpostRows}
      </div>
    `;

    document.getElementById('btn-warp-camp')?.addEventListener('click', () => {
      state.player.x = 0;
      state.player.z = 58;
      state.player.y = getTerrainHeight(0, 58);
      state.player.mountedContraptionId = null;
      state.player.mode = 'ground';
      state.toastText = '⛺ 始まりの焚き火へワープしました';
      state.toastTimer = 2.0;
      this.closeBag();
    });

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-warp-x]').forEach((b) => {
      b.addEventListener('click', () => {
        const wx = Number(b.dataset.warpX);
        const wz = Number(b.dataset.warpZ) + 3.5;
        state.player.x = wx;
        state.player.z = wz;
        state.player.y = getTerrainHeight(wx, wz);
        state.player.mountedContraptionId = null;
        state.player.mode = 'ground';
        state.toastText = '💠 祠へワープしました！';
        state.toastTimer = 2.0;
        this.closeBag();
      });
    });
  }
}
