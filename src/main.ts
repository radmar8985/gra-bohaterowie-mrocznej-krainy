import './styles.css';
import { BattleScreenController } from './ui/battleHud';

function bootstrapApplication(): void {
  const appRoot = document.querySelector<HTMLElement>('#app');
  if (appRoot === null) {
    throw new Error('Nie znaleziono kontenera #app.');
  }

  if (window.gameApi !== undefined) {
    appRoot.dataset.platform = window.gameApi.platform;
  }

  new BattleScreenController(appRoot);
}

bootstrapApplication();
