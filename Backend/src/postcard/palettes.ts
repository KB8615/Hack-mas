import type { Design } from './options.ts';

export const INK = '#2A1B45';
export const PAPER = '#FFF8EC';

export interface Palette {
  /** Top of the sky down to the horizon. Lettering sits on these, in ink. */
  sky: [string, string, string, string, string];
  sun: string;
  hills: [string, string];
  cloth: string;
  stripe: string;
  /** Behind the headline, just off the letters. */
  echo: string;
  accent: string;
  accent2: string;
  soft: string;
  icing: string;
  leaf: string;
}

export const palettes: Record<Design['palette'], Palette> = {
  dusk: { sky: ['#B3AFF6', '#C2B9F7', '#D8C4F3', '#F3CBD6', '#FFCFA6'], sun: '#FFE0AE', hills: ['#9A93E6', '#6F69C4'], cloth: '#FFF0DA', stripe: '#F79B86', echo: '#FFE3B8', accent: '#FF7A66', accent2: '#8E8BEA', soft: '#FFD9C2', icing: '#F4EBFF', leaf: '#2F7561' },
  firelight: { sky: ['#FFD3A1', '#FFDDB2', '#FFE5C2', '#FFD0A5', '#FFB585'], sun: '#FFF0C9', hills: ['#F0906F', '#C9605A'], cloth: '#FFF3DF', stripe: '#A99BEA', echo: '#FFF6DF', accent: '#F2604E', accent2: '#FFB23F', soft: '#FFE2B8', icing: '#FFF4E2', leaf: '#3B7A5C' },
  garden: { sky: ['#CFE6CF', '#DAECD2', '#E8F1D3', '#F5EFCB', '#FBE1B0'], sun: '#FFF6D2', hills: ['#8FC2A0', '#4F957B'], cloth: '#FFF6E4', stripe: '#8CC3A7', echo: '#FFFBE6', accent: '#FF8570', accent2: '#F6BE4F', soft: '#FFE0CF', icing: '#FFF7E8', leaf: '#1F6B53' },
  berry: { sky: ['#F8C6D4', '#FAD0DA', '#FCDCE0', '#FBD3CD', '#FBC0AE'], sun: '#FFE9DC', hills: ['#DB7F9E', '#A94470'], cloth: '#FFF3EC', stripe: '#D8698D', echo: '#FFF1EA', accent: '#C93A63', accent2: '#A89BEB', soft: '#FFD7DD', icing: '#FFF0F2', leaf: '#3A7560' },
  lemon: { sky: ['#FFE999', '#FFEDAC', '#FFF1BF', '#FFE7B0', '#FFD193'], sun: '#FFFBE6', hills: ['#F6B45A', '#E88455'], cloth: '#FFF9EA', stripe: '#8FB9E3', echo: '#FFFDF0', accent: '#FF7A66', accent2: '#7DA9DF', soft: '#FFE1C4', icing: '#FFFAEA', leaf: '#3E8262' },
  seaside: { sky: ['#AEDDDF', '#BEE4E3', '#D2ECE6', '#EAF0DB', '#FCE3BC'], sun: '#FFF5D9', hills: ['#6FB6BE', '#3C8593'], cloth: '#FFF6E6', stripe: '#F2907C', echo: '#F6FFF9', accent: '#F4705F', accent2: '#3F93A6', soft: '#FFE0CB', icing: '#FFF9EE', leaf: '#2C7566' },
};
