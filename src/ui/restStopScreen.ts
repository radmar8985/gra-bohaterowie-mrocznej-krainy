import {
  buyUnitAtRestStop,
  canHealPartyAtRestStop,
  getRemainingRestStopPurchases,
  healPartyAtRestStop,
} from '../core/runLoop';
import {
  FloorRunState,
  HeroId,
  RestStopState,
  RunUnitStack,
  UnitType,
} from '../core/types';
import { HERO_DEFINITIONS, UNIT_DEFINITIONS, UNIT_TYPES_ORDER } from '../data';

interface HeroPresentationMeta {
  readonly icon: string;
  readonly shortAura: string;
}

const HERO_PRESENTATION: Readonly<Record<HeroId, HeroPresentationMeta>> = {
  warlord: { icon: '👑', shortAura: '+20% DMG' },
  bastion: { icon: '🛡️', shortAura: '+25% Max HP' },
  herbalist: { icon: '🌿', shortAura: '+5% leczenia' },
};

export interface RestStopScreenCallbacks {
  readonly onStateChanged: (nextFloorState: FloorRunState, nextRestStop: RestStopState) => void;
  readonly onProceedToNextFloor: (nextFloorNumber: 2 | 3) => void;
  readonly onEvacuateToCastle: () => void;
}

export class RestStopScreenController {
  private floorState: FloorRunState;
  private restStopState: RestStopState;
  private readonly sessionVaultGold: number;
  private readonly callbacks: RestStopScreenCallbacks;

  private readonly titleElement: HTMLElement;
  private readonly subtitleElement: HTMLElement;
  private readonly backpackGoldHeaderElement: HTMLElement;
  private readonly vaultGoldHeaderElement: HTMLElement;
  private readonly purchaseLimitBadgeElement: HTMLElement;
  private readonly statusTextElement: HTMLElement;
  private readonly heroCardElement: HTMLElement;
  private readonly armyListElement: HTMLElement;
  private readonly shopGridElement: HTMLElement;
  private readonly healMetaElement: HTMLElement;
  private readonly healButton: HTMLButtonElement;
  private readonly nextFloorButton: HTMLButtonElement;
  private readonly nextFloorButtonLabelElement: HTMLElement;
  private readonly evacuateButton: HTMLButtonElement;
  private readonly evacuateSummaryElement: HTMLElement;

