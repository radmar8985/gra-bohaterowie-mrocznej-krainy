import './styles.css';

interface FormattedErrorDetails {
  readonly message: string;
  readonly stack: string;
}

function formatUnknownError(reason: unknown, fallbackMessage?: string): FormattedErrorDetails {
  if (reason instanceof Error) {
    return {
      message: reason.message || fallbackMessage || 'Nieznany wyjątek czasu wykonania.',
      stack: reason.stack ?? `${reason.name}: ${reason.message}`,
    };
  }

  if (typeof reason === 'string' && reason.trim().length > 0) {
    return {
      message: reason,
      stack: reason,
    };
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(reason, null, 2);
  } catch {
    serialized = String(reason);
  }

  const text =
    fallbackMessage && fallbackMessage.trim().length > 0
      ? fallbackMessage
      : serialized || 'Nieznany błąd aplikacji.';

  return {
    message: text,
    stack: serialized || text,
  };
}

function showFatalErrorOverlay(heading: string, details: FormattedErrorDetails): void {
  const hostParent = document.body ?? document.documentElement;
  if (hostParent === null) {
    return;
  }

  let overlay = document.getElementById('fatal-error-overlay');
  if (overlay === null) {
    overlay = document.createElement('div');
    overlay.id = 'fatal-error-overlay';
    overlay.setAttribute(
      'style',
      [
        'position: fixed',
        'inset: 16px',
        'z-index: 99999',
        'background: linear-gradient(180deg, #2d0c11 0%, #1a070a 100%)',
        'border: 2px solid #ff5252',
        'border-radius: 12px',
        'box-shadow: 0 20px 60px rgba(0, 0, 0, 0.85)',
        'color: #ffeef0',
        'padding: 20px 24px',
        'font-family: Consolas, "Courier New", monospace',
        'display: flex',
        'flex-direction: column',
        'gap: 12px',
        'overflow: auto',
        'user-select: text',
      ].join('; ')
    );
    hostParent.appendChild(overlay);
  }

  const titleEl = document.createElement('div');
  titleEl.setAttribute(
    'style',
    'font-size: 18px; font-weight: 800; color: #ff8a80; font-family: "Segoe UI", sans-serif;'
  );
  titleEl.textContent = `⚠️ ${heading}`;

  const messageEl = document.createElement('div');
  messageEl.setAttribute(
    'style',
    'font-size: 14px; font-weight: 700; color: #ffffff; background: rgba(255, 82, 82, 0.16); border: 1px solid rgba(255, 138, 128, 0.45); border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; word-break: break-word;'
  );
  messageEl.textContent = details.message;

  const stackEl = document.createElement('pre');
  stackEl.setAttribute(
    'style',
    'margin: 0; font-size: 12px; line-height: 1.45; color: #ffcdd2; background: rgba(0, 0, 0, 0.38); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; padding: 12px; white-space: pre-wrap; word-break: break-word; overflow: auto;'
  );
  stackEl.textContent = details.stack;

  overlay.replaceChildren(titleEl, messageEl, stackEl);
}

window.addEventListener('error', (event: ErrorEvent) => {
  const locationInfo =
    event.filename && event.filename.length > 0
      ? `\nLokalizacja: ${event.filename}:${event.lineno}:${event.colno}`
      : '';
  const formatted = formatUnknownError(event.error, event.message);
  showFatalErrorOverlay('Błąd krytyczny aplikacji (window.error)', {
    message: formatted.message,
    stack: `${formatted.stack}${locationInfo}`,
  });
});

window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  const formatted = formatUnknownError(
    event.reason,
    'Nieobsłużone odrzucenie obietnicy (Promise).'
  );
  showFatalErrorOverlay('Nieobsłużony wyjątek asynchroniczny (unhandledrejection)', formatted);
});

async function bootstrapApplication(): Promise<void> {
  const appRoot = document.querySelector<HTMLElement>('#app');
  if (appRoot === null) {
    throw new Error('Nie znaleziono głównego kontenera #app w index.html.');
  }

  if (window.gameApi !== undefined) {
    appRoot.dataset.platform = window.gameApi.platform;
  }

  const { GameViewManager } = await import('./ui/viewManager');
  new GameViewManager(appRoot);
}

void bootstrapApplication().catch((error: unknown) => {
  const formatted = formatUnknownError(error, 'Nie udało się uruchomić aplikacji.');
  showFatalErrorOverlay('Błąd startu aplikacji', formatted);
  console.error(error);
});
