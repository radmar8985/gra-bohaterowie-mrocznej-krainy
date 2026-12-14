import { contextBridge } from 'electron';

export interface DesktopGameApi {
  readonly platform: string;
}

const desktopGameApi: DesktopGameApi = {
  platform: process.platform,
};

contextBridge.exposeInMainWorld('gameApi', desktopGameApi);
