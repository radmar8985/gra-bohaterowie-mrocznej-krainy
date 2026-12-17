import {
  applyEnemyTurnAction,
  getAttackableTargetsFromPosition,
  getEnemyHeroPiece,
  getManhattanDistance,
  getPieceById,
  getReachableMovePositionsForBoard,
  isPieceBlockedByAntiSpam,
  isSamePosition,
  recalculatePiecesWithAuras,
} from './battle';
import { AiCandidateAction, BattleState, BoardPiece, GridPosition } from './types';

export const AI_SCORE_WEIGHTS = {
  killPlayerHero: 1000,
  damagePlayerHero: 60,
  defendAiHeroRadiusBonus: 80,
  defendAiHeroMaxDistance: 2,
  killPlayerUnit: 50,
  damagePlayerUnit: 25,
  stepCloserToEnemy: 10,
  threatToRegularAiPiece: -30,
  threatToAiHero: -120,
} as const;

function getDistanceToNearestOpponent(
  position: GridPosition,
  opponentPieces: readonly BoardPiece[]
): number {
  if (opponentPieces.length === 0) {
    return 0;
  }

  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const opponent of opponentPieces) {
    const distance = getManhattanDistance(position, opponent.position);
    if (distance < nearestDistance) {
      nearestDistance = distance;
    }
  }

  return nearestDistance;
}

function canPlayerPieceReachAndAttackPosition(
  boardPieces: readonly BoardPiece[],
  playerPiece: BoardPiece,
  targetPosition: GridPosition
): boolean {
  const currentDistance = getManhattanDistance(playerPiece.position, targetPosition);
  if (currentDistance <= playerPiece.range) {
    return true;
  }

  if (currentDistance > playerPiece.speed + playerPiece.range) {
    return false;
  }

  const reachableTiles = getReachableMovePositionsForBoard(boardPieces, playerPiece);
  return reachableTiles.some(
    (tile) => getManhattanDistance(tile, targetPosition) <= playerPiece.range
  );
}

function countPlayerThreatsToPosition(
  boardPieces: readonly BoardPiece[],
  survivingPlayerPieces: readonly BoardPiece[],
  targetPosition: GridPosition
): number {
  let threatCount = 0;
  for (const playerPiece of survivingPlayerPieces) {
    if (canPlayerPieceReachAndAttackPosition(boardPieces, playerPiece, targetPosition)) {
      threatCount += 1;
    }
  }
  return threatCount;
}

function evaluateAiCandidate(
  preMovePieces: readonly BoardPiece[],
  actingPiece: BoardPiece,
  destination: GridPosition,
  attackTargetId: string | null
): number {
  const movedPiecesRaw = isSamePosition(actingPiece.position, destination)
    ? [...preMovePieces]
    : preMovePieces.map((piece) =>
        piece.id === actingPiece.id ? { ...piece, position: destination } : piece
      );
  const piecesAfterMove = recalculatePiecesWithAuras(movedPiecesRaw);
  const movedActor = getPieceById(piecesAfterMove, actingPiece.id);

  if (movedActor === null) {
    return Number.NEGATIVE_INFINITY;
  }

  const aiHeroAfterMove = getEnemyHeroPiece(piecesAfterMove);
  let attackScore = 0;
  let battleEndsImmediately = false;
  let postActionPieces: BoardPiece[] = piecesAfterMove;

  if (attackTargetId !== null) {
    const targetPiece = getPieceById(piecesAfterMove, attackTargetId);
    if (targetPiece === null) {
      return Number.NEGATIVE_INFINITY;
    }

    const willKillTarget = targetPiece.currentHp - movedActor.dmg <= 0;

    if (targetPiece.kind === 'hero') {
      if (willKillTarget) {
        attackScore += AI_SCORE_WEIGHTS.killPlayerHero;
        battleEndsImmediately = true;
      } else {
        attackScore += AI_SCORE_WEIGHTS.damagePlayerHero;
      }
    } else {
      if (
        aiHeroAfterMove !== null &&
        getManhattanDistance(targetPiece.position, aiHeroAfterMove.position) <=
          AI_SCORE_WEIGHTS.defendAiHeroMaxDistance
      ) {
        attackScore += AI_SCORE_WEIGHTS.defendAiHeroRadiusBonus;
      }

      attackScore += willKillTarget
        ? AI_SCORE_WEIGHTS.killPlayerUnit
        : AI_SCORE_WEIGHTS.damagePlayerUnit;
    }

    if (willKillTarget) {
      postActionPieces = recalculatePiecesWithAuras(
        piecesAfterMove.filter((piece) => piece.id !== targetPiece.id)
      );
    }
  }

  const preMovePlayerPieces = preMovePieces.filter(
    (piece) => piece.side === 'player' && piece.currentHp > 0
  );
  const distanceBefore = getDistanceToNearestOpponent(
    actingPiece.position,
    preMovePlayerPieces
  );
  const distanceAfter = getDistanceToNearestOpponent(destination, preMovePlayerPieces);
  const stepsCloser = Math.max(0, distanceBefore - distanceAfter);
  const approachScore = stepsCloser * AI_SCORE_WEIGHTS.stepCloserToEnemy;

  if (battleEndsImmediately) {
    return attackScore + approachScore;
  }

  const survivingPlayerPieces = postActionPieces.filter(
    (piece) => piece.side === 'player' && piece.currentHp > 0
  );

  let threatScore = 0;
  if (movedActor.kind === 'hero') {
    const threatsToHero = countPlayerThreatsToPosition(
      postActionPieces,
      survivingPlayerPieces,
      destination
    );
    threatScore = threatsToHero * AI_SCORE_WEIGHTS.threatToAiHero;
  } else {
    const threatsToUnit = countPlayerThreatsToPosition(
      postActionPieces,
      survivingPlayerPieces,
      destination
    );
    const postActionAiHero = getEnemyHeroPiece(postActionPieces);
    const threatsToAiHero =
      postActionAiHero !== null
        ? countPlayerThreatsToPosition(
            postActionPieces,
            survivingPlayerPieces,
            postActionAiHero.position
          )
        : 0;

    threatScore =
      threatsToUnit * AI_SCORE_WEIGHTS.threatToRegularAiPiece +
      threatsToAiHero * AI_SCORE_WEIGHTS.threatToAiHero;
  }

  return attackScore + approachScore + threatScore;
}

