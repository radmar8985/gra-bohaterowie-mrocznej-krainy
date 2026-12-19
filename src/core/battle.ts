import {
  ARENA_1_FLOORS,
  HERO_AURA_RADIUS_CHEBYSHEV,
  HERO_DEFINITIONS,
  UNIT_DEFINITIONS,
  UNIT_TYPES_ORDER,
} from '../data';
import {
  AuraBounds,
  BattleActionTrace,
  BattleSide,
  BattleState,
  BoardPiece,
  EnemyAuraBounds,
  EnemyEncounterSpec,
  FloorNumber,
  GridPosition,
  HeroId,
  RunHeroState,
  RunUnitStack,
  UnitType,
} from './types';

export const BATTLE_GRID_SIZE = 8;
export const ENEMY_DEPLOYMENT_ROWS: readonly [number, number] = [0, 1];
export const PLAYER_DEPLOYMENT_ROWS: readonly [number, number] = [6, 7];
export const MAX_ACTION_LOG_ENTRIES = 5;

const ORTHOGONAL_DIRECTIONS: readonly GridPosition[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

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

export function getManhattanDistance(first: GridPosition, second: GridPosition): number {
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y);
}

export function getChebyshevDistance(first: GridPosition, second: GridPosition): number {
  return Math.max(Math.abs(first.x - second.x), Math.abs(first.y - second.y));
}

export function isPositionInHeroAura(
  position: GridPosition,
  heroPosition: GridPosition
): boolean {
  return getChebyshevDistance(position, heroPosition) <= HERO_AURA_RADIUS_CHEBYSHEV;
}

export function getPieceById(
  pieces: readonly BoardPiece[],
  pieceId: string
): BoardPiece | null {
  const found = pieces.find((piece) => piece.id === pieceId);
  return found ?? null;
}

export function getPieceAt(state: BattleState, position: GridPosition): BoardPiece | null {
  const found = state.pieces.find((piece) => isSamePosition(piece.position, position));
  return found ?? null;
}

export function getSelectedPiece(state: BattleState): BoardPiece | null {
  if (state.selectedPieceId === null) {
    return null;
  }
  return getPieceById(state.pieces, state.selectedPieceId);
}

export function getPlayerHeroPiece(pieces: readonly BoardPiece[]): BoardPiece | null {
  const found = pieces.find((piece) => piece.side === 'player' && piece.kind === 'hero');
  return found ?? null;
}

export function getEnemyHeroPiece(pieces: readonly BoardPiece[]): BoardPiece | null {
  const found = pieces.find((piece) => piece.side === 'enemy' && piece.kind === 'hero');
  return found ?? null;
}

export function getPlayerHeroAuraBounds(state: BattleState): AuraBounds | null {
  const playerHero = getPlayerHeroPiece(state.pieces);
  if (playerHero === null || playerHero.heroId === null) {
    return null;
  }

  return {
    heroId: playerHero.heroId,
    center: playerHero.position,
    minCol: Math.max(0, playerHero.position.x - HERO_AURA_RADIUS_CHEBYSHEV),
    maxCol: Math.min(BATTLE_GRID_SIZE - 1, playerHero.position.x + HERO_AURA_RADIUS_CHEBYSHEV),
    minRow: Math.max(0, playerHero.position.y - HERO_AURA_RADIUS_CHEBYSHEV),
    maxRow: Math.min(BATTLE_GRID_SIZE - 1, playerHero.position.y + HERO_AURA_RADIUS_CHEBYSHEV),
  };
}

export function getEnemyHeroAuraBounds(state: BattleState): EnemyAuraBounds | null {
  const enemyHero = getEnemyHeroPiece(state.pieces);
  if (enemyHero === null || enemyHero.enemyAuraDmgBonus <= 0) {
    return null;
  }

  return {
    center: enemyHero.position,
    minCol: Math.max(0, enemyHero.position.x - HERO_AURA_RADIUS_CHEBYSHEV),
    maxCol: Math.min(BATTLE_GRID_SIZE - 1, enemyHero.position.x + HERO_AURA_RADIUS_CHEBYSHEV),
    minRow: Math.max(0, enemyHero.position.y - HERO_AURA_RADIUS_CHEBYSHEV),
    maxRow: Math.min(BATTLE_GRID_SIZE - 1, enemyHero.position.y + HERO_AURA_RADIUS_CHEBYSHEV),
    dmgBonus: enemyHero.enemyAuraDmgBonus,
  };
}

export function formatPieceDisplayName(piece: BoardPiece): string {
  return piece.kind === 'unit' ? `${piece.name} x${piece.count}` : piece.name;
}

function formatGridCoords(position: GridPosition): string {
  return `(${position.x},${position.y})`;
}

function appendActionLog(
  currentLog: readonly string[],
  entries: readonly string[]
): readonly string[] {
  if (entries.length === 0) {
    return currentLog;
  }
  return [...currentLog, ...entries].slice(-MAX_ACTION_LOG_ENTRIES);
}