  public constructor(
    rootContainer: HTMLElement,
    initialFloorState: FloorRunState,
    initialRestStopState: RestStopState,
    sessionVaultGold: number,
    callbacks: RestStopScreenCallbacks
  ) {
    this.floorState = initialFloorState;
    this.restStopState = initialRestStopState;
    this.sessionVaultGold = sessionVaultGold;
    this.callbacks = callbacks;

    rootContainer.innerHTML = this.createLayoutMarkup();

    this.titleElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-title');
    this.subtitleElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-subtitle');
    this.backpackGoldHeaderElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-backpack-gold'
    );
    this.vaultGoldHeaderElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-vault-gold'
    );
    this.purchaseLimitBadgeElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-purchase-limit'
    );
    this.statusTextElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-status-text'
    );
    this.heroCardElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-hero-card');
    this.armyListElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-army-list');
    this.shopGridElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-shop-grid');
    this.healMetaElement = this.requireElement<HTMLElement>(rootContainer, '#rest-stop-heal-meta');
    this.healButton = this.requireElement<HTMLButtonElement>(rootContainer, '#rest-stop-heal-btn');
    this.nextFloorButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#rest-stop-next-floor-btn'
    );
    this.nextFloorButtonLabelElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-next-floor-label'
    );
    this.evacuateButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#rest-stop-evacuate-btn'
    );
    this.evacuateSummaryElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#rest-stop-evacuate-summary'
    );

    this.bindEvents();
    this.refreshView();
  }

  public setFloorRunState(nextFloorState: FloorRunState): void {
    this.floorState = nextFloorState;
    this.refreshView();
  }

  public destroy(): void {
    void 0;
  }

  private requireElement<T extends Element>(parent: ParentNode, selector: string): T {
    const element = parent.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`Brak wymaganego elementu ekranu Przystanku: ${selector}`);
    }
    return element;
  }

  private createLayoutMarkup(): string {
    return `
      <div class="rest-stop-screen">
        <header class="rest-stop-header">
          <div>
            <h1 id="rest-stop-title" class="game-title"></h1>
            <p id="rest-stop-subtitle" class="encounter-subtitle"></p>
          </div>
          <div class="map-header-badges">
            <span class="gold-pill-badge">
              <span>💰</span>
              <span>Złoto w plecaku: <strong id="rest-stop-backpack-gold">0</strong></span>
            </span>
            <span class="vault-pill-badge">
              <span>🏰</span>
              <span>Skarbiec (sesja): <strong id="rest-stop-vault-gold">0</strong></span>
            </span>
            <span id="rest-stop-purchase-limit" class="phase-badge phase-deployment"></span>
          </div>
        </header>

        <section class="status-box status-box-info rest-stop-status-banner">
          <div class="status-box-label">OBÓZ PRZYSTANKU</div>
          <div class="status-message-row">
            <span class="status-icon">🏕️</span>
            <p id="rest-stop-status-text" class="status-text"></p>
          </div>
        </section>

        <div class="rest-stop-columns">
          <section class="rest-stop-panel">
            <div class="section-heading">TWOJA ARMIA WYPRAWY</div>
            <div id="rest-stop-hero-card"></div>
            <ul id="rest-stop-army-list" class="roster-list rest-stop-army-list"></ul>
          </section>

          <section class="rest-stop-panel rest-stop-actions-panel">
            <div class="rest-stop-block">
              <div class="section-heading">KUP POSIŁKI (+1 JEDNOSTKA DO STAKU)</div>
              <div id="rest-stop-shop-grid" class="rest-stop-shop-grid"></div>
            </div>

            <div class="rest-stop-block">
              <div class="section-heading">OBOZOWY MEDYK</div>
              <div class="rest-stop-heal-card">
                <div class="rest-stop-heal-info">
                  <div class="rest-stop-heal-title">💚 Pełne uleczenie armii i bohatera</div>
                  <div id="rest-stop-heal-meta" class="rest-stop-heal-meta"></div>
                </div>
                <button id="rest-stop-heal-btn" type="button" class="game-btn game-btn-blue rest-stop-heal-btn">
                  <span class="btn-icon">💚</span>
                  <span>ULECZ ARMIĘ</span>
                </button>
              </div>
            </div>

            <div class="rest-stop-decision-block">
              <div class="section-heading">DECYZJA WYPRAWY</div>
              <p id="rest-stop-evacuate-summary" class="rest-stop-evacuate-note"></p>
              <div class="rest-stop-decision-buttons">
                <button id="rest-stop-next-floor-btn" type="button" class="game-btn game-btn-emerald">
                  <span class="btn-icon">⚔️</span>
                  <span id="rest-stop-next-floor-label">IDŹ NA KOLEJNE PIĘTRO</span>
                </button>
                <button id="rest-stop-evacuate-btn" type="button" class="game-btn game-btn-gold">
                  <span class="btn-icon">🏰</span>
                  <span>EWAKUACJA DO ZAMKU (100% ZŁOTA)</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.healButton.addEventListener('click', () => {
      const result = healPartyAtRestStop(this.floorState, this.restStopState);
      this.floorState = result.floorState;
      this.restStopState = result.restStop;
      this.callbacks.onStateChanged(this.floorState, this.restStopState);
      this.refreshView();
    });

    this.nextFloorButton.addEventListener('click', () => {
      this.callbacks.onProceedToNextFloor(this.restStopState.nextFloorNumber);
    });

    this.evacuateButton.addEventListener('click', () => {
      this.callbacks.onEvacuateToCastle();
    });
  }

  private getUnitIcon(unitType: UnitType): string {
    if (unitType === 'dwarf') {
      return '🛡️';
    }
    if (unitType === 'elf') {
      return '🏹';
    }
    return '🗡️';
  }

  private refreshView(): void {
    const remainingPurchases = getRemainingRestStopPurchases(this.restStopState);

    this.titleElement.textContent = `Arena ${this.floorState.arenaNumber} — Przystanek po Piętrze ${this.restStopState.floorNumberCompleted}`;
    this.subtitleElement.textContent = `Kolejny cel: Piętro ${this.restStopState.nextFloorNumber} · Przygotuj armię lub bezpiecznie ewakuuj złoto`;
    this.backpackGoldHeaderElement.textContent = `${this.floorState.backpackGold}`;
    this.vaultGoldHeaderElement.textContent = `${this.sessionVaultGold}`;
    this.purchaseLimitBadgeElement.textContent = `Limit zakupów: ${remainingPurchases}/${this.restStopState.purchaseLimit}`;
    this.purchaseLimitBadgeElement.className =
      remainingPurchases > 0 ? 'phase-badge phase-deployment' : 'phase-badge phase-combat';
    this.statusTextElement.textContent = this.restStopState.statusMessage;

    this.renderHeroAndArmy();
    this.renderShopCards(remainingPurchases);
    this.renderHealSection();

    this.nextFloorButtonLabelElement.textContent = `IDŹ NA PIĘTRO ${this.restStopState.nextFloorNumber}`;
    this.evacuateSummaryElement.textContent = `Ewakuacja kończy run sukcesem bezpieczeństwa i natychmiast przelewa 100% Złota w plecaku (${this.floorState.backpackGold} zł) do Skarbca.`;
  }

  private renderHeroAndArmy(): void {
    const heroDef = HERO_DEFINITIONS[this.floorState.hero.heroId];
    const heroMeta = HERO_PRESENTATION[this.floorState.hero.heroId];
    const heroHpPercent =
      this.floorState.hero.maxHp > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round((this.floorState.hero.currentHp / this.floorState.hero.maxHp) * 100)
            )
          )
        : 0;

    this.heroCardElement.innerHTML = `
      <div class="roster-card map-hero-roster-card rest-stop-roster-card">
        <span class="roster-emblem map-hero-emblem">${heroMeta.icon}</span>
        <div class="roster-card-main">
          <div class="roster-card-top">
            <div class="roster-card-identity">
              <span class="roster-unit-code roster-code-gold">${heroDef.code}</span>
              <span class="roster-unit-name">${heroDef.name} (Bohater)</span>
              <span class="status-pill-aura">✨ ${heroMeta.shortAura}</span>
            </div>
            <span class="roster-coords">👟 ${heroDef.speed} · 🎯 ${heroDef.range}</span>
          </div>
          <div class="roster-mini-hp-track">
            <div class="roster-mini-hp-fill hp-fill-emerald" style="width: ${heroHpPercent}%"></div>
          </div>
          <div class="roster-card-bottom">
            <span class="roster-hp-text">❤️ ${this.floorState.hero.currentHp}/${this.floorState.hero.maxHp} HP</span>
            <span class="roster-dmg-text">⚔️ DMG ${heroDef.baseDmg}</span>
          </div>
        </div>
      </div>
    `;

    if (this.floorState.army.length === 0) {
      this.armyListElement.innerHTML = `
        <li class="map-empty-army-card">
          Brak żywych oddziałów — zwerbuj posiłki w Przystanku lub ewakuuj się do Zamku.
        </li>
      `;
      return;
    }

    this.armyListElement.innerHTML = this.floorState.army
      .map((stack) => this.createArmyStackMarkup(stack))
      .join('');
  }

  private createArmyStackMarkup(stack: RunUnitStack): string {
    const unitDef = UNIT_DEFINITIONS[stack.unitType];
    const hpPercent =
      stack.maxHp > 0
        ? Math.max(0, Math.min(100, Math.round((stack.currentHp / stack.maxHp) * 100)))
        : 0;
    const stackDmg = unitDef.baseDmg * stack.count;

    return `
      <li class="roster-card rest-stop-roster-card">
        <span class="roster-emblem">${this.getUnitIcon(stack.unitType)}</span>
        <div class="roster-card-main">
          <div class="roster-card-top">
            <div class="roster-card-identity">
              <span class="roster-unit-code roster-code-cyan">${unitDef.code}${stack.count}</span>
              <span class="roster-unit-name">${unitDef.name} x${stack.count}</span>
            </div>
            <span class="roster-coords">👟 ${unitDef.speed} · 🎯 ${unitDef.range}</span>
          </div>
          <div class="roster-mini-hp-track">
            <div class="roster-mini-hp-fill hp-fill-emerald" style="width: ${hpPercent}%"></div>
          </div>
          <div class="roster-card-bottom">
            <span class="roster-hp-text">❤️ ${stack.currentHp}/${stack.maxHp} HP</span>
            <span class="roster-dmg-text">⚔️ DMG ${stackDmg}</span>
          </div>
        </div>
      </li>
    `;
  }

  private renderShopCards(remainingPurchases: number): void {
    this.shopGridElement.innerHTML = UNIT_TYPES_ORDER.map((unitType) => {
      const unitDef = UNIT_DEFINITIONS[unitType];
      const hasEnoughGold = this.floorState.backpackGold >= unitDef.restStopCost;
      const canBuy = remainingPurchases > 0 && hasEnoughGold;
      const disabledAttr = canBuy ? '' : 'disabled';
      const existingStack = this.floorState.army.find((stack) => stack.unitType === unitType);
      const currentCount = existingStack !== undefined ? existingStack.count : 0;

      let buttonCaption = `KUP (${unitDef.restStopCost} zł)`;
      if (remainingPurchases <= 0) {
        buttonCaption = 'LIMIT WYCZERPANY';
      } else if (!hasEnoughGold) {
        buttonCaption = `BRAK ZŁOTA (${unitDef.restStopCost} zł)`;
      }

      return `
        <div class="rest-stop-shop-card">
          <div class="rest-stop-shop-card-head">
            <span class="rest-stop-shop-icon">${this.getUnitIcon(unitType)}</span>
            <div>
              <div class="rest-stop-shop-name">+1 ${unitDef.name}</div>
              <div class="rest-stop-shop-owned">Posiadane: ${currentCount}</div>
            </div>
          </div>
          <div class="rest-stop-shop-stats">
            <span>❤️ +${unitDef.baseHp} HP</span>
            <span>⚔️ +${unitDef.baseDmg} DMG</span>
            <span>👟 ${unitDef.speed} · 🎯 ${unitDef.range}</span>
          </div>
          <button
            type="button"
            class="game-btn game-btn-emerald rest-stop-buy-btn"
            data-buy-unit="${unitType}"
            ${disabledAttr}
          >
            ${buttonCaption}
          </button>
        </div>
      `;
    }).join('');

    const buyButtons = this.shopGridElement.querySelectorAll<HTMLButtonElement>(
      'button[data-buy-unit]'
    );
    buyButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const unitType = button.dataset.buyUnit;
        if (unitType === 'dwarf' || unitType === 'elf' || unitType === 'assassin') {
          const result = buyUnitAtRestStop(this.floorState, this.restStopState, unitType);
          this.floorState = result.floorState;
          this.restStopState = result.restStop;
          this.callbacks.onStateChanged(this.floorState, this.restStopState);
          this.refreshView();
        }
      });
    });
  }

  private renderHealSection(): void {
    const needsHeal = canHealPartyAtRestStop(this.floorState);
    const hasEnoughGold = this.floorState.backpackGold >= this.restStopState.healCost;
    const canHeal = needsHeal && hasEnoughGold;

    this.healButton.disabled = !canHeal;

    if (!needsHeal) {
      this.healMetaElement.textContent = `Koszt: ${this.restStopState.healCost} złota · Wszyscy mają już pełne HP.`;
    } else if (!hasEnoughGold) {
      this.healMetaElement.textContent = `Koszt: ${this.restStopState.healCost} złota · Za mało złota w plecaku.`;
    } else {
      this.healMetaElement.textContent = `Koszt: ${this.restStopState.healCost} złota · Przywraca 100% HP bohaterowi i wszystkim żywym oddziałom.`;
    }
  }
}
