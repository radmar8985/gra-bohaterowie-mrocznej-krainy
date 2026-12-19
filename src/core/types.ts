export type UnitType = 'dwarf' | 'elf' | 'assassin';

export type UnitBoardCode = 'K' | 'E' | 'A';

export type HeroId = 'warlord' | 'bastion' | 'herbalist';

export type HeroBoardCode = 'BW' | 'BB' | 'BZ';

export type HeroAuraType = 'ally_dmg_bonus' | 'ally_max_hp_bonus' | 'ally_turn_heal';

export type BuildingId = 'barracks' | 'tavern' | 'forge' | 'hospital';

export type BattleSide = 'player' | 'enemy';

export type BattlePhase = 'deployment' | 'combat' | 'finished';

export type BattleResult = 'victory' | 'defeat';

export interface GridPosition {
  readonly x: number;
  readonly y: number;
}

export interface UnitDefinition {
  readonly type: UnitType;
  readonly name: string;
  readonly code: UnitBoardCode;
  readonly color: string;
  readonly baseHp: number;
  readonly baseDmg: number;
  readonly speed: number;
  readonly range: number;
  readonly restStopCost: number;
}

export interface HeroDefinition {
  readonly id: HeroId;
  readonly name: string;
  readonly code: HeroBoardCode;
  readonly color: string;
  readonly baseHp: number;
  readonly baseDmg: number;
  readonly speed: number;
  readonly range: number;
  readonly auraType: HeroAuraType;
  readonly auraBaseValue: number;
  readonly auraPerTavernLevel: number;
  readonly auraDescription: string;
  readonly unlockTavernLevel: number;
}

export interface ArmyComposition {
  readonly dwarf: number;
  readonly elf: number;
  readonly assassin: number;
}

export interface BuildingDefinition {
  readonly id: BuildingId;
  readonly name: string;
  readonly maxLevel: number;
  readonly levelCosts: readonly [number, number, number, number, number];
  readonly description: string;
}

export interface EnemyUnitStackSpec {
  readonly unitType: UnitType;
  readonly count: number;
}

export interface EnemyHeroSpec {
  readonly name: string;
  readonly code: string;
  readonly hp: number;
  readonly dmg: number;
  readonly speed: number;
  readonly range: number;
  readonly auraDmgBonus: number;
}

export interface EnemyEncounterSpec {
  readonly id: string;
  readonly label: string;
  readonly isBoss: boolean;
  readonly isFinalBoss: boolean;
  readonly hero: EnemyHeroSpec;
  readonly units: readonly EnemyUnitStackSpec[];
  readonly goldReward: number;
}

export type FloorNumber = 1 | 2 | 3;

export interface FloorBalanceSpec {
  readonly floorNumber: FloorNumber;
  readonly goldPileCount: number;
  readonly goldPerPile: number;
  readonly spawnerCount: number;
  readonly unitsPerSpawner: number;
  readonly regularEnemies: readonly [EnemyEncounterSpec, EnemyEncounterSpec];
  readonly boss: EnemyEncounterSpec;
}

export type MapTileKind =
  | 'terrain'
  | 'mountain'
  | 'start'
  | 'gold'
  | 'spawner'
  | 'enemy'
  | 'boss';

export type MapTemplateSymbol = '#' | '.' | 'S' | 'G' | 'U' | 'A' | 'B' | 'X';

export interface FloorMapTemplate {
  readonly floorNumber: FloorNumber;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly rows: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
}

export interface MapTile {
  readonly position: GridPosition;
  readonly kind: MapTileKind;
  readonly goldAmount: number | null;
  readonly spawnerUnitType: UnitType | null;
  readonly spawnerCount: number | null;
  readonly encounter: EnemyEncounterSpec | null;
}

export interface RunUnitStack {
  readonly unitType: UnitType;
  readonly count: number;
  readonly currentHp: number;
  readonly maxHp: number;
}

export interface RunHeroState {
  readonly heroId: HeroId;
  readonly currentHp: number;
  readonly maxHp: number;
}

export interface FloorRunState {
  readonly arenaNumber: number;
  readonly floorNumber: FloorNumber;
  readonly floorName: string;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly (readonly MapTile[])[];
  readonly startPosition: GridPosition;
  readonly heroPosition: GridPosition;
  readonly hero: RunHeroState;
  readonly army: readonly RunUnitStack[];
  readonly backpackGold: number;
  readonly eventLog: readonly string[];
  readonly statusMessage: string;
  readonly activeEncounterPosition: GridPosition | null;
  readonly floorCleared: boolean;
}

export interface BoardPiece {
  readonly id: string;
  readonly side: BattleSide;
  readonly kind: 'hero' | 'unit';
  readonly unitType: UnitType | null;
  readonly heroId: HeroId | null;
  readonly name: string;
  readonly code: string;
  readonly label: string;
  readonly color: string;
  readonly count: number;
  readonly baseMaxHp: number;
  readonly baseCurrentHp: number;
  readonly baseDmg: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly dmg: number;
  readonly speed: number;
  readonly range: number;
  readonly position: GridPosition;
  readonly activeAuraHeroId: HeroId | null;
  readonly enemyAuraDmgBonus: number;
  readonly activeEnemyAuraDmgBonus: number;
}

export interface AuraBounds {
  readonly heroId: HeroId;
  readonly center: GridPosition;
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
}

export interface EnemyAuraBounds {
  readonly center: GridPosition;
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
  readonly dmgBonus: number;
}

export interface RestStopState {
  readonly floorNumberCompleted: 1 | 2;
  readonly nextFloorNumber: 2 | 3;
  readonly purchasesUsed: number;
  readonly purchaseLimit: number;
  readonly healCost: number;
  readonly statusMessage: string;
}

export type RunOutcomeKind = 'victory' | 'evacuation' | 'defeat';

export interface RunSummaryData {
  readonly outcome: RunOutcomeKind;
  readonly arenaNumber: number;
  readonly reachedFloor: FloorNumber;
  readonly heroId: HeroId;
  readonly baseBackpackGold: number;
  readonly goldMultiplier: number;
  readonly bonusGold: number;
  readonly transferredGold: number;
  readonly lostGold: number;
  readonly vaultGoldBefore: number;
  readonly vaultGoldAfter: number;
  readonly unlockedNextArenaNumber: number | null;
  readonly finalBossRewardGold: number | null;
  readonly defeatEncounterLabel: string | null;
}

export interface BattleActionTrace {
  readonly actorId: string;
  readonly side: BattleSide;
  readonly from: GridPosition;
  readonly to: GridPosition;
  readonly attackedPosition: GridPosition | null;
}

export interface AiCandidateAction {
  readonly pieceId: string;
  readonly targetPosition: GridPosition;
  readonly attackTargetId: string | null;
  readonly score: number;
}

export interface BattleState {
  readonly gridSize: number;
  readonly phase: BattlePhase;
  readonly result: BattleResult | null;
  readonly encounterTitle: string;
  readonly selectedHeroId: HeroId;
  readonly activeSide: BattleSide;
  readonly turnNumber: number;
  readonly initialRoster: readonly BoardPiece[];
  readonly pieces: readonly BoardPiece[];
  readonly selectedPieceId: string | null;
  readonly hasMovedThisTurn: boolean;
  readonly currentTurnOriginPosition: GridPosition | null;
  readonly lastActedPieceIdBySide: Readonly<Record<BattleSide, string | null>>;
  readonly lastAction: BattleActionTrace | null;
  readonly actionLog: readonly string[];
  readonly statusMessage: string;
}
