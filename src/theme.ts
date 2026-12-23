export const colors = {
  bg: '#000000',
  surface: '#0D0D0D',
  surface2: '#161616',
  border: '#262626',
  text: '#F2F2F2',
  muted: '#8A8A8A',
  crimson: '#DC143C',
  lime: '#9EFF00',
} as const;

export const pencilColors = {
  rojo: '#E53935',
  azul: '#2196F3',
  naranja: '#FF9800',
} as const;

export type Pencil = keyof typeof pencilColors;