export function recalculatePiecesWithAuras(pieces: readonly BoardPiece[]): BoardPiece[] {
  const playerHero = getPlayerHeroPiece(pieces);
  const enemyHero = getEnemyHeroPiece(pieces);

  return pieces.map((piece) => {
    const isBuffedAllyUnit =
      piece.side === 'player' &&
      piece.kind === 'unit' &&
      playerHero !== null &&
      playerHero.heroId !== null &&
      isPositionInHeroAura(piece.position, playerHero.position);

    if (isBuffedAllyUnit && playerHero !== null && playerHero.heroId !== null) {
      const heroDef = HERO_DEFINITIONS[playerHero.heroId];
      const effectiveDmg =
        heroDef.auraType === 'ally_dmg_bonus'
          ? Math.round(piece.baseDmg * (1 + heroDef.auraBaseValue))
          : piece.baseDmg;
      const effectiveMaxHp =
        heroDef.auraType === 'ally_max_hp_bonus'
          ? Math.round(piece.baseMaxHp * (1 + heroDef.auraBaseValue))
          : piece.baseMaxHp;
      const effectiveCurrentHp =
        piece.baseCurrentHp <= 0
          ? 0
          : Math.max(
              1,
              Math.min(
                effectiveMaxHp,
                Math.round((piece.baseCurrentHp / piece.baseMaxHp) * effectiveMaxHp)
              )
            );

      return {
        ...piece,
        dmg: effectiveDmg,
        maxHp: effectiveMaxHp,
        currentHp: effectiveCurrentHp,
        activeAuraHeroId: playerHero.heroId,
        activeEnemyAuraDmgBonus: 0,
      };
    }

    const isBuffedEnemyUnit =
      piece.side === 'enemy' &&
      piece.kind === 'unit' &&
      enemyHero !== null &&
      enemyHero.enemyAuraDmgBonus > 0 &&
      isPositionInHeroAura(piece.position, enemyHero.position);

    if (isBuffedEnemyUnit && enemyHero !== null) {
      const effectiveDmg = Math.round(piece.baseDmg * (1 + enemyHero.enemyAuraDmgBonus));
      const effectiveMaxHp = piece.baseMaxHp;
      const effectiveCurrentHp =
        piece.baseCurrentHp <= 0
          ? 0
          : Math.max(1, Math.min(effectiveMaxHp, Math.round(piece.baseCurrentHp)));

      return {
        ...piece,
        dmg: effectiveDmg,
        maxHp: effectiveMaxHp,
        currentHp: effectiveCurrentHp,
        activeAuraHeroId: null,
        activeEnemyAuraDmgBonus: enemyHero.enemyAuraDmgBonus,
      };
    }

    const effectiveMaxHp = piece.baseMaxHp;
    const effectiveCurrentHp =
      piece.baseCurrentHp <= 0
        ? 0
        : Math.max(1, Math.min(effectiveMaxHp, Math.round(piece.baseCurrentHp)));

    return {
      ...piece,
      dmg: piece.baseDmg,
      maxHp: effectiveMaxHp,
      currentHp: effectiveCurrentHp,
      activeAuraHeroId: null,
      activeEnemyAuraDmgBonus: 0,
    };
  });
}

function applyDamageToPiece(piece: BoardPiece, damage: number): BoardPiece | null {
  const nextCurrentHp = Math.max(0, piece.currentHp - damage);
  if (nextCurrentHp <= 0) {
    return null;
  }

  const nextBaseCurrentHp = (nextCurrentHp / piece.maxHp) * piece.baseMaxHp;
  return {
    ...piece,
    currentHp: nextCurrentHp,
    baseCurrentHp: nextBaseCurrentHp,
  };
}

function applyHerbalistEndOfTurnHeal(pieces: readonly BoardPiece[]): {
  readonly pieces: BoardPiece[];
  readonly healLogEntry: string | null;
} {
  const playerHero = getPlayerHeroPiece(pieces);
  if (playerHero === null || playerHero.heroId !== 'herbalist') {
    return { pieces: [...pieces], healLogEntry: null };
  }

  const healRatio = HERO_DEFINITIONS.herbalist.auraBaseValue;
  const healedUnitsSummary: string[] = [];

  const updatedPieces = pieces.map((piece) => {
    if (
      piece.side !== 'player' ||
      piece.kind !== 'unit' ||
      !isPositionInHeroAura(piece.position, playerHero.position) ||
      piece.currentHp >= piece.maxHp
    ) {
      return piece;
    }

    const healAmount = Math.max(1, Math.round(piece.maxHp * healRatio));
    const nextCurrentHp = Math.min(piece.maxHp, piece.currentHp + healAmount);
    const actualHealed = nextCurrentHp - piece.currentHp;

    if (actualHealed <= 0) {
      return piece;
    }

    const nextBaseCurrentHp = (nextCurrentHp / piece.maxHp) * piece.baseMaxHp;
    healedUnitsSummary.push(
      `${formatPieceDisplayName(piece)} +${actualHealed} HP (${nextCurrentHp}/${piece.maxHp})`
    );

    return {
      ...piece,
      currentHp: nextCurrentHp,
      baseCurrentHp: nextBaseCurrentHp,
    };
  });

  if (healedUnitsSummary.length === 0) {
    return { pieces: updatedPieces, healLogEntry: null };
  }

  return {
    pieces: recalculatePiecesWithAuras(updatedPieces),
    healLogEntry: `Aura Zielarza: ${healedUnitsSummary.join(', ')}.`,
  };
}

export function isPieceBlockedByAntiSpam(state: BattleState, piece: BoardPiece): boolean {
  if (state.phase !== 'combat') {
    return false;
  }

  const aliveSameSidePieces = state.pieces.filter(
    (candidate) => candidate.side === piece.side && candidate.currentHp > 0
  );
  if (aliveSameSidePieces.length <= 1) {
    return false;
  }

  return state.lastActedPieceIdBySide[piece.side] === piece.id;
}

export function getReachableMovePositionsForBoard(
  pieces: readonly BoardPiece[],
  mover: BoardPiece
): GridPosition[] {
  if (mover.speed <= 0) {
    return [];
  }

  const occupiedKeys = new Set<string>(
    pieces.map((piece) => `${piece.position.x},${piece.position.y}`)
  );
  const startKey = `${mover.position.x},${mover.position.y}`;
  const visitedKeys = new Set<string>([startKey]);
  const queue: Array<{ readonly position: GridPosition; readonly distance: number }> = [
    { position: mover.position, distance: 0 },
  ];
  const reachable: GridPosition[] = [];
  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const current = queue[queueIndex];
    queueIndex += 1;

    if (current.distance >= mover.speed) {
      continue;
    }

    for (const direction of ORTHOGONAL_DIRECTIONS) {
      const nextPosition: GridPosition = {
        x: current.position.x + direction.x,
        y: current.position.y + direction.y,
      };

      if (!isWithinGrid(nextPosition)) {
        continue;
      }

      const key = `${nextPosition.x},${nextPosition.y}`;
      if (visitedKeys.has(key) || occupiedKeys.has(key)) {
        continue;
      }

      visitedKeys.add(key);
      const nextDistance = current.distance + 1;
      reachable.push(nextPosition);

      if (nextDistance < mover.speed) {
        queue.push({ position: nextPosition, distance: nextDistance });
      }
    }
  }

  return reachable;
}

