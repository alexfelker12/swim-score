import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Circle, CloudOff, Eye, Heart, Waves } from "lucide-react"
import { DealerBadge } from "@/components/dealer-badge"
import { useTableMotion } from "@/components/game-effects"
import { PersonAvatar } from "@/components/person-avatar"
import { Button } from "@/components/ui/button"
import {
  formatCountdown,
  formatOfflineFor,
  takeoverOpensAt,
} from "@/lib/takeover"
import { liveUpdates } from "@/lib/use-live-game"
import { useServerNow } from "@/lib/use-server-now"
import { cn } from "@/lib/utils"
import type { ComponentProps, ReactNode } from "react"
import type { ParticipantState } from "@/rules-engine"

// The Game table: one row per Participant, for the Scorekeeper, the other
// Participants and Spectators alike.

/**
 * One row per Participant in Seating Order, all the same height; more than
 * fit on the phone scroll. How the table moves comes from the device's
 * effects (`data-effects`, see `useTableMotion`); inside `GameEffects`.
 */
export function ParticipantRows({
  participants,
  states,
  dealer,
  startingLives,
  bombMode = false,
  hideOut = false,
  onTap = null,
}: {
  participants: ReadonlyArray<{
    id: string
    name: string
    /** The profile picture; none for Spectators. */
    image?: string | null
    guest?: boolean
  }>
  states: Array<ParticipantState>
  dealer: string
  startingLives: number
  bombMode?: boolean
  /** Leave out the rows of Participants who are Out. */
  hideOut?: boolean
  /** Null when the viewer does not record, or the Game is about to end. */
  onTap?: ((id: string) => void) | null
}) {
  const motion = useTableMotion()
  const rows = participants
    .map((participant, seat) => ({ participant, state: states[seat] }))
    .filter(({ state }) => !(hideOut && state.status === "out"))

  return (
    <div
      data-slot="participant-rows"
      data-effects={motion}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pt-0.5 pb-3"
    >
      {rows.map(({ participant, state }) => {
        const out = state.status === "out"
        const swimming = state.status === "swimming"
        const status = out
          ? "ausgeschieden"
          : swimming
            ? "schwimmt"
            : `${state.lives} Leben`
        const tappable = onTap !== null && !out
        const dealing = participant.id === dealer && !out
        return (
          <PlayerRow
            key={participant.id}
            data-participant={participant.id}
            state={
              out
                ? "out"
                : bombMode && tappable
                  ? "bomb"
                  : swimming
                    ? "swimmer"
                    : "default"
            }
            onTap={tappable ? () => onTap(participant.id) : undefined}
            aria-label={
              (tappable
                ? `${participant.name}, ${status}. Tippen: ${bombMode ? "wirft die Bombe" : "verliert die Runde"}`
                : `${participant.name}, ${status}`) +
              (dealing ? ", Dealer" : "")
            }
          >
            <PlayerRowTitle>
              <PersonAvatar
                size="md"
                variant={participant.guest ? "guest" : "default"}
                name={participant.name}
                image={participant.image}
              />
              <PlayerRowName>{participant.name}</PlayerRowName>
            </PlayerRowTitle>
            {swimming ? <PlayerRowWater /> : null}
            {out ? (
              <PlayerRowOut />
            ) : swimming ? (
              <SwimmerLabel />
            ) : (
              <LifeHearts lives={state.lives} of={startingLives} />
            )}
            {out ? null : <DealerBadge placement="corner" active={dealing} />}
          </PlayerRow>
        )
      })}
    </div>
  )
}

const playerRowVariants = cva(
  // State changes fade (Out, Swimmer, Bomb); `still:` switches at once.
  "relative isolate flex h-17 w-full shrink-0 items-center justify-between gap-3 rounded-[14px] border-[1.5px] bg-card pr-4.5 pl-3 text-left transition-[opacity,border-color,background-color,scale] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary still:transition-none",
  {
    variants: {
      state: {
        default: "border-border",
        /** The Swimmer: blue border; with an extra theme gently bobbing. */
        swimmer: "border-swimmer still:animate-none show:animate-bob",
        /** Waiting for who threw the Bomb: yellow border. */
        bomb: "border-bomb",
        /** Out: dashed, see-through, keeps its place. */
        out: "border-dashed border-border bg-transparent opacity-50",
      },
    },
    defaultVariants: { state: "default" },
  }
)

