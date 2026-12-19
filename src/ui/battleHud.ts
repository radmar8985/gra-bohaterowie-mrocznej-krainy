import { executeEnemyAiTurn } from '../core/ai';
import {
  canPlayerSkipPostMoveAttack,
  createStarterTestBattleState,
  forceDevBattleDefeat,
  forceDevBattleVictory,
  formatPieceDisplayName,
  getPieceAt,
  getSelectedPiece,
  handleBoardTileClick,
  healPlayerPiecesInBattle,
  isPieceBlockedByAntiSpam,
  isSamePosition,
  reinforcePlayerArmyInBattle,
  selectDeploymentHero,
  skipPlayerPostMoveAttack,
  startCombatPhase,
} from '../core/battle';
import {
  BattleState,
  BoardPiece,
  EnemyEncounterSpec,
  FloorNumber,
  GridPosition,
  HeroId,
} from '../core/types';
import { HERO_DEFINITIONS, HERO_IDS_ORDER } from '../data';
import { BattleCanvasRenderer } from '../render/battleRenderer';

const AI_TURN_DELAY_MS = 400;

interface HeroCardPresentation {
  readonly icon: string;
  readonly bonusText: string;
  readonly subtitle: string;
}

const HERO_CARD_PRESENTATION: Readonly<Record<HeroId, HeroCardPresentation>> = {
  warlord: {
    icon: '👑',
    bonusText: '+20% DMG',
    subtitle: 'Aura zwiększająca siłę ataku',
  },
  bastion: {
    icon: '🛡️',
    bonusText: '+25% Max HP',
    subtitle: 'Aura zwiększająca żywotność',
  },
  herbalist: {
    icon: '🌿',
    bonusText: '+5% leczenia',
    subtitle: 'Aura regenerująca zdrowie',
  },
};

export interface RunBattleSession {
  readonly initialBattleState: BattleState;
  readonly encounter: EnemyEncounterSpec;
  readonly floorNumber: FloorNumber;
  readonly onVictoryResolved: (finalBattleState: BattleState) => void;
  readonly onContinueAfterVictory: () => void;
  readonly onDefeatConfirmed: () => void;
  readonly onBattleStateChanged?: (state: BattleState) => void;
}

export class BattleScreenController {
  private state: BattleState;
  private runSession: RunBattleSession | null = null;
  private victoryResolvedForSession = false;
  private hoveredTile: GridPosition | null = null;
  private aiTurnTimeoutId: number | null = null;
  private readonly renderer: BattleCanvasRenderer;
  private readonly canvasElement: HTMLCanvasElement;
  private readonly encounterTitleElement: HTMLElement;
  private readonly phaseBadgeElement: HTMLElement;
  private readonly heroSwitcherBoxElement: HTMLElement;
  private readonly heroButtonsContainerElement: HTMLElement;
  private readonly turnBannerBoxElement: HTMLElement;
  private readonly turnHeadlineElement: HTMLElement;
  private readonly turnSublineElement: HTMLElement;
  private readonly statusBoxElement: HTMLElement;
  private readonly statusIconElement: HTMLElement;
  private readonly statusMessageElement: HTMLElement;
  private readonly selectionTitleElement: HTMLElement;
  private readonly selectionCardElement: HTMLElement;
  private readonly playerRosterElement: HTMLElement;
  private readonly enemyRosterElement: HTMLElement;
  private readonly actionLogListElement: HTMLElement;
  private readonly startBattleButton: HTMLButtonElement;
  private readonly endTurnButton: HTMLButtonElement;
  private readonly resetBattleButton: HTMLButtonElement;
  private readonly resetButtonLabelElement: HTMLElement;
  private readonly resultOverlayElement: HTMLElement;
  private readonly resultCardElement: HTMLElement;
  private readonly resultEyebrowElement: HTMLElement;
  private readonly resultTitleElement: HTMLElement;
  private readonly resultSummaryElement: HTMLElement;
  private readonly primaryResultButton: HTMLButtonElement;
  private readonly primaryResultIconElement: HTMLElement;
  private readonly primaryResultLabelElement: HTMLElement;

  private readonly handleWindowResize = (): void => {
    this.renderer.render(this.state, this.hoveredTile);
  };