export function getReachableMovePositions(
  state: BattleState,
  piece: BoardPiece
): GridPosition[] {
  return getReachableMovePositionsForBoard(state.pieces, piece);
}

export function getAttackableTargetsFromPosition(
  pieces: readonly BoardPiece[],
  attacker: BoardPiece,
  fromPosition: GridPosition
): BoardPiece[] {
  return pieces.filter(
    (candidate) =>
      candidate.side !== attacker.side &&
      candidate.currentHp > 0 &&
      getManhattanDistance(fromPosition, candidate.position) <= attacker.range
  );
}

export function getSelectedPieceMoveHighlights(state: BattleState): GridPosition[] {
  if (
    state.phase !== 'combat' ||
    state.activeSide !== 'player' ||
    state.hasMovedThisTurn
  ) {
    return [];
  }

  const selectedPiece = getSelectedPiece(state);
  if (
    selectedPiece === null ||
    selectedPiece.side !== 'player' ||
    isPieceBlockedByAntiSpam(state, selectedPiece)
  ) {
    return [];
  }

  return getReachableMovePositions(state, selectedPiece);
}

export function getSelectedPieceAttackTargets(state: BattleState): BoardPiece[] {
  if (state.phase !== 'combat' || state.activeSide !== 'player') {
    return [];
  }

  const selectedPiece = getSelectedPiece(state);
  if (
    selectedPiece === null ||
    selectedPiece.side !== 'player' ||
    (!state.hasMovedThisTurn && isPieceBlockedByAntiSpam(state, selectedPiece))
  ) {
    return [];
  }

  return getAttackableTargetsFromPosition(state.pieces, selectedPiece, selectedPiece.position);
}

export function canPlayerSkipPostMoveAttack(state: BattleState): boolean {
  return (
    state.phase === 'combat' &&
    state.activeSide === 'player' &&
    state.hasMovedThisTurn &&
    state.selectedPieceId !== null
  );
}

function createPlayerHeroPiece(
  heroId: HeroId,
  position: GridPosition,
  currentHpOverride?: number,
  maxHpOverride?: number
): BoardPiece {
  const definition = HERO_DEFINITIONS[heroId];
  const baseMaxHp = maxHpOverride ?? definition.baseHp;
  const clampedCurrentHp =
    currentHpOverride !== undefined
      ? Math.max(1, Math.min(baseMaxHp, Math.round(currentHpOverride)))
      : baseMaxHp;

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
    baseMaxHp,
    baseCurrentHp: clampedCurrentHp,
    baseDmg: definition.baseDmg,
    currentHp: clampedCurrentHp,
    maxHp: baseMaxHp,
    dmg: definition.baseDmg,
    speed: definition.speed,
    range: definition.range,
    position,
    activeAuraHeroId: null,
    enemyAuraDmgBonus: 0,
    activeEnemyAuraDmgBonus: 0,
  };
}

function createUnitStackPiece(
  side: BattleSide,
  unitType: UnitType,
  count: number,
  position: GridPosition,
  currentHpOverride?: number,
  maxHpOverride?: number
): BoardPiece {
  const definition = UNIT_DEFINITIONS[unitType];
  const stackMaxHp = maxHpOverride ?? definition.baseHp * count;
  const clampedCurrentHp =
    currentHpOverride !== undefined
      ? Math.max(1, Math.min(stackMaxHp, Math.round(currentHpOverride)))
      : stackMaxHp;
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
    baseMaxHp: stackMaxHp,
    baseCurrentHp: clampedCurrentHp,
    baseDmg: stackDmg,
    currentHp: clampedCurrentHp,
    maxHp: stackMaxHp,
    dmg: stackDmg,
    speed: definition.speed,
    range: definition.range,
    position,
    activeAuraHeroId: null,
    enemyAuraDmgBonus: 0,
    activeEnemyAuraDmgBonus: 0,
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
    baseMaxHp: encounter.hero.hp,
    baseCurrentHp: encounter.hero.hp,
    baseDmg: encounter.hero.dmg,
    currentHp: encounter.hero.hp,
    maxHp: encounter.hero.hp,
    dmg: encounter.hero.dmg,
    speed: encounter.hero.speed,
    range: encounter.hero.range,
    position: { x: 3, y: 0 },
    activeAuraHeroId: null,
    enemyAuraDmgBonus: encounter.hero.auraDmgBonus,
    activeEnemyAuraDmgBonus: 0,
  };

  const unitPieces = encounter.units.map((unitStack, index) => {
    const fallbackPosition: GridPosition = { x: index % BATTLE_GRID_SIZE, y: 1 };
    const position = enemyPositions[index] ?? fallbackPosition;
    return createUnitStackPiece('enemy', unitStack.unitType, unitStack.count, position);
  });

  return [heroPiece, ...unitPieces];
}

export interface RunEncounterBattleOptions {
  readonly hero: RunHeroState;
  readonly army: readonly RunUnitStack[];
  readonly encounter: EnemyEncounterSpec;
  readonly arenaNumber: number;
  readonly floorNumber: FloorNumber;
}

