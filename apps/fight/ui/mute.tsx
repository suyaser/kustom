// The switch for the sound. It always says what a press will do. Until the first press the browser keeps the whole page
// silent, and then this says "Turn sound on" too.
import { useSyncExternalStore } from 'react';
import './mute.css';
import { cx } from './kit';
import { sound } from '../sound/sound';
import { ring } from '../sound/hands';

export const useSoundOn = () =>
  useSyncExternalStore(
    sound.watch,
    () => sound.on,
    () => false,
  );
export function Mute({ className, words }: { className?: string; words?: boolean }) {
  const on = useSoundOn(),
    say = on ? 'Mute' : 'Turn sound on';
  return (
    <button
      type="button"
      data-sound
      className={cx(className, !on && 'ask')}
      aria-label={say}
      title={say}
      onClick={(e) => {
        e.stopPropagation();
        if (on) {
          sound.muted = true;
          return;
        }
        sound.muted = false;
        sound.unlock();
        ring();
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="square"
        aria-hidden="true"
      >
        <path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor" stroke="none" />
        {on ? (
          <path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6a8.6 8.6 0 0 1 0 12" />
        ) : (
          <path d="m16.5 9.5 5 5m0-5-5 5" />
        )}
      </svg>
      {words && <span>{say}</span>}
    </button>
  );
}
