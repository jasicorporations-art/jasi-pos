export {};

declare global {
  interface Window {
    electronAPI?: {
      healthcheck: () => Promise<string>;
    };
  }
}
