import {
  createStarterTestBattleState,
  getSelectedPiece,
  handleBoardTileClick,
  isSamePosition,
  startCombatPhase,
} from '../core/battle';
import { BattleState, BoardPiece, GridPosition } from '../core/types';
import { HERO_DEFINITIONS } from '../data';
import { BattleCanvasRenderer } from '../render/battleRenderer';

export class BattleScreenController {
  private state: BattleState;
  private hoveredTile: GridPosition | null = null;
  private readonly renderer: BattleCanvasRenderer;
  private readonly canvasElement: HTMLCanvasElement;
  private readonly encounterTitleElement: HTMLElement;
  private readonly phaseBadgeElement: HTMLElement;
  private readonly statusMessageElement: HTMLElement;
  private readonly selectionCardElement: HTMLElement;
  private readonly playerRosterElement: HTMLElement;
  private readonly enemyRosterElement: HTMLElement;
  private readonly startBattleButton: HTMLButtonElement;
  private readonly resetDeploymentButton: HTMLButtonElement;

  public constructor(rootContainer: HTMLElement) {
    this.state = createStarterTestBattleState();
    rootContainer.innerHTML = this.createLayoutMarkup();

    this.canvasElement = this.requireElement<HTMLCanvasElement>(rootContainer, '#battle-canvas');
    this.encounterTitleElement = this.requireElement<HTMLElement>(rootContainer, '#encounter-title');
    this.phaseBadgeElement = this.requireElement<HTMLElement>(rootContainer, '#phase-badge');
    this.statusMessageElement = this.requireElement<HTMLElement>(rootContainer, '#status-message');
    this.selectionCardElement = this.requireElement<HTMLElement>(rootContainer, '#selection-card');
    this.playerRosterElement = this.requireElement<HTMLElement>(rootContainer, '#player-roster');
    this.enemyRosterElement = this.requireElement<HTMLElement>(rootContainer, '#enemy-roster');
    this.startBattleButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#start-battle-btn'
    );
    this.resetDeploymentButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#reset-deployment-btn'
    );

    this.renderer = new BattleCanvasRenderer(this.canvasElement);
    this.bindEvents();
    this.refreshView();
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
            <span class="legend-item"><i class="shape-dot hero-dot"></i> Bohater (BW / B)</span>
            <span class="legend-item"><i class="shape-square dwarf-box"></i> Krasnolud (K)</span>
            <span class="legend-item"><i class="shape-dot elf-dot"></i> Elf (E)</span>
            <span class="legend-item"><i class="shape-triangle assassin-tri"></i> Asasyn (A)</span>
          </footer>
        </section>

        <aside class="hud-panel">
          <div class="status-box">
            <div class="section-label">Komunikat taktyczny</div>
            <p id="status-message" class="status-text"></p>
          </div>

          <div class="selection-box">
            <div class="section-label">Zaznaczona figura</div>
            <div id="selection-card" class="selection-content"></div>
          </div>

          <div class="rosters-grid">
            <div class="roster-box">
              <div class="section-label">Twoja armia (rzędy 6–7)</div>
              <ul id="player-roster" class="roster-list"></ul>
            </div>
            <div class="roster-box">
              <div class="section-label">Siły wroga (rzędy 0–1)</div>
              <ul id="enemy-roster" class="roster-list"></ul>
            </div>
          </div>

          <div class="actions-box">
            <button id="start-battle-btn" type="button" class="primary-btn">
              Rozpocznij walkę
            </button>
            <button id="reset-deployment-btn" type="button" class="secondary-btn">
              Resetuj rozstawienie
            </button>
          </div>
        </aside>
      </div>
    `;
  }

  private bindEvents(): void {
    this.canvasElement.addEventListener('click', (event: MouseEvent) => {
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
        this.renderer.render(this.state, this.hoveredTile);
      }
    });

    this.canvasElement.addEventListener('mouseleave', () => {
      if (this.hoveredTile !== null) {
        this.hoveredTile = null;
        this.renderer.render(this.state, this.hoveredTile);
      }
    });

    this.startBattleButton.addEventListener('click', () => {
      this.state = startCombatPhase(this.state);
      this.refreshView();
    });

    this.resetDeploymentButton.addEventListener('click', () => {
      this.state = createStarterTestBattleState();
      this.refreshView();
    });

    window.addEventListener('resize', () => {
      this.renderer.render(this.state, this.hoveredTile);
    });
  }

  private refreshView(): void {
    this.encounterTitleElement.textContent = this.state.encounterTitle;

    if (this.state.phase === 'deployment') {
      this.phaseBadgeElement.textContent = 'Faza: Rozstawienie';
      this.phaseBadgeElement.className = 'phase-badge phase-deployment';
      this.startBattleButton.disabled = false;
      this.startBattleButton.textContent = 'Rozpocznij walkę';
    } else {
      this.phaseBadgeElement.textContent = 'Faza: Walka';
      this.phaseBadgeElement.className = 'phase-badge phase-combat';
      this.startBattleButton.disabled = true;
      this.startBattleButton.textContent = 'Walka w toku';
    }

    this.statusMessageElement.textContent = this.state.statusMessage;
    this.renderSelectionDetails();
    this.renderRosterLists();
    this.renderer.render(this.state, this.hoveredTile);
  }

  private renderSelectionDetails(): void {
    const selected = getSelectedPiece(this.state);
    if (selected === null) {
      this.selectionCardElement.innerHTML =
        this.state.phase === 'deployment'
          ? '<p class="empty-selection">Brak zaznaczenia. Kliknij swojego bohatera lub oddział na planszy (rzędy 6–7), aby go przestawić.</p>'
          : '<p class="empty-selection">Rozstawienie zakończone. Jednostki zajmują pozycje bojowe.</p>';
      return;
    }

    const auraLine =
      selected.heroId !== null
        ? `<div class="aura-note">Aura: ${HERO_DEFINITIONS[selected.heroId].auraDescription}</div>`
        : '';

    this.selectionCardElement.innerHTML = `
      <div class="selected-header">
        <span class="piece-tag" style="background-color: ${selected.color}">${selected.label}</span>
        <div>
          <div class="selected-name">${selected.name}${selected.kind === 'unit' ? ` x${selected.count}` : ' (Bohater)'}</div>
          <div class="selected-coords">Pozycja: kolumna ${selected.position.x}, rząd ${selected.position.y}</div>
        </div>
      </div>
      <div class="stats-row">
        <span>HP: <strong>${selected.currentHp}/${selected.maxHp}</strong></span>
        <span>DMG: <strong>${selected.dmg}</strong></span>
        <span>Ruch: <strong>${selected.speed}</strong></span>
        <span>Zasięg: <strong>${selected.range}</strong></span>
      </div>
      ${auraLine}
    `;
  }

  private renderRosterLists(): void {
    const playerPieces = this.state.pieces.filter((piece) => piece.side === 'player');
    const enemyPieces = this.state.pieces.filter((piece) => piece.side === 'enemy');

    this.playerRosterElement.innerHTML = playerPieces
      .map((piece) => this.createRosterItemMarkup(piece, true))
      .join('');

    this.enemyRosterElement.innerHTML = enemyPieces
      .map((piece) => this.createRosterItemMarkup(piece, false))
      .join('');

    if (this.state.phase === 'deployment') {
      const items = this.playerRosterElement.querySelectorAll<HTMLLIElement>('li[data-piece-id]');
      items.forEach((item) => {
        item.addEventListener('click', () => {
          const pieceId = item.dataset.pieceId;
          const targetPiece = playerPieces.find((piece) => piece.id === pieceId);
          if (targetPiece !== undefined) {
            this.state = handleBoardTileClick(this.state, targetPiece.position);
            this.refreshView();
          }
        });
      });
    }
  }

  private createRosterItemMarkup(piece: BoardPiece, interactive: boolean): string {
    const isSelected = this.state.selectedPieceId === piece.id;
    const classes = [
      'roster-item',
      interactive && this.state.phase === 'deployment' ? 'roster-clickable' : '',
      isSelected ? 'roster-selected' : '',
    ]
      .filter((item) => item.length > 0)
      .join(' ');

    const countText = piece.kind === 'unit' ? ` x${piece.count}` : '';

    return `
      <li class="${classes}" data-piece-id="${piece.id}">
        <span class="piece-tag" style="background-color: ${piece.color}">${piece.label}</span>
        <div class="roster-info">
          <div class="roster-name">${piece.name}${countText}</div>
          <div class="roster-meta">HP ${piece.currentHp}/${piece.maxHp} · DMG ${piece.dmg} · (${piece.position.x},${piece.position.y})</div>
        </div>
      </li>
    `;
  }
}
