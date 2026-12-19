import {
  BARRACKS_STARTING_ARMY_BY_LEVEL,
  FLOOR_MAP_HEIGHT,
  FLOOR_MAP_TEMPLATES,
  FLOOR_MAP_WIDTH,
  HERO_DEFINITIONS,
  UNIT_DEFINITIONS,
  UNIT_TYPES_ORDER,
} from '../data';
import { getScaledFloorBalance } from './arenaScaling';
import { getPlayerHeroPiece, isSamePosition } from './battle';
import {
  BattleState,
  EnemyEncounterSpec,
  FloorBalanceSpec,
  FloorMapTemplate,
  FloorNumber,
  FloorRunState,
  GridPosition,
  HeroId,
  MapTile,
  RunHeroState,
  RunUnitStack,
  UnitType,
} from './types';

export const MAX_MAP_EVENT_LOG_ENTRIES = 5;

const MAP_ORTHOGONAL_DIRECTIONS: readonly GridPosition[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export interface CreateFloorRunOptions {
  readonly arenaNumber?: number;
  readonly floorNumber?: FloorNumber;
  readonly heroId?: HeroId;
  readonly randomSource?: () => number;
}

export interface MapStepOutcome {
  readonly state: FloorRunState;
  readonly triggeredEncounter: EnemyEncounterSpec | null;
}

function appendMapEventLog(
  currentLog: readonly string[],
  entries: readonly string[]
): readonly string[] {
  if (entries.length === 0) {
    return currentLog;
  }
  return [...currentLog, ...entries].slice(-MAX_MAP_EVENT_LOG_ENTRIES);
}

function rollRandomSpawnerUnitType(randomSource: () => number): UnitType {
  const index = Math.min(
    UNIT_TYPES_ORDER.length - 1,
    Math.max(0, Math.floor(randomSource() * UNIT_TYPES_ORDER.length))
  );
  return UNIT_TYPES_ORDER[index] ?? 'dwarf';
}

function createStarterArmyFromBarracksLevelZero(): RunUnitStack[] {
  const composition = BARRACKS_STARTING_ARMY_BY_LEVEL[0];
  const stacks: RunUnitStack[] = [];

  for (const unitType of UNIT_TYPES_ORDER) {
    const count = composition[unitType];
    if (count > 0) {
      const definition = UNIT_DEFINITIONS[unitType];
      const maxHp = definition.baseHp * count;
      stacks.push({
        unitType,
        count,
        currentHp: maxHp,
        maxHp,
      });
    }
  }

  return stacks;
}

function sortArmyStacks(stacks: readonly RunUnitStack[]): RunUnitStack[] {
  return [...stacks].sort(
    (first, second) =>
      UNIT_TYPES_ORDER.indexOf(first.unitType) - UNIT_TYPES_ORDER.indexOf(second.unitType)
  );
}

function createPlainTerrainTile(position: GridPosition): MapTile {
  return {
    position,
    kind: 'terrain',
    goldAmount: null,
    spawnerUnitType: null,
    spawnerCount: null,
    encounter: null,
  };
}

function replaceMapTileAt(
  tiles: readonly (readonly MapTile[])[],
  position: GridPosition,
  replacement: MapTile
): MapTile[][] {
  return tiles.map((row, rowIndex) =>
    rowIndex !== position.y
      ? [...row]
      : row.map((tile, colIndex) => (colIndex === position.x ? replacement : tile))
  );
}

function parseFloorMapTemplate(
  template: FloorMapTemplate,
  floorBalance: FloorBalanceSpec,
  randomSource: () => number
): {
  readonly tiles: MapTile[][];
  readonly startPosition: GridPosition;
} {
  if (template.rows.length !== FLOOR_MAP_HEIGHT || template.width !== FLOOR_MAP_WIDTH) {
    throw new Error(`Nieprawidłowy rozmiar szablonu mapy piętra ${template.floorNumber}.`);
  }

  let startPosition: GridPosition | null = null;
  let startCount = 0;
  let goldCount = 0;
  let spawnerCount = 0;
  let enemyACount = 0;
  let enemyBCount = 0;
  let bossCount = 0;

  const tiles: MapTile[][] = template.rows.map((rowString, y) => {
    if (rowString.length !== FLOOR_MAP_WIDTH) {
      throw new Error(
        `Wiersz ${y} szablonu piętra ${template.floorNumber} nie ma długości ${FLOOR_MAP_WIDTH}.`
      );
    }

    return Array.from(rowString).map((symbol, x): MapTile => {
      const position: GridPosition = { x, y };

      if (symbol === '#') {
        return {
          position,
          kind: 'mountain',
          goldAmount: null,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: null,
        };
      }

      if (symbol === 'S') {
        startCount += 1;
        startPosition = position;
        return {
          position,
          kind: 'start',
          goldAmount: null,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: null,
        };
      }

      if (symbol === 'G') {
        goldCount += 1;
        return {
          position,
          kind: 'gold',
          goldAmount: floorBalance.goldPerPile,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: null,
        };
      }

      if (symbol === 'U') {
        spawnerCount += 1;
        return {
          position,
          kind: 'spawner',
          goldAmount: null,
          spawnerUnitType: rollRandomSpawnerUnitType(randomSource),
          spawnerCount: floorBalance.unitsPerSpawner,
          encounter: null,
        };
      }

      if (symbol === 'A') {
        enemyACount += 1;
        return {
          position,
          kind: 'enemy',
          goldAmount: null,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: floorBalance.regularEnemies[0],
        };
      }

      if (symbol === 'B') {
        enemyBCount += 1;
        return {
          position,
          kind: 'enemy',
          goldAmount: null,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: floorBalance.regularEnemies[1],
        };
      }

      if (symbol === 'X') {
        bossCount += 1;
        return {
          position,
          kind: 'boss',
          goldAmount: null,
          spawnerUnitType: null,
          spawnerCount: null,
          encounter: floorBalance.boss,
        };
      }

      if (symbol === '.') {
        return createPlainTerrainTile(position);
      }

      throw new Error(`Nieznany symbol '${symbol}' w szablonie piętra ${template.floorNumber}.`);
    });
  });

  if (
    startPosition === null ||
    startCount !== 1 ||
    goldCount !== floorBalance.goldPileCount ||
    spawnerCount !== floorBalance.spawnerCount ||
    enemyACount !== 1 ||
    enemyBCount !== 1 ||
    bossCount !== 1
  ) {
    throw new Error(
      `Szablon mapy piętra ${template.floorNumber} nie spełnia wymaganych liczebności obiektów.`
    );
  }

  return {
    tiles,
    startPosition,
  };
}

export function isWithinFloorMap(
  position: GridPosition,
  width: number = FLOOR_MAP_WIDTH,
  height: number = FLOOR_MAP_HEIGHT
): boolean {
  return position.x >= 0 && position.x < width && position.y >= 0 && position.y < height;
}

export function getMapTileAt(state: FloorRunState, position: GridPosition): MapTile | null {
  if (!isWithinFloorMap(position, state.width, state.height)) {
    return null;
  }
  return state.tiles[position.y]?.[position.x] ?? null;
}

export function createFloorRunState(options: CreateFloorRunOptions = {}): FloorRunState {
  const arenaNumber = Math.max(1, Math.floor(options.arenaNumber ?? 1));
  const floorNumber = options.floorNumber ?? 1;
  const heroId = options.heroId ?? 'warlord';
  const randomSource = options.randomSource ?? Math.random;

  const template = FLOOR_MAP_TEMPLATES[floorNumber - 1];
  const floorBalance = getScaledFloorBalance(floorNumber, arenaNumber);
  const parsed = parseFloorMapTemplate(template, floorBalance, randomSource);
  const heroDefinition = HERO_DEFINITIONS[heroId];

  const hero: RunHeroState = {
    heroId,
    currentHp: heroDefinition.baseHp,
    maxHp: heroDefinition.baseHp,
  };

  return {
    arenaNumber,
    floorNumber,
    floorName: template.name,
    width: template.width,
    height: template.height,
    tiles: parsed.tiles,
    startPosition: parsed.startPosition,
    heroPosition: parsed.startPosition,
    hero,
    army: createStarterArmyFromBarracksLevelZero(),
    backpackGold: 0,
    eventLog: [
      `Arena ${arenaNumber} — Piętro ${floorNumber}: ${heroDefinition.name} rozpoczyna wyprawę.`,
    ],
    statusMessage: 'Kliknij osiągalne pole na mapie, aby wyruszyć bohaterem.',
    activeEncounterPosition: null,
    floorCleared: false,
  };
}

export function createNextFloorRunState(
  previousFloorState: FloorRunState,
  nextFloorNumber: 2 | 3,
  randomSource: () => number = Math.random
): FloorRunState {
  const template = FLOOR_MAP_TEMPLATES[nextFloorNumber - 1];
  const floorBalance = getScaledFloorBalance(nextFloorNumber, previousFloorState.arenaNumber);
  const parsed = parseFloorMapTemplate(template, floorBalance, randomSource);
  const heroDefinition = HERO_DEFINITIONS[previousFloorState.hero.heroId];

  return {
    arenaNumber: previousFloorState.arenaNumber,
    floorNumber: nextFloorNumber,
    floorName: template.name,
    width: template.width,
    height: template.height,
    tiles: parsed.tiles,
    startPosition: parsed.startPosition,
    heroPosition: parsed.startPosition,
    hero: { ...previousFloorState.hero },
    army: previousFloorState.army.map((stack) => ({ ...stack })),
    backpackGold: previousFloorState.backpackGold,
    eventLog: [
      `Arena ${previousFloorState.arenaNumber} — Piętro ${nextFloorNumber}: ${heroDefinition.name} wkracza na poziom „${template.name}”.`,
    ],
    statusMessage: `Wkraczasz na Piętro ${nextFloorNumber} (${template.name}). Kliknij osiągalne pole, aby ruszyć.`,
    activeEncounterPosition: null,
    floorCleared: false,
  };
}

export function findFloorMapPathBfs(
  state: FloorRunState,
  target: GridPosition
): GridPosition[] | null {
  if (!isWithinFloorMap(target, state.width, state.height)) {
    return null;
  }

  if (isSamePosition(state.heroPosition, target)) {
    return null;
  }

  const targetTile = getMapTileAt(state, target);
  if (targetTile === null || targetTile.kind === 'mountain') {
    return null;
  }

  const startKey = `${state.heroPosition.x},${state.heroPosition.y}`;
  const visited = new Set<string>([startKey]);
  const parentByKey = new Map<string, GridPosition>();
  const queue: GridPosition[] = [state.heroPosition];
  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const current = queue[queueIndex];
    queueIndex += 1;
    if (current === undefined) {
      break;
    }

    for (const direction of MAP_ORTHOGONAL_DIRECTIONS) {
      const next: GridPosition = {
        x: current.x + direction.x,
        y: current.y + direction.y,
      };

      if (!isWithinFloorMap(next, state.width, state.height)) {
        continue;
      }

      const nextKey = `${next.x},${next.y}`;
      if (visited.has(nextKey)) {
        continue;
      }

      const nextTile = getMapTileAt(state, next);
      if (nextTile === null || nextTile.kind === 'mountain') {
        continue;
      }

      visited.add(nextKey);
      parentByKey.set(nextKey, current);

      if (isSamePosition(next, target)) {
        const reconstructed: GridPosition[] = [];
        let cursor: GridPosition | undefined = next;

        while (cursor !== undefined && !isSamePosition(cursor, state.heroPosition)) {
          reconstructed.push(cursor);
          cursor = parentByKey.get(`${cursor.x},${cursor.y}`);
        }

        reconstructed.reverse();
        return reconstructed;
      }

      if (nextTile.kind === 'enemy' || nextTile.kind === 'boss') {
        continue;
      }

      queue.push(next);
    }
  }

  return null;
}

