// The top and the foot of my scenes: one question big, what to do right under it; and at the foot what else one can press.
import type { ReactNode } from 'react';
import { Line } from '../ui/kit';
import { Fit, FLOOR, Paper } from './pieces';
import type { Size } from './bits';
export const HEAD = (h: number) => Math.round(Math.max(56, Math.min(104, h * 0.142)));
export function Head({
  w,
  h,
  big,
  say,
  tone = 'gold',
  enter,
}: Size & { big: string; say: string[]; tone?: 'gold' | 'paper'; enter?: boolean }) {
  const H = HEAD(h),
    a = H * 0.4,
    b = Math.max(15, Math.min(20, H * 0.24));
  return (
    <Paper
      x={-8}
      y={-14}
      w={w + 16}
      h={H + 14}
      tone={tone}
      seed={11}
      foot
      className={enter ? 'cr-head slam' : 'cr-head'}
    >
      <Line
        size={a / 0.74}
        min={50}
        max={118}
        className="cm-head"
        style={{ left: 22, right: 22, top: 14 + H * 0.15 }}
      >
        {big}
      </Line>
      <span className="cr-under" style={{ left: 22, top: 14 + H * 0.64 }}>
        <Fit say={say} w={w - 28} size={b} weight={700} />
      </span>
    </Paper>
  );
}
export function Acts({ w, h, children }: Size & { children: ReactNode }) {
  const f = FLOOR(h);
  return (
    <Paper y={h - f} w={w} h={f} tone="ink" seed={15} className="cm-floor">
      <div className="cr-acts">{children}</div>
    </Paper>
  );
}
