import raw from '../art/meta.json';
import './late'; // the mystery figure and the champions nobody has painted yet are in here too
export interface Cut {
  w: number;
  h: number;
  face: [number, number, number];
  facing: 'left' | 'right' | 'front';
  hue: string;
  src: string;
  cut?: string;
}
export const META = raw as unknown as Record<string, Cut>;
export const DIR = 'art/cut/';