export function addUnitsFromSpawnerToArmy(
  currentArmy: readonly RunUnitStack[],
  unitType: UnitType,
  addedCount: number
): RunUnitStack[] {
  const unitDefinition = UNIT_DEFINITIONS[unitType];
  const addedBaseHp = unitDefinition.baseHp * addedCount;
  const existingStack = currentArmy.find((stack) => stack.unitType === unitType);

  if (existingStack !== undefined) {
    const updatedStacks = currentArmy.map((stack) =>
      stack.unitType !== unitType
        ? stack
        : {
            unitType,
            count: stack.count + addedCount,
            currentHp: stack.currentHp + addedBaseHp,
            maxHp: stack.maxHp + addedBaseHp,
          }
    );
    return sortArmyStacks(updatedStacks);
  }

  const nextStack: RunUnitStack = {
    unitType,
    count: addedCount,
    currentHp: addedBaseHp,
    maxHp: addedBaseHp,
  };

  return sortArmyStacks([...currentArmy, nextStack]);
}

export function advanceHeroStepOnMap(
  state: FloorRunState,
  stepPosition: GridPosition
): MapStepOutcome {
  const tile = getMapTileAt(state, stepPosition);
  if (tile === null || tile.kind === 'mountain') {
    return { state, triggeredEncounter: null };
  }

  if (tile.kind === 'gold') {
    const amount = tile.goldAmount ?? 0;
    const nextBackpackGold = state.backpackGold + amount;
    const nextTiles = replaceMapTileAt(
      state.tiles,
      stepPosition,
      createPlainTerrainTile(stepPosition)
    );
    const logEntry = `Zebrano złoto: +${amount} złota (razem w plecaku: ${nextBackpackGold}).`;

    return {
      state: {
        ...state,
        tiles: nextTiles,
        heroPosition: stepPosition,
        backpackGold: nextBackpackGold,
        eventLog: appendMapEventLog(state.eventLog, [logEntry]),
        statusMessage: `Zebrano kupkę złota (+${amount} złota).`,
      },
      triggeredEncounter: null,
    };
  }

  if (tile.kind === 'spawner' && tile.spawnerUnitType !== null) {
    const addedCount = tile.spawnerCount ?? 1;
    const unitDefinition = UNIT_DEFINITIONS[tile.spawnerUnitType];
    const addedHp = unitDefinition.baseHp * addedCount;
    const nextArmy = addUnitsFromSpawnerToArmy(state.army, tile.spawnerUnitType, addedCount);
    const nextTiles = replaceMapTileAt(
      state.tiles,
      stepPosition,
      createPlainTerrainTile(stepPosition)
    );
    const logEntry = `Spawner: dołączył +${addedCount} ${unitDefinition.name} (+${addedHp} HP).`;

    return {
      state: {
        ...state,
        tiles: nextTiles,
        heroPosition: stepPosition,
        army: nextArmy,
        eventLog: appendMapEventLog(state.eventLog, [logEntry]),
        statusMessage: `Do armii dołączył oddział: +${addedCount} ${unitDefinition.name}!`,
      },
      triggeredEncounter: null,
    };
  }

  if ((tile.kind === 'enemy' || tile.kind === 'boss') && tile.encounter !== null) {
    const encounter = tile.encounter;
    const logEntry = `Starcie: ${encounter.label} (${encounter.hero.name})!`;

    return {
      state: {
        ...state,
        heroPosition: stepPosition,
        activeEncounterPosition: stepPosition,
        eventLog: appendMapEventLog(state.eventLog, [logEntry]),
        statusMessage: `Rozpoczęto bitwę z oddziałem: ${encounter.label}!`,
      },
      triggeredEncounter: encounter,
    };
  }

  return {
    state: {
      ...state,
      heroPosition: stepPosition,
    },
    triggeredEncounter: null,
  };
}

