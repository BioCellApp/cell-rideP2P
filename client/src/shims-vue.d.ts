declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, any>;
  export default component;
}

declare module '@biocellframework/cell-ui' {
  export const CellRenderer: any;
}
