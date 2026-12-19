import { RunSummaryData } from '../core/types';
import { HERO_DEFINITIONS } from '../data';

export interface RunSummaryScreenCallbacks {
  readonly onStartNewRun: (arenaNumber: number) => void;
}

export class RunSummaryScreenController {
  private readonly summary: RunSummaryData;
  private readonly callbacks: RunSummaryScreenCallbacks;
  private readonly primaryButton: HTMLButtonElement;
  private readonly nextArenaButton: HTMLButtonElement | null;

  public constructor(
    rootContainer: HTMLElement,
    summary: RunSummaryData,
    callbacks: RunSummaryScreenCallbacks
  ) {
    this.summary = summary;
    this.callbacks = callbacks;

    rootContainer.innerHTML = this.createLayoutMarkup();
    this.primaryButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#summary-new-run-btn'
    );
    this.nextArenaButton = rootContainer.querySelector<HTMLButtonElement>(
      '#summary-next-arena-btn'
    );

    this.bindEvents();
  }

  public destroy(): void {
    void 0;
  }

  private requireElement<T extends Element>(parent: ParentNode, selector: string): T {
    const element = parent.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`Brak wymaganego elementu ekranu podsumowania: ${selector}`);
    }
    return element;
  }

  private createLayoutMarkup(): string {
    const heroDef = HERO_DEFINITIONS[this.summary.heroId];
    const isVictory = this.summary.outcome === 'victory';
    const isEvacuation = this.summary.outcome === 'evacuation';

    const cardVariantClass = isVictory
      ? 'run-summary-card-victory'
      : isEvacuation
        ? 'run-summary-card-evacuation'
        : 'run-summary-card-defeat';

    const eyebrowText = isVictory
      ? `ARENA ${this.summary.arenaNumber} UKOŃCZONA`
      : isEvacuation
        ? 'BEZPIECZNA EWAKUACJA'
        : 'KONIEC WYPRAWY — ŚMIERĆ BOHATERA';

    const titleText = isVictory
      ? `🏆 Zwycięstwo na Arenie ${this.summary.arenaNumber}!`
      : isEvacuation
        ? '🏰 Powrót do Zamku'
        : '💀 Porażka w boju';

    const leadText = isVictory
      ? `${heroDef.name} pokonał Arcywroga na Piętrze 3! Całe Złoto w plecaku zostało pomnożone przez x2.0 i przelane do Skarbca.`
      : isEvacuation
        ? `${heroDef.name} bezpiecznie wycofał armię po Piętrze ${this.summary.reachedFloor}. 100% Złota w plecaku trafiło do Skarbca.`
        : `${heroDef.name} poległ na Piętrze ${this.summary.reachedFloor}${this.summary.defeatEncounterLabel !== null ? ` (${this.summary.defeatEncounterLabel})` : ''}. Zgodnie z zasadami 30% Złota w plecaku zostało uratowane, a 70% przepadło.`;

    const breakdownRows = this.buildBreakdownRowsMarkup();

    const unlockBannerMarkup =
      this.summary.unlockedNextArenaNumber !== null
        ? `
          <div class="run-summary-unlock-banner">
            ✨ Odblokowano <strong>Arenę ${this.summary.unlockedNextArenaNumber}</strong>! (Wrogowie zyskują wyższe statystyki, a nagrody w złocie rosną.)
          </div>
        `
        : '';

    const nextArenaButtonMarkup =
      this.summary.unlockedNextArenaNumber !== null
        ? `
          <button id="summary-next-arena-btn" type="button" class="game-btn game-btn-gold">
            <span class="btn-icon">🔥</span>
            <span>ROZPOCZNIJ ARENĘ ${this.summary.unlockedNextArenaNumber}</span>
          </button>
        `
        : '';

    const primaryButtonClass = isVictory
      ? 'game-btn game-btn-emerald'
      : isEvacuation
        ? 'game-btn game-btn-blue'
        : 'game-btn game-btn-ruby';

    return `
      <div class="run-summary-screen">
        <div class="run-summary-card ${cardVariantClass}">
          <div class="result-eyebrow">${eyebrowText}</div>
          <h1 class="run-summary-title">${titleText}</h1>
          <p class="run-summary-lead">${leadText}</p>

          <div class="run-summary-breakdown">
            ${breakdownRows}
          </div>

          ${unlockBannerMarkup}

          <div class="run-summary-actions">
            ${nextArenaButtonMarkup}
            <button id="summary-new-run-btn" type="button" class="${primaryButtonClass}">
              <span class="btn-icon">⚔️</span>
              <span>NOWA WYPRAWA (ARENA ${this.summary.arenaNumber})</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private buildBreakdownRowsMarkup(): string {
    const rows: string[] = [];

    if (this.summary.outcome === 'victory') {
      if (this.summary.finalBossRewardGold !== null) {
        rows.push(`
          <div class="summary-row">
            <span>Nagroda za Arcywroga (wliczona w plecak)</span>
            <strong>+${this.summary.finalBossRewardGold} zł</strong>
          </div>
        `);
      }
      rows.push(`
        <div class="summary-row">
          <span>Złoto bazowe w plecaku</span>
          <strong>${this.summary.baseBackpackGold} zł</strong>
        </div>
        <div class="summary-row summary-row-highlight-gold">
          <span>Premia zwycięstwa (x${this.summary.goldMultiplier.toFixed(1)})</span>
          <strong>+${this.summary.bonusGold} zł</strong>
        </div>
        <div class="summary-row summary-row-total">
          <span>Suma przelana do Skarbca</span>
          <strong>+${this.summary.transferredGold} zł</strong>
        </div>
      `);
    } else if (this.summary.outcome === 'evacuation') {
      rows.push(`
        <div class="summary-row">
          <span>Złoto w plecaku</span>
          <strong>${this.summary.baseBackpackGold} zł</strong>
        </div>
        <div class="summary-row summary-row-total">
          <span>Przelano do Skarbca (100%)</span>
          <strong>+${this.summary.transferredGold} zł</strong>
        </div>
      `);
    } else {
      rows.push(`
        <div class="summary-row">
          <span>Złoto w plecaku przed śmiercią</span>
          <strong>${this.summary.baseBackpackGold} zł</strong>
        </div>
        <div class="summary-row summary-row-loss">
          <span>Utracone złoto (70%)</span>
          <strong>-${this.summary.lostGold} zł</strong>
        </div>
        <div class="summary-row summary-row-total">
          <span>Uratowane złoto do Skarbca (30%)</span>
          <strong>+${this.summary.transferredGold} zł</strong>
        </div>
      `);
    }

    rows.push(`
      <div class="summary-row summary-row-vault">
        <span>🏰 Skarbiec (sesja)</span>
        <strong>${this.summary.vaultGoldBefore} zł → ${this.summary.vaultGoldAfter} zł</strong>
      </div>
    `);

    return rows.join('');
  }

  private bindEvents(): void {
    this.primaryButton.addEventListener('click', () => {
      this.callbacks.onStartNewRun(this.summary.arenaNumber);
    });

    if (this.nextArenaButton !== null && this.summary.unlockedNextArenaNumber !== null) {
      const nextArena = this.summary.unlockedNextArenaNumber;
      this.nextArenaButton.addEventListener('click', () => {
        this.callbacks.onStartNewRun(nextArena);
      });
    }
  }
}
