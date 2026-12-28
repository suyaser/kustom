// What is heard on the site: doors, robots and impacts by film sound makers (SOURCES.txt next to the file), cut and packed into one file.
// Nothing in it rings on a note: that is what made the ones before sound like a toy piano. Another set is two words here.
import made from './kit/film.json';
/** All sounds of it in one file. */
export const FILE = 'sound/kit/film.mp3';
/** tap: any press. tick: a wheel turns. page: another page. yes, no: a champion is open or gone. join: one more is here. call: all ten are here. lane: a lane is drawn, a wheel stops.
 *  set: the teams stand, you are somebody now. win, end, gold: the result, and the belt moves. plop: something hits a face. */
export type SoundName = keyof typeof made.sounds;
/** `sync`: where the click in front of them stands. `sounds`: the takes of each one, where it begins and how long it is, in seconds. */
export const kit = made as unknown as {
  v: string;
  sync: number;
  sounds: Record<SoundName, [at: number, seconds: number][]>;
};
