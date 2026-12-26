import { type ReactNode, Suspense } from 'react';
import { preload } from 'react-dom';
import { FightBar } from './FightBar';
import { FightFoot } from './FightFoot';
import { PlaceLinks } from './PlaceLinks';
import type { ShellProps } from './Shell';
import { SkipLink } from './SkipLink';

/** The front page's faces for reading, for big lines and for the wordmark (`public/fight/fonts`). */
const FACES = ['arc-latin', 'any-latin', 'box'];

/**
 * The original group's shell: the bar and the foot of its front page (`app/fight/route.ts`) around the pages
 * that are still pages of their own, so the whole site has one face. `data-skin="fight"` is what switches
 * the look on, for everything in the document (`app/_skin/fight.css`): the tokens, the faces, the paper.
 *
 * Same contract as `Shell`: the skip link first, one `Main` nav, `<main id="main">`, no h1 of its own. No
 * hall behind it (`HallProvider`): a stage here is a printed poster, so no 3D engine is ever fetched. No
 * Day and Night either: there is one look.
 */
export function FightShell({ children, isAdmin, account }: ShellProps) {
  for (const face of FACES) {
    preload(`/fight/fonts/${face}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  return (
    <SkinRoot>
      <SkipLink />
      <Suspense fallback={null}>
        <FightBar account={account} />
      </Suspense>
      {/* tabIndex -1: the skip link moves focus here in browsers that only scroll to a fragment. */}
      <main id="main" tabIndex={-1} className="skin-main">
        {children}
      </main>
      <FightFoot isAdmin={isAdmin} />
      <PlaceLinks isAdmin={isAdmin} />
    </SkinRoot>
  );
}

function SkinRoot({ children }: { children: ReactNode }) {
  return (
    <div data-skin="fight" className="skin">
      {children}
    </div>
  );
}