export function applyBattleVictoryToFloorRun(
  state: FloorRunState,
  finalBattleState: BattleState,
  encounter: EnemyEncounterSpec
): FloorRunState {
  const playerHeroPiece = getPlayerHeroPiece(finalBattleState.pieces);
  const heroBaseMaxHp = state.hero.maxHp;
  const nextHeroCurrentHp =
    playerHeroPiece !== null
      ? Math.max(1, Math.min(heroBaseMaxHp, Math.round(playerHeroPiece.baseCurrentHp)))
      : 1;

  const survivingUnitPieces = finalBattleState.pieces.filter(
    (piece) =>
      piece.side === 'player' &&
      piece.kind === 'unit' &&
      piece.unitType !== null &&
      piece.currentHp > 0 &&
      piece.baseCurrentHp > 0
  );

  const nextArmy: RunUnitStack[] = sortArmyStacks(
    survivingUnitPieces.map((piece) => {
      const unitType = piece.unitType ?? 'dwarf';
      const definition = UNIT_DEFINITIONS[unitType];
      const baseMaxHpWithoutAura = definition.baseHp * piece.count;
      const clampedCurrentHpWithoutAura = Math.max(
        1,
        Math.min(baseMaxHpWithoutAura, Math.round(piece.baseCurrentHp))
      );

      return {
        unitType,
        count: piece.count,
        currentHp: clampedCurrentHpWithoutAura,
        maxHp: baseMaxHpWithoutAura,
      };
    })
  );

  const encounterPosition = state.activeEncounterPosition ?? state.heroPosition;
  const nextTiles = replaceMapTileAt(
    state.tiles,
    encounterPosition,
    createPlainTerrainTile(encounterPosition)
  );
  const nextBackpackGold = state.backpackGold + encounter.goldReward;
  const isFloorNowCleared = state.floorCleared || encounter.isBoss;

  const victoryLogEntry = encounter.isBoss
    ? `Zwycięstwo! ${encounter.label} pokonany (+${encounter.goldReward} złota). Piętro ukończone!`
    : `Pokonano ${encounter.label}: +${encounter.goldReward} złota (w plecaku: ${nextBackpackGold}).`;

  const nextStatusMessage = encounter.isBoss
    ? `Piętro ${state.floorNumber} oczyszczone! Pokonano ${encounter.label} (+${encounter.goldReward} złota).`
    : `Zwycięstwo nad ${encounter.label}! Zdobyto +${encounter.goldReward} złota.`;

  return {
    ...state,
    tiles: nextTiles,
    heroPosition: encounterPosition,
    hero: {
      ...state.hero,
      currentHp: nextHeroCurrentHp,
    },
    army: nextArmy,
    backpackGold: nextBackpackGold,
    eventLog: appendMapEventLog(state.eventLog, [victoryLogEntry]),
    statusMessage: nextStatusMessage,
    activeEncounterPosition: null,
    floorCleared: isFloorNowCleared,
  };
}

