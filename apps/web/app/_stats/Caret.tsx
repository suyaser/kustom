/** The arrow on a step button (`.st-step`): a square-cut chevron, as tall as the button's type. */
export function Caret({ to }: { to: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
      <path
        d={to === 'left' ? 'M15.5 4.5 8 12l7.5 7.5' : 'm8.5 4.5 7.5 7.5-7.5 7.5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="square"
      />
    </svg>
  );
}