export function createRunEncounterBattleState(
  options: RunEncounterBattleOptions
): BattleState {
  const playerUnitPositions: readonly GridPosition[] = [
    { x: 2, y: 6 },
    { x: 4, y: 7 },
    { x: 5, y: 6 },
    { x: 1, y: 7 },
  ];

  const heroPiece = createPlayerHeroPiece(
    options.hero.heroId,
    { x: 3, y: 7 },
    options.hero.currentHp,
    options.hero.maxHp
  );

  const livingStacks = options.army.filter(
    (stack) => stack.count > 0 && stack.currentHp > 0
  );

  const playerUnitPieces = livingStacks.map((stack, index) => {
    const fallbackPosition: GridPosition = { x: index % BATTLE_GRID_SIZE, y: 6 };
    const position = playerUnitPositions[index] ?? fallbackPosition;
    return createUnitStackPiece(
      'player',
      stack.unitType,
      stack.count,
      position,
      stack.currentHp,
      stack.maxHp
    );
  });

  const enemyPieces = createEnemyPiecesFromEncounter(options.encounter);
  const initialPieces = recalculatePiecesWithAuras([
    ...enemyPieces,
    heroPiece,
    ...playerUnitPieces,
  ]);

  return {
    gridSize: BATTLE_GRID_SIZE,
    phase: 'deployment',
    result: null,
    encounterTitle: `Arena ${options.arenaNumber} · Piętro ${options.floorNumber} — ${options.encounter.label} (${options.encounter.hero.name})`,
    selectedHeroId: options.hero.heroId,
    activeSide: 'player',
    turnNumber: 1,
    initialRoster: initialPieces,
    pieces: initialPieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    lastActedPieceIdBySide: {
      player: null,
      enemy: null,
    },
    lastAction: null,
    actionLog: [],
    statusMessage:
      'Faza rozstawienia: ustaw swoje oddziały w rzędach 6–7 i kliknij „Rozpocznij walkę”.',
  };
}

export function createStarterTestBattleState(heroId: HeroId = 'warlord'): BattleState {
  const starterEnemyEncounter = ARENA_1_FLOORS[0].boss;

  const playerPieces: BoardPiece[] = [
    createPlayerHeroPiece(heroId, { x: 3, y: 7 }),
    createUnitStackPiece('player', 'dwarf', 2, { x: 2, y: 6 }),
    createUnitStackPiece('player', 'elf', 1, { x: 4, y: 7 }),
    createUnitStackPiece('player', 'assassin', 1, { x: 5, y: 6 }),
  ];

  const enemyPieces = createEnemyPiecesFromEncounter(starterEnemyEncounter);
  const initialPieces = recalculatePiecesWithAuras([...enemyPieces, ...playerPieces]);

  return {
    gridSize: BATTLE_GRID_SIZE,
    phase: 'deployment',
    result: null,
    encounterTitle: `Starcie testowe — ${starterEnemyEncounter.label} (${starterEnemyEncounter.hero.name})`,
    selectedHeroId: heroId,
    activeSide: 'player',
    turnNumber: 1,
    initialRoster: initialPieces,
    pieces: initialPieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    lastActedPieceIdBySide: {
      player: null,
      enemy: null,
    },
    lastAction: null,
    actionLog: [],
    statusMessage:
      'Faza rozstawienia: wybierz testowego bohatera i ustaw swoje figury w rzędach 6–7.',
  };
}

export function selectDeploymentHero(state: BattleState, heroId: HeroId): BattleState {
  if (state.phase !== 'deployment' || state.selectedHeroId === heroId) {
    return state;
  }

  const currentHero = getPlayerHeroPiece(state.pieces);
  const heroPosition = currentHero !== null ? currentHero.position : { x: 3, y: 7 };
  const replacementHero = createPlayerHeroPiece(heroId, heroPosition);

  const replacedPieces = state.pieces.map((piece) =>
    piece.side === 'player' && piece.kind === 'hero' ? replacementHero : piece
  );
  const recalculatedPieces = recalculatePiecesWithAuras(replacedPieces);
  const wasHeroSelected = currentHero !== null && state.selectedPieceId === currentHero.id;
  const heroDef = HERO_DEFINITIONS[heroId];

  return {
    ...state,
    selectedHeroId: heroId,
    initialRoster: recalculatedPieces,
    pieces: recalculatedPieces,
    selectedPieceId: wasHeroSelected ? replacementHero.id : state.selectedPieceId,
    statusMessage: `Wybrano bohatera: ${heroDef.name} (${heroDef.code}) — ${heroDef.auraDescription}.`,
  };
}

export function startCombatPhase(state: BattleState): BattleState {
  if (state.phase !== 'deployment') {
    return state;
  }

  const recalculatedPieces = recalculatePiecesWithAuras(state.pieces);

  return {
    ...state,
    phase: 'combat',
    result: null,
    activeSide: 'player',
    turnNumber: 1,
    initialRoster: recalculatedPieces,
    pieces: recalculatedPieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    lastActedPieceIdBySide: {
      player: null,
      enemy: null,
    },
    lastAction: null,
    actionLog: ['Walka rozpoczęta! Tura 1 — ruch gracza.'],
    statusMessage:
      'Tura 1 (Gracz): wybierz swoją dostępną figurę, aby wykonać ruch lub zaatakować.',
  };
}

