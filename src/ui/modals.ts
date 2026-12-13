import {
  ANIMAL_DEFS,
  BUILDING_DEFS,
  BUILDING_ORDER,
  CRAFT_RECIPES,
  CREW_JOBS,
  CREW_ROSTER,
  SETTLEMENT_RANKS,
  formatCostJa,
  hasResources,
  type BuildingKind,
  type CrewJob,
} from '../data/catalog';
import type { WildsSimCallbacks, WildsWorldState } from '../sim/types';
import {
  craftRecipe,
  getCrewCap,
  getRanchCap,
  getTamedAnimals,
  recruitCrewMember,
  setCrewJob,
  toggleAnimalMode,
  upgradeSettlementRank,
} from '../sim/world';

export type ModalTab = 'build' | 'craft' | 'crew' | 'town';

export class WildsModals {
  private activeTab: ModalTab | null = null;
  private readonly modalEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly getState: () => WildsWorldState;
  private readonly cb: WildsSimCallbacks;

  public constructor(getState: () => WildsWorldState, cb: WildsSimCallbacks) {
    this.getState = getState;
    this.cb = cb;
    this.modalEl = document.getElementById('wilds-modal')!;
    this.titleEl = document.getElementById('modal-title')!;
    this.bodyEl = document.getElementById('modal-body')!;

    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tab as ModalTab;
        if (t) this.open(t);
      });
    });
  }

  public isOpen(): boolean {
    return this.activeTab !== null;
  }

  public open(tab: ModalTab): void {
    this.activeTab = tab;
    this.modalEl.classList.remove('hidden');
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.classList.toggle('tab-active', btn.dataset.tab === tab);
    });
    const titles: Record<ModalTab, string> = {
      build: '🔨 街づくり・建築',
      craft: '🍳 焚き火料理 ＆ 開拓道具クラフト',
      crew: '👥 働く仲間 ＆ テイム動物牧場',
      town: '👑 成り上がりランク ＆ 開拓記録',
    };
    this.titleEl.textContent = titles[tab];
    this.render();
  }

  public toggle(tab: ModalTab): void {
    if (this.activeTab === tab) {
      this.close();
    } else {
      this.open(tab);
    }
  }

  public close(): void {
    this.activeTab = null;
    this.modalEl.classList.add('hidden');
  }

  public render(): void {
    if (!this.activeTab) return;
    const state = this.getState();

    if (this.activeTab === 'build') {
      const rows = BUILDING_ORDER.map((kind) => {
        const def = BUILDING_DEFS[kind];
        const count = state.buildings.filter((b) => b.kind === kind).length;
        const locked = state.settlementRank < def.minRank;
        const maxed = count >= def.maxCount;
        const canAfford = hasResources(state.bag, def.cost);
        const disabled = locked || maxed || !canAfford;
        const btnLabel = locked
          ? `Rank${def.minRank}解放`
          : maxed
          ? `上限(${count}/${def.maxCount})`
          : '建てる';
        return `
          <div class="item-row">
            <div class="item-info">
              <span class="item-name">${def.icon} ${def.nameJa} <small>(${count}/${def.maxCount})</small></span>
              <span class="item-desc">${def.descriptionJa}</span>
              <span class="item-cost">必要: ${formatCostJa(def.cost)}</span>
            </div>
            <button class="primary-btn" data-place-kind="${kind}" ${disabled ? 'disabled' : ''}>${btnLabel}</button>
          </div>
        `;
      }).join('');
      this.bodyEl.innerHTML = `<div class="card-section">${rows}</div>`;
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-place-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.placeKind as BuildingKind;
          state.placingBuilding = kind;
          this.close();
        });
      });
      return;
    }

    if (this.activeTab === 'craft') {
      const hasCampfire = state.buildings.some(
        (b) => b.kind === 'campfire' || b.kind === 'cooking_hearth'
      );
      const hasWorkshop = state.buildings.some((b) => b.kind === 'workshop');
      const rows = CRAFT_RECIPES.map((rec) => {
        const missingReq =
          (rec.requiresBuilding === 'campfire' && !hasCampfire) ||
          (rec.requiresBuilding === 'workshop' && !hasWorkshop);
        const ownedCoat = rec.givesFurCoat && state.player.hasFurCoat;
        const ownedTool = rec.toolTier && state.player.toolTier === rec.toolTier;
        const canAfford = hasResources(state.bag, rec.cost);
        const disabled = missingReq || ownedCoat || ownedTool || !canAfford;
        const label = ownedCoat || ownedTool
          ? '装備済'
          : missingReq
          ? `${BUILDING_DEFS[rec.requiresBuilding!].nameJa}必要`
          : '作成';
        return `
          <div class="item-row">
            <div class="item-info">
              <span class="item-name">${rec.icon} ${rec.nameJa}</span>
              <span class="item-desc">${rec.descriptionJa}</span>
              <span class="item-cost">必要: ${formatCostJa(rec.cost)}</span>
            </div>
            <button class="primary-btn" data-craft-id="${rec.id}" ${disabled ? 'disabled' : ''}>${label}</button>
          </div>
        `;
      }).join('');
      this.bodyEl.innerHTML = `<div class="card-section">${rows}</div>`;
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-craft-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          craftRecipe(state, btn.dataset.craftId!, this.cb);
          this.render();
        });
      });
      return;
    }

    if (this.activeTab === 'crew') {
      const crewCap = getCrewCap(state);
      const ranchCap = getRanchCap(state);
      const tamed = getTamedAnimals(state);

      const activeCrewHtml =
        state.crew.length === 0
          ? `<div class="item-desc">まだ仲間がいません。焚き火で手料理（🍖）を作って勧誘しよう！</div>`
          : state.crew
              .map((m) => {
                const jobs = (['lumberjack', 'miner', 'farmer', 'rancher', 'guard'] as CrewJob[])
                  .map(
                    (j) =>
                      `<button class="job-pill${m.job === j ? ' active' : ''}" data-crew-id="${m.id}" data-job="${j}">${CREW_JOBS[j].icon}${CREW_JOBS[j].labelJa}</button>`
                  )
                  .join('');
                return `
                  <div class="item-row">
                    <div class="item-info">
                      <span class="item-name">${m.nameJa} <small>（${m.stateLabel}）</small></span>
                      <div class="job-pills">${jobs}</div>
                    </div>
                  </div>
                `;
              })
              .join('');

      const recruitHtml = CREW_ROSTER.filter(
        (tpl) => !state.crew.some((c) => c.templateId === tpl.id)
      )
        .slice(0, 5)
        .map((tpl) => {
          const canAfford =
            state.bag.meal >= tpl.mealCost && state.bag.coins >= tpl.coinCost;
          const full = state.crew.length >= crewCap;
          const costStr = `🍖${tpl.mealCost}${tpl.coinCost > 0 ? ` 🪙${tpl.coinCost}` : ''}`;
          return `
            <div class="item-row">
              <div class="item-info">
                <span class="item-name">${tpl.nameJa}</span>
                <span class="item-cost">勧誘コスト: ${costStr}</span>
              </div>
              <button class="primary-btn" data-recruit-id="${tpl.id}" ${!canAfford || full ? 'disabled' : ''}>${full ? '小屋必要' : '勧誘する'}</button>
            </div>
          `;
        })
        .join('');

      const petsHtml =
        tamed.length === 0
          ? `<div class="item-desc">まだテイムした動物がいません。野生動物の近くで [T] / 🐾 を押して餌をあげよう！</div>`
          : tamed
              .map((a) => {
                const def = ANIMAL_DEFS[a.species];
                return `
                  <div class="item-row">
                    <div class="item-info">
                      <span class="item-name">❤️ ${a.nameJa}</span>
                      <span class="item-desc">${def.companionBonusJa}</span>
                    </div>
                    <button class="secondary-btn" data-toggle-pet="${a.id}">${a.mode === 'follow' ? '🏃 同行中 → 牧場へ' : '🏡 牧場中 → 同行へ'}</button>
                  </div>
                `;
              })
              .join('');

      this.bodyEl.innerHTML = `
        <div class="card-section">
          <div class="sec-title"><span>👥 働く仲間（${state.crew.length}/${crewCap}人）</span></div>
          ${activeCrewHtml}
        </div>
        <div class="card-section">
          <div class="sec-title"><span>🤝 仲間を勧誘</span></div>
          ${recruitHtml || '<div class="item-desc">すべての仲間が加入済み！</div>'}
        </div>
        <div class="card-section">
          <div class="sec-title"><span>🐾 テイムした動物（${tamed.length}/${ranchCap}頭）</span></div>
          ${petsHtml}
        </div>
      `;

      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-job]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setCrewJob(state, btn.dataset.crewId!, btn.dataset.job as CrewJob);
          this.render();
        });
      });
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-recruit-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          recruitCrewMember(state, btn.dataset.recruitId!, this.cb);
          this.render();
        });
      });
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-toggle-pet]').forEach((btn) => {
        btn.addEventListener('click', () => {
          toggleAnimalMode(state, btn.dataset.togglePet!);
          this.render();
        });
      });
      return;
    }

    // 'town' Rank-Up & Adventure Stats
    const curr = SETTLEMENT_RANKS[Math.min(SETTLEMENT_RANKS.length - 1, state.settlementRank - 1)];
    const next = SETTLEMENT_RANKS[state.settlementRank];
    const hasHall = state.buildings.some((b) => b.kind === 'boss_hall');
    const canUp = Boolean(next && hasHall && hasResources(state.bag, next.upgradeCost));
    this.bodyEl.innerHTML = `
      <div class="rank-hero-box">
        <div style="font-size:16px;font-weight:900">👑 Rank ${curr.rank}：${curr.titleJa}</div>
        ${
          next
            ? `<div class="item-desc" style="margin:6px 0">次の昇格：<strong>Rank ${next.rank}『${next.titleJa}』</strong>（親分＆本拠地が進化！）</div>
               <div class="item-cost" style="margin-bottom:8px">必要: ${formatCostJa(next.upgradeCost)}</div>
               <button class="primary-btn" id="btn-rank-up" ${canUp ? '' : 'disabled'}>${hasHall ? '👑 街を昇格させる！' : '先に『🏯親分の本拠地』を建てよう'}</button>`
            : `<div class="item-desc" style="margin-top:6px">最高ランク達成！ちびっこギャング王国は永遠に不滅！</div>`
        }
      </div>
      <div class="card-section">
        <div class="sec-title"><span>📖 開拓サバイバル記録</span></div>
        <div class="stats-grid">
          <div>☀️ 生存日数: ${state.stats.daysSurvived}日</div>
          <div>🏘️ 建築数: ${state.buildings.length}軒</div>
          <div>🪵 伐採した木: ${state.stats.treesChopped}</div>
          <div>🪨 採掘した岩: ${state.stats.stonesMined}</div>
          <div>🌾 作物収穫: ${state.stats.cropsHarvested}回</div>
          <div>🐾 テイム動物: ${state.stats.animalsTamed}頭</div>
          <div>🍖 料理作成: ${state.stats.mealsCooked}品</div>
          <div>⚔️ ならず者撃退: ${state.stats.raidersDefeated}人</div>
        </div>
      </div>
    `;
    document.getElementById('btn-rank-up')?.addEventListener('click', () => {
      upgradeSettlementRank(state, this.cb);
      this.render();
    });
  }
}
