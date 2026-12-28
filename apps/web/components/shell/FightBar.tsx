'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MAIN_NAV_LABEL, SIGN_IN_LABEL, WORDMARK } from '@/lib/shellCopy';
import {
  CLASSIC_PARAM,
  CLASSIC_PLACES,
  PHONE_LABELS,
  PLACE_LABELS,
  PLACES,
  placeOf,
} from '@/lib/skin/places';
import type { ShellAccount } from './TopBar';

/** Inputs that raise the phone keyboard (`TabBar`'s rule). A checkbox or a button does not. */
const TYPING_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', '']);

function raisesKeyboard(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return TYPING_TYPES.has(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}

/**
 * The black bar of the group's front page: KUSTOM, its places, `Sign in`. The places are plain links,
 * not `next/link`: they are on a page outside this app's router. On a phone they sit at the foot of the
 * screen, and go away while the keyboard is up. On a page of `?classic=1` they are the older pages.
 */
export function FightBar({ account }: { account: ShellAccount }) {
  const pathname = usePathname();
  const here = placeOf(pathname);
  const places = useSearchParams().get(CLASSIC_PARAM) === '1' ? CLASSIC_PLACES : PLACES;
  const [typing, setTyping] = useState(false);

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
    <header className="skin-bar">
      <a href={places.tonight} className="skin-brand">
        {WORDMARK}
      </a>
      <nav aria-label={MAIN_NAV_LABEL} data-typing={typing ? '' : undefined}>
        {PLACE_LABELS.map(([key, label]) =>
          places[key] === undefined ? null : (
            <a key={key} href={places[key]} aria-current={key === here ? 'page' : undefined}>
              {PHONE_LABELS[key] === undefined ? (
                label
              ) : (
                <>
                  <span className="skin-long">{label}</span>
                  <span className="skin-short">{PHONE_LABELS[key]}</span>
                </>
              )}
            </a>
          ),
        )}
      </nav>
      {account === 'anonymous' ? (
        <form action="/auth/signin" method="post">
          <input type="hidden" name="next" value={pathname} />
          <button type="submit">{SIGN_IN_LABEL}</button>
        </form>
      ) : null}
    </header>
  );
}
