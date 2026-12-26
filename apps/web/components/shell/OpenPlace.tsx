'use client';

import { useEffect } from 'react';

/** Opens a place on the group's front page, in this history entry (`MovedPage`). */
export function OpenPlace({ to }: { to: string }) {
  useEffect(() => {
    location.replace(to);
  }, [to]);
  return null;
}
