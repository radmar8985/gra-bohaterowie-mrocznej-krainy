import { createRunEncounterBattleState } from '../core/battle';
import {
  addGoldToFloorRun,
  addOneOfEachUnitToFloorRun,
  applyBattleVictoryToFloorRun,
  createFloorRunState,
  createNextFloorRunState,
  healFloorRunArmy,
} from '../core/floorMap';
import { buildRunSummary, createRestStopState } from '../core/runLoop';
import {
  BattleState,
  EnemyEncounterSpec,
  FloorRunState,
  HeroId,
  RestStopState,
  RunSummaryData,
} from '../core/types';
import { BattleScreenController } from './battleHud';
import { DevToolbarController } from './devToolbar';
import { MapScreenController } from './mapHud';
import { RestStopScreenController } from './restStopScreen';
import { RunSummaryScreenController } from './runSummaryScreen';

export interface ManagedScreenView {
  destroy(): void;
}

type ActiveScreenKind = 'map' | 'battle' | 'restStop' | 'summary';

const DEV_GOLD_BONUS = 100;

export class GameViewManager {
  private readonly appRoot: HTMLElement;
  private readonly devToolbar: DevToolbarController | null = null;
  private activeView: ManagedScreenView | null = null;
  private activeScreenKind: ActiveScreenKind = 'map';
  private floorRunState: FloorRunState;
  private restStopState: RestStopState | null = null;
  private sessionVaultGold = 0;

  public constructor(appRoot: HTMLElement) {
    this.appRoot = appRoot;
    this.floorRunState = createFloorRunState({
      arenaNumber: 1,
      floorNumber: 1,
      heroId: 'warlord',
    });

    if (import.meta.env.DEV) {
      this.devToolbar = new DevToolbarController(document.body, {
        onWinBattle: () => {
          this.handleDevWinBattle();
        },
        onLoseBattle: () => {
          this.handleDevLoseBattle();
        },
        onHealArmy: () => {
          this.handleDevHealArmy();
        },
        onAddGold: () => {
          this.handleDevAddGold();
        },
        onAddUnits: () => {
          this.handleDevAddUnits();
        },
      });
    }

    this.mountMapScreen();
  }

  private mountView(
    screenKind: ActiveScreenKind,
    factory: (container: HTMLElement) => ManagedScreenView
  ): void {
    if (this.activeView !== null) {
      this.activeView.destroy();
      this.activeView = null;
    }
    this.activeScreenKind = screenKind;
    this.appRoot.replaceChildren();
    this.activeView = factory(this.appRoot);
    this.syncDevToolbarContext();
  }

  private syncDevToolbarContext(): void {
    if (this.devToolbar === null) {
      return;
    }

    const isBattleActive =
      this.activeScreenKind === 'battle' &&
      this.activeView instanceof BattleScreenController &&
      this.activeView.isBattleActive();

    const canModifyRunState =
      this.activeScreenKind === 'map' ||
      this.activeScreenKind === 'restStop' ||
      isBattleActive;

    const screenLabelByKind: Readonly<Record<ActiveScreenKind, string>> = {
      map: `Mapa (P${this.floorRunState.floorNumber})`,
      battle: isBattleActive ? 'Walka' : 'Walka (koniec)',
      restStop: 'Przystanek',
      summary: 'Podsumowanie',
    };

    this.devToolbar.updateContext({
      screenLabel: screenLabelByKind[this.activeScreenKind],
      canResolveBattle: isBattleActive,
      canModifyRunState,
    });
  }

  private handleDevWinBattle(): void {
    if (this.activeView instanceof BattleScreenController && this.activeView.isBattleActive()) {
      this.activeView.forceDevVictory();
    }
  }

  private handleDevLoseBattle(): void {
    if (this.activeView instanceof BattleScreenController && this.activeView.isBattleActive()) {
      this.activeView.forceDevDefeat();
    }
  }

  private handleDevHealArmy(): void {
    if (this.activeScreenKind === 'summary') {
      return;
    }

    if (this.activeView instanceof BattleScreenController) {
      if (!this.activeView.isBattleActive()) {
        return;
      }
      this.floorRunState = healFloorRunArmy(this.floorRunState);
      this.activeView.healPlayerArmyInBattle();
      return;
    }

    this.floorRunState = healFloorRunArmy(this.floorRunState);

    if (this.activeView instanceof MapScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
      return;
    }

    if (this.activeView instanceof RestStopScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
    }
  }

  private handleDevAddGold(): void {
    if (this.activeScreenKind === 'summary') {
      return;
    }

    if (this.activeView instanceof BattleScreenController && !this.activeView.isBattleActive()) {
      return;
    }

    this.floorRunState = addGoldToFloorRun(this.floorRunState, DEV_GOLD_BONUS);

    if (this.activeView instanceof MapScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
      return;
    }

    if (this.activeView instanceof RestStopScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
    }
  }

