'use client';

import type { Route } from 'next';
import { type ReactNode, useState } from 'react';
import { EntityLink } from '@/components/links/EntityLink';
import type { PlaqueRecord } from '@/lib/stats/stage';
import { Say } from '../_hall/parts';
import { Stage } from '../_hall/Stage';
import type { Scene } from '../_hall/types';
import { Caret } from './Caret';

/**
 * Records in the hall (docs/05-design.md 16.3, M24): the camera stands at the cup, and the plaque beside
 * it shows one record at a time. The record's name is the page's h1.
 *
 * The one client leaf of the Stats tab: only the step needs it. The server sends the first record whole
 * (and every record is a row in the sheet under it), so nothing is missing before this wakes up. Each
 * press turns the cup one step the way it was pressed; the list goes round.
 */
export function RecordsStage({
  scene,
  records,
  seg,
  words,
}: {
  /** The hall at the cup (`recordsScene`); the step only turns the cup. */
  scene: Scene;
  /** At least one record, the first of them the one the server renders (`plaqueRecords`). */
  records: readonly PlaqueRecord[];
  /** The segment choice, drawn by the server. */
  seg: ReactNode;
  /** The two buttons, read out (`lib/stats/funCopy.ts`; passed in so no copy file ships to the browser). */
  words: { before: string; next: string };
}) {
  const [turn, setTurn] = useState(0);
  const total = records.length;
  const record = records[((turn % total) + total) % total];

  return (
    <Stage
      scene={{ ...scene, cupTurn: turn }}
      plaque={
        <div className="st-plaque">
          {seg}
          {record === undefined ? null : (
            // The h1 changes with the step, so the block says itself again, without cutting in.
            <div className="st-engrave" aria-live="polite" aria-atomic="true">
              <Say size="m">{record.title}</Say>
              <p className="st-huge">
                {record.value}
                {record.unit === null ? null : <small> {record.unit}</small>}
              </p>
              {record.byHref === null ? (
                <p className="st-by">
                  {record.by}
                  {record.you ? <span className="sr-only"> (you)</span> : null}
                </p>
              ) : (
                <EntityLink href={record.byHref as Route} className="st-by">
                  {record.by}
                  {record.you ? <span className="sr-only"> (you)</span> : null}
                </EntityLink>
              )}
              {record.when === null ? null : record.gameHref === null ? (
                <p className="st-line">{record.when}</p>
              ) : (
                <EntityLink href={record.gameHref as Route} className="st-line">
                  {record.when}
                </EntityLink>
              )}
            </div>
          )}
          {total < 2 ? null : (
            <div className="st-step">
              <button type="button" aria-label={words.before} onClick={() => setTurn(turn - 1)}>
                <Caret to="left" />
              </button>
              <span className="st-count">{record?.at}</span>
              <button type="button" aria-label={words.next} onClick={() => setTurn(turn + 1)}>
                <Caret to="right" />
              </button>
            </div>
          )}
        </div>
      }
    />
  );
}
