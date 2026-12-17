import { app, BrowserWindow, Menu } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';

const SMOKE_TEST_FLAG = '--smoke-test';
const SMOKE_TEST_TIMEOUT_MS = 15000;
const isSmokeTestMode = process.argv.includes(SMOKE_TEST_FLAG);
const smokeTempUserDataDir = isSmokeTestMode
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'bmk-smoke-'))
  : null;

if (smokeTempUserDataDir !== null) {
  app.setPath('userData', smokeTempUserDataDir);
}

interface SmokeDomInspectionResult {
  readonly appExists: boolean;
  readonly appVisible: boolean;
  readonly appHeight: number;
  readonly appWidth: number;
  readonly appChildCount: number;
  readonly hasVisibleCanvas: boolean;
  readonly canvasCssWidth: number;
  readonly canvasCssHeight: number;
  readonly canvasPixelWidth: number;
  readonly canvasPixelHeight: number;
  readonly fatalOverlayText: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function formatCdpPageError(params: unknown): string {
  if (!isRecord(params)) {
    return 'pageerror: nieznany wyjątek strony.';
  }

  const details = isRecord(params.exceptionDetails) ? params.exceptionDetails : null;
  if (details === null) {
    return 'pageerror: Runtime.exceptionThrown.';
  }

  const text = typeof details.text === 'string' ? details.text : 'Wyjątek JS';
  const url = typeof details.url === 'string' && details.url.length > 0 ? details.url : '';
  const lineNumber = typeof details.lineNumber === 'number' ? details.lineNumber : 0;
  const exceptionObj = isRecord(details.exception) ? details.exception : null;
  const description =
    exceptionObj !== null && typeof exceptionObj.description === 'string'
      ? exceptionObj.description
      : '';

  const locationSuffix = url.length > 0 ? ` (${url}:${lineNumber})` : '';
  if (description.length > 0) {
    return `pageerror: ${description}${locationSuffix}`;
  }
  return `pageerror: ${text}${locationSuffix}`;
}

function buildBrowserWindow(smokeMode: boolean): BrowserWindow {
  Menu.setApplicationMenu(null);

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    minWidth: 1024,
    minHeight: 640,
    show: !smokeMode,
    autoHideMenuBar: true,
    title: 'Bohaterzy Mrocznej Krainy',
    backgroundColor: '#12141a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !smokeMode,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (!app.isPackaged && !smokeMode) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || input.isAutoRepeat) {
        return;
      }

      const isF12 =
        input.key === 'F12' && !input.control && !input.shift && !input.alt && !input.meta;
      const isCtrlShiftI =
        input.control &&
        input.shift &&
        !input.alt &&
        !input.meta &&
        input.key.toLowerCase() === 'i';

      if (isF12 || isCtrlShiftI) {
        event.preventDefault();
        mainWindow.webContents.toggleDevTools();
      }
    });
  }

  return mainWindow;
}

function createMainWindow(): BrowserWindow {
  const mainWindow = buildBrowserWindow(false);
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  return mainWindow;
}