  private handleDevAddUnits(): void {
    if (this.activeScreenKind === 'summary') {
      return;
    }

    if (this.activeView instanceof BattleScreenController) {
      if (!this.activeView.isBattleActive()) {
        return;
      }
      this.floorRunState = addOneOfEachUnitToFloorRun(this.floorRunState);
      this.activeView.reinforcePlayerArmyInBattle();
      return;
    }

    this.floorRunState = addOneOfEachUnitToFloorRun(this.floorRunState);

    if (this.activeView instanceof MapScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
      return;
    }

    if (this.activeView instanceof RestStopScreenController) {
      this.activeView.setFloorRunState(this.floorRunState);
    }
  }

  private startFreshRun(heroId: HeroId, arenaNumber: number): void {
    this.restStopState = null;
    this.floorRunState = createFloorRunState({
      arenaNumber,
      floorNumber: 1,
      heroId,
    });
    this.mountMapScreen();
  }

  private mountMapScreen(): void {
    this.mountView(
      'map',
      (container) =>
        new MapScreenController(container, this.floorRunState, this.sessionVaultGold, {
          onSelectTestHeroAndReset: (heroId: HeroId) => {
            this.startFreshRun(heroId, this.floorRunState.arenaNumber);
          },
          onSelectTestArenaAndReset: (arenaNumber: number) => {
            this.startFreshRun(this.floorRunState.hero.heroId, arenaNumber);
          },
          onResetFloorTest: () => {
            this.startFreshRun(
              this.floorRunState.hero.heroId,
              this.floorRunState.arenaNumber
            );
          },
          onStateChanged: (nextState: FloorRunState) => {
            this.floorRunState = nextState;
          },
          onEncounterTriggered: (
            nextState: FloorRunState,
            encounter: EnemyEncounterSpec
          ) => {
            this.floorRunState = nextState;
            this.mountBattleScreen(encounter);
          },
        })
    );
  }

  private mountBattleScreen(encounter: EnemyEncounterSpec): void {
    const initialBattleState = createRunEncounterBattleState({
      hero: this.floorRunState.hero,
      army: this.floorRunState.army,
      encounter,
      arenaNumber: this.floorRunState.arenaNumber,
      floorNumber: this.floorRunState.floorNumber,
    });

    this.mountView(
      'battle',
      (container) =>
        new BattleScreenController(container, {
          initialBattleState,
          encounter,
          floorNumber: this.floorRunState.floorNumber,
          onVictoryResolved: (finalBattleState: BattleState) => {
            this.floorRunState = applyBattleVictoryToFloorRun(
              this.floorRunState,
              finalBattleState,
              encounter
            );
          },
          onContinueAfterVictory: () => {
            if (encounter.isFinalBoss) {
              this.finishRunAndShowSummary('victory', encounter.goldReward, null);
              return;
            }

            if (
              encounter.isBoss &&
              (this.floorRunState.floorNumber === 1 || this.floorRunState.floorNumber === 2)
            ) {
              this.mountRestStopScreen(this.floorRunState.floorNumber);
              return;
            }

            this.mountMapScreen();
          },
          onDefeatConfirmed: () => {
            this.finishRunAndShowSummary('defeat', null, encounter.label);
          },
          onBattleStateChanged: () => {
            this.syncDevToolbarContext();
          },
        })
    );
  }

  private mountRestStopScreen(completedFloor: 1 | 2): void {
    this.restStopState = createRestStopState(completedFloor);
    const activeRestStop = this.restStopState;

    this.mountView(
      'restStop',
      (container) =>
        new RestStopScreenController(
          container,
          this.floorRunState,
          activeRestStop,
          this.sessionVaultGold,
          {
            onStateChanged: (nextFloorState: FloorRunState, nextRestStop: RestStopState) => {
              this.floorRunState = nextFloorState;
              this.restStopState = nextRestStop;
            },
            onProceedToNextFloor: (nextFloorNumber: 2 | 3) => {
              this.restStopState = null;
              this.floorRunState = createNextFloorRunState(
                this.floorRunState,
                nextFloorNumber
              );
              this.mountMapScreen();
            },
            onEvacuateToCastle: () => {
              this.restStopState = null;
              this.finishRunAndShowSummary('evacuation', null, null);
            },
          }
        )
    );
  }

  private finishRunAndShowSummary(
    outcome: 'victory' | 'evacuation' | 'defeat',
    finalBossRewardGold: number | null,
    defeatEncounterLabel: string | null
  ): void {
    const summary = buildRunSummary({
      outcome,
      floorState: this.floorRunState,
      vaultGoldBefore: this.sessionVaultGold,
      finalBossRewardGold,
      defeatEncounterLabel,
    });
    this.sessionVaultGold = summary.vaultGoldAfter;
    this.mountRunSummaryScreen(summary);
  }

  private mountRunSummaryScreen(summary: RunSummaryData): void {
    this.mountView(
      'summary',
      (container) =>
        new RunSummaryScreenController(container, summary, {
          onStartNewRun: (arenaNumber: number) => {
            this.startFreshRun(this.floorRunState.hero.heroId, arenaNumber);
          },
        })
    );
  }
}
