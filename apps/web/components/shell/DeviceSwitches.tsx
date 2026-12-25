'use client';

import type { ReactNode } from 'react';
import { useDevicePref, writeDevicePref } from '@/lib/devicePrefs';
import {
  ALERTS_BLOCKED,
  ALERTS_LABEL,
  ALERTS_LINE,
  ALERTS_UNSUPPORTED,
  AWAKE_LABEL,
  AWAKE_LINE,
  AWAKE_UNSUPPORTED,
  SWITCH_WORDS,
} from '@/lib/tonight/awayCopy';
import { cn } from '@/lib/utils';
import { useAlertsSwitch } from './useAlertsSwitch';
import { useHydrated } from './useTheme';

/**
 * The rows under `Theme` in You's device card: `Alerts` where there is a mouse, `Keep the screen on`
 * where there is a finger. CSS picks the row, so the first paint is the final one. Both start off:
 * nobody is pinged who did not ask (login-incentives section 4).
 */
export function DeviceSwitches() {
  return (
    <>
      <AlertsRow />
      <AwakeRow />
    </>
  );
}

function AlertsRow() {
  const { supported, on, blocked, flip } = useAlertsSwitch();

  return (
    <Row
      id="alerts"
      label={ALERTS_LABEL}
      line={supported ? ALERTS_LINE : ALERTS_UNSUPPORTED}
      note={blocked ? ALERTS_BLOCKED : null}
      checked={on}
      onFlip={supported ? () => void flip() : null}
      className="hidden pointer-fine:flex"
    />
  );
}

function AwakeRow() {
  const on = useDevicePref('awake');
  const hydrated = useHydrated();
  const supported = !hydrated || 'wakeLock' in navigator;
  return (
    <Row
      id="awake"
      label={AWAKE_LABEL}
      line={supported ? AWAKE_LINE : AWAKE_UNSUPPORTED}
      note={null}
      checked={on}
      onFlip={supported ? () => writeDevicePref('awake', !on) : null}
      className="hidden pointer-coarse:flex"
    />
  );
}

/** The Theme row's shape and its switch (`ThemeSwitch`): both words visible, the current one raised. */
function Row({
  id,
  label,
  line,
  note,
  checked,
  onFlip,
  className,
}: {
  /** Fixed, not `useId`: You prints the same bytes on every render (`PremiumSwitches.test.tsx`). */
  id: string;
  label: string;
  line: string;
  note: ReactNode;
  checked: boolean;
  onFlip: (() => void) | null;
  className: string;
}) {
  const labelId = `${id}-label`;
  const lineId = `${id}-line`;
  return (
    <div
      className={cn(
        'min-h-11 flex-wrap items-center justify-between gap-3 border-t border-border px-(--card-pad) py-3',
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
        <span id={labelId} className="font-bold">
          {label}
        </span>
        <span id={lineId} className="text-sm text-pretty text-muted-foreground">
          {line}
        </span>
        {note === null ? null : (
          <span role="alert" className="text-sm font-bold">
            {note}
          </span>
        )}
      </span>
      {onFlip === null ? null : (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelId}
          aria-describedby={lineId}
          onClick={onFlip}
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-stretch gap-1 rounded-control border border-border-strong bg-background p-1"
        >
          {(['off', 'on'] as const).map((word) => (
            <span
              key={word}
              className={cn(
                'flex items-center rounded-chip px-3 text-sm text-muted-foreground',
                (word === 'on') === checked && 'bg-raised font-bold text-foreground',
              )}
            >
              {SWITCH_WORDS[word]}
            </span>
          ))}
        </button>
      )}
    </div>
  );
}
