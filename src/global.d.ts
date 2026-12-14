interface DesktopGameApi {
  readonly platform: string;
}

interface Window {
  readonly gameApi?: DesktopGameApi;
}

declare module '*.css' {}
