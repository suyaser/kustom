'use client';

import { useAlertsSwitch } from '@/components/shell/useAlertsSwitch';
import { useHydrated } from '@/components/shell/useTheme';
import { ALERTS_BLOCKED, ALERTS_LINE, PING_ME, PINGS_ON } from '@/lib/tonight/awayCopy';
import { PEEK_BUTTON } from './KeepOnTop';

/**
 * `Ping me`: You's `Alerts` switch, where a person wants it, on a quiet night with nothing on yet. Off
 * until pressed, silent, only from this open tab, and never in game (`AwaySignals`). A PC browser only,
 * like the switch it is.
 */
export function PingMe() {
  const { supported, on, blocked, flip } = useAlertsSwitch();
  const hydrated = useHydrated();
  if (hydrated && !supported) return null;
  return (
    <span data-slot="ping-me" className="hidden pointer-fine:contents">
      <button
        type="button"
        className={PEEK_BUTTON}
        style={hydrated ? undefined : { visibility: 'hidden' }}
        title={ALERTS_LINE}
        aria-pressed={on}
        onClick={() => void flip()}
      >
        {on ? PINGS_ON : PING_ME}
      </button>
      {blocked ? (
        <span role="alert" className="text-sm font-bold">
          {ALERTS_BLOCKED}
        </span>
      ) : null}
    </span>
  );
}
