'use client';

import { useEffect } from 'react';
import { keeperOf, placeFor } from '@/lib/skin/places';

/**
 * Every link in the original group's pages is still built from the older addresses (`lib/nav.ts`), and those
 * answer (Discord and WhatsApp are full of them). Here a click on one goes straight to its new place, with
 * no stop at the older page on the way. Only a plain click: a new tab, a copied address and a page without
 * JavaScript use the older address, which sends the visitor on by itself.
 *
 * It listens before the links' own handlers and stops the click there, so `next/link` leaves it alone.
 */
export function PlaceLinks({ isAdmin }: { isAdmin: boolean }) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (link === null || link.origin !== location.origin) return;
      if (link.hasAttribute('download') || (link.target !== '' && link.target !== '_self')) return;
      const kept = keeperOf(Object.fromEntries(new URLSearchParams(location.search)));
      const place = placeFor(new URL(link.href), { isAdmin, from: location.pathname, kept });
      if (place === null) return;
      event.preventDefault();
      location.assign(place);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [isAdmin]);
  return null;
}