/**
 * A Participant's row in the Game (`i05-leben-herzen`), 68 px high: room
 * for the profile picture and, later, a title under the name. With `onTap`
 * the whole row is a button ("verliert die Runde").
 *
 * ```tsx
 * <PlayerRow state="swimmer" onTap={…} aria-label="…">
 *   <PlayerRowTitle>
 *     <PersonAvatar size="md" name="Dario" />
 *     <PlayerRowName>Dario</PlayerRowName>
 *   </PlayerRowTitle>
 *   <SwimmerLabel />
 *   <DealerBadge placement="corner" />
 * </PlayerRow>
 * ```
 */
export function PlayerRow({
  state,
  onTap,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "onClick"> &
  VariantProps<typeof playerRowVariants> & {
    onTap?: () => void
  }) {
  const shared = {
    "data-slot": "player-row",
    className: cn(
      "group/player-row",
      playerRowVariants({ state }),
      onTap &&
        "active:scale-[0.98] active:bg-muted active:duration-100 motion-reduce:active:scale-100",
      className
    ),
  }
  return onTap ? (
    <ButtonPrimitive
      {...(props as ComponentProps<typeof ButtonPrimitive>)}
      {...shared}
      onClick={onTap}
    >
      {children}
    </ButtonPrimitive>
  ) : (
    <div role="group" {...shared} {...props}>
      {children}
    </div>
  )
}

/** Profile picture and name, on the left. */
export function PlayerRowTitle({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      data-slot="player-row-title"
      className={cn("flex min-w-0 items-center gap-3", className)}
      {...props}
    />
  )
}

/** The name, 18 px / 600. */
export function PlayerRowName({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="player-row-name"
      className={cn("truncate text-lg font-semibold", className)}
      {...props}
    />
  )
}

/**
 * The water around the Swimmer's row with an extra effect theme: bubbles
 * rising now and then, and once in a while a shark fin passing by.
 */
export function PlayerRowWater() {
  return (
    <span
      aria-hidden="true"
      data-slot="player-row-water"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden rounded-[inherit] still:hidden show:block"
    >
      {[
        "left-[38%] size-1.5 [animation-delay:0s]",
        "left-[46%] size-2 [animation-delay:1.3s]",
        "left-[57%] size-1 [animation-delay:2.1s]",
        "left-[64%] size-1.5 [animation-delay:3.4s]",
      ].map((bubble) => (
        <span
          key={bubble}
          className={cn(
            "absolute bottom-0 animate-bubble rounded-full border border-swimmer opacity-0",
            bubble
          )}
        />
      ))}
      <svg
        viewBox="0 0 24 16"
        className="absolute -bottom-px left-0 h-4 w-6 animate-fin fill-swimmer opacity-0"
      >
        <path d="M2 16 C8 13 12 6 18 0 C17 6 18 12 22 16 Z" />
      </svg>
    </span>
  )
}

/** "ausgeschieden" in place of the lives; fades in. */
export function PlayerRowOut() {
  return (
    <span className="shrink-0 animate-in text-sm text-muted-foreground duration-500 fade-in-0 still:animate-none">
      ausgeschieden
    </span>
  )
}

const heartVariants = cva(
  // A lost heart fades out, one won back by an undo fades in again.
  "size-5.5 shrink-0 transition-[color,fill] duration-500 ease-out still:transition-none",
  {
    variants: {
      state: {
        left: "fill-destructive text-destructive",
        /** A lost life stays as an outline (`--life-off`). */
        lost: "fill-transparent text-life-off",
      },
    },
  }
)

/** Lives as red hearts (`i05-leben-herzen`); lost ones stay as an outline. */
export function LifeHearts({ lives, of }: { lives: number; of: number }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-1">
      {Array.from({ length: of }, (_, index) => (
        <Heart
          key={index}
          strokeWidth={2}
          className={heartVariants({ state: index < lives ? "left" : "lost" })}
        />
      ))}
    </span>
  )
}