function handleDeploymentTileClick(
  state: BattleState,
  targetPosition: GridPosition
): BattleState {
  const clickedPiece = getPieceAt(state, targetPosition);
  const selectedPiece = getSelectedPiece(state);

  if (selectedPiece === null) {
    if (clickedPiece !== null && clickedPiece.side === 'player') {
      return {
        ...state,
        selectedPieceId: clickedPiece.id,
        statusMessage: `Wybrano: ${formatPieceDisplayName(clickedPiece)} (${clickedPiece.label}). Kliknij docelowe pole w rzędach 6–7.`,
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
      statusMessage: `Odznaczono: ${formatPieceDisplayName(selectedPiece)} (${selectedPiece.label}).`,
    };
  }

  if (!isPlayerDeploymentRow(targetPosition.y)) {
    return {
      ...state,
      statusMessage: 'Rozstawienie gracza jest dozwolone wyłącznie w rzędach 6 oraz 7.',
    };
  }

  if (clickedPiece === null) {
    const movedPieces = state.pieces.map((piece) =>
      piece.id === selectedPiece.id ? { ...piece, position: targetPosition } : piece
    );
    const recalculatedPieces = recalculatePiecesWithAuras(movedPieces);

    return {
      ...state,
      pieces: recalculatedPieces,
      selectedPieceId: null,
      statusMessage: `Ustawiono ${formatPieceDisplayName(selectedPiece)} na polu (${targetPosition.x}, ${targetPosition.y}).`,
    };
  }

  if (clickedPiece.side === 'player') {
    const previousPosition = selectedPiece.position;
    const swappedPieces = state.pieces.map((piece) => {
      if (piece.id === selectedPiece.id) {
        return { ...piece, position: targetPosition };
      }
      if (piece.id === clickedPiece.id) {
        return { ...piece, position: previousPosition };
      }
      return piece;
    });
    const recalculatedPieces = recalculatePiecesWithAuras(swappedPieces);

    return {
      ...state,
      pieces: recalculatedPieces,
      selectedPieceId: null,
      statusMessage: `Zamieniono miejscami: ${formatPieceDisplayName(selectedPiece)} oraz ${formatPieceDisplayName(clickedPiece)}.`,
    };
  }

  return state;
}

function buildAttackLogEntry(
  turnNumber: number,
  sideLabel: string,
  attacker: BoardPiece,
  originPosition: GridPosition,
  targetBeforeHit: BoardPiece,
  targetAfterHit: BoardPiece | null,
  damageDealt: number
): string {
  const movedPart = isSamePosition(originPosition, attacker.position)
    ? ''
    : ` (${formatGridCoords(originPosition)} → ${formatGridCoords(attacker.position)})`;
  const attackerName = formatPieceDisplayName(attacker);
  const targetName = formatPieceDisplayName(targetBeforeHit);

  if (targetAfterHit === null) {
    return `T${turnNumber} ${sideLabel}: ${attackerName}${movedPart} zadaje ${damageDealt} obrażeń i pokonuje ${targetName}!`;
  }

  return `T${turnNumber} ${sideLabel}: ${attackerName}${movedPart} zadaje ${damageDealt} obrażeń ${targetName} (${targetAfterHit.currentHp}/${targetAfterHit.maxHp} HP).`;
}

function finalizePlayerTurn(
  state: BattleState,
  piecesAfterAction: readonly BoardPiece[],
  actedPieceId: string,
  lastAction: BattleActionTrace,
  turnActionLogEntry: string
): BattleState {
  const healResult = applyHerbalistEndOfTurnHeal(piecesAfterAction);
  const logAdditions =
    healResult.healLogEntry !== null
      ? [turnActionLogEntry, healResult.healLogEntry]
      : [turnActionLogEntry];

  return {
    ...state,
    activeSide: 'enemy',
    pieces: healResult.pieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    lastActedPieceIdBySide: {
      ...state.lastActedPieceIdBySide,
      player: actedPieceId,
    },
    lastAction,
    actionLog: appendActionLog(state.actionLog, logAdditions),
    statusMessage: `Tura ${state.turnNumber} (Wróg): przeciwnik wykonuje ruch...`,
  };
}

function executePlayerAttackAndCompleteTurn(
  state: BattleState,
  attacker: BoardPiece,
  originPosition: GridPosition,
  target: BoardPiece
): BattleState {
  const damageDealt = attacker.dmg;
  const damagedTarget = applyDamageToPiece(target, damageDealt);
  const nextPiecesRaw =
    damagedTarget === null
      ? state.pieces.filter((piece) => piece.id !== target.id)
      : state.pieces.map((piece) => (piece.id === target.id ? damagedTarget : piece));
  const recalculatedPieces = recalculatePiecesWithAuras(nextPiecesRaw);
  const updatedTarget =
    damagedTarget === null ? null : getPieceById(recalculatedPieces, target.id);

  const attackLog = buildAttackLogEntry(
    state.turnNumber,
    'Gracz',
    attacker,
    originPosition,
    target,
    updatedTarget,
    damageDealt
  );

  const actionTrace: BattleActionTrace = {
    actorId: attacker.id,
    side: 'player',
    from: originPosition,
    to: attacker.position,
    attackedPosition: target.position,
  };

  if (damagedTarget === null && target.kind === 'hero' && target.side === 'enemy') {
    const victoryEntry = `Zwycięstwo! Wrogi bohater ${target.name} został pokonany!`;
    return {
      ...state,
      phase: 'finished',
      result: 'victory',
      pieces: recalculatedPieces,
      selectedPieceId: null,
      hasMovedThisTurn: false,
      currentTurnOriginPosition: null,
      lastActedPieceIdBySide: {
        ...state.lastActedPieceIdBySide,
        player: attacker.id,
      },
      lastAction: actionTrace,
      actionLog: appendActionLog(state.actionLog, [attackLog, victoryEntry]),
      statusMessage: victoryEntry,
    };
  }

  return finalizePlayerTurn(state, recalculatedPieces, attacker.id, actionTrace, attackLog);
}

function handleCombatPlayerTileClick(
  state: BattleState,
  targetPosition: GridPosition
): BattleState {
  if (state.activeSide !== 'player') {
    return state;
  }

  const clickedPiece = getPieceAt(state, targetPosition);
  const selectedPiece = getSelectedPiece(state);

  if (state.hasMovedThisTurn) {
    if (selectedPiece === null) {
      return state;
    }

    const attackTargets = getAttackableTargetsFromPosition(
      state.pieces,
      selectedPiece,
      selectedPiece.position
    );
    const matchingTarget = attackTargets.find((target) =>
      isSamePosition(target.position, targetPosition)
    );

    if (matchingTarget !== undefined) {
      const originPosition = state.currentTurnOriginPosition ?? selectedPiece.position;
      return executePlayerAttackAndCompleteTurn(
        state,
        selectedPiece,
        originPosition,
        matchingTarget
      );
    }

    return {
      ...state,
      statusMessage:
        'Po wykonaniu ruchu możesz zaatakować wroga na czerwonym polu lub kliknąć „Zakończ turę”.',
    };
  }

  if (selectedPiece !== null) {
    const attackTargets = getAttackableTargetsFromPosition(
      state.pieces,
      selectedPiece,
      selectedPiece.position
    );
    const matchingTarget = attackTargets.find((target) =>
      isSamePosition(target.position, targetPosition)
    );

    if (matchingTarget !== undefined) {
      return executePlayerAttackAndCompleteTurn(
        state,
        selectedPiece,
        selectedPiece.position,
        matchingTarget
      );
    }

    const reachableMovePositions = getReachableMovePositions(state, selectedPiece);
    const isReachableMove = reachableMovePositions.some((position) =>
      isSamePosition(position, targetPosition)
    );

    if (isReachableMove) {
      const originPosition = selectedPiece.position;
      const movedPiecesRaw = state.pieces.map((piece) =>
        piece.id === selectedPiece.id ? { ...piece, position: targetPosition } : piece
      );
      const recalculatedPieces = recalculatePiecesWithAuras(movedPiecesRaw);
      const movedPiece = getPieceById(recalculatedPieces, selectedPiece.id);

      if (movedPiece === null) {
        return state;
      }

      const postMoveTargets = getAttackableTargetsFromPosition(
        recalculatedPieces,
        movedPiece,
        movedPiece.position
      );

      if (postMoveTargets.length > 0) {
        return {
          ...state,
          pieces: recalculatedPieces,
          selectedPieceId: movedPiece.id,
          hasMovedThisTurn: true,
          currentTurnOriginPosition: originPosition,
          lastAction: {
            actorId: movedPiece.id,
            side: 'player',
            from: originPosition,
            to: movedPiece.position,
            attackedPosition: null,
          },
          statusMessage: `${formatPieceDisplayName(movedPiece)} przemieścił się na ${formatGridCoords(movedPiece.position)}. Wybierz czerwony cel ataku lub kliknij „Zakończ turę”.`,
        };
      }

      const moveLog = `T${state.turnNumber} Gracz: ${formatPieceDisplayName(movedPiece)} przemieszcza się (${formatGridCoords(originPosition)} → ${formatGridCoords(movedPiece.position)}).`;
      const actionTrace: BattleActionTrace = {
        actorId: movedPiece.id,
        side: 'player',
        from: originPosition,
        to: movedPiece.position,
        attackedPosition: null,
      };

      return finalizePlayerTurn(
        state,
        recalculatedPieces,
        movedPiece.id,
        actionTrace,
        moveLog
      );
    }
  }

  if (clickedPiece !== null && clickedPiece.side === 'player') {
    if (selectedPiece !== null && clickedPiece.id === selectedPiece.id) {
      return {
        ...state,
        selectedPieceId: null,
        statusMessage: `Odznaczono: ${formatPieceDisplayName(selectedPiece)}. Wybierz figurę do działania.`,
      };
    }

    if (isPieceBlockedByAntiSpam(state, clickedPiece)) {
      return {
        ...state,
        statusMessage: `${formatPieceDisplayName(clickedPiece)} działał w poprzedniej turze i musi odpocząć (zasada anty-spamu). Wybierz inną figurę.`,
      };
    }

    const moveCount = getReachableMovePositions(state, clickedPiece).length;
    const targetCount = getAttackableTargetsFromPosition(
      state.pieces,
      clickedPiece,
      clickedPiece.position
    ).length;

    return {
      ...state,
      selectedPieceId: clickedPiece.id,
      statusMessage: `Wybrano: ${formatPieceDisplayName(clickedPiece)} — pola ruchu: ${moveCount}, cele w zasięgu: ${targetCount}.`,
    };
  }

  if (clickedPiece !== null && clickedPiece.side === 'enemy') {
    if (selectedPiece !== null) {
      return {
        ...state,
        statusMessage: `${formatPieceDisplayName(clickedPiece)} jest poza zasięgiem ataku wybranej figury.`,
      };
    }

    return {
      ...state,
      statusMessage: `To oddział wroga (${formatPieceDisplayName(clickedPiece)}). Kliknij własną dostępną figurę, aby wykonać ruch lub atak.`,
    };
  }

  if (selectedPiece !== null) {
    return {
      ...state,
      selectedPieceId: null,
      statusMessage: 'Odznaczono figurę. Wybierz własną jednostkę lub bohatera, aby wykonać akcję.',
    };
  }

  return {
    ...state,
    statusMessage: `Tura ${state.turnNumber} (Gracz): kliknij własną dostępną figurę na planszy.`,
  };
}

export function handleBoardTileClick(
  state: BattleState,
  targetPosition: GridPosition
): BattleState {
  if (!isWithinGrid(targetPosition)) {
    return state;
  }

  if (state.phase === 'deployment') {
    return handleDeploymentTileClick(state, targetPosition);
  }

  if (state.phase === 'combat') {
    return handleCombatPlayerTileClick(state, targetPosition);
  }

  return state;
}

export function skipPlayerPostMoveAttack(state: BattleState): BattleState {
  if (!canPlayerSkipPostMoveAttack(state)) {
    return state;
  }

  const selectedPiece = getSelectedPiece(state);
  if (selectedPiece === null) {
    return state;
  }

  const originPosition = state.currentTurnOriginPosition ?? selectedPiece.position;
  const moveLog = `T${state.turnNumber} Gracz: ${formatPieceDisplayName(selectedPiece)} przemieszcza się (${formatGridCoords(originPosition)} → ${formatGridCoords(selectedPiece.position)}) i pomija atak.`;
  const actionTrace: BattleActionTrace = {
    actorId: selectedPiece.id,
    side: 'player',
    from: originPosition,
    to: selectedPiece.position,
    attackedPosition: null,
  };

  return finalizePlayerTurn(state, state.pieces, selectedPiece.id, actionTrace, moveLog);
}

export function applyEnemyTurnAction(
  state: BattleState,
  pieceId: string,
  targetPosition: GridPosition,
  attackTargetId: string | null
): BattleState {
  if (state.phase !== 'combat' || state.activeSide !== 'enemy') {
    return state;
  }

  const actingPiece = getPieceById(state.pieces, pieceId);
  if (actingPiece === null || actingPiece.side !== 'enemy') {
    const nextTurn = state.turnNumber + 1;
    return {
      ...state,
      activeSide: 'player',
      turnNumber: nextTurn,
      statusMessage: `Tura ${nextTurn} (Gracz): wybierz swoją dostępną figurę.`,
    };
  }

  const originPosition = actingPiece.position;
  const movedPiecesRaw = isSamePosition(originPosition, targetPosition)
    ? [...state.pieces]
    : state.pieces.map((piece) =>
        piece.id === actingPiece.id ? { ...piece, position: targetPosition } : piece
      );
  const piecesAfterMove = recalculatePiecesWithAuras(movedPiecesRaw);
  const movedActor = getPieceById(piecesAfterMove, actingPiece.id);

  if (movedActor === null) {
    return state;
  }

  const targetPiece =
    attackTargetId !== null ? getPieceById(piecesAfterMove, attackTargetId) : null;
  const canAttackTarget =
    targetPiece !== null &&
    targetPiece.side === 'player' &&
    getManhattanDistance(movedActor.position, targetPiece.position) <= movedActor.range;

  if (canAttackTarget && targetPiece !== null) {
    const damageDealt = movedActor.dmg;
    const damagedTarget = applyDamageToPiece(targetPiece, damageDealt);
    const piecesAfterAttackRaw =
      damagedTarget === null
        ? piecesAfterMove.filter((piece) => piece.id !== targetPiece.id)
        : piecesAfterMove.map((piece) =>
            piece.id === targetPiece.id ? damagedTarget : piece
          );
    const recalculatedAfterAttack = recalculatePiecesWithAuras(piecesAfterAttackRaw);
    const updatedTarget =
      damagedTarget === null
        ? null
        : getPieceById(recalculatedAfterAttack, targetPiece.id);

    const attackLog = buildAttackLogEntry(
      state.turnNumber,
      'Wróg',
      movedActor,
      originPosition,
      targetPiece,
      updatedTarget,
      damageDealt
    );

    const actionTrace: BattleActionTrace = {
      actorId: movedActor.id,
      side: 'enemy',
      from: originPosition,
      to: movedActor.position,
      attackedPosition: targetPiece.position,
    };

    if (damagedTarget === null && targetPiece.kind === 'hero' && targetPiece.side === 'player') {
      const defeatEntry = `Porażka! Twój bohater ${targetPiece.name} poległ w walce.`;
      return {
        ...state,
        phase: 'finished',
        result: 'defeat',
        pieces: recalculatedAfterAttack,
        selectedPieceId: null,
        hasMovedThisTurn: false,
        currentTurnOriginPosition: null,
        lastActedPieceIdBySide: {
          ...state.lastActedPieceIdBySide,
          enemy: movedActor.id,
        },
        lastAction: actionTrace,
        actionLog: appendActionLog(state.actionLog, [attackLog, defeatEntry]),
        statusMessage: defeatEntry,
      };
    }

    const nextTurn = state.turnNumber + 1;
    return {
      ...state,
      activeSide: 'player',
      turnNumber: nextTurn,
      pieces: recalculatedAfterAttack,
      selectedPieceId: null,
      hasMovedThisTurn: false,
      currentTurnOriginPosition: null,
      lastActedPieceIdBySide: {
        ...state.lastActedPieceIdBySide,
        enemy: movedActor.id,
      },
      lastAction: actionTrace,
      actionLog: appendActionLog(state.actionLog, [attackLog]),
      statusMessage: `${attackLog} Teraz Tura ${nextTurn} (Gracz).`,
    };
  }

  const moveLog = `T${state.turnNumber} Wróg: ${formatPieceDisplayName(movedActor)} przemieszcza się (${formatGridCoords(originPosition)} → ${formatGridCoords(movedActor.position)}).`;
  const actionTrace: BattleActionTrace = {
    actorId: movedActor.id,
    side: 'enemy',
    from: originPosition,
    to: movedActor.position,
    attackedPosition: null,
  };
  const nextTurn = state.turnNumber + 1;

  return {
    ...state,
    activeSide: 'player',
    turnNumber: nextTurn,
    pieces: piecesAfterMove,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    lastActedPieceIdBySide: {
      ...state.lastActedPieceIdBySide,
      enemy: movedActor.id,
    },
    lastAction: actionTrace,
    actionLog: appendActionLog(state.actionLog, [moveLog]),
    statusMessage: `${moveLog} Teraz Tura ${nextTurn} (Gracz).`,
  };
}

function findFreePositionForPlayerReinforcement(
  pieces: readonly BoardPiece[]
): GridPosition | null {
  const occupiedKeys = new Set<string>(
    pieces.map((piece) => `${piece.position.x},${piece.position.y}`)
  );

  const preferredPositions: readonly GridPosition[] = [
    { x: 2, y: 6 },
    { x: 4, y: 7 },
    { x: 5, y: 6 },
    { x: 1, y: 7 },
    { x: 0, y: 6 },
    { x: 6, y: 7 },
    { x: 7, y: 6 },
    { x: 3, y: 6 },
  ];

  for (const position of preferredPositions) {
    if (!occupiedKeys.has(`${position.x},${position.y}`)) {
      return position;
    }
  }

  for (let row = BATTLE_GRID_SIZE - 1; row >= 0; row -= 1) {
    for (let col = 0; col < BATTLE_GRID_SIZE; col += 1) {
      if (!occupiedKeys.has(`${col},${row}`)) {
        return { x: col, y: row };
      }
    }
  }

  return null;
}

export function forceDevBattleVictory(state: BattleState): BattleState {
  if (state.phase === 'finished') {
    return state;
  }

  const enemyHero = getEnemyHeroPiece(state.pieces);
  const nextPiecesRaw =
    enemyHero !== null
      ? state.pieces.filter((piece) => piece.id !== enemyHero.id)
      : [...state.pieces];
  const recalculatedPieces = recalculatePiecesWithAuras(nextPiecesRaw);
  const victoryEntry =
    enemyHero !== null
      ? `[DEV] Zwycięstwo! HP wrogiego bohatera ${enemyHero.name} ustawiono na 0.`
      : '[DEV] Zwycięstwo! Wymuszono wygraną walki.';

  return {
    ...state,
    phase: 'finished',
    result: 'victory',
    pieces: recalculatedPieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    actionLog: appendActionLog(state.actionLog, [victoryEntry]),
    statusMessage: victoryEntry,
  };
}

export function forceDevBattleDefeat(state: BattleState): BattleState {
  if (state.phase === 'finished') {
    return state;
  }

  const playerHero = getPlayerHeroPiece(state.pieces);
  const nextPiecesRaw =
    playerHero !== null
      ? state.pieces.filter((piece) => piece.id !== playerHero.id)
      : [...state.pieces];
  const recalculatedPieces = recalculatePiecesWithAuras(nextPiecesRaw);
  const defeatEntry =
    playerHero !== null
      ? `[DEV] Porażka! HP bohatera gracza ${playerHero.name} ustawiono na 0.`
      : '[DEV] Porażka! Wymuszono przegraną walki.';

  return {
    ...state,
    phase: 'finished',
    result: 'defeat',
    pieces: recalculatedPieces,
    selectedPieceId: null,
    hasMovedThisTurn: false,
    currentTurnOriginPosition: null,
    actionLog: appendActionLog(state.actionLog, [defeatEntry]),
    statusMessage: defeatEntry,
  };
}

export function healPlayerPiecesInBattle(state: BattleState): BattleState {
  if (state.phase === 'finished') {
    return state;
  }

  const healedRaw = state.pieces.map((piece) => {
    if (piece.side !== 'player' || piece.currentHp <= 0) {
      return piece;
    }

    return {
      ...piece,
      baseCurrentHp: piece.baseMaxHp,
      currentHp: piece.maxHp,
    };
  });
  const recalculatedPieces = recalculatePiecesWithAuras(healedRaw);
  const logEntry = '[DEV] Uleczono bohatera i wszystkie żywe oddziały gracza do pełnego HP.';

  return {
    ...state,
    pieces: recalculatedPieces,
    actionLog: appendActionLog(state.actionLog, [logEntry]),
    statusMessage: logEntry,
  };
}

export function reinforcePlayerArmyInBattle(state: BattleState): BattleState {
  if (state.phase === 'finished') {
    return state;
  }

  let updatedPieces: BoardPiece[] = [...state.pieces];
  let updatedInitialRoster: BoardPiece[] = [...state.initialRoster];

  for (const unitType of UNIT_TYPES_ORDER) {
    const definition = UNIT_DEFINITIONS[unitType];
    const existingIndex = updatedPieces.findIndex(
      (piece) =>
        piece.side === 'player' &&
        piece.kind === 'unit' &&
        piece.unitType === unitType &&
        piece.currentHp > 0
    );

    if (existingIndex >= 0) {
      const existing = updatedPieces[existingIndex];
      if (existing !== undefined) {
        const nextCount = existing.count + 1;
        const nextBaseMaxHp = existing.baseMaxHp + definition.baseHp;
        const nextBaseCurrentHp = existing.baseCurrentHp + definition.baseHp;
        const nextBaseDmg = existing.baseDmg + definition.baseDmg;
        const upgradedPiece: BoardPiece = {
          ...existing,
          count: nextCount,
          label: `${definition.code}${nextCount}`,
          baseMaxHp: nextBaseMaxHp,
          baseCurrentHp: nextBaseCurrentHp,
          baseDmg: nextBaseDmg,
          maxHp: nextBaseMaxHp,
          currentHp: Math.round(nextBaseCurrentHp),
          dmg: nextBaseDmg,
        };
        updatedPieces = updatedPieces.map((piece, index) =>
          index === existingIndex ? upgradedPiece : piece
        );
        updatedInitialRoster = updatedInitialRoster.map((piece) =>
          piece.id === upgradedPiece.id ? upgradedPiece : piece
        );
      }
      continue;
    }

    const freePosition = findFreePositionForPlayerReinforcement(updatedPieces);
    if (freePosition === null) {
      continue;
    }

    const createdPiece = createUnitStackPiece('player', unitType, 1, freePosition);
    updatedPieces = [...updatedPieces, createdPiece];
    const rosterExists = updatedInitialRoster.some((piece) => piece.id === createdPiece.id);
    updatedInitialRoster = rosterExists
      ? updatedInitialRoster.map((piece) =>
          piece.id === createdPiece.id ? createdPiece : piece
        )
      : [...updatedInitialRoster, createdPiece];
  }

  const recalculatedPieces = recalculatePiecesWithAuras(updatedPieces);
  const logEntry = '[DEV] Dodano +1 Krasnolud, +1 Elf i +1 Asasyn do armii gracza.';

  return {
    ...state,
    initialRoster: updatedInitialRoster,
    pieces: recalculatedPieces,
    actionLog: appendActionLog(state.actionLog, [logEntry]),
    statusMessage: logEntry,
  };
}
