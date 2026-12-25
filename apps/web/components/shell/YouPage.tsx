import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PlayerMonitor } from '@/app/_board/PlayerView';
import { Say } from '@/app/_hall/parts';
import { Sheet } from '@/app/_hall/Sheet';
import { Stage } from '@/app/_hall/Stage';
import { EntityLink } from '@/components/links/EntityLink';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { DESK_SCENE, type PlayerStage, SEAT_EMPTY_LINE, SEAT_EMPTY_TITLE } from '@/lib/board/playerStage';
import type { PageGroup } from '@/lib/groups/pageGroup';
import { DAILY_LABEL } from '@/lib/mystery/copy';
import {
  ACCOUNT_CARD_TITLE,
  ADMIN_CARD_ACTION,
  ADMIN_CARD_TITLE,
  adminCardLine,
  PITCH_FOOT,
  PITCH_TITLE,
  pitchSub,
  SEE_YOUR_PUBLIC_PAGE_LABEL,
  SIGN_IN_WITH_DISCORD_LABEL,
  SIGN_OUT_LABEL,
  signedInAs,
  THIS_DEVICE_CARD_TITLE,
  UNLINKED_TITLE,
  unlinkedLine,
  youInGroup,
} from '@/lib/shellCopy';
import { THEME_PICKER_LABEL } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { DeviceSwitches } from './DeviceSwitches';
import { ThemeSwitch } from './ThemeSwitch';

interface Common {
  group: PageGroup;
  /** `/g/<slug>/you`, where sign-in and sign-out come back to. */
  here: Route;
  /** The daily game, until it is a Tonight card (M14.9). `null` where the group has none yet. */
  daily: Route | null;
  /** Design round 1 (N7): the Discord name for `Signed in as <name>`; absent or null drops the row. */
  discordName?: string | null;
}

export type YouPageProps =
  | (Common & { kind: 'anonymous' })
  | (Common & {
      kind: 'unlinked';
      /** M14.51: the group's creator before they link: the Admin row, so they can get back. */
      admin?: Route | null;
    })
  | (Common & {
      kind: 'linked';
      admin: Route | null;
      /** The owner's row says `You run <Group>.`; an admin's `You help run <Group>.` */
      owner?: boolean;
      /** `/g/<slug>/p/<you>`, the public view of the same page. */
      playerPage: Route | null;
      /**
       * What your monitor says (`playerStage` over the same view `self` draws), or null/absent when
       * your player page could not be read: the monitor then carries the tab's own word as the h1.
       */
      stage?: PlayerStage | null;
      /**
       * Your player page in the self lens (M14.15: `PlayerView lens="self"`, the three tiles, the
       * trend and the games), for the sheet, or `null` when it could not be read.
       */
      self: ReactNode;
      /** You vs them with everyone (M14.35), under the self lens. */
      versus?: ReactNode;
      /**
       * M16.3b's `AI lines about you` card, only for a member of a Premium group with AI lines on
       * (decided on the server); absent renders exactly as before (D1).
       */
      aiLines?: ReactNode;
    });

/**
 * The You tab (M14.7b; the hall since M24, docs/05-design.md 16). You sit at your own desk, facing the
 * crowd, and the monitor on it carries the page's one h1:
 *
 * - linked: your place and your numbers (`PlayerMonitor`), with the ways out under them;
 * - signed in with no player row: which account is yours, and what to do about it;
 * - signed out: `Your seat is empty.`, one line, and the one sign-in button.
 *
 * Everything else is in the sheet, in the order the page always had: Admin first for admins, your
 * player page in the self lens, You vs them, the way to your public page, Daily, the AI lines switch,
 * and the account with this device's switches (Theme, then Alerts or Keep the screen on).
 */