export function SwimmerLabel() {
  return (
    <span className="inline-flex shrink-0 animate-in items-center gap-1.5 text-[15px] font-semibold text-swimmer duration-500 fade-in-0 still:animate-none">
      <Waves className="size-5.5" aria-hidden="true" />
      schwimmt
    </span>
  )
}

const statusLineVariants = cva("flex items-center gap-2.5 rounded-xl text-sm", {
  variants: {
    variant: {
      /** 40 px on `muted`. */
      default: "min-h-10 bg-muted pr-1 pl-3.5",
      /** With "Übernehmen": 48 px. */
      takeover: "min-h-12 bg-muted py-1 pr-1 pl-3.5",
      /** The Scorekeeper offline: inverted. */
      offline: "min-h-10 bg-foreground px-3.5 font-semibold text-background",
    },
  },
  defaultVariants: { variant: "default" },
})

/**
 * The line under the header saying who keeps score: "Du zählst · alle sehen
 * live mit" for the Scorekeeper, "Ben zählt" for the other Participants,
 * "Du schaust zu, Ben zählt" for Spectators. While the Scorekeeper is
 * offline: "Anna ist seit 0:40 offline". The Scorekeeper's own device without
 * a connection: "Offline, 3 Runden nicht gesendet" (ADR 0003), inverted.
 * With `onTakeOver`, the viewer may
 * take over (ADR 0003): at once, or after a countdown while the Scorekeeper
 * has only just gone offline.
 */
