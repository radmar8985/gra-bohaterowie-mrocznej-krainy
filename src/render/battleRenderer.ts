import {
  BATTLE_GRID_SIZE,
  isEnemyDeploymentRow,
  isPlayerDeploymentRow,
  isSamePosition,
} from '../core/battle';
import { BattleState, BoardPiece, GridPosition } from '../core/types';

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
    const deviceScale = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(CANVAS_LOGICAL_SIZE * deviceScale);
    this.canvas.height = Math.round(CANVAS_LOGICAL_SIZE * deviceScale);
    this.canvas.style.width = `${CANVAS_LOGICAL_SIZE}px`;
    this.canvas.style.height = `${CANVAS_LOGICAL_SIZE}px`;
    this.context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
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
    this.configureCanvasResolution();
    const ctx = this.context;

    ctx.clearRect(0, 0, CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE);
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE);

    this.drawCoordinateHeaders();
    this.drawGridTiles(state, hoveredTile);
    this.drawDeploymentZoneBorders(state);

    for (const piece of state.pieces) {
      const isSelected = state.selectedPieceId === piece.id;
      this.drawPiece(piece, isSelected);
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

  private drawGridTiles(state: BattleState, hoveredTile: GridPosition | null): void {
    const ctx = this.context;
    const hasSelectionInDeployment =
      state.phase === 'deployment' && state.selectedPieceId !== null;

    for (let row = 0; row < BATTLE_GRID_SIZE; row += 1) {
      for (let col = 0; col < BATTLE_GRID_SIZE; col += 1) {
        const tileX = HEADER_GUTTER + col * TILE_SIZE;
        const tileY = HEADER_GUTTER + row * TILE_SIZE;
        const isLightTile = (row + col) % 2 === 0;

        ctx.fillStyle = isLightTile ? '#202636' : '#1a1f2c';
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

        const currentPosition: GridPosition = { x: col, y: row };
        const pieceOnTile = state.pieces.find((piece) =>
          isSamePosition(piece.position, currentPosition)
        );
        const isSelectedTile =
          pieceOnTile !== undefined && pieceOnTile.id === state.selectedPieceId;

        if (isSelectedTile) {
          ctx.fillStyle = 'rgba(255, 213, 79, 0.28)';
          ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
        }

        ctx.strokeStyle = '#2d3548';
        ctx.lineWidth = 1;
        ctx.strokeRect(tileX + 0.5, tileY + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        if (hasSelectionInDeployment && isPlayerDeploymentRow(row) && !isSelectedTile) {
          ctx.strokeStyle = 'rgba(124, 200, 255, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        if (hoveredTile !== null && hoveredTile.x === col && hoveredTile.y === row) {
          ctx.strokeStyle =
            state.phase === 'deployment' && isPlayerDeploymentRow(row)
              ? '#90caf9'
              : 'rgba(255, 255, 255, 0.35)';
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

  private drawPiece(piece: BoardPiece, isSelected: boolean): void {
    const ctx = this.context;
    const tileX = HEADER_GUTTER + piece.position.x * TILE_SIZE;
    const tileY = HEADER_GUTTER + piece.position.y * TILE_SIZE;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 6;

    const strokeColor = isSelected
      ? '#ffd54f'
      : piece.side === 'player'
        ? '#e3f2fd'
        : '#ff8a80';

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

    this.drawHealthBar(tileX, tileY, piece);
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

    const hpRatio = piece.maxHp > 0 ? Math.max(0, Math.min(1, piece.currentHp / piece.maxHp)) : 0;

    ctx.fillStyle = '#0f1219';
    ctx.fillRect(barX, barY, barWidth, barHeight);

    ctx.fillStyle = piece.side === 'player' ? '#43a047' : '#e53935';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barWidth - 2) * hpRatio), barHeight - 2);

    ctx.strokeStyle = '#3c465e';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX + 0.5, barY + 0.5, barWidth - 1, barHeight - 1);

    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3f6fc';
    ctx.fillText(`${piece.currentHp}/${piece.maxHp}`, barX + barWidth / 2, barY + barHeight / 2);
  }
}
