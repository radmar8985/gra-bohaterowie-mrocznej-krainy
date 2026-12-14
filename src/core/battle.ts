import { ARENA_1_FLOORS, HERO_DEFINITIONS, UNIT_DEFINITIONS } from '../data';
import {
  BattleState,
  BoardPiece,
  EnemyEncounterSpec,
  GridPosition,
  HeroId,
  UnitType,
} from './types';

export const BATTLE_GRID_SIZE = 8;
export const ENEMY_DEPLOYMENT_ROWS: readonly [number, number] = [0, 1];
export const PLAYER_DEPLOYMENT_ROWS: readonly [number, number] = [6, 7];

export function isWithinGrid(position: GridPosition): boolean {
  return (
    position.x >= 0 &&
    position.x < BATTLE_GRID_SIZE &&
    position.y >= 0 &&
    position.y < BATTLE_GRID_SIZE
  );
}

export function isPlayerDeploymentRow(row: number): boolean {
  return row === PLAYER_DEPLOYMENT_ROWS[0] || row === PLAYER_DEPLOYMENT_ROWS[1];
}

export function isEnemyDeploymentRow(row: number): boolean {
  return row === ENEMY_DEPLOYMENT_ROWS[0] || row === ENEMY_DEPLOYMENT_ROWS[1];
}

export function isSamePosition(first: GridPosition, second: GridPosition): boolean {
  return first.x === second.x && first.y === second.y;
}

export function getPieceAt(state: BattleState, position: GridPosition): BoardPiece | null {
  const found = state.pieces.find((piece) => isSamePosition(piece.position, position));
  return found ?? null;
}

export function getSelectedPiece(state: BattleState): BoardPiece | null {
  if (state.selectedPieceId === null) {
    return null;
  }
  const found = state.pieces.find((piece) => piece.id === state.selectedPieceId);
  return found ?? null;
}

function createPlayerHeroPiece(heroId: HeroId, position: GridPosition): BoardPiece {
  const definition = HERO_DEFINITIONS[heroId];
  return {
    id: `player-hero-${heroId}`,
    side: 'player',
    kind: 'hero',
    unitType: null,
    heroId,
    name: definition.name,
    code: definition.code,
    label: definition.code,
    color: definition.color,
    count: 1,
    currentHp: definition.baseHp,
    maxHp: definition.baseHp,
    dmg: definition.baseDmg,
    speed: definition.speed,
    range: definition.range,
    position,
  };
}

function createUnitStackPiece(
  side: 'player' | 'enemy',
  unitType: UnitType,
  count: number,
  position: GridPosition
): BoardPiece {
  const definition = UNIT_DEFINITIONS[unitType];
  const stackMaxHp = definition.baseHp * count;
  const stackDmg = definition.baseDmg * count;
  return {
    id: `${side}-unit-${unitType}`,
    side,
    kind: 'unit',
    unitType,
    heroId: null,
    name: definition.name,
    code: definition.code,
    label: `${definition.code}${count}`,
    color: definition.color,
    count,
    currentHp: stackMaxHp,
    maxHp: stackMaxHp,
    dmg: stackDmg,
    speed: definition.speed,
    range: definition.range,
    position,
  };
}

function createEnemyPiecesFromEncounter(encounter: EnemyEncounterSpec): BoardPiece[] {
  const enemyPositions: readonly GridPosition[] = [
    { x: 2, y: 1 },
    { x: 4, y: 0 },
    { x: 5, y: 1 },
    { x: 1, y: 0 },
  ];

  const heroPiece: BoardPiece = {
    id: `enemy-hero-${encounter.id}`,
    side: 'enemy',
    kind: 'hero',
    unitType: null,
    heroId: null,
    name: encounter.hero.name,
    code: encounter.hero.code,
    label: encounter.hero.code,
    color: '#C62828',
    count: 1,
    currentHp: encounter.hero.hp,
    maxHp: encounter.hero.hp,
    dmg: encounter.hero.dmg,
    speed: encounter.hero.speed,
    range: encounter.hero.range,
    position: { x: 3, y: 0 },
  };

  const unitPieces = encounter.units.map((unitStack, index) => {
    const fallbackPosition: GridPosition = { x: index % BATTLE_GRID_SIZE, y: 1 };
    const position = enemyPositions[index] ?? fallbackPosition;
    return createUnitStackPiece('enemy', unitStack.unitType, unitStack.count, position);
  });

  return [heroPiece, ...unitPieces];
}

