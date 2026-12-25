'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { HallControl, type HallState } from './control';
import { HallContext } from './hall';

/**
 * The group shell's outer box, and the hall behind it (docs/05-design.md 16.1, M24). It stays mounted
 * from page to page, so going to another tab is a walk through one room and never a reload.
 *
 * `.hall-room` is a still picture on the first paint; `control.ts` puts the 3D over it when it may.
 */
export function HallProvider({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  const root = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<HallState>({ mode: 'still', moved: false });
  const [control] = useState(() => new HallControl(setState));

  useEffect(() => {
    if (root.current === null || room.current === null) return;
    return control.mount(root.current, room.current);
  }, [control]);

  return (
    <HallContext.Provider value={control}>
      <div
        ref={root}
        className={cn('hall', className)}
        data-hall={state.mode}
        data-moved={state.moved ? '' : undefined}
      >
        <div ref={room} className="hall-room" aria-hidden="true" />
        {children}
      </div>
    </HallContext.Provider>
  );
}