export function YouPage(props: YouPageProps) {
  const { group } = props;
  return (
    <>
      <Stage scene={DESK_SCENE} monitor={<Monitor {...props} />} />
      <Sheet className="flex flex-col gap-4 *:max-w-3xl" peek={<p>{youInGroup(group.name)}</p>}>
        {(props.kind === 'linked' || props.kind === 'unlinked') && props.admin != null ? (
          <Link prefetch="auto" href={props.admin} className={cn(ROW, BLOCK, 'py-4')}>
            <span className="flex flex-col gap-0.5">
              <span className="font-bold">{ADMIN_CARD_TITLE}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {adminCardLine(group.name, props.kind === 'unlinked' || props.owner === true)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-sm text-primary-text">
              {ADMIN_CARD_ACTION}
              <Chevron />
            </span>
          </Link>
        ) : null}

        {props.kind === 'linked' ? (props.self ?? null) : null}
        {props.kind === 'linked' ? (props.versus ?? null) : null}
        {props.kind === 'anonymous' ? <Pitch group={group} /> : null}

        {props.kind === 'linked' && props.playerPage !== null ? (
          <EntityLink href={props.playerPage} className={cn(ROW, BLOCK)}>
            {SEE_YOUR_PUBLIC_PAGE_LABEL}
            <Chevron />
          </EntityLink>
        ) : null}

        {props.kind !== 'anonymous' && props.daily !== null ? (
          <Link prefetch="auto" href={props.daily} className={cn(ROW, BLOCK)}>
            {DAILY_LABEL}
            <Chevron />
          </Link>
        ) : null}

        {props.kind === 'linked' ? (props.aiLines ?? null) : null}

        <Card className="border-0">
          <CardHeader>
            <CardTitle>{props.kind === 'anonymous' ? THIS_DEVICE_CARD_TITLE : ACCOUNT_CARD_TITLE}</CardTitle>
          </CardHeader>
          {props.kind === 'anonymous' || props.discordName == null ? null : (
            <div className="flex min-h-11 items-center border-t border-border px-(--card-pad) py-3 text-muted-foreground">
              {signedInAs(props.discordName)}
            </div>
          )}
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-t border-border px-(--card-pad) py-3">
            <span className="font-bold">{THEME_PICKER_LABEL}</span>
            <ThemeSwitch />
          </div>
          {/* This device's own switches, both off until asked for (login-incentives section 4). */}
          <DeviceSwitches />
          {props.kind === 'anonymous' ? null : (
            <SignOut here={props.here} className={cn(ROW, 'w-full text-start')}>
              <Chevron />
            </SignOut>
          )}
        </Card>
      </Sheet>
    </>
  );
}

/** The screen on your desk: the page's h1, by who is looking. */
function Monitor(props: YouPageProps) {
  if (props.kind === 'anonymous') {
    return (
      <div className="st-monitor" data-slot="you-monitor" data-empty="">
        <header className="mon-head">
          <Say size="m">{SEAT_EMPTY_TITLE}</Say>
          <p className="st-line">{SEAT_EMPTY_LINE}</p>
        </header>
        <form action="/auth/signin" method="post">
          <input type="hidden" name="next" value={props.here} />
          <button type="submit" className="st-big cursor-pointer">
            {SIGN_IN_WITH_DISCORD_LABEL}
          </button>
        </form>
      </div>
    );
  }

  if (props.kind === 'unlinked') {
    return (
      <div className="st-monitor" data-slot="you-monitor" data-empty="">
        <header className="mon-head">
          <Say size="m">{UNLINKED_TITLE}</Say>
          <p className="st-line">{unlinkedLine(props.group.name)}</p>
        </header>
        <div className="mon-foot">
          <SignOut here={props.here} className="st-link" />
        </div>
      </div>
    );
  }

  const foot = (
    <>
      {props.playerPage === null ? null : (
        <EntityLink href={props.playerPage} className="st-link">
          {SEE_YOUR_PUBLIC_PAGE_LABEL}
        </EntityLink>
      )}
      <SignOut here={props.here} className="st-link" />
    </>
  );
  if (props.stage != null) return <PlayerMonitor stage={props.stage} foot={foot} />;
  // The player page could not be read: the tab's own word, and the ways out.
  return (
    <div className="st-monitor" data-slot="you-monitor" data-empty="">
      <header className="mon-head">
        <Say size="m">{YOU_FALLBACK}</Say>
      </header>
      <div className="mon-foot">{foot}</div>
    </div>
  );
}

/** The h1 when the player page could not be read: the tab's own word. */
const YOU_FALLBACK = 'You';

/** Sign out: one form and one action, as a quiet link on the monitor and as a row of the account. */
function SignOut({ here, className, children }: { here: Route; className: string; children?: ReactNode }) {
  return (
    <form action="/auth/signout" method="post">
      <input type="hidden" name="next" value={here} />
      <button type="submit" className={cn(className, 'cursor-pointer')}>
        {SIGN_OUT_LABEL}
        {children}
      </button>
    </form>
  );
}

/** The whole sign-in pitch, under the one line the monitor has room for. Its button is on the monitor. */
function Pitch({ group }: { group: PageGroup }) {
  return (
    <div className="flex flex-col gap-2 bg-card p-(--card-pad)">
      <h2 className="font-display text-lg leading-tight font-extrabold">{PITCH_TITLE}</h2>
      <p className="text-pretty text-muted-foreground">{pitchSub(group.name)}</p>
      <p className="text-sm text-pretty text-muted-foreground">{PITCH_FOOT}</p>
    </div>
  );
}

const ROW =
  'flex min-h-11 items-center justify-between gap-3 border-t border-border px-(--card-pad) py-3 font-bold hover:bg-accent focus-visible:-outline-offset-2';

/** A row that stands alone in the sheet: the card's solid surface, no outer line (16.4). */
const BLOCK = 'border-t-0 bg-card';

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className="size-5 shrink-0 text-muted-foreground"
    >
      <path
        d="m9 6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