export function createStarterTestBattleState(): BattleState {
  const starterEnemyEncounter = ARENA_1_FLOORS[0].boss;

  const playerPieces: BoardPiece[] = [
    createPlayerHeroPiece('warlord', { x: 3, y: 7 }),
    createUnitStackPiece('player', 'dwarf', 2, { x: 2, y: 6 }),
    createUnitStackPiece('player', 'elf', 1, { x: 4, y: 7 }),
    createUnitStackPiece('player', 'assassin', 1, { x: 5, y: 6 }),
  ];

  const enemyPieces = createEnemyPiecesFromEncounter(starterEnemyEncounter);

  return {
    gridSize: BATTLE_GRID_SIZE,
    phase: 'deployment',
    encounterTitle: `Starcie testowe — ${starterEnemyEncounter.label} (${starterEnemyEncounter.hero.name})`,
    pieces: [...enemyPieces, ...playerPieces],
    selectedPieceId: null,
    statusMessage:
      'Faza rozstawienia: kliknij swoją jednostkę lub bohatera, a następnie pole w rzędach 6–7.',
  };
}

export function handleBoardTileClick(state: BattleState, targetPosition: GridPosition): BattleState {
  if (!isWithinGrid(targetPosition)) {
    return state;
  }

  if (state.phase !== 'deployment') {
    return {
      ...state,
      statusMessage: 'Walka została rozpoczęta — rozstawienie jednostek jest już zablokowane.',
    };
  }

  const clickedPiece = getPieceAt(state, targetPosition);
  const selectedPiece = getSelectedPiece(state);

  if (selectedPiece === null) {
    if (clickedPiece !== null && clickedPiece.side === 'player') {
      return {
        ...state,
        selectedPieceId: clickedPiece.id,
        statusMessage: `Wybrano: ${clickedPiece.name} (${clickedPiece.label}). Kliknij docelowe pole w rzędach 6–7.`,
      };
    }

    if (clickedPiece !== null && clickedPiece.side === 'enemy') {
      return {
        ...state,
        statusMessage: 'To figura wroga. Wybierz własną jednostkę lub bohatera w rzędach 6–7.',
      };
    }

    return {
      ...state,
      statusMessage: 'Kliknij swoją jednostkę lub bohatera w rzędach 6–7, aby zmienić ustawienie.',
    };
  }

  if (clickedPiece !== null && clickedPiece.id === selectedPiece.id) {
    return {
      ...state,
      selectedPieceId: null,
      statusMessage: `Odznaczono: ${selectedPiece.name} (${selectedPiece.label}).`,
    };
  }

  if (!isPlayerDeploymentRow(targetPosition.y)) {
    return {
      ...state,
      statusMessage: 'Rozstawienie gracza jest dozwolone wyłącznie w rzędach 6 oraz 7.',
    };
  }

  if (clickedPiece === null) {
    const updatedPieces = state.pieces.map((piece) =>
      piece.id === selectedPiece.id ? { ...piece, position: targetPosition } : piece
    );

    return {
      ...state,
      pieces: updatedPieces,
      selectedPieceId: null,
      statusMessage: `Ustawiono ${selectedPiece.name} (${selectedPiece.label}) na polu (${targetPosition.x}, ${targetPosition.y}).`,
    };
  }

  if (clickedPiece.side === 'player') {
    const previousPosition = selectedPiece.position;
    const updatedPieces = state.pieces.map((piece) => {
      if (piece.id === selectedPiece.id) {
        return { ...piece, position: targetPosition };
      }
      if (piece.id === clickedPiece.id) {
        return { ...piece, position: previousPosition };
      }
      return piece;
    });

    return {
      ...state,
      pieces: updatedPieces,
      selectedPieceId: null,
      statusMessage: `Zamieniono miejscami: ${selectedPiece.name} (${selectedPiece.label}) oraz ${clickedPiece.name} (${clickedPiece.label}).`,
    };
  }

  return state;
}

export function startCombatPhase(state: BattleState): BattleState {
  if (state.phase !== 'deployment') {
    return state;
  }

  return {
    ...state,
    phase: 'combat',
    selectedPieceId: null,
    statusMessage: 'Faza walki rozpoczęta! Rozstawienie jednostek zostało zatwierdzone.',
  };
}
