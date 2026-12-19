export interface DevToolbarCallbacks {
  readonly onWinBattle: () => void;
  readonly onLoseBattle: () => void;
  readonly onHealArmy: () => void;
  readonly onAddGold: () => void;
  readonly onAddUnits: () => void;
}

export interface DevToolbarContext {
  readonly screenLabel: string;
  readonly canResolveBattle: boolean;
  readonly canModifyRunState: boolean;
}

export class DevToolbarController {
  private readonly barElement: HTMLElement;
  private readonly contextLabelElement: HTMLElement;
  private readonly winBattleButton: HTMLButtonElement;
  private readonly loseBattleButton: HTMLButtonElement;
  private readonly healArmyButton: HTMLButtonElement;
  private readonly addGoldButton: HTMLButtonElement;
  private readonly addUnitsButton: HTMLButtonElement;
  private visible = false;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (
      event.key !== 'F9' ||
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      event.metaKey
    ) {
      return;
    }

    event.preventDefault();
    this.visible = !this.visible;
    this.barElement.classList.toggle('hidden', !this.visible);
  };

  public constructor(hostParent: HTMLElement, callbacks: DevToolbarCallbacks) {
    this.barElement = document.createElement('aside');
    this.barElement.id = 'dev-toolbar';
    this.barElement.className = 'dev-toolbar hidden';
    this.barElement.setAttribute('aria-label', 'Pasek narzędzi testowych');
    this.barElement.innerHTML = `
      <span class="dev-toolbar-badge">DEV · F9</span>
      <span id="dev-toolbar-context" class="dev-toolbar-context"></span>
      <div class="dev-toolbar-actions">
        <button id="dev-btn-win-battle" type="button" class="dev-toolbar-btn dev-toolbar-btn-emerald">Wygraj walkę</button>
        <button id="dev-btn-lose-battle" type="button" class="dev-toolbar-btn dev-toolbar-btn-ruby">Przegraj walkę</button>
        <button id="dev-btn-heal-army" type="button" class="dev-toolbar-btn">Ulecz armię</button>
        <button id="dev-btn-add-gold" type="button" class="dev-toolbar-btn dev-toolbar-btn-gold">+100 złota</button>
        <button id="dev-btn-add-units" type="button" class="dev-toolbar-btn">+1 do armii</button>
      </div>
    `;

    hostParent.appendChild(this.barElement);

    this.contextLabelElement = this.requireElement<HTMLElement>('#dev-toolbar-context');
    this.winBattleButton = this.requireElement<HTMLButtonElement>('#dev-btn-win-battle');
    this.loseBattleButton = this.requireElement<HTMLButtonElement>('#dev-btn-lose-battle');
    this.healArmyButton = this.requireElement<HTMLButtonElement>('#dev-btn-heal-army');
    this.addGoldButton = this.requireElement<HTMLButtonElement>('#dev-btn-add-gold');
    this.addUnitsButton = this.requireElement<HTMLButtonElement>('#dev-btn-add-units');

    this.winBattleButton.addEventListener('click', () => {
      callbacks.onWinBattle();
    });
    this.loseBattleButton.addEventListener('click', () => {
      callbacks.onLoseBattle();
    });
    this.healArmyButton.addEventListener('click', () => {
      callbacks.onHealArmy();
    });
    this.addGoldButton.addEventListener('click', () => {
      callbacks.onAddGold();
    });
    this.addUnitsButton.addEventListener('click', () => {
      callbacks.onAddUnits();
    });

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public updateContext(context: DevToolbarContext): void {
    this.contextLabelElement.textContent = context.screenLabel;
    this.winBattleButton.disabled = !context.canResolveBattle;
    this.loseBattleButton.disabled = !context.canResolveBattle;
    this.healArmyButton.disabled = !context.canModifyRunState;
    this.addGoldButton.disabled = !context.canModifyRunState;
    this.addUnitsButton.disabled = !context.canModifyRunState;
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.barElement.remove();
  }

  private requireElement<T extends Element>(selector: string): T {
    const element = this.barElement.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`Brak wymaganego elementu paska deweloperskiego: ${selector}`);
    }
    return element;
  }
}
