// Module augmentation for @biocellframework/cell-ui
declare module '@biocellframework/cell-ui' {
  export function collectAllValues(
    groupObj: any,
    output: Record<string, any>,
    keymap: Record<string, string>
  ): void;

  export function checkBoundary(
    output: Record<string, any>,
    BOUNDARY_MAP: any
  ): void;
}

// Extend Window interface for deviceId
interface Window {
  deviceId?: string;
  __admobState?: unknown;
  __admobService?: unknown;
  __admobMockBannerHeight?: number;
  CellUI?: {
    collectAllValues: (groupObj: any, output: Record<string, any>, keymap: Record<string, string>) => void;
    checkBoundary: (output: Record<string, any>, BOUNDARY_MAP: any) => void;
  };
}

// Extend Navigator interface for app property
interface Navigator {
  app?: any;
}