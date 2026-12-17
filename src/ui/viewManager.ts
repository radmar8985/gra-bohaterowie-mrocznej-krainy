import { createRunEncounterBattleState } from '../core/battle';
import {
  applyBattleVictoryToFloorRun,
  createFloorRunState,
} from '../core/floorMap';
import {
  BattleState,
  EnemyEncounterSpec,
  FloorRunState,
  HeroId,
} from '../core/types';
import { BattleScreenController } from './battleHud';
import { MapScreenController } from './mapHud';

export interface ManagedScreenView {
  destroy(): void;
}

export class GameViewManager {
  private readonly appRoot: HTMLElement;
  private activeView: ManagedScreenView | null = null;
  private floorRunState: FloorRunState;

  public constructor(appRoot: HTMLElement) {
    this.appRoot = appRoot;
    this.floorRunState = createFloorRunState({
      arenaNumber: 1,
      floorNumber: 1,
      heroId: 'warlord',
    });
    this.mountMapScreen();
  }

  private mountView(factory: (container: HTMLElement) => ManagedScreenView): void {
    if (this.activeView !== null) {
      this.activeView.destroy();
      this.activeView = null;
    }
    this.appRoot.replaceChildren();
    this.activeView = factory(this.appRoot);
  }

  private resetFloorWithHero(heroId: HeroId): void {
    this.floorRunState = createFloorRunState({
      arenaNumber: 1,
      floorNumber: 1,
      heroId,
    });
    this.mountMapScreen();
  }

  private mountMapScreen(): void {
    this.mountView(
      (container) =>
        new MapScreenController(container, this.floorRunState, {
          onSelectTestHeroAndReset: (heroId: HeroId) => {
            this.resetFloorWithHero(heroId);
          },
          onResetFloorTest: () => {
            this.resetFloorWithHero(this.floorRunState.hero.heroId);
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
          onReturnToMap: () => {
            this.mountMapScreen();
          },
          onResetFloorTest: () => {
            this.resetFloorWithHero(this.floorRunState.hero.heroId);
          },
          onRestartFloorAfterDefeat: () => {
            this.resetFloorWithHero(this.floorRunState.hero.heroId);
          },
        })
    );
  }
}