async function runSmokeTest(): Promise<void> {
  const collectedErrors: string[] = [];
  let finished = false;

  const finalize = (exitCode: 0 | 1, summaryMessage: string): void => {
    if (finished) {
      return;
    }
    finished = true;

    if (exitCode === 0) {
      console.log(summaryMessage);
    } else {
      console.error(summaryMessage);
      for (const err of collectedErrors) {
        console.error(`  - ${err}`);
      }
    }

    if (smokeTempUserDataDir !== null) {
      try {
        fs.rmSync(smokeTempUserDataDir, { recursive: true, force: true });
      } catch {
        void 0;
      }
    }

    app.exit(exitCode);
  };

  const timeoutHandle = setTimeout(() => {
    collectedErrors.push(
      `Przekroczono limit czasu (${SMOKE_TEST_TIMEOUT_MS} ms) podczas uruchamiania smoke-testu.`
    );
    finalize(1, '[SMOKE-TEST BŁĄD] Przekroczono limit czasu ładowania okna.');
  }, SMOKE_TEST_TIMEOUT_MS);

  try {
    const smokeWindow = buildBrowserWindow(true);
    const { webContents } = smokeWindow;

    webContents.on('render-process-gone', (_event, details) => {
      collectedErrors.push(
        `render-process-gone: reason=${details.reason}, exitCode=${details.exitCode}`
      );
      clearTimeout(timeoutHandle);
      finalize(1, '[SMOKE-TEST BŁĄD] Proces renderera uległ awarii.');
    });

    webContents.on(
      'did-fail-load',
      (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (isMainFrame) {
          collectedErrors.push(
            `did-fail-load: [${errorCode}] ${errorDescription} (${validatedURL})`
          );
        }
      }
    );

    webContents.on('preload-error', (_event, preloadPath, error) => {
      collectedErrors.push(
        `preload-error (${preloadPath}): ${error.stack ?? error.message}`
      );
    });

    webContents.on('console-message', (details) => {
      if (details.level === 'error') {
        collectedErrors.push(
          `console-error: ${details.message} (${details.sourceId}:${details.lineNumber})`
        );
      }
    });

    try {
      webContents.debugger.attach('1.3');
      webContents.debugger.on('message', (_event, method: string, params: unknown) => {
        if (method === 'Runtime.exceptionThrown') {
          collectedErrors.push(formatCdpPageError(params));
        }
      });
      void webContents.debugger.sendCommand('Runtime.enable').catch(() => undefined);
    } catch (debuggerError: unknown) {
      const msg =
        debuggerError instanceof Error ? debuggerError.message : String(debuggerError);
      collectedErrors.push(`Nie udało się podłączyć inspektora pageerror: ${msg}`);
    }

    const builtHtmlPath = path.join(__dirname, '../dist/index.html');
    await smokeWindow.loadFile(builtHtmlPath);

    const inspectionScript = `
      (async () => {
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          const fatal = document.getElementById('fatal-error-overlay');
          if (fatal !== null) {
            break;
          }
          const appEl = document.getElementById('app');
          const canvasEl = appEl ? appEl.querySelector('canvas') : null;
          if (appEl && appEl.children.length > 0 && canvasEl) {
            const rect = canvasEl.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && canvasEl.width > 0 && canvasEl.height > 0) {
              break;
            }
          }
          await new Promise((resolve) => setTimeout(resolve, 40));
        }

        const fatalOverlay = document.getElementById('fatal-error-overlay');
        const appElement = document.getElementById('app');
        if (!appElement) {
          return {
            appExists: false,
            appVisible: false,
            appHeight: 0,
            appWidth: 0,
            appChildCount: 0,
            hasVisibleCanvas: false,
            canvasCssWidth: 0,
            canvasCssHeight: 0,
            canvasPixelWidth: 0,
            canvasPixelHeight: 0,
            fatalOverlayText: fatalOverlay ? fatalOverlay.innerText : null,
          };
        }

        const appStyle = window.getComputedStyle(appElement);
        const appRect = appElement.getBoundingClientRect();
        const appVisible =
          appStyle.display !== 'none' &&
          appStyle.visibility !== 'hidden' &&
          Number(appStyle.opacity) > 0 &&
          appElement.children.length > 0;

        const canvases = Array.from(appElement.querySelectorAll('canvas'));
        let matchedCanvas = null;
        let matchedRect = null;

        for (const candidate of canvases) {
          const style = window.getComputedStyle(candidate);
          const rect = candidate.getBoundingClientRect();
          const isVisible =
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            Number(style.opacity) > 0 &&
            rect.width > 0 &&
            rect.height > 0 &&
            candidate.width > 0 &&
            candidate.height > 0;

          if (isVisible) {
            matchedCanvas = candidate;
            matchedRect = rect;
            break;
          }
        }

        return {
          appExists: true,
          appVisible,
          appHeight: Math.round(appRect.height),
          appWidth: Math.round(appRect.width),
          appChildCount: appElement.children.length,
          hasVisibleCanvas: matchedCanvas !== null,
          canvasCssWidth: matchedRect ? Math.round(matchedRect.width) : 0,
          canvasCssHeight: matchedRect ? Math.round(matchedRect.height) : 0,
          canvasPixelWidth: matchedCanvas ? matchedCanvas.width : 0,
          canvasPixelHeight: matchedCanvas ? matchedCanvas.height : 0,
          fatalOverlayText: fatalOverlay ? fatalOverlay.innerText : null,
        };
      })();
    `;

    const rawResult: unknown = await webContents.executeJavaScript(inspectionScript, true);
    clearTimeout(timeoutHandle);

    if (webContents.debugger.isAttached()) {
      webContents.debugger.detach();
    }

    if (!isRecord(rawResult)) {
      collectedErrors.push('Nieprawidłowy wynik inspekcji DOM z executeJavaScript.');
      finalize(1, '[SMOKE-TEST BŁĄD] Nie udało się odczytać stanu DOM.');
      return;
    }

    const inspection: SmokeDomInspectionResult = {
      appExists: Boolean(rawResult.appExists),
      appVisible: Boolean(rawResult.appVisible),
      appHeight: typeof rawResult.appHeight === 'number' ? rawResult.appHeight : 0,
      appWidth: typeof rawResult.appWidth === 'number' ? rawResult.appWidth : 0,
      appChildCount:
        typeof rawResult.appChildCount === 'number' ? rawResult.appChildCount : 0,
      hasVisibleCanvas: Boolean(rawResult.hasVisibleCanvas),
      canvasCssWidth:
        typeof rawResult.canvasCssWidth === 'number' ? rawResult.canvasCssWidth : 0,
      canvasCssHeight:
        typeof rawResult.canvasCssHeight === 'number' ? rawResult.canvasCssHeight : 0,
      canvasPixelWidth:
        typeof rawResult.canvasPixelWidth === 'number' ? rawResult.canvasPixelWidth : 0,
      canvasPixelHeight:
        typeof rawResult.canvasPixelHeight === 'number' ? rawResult.canvasPixelHeight : 0,
      fatalOverlayText:
        typeof rawResult.fatalOverlayText === 'string' ? rawResult.fatalOverlayText : null,
    };

    if (inspection.fatalOverlayText !== null) {
      collectedErrors.push(`Wyświetlono panel błędu krytycznego: ${inspection.fatalOverlayText}`);
    }

    if (!inspection.appExists || !inspection.appVisible || inspection.appHeight <= 100) {
      collectedErrors.push(
        `Kontener #app nie ma wymaganej widocznej zawartości (exists=${inspection.appExists}, visible=${inspection.appVisible}, height=${inspection.appHeight}px, children=${inspection.appChildCount}).`
      );
    }

    if (!inspection.hasVisibleCanvas) {
      collectedErrors.push(
        `Brak widocznego elementu <canvas> o wymiarach > 0x0 (css=${inspection.canvasCssWidth}x${inspection.canvasCssHeight}, backing=${inspection.canvasPixelWidth}x${inspection.canvasPixelHeight}).`
      );
    }

    smokeWindow.destroy();

    if (collectedErrors.length > 0) {
      finalize(
        1,
        `[SMOKE-TEST BŁĄD] Wykryto błędy uruchomieniowe (${collectedErrors.length}):`
      );
      return;
    }

    finalize(
      0,
      `[SMOKE-TEST OK] #app=${inspection.appWidth}x${inspection.appHeight}px (dzieci: ${inspection.appChildCount}), canvas=${inspection.canvasCssWidth}x${inspection.canvasCssHeight}px (${inspection.canvasPixelWidth}x${inspection.canvasPixelHeight}px), błędy=0.`
    );
  } catch (error: unknown) {
    clearTimeout(timeoutHandle);
    const message = error instanceof Error ? error.stack ?? error.message : String(error);
    collectedErrors.push(`Wyjątek procesu głównego podczas smoke-testu: ${message}`);
    finalize(1, '[SMOKE-TEST BŁĄD] Niepowodzenie ładowania zbudowanej aplikacji.');
  }
}

void app.whenReady().then(() => {
  if (isSmokeTestMode) {
    void runSmokeTest();
    return;
  }

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (isSmokeTestMode) {
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
