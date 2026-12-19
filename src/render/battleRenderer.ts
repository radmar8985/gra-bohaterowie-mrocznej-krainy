import {
  BATTLE_GRID_SIZE,
  getEnemyHeroAuraBounds,
  getPlayerHeroAuraBounds,
  getSelectedPieceAttackTargets,
  getSelectedPieceMoveHighlights,
  isEnemyDeploymentRow,
  isPieceBlockedByAntiSpam,
  isPlayerDeploymentRow,
  isSamePosition,
} from '../core/battle';
import {
  AuraBounds,
  BattleState,
  BoardPiece,
  EnemyAuraBounds,
  GridPosition,
} from '../core/types';

const CANVAS_LOGICAL_SIZE = 624;
const HEADER_GUTTER = 32;
const TRAILING_PADDING = 16;
const TILE_SIZE =
  (CANVAS_LOGICAL_SIZE - HEADER_GUTTER - TRAILING_PADDING) / BATTLE_GRID_SIZE;

export class BattleCanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;

  public constructor(canvas: HTMLCanvasElement) {
    const renderingContext = canvas.getContext('2d');
    if (renderingContext === null) {
      throw new Error('Nie udało się zainicjalizować kontekstu Canvas 2D.');
    }
    this.canvas = canvas;
    this.context = renderingContext;
    this.configureCanvasResolution();
  }

  public configureCanvasResolution(): void {
    const parent = this.canvas.parentElement;
    const parentHeight = parent !== null ? parent.clientHeight : 0;
    const availableHeight = parentHeight > 120 ? parentHeight - 2 : window.innerHeight - 110;
    const maxWidthForBoard = Math.max(340, window.innerWidth - 456);
    const displaySize = Math.floor(
      Math.max(340, Math.min(CANVAS_LOGICAL_SIZE, availableHeight, maxWidthForBoard))
    );

    const deviceScale = window.devicePixelRatio || 1;
    const backingScale = (displaySize / CANVAS_LOGICAL_SIZE) * deviceScale;

    this.canvas.width = Math.round(CANVAS_LOGICAL_SIZE * backingScale);
    this.canvas.height = Math.round(CANVAS_LOGICAL_SIZE * backingScale);
    this.canvas.style.width = `${displaySize}px`;
    this.canvas.style.height = `${displaySize}px`;
    this.context.setTransform(backingScale, 0, 0, backingScale, 0, 0);
  }

  public getGridPositionFromClientPoint(
    clientX: number,
    clientY: number
  ): GridPosition | null {
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) {
      return null;
    }

    const scaleX = CANVAS_LOGICAL_SIZE / bounds.width;
    const scaleY = CANVAS_LOGICAL_SIZE / bounds.height;
    const canvasX = (clientX - bounds.left) * scaleX;
    const canvasY = (clientY - bounds.top) * scaleY;

    const gridPixelX = canvasX - HEADER_GUTTER;
    const gridPixelY = canvasY - HEADER_GUTTER;

    if (gridPixelX < 0 || gridPixelY < 0) {
      return null;
    }

    const x = Math.floor(gridPixelX / TILE_SIZE);
    const y = Math.floor(gridPixelY / TILE_SIZE);

    if (x < 0 || x >= BATTLE_GRID_SIZE || y < 0 || y >= BATTLE_GRID_SIZE) {
      return null;
    }

    return { x, y };
  }

  public render(state: BattleState, hoveredTile: GridPosition | null): void {
    if (this.canvas.offsetParent !== null) {
      this.configureCanvasResolution();
    }
    const ctx = this.context;

    ctx.clearRect(0, 0, CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE);
    ctx.fillStyle = '#0d121b';
    ctx.fillRect(0, 0, CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE);

    const auraBounds = getPlayerHeroAuraBounds(state);
    const enemyAuraBounds = getEnemyHeroAuraBounds(state);
    const moveHighlights = getSelectedPieceMoveHighlights(state);
    const attackTargets = getSelectedPieceAttackTargets(state);

    this.drawCoordinateHeaders();
    this.drawGridTiles(
      state,
      hoveredTile,
      auraBounds,
      enemyAuraBounds,
      moveHighlights,
      attackTargets
    );
    this.drawDeploymentZoneBorders(state);
    this.drawEnemyAuraOutline(enemyAuraBounds);
    this.drawHeroAuraOutline(auraBounds);
    this.drawLastActionMarkers(state);

    for (const piece of state.pieces) {
      const isSelected = state.selectedPieceId === piece.id;
      const isBlocked = isPieceBlockedByAntiSpam(state, piece);
      const isAttackTarget = attackTargets.some((target) => target.id === piece.id);
      this.drawPiece(piece, isSelected, isBlocked, isAttackTarget);
    }
  }

  private drawCoordinateHeaders(): void {
    const ctx = this.context;
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let col = 0; col < BATTLE_GRID_SIZE; col += 1) {
      const centerX = HEADER_GUTTER + col * TILE_SIZE + TILE_SIZE / 2;
      ctx.fillStyle = '#9aa7bd';
      ctx.fillText(`${col}`, centerX, HEADER_GUTTER / 2);
    }

    for (let row = 0; row < BATTLE_GRID_SIZE; row += 1) {
      const centerY = HEADER_GUTTER + row * TILE_SIZE + TILE_SIZE / 2;
      if (isEnemyDeploymentRow(row)) {
        ctx.fillStyle = '#ef9a9a';
      } else if (isPlayerDeploymentRow(row)) {
        ctx.fillStyle = '#90caf9';
      } else {
        ctx.fillStyle = '#9aa7bd';
      }
      ctx.fillText(`R${row}`, HEADER_GUTTER / 2, centerY);
    }
  }

  private isTileInBounds(
    col: number,
    row: number,
    bounds: {
      readonly minCol: number;
      readonly maxCol: number;
      readonly minRow: number;
      readonly maxRow: number;
    } | null
  ): boolean {
    if (bounds === null) {
      return false;
    }
    return (
      col >= bounds.minCol &&
      col <= bounds.maxCol &&
      row >= bounds.minRow &&
      row <= bounds.maxRow
    );
  }

  private drawGridTiles(
    state: BattleState,
    hoveredTile: GridPosition | null,
    auraBounds: AuraBounds | null,
    enemyAuraBounds: EnemyAuraBounds | null,
    moveHighlights: readonly GridPosition[],
    attackTargets: readonly BoardPiece[]
  ): void {
    const ctx = this.context;
    const hasSelectionInDeployment =
      state.phase === 'deployment' && state.selectedPieceId !== null;

    for (let row = 0; row < BATTLE_GRID_SIZE; row += 1) {
      for (let col = 0; col < BATTLE_GRID_SIZE; col += 1) {
        const tileX = HEADER_GUTTER + col * TILE_SIZE;
        const tileY = HEADER_GUTTER + row * TILE_SIZE;
        const isLightTile = (row + col) % 2 === 0;

        ctx.fillStyle = isLightTile ? '#1d2838' : '#151d2a';
        ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);

        if (state.phase === 'deployment') {
          if (isEnemyDeploymentRow(row)) {
            ctx.fillStyle = 'rgba(198, 40, 40, 0.12)';
            ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
          } else if (isPlayerDeploymentRow(row)) {
            ctx.fillStyle = hasSelectionInDeployment
              ? 'rgba(74, 144, 217, 0.24)'
              : 'rgba(74, 144, 217, 0.13)';
            ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
          }
        }

        if (this.isTileInBounds(col, row, enemyAuraBounds)) {
          ctx.fillStyle = 'rgba(220, 38, 86, 0.09)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        if (this.isTileInBounds(col, row, auraBounds)) {
          ctx.fillStyle = 'rgba(255, 213, 79, 0.085)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        const currentPosition: GridPosition = { x: col, y: row };
        const isMoveTile = moveHighlights.some((tile) =>
          isSamePosition(tile, currentPosition)
        );
        const isAttackTile = attackTargets.some((target) =>
          isSamePosition(target.position, currentPosition)
        );

        if (isMoveTile) {
          ctx.fillStyle = 'rgba(33, 150, 243, 0.32)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        if (isAttackTile) {
          ctx.fillStyle = 'rgba(231, 76, 60, 0.36)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        const pieceOnTile = state.pieces.find((piece) =>
          isSamePosition(piece.position, currentPosition)
        );
        const isSelectedTile =
          pieceOnTile !== undefined && pieceOnTile.id === state.selectedPieceId;

        if (isSelectedTile) {
          ctx.fillStyle = 'rgba(212, 155, 53, 0.28)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        ctx.strokeStyle = '#263449';
        ctx.lineWidth = 1;
        ctx.strokeRect(tileX + 0.5, tileY + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        if (isMoveTile) {
          ctx.strokeStyle = '#42a5f5';
          ctx.lineWidth = 2;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);

          ctx.beginPath();
          ctx.arc(tileX + TILE_SIZE / 2, tileY + TILE_SIZE / 2, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(144, 202, 249, 0.9)';
          ctx.fill();
        }

        if (isAttackTile) {
          ctx.strokeStyle = '#ff5252';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          this.drawAttackTargetCorners(tileX, tileY);
        }

        if (hasSelectionInDeployment && isPlayerDeploymentRow(row) && !isSelectedTile) {
          ctx.strokeStyle = 'rgba(124, 200, 255, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        if (hoveredTile !== null && hoveredTile.x === col && hoveredTile.y === row) {
          if (isAttackTile) {
            ctx.strokeStyle = '#ff8a80';
          } else if (isMoveTile) {
            ctx.strokeStyle = '#90caf9';
          } else if (state.phase === 'deployment' && isPlayerDeploymentRow(row)) {
            ctx.strokeStyle = '#90caf9';
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
          }
          ctx.lineWidth = 2;
          ctx.strokeRect(tileX + 1.5, tileY + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
        }

        if (isSelectedTile) {
          ctx.strokeStyle = '#ffd54f';
          ctx.lineWidth = 3;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        ctx.font = '500 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(167, 179, 201, 0.45)';
        ctx.fillText(`${col},${row}`, tileX + 4, tileY + 3);
      }
    }
  }

  private drawAttackTargetCorners(tileX: number, tileY: number): void {
    const ctx = this.context;
    const inset = 5;
    const arm = 8;
    const left = tileX + inset;
    const right = tileX + TILE_SIZE - inset;
    const top = tileY + inset;
    const bottom = tileY + TILE_SIZE - inset;

    ctx.strokeStyle = '#ffaba3';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(left, top + arm);
    ctx.lineTo(left, top);
    ctx.lineTo(left + arm, top);

    ctx.moveTo(right - arm, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, top + arm);

    ctx.moveTo(left, bottom - arm);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left + arm, bottom);

    ctx.moveTo(right - arm, bottom);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right, bottom - arm);
    ctx.stroke();
  }

  private drawDeploymentZoneBorders(state: BattleState): void {
    if (state.phase !== 'deployment') {
      return;
    }

    const ctx = this.context;
    const boardWidth = BATTLE_GRID_SIZE * TILE_SIZE;

    const enemyZoneTop = HEADER_GUTTER;
    const enemyZoneHeight = 2 * TILE_SIZE;
    ctx.strokeStyle = 'rgba(229, 115, 115, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(HEADER_GUTTER, enemyZoneTop, boardWidth, enemyZoneHeight);

    const playerZoneTop = HEADER_GUTTER + 6 * TILE_SIZE;
    const playerZoneHeight = 2 * TILE_SIZE;
    ctx.strokeStyle = 'rgba(100, 181, 246, 0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(HEADER_GUTTER, playerZoneTop, boardWidth, playerZoneHeight);
  }

  private drawEnemyAuraOutline(enemyAuraBounds: EnemyAuraBounds | null): void {
    if (enemyAuraBounds === null) {
      return;
    }

    const ctx = this.context;
    const auraX = HEADER_GUTTER + enemyAuraBounds.minCol * TILE_SIZE;
    const auraY = HEADER_GUTTER + enemyAuraBounds.minRow * TILE_SIZE;
    const auraWidth = (enemyAuraBounds.maxCol - enemyAuraBounds.minCol + 1) * TILE_SIZE;
    const auraHeight = (enemyAuraBounds.maxRow - enemyAuraBounds.minRow + 1) * TILE_SIZE;

    ctx.save();
    ctx.strokeStyle = 'rgba(220, 38, 86, 0.28)';
    ctx.lineWidth = 5;
    ctx.strokeRect(auraX + 2.5, auraY + 2.5, auraWidth - 5, auraHeight - 5);

    ctx.setLineDash([7, 4]);
    ctx.strokeStyle = '#e53967';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(auraX + 2.5, auraY + 2.5, auraWidth - 5, auraHeight - 5);
    ctx.restore();
  }

  private drawHeroAuraOutline(auraBounds: AuraBounds | null): void {
    if (auraBounds === null) {
      return;
    }

    const ctx = this.context;
    const auraX = HEADER_GUTTER + auraBounds.minCol * TILE_SIZE;
    const auraY = HEADER_GUTTER + auraBounds.minRow * TILE_SIZE;
    const auraWidth = (auraBounds.maxCol - auraBounds.minCol + 1) * TILE_SIZE;
    const auraHeight = (auraBounds.maxRow - auraBounds.minRow + 1) * TILE_SIZE;

    ctx.save();
    ctx.strokeStyle = 'rgba(212, 155, 53, 0.28)';
    ctx.lineWidth = 5;
    ctx.strokeRect(auraX + 1.5, auraY + 1.5, auraWidth - 3, auraHeight - 3);

    ctx.strokeStyle = '#d49b35';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(auraX + 1.5, auraY + 1.5, auraWidth - 3, auraHeight - 3);
    ctx.restore();
  }

  private drawLastActionMarkers(state: BattleState): void {
    if (
      state.phase === 'deployment' ||
      state.lastAction === null ||
      state.selectedPieceId !== null
    ) {
      return;
    }

    const ctx = this.context;
    const action = state.lastAction;

    if (!isSamePosition(action.from, action.to)) {
      const fromX = HEADER_GUTTER + action.from.x * TILE_SIZE;
      const fromY = HEADER_GUTTER + action.from.y * TILE_SIZE;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle =
        action.side === 'enemy'
          ? 'rgba(255, 167, 38, 0.55)'
          : 'rgba(129, 212, 250, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(fromX + 3, fromY + 3, TILE_SIZE - 6, TILE_SIZE - 6);
      ctx.restore();
    }

    const toX = HEADER_GUTTER + action.to.x * TILE_SIZE;
    const toY = HEADER_GUTTER + action.to.y * TILE_SIZE;
    ctx.strokeStyle =
      action.side === 'enemy'
        ? 'rgba(255, 183, 77, 0.78)'
        : 'rgba(129, 212, 250, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(toX + 3, toY + 3, TILE_SIZE - 6, TILE_SIZE - 6);

    if (action.attackedPosition !== null) {
      const targetX = HEADER_GUTTER + action.attackedPosition.x * TILE_SIZE;
      const targetY = HEADER_GUTTER + action.attackedPosition.y * TILE_SIZE;
      ctx.strokeStyle = 'rgba(255, 82, 82, 0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(targetX + 3, targetY + 3, TILE_SIZE - 6, TILE_SIZE - 6);
    }
  }

  private drawPiece(
    piece: BoardPiece,
    isSelected: boolean,
    isBlocked: boolean,
    isAttackTarget: boolean
  ): void {
    const ctx = this.context;
    const tileX = HEADER_GUTTER + piece.position.x * TILE_SIZE;
    const tileY = HEADER_GUTTER + piece.position.y * TILE_SIZE;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 6;

    const strokeColor = isSelected
      ? '#ffd54f'
      : isAttackTarget
        ? '#ff5252'
        : piece.side === 'player'
          ? '#e3f2fd'
          : '#ff8a80';

    ctx.save();
    if (isBlocked) {
      ctx.globalAlpha = 0.45;
    }

    if (piece.kind === 'hero') {
      this.drawHeroCircle(centerX, centerY, piece.color, strokeColor, piece.side);
    } else if (piece.unitType === 'dwarf') {
      this.drawSquareShape(centerX, centerY, 34, piece.color, strokeColor);
    } else if (piece.unitType === 'elf') {
      this.drawCircleShape(centerX, centerY, 17, piece.color, strokeColor);
    } else {
      this.drawTriangleShape(centerX, centerY, 36, piece.color, strokeColor, piece.side);
    }

    ctx.font = '700 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0d1017';
    ctx.strokeText(piece.label, centerX, centerY + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(piece.label, centerX, centerY + 1);
    ctx.restore();

    if (piece.activeAuraHeroId !== null) {
      this.drawAuraBuffDiamond(tileX + 9, tileY + 21, '#ffd54f');
    } else if (piece.activeEnemyAuraDmgBonus > 0) {
      this.drawAuraBuffDiamond(tileX + 9, tileY + 21, '#ff4d79');
    }

    if (isBlocked) {
      this.drawAntiSpamLockBadge(tileX + TILE_SIZE - 12, tileY + 12);
    }

    this.drawHealthBar(tileX, tileY, piece);
  }

  private drawAuraBuffDiamond(centerX: number, centerY: number, fillColor: string): void {
    const ctx = this.context;
    const radius = 4.5;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY - radius);
    ctx.lineTo(centerX + radius, centerY);
    ctx.lineTo(centerX, centerY + radius);
    ctx.lineTo(centerX - radius, centerY);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#0d1017';
    ctx.stroke();
  }

  private drawAntiSpamLockBadge(centerX: number, centerY: number): void {
    const ctx = this.context;

    ctx.beginPath();
    ctx.arc(centerX, centerY, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#10141f';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffb74d';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY - 1.5, 2.8, Math.PI, 0);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffe082';
    ctx.stroke();

    ctx.fillStyle = '#ffe082';
    ctx.fillRect(centerX - 3.8, centerY - 1, 7.6, 5.4);

    ctx.fillStyle = '#10141f';
    ctx.fillRect(centerX - 0.8, centerY + 0.8, 1.6, 2.4);
  }

  private drawHeroCircle(
    centerX: number,
    centerY: number,
    fillColor: string,
    strokeColor: string,
    side: 'player' | 'enemy'
  ): void {
    const ctx = this.context;

    ctx.beginPath();
    ctx.arc(centerX, centerY, 21, 0, Math.PI * 2);
    ctx.fillStyle = side === 'player' ? 'rgba(255, 213, 79, 0.22)' : 'rgba(239, 83, 80, 0.24)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 18, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
  }

  private drawSquareShape(
    centerX: number,
    centerY: number,
    size: number,
    fillColor: string,
    strokeColor: string
  ): void {
    const ctx = this.context;
    const half = size / 2;
    ctx.fillStyle = fillColor;
    ctx.fillRect(centerX - half, centerY - half, size, size);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = strokeColor;
    ctx.strokeRect(centerX - half, centerY - half, size, size);
  }

  private drawCircleShape(
    centerX: number,
    centerY: number,
    radius: number,
    fillColor: string,
    strokeColor: string
  ): void {
    const ctx = this.context;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
  }

  private drawTriangleShape(
    centerX: number,
    centerY: number,
    size: number,
    fillColor: string,
    strokeColor: string,
    side: 'player' | 'enemy'
  ): void {
    const ctx = this.context;
    const half = size / 2;

    ctx.beginPath();
    if (side === 'player') {
      ctx.moveTo(centerX, centerY - half);
      ctx.lineTo(centerX + half, centerY + half - 2);
      ctx.lineTo(centerX - half, centerY + half - 2);
    } else {
      ctx.moveTo(centerX - half, centerY - half + 2);
      ctx.lineTo(centerX + half, centerY - half + 2);
      ctx.lineTo(centerX, centerY + half);
    }
    ctx.closePath();

    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();
  }

  private drawHealthBar(tileX: number, tileY: number, piece: BoardPiece): void {
    const ctx = this.context;
    const barMarginX = 6;
    const barWidth = TILE_SIZE - barMarginX * 2;
    const barHeight = 9;
    const barX = tileX + barMarginX;
    const barY = tileY + TILE_SIZE - barHeight - 4;

    const hpRatio =
      piece.maxHp > 0 ? Math.max(0, Math.min(1, piece.currentHp / piece.maxHp)) : 0;

    ctx.fillStyle = '#0d121b';
    ctx.fillRect(barX, barY, barWidth, barHeight);

    ctx.fillStyle = piece.side === 'player' ? '#27ae60' : '#e74c3c';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barWidth - 2) * hpRatio), barHeight - 2);

    ctx.strokeStyle = piece.activeAuraHeroId === 'bastion' ? '#d49b35' : '#32445e';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX + 0.5, barY + 0.5, barWidth - 1, barHeight - 1);

    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3f6fc';
    ctx.fillText(`${piece.currentHp}/${piece.maxHp}`, barX + barWidth / 2, barY + barHeight / 2);
  }
}