  public constructor(
    rootContainer: HTMLElement,
    initialRunSession: RunBattleSession | null = null
  ) {
    this.runSession = initialRunSession;
    this.state =
      initialRunSession !== null
        ? initialRunSession.initialBattleState
        : createStarterTestBattleState('warlord');
    rootContainer.innerHTML = this.createLayoutMarkup();

    this.canvasElement = this.requireElement<HTMLCanvasElement>(rootContainer, '#battle-canvas');
    this.encounterTitleElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#encounter-title'
    );
    this.phaseBadgeElement = this.requireElement<HTMLElement>(rootContainer, '#phase-badge');
    this.heroSwitcherBoxElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#hero-switcher-box'
    );
    this.heroButtonsContainerElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#hero-switcher-buttons'
    );
    this.turnBannerBoxElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#turn-banner-box'
    );
    this.turnHeadlineElement = this.requireElement<HTMLElement>(rootContainer, '#turn-headline');
    this.turnSublineElement = this.requireElement<HTMLElement>(rootContainer, '#turn-subline');
    this.statusBoxElement = this.requireElement<HTMLElement>(rootContainer, '#status-box');
    this.statusIconElement = this.requireElement<HTMLElement>(rootContainer, '#status-icon');
    this.statusMessageElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#status-message'
    );
    this.selectionTitleElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#selection-title'
    );
    this.selectionCardElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#selection-card'
    );
    this.playerRosterElement = this.requireElement<HTMLElement>(rootContainer, '#player-roster');
    this.enemyRosterElement = this.requireElement<HTMLElement>(rootContainer, '#enemy-roster');
    this.actionLogListElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#action-log-list'
    );
    this.startBattleButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#start-battle-btn'
    );
    this.endTurnButton = this.requireElement<HTMLButtonElement>(rootContainer, '#end-turn-btn');
    this.resetBattleButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#reset-battle-btn'
    );
    this.resetButtonLabelElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#reset-btn-label'
    );
    this.resultOverlayElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#battle-result-overlay'
    );
    this.resultCardElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#battle-result-card'
    );
    this.resultEyebrowElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#result-eyebrow'
    );
    this.resultTitleElement = this.requireElement<HTMLElement>(rootContainer, '#result-title');
    this.resultSummaryElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#result-summary'
    );
    this.primaryResultButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#play-again-btn'
    );
    this.primaryResultIconElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#primary-result-icon'
    );
    this.primaryResultLabelElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#primary-result-label'
    );

    this.renderer = new BattleCanvasRenderer(this.canvasElement);
    this.bindEvents();
    this.refreshView();
    window.requestAnimationFrame(() => {
      this.renderer.render(this.state, this.hoveredTile);
    });
  }

  public startRunEncounter(session: RunBattleSession): void {
    this.cancelPendingAiTurn();
    this.runSession = session;
    this.victoryResolvedForSession = false;
    this.hoveredTile = null;
    this.state = session.initialBattleState;
    this.refreshView();
    window.requestAnimationFrame(() => {
      this.renderer.render(this.state, this.hoveredTile);
    });
  }

  public isBattleActive(): boolean {
    return this.state.phase !== 'finished';
  }

  public forceDevVictory(): void {
    if (this.state.phase === 'finished') {
      return;
    }
    this.cancelPendingAiTurn();
    this.state = forceDevBattleVictory(this.state);
    this.refreshView();
  }

  public forceDevDefeat(): void {
    if (this.state.phase === 'finished') {
      return;
    }
    this.cancelPendingAiTurn();
    this.state = forceDevBattleDefeat(this.state);
    this.refreshView();
  }

  public healPlayerArmyInBattle(): void {
    if (this.state.phase === 'finished') {
      return;
    }
    this.state = healPlayerPiecesInBattle(this.state);
    this.refreshView();
  }

  public reinforcePlayerArmyInBattle(): void {
    if (this.state.phase === 'finished') {
      return;
    }
    this.state = reinforcePlayerArmyInBattle(this.state);
    this.refreshView();
  }

  public destroy(): void {
    this.cancelPendingAiTurn();
    this.hoveredTile = null;
    window.removeEventListener('resize', this.handleWindowResize);
  }

  private requireElement<T extends Element>(parent: ParentNode, selector: string): T {
    const element = parent.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`Brak wymaganego elementu interfejsu: ${selector}`);
    }
    return element;
  }

  private createLayoutMarkup(): string {
    return `
      <div class="battle-screen">
        <section class="board-panel">
          <header class="board-header">
            <div>
              <h1 class="game-title">Bohaterzy Mrocznej Krainy</h1>
              <p id="encounter-title" class="encounter-subtitle"></p>
            </div>
            <span id="phase-badge" class="phase-badge"></span>
          </header>
          <div class="canvas-wrapper">
            <canvas id="battle-canvas"></canvas>
          </div>
          <footer class="board-legend">
            <span class="legend-item"><i class="shape-dot hero-dot"></i> Bohater</span>
            <span class="legend-item"><i class="shape-square dwarf-box"></i> Krasnolud (K)</span>
            <span class="legend-item"><i class="shape-dot elf-dot"></i> Elf (E)</span>
            <span class="legend-item"><i class="shape-triangle assassin-tri"></i> Asasyn (A)</span>
            <span class="legend-item"><i class="shape-aura-box"></i> Aura gracza</span>
            <span class="legend-item"><i class="shape-enemy-aura-box"></i> Aura Arcywroga</span>
            <span class="legend-item"><i class="shape-move-box"></i> Ruch</span>
            <span class="legend-item"><i class="shape-attack-box"></i> Atak</span>
          </footer>
        </section>

        <aside class="hud-panel">
          <section id="hero-switcher-box" class="hero-switcher-section">
            <div class="section-heading">WYBÓR TESTOWEGO BOHATERA (FAZA ROZSTAWIENIA)</div>
            <div id="hero-switcher-buttons" class="hero-switcher-buttons"></div>
          </section>

          <section id="turn-banner-box" class="turn-banner-box hidden">
            <div id="turn-headline" class="turn-headline"></div>
            <div id="turn-subline" class="turn-subline"></div>
          </section>

          <section id="status-box" class="status-box status-box-info">
            <div class="status-box-label">KOMUNIKAT TAKTYCZNY</div>
            <div class="status-message-row">
              <span id="status-icon" class="status-icon">🗣️</span>
              <p id="status-message" class="status-text"></p>
            </div>
          </section>

          <section class="selection-section">
            <div id="selection-title" class="section-heading">ZAZNACZONA FIGURA</div>
            <div id="selection-card" class="selection-card"></div>
          </section>

          <section class="rosters-grid">
            <div class="roster-column">
              <div class="section-heading">TWOJA ARMIA</div>
              <ul id="player-roster" class="roster-list"></ul>
            </div>
            <div class="roster-column">
              <div class="section-heading">SIŁY WROGA</div>
              <ul id="enemy-roster" class="roster-list"></ul>
            </div>
          </section>

          <section class="action-log-section">
            <div class="section-heading">DZIENNIK OSTATNICH AKCJI</div>
            <div class="action-log-box">
              <ul id="action-log-list" class="action-log-list"></ul>
            </div>
          </section>

          <footer class="actions-box">
            <button id="start-battle-btn" type="button" class="game-btn game-btn-emerald">
              <span class="btn-icon">⚔️</span>
              <span>ROZPOCZNIJ WALKĘ</span>
            </button>
            <button id="end-turn-btn" type="button" class="game-btn game-btn-blue hidden">
              <span class="btn-icon">⏳</span>
              <span>ZAKOŃCZ TURĘ</span>
            </button>
            <button id="reset-battle-btn" type="button" class="game-btn game-btn-steel">
              <span class="btn-icon">↩️</span>
              <span id="reset-btn-label">RESETUJ ROZSTAWIENIE</span>
            </button>
          </footer>
        </aside>

        <div id="battle-result-overlay" class="result-overlay hidden">
          <div id="battle-result-card" class="result-card">
            <div id="result-eyebrow" class="result-eyebrow">KONIEC STARCIA</div>
            <h2 id="result-title" class="result-title"></h2>
            <p id="result-summary" class="result-summary"></p>
            <div class="result-actions-stack">
              <button id="play-again-btn" type="button" class="game-btn game-btn-emerald result-play-again-btn">
                <span id="primary-result-icon" class="btn-icon">⚔️</span>
                <span id="primary-result-label">ZAGRAJ PONOWNIE</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.canvasElement.addEventListener('click', (event: MouseEvent) => {
      if (this.state.phase === 'finished') {
        return;
      }
      if (this.state.phase === 'combat' && this.state.activeSide !== 'player') {
        return;
      }

      const clickedTile = this.renderer.getGridPositionFromClientPoint(
        event.clientX,
        event.clientY
      );
      if (clickedTile === null) {
        return;
      }

      this.state = handleBoardTileClick(this.state, clickedTile);
      this.refreshView();
    });

    this.canvasElement.addEventListener('mousemove', (event: MouseEvent) => {
      const nextTile = this.renderer.getGridPositionFromClientPoint(
        event.clientX,
        event.clientY
      );
      const changed =
        (this.hoveredTile === null && nextTile !== null) ||
        (this.hoveredTile !== null && nextTile === null) ||
        (this.hoveredTile !== null &&
          nextTile !== null &&
          !isSamePosition(this.hoveredTile, nextTile));

      if (changed) {
        this.hoveredTile = nextTile;
        if (this.state.selectedPieceId === null) {
          this.renderSelectionDetails();
        }
        this.renderer.render(this.state, this.hoveredTile);
      }
    });

    this.canvasElement.addEventListener('mouseleave', () => {
      if (this.hoveredTile !== null) {
        this.hoveredTile = null;
        if (this.state.selectedPieceId === null) {
          this.renderSelectionDetails();
        }
        this.renderer.render(this.state, this.hoveredTile);
      }
    });

    this.startBattleButton.addEventListener('click', () => {
      this.cancelPendingAiTurn();
      this.state = startCombatPhase(this.state);
      this.refreshView();
    });

    this.endTurnButton.addEventListener('click', () => {
      if (!canPlayerSkipPostMoveAttack(this.state)) {
        return;
      }
      this.state = skipPlayerPostMoveAttack(this.state);
      this.refreshView();
    });

    this.resetBattleButton.addEventListener('click', () => {
      this.resetToDeployment();
    });

    this.primaryResultButton.addEventListener('click', () => {
      this.handlePrimaryResultAction();
    });

    window.addEventListener('resize', this.handleWindowResize);
  }

  private handlePrimaryResultAction(): void {
    this.cancelPendingAiTurn();

    if (this.runSession === null) {
      this.resetToDeployment();
      return;
    }

    if (this.state.result === 'victory') {
      if (!this.victoryResolvedForSession) {
        this.victoryResolvedForSession = true;
        this.runSession.onVictoryResolved(this.state);
      }
      this.runSession.onContinueAfterVictory();
      return;
    }

    if (this.state.result === 'defeat') {
      this.runSession.onDefeatConfirmed();
    }
  }

  private cancelPendingAiTurn(): void {
    if (this.aiTurnTimeoutId !== null) {
      window.clearTimeout(this.aiTurnTimeoutId);
      this.aiTurnTimeoutId = null;
    }
  }

  private scheduleAiTurnIfNeeded(): void {
    if (this.state.phase !== 'combat' || this.state.activeSide !== 'enemy') {
      this.cancelPendingAiTurn();
      return;
    }

    if (this.aiTurnTimeoutId !== null) {
      return;
    }

    this.aiTurnTimeoutId = window.setTimeout(() => {
      this.aiTurnTimeoutId = null;
      this.state = executeEnemyAiTurn(this.state);
      this.refreshView();
    }, AI_TURN_DELAY_MS);
  }

  private resetToDeployment(): void {
    if (this.runSession !== null) {
      if (this.state.phase !== 'deployment') {
        return;
      }
      this.cancelPendingAiTurn();
      this.state = this.runSession.initialBattleState;
      this.refreshView();
      return;
    }

    this.cancelPendingAiTurn();
    this.state = createStarterTestBattleState(this.state.selectedHeroId);
    this.refreshView();
  }

  private resolveRunVictoryIfNeeded(): void {
    if (
      this.runSession !== null &&
      this.state.phase === 'finished' &&
      this.state.result === 'victory' &&
      !this.victoryResolvedForSession
    ) {
      this.victoryResolvedForSession = true;
      this.runSession.onVictoryResolved(this.state);
    }
  }

  private refreshView(): void {
    this.resolveRunVictoryIfNeeded();
    this.encounterTitleElement.textContent = this.state.encounterTitle;
    this.updateHeaderAndPhaseControls();
    this.renderHeroSwitcher();
    this.renderTurnBanner();
    this.renderStatusBanner();
    this.renderSelectionDetails();
    this.renderRosterLists();
    this.renderActionLog();
    this.renderResultOverlay();
    this.renderer.render(this.state, this.hoveredTile);
    this.scheduleAiTurnIfNeeded();
    this.runSession?.onBattleStateChanged?.(this.state);
  }

  private updateHeaderAndPhaseControls(): void {
    const isRunBattle = this.runSession !== null;

    if (this.state.phase === 'deployment') {
      this.phaseBadgeElement.textContent = 'Faza: Rozstawienie';
      this.phaseBadgeElement.className = 'phase-badge phase-deployment';

      if (isRunBattle) {
        this.heroSwitcherBoxElement.classList.add('hidden');
        this.turnBannerBoxElement.classList.remove('hidden');
      } else {
        this.heroSwitcherBoxElement.classList.remove('hidden');
        this.turnBannerBoxElement.classList.add('hidden');
      }

      this.startBattleButton.classList.remove('hidden');
      this.startBattleButton.disabled = false;
      this.endTurnButton.classList.add('hidden');
      this.resetBattleButton.classList.remove('hidden');
      this.resetBattleButton.disabled = false;
      this.resetButtonLabelElement.textContent = 'RESETUJ ROZSTAWIENIE';
      return;
    }

    this.heroSwitcherBoxElement.classList.add('hidden');
    this.turnBannerBoxElement.classList.remove('hidden');
    this.startBattleButton.classList.add('hidden');

    if (this.state.phase === 'combat') {
      if (this.state.activeSide === 'player') {
        this.phaseBadgeElement.textContent = `Tura ${this.state.turnNumber} · Gracz`;
        this.phaseBadgeElement.className = 'phase-badge phase-player-turn';
      } else {
        this.phaseBadgeElement.textContent = `Tura ${this.state.turnNumber} · Wróg (AI)`;
        this.phaseBadgeElement.className = 'phase-badge phase-combat';
      }

      if (isRunBattle) {
        this.resetBattleButton.classList.add('hidden');
        this.endTurnButton.classList.remove('hidden');
        this.endTurnButton.disabled = !canPlayerSkipPostMoveAttack(this.state);
      } else {
        this.resetBattleButton.classList.remove('hidden');
        this.resetBattleButton.disabled = false;
        this.resetButtonLabelElement.textContent = 'RESETUJ WALKĘ';

        if (canPlayerSkipPostMoveAttack(this.state)) {
          this.endTurnButton.classList.remove('hidden');
          this.endTurnButton.disabled = false;
        } else {
          this.endTurnButton.classList.add('hidden');
        }
      }
      return;
    }

    this.endTurnButton.classList.add('hidden');
    if (isRunBattle) {
      this.resetBattleButton.classList.add('hidden');
    } else {
      this.resetBattleButton.classList.remove('hidden');
      this.resetButtonLabelElement.textContent = 'RESETUJ WALKĘ';
    }

    if (this.state.result === 'victory') {
      this.phaseBadgeElement.textContent = 'Wynik: Zwycięstwo';
      this.phaseBadgeElement.className = 'phase-badge phase-victory';
    } else {
      this.phaseBadgeElement.textContent = 'Wynik: Porażka';
      this.phaseBadgeElement.className = 'phase-badge phase-combat';
    }
  }

  private renderHeroSwitcher(): void {
    if (this.state.phase !== 'deployment' || this.runSession !== null) {
      return;
    }

    this.heroButtonsContainerElement.innerHTML = HERO_IDS_ORDER.map((heroId) => {
      const hero = HERO_DEFINITIONS[heroId];
      const meta = HERO_CARD_PRESENTATION[heroId];
      const isActive = this.state.selectedHeroId === heroId;
      const activeClass = isActive ? 'hero-choice-card-active' : '';
      const selectedPill = isActive
        ? '<span class="hero-selected-pill">WYBRANO</span>'
        : '';

      return `
        <button
          type="button"
          class="hero-choice-card ${activeClass}"
          data-hero-id="${heroId}"
        >
          ${selectedPill}
          <div class="hero-card-main">
            <span class="hero-card-icon">${meta.icon}</span>
            <div class="hero-card-titles">
              <span class="hero-card-name">${hero.name}</span>
              <span class="hero-card-bonus">${meta.bonusText}</span>
            </div>
          </div>
          <div class="hero-card-subtitle">${meta.subtitle}</div>
        </button>
      `;
    }).join('');

    const buttons =
      this.heroButtonsContainerElement.querySelectorAll<HTMLButtonElement>(
        'button[data-hero-id]'
      );
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const rawHeroId = button.dataset.heroId;
        if (
          rawHeroId === 'warlord' ||
          rawHeroId === 'bastion' ||
          rawHeroId === 'herbalist'
        ) {
          this.state = selectDeploymentHero(this.state, rawHeroId);
          this.refreshView();
        }
      });
    });
  }

  private renderTurnBanner(): void {
    if (this.state.phase === 'deployment') {
      if (this.runSession === null) {
        return;
      }
      const heroDef = HERO_DEFINITIONS[this.state.selectedHeroId];
      const meta = HERO_CARD_PRESENTATION[this.state.selectedHeroId];
      this.turnBannerBoxElement.className = 'turn-banner-box turn-banner-deployment';
      this.turnHeadlineElement.innerHTML = `<span class="turn-hourglass">${meta.icon}</span> BOHATER WYPRAWY: ${heroDef.name.toUpperCase()} (${meta.bonusText})`;
      this.turnSublineElement.textContent =
        'Rozmieść oddziały w niebieskiej strefie (rzędy 6–7) przed rozpoczęciem bitwy';
      return;
    }

    if (this.state.phase === 'finished') {
      const isVictory = this.state.result === 'victory';
      this.turnBannerBoxElement.className = isVictory
        ? 'turn-banner-box turn-banner-victory'
        : 'turn-banner-box turn-banner-defeat';
      this.turnHeadlineElement.innerHTML = isVictory
        ? `<span class="turn-hourglass">🏆</span> TURA ${this.state.turnNumber} — ZWYCIĘSTWO GRACZA`
        : `<span class="turn-hourglass">💀</span> TURA ${this.state.turnNumber} — PORAŻKA GRACZA`;

      if (this.runSession !== null) {
        const encounter = this.runSession.encounter;
        if (isVictory) {
          if (encounter.isFinalBoss) {
            this.turnSublineElement.textContent =
              'Arcywróg pokonany! Przejdź do podsumowania wyprawy po premię x2.0 do Skarbca.';
          } else if (encounter.isBoss) {
            this.turnSublineElement.textContent =
              'Miniboss pokonany! Przejdź do Przystanku, aby przygotować armię lub się ewakuować.';
          } else {
            this.turnSublineElement.textContent =
              'Kliknij „Wróć na mapę”, aby kontynuować eksplorację piętra.';
          }
        } else {
          this.turnSublineElement.textContent =
            'Twój bohater poległ. Przejdź do podsumowania, aby rozliczyć uratowane złoto (30%).';
        }
      } else {
        this.turnSublineElement.textContent =
          'Kliknij „Zagraj ponownie”, aby wrócić do fazy rozstawienia.';
      }
      return;
    }

    if (this.state.activeSide === 'player') {
      this.turnBannerBoxElement.className = 'turn-banner-box turn-banner-player';
      this.turnHeadlineElement.innerHTML = `<span class="turn-hourglass">⏳</span> TURA ${this.state.turnNumber} — RUCH GRACZA`;
      this.turnSublineElement.textContent = this.state.hasMovedThisTurn
        ? 'Wskaż czerwony cel ataku lub kliknij „Zakończ turę”, aby pominąć atak'
        : 'Wybierz 1 dostępną figurę (niebieskie pola: ruch, czerwone pola: atak)';
    } else {
      this.turnBannerBoxElement.className = 'turn-banner-box turn-banner-enemy';
      this.turnHeadlineElement.innerHTML = `<span class="turn-hourglass">⏳</span> TURA ${this.state.turnNumber} — RUCH WROGA (AI)`;
      this.turnSublineElement.textContent =
        'Przeciwnik analizuje pole bitwy i wykonuje akcję...';
    }
  }

  private renderStatusBanner(): void {
    const msg = this.state.statusMessage;
    const isCombatAlert =
      this.state.phase !== 'deployment' &&
      (this.state.result === 'defeat' ||
        this.state.activeSide === 'enemy' ||
        msg.includes('Wróg:') ||
        msg.includes('anty-spamu') ||
        msg.includes('poza zasięgiem') ||
        msg.includes('Porażka'));

    this.statusBoxElement.className = isCombatAlert
      ? 'status-box status-box-alert'
      : 'status-box status-box-info';
    this.statusIconElement.textContent = isCombatAlert ? '⚠️' : '🗣️';
    this.statusMessageElement.textContent = msg;
  }

  private createPortraitSvgMarkup(piece: BoardPiece): string {
    if (piece.kind === 'hero') {
      if (piece.side === 'enemy') {
        return `
          <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
            <defs>
              <linearGradient id="bgEnemyHero" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3b1622" />
                <stop offset="100%" stop-color="#190a10" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="8" fill="url(#bgEnemyHero)" />
            <path d="M14 14 C10 24, 16 30, 22 30 L20 46 L32 54 L44 46 L42 30 C48 30, 54 24, 50 14 C45 21, 41 23, 38 23 L32 17 L26 23 C23 23, 19 21, 14 14 Z" fill="#b8332a" stroke="#f0786c" stroke-width="2" />
            <polygon points="24,33 29,36 24,38" fill="#ffd166" />
            <polygon points="40,33 35,36 40,38" fill="#ffd166" />
          </svg>
        `;
      }

      if (piece.heroId === 'bastion') {
        return `
          <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
            <defs>
              <linearGradient id="bgBastion" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3a2918" />
                <stop offset="100%" stop-color="#1a140d" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="8" fill="url(#bgBastion)" />
            <path d="M16 12 L48 12 L48 32 C48 44, 38 52, 32 55 C26 52, 16 44, 16 32 Z" fill="#60768d" stroke="#e5b352" stroke-width="2.5" />
            <path d="M32 16 L32 50 M20 29 L44 29" stroke="#e5b352" stroke-width="3.5" stroke-linecap="round" />
          </svg>
        `;
      }

      if (piece.heroId === 'herbalist') {
        return `
          <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
            <defs>
              <linearGradient id="bgHerbalist" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#143629" />
                <stop offset="100%" stop-color="#0b1c16" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="8" fill="url(#bgHerbalist)" />
            <path d="M32 50 L32 20" stroke="#8fd9a8" stroke-width="3" stroke-linecap="round" />
            <path d="M32 22 C32 12, 46 12, 48 22 C46 30, 34 30, 32 22 Z" fill="#2ecc71" stroke="#a3f7bf" stroke-width="1.5" />
            <path d="M32 32 C32 22, 18 22, 16 32 C18 40, 30 40, 32 32 Z" fill="#27ae60" stroke="#a3f7bf" stroke-width="1.5" />
            <path d="M32 38 C34 29, 46 30, 47 38 C45 45, 34 44, 32 38 Z" fill="#27ae60" stroke="#a3f7bf" stroke-width="1.5" />
          </svg>
        `;
      }

      return `
        <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
          <defs>
            <linearGradient id="bgWarlord" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#3c2d13" />
              <stop offset="100%" stop-color="#1a1409" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="8" fill="url(#bgWarlord)" />
          <path d="M12 45 L16 21 L25 31 L32 16 L39 31 L48 21 L52 45 Z" fill="#d49b35" stroke="#ffe08a" stroke-width="2" stroke-linejoin="round" />
          <rect x="13" y="45" width="38" height="6" rx="2" fill="#b37d1e" stroke="#ffe08a" stroke-width="1.5" />
          <circle cx="32" cy="36" r="3" fill="#e74c3c" />
        </svg>
      `;
    }

    if (piece.unitType === 'dwarf') {
      return `
        <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
          <defs>
            <linearGradient id="bgDwarf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2c3542" />
              <stop offset="100%" stop-color="#171c24" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="8" fill="url(#bgDwarf)" />
          <path d="M18 24 C10 19, 9 12, 15 10 C15 16, 18 19, 22 20 Z" fill="#d8dee9" stroke="#8fa1b8" stroke-width="1.4" />
          <path d="M46 24 C54 19, 55 12, 49 10 C49 16, 46 19, 42 20 Z" fill="#d8dee9" stroke="#8fa1b8" stroke-width="1.4" />
          <path d="M19 36 C17 47, 25 56, 32 57 C39 56, 47 47, 45 36 Z" fill="#b86b2b" stroke="#7c4417" stroke-width="1.5" />
          <path d="M20 27 C20 18, 44 18, 44 27 L45 33 L19 33 Z" fill="#7b8ba1" stroke="#cfd9e6" stroke-width="1.8" />
          <rect x="30" y="21" width="4" height="14" rx="1" fill="#d49b35" />
          <circle cx="26" cy="35" r="2" fill="#f2d3b3" />
          <circle cx="38" cy="35" r="2" fill="#f2d3b3" />
        </svg>
      `;
    }

    if (piece.unitType === 'elf') {
      return `
        <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
          <defs>
            <linearGradient id="bgElf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#193829" />
              <stop offset="100%" stop-color="#0d1e16" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="8" fill="url(#bgElf)" />
          <path d="M18 52 L24 24 L32 13 L40 24 L46 52 Z" fill="#236b43" stroke="#5ad18c" stroke-width="1.6" />
          <circle cx="31" cy="29" r="7" fill="#f2cfa8" />
          <path d="M43 13 C52 24, 52 40, 43 51" fill="none" stroke="#d49b35" stroke-width="2.6" stroke-linecap="round" />
          <line x1="43" y1="13" x2="43" y2="51" stroke="#dce7f2" stroke-width="1.2" />
          <line x1="25" y1="32" x2="51" y2="32" stroke="#f3c262" stroke-width="2" />
          <polygon points="53,32 48,29 48,35" fill="#dce7f2" />
        </svg>
      `;
    }

    return `
      <svg viewBox="0 0 64 64" class="portrait-svg" aria-hidden="true">
        <defs>
          <linearGradient id="bgAssassin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2c193d" />
            <stop offset="100%" stop-color="#130b1c" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="8" fill="url(#bgAssassin)" />
        <path d="M16 52 L21 24 L32 12 L43 24 L48 52 Z" fill="#4b236b" stroke="#b977f5" stroke-width="1.6" />
        <path d="M24 28 L40 28 L37 37 L27 37 Z" fill="#12091c" />
        <circle cx="28.5" cy="32" r="1.7" fill="#ff6b5b" />
        <circle cx="35.5" cy="32" r="1.7" fill="#ff6b5b" />
        <line x1="17" y1="49" x2="46" y2="20" stroke="#cfd9e6" stroke-width="2.3" stroke-linecap="round" />
        <line x1="47" y1="49" x2="18" y2="20" stroke="#cfd9e6" stroke-width="2.3" stroke-linecap="round" />
      </svg>
    `;
  }

  private getRosterIcon(piece: BoardPiece): string {
    if (piece.kind === 'hero') {
      if (piece.side === 'enemy') {
        return '😈';
      }
      if (piece.heroId === 'bastion') {
        return '🛡️';
      }
      if (piece.heroId === 'herbalist') {
        return '🌿';
      }
      return '👑';
    }

    if (piece.unitType === 'dwarf') {
      return '🛡️';
    }
    if (piece.unitType === 'elf') {
      return '🏹';
    }
    return '🗡️';
  }

  private formatAuraStatusMarkup(piece: BoardPiece): string {
    if (piece.kind === 'hero' && piece.heroId !== null) {
      const definition = HERO_DEFINITIONS[piece.heroId];
      return `<div class="aura-badge aura-badge-gold">✨ AURA BOHATERA (${definition.name}): ${definition.auraDescription}</div>`;
    }

    if (piece.side === 'player' && piece.kind === 'unit') {
      if (piece.activeAuraHeroId === 'warlord') {
        const bonusDmg = piece.dmg - piece.baseDmg;
        return `<div class="aura-badge aura-badge-gold">✨ AKTYWNA AURA (Wódz): +20% DMG (+${bonusDmg} DMG)</div>`;
      }
      if (piece.activeAuraHeroId === 'bastion') {
        const bonusHp = piece.maxHp - piece.baseMaxHp;
        return `<div class="aura-badge aura-badge-gold">✨ AKTYWNA AURA (Bastion): +25% Max HP (+${bonusHp} Max HP)</div>`;
      }
      if (piece.activeAuraHeroId === 'herbalist') {
        const healPerTurn = Math.max(
          1,
          Math.round(piece.maxHp * HERO_DEFINITIONS.herbalist.auraBaseValue)
        );
        return `<div class="aura-badge aura-badge-gold">✨ AKTYWNA AURA (Zielarz): +5% leczenia (+${healPerTurn} HP po turze)</div>`;
      }
      return '<div class="aura-badge aura-badge-muted">Poza obszarem aury 5x5 bohatera (brak aktywnego bonusu)</div>';
    }

    if (piece.kind === 'hero') {
      if (piece.enemyAuraDmgBonus > 0) {
        const bonusPercent = Math.round(piece.enemyAuraDmgBonus * 100);
        return `<div class="aura-badge aura-badge-crimson">✨ AURA ARCYWROGA: +${bonusPercent}% DMG dla jednostek wroga w obszarze 5x5</div>`;
      }
      return '<div class="aura-badge aura-badge-ruby">🎯 Wrogi dowódca — zbicie jego HP do 0 kończy walkę zwycięstwem</div>';
    }

    if (piece.side === 'enemy' && piece.activeEnemyAuraDmgBonus > 0) {
      const bonusDmg = piece.dmg - piece.baseDmg;
      const bonusPercent = Math.round(piece.activeEnemyAuraDmgBonus * 100);
      return `<div class="aura-badge aura-badge-crimson">✨ AKTYWNA AURA (Arcywróg): +${bonusPercent}% DMG (+${bonusDmg} DMG)</div>`;
    }

    return '<div class="aura-badge aura-badge-muted">Oddział sił wroga</div>';
  }

  private renderSelectionDetails(): void {
    const selected = getSelectedPiece(this.state);
    const hoveredPiece =
      selected === null && this.hoveredTile !== null
        ? getPieceAt(this.state, this.hoveredTile)
        : null;
    const targetPiece = selected ?? hoveredPiece;

    if (selected !== null) {
      this.selectionTitleElement.textContent = 'ZAZNACZONA FIGURA';
    } else if (hoveredPiece !== null) {
      this.selectionTitleElement.textContent = 'ZAZNACZONA FIGURA (PODGLĄD)';
    } else {
      this.selectionTitleElement.textContent = 'ZAZNACZONA FIGURA';
    }

    if (targetPiece === null) {
      this.selectionCardElement.innerHTML = `
        <div class="empty-selection-placeholder">
          <span class="empty-selection-eye">👁️</span>
          <span>Kliknij własną dostępną figurę na planszy, aby podejrzeć jej statystyki</span>
        </div>
      `;
      return;
    }

    const isBlocked = isPieceBlockedByAntiSpam(this.state, targetPiece);
    const displayName = formatPieceDisplayName(targetPiece);
    const lockBadgeMarkup = isBlocked
      ? '<span class="status-pill-rest">💤 Odpoczywa</span>'
      : '';

    const hpPercent =
      targetPiece.maxHp > 0
        ? Math.max(0, Math.min(100, Math.round((targetPiece.currentHp / targetPiece.maxHp) * 100)))
        : 0;
    const hpBarColorClass =
      targetPiece.side === 'player' ? 'hp-fill-emerald' : 'hp-fill-ruby';
    const portraitFrameClass =
      targetPiece.activeAuraHeroId !== null || (targetPiece.kind === 'hero' && targetPiece.side === 'player')
        ? 'portrait-frame portrait-frame-gold'
        : targetPiece.side === 'enemy'
          ? 'portrait-frame portrait-frame-ruby'
          : 'portrait-frame portrait-frame-emerald';

    const hpBaseNote =
      targetPiece.maxHp !== targetPiece.baseMaxHp
        ? ` <span class="stat-base-note">(baza ${targetPiece.baseMaxHp})</span>`
        : '';
    const dmgBaseNote =
      targetPiece.dmg !== targetPiece.baseDmg
        ? ` <span class="stat-base-note">(baza ${targetPiece.baseDmg})</span>`
        : '';

    this.selectionCardElement.innerHTML = `
      <div class="selected-unit-layout">
        <div class="${portraitFrameClass}">
          ${this.createPortraitSvgMarkup(targetPiece)}
          <span class="portrait-code-chip">${targetPiece.label}</span>
        </div>

        <div class="selected-unit-details">
          <div class="selected-top-row">
            <div class="selected-title-group">
              <span class="selected-unit-name">${displayName}</span>
              ${lockBadgeMarkup}
            </div>
            <div class="selected-unit-location">📍 kolumna ${targetPiece.position.x}, rząd ${targetPiece.position.y}</div>
          </div>

          <div class="selected-stats-bar">
            <div class="stat-hp-column">
              <div class="stat-hp-header">
                <span class="stat-label-inline">❤️ HP:</span>
                <span class="stat-hp-numbers"><strong>${targetPiece.currentHp}/${targetPiece.maxHp}</strong>${hpBaseNote}</span>
              </div>
              <div class="selected-hp-track">
                <div class="selected-hp-fill ${hpBarColorClass}" style="width: ${hpPercent}%"></div>
              </div>
            </div>

            <div class="stat-compact-item">
              <span class="stat-compact-label">⚔️ DMG:</span>
              <span class="stat-compact-val"><strong>${targetPiece.dmg}</strong>${dmgBaseNote}</span>
            </div>

            <div class="stat-compact-item">
              <span class="stat-compact-label">👟 RUCH:</span>
              <span class="stat-compact-val"><strong>${targetPiece.speed}</strong></span>
            </div>

            <div class="stat-compact-item">
              <span class="stat-compact-label">🎯 ZASIĘG:</span>
              <span class="stat-compact-val"><strong>${targetPiece.range}</strong></span>
            </div>
          </div>

          ${this.formatAuraStatusMarkup(targetPiece)}
        </div>
      </div>
    `;
  }

  private renderRosterLists(): void {
    const playerInitial = this.state.initialRoster.filter((piece) => piece.side === 'player');
    const enemyInitial = this.state.initialRoster.filter((piece) => piece.side === 'enemy');

    const canSelectPlayerPieces =
      this.state.phase === 'deployment' ||
      (this.state.phase === 'combat' &&
        this.state.activeSide === 'player' &&
        !this.state.hasMovedThisTurn);

    this.playerRosterElement.innerHTML = playerInitial
      .map((initialPiece) => {
        const livePiece =
          this.state.pieces.find((candidate) => candidate.id === initialPiece.id) ?? null;
        return this.createRosterItemMarkup(initialPiece, livePiece, canSelectPlayerPieces);
      })
      .join('');

    this.enemyRosterElement.innerHTML = enemyInitial
      .map((initialPiece) => {
        const livePiece =
          this.state.pieces.find((candidate) => candidate.id === initialPiece.id) ?? null;
        return this.createRosterItemMarkup(initialPiece, livePiece, false);
      })
      .join('');

    if (canSelectPlayerPieces) {
      const items =
        this.playerRosterElement.querySelectorAll<HTMLLIElement>('li[data-piece-id]');
      items.forEach((item) => {
        item.addEventListener('click', () => {
          const pieceId = item.dataset.pieceId;
          const targetPiece = this.state.pieces.find(
            (piece) => piece.side === 'player' && piece.id === pieceId
          );
          if (targetPiece !== undefined) {
            this.state = handleBoardTileClick(this.state, targetPiece.position);
            this.refreshView();
          }
        });
      });
    }
  }

  private createRosterItemMarkup(
    initialPiece: BoardPiece,
    livePiece: BoardPiece | null,
    interactive: boolean
  ): string {
    if (livePiece === null) {
      return `
        <li class="roster-card roster-card-dead">
          <span class="roster-emblem roster-emblem-dead">💀</span>
          <div class="roster-card-main">
            <div class="roster-card-top">
              <div class="roster-card-identity">
                <span class="roster-unit-code roster-code-dead">${initialPiece.label}</span>
                <span class="roster-unit-name">${formatPieceDisplayName(initialPiece)}</span>
                <span class="roster-dead-label">[Poległy]</span>
              </div>
            </div>
            <div class="roster-mini-hp-track">
              <div class="roster-mini-hp-fill" style="width: 0%"></div>
            </div>
            <div class="roster-card-bottom">
              <span class="roster-hp-text">❤️ 0/${initialPiece.baseMaxHp}</span>
            </div>
          </div>
        </li>
      `;
    }

    const isSelected = this.state.selectedPieceId === livePiece.id;
    const isBlocked = isPieceBlockedByAntiSpam(this.state, livePiece);
    const isClickable = interactive && !isBlocked;
    const hpPercent =
      livePiece.maxHp > 0
        ? Math.max(0, Math.min(100, Math.round((livePiece.currentHp / livePiece.maxHp) * 100)))
        : 0;
    const hpColorClass =
      livePiece.side === 'player' ? 'hp-fill-emerald' : 'hp-fill-ruby';
    const codeColorClass =
      livePiece.kind === 'hero'
        ? livePiece.side === 'player'
          ? 'roster-code-gold'
          : 'roster-code-ruby'
        : livePiece.side === 'player'
          ? 'roster-code-cyan'
          : 'roster-code-amber';

    const classes = [
      'roster-card',
      isClickable ? 'roster-card-clickable' : '',
      isSelected ? 'roster-card-selected' : '',
      isBlocked ? 'roster-card-resting' : '',
    ]
      .filter((cls) => cls.length > 0)
      .join(' ');

    const auraPill =
      livePiece.activeAuraHeroId !== null
        ? '<span class="status-pill-aura">✨ Aura</span>'
        : livePiece.activeEnemyAuraDmgBonus > 0
          ? `<span class="status-pill-enemy-aura">✨ +${Math.round(livePiece.activeEnemyAuraDmgBonus * 100)}% DMG</span>`
          : '';
    const restPill = isBlocked
      ? '<span class="status-pill-rest">💤 Odpoczywa</span>'
      : '';

    return `
      <li class="${classes}" data-piece-id="${livePiece.id}">
        <span class="roster-emblem">${this.getRosterIcon(livePiece)}</span>
        <div class="roster-card-main">
          <div class="roster-card-top">
            <div class="roster-card-identity">
              <span class="roster-unit-code ${codeColorClass}">${livePiece.label}</span>
              <span class="roster-unit-name">${formatPieceDisplayName(livePiece)}</span>
              ${auraPill}
              ${restPill}
            </div>
            <span class="roster-coords">(${livePiece.position.x},${livePiece.position.y})</span>
          </div>
          <div class="roster-mini-hp-track">
            <div class="roster-mini-hp-fill ${hpColorClass}" style="width: ${hpPercent}%"></div>
          </div>
          <div class="roster-card-bottom">
            <span class="roster-hp-text">❤️ ${livePiece.currentHp}/${livePiece.maxHp}</span>
            <span class="roster-dmg-text">⚔️ DMG ${livePiece.dmg}</span>
          </div>
        </div>
      </li>
    `;
  }

  private classifyActionLogEntry(entry: string): {
    readonly icon: string;
    readonly formattedMarkup: string;
  } {
    let icon = '⚔️';
    if (
      entry.includes('pokonuje') ||
      entry.includes('pokonany') ||
      entry.includes('poległ')
    ) {
      icon = '💀';
    } else if (entry.includes('Aura') || entry.includes('leczy')) {
      icon = '✨';
    } else if (entry.includes('zadaje') || entry.includes('atakuje')) {
      icon = '⚔️';
    } else if (entry.includes('przemieszcza')) {
      icon = '👟';
    }

    const colonIndex = entry.indexOf(':');
    if (colonIndex > 0 && colonIndex < 24) {
      const prefix = entry.slice(0, colonIndex + 1);
      const rest = entry.slice(colonIndex + 1);
      let prefixClass = 'log-prefix-neutral';
      if (prefix.includes('Gracz')) {
        prefixClass = 'log-prefix-player';
      } else if (prefix.includes('Wróg')) {
        prefixClass = 'log-prefix-enemy';
      } else if (prefix.includes('Aura')) {
        prefixClass = 'log-prefix-aura';
      }

      return {
        icon,
        formattedMarkup: `<span class="${prefixClass}">${prefix}</span>${rest}`,
      };
    }

    if (entry.startsWith('Zwycięstwo')) {
      return {
        icon: '✨',
        formattedMarkup: `<span class="log-prefix-aura">${entry}</span>`,
      };
    }

    if (entry.startsWith('Porażka')) {
      return {
        icon: '💀',
        formattedMarkup: `<span class="log-prefix-enemy">${entry}</span>`,
      };
    }

    return {
      icon,
      formattedMarkup: entry,
    };
  }

  private renderActionLog(): void {
    if (this.state.actionLog.length === 0) {
      this.actionLogListElement.innerHTML =
        '<li class="action-log-empty">Brak wpisów — rozpocznij walkę, aby śledzić przebieg tur.</li>';
      return;
    }

    this.actionLogListElement.innerHTML = this.state.actionLog
      .map((entry, index) => {
        const isLatest = index === this.state.actionLog.length - 1;
        const latestClass = isLatest ? 'action-log-item-latest' : '';
        const classified = this.classifyActionLogEntry(entry);
        return `
          <li class="action-log-item ${latestClass}">
            <span class="action-log-icon">${classified.icon}</span>
            <span class="action-log-text">${classified.formattedMarkup}</span>
          </li>
        `;
      })
      .join('');
  }

  private renderResultOverlay(): void {
    if (this.state.phase !== 'finished' || this.state.result === null) {
      this.resultOverlayElement.classList.add('hidden');
      return;
    }

    this.resultOverlayElement.classList.remove('hidden');
    const survivingPlayerPieces = this.state.pieces.filter(
      (piece) => piece.side === 'player' && piece.currentHp > 0
    ).length;

    if (this.runSession === null) {
      this.primaryResultButton.className = 'game-btn game-btn-emerald result-play-again-btn';
      this.primaryResultIconElement.textContent = '⚔️';
      this.primaryResultLabelElement.textContent = 'ZAGRAJ PONOWNIE';

      if (this.state.result === 'victory') {
        this.resultEyebrowElement.textContent = 'KONIEC STARCIA';
        this.resultCardElement.className = 'result-card result-card-victory';
        this.resultTitleElement.textContent = '🏆 Zwycięstwo';
        this.resultSummaryElement.textContent = `Wrogi bohater został pokonany w ${this.state.turnNumber}. turze! Przetrwało Twoich figur na planszy: ${survivingPlayerPieces}.`;
      } else {
        this.resultEyebrowElement.textContent = 'KONIEC STARCIA';
        this.resultCardElement.className = 'result-card result-card-defeat';
        this.resultTitleElement.textContent = '💀 Porażka';
        this.resultSummaryElement.textContent = `Twój bohater poległ w ${this.state.turnNumber}. turze. Bitwa zakończyła się przegraną.`;
      }
      return;
    }

    const encounter = this.runSession.encounter;

    if (this.state.result === 'victory') {
      this.resultCardElement.className = 'result-card result-card-victory';
      this.primaryResultButton.className = 'game-btn game-btn-emerald result-play-again-btn';

      if (encounter.isFinalBoss) {
        this.resultEyebrowElement.textContent = 'ARENA ZDOBYTA!';
        this.resultTitleElement.textContent = '🏆 Arcywróg pokonany!';
        this.resultSummaryElement.textContent = `Pokonałeś Bossa Ostatecznego (${encounter.hero.name}) w ${this.state.turnNumber}. turze i zdobyłeś +${encounter.goldReward} złota! Całe Złoto w plecaku zostanie pomnożone przez x2.0 i przelane do Skarbca.`;
        this.primaryResultIconElement.textContent = '🏆';
        this.primaryResultLabelElement.textContent = 'PODSUMOWANIE WYPRAWY';
      } else if (encounter.isBoss) {
        this.resultEyebrowElement.textContent = `PIĘTRO ${this.runSession.floorNumber} UKOŃCZONE`;
        this.resultTitleElement.textContent = `🏆 Wygrano Piętro ${this.runSession.floorNumber}!`;
        this.resultSummaryElement.textContent = `Pokonałeś ${encounter.label} (${encounter.hero.name}) w ${this.state.turnNumber}. turze i zdobyłeś +${encounter.goldReward} złota! Przejdź na Przystanek, aby wzmocnić armię przed kolejnym piętrem lub się ewakuować.`;
        this.primaryResultIconElement.textContent = '🏕️';
        this.primaryResultLabelElement.textContent = 'PRZEJDŹ DO PRZYSTANKU';
      } else {
        this.resultEyebrowElement.textContent = 'ZWYCIĘSTWO W BITWIE';
        this.resultTitleElement.textContent = '🏆 Zwycięstwo';
        this.resultSummaryElement.textContent = `Pokonano oddział ${encounter.label} (${encounter.hero.name}) w ${this.state.turnNumber}. turze! Przetrwało figur: ${survivingPlayerPieces}. Nagroda do plecaka: +${encounter.goldReward} złota.`;
        this.primaryResultIconElement.textContent = '🗺️';
        this.primaryResultLabelElement.textContent = 'WRÓĆ NA MAPĘ';
      }
      return;
    }

    this.resultEyebrowElement.textContent = 'ŚMIERĆ BOHATERA';
    this.resultCardElement.className = 'result-card result-card-defeat';
    this.resultTitleElement.textContent = '💀 Porażka';
    this.resultSummaryElement.textContent = `Twój bohater poległ w ${this.state.turnNumber}. turze podczas walki z oddziałem ${encounter.label}. 30% Złota w plecaku zostanie uratowane do Skarbca, reszta przepada.`;
    this.primaryResultButton.className = 'game-btn game-btn-ruby result-play-again-btn';
    this.primaryResultIconElement.textContent = '📜';
    this.primaryResultLabelElement.textContent = 'PODSUMOWANIE PORAŻKI';
  }
}
