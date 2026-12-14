import { app, BrowserWindow, Menu } from 'electron';
import path from 'path';

function createMainWindow(): BrowserWindow {
  Menu.setApplicationMenu(null);

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    minWidth: 1024,
    minHeight: 640,
    autoHideMenuBar: true,
    title: 'Bohaterzy Mrocznej Krainy',
    backgroundColor: '#12141a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (!app.isPackaged) {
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

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  return mainWindow;
}

void app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
