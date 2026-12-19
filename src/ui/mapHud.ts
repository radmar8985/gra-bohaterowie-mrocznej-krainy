import { isSamePosition } from '../core/battle';
import {
  advanceHeroStepOnMap,
  findFloorMapPathBfs,
  getMapTileAt,
} from '../core/floorMap';
import {
  EnemyEncounterSpec,
  FloorRunState,
  GridPosition,
  HeroId,
  MapTile,
  RunUnitStack,
  UnitType,
} from '../core/types';
import { HERO_DEFINITIONS, HERO_IDS_ORDER, UNIT_DEFINITIONS } from '../data';
import { FloorMapCanvasRenderer } from '../render/mapRenderer';

const WALK_STEP_INTERVAL_MS = 100;

interface HeroBadgeMeta {
  readonly icon: string;
  readonly shortAura: string;
}

const HERO_BADGE_META: Readonly<Record<HeroId, HeroBadgeMeta>> = {
  warlord: { icon: '👑', shortAura: '+20% DMG' },
  bastion: { icon: '🛡️', shortAura: '+25% HP' },
  herbalist: { icon: '🌿', shortAura: '+5% lecz.' },
};

export interface MapScreenCallbacks {
  readonly onSelectTestHeroAndReset: (heroId: HeroId) => void;
  readonly onSelectTestArenaAndReset: (arenaNumber: number) => void;
  readonly onResetFloorTest: () => void;
  readonly onStateChanged: (nextState: FloorRunState) => void;
  readonly onEncounterTriggered: (
    nextState: FloorRunState,
    encounter: EnemyEncounterSpec
  ) => void;
}

export class MapScreenController {
  private state: FloorRunState;
  private readonly sessionVaultGold: number;
  private readonly callbacks: MapScreenCallbacks;
  private hoveredTile: GridPosition | null = null;
  private previewPath: readonly GridPosition[] | null = null;
  private pendingWalkPath: GridPosition[] = [];
  private walkTimeoutId: number | null = null;
  private isWalking = false;

  private readonly renderer: FloorMapCanvasRenderer;
  private readonly canvasElement: HTMLCanvasElement;
  private readonly floorTitleElement: HTMLElement;
  private readonly floorSubtitleElement: HTMLElement;
  private readonly headerGoldValueElement: HTMLElement;
  private readonly headerVaultValueElement: HTMLElement;
  private readonly mapPhaseBadgeElement: HTMLElement;
  private readonly heroSwitcherContainerElement: HTMLElement;
  private readonly arenaSwitcherContainerElement: HTMLElement;
  private readonly hudGoldValueElement: HTMLElement;
  private readonly heroCardContainerElement: HTMLElement;
  private readonly armyListElement: HTMLElement;
  private readonly tilePreviewCardElement: HTMLElement;
  private readonly eventLogListElement: HTMLElement;
  private readonly resetFloorButton: HTMLButtonElement;

  private readonly handleWindowResize = (): void => {
    this.renderCanvas();
  };

