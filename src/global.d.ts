interface DesktopGameApi {
  readonly platform: string;
}

interface Window {
  readonly gameApi?: DesktopGameApi;
}

interface ImportMetaEnv {
  readonly DEV: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css' {}
