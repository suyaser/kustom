// The teams are set, people pick, the game loads. One look is enough: your lane, your opponent, how you two stood, what they may still
// pick, and who stands with you. Nobody drew them? Then they are how everybody sits in the League lobby, and whoever picks another role there, or says a lane here, moves two strips.
import { useEffect, useMemo, useRef } from 'react';
import { LANES, LIVE } from '../data/facts';
import { lanePair, seats } from '../night';
import { useMoment, type Size } from './bits';
import { Card, UNDER } from './card';
import { justDrawn } from './draw';
import { justSaid } from './say';

/** The card that hung here last. The program starts again in place when somebody says a lane: the same card is not slammed on a second time. */
const hung = globalThis as { __HUNG?: string },
  card = LIVE
    ? `${LIVE.lobby}|${seats
        .map((s) => s.id + s.side)
        .sort()
        .join()}`
    : 'replay';
export function Ready({ w, h }: Size) {
  useMoment();
  const was = useRef(hung.__HUNG === card).current,
    enter = useRef(!was && !justDrawn()).current;
  useEffect(() => {
    hung.__HUNG = card;
  }, []);
  const fresh = useMemo(() => {
    const ids = was ? (justSaid()?.ids ?? []) : [];
    return LANES.filter((l) => {
      const p = lanePair(l);
      return ids.includes(p.blue.id) || ids.includes(p.red.id);
    });
  }, []);
  return (
    <div className="cr-scene cm-scene">
      <Card w={w} h={h} shown={UNDER} enter={enter} fresh={fresh} />
    </div>
  );
}
