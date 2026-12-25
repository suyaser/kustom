import type { CSSProperties, ReactNode } from 'react';
import { EntityLink } from '@/components/links/EntityLink';
import { cn } from '@/lib/utils';
import type { Fill, PanelRow } from './types';
import { textWidth } from './width';

/**
 * What hangs on the hall's screens (docs/05-design.md 16.3). Plain markup with no state, so a server page
 * can use it as it is. Sizes are container units: a screen is a size container, so the words are as big as
 * the screen lets them be, on a phone and on a wall.
 */

/** Read out, never drawn. */
function Sr({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

/** Ten panels, five a side: row 0 is the top panel. `label` is what the list is called when read out. */
export function Wing({ side, rows, label }: { side: 'L' | 'R'; rows: readonly PanelRow[]; label: string }) {
  return (
    <ol className="st-wing" data-side={side} aria-label={label}>
      {rows.slice(0, 5).map((row, index) => {
        const name = (
          <>
            {row.name}
            {row.suffix ? <small className="st-suffix"> {row.suffix}</small> : null}
          </>
        );
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: five fixed panels; the player on one may change
            key={index}
            className="st-row"
            data-row={index}
            data-fill={row.fill}
            data-quiet={row.quiet ? '' : undefined}
            style={
              {
                '--i': index,
                // A long name gives way to the lane and the number beside it: nothing runs off a panel.
                '--a': Math.max(
                  1,
                  textWidth(row.name) + (row.suffix ? textWidth(` ${row.suffix}`) * 0.6 : 0),
                ),
                '--b': textWidth(row.sub ?? ''),
                '--c': textWidth(row.num ?? ''),
              } as CSSProperties
            }
          >
            {row.href ? (
              <EntityLink href={row.href} className="st-nm">
                {name}
              </EntityLink>
            ) : (
              <span className="st-nm">{name}</span>
            )}
            {row.you ? <Sr> (you)</Sr> : null}
            {row.sub ? <span className="st-sub">{row.sub}</span> : null}
            {row.num ? <span className="st-num">{row.num}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

export interface StandingRow {
  key: string;
  rank: number | null;
  name: string;
  suffix?: string | null | undefined;
  sub?: string | null | undefined;
  num: string;
  you?: boolean | undefined;
  href?: PanelRow['href'];
}

/** One wing as a list: places `from` to `from + rows.length - 1`. Nine rows fill a wing. */
export function Standing({
  rows,
  from,
  label,
}: {
  rows: readonly StandingRow[];
  from: number;
  label: string;
}) {
  return (
    <ol
      className="st-list"
      start={from}
      aria-label={label}
      style={{ gridTemplateRows: `repeat(${Math.max(rows.length, 9)}, minmax(0, 1fr))` }}
    >
      {rows.map((row, index) => {
        const name = (
          <>
            {row.name}
            {row.suffix ? <small className="st-suffix"> {row.suffix}</small> : null}
          </>
        );
        return (
          <li key={row.key} data-point={from - 1 + index} data-fill={row.you ? 'white' : undefined}>
            <span className="st-rk">{row.rank}</span>
            {row.href ? (
              <EntityLink href={row.href} className="st-nm">
                {name}
              </EntityLink>
            ) : (
              <span className="st-nm">{name}</span>
            )}
            {row.you ? <Sr> (you)</Sr> : null}
            {row.sub ? <span className="st-sub">{row.sub}</span> : null}
            <b className="st-num">{row.num}</b>
          </li>
        );
      })}
    </ol>
  );
}

/** A whole wing that says one thing: a name, a count. */
export function Slab({
  side,
  big,
  small,
  lit = false,
  href,
}: {
  side: 'L' | 'R';
  big: string;
  small?: ReactNode;
  lit?: boolean;
  href?: PanelRow['href'];
}) {
  const fill: Fill = lit ? 'white' : 'dark';
  const style = { '--len': Math.max(3.2, big.length) } as CSSProperties;
  return (
    <div className="st-slab" data-side={side} data-fill={fill} style={style}>
      {href ? (
        <EntityLink href={href} className="st-nm">
          {big}
        </EntityLink>
      ) : (
        <p className="st-nm">{big}</p>
      )}
      {small == null ? null : <p>{small}</p>}
    </div>
  );
}

/** The middle screen's column. Put one `Say` in it, then at most one line and one control. */
export function Mid({ children, className }: { children: ReactNode; className?: string | undefined }) {
  return <div className={cn('st-mid', className)}>{children}</div>;
}

/**
 * The page's h1 on a screen. `size` by length: `xxl` one word, `xl` up to about 16 letters, `l` a short
 * sentence, `m` a longer one, `s` a rule in full, `score` for `9 : 5`.
 */
export function Say({
  size = 'l',
  children,
}: {
  size?: 'xxl' | 'xl' | 'l' | 'm' | 's' | 'score';
  children: ReactNode;
}) {
  return (
    <h1 className="st-say" data-size={size}>
      {children}
    </h1>
  );
}

/** Picks a `Say` size from the length of what it says. */
export function saySize(text: string): 'xl' | 'l' | 'm' {
  return text.length <= 17 ? 'xl' : text.length <= 34 ? 'l' : 'm';
}