export function chooseBestEnemyAiAction(
  state: BattleState,
  randomSource: () => number = Math.random
): AiCandidateAction | null {
  if (state.phase !== 'combat' || state.activeSide !== 'enemy') {
    return null;
  }

  const availableAiPieces = state.pieces.filter(
    (piece) =>
      piece.side === 'enemy' &&
      piece.currentHp > 0 &&
      !isPieceBlockedByAntiSpam(state, piece)
  );

  const candidates: AiCandidateAction[] = [];

  for (const aiPiece of availableAiPieces) {
    const reachableMovePositions = getReachableMovePositionsForBoard(state.pieces, aiPiece);
    const candidatePositions: GridPosition[] = [aiPiece.position, ...reachableMovePositions];

    for (const destination of candidatePositions) {
      const isStayingInPlace = isSamePosition(destination, aiPiece.position);
      const movedPiecesRaw = isStayingInPlace
        ? [...state.pieces]
        : state.pieces.map((piece) =>
            piece.id === aiPiece.id ? { ...piece, position: destination } : piece
          );
      const simulatedPieces = recalculatePiecesWithAuras(movedPiecesRaw);
      const simulatedActor = getPieceById(simulatedPieces, aiPiece.id);

      if (simulatedActor === null) {
        continue;
      }

      const targetsInRange = getAttackableTargetsFromPosition(
        simulatedPieces,
        simulatedActor,
        destination
      );

      if (!isStayingInPlace) {
        const moveOnlyScore = evaluateAiCandidate(
          state.pieces,
          aiPiece,
          destination,
          null
        );
        candidates.push({
          pieceId: aiPiece.id,
          targetPosition: destination,
          attackTargetId: null,
          score: moveOnlyScore,
        });
      }

      for (const target of targetsInRange) {
        const moveAndAttackScore = evaluateAiCandidate(
          state.pieces,
          aiPiece,
          destination,
          target.id
        );
        candidates.push({
          pieceId: aiPiece.id,
          targetPosition: destination,
          attackTargetId: target.id,
          score: moveAndAttackScore,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  let highestScore = Number.NEGATIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate.score > highestScore) {
      highestScore = candidate.score;
    }
  }

  const bestCandidates = candidates.filter((candidate) => candidate.score === highestScore);
  const randomIndex = Math.min(
    bestCandidates.length - 1,
    Math.max(0, Math.floor(randomSource() * bestCandidates.length))
  );

  return bestCandidates[randomIndex] ?? bestCandidates[0] ?? null;
}

export function executeEnemyAiTurn(
  state: BattleState,
  randomSource: () => number = Math.random
): BattleState {
  if (state.phase !== 'combat' || state.activeSide !== 'enemy') {
    return state;
  }

  const chosenAction = chooseBestEnemyAiAction(state, randomSource);
  if (chosenAction === null) {
    const nextTurn = state.turnNumber + 1;
    return {
      ...state,
      activeSide: 'player',
      turnNumber: nextTurn,
      statusMessage: `Tura ${nextTurn} (Gracz): przeciwnik nie mógł wykonać ruchu.`,
    };
  }

  return applyEnemyTurnAction(
    state,
    chosenAction.pieceId,
    chosenAction.targetPosition,
    chosenAction.attackTargetId
  );
}