export function ScorekeeperStatus({
  viewer,
  scorekeeper,
  offlineSince = null,
  serverTime,
  onTakeOver,
  takingOver = false,
  unsentRounds = null,
}: {
  viewer: "scorekeeper" | "participant" | "spectator"
  /** Display Name; null once the account is deleted. */
  scorekeeper: string | null
  /** Since when the Scorekeeper's device is offline. */
  offlineSince?: Date | null
  /** The server's clock when the Game was loaded. */
  serverTime?: Date
  onTakeOver?: () => void
  takingOver?: boolean
  /** The Scorekeeper's Rounds not sent yet, while offline; null when online. */
  unsentRounds?: number | null
}) {
  const now = useServerNow(serverTime ?? new Date(), offlineSince !== null)
  if (viewer === "scorekeeper" && unsentRounds !== null) {
    return (
      <div className="shrink-0 px-4 pb-2" role="status">
        <div className={statusLineVariants({ variant: "offline" })}>
          <CloudOff className="size-4.5 shrink-0" aria-hidden="true" />
          Offline,{" "}
          {unsentRounds === 0
            ? "Änderungen nicht gesendet"
            : unsentRounds === 1
              ? "1 Runde nicht gesendet"
              : `${unsentRounds} Runden nicht gesendet`}
        </div>
      </div>
    )
  }
  const offlineFor = offlineSince ? now.getTime() - offlineSince.getTime() : 0
  const opensIn = offlineSince
    ? takeoverOpensAt(offlineSince).getTime() - now.getTime()
    : 0
  const who = !scorekeeper ? (
    "niemand zählt"
  ) : offlineSince ? (
    <>
      <span className="font-semibold">{scorekeeper}</span> ist seit{" "}
      {/* The clock differs between server and browser by a moment. */}
      <span className="tabular-nums" suppressHydrationWarning>
        {formatOfflineFor(offlineFor)}
      </span>{" "}
      offline
    </>
  ) : (
    <>
      <span className="font-semibold">{scorekeeper}</span> zählt
    </>
  )
  return (
    <div className="shrink-0 px-4 pb-2">
      <div
        className={statusLineVariants({
          variant: onTakeOver ? "takeover" : "default",
        })}
      >
        {viewer === "scorekeeper" ? (
          <>
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-primary"
            />
            <span className="font-semibold">Du zählst</span>
            {liveUpdates ? (
              <span className="ml-auto truncate pr-2.5 text-muted-foreground">
                alle sehen live mit
              </span>
            ) : null}
          </>
        ) : (
          <>
            {offlineSince ? (
              <Circle
                className="size-2.5 shrink-0 text-muted-foreground"
                strokeWidth={3}
                aria-hidden="true"
              />
            ) : viewer === "spectator" ? (
              <Eye
                className="size-4.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            ) : null}
            <span className="min-w-0 flex-1 truncate first-letter:uppercase">
              {viewer === "spectator" ? <>Du schaust zu, {who}</> : who}
            </span>
            {onTakeOver ? (
              opensIn > 0 ? (
                <span
                  className="shrink-0 pr-2.5 text-muted-foreground tabular-nums"
                  suppressHydrationWarning
                >
                  Übernehmen in {formatCountdown(opensIn)}
                </span>
              ) : (
                <Button
                  variant="soft"
                  size="xs"
                  onClick={onTakeOver}
                  disabled={takingOver}
                >
                  Übernehmen
                </Button>
              )
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

/** The bar at the bottom with the last Event; `children` are `LastEventAction`s. */
export function LastEventBar({
  last,
  emptyText,
  children,
}: {
  last: { round: number; text: string } | null
  /** Before the first Event. */
  emptyText: string
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-14 items-center gap-2 rounded-[14px] bg-muted py-1.5 pr-1.5 pl-3.5">
      {last ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs text-muted-foreground">
            Runde {last.round}
          </span>
          <span className="text-[15px] leading-snug font-medium text-pretty">
            {last.text}
          </span>
        </div>
      ) : (
        <span className="flex-1 text-[15px] text-muted-foreground">
          {emptyText}
        </span>
      )}
      {children}
    </div>
  )
}

/**
 * A step in the bar with the last Event: a 44 px icon ("Rückgängig",
 * "Stechen angeben") so the Event's text keeps the width, or with
 * `showLabel` icon and text.
 */
export function LastEventAction({
  label,
  showLabel = false,
  tone = "default",
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "aria-label" | "variant" | "size"> & {
  label: string
  showLabel?: boolean
  /** `primary` for "Stechen angeben". */
  tone?: "default" | "primary"
}) {
  return (
    <Button
      variant={tone === "primary" ? "raised-primary" : "raised"}
      size={showLabel ? "sm" : "icon"}
      aria-label={showLabel ? undefined : label}
      title={label}
      {...props}
    >
      {children}
      {showLabel ? label : null}
    </Button>
  )
}

const tablePromptVariants = cva(
  "flex h-8.5 shrink-0 items-center px-5 text-[15px]",
  {
    variants: {
      state: {
        default: "text-muted-foreground",
        bomb: "font-semibold text-bomb",
      },
    },
  }
)

/** "Wer hat die Runde verloren?" over the rows; yellow while waiting for the Bomb's thrower. */
export function TablePrompt({
  bomb = false,
  children,
}: {
  bomb?: boolean
  children: ReactNode
}) {
  return (
    <p className={tablePromptVariants({ state: bomb ? "bomb" : "default" })}>
      {children}
    </p>
  )
}

/** "2 Ausgeschiedene ausgeblendet. Anzeigen" under the rows. */
export function HiddenOutNote({
  count,
  onShow,
}: {
  count: number
  onShow: () => void
}) {
  return (
    <p className="shrink-0 px-4 pt-1 text-center text-[15px] text-muted-foreground">
      {count === 1
        ? "1 Ausgeschiedener ausgeblendet."
        : `${count} Ausgeschiedene ausgeblendet.`}{" "}
      <Button variant="link" onClick={onShow}>
        Anzeigen
      </Button>
    </p>
  )
}

/** The loser in the Tiebreak sheet: fixed, "verloren" beside the name. */
export function TiebreakLoser({ name }: { name: string }) {
  return (
    <div className="flex h-13 min-w-0 items-center justify-between gap-2 rounded-xl border-[1.5px] border-border bg-muted px-3.5">
      <span className="truncate font-semibold">{name}</span>
      <span className="shrink-0 text-[13px] text-muted-foreground">
        verloren
      </span>
    </div>
  )
}