  public constructor(
    rootContainer: HTMLElement,
    initialState: FloorRunState,
    sessionVaultGold: number,
    callbacks: MapScreenCallbacks
  ) {
    this.state = initialState;
    this.sessionVaultGold = sessionVaultGold;
    this.callbacks = callbacks;
    rootContainer.innerHTML = this.createLayoutMarkup();

    this.canvasElement = this.requireElement<HTMLCanvasElement>(
      rootContainer,
      '#floor-map-canvas'
    );
    this.floorTitleElement = this.requireElement<HTMLElement>(rootContainer, '#map-floor-title');
    this.floorSubtitleElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-floor-subtitle'
    );
    this.headerGoldValueElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-header-gold'
    );
    this.headerVaultValueElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-header-vault'
    );
    this.mapPhaseBadgeElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-phase-badge'
    );
    this.heroSwitcherContainerElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-hero-switcher'
    );
    this.arenaSwitcherContainerElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-arena-switcher'
    );
    this.hudGoldValueElement = this.requireElement<HTMLElement>(rootContainer, '#map-hud-gold');
    this.heroCardContainerElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-hero-card'
    );
    this.armyListElement = this.requireElement<HTMLElement>(rootContainer, '#map-army-list');
    this.tilePreviewCardElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-tile-preview'
    );
    this.eventLogListElement = this.requireElement<HTMLElement>(
      rootContainer,
      '#map-event-log-list'
    );
    this.resetFloorButton = this.requireElement<HTMLButtonElement>(
      rootContainer,
      '#map-reset-floor-btn'
    );

    this.renderer = new FloorMapCanvasRenderer(this.canvasElement);
    this.bindEvents();
    this.refreshView();
    window.requestAnimationFrame(() => {
      this.renderCanvas();
    });
  }

  public setFloorRunState(nextState: FloorRunState): void {
    this.stopWalking();
    this.state = nextState;
    this.recomputePreviewPath();
    this.refreshView();
    window.requestAnimationFrame(() => {
      this.renderCanvas();
    });
  }

  public destroy(): void {
    this.stopWalking();
    this.hoveredTile = null;
    this.previewPath = null;
    window.removeEventListener('resize', this.handleWindowResize);
  }

  private requireElement<T extends Element>(parent: ParentNode, selector: string): T {
    const element = parent.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`Brak wymaganego elementu interfejsu mapy: ${selector}`);
    }
    return element;
  }

  private createLayoutMarkup(): string {
    return `
      <div class="map-screen">
        <section class="board-panel">
          <header class="board-header">
            <div>
              <h1 id="map-floor-title" class="game-title"></h1>
              <p id="map-floor-subtitle" class="encounter-subtitle"></p>
            </div>
            <div class="map-header-badges">
              <span class="gold-pill-badge">
                <span>💰</span>
                <span>Plecak: <strong id="map-header-gold">0</strong></span>
              </span>
              <span class="vault-pill-badge">
                <span>🏰</span>
                <span>Skarbiec (sesja): <strong id="map-header-vault">0</strong></span>
              </span>
              <span id="map-phase-badge" class="phase-badge phase-player-turn">Eksploracja</span>
            </div>
          </header>

          <div class="canvas-wrapper">
            <canvas id="floor-map-canvas"></canvas>
          </div>

          <footer class="board-legend">
            <span class="legend-item"><i class="shape-dot hero-dot"></i> Bohater</span>
            <span class="legend-item"><i class="shape-dot map-gold-dot"></i> Złoto</span>
            <span class="legend-item"><i class="shape-square dwarf-box"></i> Spawner (+K/E/A)</span>
            <span class="legend-item"><i class="shape-attack-box"></i> Wróg</span>
            <span class="legend-item"><i class="shape-aura-box"></i> Boss</span>
            <span class="legend-item"><i class="shape-square map-mountain-box"></i> Góry</span>
            <span class="legend-item"><i class="shape-move-box"></i> Ścieżka BFS</span>
          </footer>
        </section>

        <aside class="hud-panel map-hud-panel">
          <section class="map-hero-test-section">
            <div class="map-test-controls-header">
              <span class="section-heading">TEST RUNU: BOHATER I ARENA (RESETUJE RUN)</span>
            </div>
            <div id="map-hero-switcher" class="map-hero-switcher-row"></div>
            <div id="map-arena-switcher" class="map-arena-switcher-row"></div>
          </section>

          <section class="map-party-section">
            <div class="map-section-header-row">
              <span class="section-heading">BOHATER I ARMIA WYPRAWY</span>
              <span class="map-inline-gold-chip">💰 Plecak: <strong id="map-hud-gold">0</strong> zł</span>
            </div>
            <div id="map-hero-card"></div>
            <ul id="map-army-list" class="roster-list map-army-list"></ul>
          </section>

          <section class="map-preview-section">
            <div class="section-heading">PODGLĄD POLA MAPY</div>
            <div id="map-tile-preview" class="selection-card map-tile-preview-card"></div>
          </section>

          <section class="action-log-section">
            <div class="section-heading">DZIENNIK ZDARZEŃ MAPY</div>
            <div class="action-log-box">
              <ul id="map-event-log-list" class="action-log-list map-log-list"></ul>
            </div>
          </section>

          <footer class="actions-box">
            <button id="map-reset-floor-btn" type="button" class="game-btn game-btn-steel">
              <span class="btn-icon">🔄</span>
              <span>RESETUJ RUN (TEST)</span>
            </button>
          </footer>
        </aside>
      </div>
    `;
  }

  private bindEvents(): void {
    this.canvasElement.addEventListener('click', (event: MouseEvent) => {
      if (this.isWalking) {
        return;
      }

      const clickedPosition = this.renderer.getGridPositionFromClientPoint(
        event.clientX,
        event.clientY
      );
      if (clickedPosition === null) {
        return;
      }

      this.handleMapTileClick(clickedPosition);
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
        this.recomputePreviewPath();
        this.renderTilePreviewCard();
        this.renderCanvas();
      }
    });

    this.canvasElement.addEventListener('mouseleave', () => {
      if (this.hoveredTile !== null) {
        this.hoveredTile = null;
        this.previewPath = null;
        this.renderTilePreviewCard();
        this.renderCanvas();
      }
    });

    this.resetFloorButton.addEventListener('click', () => {
      if (this.isWalking) {
        return;
      }
      this.callbacks.onResetFloorTest();
    });

    window.addEventListener('resize', this.handleWindowResize);
  }

  private recomputePreviewPath(): void {
    if (this.isWalking || this.hoveredTile === null) {
      this.previewPath = null;
      return;
    }
    this.previewPath = findFloorMapPathBfs(this.state, this.hoveredTile);
  }

  private handleMapTileClick(target: GridPosition): void {
    if (isSamePosition(this.state.heroPosition, target)) {
      return;
    }

    const path = findFloorMapPathBfs(this.state, target);
    if (path === null || path.length === 0) {
      const tile = getMapTileAt(this.state, target);
      if (tile !== null && tile.kind === 'mountain') {
        this.state = {
          ...this.state,
          statusMessage: 'Góry są nieprzechodnie — wybierz pole w korytarzu.',
        };
      } else {
        this.state = {
          ...this.state,
          statusMessage: 'To pole jest obecnie nieosiągalne — pokonaj wroga blokującego przejście.',
        };
      }
      this.callbacks.onStateChanged(this.state);
      this.refreshView();
      return;
    }

    this.startWalkingAlongPath(path);
  }

  private startWalkingAlongPath(path: readonly GridPosition[]): void {
    this.stopWalking();
    this.isWalking = true;
    this.pendingWalkPath = [...path];
    this.previewPath = null;
    this.canvasElement.style.cursor = 'wait';
    this.refreshView();
    this.scheduleNextWalkStep();
  }

  private scheduleNextWalkStep(): void {
    this.walkTimeoutId = window.setTimeout(() => {
      this.walkTimeoutId = null;
      const nextStep = this.pendingWalkPath.shift();
      if (nextStep === undefined) {
        this.finishWalkingOnMap();
        return;
      }

      const outcome = advanceHeroStepOnMap(this.state, nextStep);
      this.state = outcome.state;
      this.callbacks.onStateChanged(this.state);

      if (outcome.triggeredEncounter !== null) {
        this.stopWalking();
        this.refreshView();
        this.callbacks.onEncounterTriggered(this.state, outcome.triggeredEncounter);
        return;
      }

      if (this.pendingWalkPath.length === 0) {
        this.finishWalkingOnMap();
        return;
      }

      this.refreshView();
      this.scheduleNextWalkStep();
    }, WALK_STEP_INTERVAL_MS);
  }

  private finishWalkingOnMap(): void {
    this.stopWalking();
    this.recomputePreviewPath();
    this.refreshView();
  }

  private stopWalking(): void {
    if (this.walkTimeoutId !== null) {
      window.clearTimeout(this.walkTimeoutId);
      this.walkTimeoutId = null;
    }
    this.isWalking = false;
    this.pendingWalkPath = [];
    this.canvasElement.style.cursor = 'pointer';
  }

  private renderCanvas(): void {
    this.renderer.render(this.state, {
      hoveredTile: this.hoveredTile,
      previewPath: this.previewPath,
      activeWalkPath: this.isWalking ? this.pendingWalkPath : null,
      isWalking: this.isWalking,
    });
  }

  private refreshView(): void {
    this.floorTitleElement.textContent = `Arena ${this.state.arenaNumber} — Piętro ${this.state.floorNumber}`;
    this.floorSubtitleElement.textContent = `${this.state.floorName} · ${this.state.statusMessage}`;
    this.headerGoldValueElement.textContent = `${this.state.backpackGold}`;
    this.headerVaultValueElement.textContent = `${this.sessionVaultGold}`;
    this.hudGoldValueElement.textContent = `${this.state.backpackGold}`;

    if (this.isWalking) {
      this.mapPhaseBadgeElement.textContent = 'Marsz bohatera...';
      this.mapPhaseBadgeElement.className = 'phase-badge phase-deployment';
    } else if (this.state.floorCleared) {
      this.mapPhaseBadgeElement.textContent = 'Piętro oczyszczone';
      this.mapPhaseBadgeElement.className = 'phase-badge phase-victory';
    } else {
      this.mapPhaseBadgeElement.textContent = 'Eksploracja';
      this.mapPhaseBadgeElement.className = 'phase-badge phase-player-turn';
    }

    this.resetFloorButton.disabled = this.isWalking;

    this.renderTestHeroSwitcher();
    this.renderTestArenaSwitcher();
    this.renderHeroAndArmySection();
    this.renderTilePreviewCard();
    this.renderEventLog();
    this.renderCanvas();
  }

  private renderTestArenaSwitcher(): void {
    const arenaOptions: readonly number[] =
      this.state.arenaNumber > 3 ? [1, 2, 3, this.state.arenaNumber] : [1, 2, 3];

    this.arenaSwitcherContainerElement.innerHTML = arenaOptions
      .map((arenaNum) => {
        const isActive = this.state.arenaNumber === arenaNum;
        const activeClass = isActive ? 'map-arena-pill-active' : '';
        const disabledAttr = this.isWalking ? 'disabled' : '';

        return `
          <button
            type="button"
            class="map-arena-pill ${activeClass}"
            data-map-arena-num="${arenaNum}"
            ${disabledAttr}
          >
            🏟️ Arena ${arenaNum}
          </button>
        `;
      })
      .join('');

    const buttons = this.arenaSwitcherContainerElement.querySelectorAll<HTMLButtonElement>(
      'button[data-map-arena-num]'
    );
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        if (this.isWalking) {
          return;
        }
        const parsedArena = Number(button.dataset.mapArenaNum);
        if (
          Number.isInteger(parsedArena) &&
          parsedArena >= 1 &&
          parsedArena !== this.state.arenaNumber
        ) {
          this.callbacks.onSelectTestArenaAndReset(parsedArena);
        }
      });
    });
  }

  private renderTestHeroSwitcher(): void {
    this.heroSwitcherContainerElement.innerHTML = HERO_IDS_ORDER.map((heroId) => {
      const heroDef = HERO_DEFINITIONS[heroId];
      const meta = HERO_BADGE_META[heroId];
      const isActive = this.state.hero.heroId === heroId;
      const activeClass = isActive ? 'map-hero-pill-active' : '';
      const disabledAttr = this.isWalking ? 'disabled' : '';

      return `
        <button
          type="button"
          class="map-hero-pill ${activeClass}"
          data-map-hero-id="${heroId}"
          ${disabledAttr}
        >
          <span class="map-hero-pill-icon">${meta.icon}</span>
          <span class="map-hero-pill-texts">
            <span class="map-hero-pill-name">${heroDef.name}</span>
            <span class="map-hero-pill-aura">${meta.shortAura}</span>
          </span>
        </button>
      `;
    }).join('');

    const buttons =
      this.heroSwitcherContainerElement.querySelectorAll<HTMLButtonElement>(
        'button[data-map-hero-id]'
      );
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        if (this.isWalking) {
          return;
        }
        const rawHeroId = button.dataset.mapHeroId;
        if (
          (rawHeroId === 'warlord' ||
            rawHeroId === 'bastion' ||
            rawHeroId === 'herbalist') &&
          rawHeroId !== this.state.hero.heroId
        ) {
          this.callbacks.onSelectTestHeroAndReset(rawHeroId);
        }
      });
    });
  }

  private renderHeroAndArmySection(): void {
    const heroDef = HERO_DEFINITIONS[this.state.hero.heroId];
    const heroMeta = HERO_BADGE_META[this.state.hero.heroId];
    const heroHpPercent =
      this.state.hero.maxHp > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round((this.state.hero.currentHp / this.state.hero.maxHp) * 100)
            )
          )
        : 0;

    this.heroCardContainerElement.innerHTML = `
      <div class="roster-card map-hero-roster-card">
        <span class="roster-emblem map-hero-emblem">${heroMeta.icon}</span>
        <div class="roster-card-main">
          <div class="roster-card-top">
            <div class="roster-card-identity">
              <span class="roster-unit-code roster-code-gold">${heroDef.code}</span>
              <span class="roster-unit-name">${heroDef.name} (Bohater)</span>
              <span class="status-pill-aura">✨ ${heroMeta.shortAura}</span>
            </div>
            <span class="roster-coords">📍 (${this.state.heroPosition.x},${this.state.heroPosition.y})</span>
          </div>
          <div class="roster-mini-hp-track">
            <div class="roster-mini-hp-fill hp-fill-emerald" style="width: ${heroHpPercent}%"></div>
          </div>
          <div class="roster-card-bottom">
            <span class="roster-hp-text">❤️ ${this.state.hero.currentHp}/${this.state.hero.maxHp} HP</span>
            <span class="roster-dmg-text">⚔️ DMG ${heroDef.baseDmg}</span>
            <span class="roster-dmg-text">👟 Ruch ${heroDef.speed} · 🎯 Zasięg ${heroDef.range}</span>
          </div>
        </div>
      </div>
    `;

    if (this.state.army.length === 0) {
      this.armyListElement.innerHTML = `
        <li class="map-empty-army-card">
          Wszystkie oddziały poległy w walce — odwiedź Spawner na mapie, aby zwerbować nowe jednostki.
        </li>
      `;
      return;
    }

    this.armyListElement.innerHTML = this.state.army
      .map((stack) => this.createArmyStackCardMarkup(stack))
      .join('');
  }

  private createArmyStackCardMarkup(stack: RunUnitStack): string {
    const definition = UNIT_DEFINITIONS[stack.unitType];
    const stackDmg = definition.baseDmg * stack.count;
    const hpPercent =
      stack.maxHp > 0
        ? Math.max(0, Math.min(100, Math.round((stack.currentHp / stack.maxHp) * 100)))
        : 0;
    const icon = this.getUnitIcon(stack.unitType);

    return `
      <li class="roster-card">
        <span class="roster-emblem">${icon}</span>
        <div class="roster-card-main">
          <div class="roster-card-top">
            <div class="roster-card-identity">
              <span class="roster-unit-code roster-code-cyan">${definition.code}${stack.count}</span>
              <span class="roster-unit-name">${definition.name} x${stack.count}</span>
            </div>
            <span class="roster-coords">👟 ${definition.speed} · 🎯 ${definition.range}</span>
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

  private getUnitIcon(unitType: UnitType): string {
    if (unitType === 'dwarf') {
      return '🛡️';
    }
    if (unitType === 'elf') {
      return '🏹';
    }
    return '🗡️';
  }

  private renderTilePreviewCard(): void {
    if (this.hoveredTile === null) {
      this.tilePreviewCardElement.innerHTML = `
        <div class="empty-selection-placeholder map-preview-placeholder">
          <span class="empty-selection-eye">🧭</span>
          <span>Najedź kursorem na dowolne pole mapy 12x8, aby zobaczyć podgląd ścieżki BFS, skład wroga lub zawartość obiektu.</span>
        </div>
      `;
      return;
    }

    const tile = getMapTileAt(this.state, this.hoveredTile);
    if (tile === null) {
      return;
    }

    const isHeroTile = isSamePosition(tile.position, this.state.heroPosition);
    const path = isHeroTile ? null : this.previewPath;
    const reachabilityBadge = this.formatReachabilityBadge(tile, isHeroTile, path);

    if ((tile.kind === 'enemy' || tile.kind === 'boss') && tile.encounter !== null) {
      const encounter = tile.encounter;
      const unitChips = encounter.units
        .map((unitSpec) => {
          const unitDef = UNIT_DEFINITIONS[unitSpec.unitType];
          return `<span class="map-enemy-unit-chip">${this.getUnitIcon(unitSpec.unitType)} ${unitDef.name} x${unitSpec.count}</span>`;
        })
        .join('');

      const icon = tile.kind === 'boss' ? '👑' : '⚔️';
      const frameClass = tile.kind === 'boss' ? 'map-tile-icon-boss' : 'map-tile-icon-enemy';
      const auraChip =
        encounter.hero.auraDmgBonus > 0
          ? `<span class="map-aura-enemy-chip">✨ Aura +${Math.round(encounter.hero.auraDmgBonus * 100)}% DMG</span>`
          : '';

      this.tilePreviewCardElement.innerHTML = `
        <div class="map-preview-content">
          <div class="map-preview-top">
            <div class="map-preview-title-row">
              <span class="map-tile-icon ${frameClass}">${icon}</span>
              <div>
                <div class="map-preview-name">${encounter.label} — ${encounter.hero.name}</div>
                <div class="map-preview-coords">📍 kolumna ${tile.position.x}, rząd ${tile.position.y} · ❤️ Dowódca ${encounter.hero.hp} HP · ⚔️ ${encounter.hero.dmg} DMG</div>
              </div>
            </div>
            ${reachabilityBadge}
          </div>
          <div class="map-enemy-units-row">
            ${unitChips}
            ${auraChip}
            <span class="map-reward-chip">💰 Nagroda: +${encounter.goldReward} złota</span>
          </div>
        </div>
      `;
      return;
    }

    if (tile.kind === 'spawner' && tile.spawnerUnitType !== null) {
      const unitDef = UNIT_DEFINITIONS[tile.spawnerUnitType];
      const count = tile.spawnerCount ?? 1;
      const addedHp = unitDef.baseHp * count;
      const addedDmg = unitDef.baseDmg * count;

      this.tilePreviewCardElement.innerHTML = `
        <div class="map-preview-content">
          <div class="map-preview-top">
            <div class="map-preview-title-row">
              <span class="map-tile-icon map-tile-icon-spawner">${this.getUnitIcon(tile.spawnerUnitType)}</span>
              <div>
                <div class="map-preview-name">Spawner jednostek (+${count} ${unitDef.code})</div>
                <div class="map-preview-coords">📍 kolumna ${tile.position.x}, rząd ${tile.position.y}</div>
              </div>
            </div>
            ${reachabilityBadge}
          </div>
          <div class="map-preview-desc">
            Typ jednostki: <strong>${unitDef.name} x${count}</strong> — dołącza do armii na stałe (+${addedHp} HP, +${addedDmg} DMG).
          </div>
        </div>
      `;
      return;
    }

    if (tile.kind === 'gold') {
      const amount = tile.goldAmount ?? 0;
      this.tilePreviewCardElement.innerHTML = `
        <div class="map-preview-content">
          <div class="map-preview-top">
            <div class="map-preview-title-row">
              <span class="map-tile-icon map-tile-icon-gold">💰</span>
              <div>
                <div class="map-preview-name">Kupka złota (+${amount} złota)</div>
                <div class="map-preview-coords">📍 kolumna ${tile.position.x}, rząd ${tile.position.y}</div>
              </div>
            </div>
            ${reachabilityBadge}
          </div>
          <div class="map-preview-desc">
            Jednorazowy skarb: wejście na pole natychmiast dodaje <strong>+${amount} złota</strong> do plecaka.
          </div>
        </div>
      `;
      return;
    }

    if (tile.kind === 'mountain') {
      this.tilePreviewCardElement.innerHTML = `
        <div class="map-preview-content">
          <div class="map-preview-top">
            <div class="map-preview-title-row">
              <span class="map-tile-icon map-tile-icon-neutral">⛰️</span>
              <div>
                <div class="map-preview-name">Góry</div>
                <div class="map-preview-coords">📍 kolumna ${tile.position.x}, rząd ${tile.position.y}</div>
              </div>
            </div>
            ${reachabilityBadge}
          </div>
          <div class="map-preview-desc">
            Przeszkoda nieprzechodnia tworząca korytarze piętra.
          </div>
        </div>
      `;
      return;
    }

    const title = tile.kind === 'start' ? 'Pole startowe piętra' : 'Teren (korytarz)';
    const description = isHeroTile
      ? `Aktualna pozycja Twojego bohatera (${HERO_DEFINITIONS[this.state.hero.heroId].name}).`
      : tile.kind === 'start'
        ? 'Miejsce rozpoczęcia wyprawy na tym piętrze (przechodnie).'
        : 'Bezpieczny, przechodni odcinek korytarza.';

    this.tilePreviewCardElement.innerHTML = `
      <div class="map-preview-content">
        <div class="map-preview-top">
          <div class="map-preview-title-row">
            <span class="map-tile-icon map-tile-icon-neutral">${isHeroTile ? '🚩' : '🟩'}</span>
            <div>
              <div class="map-preview-name">${title}</div>
              <div class="map-preview-coords">📍 kolumna ${tile.position.x}, rząd ${tile.position.y}</div>
            </div>
          </div>
          ${reachabilityBadge}
        </div>
        <div class="map-preview-desc">${description}</div>
      </div>
    `;
  }

  private formatReachabilityBadge(
    tile: MapTile,
    isHeroTile: boolean,
    path: readonly GridPosition[] | null
  ): string {
    if (isHeroTile) {
      return '<span class="map-reach-pill map-reach-here">📍 Bohater tutaj</span>';
    }
    if (tile.kind === 'mountain') {
      return '<span class="map-reach-pill map-reach-blocked">⛔ Nieprzechodnie</span>';
    }
    if (this.isWalking) {
      return '<span class="map-reach-pill map-reach-here">👟 W ruchu...</span>';
    }
    if (path === null) {
      return '<span class="map-reach-pill map-reach-blocked">🔒 Zablokowane</span>';
    }
    if (tile.kind === 'enemy' || tile.kind === 'boss') {
      return `<span class="map-reach-pill map-reach-battle">⚔️ Walcz (${path.length} kr.)</span>`;
    }
    return `<span class="map-reach-pill map-reach-ok">✅ Ruch (${path.length} kr.)</span>`;
  }

  private renderEventLog(): void {
    if (this.state.eventLog.length === 0) {
      this.eventLogListElement.innerHTML =
        '<li class="action-log-empty">Brak zdarzeń — rozpocznij eksplorację mapy.</li>';
      return;
    }

    this.eventLogListElement.innerHTML = this.state.eventLog
      .map((entry, index) => {
        const isLatest = index === this.state.eventLog.length - 1;
        const latestClass = isLatest ? 'action-log-item-latest' : '';
        const icon = this.getEventLogIcon(entry);

        return `
          <li class="action-log-item ${latestClass}">
            <span class="action-log-icon">${icon}</span>
            <span class="action-log-text">${entry}</span>
          </li>
        `;
      })
      .join('');
  }

  private getEventLogIcon(entry: string): string {
    if (entry.includes('Zwycięstwo') || entry.includes('ukończone')) {
      return '🏆';
    }
    if (entry.includes('Pokonano')) {
      return '⚔️';
    }
    if (entry.includes('Zebrano złoto')) {
      return '💰';
    }
    if (entry.includes('Spawner')) {
      return '🛡️';
    }
    if (entry.includes('Starcie')) {
      return '🔥';
    }
    return '🗺️';
  }
}
