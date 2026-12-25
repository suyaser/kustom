'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { currentMainTab, mainTabs } from '@/lib/nav';
import { MAIN_NAV_LABEL } from '@/lib/shellCopy';
import { showsLiveDot, useLiveState } from '@/lib/tonight/live';
import { cn } from '@/lib/utils';
import { LinkPendingProbe, useNavPending } from './navPending';

/** Inputs that raise the phone keyboard. A checkbox or a button does not. */
const TYPING_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', '']);

function raisesKeyboard(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return TYPING_TYPES.has(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}

/**
 * The five places of a group, at the bottom of every screen size since M24 (05-design.md 5.11, 16.5):
 * Tonight, Board, Games, Stats, You. Words in the display face, 60px plus the safe area. On a phone the
 * five share the width; from 640px they sit together in the middle. One nav, so the accessibility tree
 * and the eye both only ever have one.
 *
 * - The current section has `aria-current="page"` and is a block of white light: the hall's own way of
 *   saying "you are here".
 * - It is the first `<nav aria-label="Main">` in the DOM, before `<main>`.
 * - A tap answers on the tab in the same paint (M19.15, 5.9a): `useLinkStatus` through
 *   `LinkPendingProbe`, `data-pending` on the link, a raised block beside the current white one.
 * - While a text field has focus on a touch screen it hides: the keyboard covers it anyway, and on iOS
 *   it would jump above the keyboard.
 *
 * A client component for the current tab (`usePathname`) and the keyboard rule; it is server-rendered
 * first, so it is in the first paint with no JavaScript.
 */
export function TabBar({ group }: { group: PageGroup }) {
  const pathname = usePathname();
  const tabs = mainTabs(group);
  const current = currentMainTab(pathname, group);
  const [typing, setTyping] = useState(false);
  // M14.9 (05-design.md 5.11, STRATEGY 2.5): an 8px dot on Tonight while a lobby is live and
  // the tonight page's channel is subscribed. Decoration: the page says `Live` in words.
  const liveDot = showsLiveDot(useLiveState());
  const { pendingTab } = useNavPending();

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => setTyping(raisesKeyboard(event.target));
    const onFocusOut = () => setTyping(false);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  return (
    <nav
      aria-label={MAIN_NAV_LABEL}
      data-typing={typing ? '' : undefined}
      className="fixed inset-x-0 bottom-0 z-30 flex justify-center border-t border-border bg-card pb-[env(safe-area-inset-bottom)] pointer-coarse:data-typing:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.key === current;
        // M19.15 (5.9a): the tab a tap is waiting on lifts; the tab still on screen keeps `aria-current`
        // and its light until the new page lands.
        const pending = !active && pendingTab === tab.key;
        return (
          <Link
            prefetch="auto"
            key={tab.key}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            data-pending={pending ? '' : undefined}
            className={cn(
              '@container relative flex min-h-(--tabbar-h) min-w-0 flex-1 items-center justify-center font-display font-bold text-muted-foreground sm:w-32 sm:flex-none',
              'transition-[color,background-color] duration-(--dur-fast) ease-out focus-visible:-outline-offset-4',
              active ? 'bg-primary-fill text-on-primary-fill' : 'hover:text-foreground',
              pending && 'bg-raised text-foreground',
            )}
          >
            <LinkPendingProbe tab={tab.key} current={active} />
            {/* Large text (05-design 14.13 item 7): the label grows with the text size until it would fill
                its tab, then stops, so a word never breaks mid-word. */}
            <span className="relative max-w-full text-center text-[length:min(var(--fs-tab),34cqi)] leading-none">
              {tab.label}
              {tab.key === 'tonight' && liveDot && !active ? (
                <span
                  aria-hidden="true"
                  data-slot="live-dot"
                  className="absolute top-0 -right-3 size-2 rounded-full bg-primary-fill"
                />
              ) : null}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
