import { isSamePosition } from '../core/battle';
import { FloorRunState, GridPosition, MapTile, UnitType } from '../core/types';
import {
  FLOOR_MAP_HEIGHT,
  FLOOR_MAP_WIDTH,
  HERO_DEFINITIONS,
  UNIT_DEFINITIONS,
} from '../data';

const HEADER_GUTTER = 28;
const TRAILING_PADDING = 12;
const TILE_SIZE = 62;
const CANVAS_LOGICAL_WIDTH =
  HEADER_GUTTER + FLOOR_MAP_WIDTH * TILE_SIZE + TRAILING_PADDING;
const CANVAS_LOGICAL_HEIGHT =
  HEADER_GUTTER + FLOOR_MAP_HEIGHT * TILE_SIZE + TRAILING_PADDING;

export interface FloorMapRenderOptions {
  readonly hoveredTile: GridPosition | null;
  readonly previewPath: readonly GridPosition[] | null;
  readonly activeWalkPath: readonly GridPosition[] | null;
  readonly isWalking: boolean;
}

export class FloorMapCanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;

  public constructor(canvas: HTMLCanvasElement) {
    const renderingContext = canvas.getContext('2d');
    if (renderingContext === null) {
      throw new Error('Nie udało się zainicjalizować kontekstu Canvas 2D dla mapy piętra.');
    }
    this.canvas = canvas;
    this.context = renderingContext;
    this.configureCanvasResolution();
  }

  public configureCanvasResolution(): void {
    const parent = this.canvas.parentElement;
    const parentHeight = parent !== null ? parent.clientHeight : 0;
    const availableHeight = parentHeight > 120 ? parentHeight - 4 : window.innerHeight - 116;
    const maxWidthForBoard = Math.max(440, window.innerWidth - 452);

    const widthRatio = maxWidthForBoard / CANVAS_LOGICAL_WIDTH;
    const heightRatio = availableHeight / CANVAS_LOGICAL_HEIGHT;
    const displayScale = Math.max(0.55, Math.min(1, widthRatio, heightRatio));

    const displayWidth = Math.floor(CANVAS_LOGICAL_WIDTH * displayScale);
    const displayHeight = Math.floor(CANVAS_LOGICAL_HEIGHT * displayScale);

    const deviceScale = window.devicePixelRatio || 1;
    const backingScale = (displayWidth / CANVAS_LOGICAL_WIDTH) * deviceScale;

    this.canvas.width = Math.round(CANVAS_LOGICAL_WIDTH * backingScale);
    this.canvas.height = Math.round(CANVAS_LOGICAL_HEIGHT * backingScale);
    this.canvas.style.width = `${displayWidth}px`;
    this.canvas.style.height = `${displayHeight}px`;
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

    const scaleX = CANVAS_LOGICAL_WIDTH / bounds.width;
    const scaleY = CANVAS_LOGICAL_HEIGHT / bounds.height;
    const canvasX = (clientX - bounds.left) * scaleX;
    const canvasY = (clientY - bounds.top) * scaleY;

    const gridPixelX = canvasX - HEADER_GUTTER;
    const gridPixelY = canvasY - HEADER_GUTTER;

    if (gridPixelX < 0 || gridPixelY < 0) {
      return null;
    }

    const x = Math.floor(gridPixelX / TILE_SIZE);
    const y = Math.floor(gridPixelY / TILE_SIZE);

    if (x < 0 || x >= FLOOR_MAP_WIDTH || y < 0 || y >= FLOOR_MAP_HEIGHT) {
      return null;
    }

    return { x, y };
  }

  public render(state: FloorRunState, options: FloorMapRenderOptions): void {
    if (this.canvas.offsetParent !== null) {
      this.configureCanvasResolution();
    }

    const ctx = this.context;
    ctx.clearRect(0, 0, CANVAS_LOGICAL_WIDTH, CANVAS_LOGICAL_HEIGHT);
    ctx.fillStyle = '#0d121b';
    ctx.fillRect(0, 0, CANVAS_LOGICAL_WIDTH, CANVAS_LOGICAL_HEIGHT);

    this.drawCoordinateHeaders(state);

    const activePath = options.isWalking ? options.activeWalkPath : options.previewPath;

    for (let row = 0; row < state.height; row += 1) {
      for (let col = 0; col < state.width; col += 1) {
        const tile = state.tiles[row]?.[col];
        if (tile !== undefined) {
          this.drawBaseTile(tile, state.heroPosition);
        }
      }
    }

    this.drawPathOverlay(state, activePath, options);

    for (let row = 0; row < state.height; row += 1) {
      for (let col = 0; col < state.width; col += 1) {
        const tile = state.tiles[row]?.[col];
        if (tile !== undefined) {
          this.drawTileObject(tile, state.heroPosition);
        }
      }
    }

    this.drawPathRouteLine(state.heroPosition, activePath);
    this.drawPlayerHero(state);
  }

  private drawCoordinateHeaders(state: FloorRunState): void {
    const ctx = this.context;
    ctx.font = '600 11.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9aa7bd';

    for (let col = 0; col < state.width; col += 1) {
      const centerX = HEADER_GUTTER + col * TILE_SIZE + TILE_SIZE / 2;
      ctx.fillText(`${col}`, centerX, HEADER_GUTTER / 2);
    }

    for (let row = 0; row < state.height; row += 1) {
      const centerY = HEADER_GUTTER + row * TILE_SIZE + TILE_SIZE / 2;
      ctx.fillText(`R${row}`, HEADER_GUTTER / 2, centerY);
    }
  }

  private drawBaseTile(tile: MapTile, heroPosition: GridPosition): void {
    const ctx = this.context;
    const tileX = HEADER_GUTTER + tile.position.x * TILE_SIZE;
    const tileY = HEADER_GUTTER + tile.position.y * TILE_SIZE;
    const isLightTile = (tile.position.x + tile.position.y) % 2 === 0;

    if (tile.kind === 'mountain') {
      ctx.fillStyle = '#0e141d';
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
      this.drawMountainPeaks(tileX, tileY);
      ctx.strokeStyle = '#1b2636';
      ctx.lineWidth = 1;
      ctx.strokeRect(tileX + 0.5, tileY + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      return;
    }

    ctx.fillStyle = isLightTile ? '#1c2737' : '#151e2c';
    ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);

    if (tile.kind === 'start') {
      ctx.fillStyle = 'rgba(92, 169, 247, 0.08)';
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
      this.drawStartFloorMarker(tileX, tileY, isSamePosition(tile.position, heroPosition));
    } else if (tile.kind === 'gold') {
      ctx.fillStyle = 'rgba(212, 155, 53, 0.13)';
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
    } else if (tile.kind === 'spawner' && tile.spawnerUnitType !== null) {
      ctx.fillStyle = this.getSpawnerBackdropColor(tile.spawnerUnitType);
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
    } else if (tile.kind === 'enemy') {
      ctx.fillStyle = 'rgba(231, 76, 60, 0.14)';
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
    } else if (tile.kind === 'boss') {
      ctx.fillStyle = 'rgba(198, 40, 40, 0.22)';
      ctx.fillRect(tileX, tileY, TILE_SIZE, TILE_SIZE);
    }

    ctx.strokeStyle = tile.kind === 'boss' ? '#6d3038' : '#263449';
    ctx.lineWidth = 1;
    ctx.strokeRect(tileX + 0.5, tileY + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

    ctx.font = '500 9.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(167, 179, 201, 0.36)';
    ctx.fillText(`${tile.position.x},${tile.position.y}`, tileX + 4, tileY + 3);
  }

  private getSpawnerBackdropColor(unitType: UnitType): string {
    if (unitType === 'dwarf') {
      return 'rgba(74, 144, 217, 0.14)';
    }
    if (unitType === 'elf') {
      return 'rgba(76, 175, 80, 0.14)';
    }
    return 'rgba(156, 39, 176, 0.16)';
  }

  private drawMountainPeaks(tileX: number, tileY: number): void {
    const ctx = this.context;

    ctx.fillStyle = '#141c28';
    ctx.fillRect(tileX + 3, tileY + 3, TILE_SIZE - 6, TILE_SIZE - 6);

    ctx.beginPath();
    ctx.moveTo(tileX + 8, tileY + TILE_SIZE - 11);
    ctx.lineTo(tileX + 23, tileY + 18);
    ctx.lineTo(tileX + 38, tileY + TILE_SIZE - 11);
    ctx.closePath();
    ctx.fillStyle = '#263345';
    ctx.fill();
    ctx.strokeStyle = '#3b4e68';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tileX + 21, tileY + TILE_SIZE - 10);
    ctx.lineTo(tileX + 38, tileY + 12);
    ctx.lineTo(tileX + 54, tileY + TILE_SIZE - 10);
    ctx.closePath();
    ctx.fillStyle = '#314259';
    ctx.fill();
    ctx.strokeStyle = '#536b8a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tileX + 38, tileY + 12);
    ctx.lineTo(tileX + 32, tileY + 23);
    ctx.lineTo(tileX + 37, tileY + 21);
    ctx.lineTo(tileX + 41, tileY + 24);
    ctx.lineTo(tileX + 44, tileY + 22);
    ctx.closePath();
    ctx.fillStyle = '#8fa4c2';
    ctx.fill();
  }

  private drawStartFloorMarker(tileX: number, tileY: number, heroOnTile: boolean): void {
    const ctx = this.context;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - (heroOnTile ? 0 : 4);

    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, 17, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(126, 192, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    if (!heroOnTile) {
      this.drawTileBottomBadge(tileX, tileY, 'START', '#1a2d42', '#6ab5ff', '#cfe6ff');
    }
  }

  private drawPathOverlay(
    state: FloorRunState,
    activePath: readonly GridPosition[] | null,
    options: FloorMapRenderOptions
  ): void {
    const ctx = this.context;

    if (activePath !== null && activePath.length > 0) {
      const destination = activePath[activePath.length - 1];

      for (let index = 0; index < activePath.length; index += 1) {
        const step = activePath[index];
        if (step === undefined) {
          continue;
        }

        const tileX = HEADER_GUTTER + step.x * TILE_SIZE;
        const tileY = HEADER_GUTTER + step.y * TILE_SIZE;
        const isFinalStep = destination !== undefined && isSamePosition(step, destination);

        if (!isFinalStep) {
          ctx.fillStyle = 'rgba(47, 119, 189, 0.22)';
          ctx.fillRect(tileX + 1, tileY + 1, TILE_SIZE - 2, TILE_SIZE - 2);
          ctx.strokeStyle = 'rgba(92, 169, 247, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        } else {
          const targetTile = state.tiles[step.y]?.[step.x];
          const isHostile =
            targetTile !== undefined &&
            (targetTile.kind === 'enemy' || targetTile.kind === 'boss');
          const isPickup =
            targetTile !== undefined &&
            (targetTile.kind === 'gold' || targetTile.kind === 'spawner');

          if (isHostile) {
            ctx.fillStyle = 'rgba(231, 76, 60, 0.30)';
            ctx.fillRect(tileX + 1, tileY + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            ctx.strokeStyle = '#ff5252';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            this.drawTargetCorners(tileX, tileY, '#ffaba3');
          } else if (isPickup) {
            ctx.fillStyle = 'rgba(242, 193, 94, 0.24)';
            ctx.fillRect(tileX + 1, tileY + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            ctx.strokeStyle = '#f2c15e';
            ctx.lineWidth = 2.2;
            ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          } else {
            ctx.fillStyle = 'rgba(47, 119, 189, 0.30)';
            ctx.fillRect(tileX + 1, tileY + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            ctx.strokeStyle = '#6ab5ff';
            ctx.lineWidth = 2.2;
            ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          }
        }
      }
      return;
    }

    if (
      !options.isWalking &&
      options.hoveredTile !== null &&
      !isSamePosition(options.hoveredTile, state.heroPosition)
    ) {
      const tileX = HEADER_GUTTER + options.hoveredTile.x * TILE_SIZE;
      const tileY = HEADER_GUTTER + options.hoveredTile.y * TILE_SIZE;
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(231, 76, 60, 0.62)';
      ctx.lineWidth = 2;
      ctx.strokeRect(tileX + 2, tileY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.restore();
    }
  }

  private drawTargetCorners(tileX: number, tileY: number, color: string): void {
    const ctx = this.context;
    const inset = 5;
    const arm = 7;
    const left = tileX + inset;
    const right = tileX + TILE_SIZE - inset;
    const top = tileY + inset;
    const bottom = tileY + TILE_SIZE - inset;

    ctx.strokeStyle = color;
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

  private drawPathRouteLine(
    heroPosition: GridPosition,
    activePath: readonly GridPosition[] | null
  ): void {
    if (activePath === null || activePath.length === 0) {
      return;
    }

    const ctx = this.context;
    const points: GridPosition[] = [heroPosition, ...activePath];

    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      if (point === undefined) {
        continue;
      }
      const cx = HEADER_GUTTER + point.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = HEADER_GUTTER + point.y * TILE_SIZE + TILE_SIZE / 2 - 4;
      if (index === 0) {
        ctx.moveTo(cx, cy);
      } else {
        ctx.lineTo(cx, cy);
      }
    }
    ctx.strokeStyle = 'rgba(144, 202, 249, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    for (let index = 0; index < activePath.length - 1; index += 1) {
      const step = activePath[index];
      if (step === undefined) {
        continue;
      }
      const cx = HEADER_GUTTER + step.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = HEADER_GUTTER + step.y * TILE_SIZE + TILE_SIZE / 2 - 4;

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#90caf9';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#0d121b';
      ctx.stroke();
    }

    const finalStep = activePath[activePath.length - 1];
    if (finalStep !== undefined) {
      const badgeX = HEADER_GUTTER + finalStep.x * TILE_SIZE + TILE_SIZE - 11;
      const badgeY = HEADER_GUTTER + finalStep.y * TILE_SIZE + 11;
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#101824';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#7ec0ff';
      ctx.stroke();

      ctx.font = '800 9.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e3f2fd';
      ctx.fillText(`${activePath.length}`, badgeX, badgeY + 0.5);
    }
  }

  private drawTileObject(tile: MapTile, heroPosition: GridPosition): void {
    if (isSamePosition(tile.position, heroPosition)) {
      return;
    }

    const tileX = HEADER_GUTTER + tile.position.x * TILE_SIZE;
    const tileY = HEADER_GUTTER + tile.position.y * TILE_SIZE;

    if (tile.kind === 'gold') {
      this.drawGoldPileObject(tileX, tileY, tile.goldAmount ?? 0);
      return;
    }

    if (tile.kind === 'spawner' && tile.spawnerUnitType !== null) {
      this.drawSpawnerObject(tileX, tileY, tile.spawnerUnitType, tile.spawnerCount ?? 1);
      return;
    }

    if (tile.kind === 'enemy' && tile.encounter !== null) {
      this.drawRegularEnemyObject(tileX, tileY, tile.encounter.label);
      return;
    }

    if (tile.kind === 'boss' && tile.encounter !== null) {
      this.drawBossObject(tileX, tileY);
    }
  }

  private drawGoldPileObject(tileX: number, tileY: number, amount: number): void {
    const ctx = this.context;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 7;

    const coinOffsets: readonly [number, number, number][] = [
      [-8, 4, 8.5],
      [8, 4, 8.5],
      [0, -3, 9.5],
    ];

    for (const [dx, dy, radius] of coinOffsets) {
      ctx.beginPath();
      ctx.arc(centerX + dx, centerY + dy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#d49b35';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ffe082';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX + dx, centerY + dy, radius - 3, 0, Math.PI * 2);
      ctx.fillStyle = '#f2c15e';
      ctx.fill();
    }

    this.drawTileBottomBadge(tileX, tileY, `+${amount} zł`, '#2b2110', '#d49b35', '#ffe082');
  }

  private drawSpawnerObject(
    tileX: number,
    tileY: number,
    unitType: UnitType,
    count: number
  ): void {
    const ctx = this.context;
    const definition = UNIT_DEFINITIONS[unitType];
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 7;

    ctx.beginPath();
    ctx.arc(centerX, centerY, 17, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(13, 18, 27, 0.65)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = definition.color;
    ctx.stroke();

    if (unitType === 'dwarf') {
      const size = 22;
      ctx.fillStyle = definition.color;
      ctx.fillRect(centerX - size / 2, centerY - size / 2, size, size);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e3f2fd';
      ctx.strokeRect(centerX - size / 2, centerY - size / 2, size, size);
    } else if (unitType === 'elf') {
      ctx.beginPath();
      ctx.arc(centerX, centerY, 12, 0, Math.PI * 2);
      ctx.fillStyle = definition.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e8f5e9';
      ctx.stroke();
    } else {
      const half = 13;
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - half);
      ctx.lineTo(centerX + half, centerY + half - 2);
      ctx.lineTo(centerX - half, centerY + half - 2);
      ctx.closePath();
      ctx.fillStyle = definition.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f3e5f5';
      ctx.stroke();
    }

    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0d1017';
    ctx.strokeText(definition.code, centerX, centerY + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(definition.code, centerX, centerY + 1);

    this.drawTileBottomBadge(
      tileX,
      tileY,
      `+${count} ${definition.code}`,
      '#121d2b',
      definition.color,
      '#f2f6fc'
    );
  }

  private drawRegularEnemyObject(
    tileX: number,
    tileY: number,
    encounterLabel: string
  ): void {
    const ctx = this.context;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 7;
    const shortCode = encounterLabel.replace('Wróg ', '').trim();

    ctx.beginPath();
    ctx.moveTo(centerX, centerY - 15);
    ctx.lineTo(centerX + 15, centerY);
    ctx.lineTo(centerX, centerY + 15);
    ctx.lineTo(centerX - 15, centerY);
    ctx.closePath();
    ctx.fillStyle = '#b71c1c';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff8a80';
    ctx.stroke();

    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shortCode, centerX, centerY + 0.5);

    this.drawTileBottomBadge(
      tileX,
      tileY,
      `WRÓG ${shortCode}`,
      '#2d1216',
      '#e74c3c',
      '#ffcdd2'
    );
  }

  private drawBossObject(tileX: number, tileY: number): void {
    const ctx = this.context;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 7;

    ctx.strokeStyle = 'rgba(212, 155, 53, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(tileX + 3, tileY + 3, TILE_SIZE - 6, TILE_SIZE - 6);

    ctx.beginPath();
    ctx.arc(centerX, centerY, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#7f1019';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#ffd54f';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX - 9, centerY + 6);
    ctx.lineTo(centerX - 7, centerY - 6);
    ctx.lineTo(centerX - 2, centerY);
    ctx.lineTo(centerX, centerY - 8);
    ctx.lineTo(centerX + 2, centerY);
    ctx.lineTo(centerX + 7, centerY - 6);
    ctx.lineTo(centerX + 9, centerY + 6);
    ctx.closePath();
    ctx.fillStyle = '#f2c15e';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#261409';
    ctx.stroke();

    this.drawTileBottomBadge(tileX, tileY, 'BOSS', '#331117', '#ffd54f', '#ffe082');
  }

  private drawTileBottomBadge(
    tileX: number,
    tileY: number,
    text: string,
    bgColor: string,
    borderColor: string,
    textColor: string
  ): void {
    const ctx = this.context;
    const badgeMarginX = 5;
    const badgeWidth = TILE_SIZE - badgeMarginX * 2;
    const badgeHeight = 13;
    const badgeX = tileX + badgeMarginX;
    const badgeY = tileY + TILE_SIZE - badgeHeight - 4;

    ctx.fillStyle = bgColor;
    ctx.fillRect(badgeX, badgeY, badgeWidth, badgeHeight);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(badgeX + 0.5, badgeY + 0.5, badgeWidth - 1, badgeHeight - 1);

    ctx.font = '800 9.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.fillText(text, badgeX + badgeWidth / 2, badgeY + badgeHeight / 2 + 0.5);
  }

  private drawPlayerHero(state: FloorRunState): void {
    const ctx = this.context;
    const heroDefinition = HERO_DEFINITIONS[state.hero.heroId];
    const tileX = HEADER_GUTTER + state.heroPosition.x * TILE_SIZE;
    const tileY = HEADER_GUTTER + state.heroPosition.y * TILE_SIZE;
    const centerX = tileX + TILE_SIZE / 2;
    const centerY = tileY + TILE_SIZE / 2 - 6;

    ctx.beginPath();
    ctx.arc(centerX, centerY, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 213, 79, 0.24)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 16.5, 0, Math.PI * 2);
    ctx.fillStyle = heroDefinition.color;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#ffe082';
    ctx.stroke();

    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0d1017';
    ctx.strokeText(heroDefinition.code, centerX, centerY + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(heroDefinition.code, centerX, centerY + 0.5);

    const barMarginX = 6;
    const barWidth = TILE_SIZE - barMarginX * 2;
    const barHeight = 9;
    const barX = tileX + barMarginX;
    const barY = tileY + TILE_SIZE - barHeight - 4;
    const hpRatio =
      state.hero.maxHp > 0
        ? Math.max(0, Math.min(1, state.hero.currentHp / state.hero.maxHp))
        : 0;

    ctx.fillStyle = '#0d121b';
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = '#27ae60';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barWidth - 2) * hpRatio), barHeight - 2);
    ctx.strokeStyle = '#d49b35';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX + 0.5, barY + 0.5, barWidth - 1, barHeight - 1);

    ctx.font = '700 8.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3f6fc';
    ctx.fillText(
      `${state.hero.currentHp}/${state.hero.maxHp}`,
      barX + barWidth / 2,
      barY + barHeight / 2
    );
  }
}