export function healFloorRunArmy(state: FloorRunState): FloorRunState {
  const healedArmy = state.army.map((stack) => ({
    ...stack,
    currentHp: stack.maxHp,
  }));
  const logEntry = '[DEV] Uleczono bohatera i całą żywą armię do pełnego HP.';

  return {
    ...state,
    hero: {
      ...state.hero,
      currentHp: state.hero.maxHp,
    },
    army: healedArmy,
    eventLog: appendMapEventLog(state.eventLog, [logEntry]),
    statusMessage: logEntry,
  };
}

export function addGoldToFloorRun(state: FloorRunState, amount: number): FloorRunState {
  const nextBackpackGold = state.backpackGold + amount;
  const logEntry = `[DEV] Dodano +${amount} złota do plecaka (razem: ${nextBackpackGold}).`;

  return {
    ...state,
    backpackGold: nextBackpackGold,
    eventLog: appendMapEventLog(state.eventLog, [logEntry]),
    statusMessage: logEntry,
  };
}

export function addOneOfEachUnitToFloorRun(state: FloorRunState): FloorRunState {
  let nextArmy: RunUnitStack[] = [...state.army];
  for (const unitType of UNIT_TYPES_ORDER) {
    nextArmy = addUnitsFromSpawnerToArmy(nextArmy, unitType, 1);
  }
  const logEntry = '[DEV] Dodano +1 Krasnolud, +1 Elf i +1 Asasyn do armii gracza.';

  return {
    ...state,
    army: nextArmy,
    eventLog: appendMapEventLog(state.eventLog, [logEntry]),
    statusMessage: logEntry,
  };
}
