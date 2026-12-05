import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { createPortal } from "react-dom"
import { Sparkle } from "lucide-react"
import { cva } from "class-variance-authority"
import { playSound } from "@/lib/game-sounds"
import { effectThemes, useEffectsChoice } from "@/lib/effect-themes"
import { cuesFor } from "@/lib/game-cues"
import { changeBetween } from "@/rules-engine"
import { cn } from "@/lib/utils"
import type { CSSProperties, ReactNode } from "react"
import type { Cue, CueType, WinnerKind } from "@/lib/game-cues"
import type {
  EffectShow,
  EffectTheme,
  Lettering,
  TableMotion,
} from "@/lib/effect-themes"
import type { GameEvent, RuleSet } from "@/rules-engine"

// The Game's animations and sounds (#64). `GameEffects` holds the stage the
// effects run on; `useGameEffects()` plays cues on it, `useGameCues` plays
// the cues of each single step of a Game shown live. Effects never block
// anything: the stage takes no taps, and the next Round can be counted
// while one still runs.
//
// Effects on a Participant find their row by `data-participant` (set by
// `ParticipantRows`); rows that are not on screen are skipped. What the
// effects show and play comes from the effect theme (`src/lib/effect-themes`).

type Play = (cues: ReadonlyArray<Cue>) => void

const PlayContext = createContext<Play>(() => {})
/** Until when changes of the shown Game play nothing (ms since epoch). */
const QuietContext = createContext<{ current: number }>({ current: 0 })

const MotionContext = createContext<TableMotion>("standard")

/** How the table under the stage moves (`data-effects`, `ParticipantRows`). */
export function useTableMotion(): TableMotion {
  return useContext(MotionContext)
}

/** How long `useQuietGameCues` keeps the next change quiet. */
const QUIET_FOR = 2000
const ThemeContext = createContext<EffectTheme>(effectThemes.standard)

/** The show of the stage's theme, for the effects that only it shows. */
function useShow(): EffectShow {
  const { show } = useContext(ThemeContext)
  if (!show) throw new Error("The effect theme has no show.")
  return show
}

/** Plays cues on the nearest `GameEffects`; does nothing outside one. */
export function useGameEffects(): Play {
  return useContext(PlayContext)
}

/**
 * Keeps the next change of the shown Game quiet: for steps the server
 * refused, which the screen drops again. Without it, dropping one step would
 * look like an undo and rewind.
 */
export function useQuietGameCues(): () => void {
  const quiet = useContext(QuietContext)
  return useCallback(() => {
    quiet.current = Date.now() + QUIET_FOR
  }, [quiet])
}

/** How long each effect stays on the stage, in ms. */
const lifetime: Record<CueType, number> = {
  lifeLost: 1200,
  bomb: 3400,
  tiebreak: 1700,
  extraRound: 2000,
  swimmer: 1800,
  out: 2400,
  dealer: 800,
  start: 3000,
  undo: 1000,
  winner: 4200,
  closeCall: 2700,
  bomber: 2400,
  longGame: 2600,
}

type Item = { key: number; cue: Cue; reduced: boolean }

const reducedQuery = "(prefers-reduced-motion: reduce)"

/** The device's "Bewegung reduzieren"; false in the server render. */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (listener) => {
      const query = matchMedia(reducedQuery)
      query.addEventListener("change", listener)
      return () => query.removeEventListener("change", listener)
    },
    () => matchMedia(reducedQuery).matches,
    () => false
  )
}

/**
 * The stage for the Game's effects, over the page it wraps, in the Standard
 * theme. As chosen on the device (`EffectsSetting`): with reduced motion (or
 * the phone's "Bewegung reduzieren") effects only tint gently and nothing
 * moves; with effects off nothing plays at all. Sounds follow the sound
 * switch.
 */
export function GameEffects({
  theme: extra,
  children,
}: {
  /** Another theme than Standard (for the playground). */
  theme?: EffectTheme
  children: ReactNode
}) {
  const choice = useEffectsChoice()
  const systemReduced = usePrefersReducedMotion()
  const theme = choice === "off" ? null : (extra ?? effectThemes.standard)
  const motion: TableMotion = !theme
    ? "off"
    : choice === "reduced" || systemReduced
      ? "reduced"
      : theme.show
        ? "show"
        : "standard"
  const current = useRef(theme)
  current.current = theme
  const reduced = useRef(false)
  reduced.current = motion === "reduced"
  const [items, setItems] = useState<Array<Item>>([])
  const quiet = useRef(0)
  const timers = useRef(new Set<number>())
  const nextKey = useRef(0)

  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer))
      pending.clear()
    }
  }, [])

  const later = useCallback((ms: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      run()
    }, ms)
    timers.current.add(timer)
  }, [])

  const play = useCallback<Play>(
    (cues) => {
      for (const cue of cues) {
        later(cue.at ?? 0, () => {
          // Effects switched off, also since the cue was played.
          if (!current.current) return
          playSounds(cue, current.current)
          const key = nextKey.current++
          setItems((shown) => [
            ...shown,
            { key, cue, reduced: reduced.current },
          ])
          later(lifetime[cue.type], () =>
            setItems((shown) => shown.filter((item) => item.key !== key))
          )
        })
      }
    },
    [later]
  )

  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return (
    <PlayContext.Provider value={play}>
      <QuietContext.Provider value={quiet}>
        <MotionContext.Provider value={motion}>
          {children}
        </MotionContext.Provider>
      </QuietContext.Provider>
      {mounted
        ? createPortal(
            <ThemeContext.Provider value={theme ?? effectThemes.standard}>
              <div
                aria-hidden="true"
                data-slot="effect-stage"
                className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
              >
                {items.map((item) => (
                  <CueView
                    key={item.key}
                    cue={item.cue}
                    reduced={item.reduced}
                  />
                ))}
              </div>
            </ThemeContext.Provider>,
            document.body
          )
        : null}
    </PlayContext.Provider>
  )
}

/**
 * Plays the effects of each single step of a shown Game: an Event recorded
 * or taken back, a Tiebreak added. Nothing plays for the Game as first
 * shown, nor when several steps arrive at once (Rounds sent after being
 * offline, catching up after a lost connection), nor for steps the server
 * refused (`useQuietGameCues`).
 */
export function useGameCues({
  ruleSet,
  seatingOrder,
  events,
}: {
  ruleSet: RuleSet
  seatingOrder: ReadonlyArray<string>
  events: ReadonlyArray<GameEvent>
}) {
  const play = useGameEffects()
  const quiet = useContext(QuietContext)
  const shown = useRef(events)
  useEffect(() => {
    const before = shown.current
    shown.current = events
    if (before === events || Date.now() < quiet.current) return
    try {
      const change = changeBetween(ruleSet, seatingOrder, before, events)
      if (change) play(cuesFor(change, ruleSet, events))
    } catch {
      // An Event log the rules refuse shows no effect.
    }
  }, [events, ruleSet, seatingOrder, play, quiet])
}

function playSounds(cue: Cue, { sounds }: EffectTheme) {
  switch (cue.type) {
    case "lifeLost":
      if (cue.sound !== false) playSound(sounds.hit)
      return
    case "bomb":
      playSound(sounds.fuse)
      playSound(sounds.blast, 0.8)
      return
    case "tiebreak":
      playSound(sounds.clash)
      return
    case "extraRound":
      playSound(sounds.bell)
      return
    case "swimmer":
      playSound(sounds.splash)
      return
    case "out":
      if (cue.drowned) playSound(sounds.drown)
      if (cue.ids.some((id) => id !== cue.drowned)) playSound(sounds.out)
      return
    case "dealer":
      return
    case "start":
      playSound(sounds.deal)
      playSound(sounds.countdown, 0.2)
      return
    case "undo":
      playSound(sounds.undo)
      return
    case "winner":
      playSound(
        cue.kind === "unbreakable"
          ? sounds.winUnbreakable
          : cue.kind === "untouchable"
            ? sounds.winUntouchable
            : sounds.win
      )
      return
    case "closeCall":
      playSound(sounds.heartbeat)
      return
    case "bomber":
      playSound(sounds.bomber)
      return
    case "longGame":
      playSound(sounds.longGame)
      return
  }
}

function CueView({ cue, reduced }: { cue: Cue; reduced: boolean }) {
  const { show } = useContext(ThemeContext)
  if (!show) return <SoftCue cue={cue} />
  switch (cue.type) {
    case "lifeLost":
      return <LifeLost ids={cue.ids} reduced={reduced} />
    case "bomb":
      return (
        <BombThrown thrower={cue.thrower} hit={cue.hit} reduced={reduced} />
      )
    case "tiebreak":
      return <Tiebreak ids={cue.ids} reduced={reduced} />
    case "extraRound":
      return <ExtraRound deal={cue.deal} reduced={reduced} />
    case "swimmer":
      return <BecameSwimmer id={cue.id} reduced={reduced} />
    case "out":
      return <WentOut ids={cue.ids} drowned={cue.drowned} reduced={reduced} />
    case "dealer":
      return reduced ? null : <DealerMoves from={cue.from} to={cue.to} />
    case "start":
      return <GameStarts ids={cue.ids} reduced={reduced} />
    case "undo":
      return <Rewinding reduced={reduced} />
    case "winner":
      return <WinnerShown kind={cue.kind} reduced={reduced} />
    case "closeCall":
      return <CloseCall reduced={reduced} />
    case "bomber":
      return <Bomber reduced={reduced} />
    case "longGame":
      return <SweatingClock reduced={reduced} />
  }
}

/**
 * The Standard theme's effects: no show, only a soft tint over the rows a
 * step changed; the table itself changes smoothly (`ParticipantRows`).
 */
function SoftCue({ cue }: { cue: Cue }) {
  switch (cue.type) {
    case "lifeLost":
      return <SoftTints ids={cue.ids} tone="hit" />
    case "bomb":
      return <SoftTints ids={cue.hit} tone="hit" />
    case "swimmer":
      return <SoftTints ids={[cue.id]} tone="swimmer" />
    case "out":
      return <SoftTints ids={cue.ids} tone="out" />
    default:
      return null
  }
}

function SoftTints({
  ids,
  tone,
}: {
  ids: ReadonlyArray<string>
  tone: "hit" | "swimmer" | "out"
}) {
  const boxes = useBoxes(ids)
  return boxes.map(({ id, box }) => (
    <Tint key={id} box={box} tone={tone} strength={0.2} />
  ))
}

// ---- Helpers ----------------------------------------------------------------

type Box = { left: number; top: number; width: number; height: number }

function rowOf(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[data-participant="${CSS.escape(id)}"]`
  )
}

function boxOf(element: Element | null): Box | null {
  if (!element) return null
  const { left, top, width, height } = element.getBoundingClientRect()
  return { left, top, width, height }
}

/** The smallest box around all the rows found. */
function boxAround(ids: ReadonlyArray<string>): Box | null {
  const boxes = ids.map((id) => boxOf(rowOf(id))).filter((b) => b !== null)
  if (boxes.length === 0) return null
  const left = Math.min(...boxes.map((b) => b.left))
  const top = Math.min(...boxes.map((b) => b.top))
  const right = Math.max(...boxes.map((b) => b.left + b.width))
  const bottom = Math.max(...boxes.map((b) => b.top + b.height))
  return { left, top, width: right - left, height: bottom - top }
}

const center = (box: Box) => ({
  x: box.left + box.width / 2,
  y: box.top + box.height / 2,
})

/** The page on screen, shaken by explosions. */
function pageElement() {
  return document.querySelector<HTMLElement>("[data-slot=page]")
}

/** The rows' boxes as the effect starts; rows not on screen are left out. */
function useBoxes(ids: ReadonlyArray<string>) {
  const [boxes] = useState(() =>
    ids.flatMap((id) => {
      const box = boxOf(rowOf(id))
      return box ? [{ id, box }] : []
    })
  )
  return boxes
}

/** Runs once the effect is on the stage. */
function useOnStage(run: () => void | (() => void)) {
  const latest = useRef(run)
  useLayoutEffect(() => latest.current(), [])
}

/**
 * An element placed on the stage, animated once. It stays hidden until its
 * animation starts (after `delay`), so its keyframes say when it shows.
 */
function Piece({
  keyframes,
  options,
  className,
  style,
  children,
}: {
  keyframes: Array<Keyframe>
  options: KeyframeAnimationOptions
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useOnStage(() => {
    ref.current?.animate(
      // Without opacity in its keyframes it shows for the whole animation.
      keyframes.some((frame) => frame.opacity !== undefined)
        ? keyframes
        : keyframes.map((frame) => ({ opacity: 1, ...frame })),
      { fill: "forwards", ...options }
    )
  })
  return (
    <div
      ref={ref}
      className={cn("absolute opacity-0", className)}
      style={style}
    >
      {children}
    </div>
  )
}

/** A piece centred on a point. */
function At({
  x,
  y,
  className,
  keyframes,
  options,
  children,
}: {
  x: number
  y: number
  className?: string
  keyframes: Array<Keyframe>
  options: KeyframeAnimationOptions
  children?: ReactNode
}) {
  return (
    <div className="absolute size-0" style={{ left: x, top: y }}>
      <Piece
        keyframes={keyframes}
        options={options}
        className={cn("-translate-1/2", className)}
      >
        {children}
      </Piece>
    </div>
  )
}

const shake: Array<Keyframe> = [
  { transform: "translateX(0)" },
  { transform: "translateX(-7px) rotate(-1deg)" },
  { transform: "translateX(6px) rotate(1deg)" },
  { transform: "translateX(-4px)" },
  { transform: "translateX(3px)" },
  { transform: "translateX(0)" },
]

const pageShake: Array<Keyframe> = [
  { transform: "translate(0, 0)" },
  { transform: "translate(-6px, 4px)" },
  { transform: "translate(7px, -5px)" },
  { transform: "translate(-5px, -3px)" },
  { transform: "translate(4px, 5px)" },
  { transform: "translate(-2px, 1px)" },
  { transform: "translate(0, 0)" },
]

const pop = (to = 1): Array<Keyframe> => [
  { transform: "scale(0)", opacity: 0 },
  { transform: `scale(${to * 1.3})`, opacity: 1, offset: 0.4 },
  { transform: `scale(${to})`, opacity: 1 },
]

const tintVariants = cva("absolute rounded-[14px]", {
  variants: {
    tone: {
      hit: "bg-destructive",
      swimmer: "bg-swimmer",
      out: "bg-foreground",
    },
  },
})

/** A colour flash over a row: the gentle version of every row effect. */
function Tint({
  box,
  tone,
  strength = 0.4,
  delay = 0,
}: {
  box: Box
  tone: "hit" | "swimmer" | "out"
  strength?: number
  delay?: number
}) {
  return (
    <Piece
      className={tintVariants({ tone })}
      style={box}
      keyframes={[{ opacity: strength }, { opacity: 0 }]}
      options={{ duration: 600, delay, easing: "ease-out" }}
    />
  )
}

type LetteringSize = "small" | "word" | "label" | "big" | "huge"

/** Words on the stage, in the theme's lettering. */
const letteringVariants = cva(
  "whitespace-nowrap [-webkit-text-stroke:6px_var(--background)] [paint-order:stroke_fill]",
  {
    variants: {
      lettering: {
        comic: "font-black tracking-tight uppercase italic",
        arcade:
          "font-arcade uppercase [-webkit-text-stroke:4px_var(--background)] [text-shadow:3px_3px_0_var(--background)]",
        medieval: "font-medieval",
      },
      size: { small: "", word: "", label: "", big: "", huge: "" },
    },
    compoundVariants: [
      { lettering: "comic", size: "small", className: "text-2xl" },
      { lettering: "comic", size: "word", className: "text-3xl" },
      { lettering: "comic", size: "label", className: "text-4xl" },
      { lettering: "comic", size: "big", className: "text-5xl" },
      { lettering: "comic", size: "huge", className: "text-8xl" },
      { lettering: "arcade", size: "small", className: "text-sm" },
      { lettering: "arcade", size: "word", className: "text-base" },
      { lettering: "arcade", size: "label", className: "text-xl" },
      { lettering: "arcade", size: "big", className: "text-2xl" },
      { lettering: "arcade", size: "huge", className: "text-6xl" },
      { lettering: "medieval", size: "small", className: "text-3xl" },
      { lettering: "medieval", size: "word", className: "text-4xl" },
      { lettering: "medieval", size: "label", className: "text-5xl" },
      { lettering: "medieval", size: "big", className: "text-6xl" },
      { lettering: "medieval", size: "huge", className: "text-8xl" },
    ],
  }
)

function useLettering(size: LetteringSize) {
  return letteringVariants({ lettering: useShow().lettering, size })
}

/** A word popping up and fading: "BONK!", "Getroffen!". */
function Word({
  x,
  y,
  tilt = -8,
  delay = 0,
  size = "word",
  className,
  children,
}: {
  x: number
  y: number
  tilt?: number
  delay?: number
  size?: LetteringSize
  className?: string
  children: ReactNode
}) {
  const lettering = useLettering(size)
  return (
    <At
      x={x}
      y={y}
      className={cn(lettering, className)}
      keyframes={[
        { transform: `scale(0) rotate(${tilt}deg)`, opacity: 0 },
        {
          transform: `scale(1.25) rotate(${tilt}deg)`,
          opacity: 1,
          offset: 0.2,
        },
        { transform: `scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.7 },
        {
          transform: `scale(1.1) rotate(${tilt}deg) translateY(-12px)`,
          opacity: 0,
        },
      ]}
      options={{ duration: 900, delay, easing: "ease-out" }}
    >
      {children}
    </At>
  )
}

/** Splinters flying apart from a point. */
function Burst({
  x,
  y,
  count = 8,
  distance = 60,
  delay = 0,
  className,
}: {
  x: number
  y: number
  count?: number
  distance?: number
  delay?: number
  className: string
}) {
  const [shards] = useState(() =>
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6
      const reach = distance * (0.6 + Math.random() * 0.6)
      return {
        dx: Math.cos(angle) * reach,
        dy: Math.sin(angle) * reach,
        spin: Math.round(Math.random() * 540 - 270),
      }
    })
  )
  return shards.map((shard, i) => (
    <At
      key={i}
      x={x}
      y={y}
      className={className}
      keyframes={[
        { transform: "translate(0, 0) rotate(0)", opacity: 1 },
        {
          transform: `translate(${shard.dx}px, ${shard.dy + 20}px) rotate(${shard.spin}deg)`,
          opacity: 0,
        },
      ]}
      options={{
        duration: 650,
        delay,
        easing: "cubic-bezier(0.2, 0.7, 0.4, 1)",
      }}
    />
  ))
}

/** Bubbles rising from a row. */
function Bubbles({
  box,
  count = 7,
  rise = 70,
}: {
  box: Box
  count?: number
  rise?: number
}) {
  const [bubbles] = useState(() =>
    Array.from({ length: count }, () => ({
      x: box.left + box.width * (0.2 + Math.random() * 0.6),
      size: 6 + Math.random() * 10,
      delay: Math.random() * 600,
      sway: Math.random() * 16 - 8,
    }))
  )
  return bubbles.map((bubble, i) => (
    <Piece
      key={i}
      className="rounded-full border-2 border-swimmer"
      style={{
        left: bubble.x,
        top: box.top + box.height - 10,
        width: bubble.size,
        height: bubble.size,
      }}
      keyframes={[
        { transform: "translate(0, 0)", opacity: 0 },
        { opacity: 1, offset: 0.15 },
        {
          transform: `translate(${bubble.sway}px, -${rise + box.height / 2}px)`,
          opacity: 0,
        },
      ]}
      options={{ duration: 1100, delay: bubble.delay, easing: "ease-out" }}
    />
  ))
}

/** A heart over the row's lives that bursts into splinters. */
function HeartBreaks({ box, delay = 0 }: { box: Box; delay?: number }) {
  const { icons, pieces } = useShow()
  const x = box.left + box.width - 62
  const y = box.top + box.height / 2
  return (
    <>
      <At
        x={x}
        y={y}
        className="text-destructive"
        keyframes={[
          { transform: "scale(0.3)", opacity: 0 },
          { transform: "scale(1.35)", opacity: 1, offset: 0.55 },
          { transform: "scale(1.1)", opacity: 1, offset: 0.85 },
          { transform: "scale(1.6)", opacity: 0 },
        ]}
        options={{ duration: 380, delay, easing: "ease-out" }}
      >
        <icons.hit
          className="size-9 fill-destructive-muted"
          strokeWidth={2.4}
        />
      </At>
      <Burst x={x} y={y} delay={delay + 340} className={pieces.shard} />
    </>
  )
}

/** A row that was hit: it shakes, flashes red, a heart breaks. */
function HitRow({
  id,
  box,
  delay = 0,
  reduced,
}: {
  id: string
  box: Box
  delay?: number
  reduced: boolean
}) {
  useOnStage(() => {
    if (!reduced) rowOf(id)?.animate(shake, { duration: 420, delay })
  })
  return (
    <>
      <Tint
        box={box}
        tone="hit"
        strength={reduced ? 0.25 : 0.45}
        delay={delay}
      />
      {reduced ? null : <HeartBreaks box={box} delay={delay} />}
    </>
  )
}

// ---- The effects ------------------------------------------------------------

function LifeLost({
  ids,
  reduced,
}: {
  ids: ReadonlyArray<string>
  reduced: boolean
}) {
  const boxes = useBoxes(ids)
  return boxes.map(({ id, box }) => (
    <HitRowWithWord key={id} id={id} box={box} reduced={reduced} />
  ))
}

function HitRowWithWord({
  id,
  box,
  reduced,
}: {
  id: string
  box: Box
  reduced: boolean
}) {
  const word = useShow().words.hit
  return (
    <>
      <HitRow id={id} box={box} reduced={reduced} />
      {reduced || !word ? null : (
        <Word
          x={box.left + box.width * 0.55}
          y={box.top + 4}
          className="text-destructive"
          delay={60}
        >
          {word}
        </Word>
      )}
    </>
  )
}

/**
 * The Bomb: the thrower lights up, a fizzing Bomb falls onto the others,
 * explodes with the screen shaking, and those hit are sooty for a moment.
 */
function BombThrown({
  thrower,
  hit,
  reduced,
}: {
  thrower: string
  hit: ReadonlyArray<string>
  reduced: boolean
}) {
  const [target] = useState(() => {
    const box = boxAround(hit)
    return box ? center(box) : { x: window.innerWidth / 2, y: 300 }
  })
  const boxes = useBoxes(hit)
  const [throwerBox] = useState(() => boxOf(rowOf(thrower)))
  const { icons, words, pieces } = useShow()
  const blast = 800
  useOnStage(() => {
    const row = rowOf(thrower)
    row?.animate(
      [
        { boxShadow: "0 0 0 0 transparent" },
        {
          boxShadow:
            "0 0 0 4px var(--bomb), 0 0 24px 6px color-mix(in oklab, var(--bomb) 60%, transparent)",
        },
        { boxShadow: "0 0 0 0 transparent" },
      ],
      { duration: 700, iterations: reduced ? 1 : 4 }
    )
    if (!reduced) {
      pageElement()?.animate(pageShake, { duration: 450, delay: blast })
    }
  })
  return (
    <>
      {reduced ? null : (
        <>
          <At
            x={target.x}
            y={target.y}
            keyframes={[
              {
                transform: `translateY(${-target.y - 80}px) rotate(-40deg)`,
                opacity: 1,
              },
              {
                transform: "translateY(0) rotate(15deg)",
                opacity: 1,
                offset: 0.97,
              },
              { transform: "translateY(0) scale(1.4)", opacity: 0 },
            ]}
            options={{
              duration: blast,
              easing: "cubic-bezier(0.55, 0, 1, 0.45)",
            }}
          >
            <span className="relative block">
              <icons.bomb
                className={cn("size-14", pieces.projectile)}
                strokeWidth={2.2}
              />
              <Piece
                className="-top-2 -right-2 text-bomb"
                keyframes={[
                  { transform: "scale(0.7) rotate(0)" },
                  { transform: "scale(1.3) rotate(90deg)" },
                ]}
                options={{
                  duration: 120,
                  iterations: 7,
                  direction: "alternate",
                }}
              >
                <Sparkle className="size-5 fill-current" />
              </Piece>
            </span>
          </At>
          <At
            x={target.x}
            y={target.y}
            className="size-24 rounded-full bg-bomb"
            keyframes={[
              { transform: "scale(0)", opacity: 0.95 },
              { transform: "scale(4.5)", opacity: 0 },
            ]}
            options={{ duration: 650, delay: blast, easing: "ease-out" }}
          />
          <At
            x={target.x}
            y={target.y}
            className="size-16 rounded-full bg-destructive"
            keyframes={[
              { transform: "scale(0)", opacity: 0.9 },
              { transform: "scale(3.5)", opacity: 0 },
            ]}
            options={{ duration: 500, delay: blast + 40, easing: "ease-out" }}
          />
          <Burst
            x={target.x}
            y={target.y}
            count={14}
            distance={130}
            delay={blast}
            className={pieces.debris}
          />
          <Word
            x={target.x}
            y={target.y}
            tilt={-6}
            delay={blast + 60}
            size="big"
            className="text-bomb"
          >
            {words.blast}
          </Word>
          {throwerBox ? (
            <At
              x={throwerBox.left + throwerBox.width - 62}
              y={throwerBox.top + throwerBox.height / 2}
              className="text-bomb"
              keyframes={[
                ...pop(),
                { transform: "scale(1)", opacity: 1, offset: 0.85 },
                { transform: "scale(1)", opacity: 0 },
              ]}
              options={{ duration: 2000, delay: blast + 200 }}
            >
              <icons.thrower className="size-9" strokeWidth={2.4} />
            </At>
          ) : null}
        </>
      )}
      {boxes.map(({ id, box }) => (
        <span key={id}>
          <HitRow id={id} box={box} delay={blast + 80} reduced={reduced} />
          <Soot box={box} delay={blast + 80} />
        </span>
      ))}
    </>
  )
}

/** Soot over a row that a Bomb hit, wiped off after a moment. */
function Soot({ box, delay }: { box: Box; delay: number }) {
  return (
    <Piece
      className="rounded-[14px] [background:radial-gradient(circle_at_18%_40%,color-mix(in_oklab,var(--foreground)_80%,transparent),transparent_30%),radial-gradient(circle_at_52%_72%,color-mix(in_oklab,var(--foreground)_75%,transparent),transparent_26%),radial-gradient(circle_at_78%_28%,color-mix(in_oklab,var(--foreground)_80%,transparent),transparent_28%),radial-gradient(circle_at_36%_12%,color-mix(in_oklab,var(--foreground)_60%,transparent),transparent_20%),radial-gradient(circle_at_90%_80%,color-mix(in_oklab,var(--foreground)_60%,transparent),transparent_22%)] dark:[background:radial-gradient(circle_at_18%_40%,color-mix(in_oklab,var(--background)_80%,transparent),transparent_30%),radial-gradient(circle_at_52%_72%,color-mix(in_oklab,var(--background)_75%,transparent),transparent_26%),radial-gradient(circle_at_78%_28%,color-mix(in_oklab,var(--background)_80%,transparent),transparent_28%),radial-gradient(circle_at_36%_12%,color-mix(in_oklab,var(--background)_60%,transparent),transparent_20%),radial-gradient(circle_at_90%_80%,color-mix(in_oklab,var(--background)_60%,transparent),transparent_22%)]"
      style={box}
      keyframes={[
        { opacity: 0 },
        { opacity: 0.85, offset: 0.08 },
        { opacity: 0.85, offset: 0.7 },
        { opacity: 0 },
      ]}
      options={{ duration: 2400, delay }}
    />
  )
}

/** Crossed swords between those in the Tiebreak, sparks; their cards turn. */
function Tiebreak({
  ids,
  reduced,
}: {
  ids: ReadonlyArray<string>
  reduced: boolean
}) {
  const [middle] = useState(() => {
    const box = boxAround(ids)
    return box ? center(box) : null
  })
  const boxes = useBoxes(ids)
  const { icons } = useShow()
  return (
    <>
      {middle ? (
        <At
          x={middle.x}
          y={middle.y}
          className="rounded-full bg-card p-3 text-foreground shadow-lg"
          keyframes={
            reduced
              ? [
                  { opacity: 0 },
                  { opacity: 1, offset: 0.2 },
                  { opacity: 1, offset: 0.8 },
                  { opacity: 0 },
                ]
              : [
                  { transform: "scale(0) rotate(-60deg)", opacity: 0 },
                  {
                    transform: "scale(1.3) rotate(8deg)",
                    opacity: 1,
                    offset: 0.12,
                  },
                  { transform: "scale(1) rotate(0)", opacity: 1, offset: 0.2 },
                  {
                    transform: "scale(1.15) rotate(-6deg)",
                    opacity: 1,
                    offset: 0.28,
                  },
                  { transform: "scale(1) rotate(0)", opacity: 1, offset: 0.8 },
                  { transform: "scale(0.6)", opacity: 0 },
                ]
          }
          options={{ duration: 1500 }}
        >
          <icons.tiebreak className="size-10" strokeWidth={2.2} />
        </At>
      ) : null}
      {middle && !reduced ? (
        <>
          <Burst
            x={middle.x}
            y={middle.y}
            count={10}
            distance={70}
            delay={150}
            className="size-1.5 rounded-full bg-bomb"
          />
          <Burst
            x={middle.x}
            y={middle.y}
            count={10}
            distance={70}
            delay={380}
            className="size-1.5 rounded-full bg-bomb"
          />
        </>
      ) : null}
      {boxes.map(({ id, box }, i) => (
        <TurnedCard
          key={id}
          box={box}
          delay={200 + i * 160}
          reduced={reduced}
        />
      ))}
    </>
  )
}

const ranks = ["7", "8", "9", "10", "B", "D", "K", "A"]

/** The card drawn in the Tiebreak, turned over on the row. */
function TurnedCard({
  box,
  delay,
  reduced,
}: {
  box: Box
  delay: number
  reduced: boolean
}) {
  const [rank] = useState(() => ranks[Math.floor(Math.random() * ranks.length)])
  const style = {
    left: box.left + box.width - 128,
    top: box.top + box.height / 2 - 20,
  }
  const card =
    "flex h-10 w-7 items-center justify-center rounded-[5px] border-[1.5px]"
  const hold = { duration: 1300, delay: reduced ? 0 : delay + 180 }
  return (
    <>
      {reduced ? null : (
        <Piece
          className={cn(card, "border-background bg-primary")}
          style={style}
          keyframes={[{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }]}
          options={{ duration: 180, delay, easing: "ease-in" }}
        />
      )}
      <Piece
        className={cn(card, "border-border bg-card text-sm font-bold")}
        style={style}
        keyframes={
          reduced
            ? [
                { opacity: 0 },
                { opacity: 1, offset: 0.2 },
                { opacity: 1, offset: 0.8 },
                { opacity: 0 },
              ]
            : [
                { transform: "scaleX(0)", opacity: 1 },
                { transform: "scaleX(1)", opacity: 1, offset: 0.14 },
                { transform: "scaleX(1)", opacity: 1, offset: 0.8 },
                { transform: "scaleX(1)", opacity: 0 },
              ]
        }
        options={hold}
      >
        {rank}
      </Piece>
    </>
  )
}

const bannerVariants = cva(
  "flex items-center gap-3 whitespace-nowrap shadow-xl [&_svg]:shrink-0",
  {
    variants: {
      lettering: {
        comic:
          "rounded-2xl border-[3px] px-6 py-3 text-4xl font-black tracking-tight uppercase italic [&_svg]:size-9",
        arcade:
          "rounded-none border-4 px-5 py-4 font-arcade text-lg uppercase [&_svg]:size-6",
        medieval:
          "rounded-sm border-y-[6px] border-double px-7 pt-1 pb-2 font-medieval text-5xl [&_svg]:size-9",
      },
      tone: {
        /** The Extra Round. */
        round: "",
        bomb: "",
      },
    },
    compoundVariants: [
      // Like a boxing round card.
      {
        lettering: "comic",
        tone: "round",
        className: "border-destructive bg-foreground text-background",
      },
      {
        lettering: "comic",
        tone: "bomb",
        className: "border-bomb bg-bomb-muted text-bomb",
      },
      {
        lettering: "arcade",
        tone: "round",
        className:
          "border-primary bg-background text-primary shadow-[6px_6px_0_var(--primary)]",
      },
      {
        lettering: "arcade",
        tone: "bomb",
        className:
          "border-bomb bg-background text-bomb shadow-[6px_6px_0_var(--bomb)]",
      },
      // A herald's banner.
      {
        lettering: "medieval",
        tone: "round",
        className: "border-bomb bg-card text-foreground",
      },
      {
        lettering: "medieval",
        tone: "bomb",
        className: "border-destructive bg-card text-bomb",
      },
    ],
  }
)

function ExtraRound({ deal, reduced }: { deal: number; reduced: boolean }) {
  const { icons, words } = useShow()
  return (
    <Banner tone="round" reduced={reduced} icon={<icons.extraRound />}>
      {words.extraRound(deal)}
    </Banner>
  )
}

function Bomber({ reduced }: { reduced: boolean }) {
  const { icons, words } = useShow()
  return (
    <Banner tone="bomb" reduced={reduced} icon={<icons.bomber />}>
      {words.bomber}
    </Banner>
  )
}

/** Big lettering slammed into the middle of the screen. */
function Banner({
  tone,
  icon,
  reduced,
  children,
}: {
  tone: "round" | "bomb"
  icon: ReactNode
  reduced: boolean
  children: ReactNode
}) {
  const { lettering } = useShow()
  return (
    <At
      x={window.innerWidth / 2}
      y={window.innerHeight * 0.42}
      keyframes={
        reduced
          ? [
              { opacity: 0 },
              { opacity: 1, offset: 0.15 },
              { opacity: 1, offset: 0.8 },
              { opacity: 0 },
            ]
          : [
              { transform: "scale(2.6) rotate(-4deg)", opacity: 0 },
              {
                transform: "scale(0.92) rotate(-4deg)",
                opacity: 1,
                offset: 0.12,
              },
              { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.18 },
              { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.82 },
              {
                transform: "scale(0.8) rotate(-4deg) translateY(-30px)",
                opacity: 0,
              },
            ]
      }
      options={{ duration: 1800, easing: "ease-out" }}
    >
      <div className={bannerVariants({ lettering, tone })}>
        {icon}
        {children}
      </div>
    </At>
  )
}

/** A splash and a lifebuoy dropping onto the new Swimmer's row. */
function BecameSwimmer({ id, reduced }: { id: string; reduced: boolean }) {
  const { icons } = useShow()
  const [box] = useState(() => boxOf(rowOf(id)))
  if (!box) return null
  if (reduced) return <Tint box={box} tone="swimmer" strength={0.3} />
  const { x, y } = center(box)
  return (
    <>
      <Tint box={box} tone="swimmer" strength={0.35} />
      {[0, 220].map((delay) => (
        <At
          key={delay}
          x={x}
          y={y}
          className="h-9 w-32 rounded-[50%] border-[3px] border-swimmer"
          keyframes={[
            { transform: "scale(0.2)", opacity: 1 },
            { transform: "scale(1.7)", opacity: 0 },
          ]}
          options={{ duration: 900, delay: 300 + delay, easing: "ease-out" }}
        />
      ))}
      <At
        x={box.left + box.width - 62}
        y={y}
        className="text-swimmer"
        keyframes={[
          { transform: `translateY(${-y - 60}px) rotate(-120deg)`, opacity: 1 },
          { transform: "translateY(0) rotate(0)", opacity: 1, offset: 0.35 },
          {
            transform: "translateY(-14px) rotate(10deg)",
            opacity: 1,
            offset: 0.45,
          },
          { transform: "translateY(0) rotate(0)", opacity: 1, offset: 0.55 },
          { transform: "translateY(0) rotate(0)", opacity: 1, offset: 0.8 },
          { transform: "translateY(4px)", opacity: 0 },
        ]}
        options={{ duration: 1600, easing: "ease-out" }}
      >
        <icons.swimmer className="size-11" strokeWidth={2.4} />
      </At>
      <Bubbles box={box} count={6} rise={40} />
    </>
  )
}

/**
 * Out: the row tips over and a ghost rises from a skull; the Swimmer
 * drowns instead, sinking with bubbles.
 */
function WentOut({
  ids,
  drowned,
  reduced,
}: {
  ids: ReadonlyArray<string>
  drowned: string | null
  reduced: boolean
}) {
  const boxes = useBoxes(ids)
  const { icons, words } = useShow()
  useOnStage(() => {
    if (reduced) return
    for (const id of ids) {
      rowOf(id)?.animate(
        id === drowned
          ? [
              { transform: "translateY(0) scale(1)" },
              {
                transform: "translateY(10px) scale(0.96) rotate(1deg)",
                offset: 0.3,
              },
              {
                transform: "translateY(12px) scale(0.95) rotate(-1deg)",
                offset: 0.7,
              },
              { transform: "translateY(0) scale(1)" },
            ]
          : [
              { transform: "rotate(0)", filter: "grayscale(0)" },
              {
                transform: "rotate(-4deg) translateY(4px)",
                filter: "grayscale(1)",
                offset: 0.25,
              },
              {
                transform: "rotate(-4deg) translateY(4px)",
                filter: "grayscale(1)",
                offset: 0.75,
              },
              { transform: "rotate(0)", filter: "grayscale(1)" },
            ],
        { duration: 1600, easing: "ease-in-out" }
      )
    }
  })
  return boxes.map(({ id, box }) => {
    const { x, y } = center(box)
    if (reduced) return <Tint key={id} box={box} tone="out" strength={0.25} />
    return id === drowned ? (
      <span key={id}>
        <Tint box={box} tone="swimmer" strength={0.35} />
        <Bubbles box={box} count={10} rise={80} />
        <Word
          x={x}
          y={box.top - 6}
          tilt={-4}
          delay={300}
          size="small"
          className="text-swimmer"
        >
          {words.drowned}
        </Word>
      </span>
    ) : (
      <span key={id}>
        <At
          x={box.left + box.width - 62}
          y={y}
          className="text-foreground"
          keyframes={[
            ...pop(),
            { transform: "scale(1)", opacity: 1, offset: 0.8 },
            { transform: "scale(0.8)", opacity: 0 },
          ]}
          options={{ duration: 1500 }}
        >
          <icons.out className="size-10" strokeWidth={2.2} />
        </At>
        <At
          x={box.left + box.width - 62}
          y={y}
          className="text-muted-foreground"
          keyframes={[
            { transform: "translate(0, 0)", opacity: 0 },
            { transform: "translate(-8px, -30px)", opacity: 0.9, offset: 0.3 },
            { transform: "translate(8px, -70px)", opacity: 0.7, offset: 0.65 },
            { transform: "translate(-4px, -110px)", opacity: 0 },
          ]}
          options={{ duration: 1500, delay: 600, easing: "ease-out" }}
        >
          <icons.soul className="size-9" strokeWidth={2.2} />
        </At>
        {words.out ? (
          <Word
            x={box.left + box.width * 0.4}
            y={y}
            tilt={-3}
            delay={250}
            size="small"
            className="text-destructive"
          >
            {words.out}
          </Word>
        ) : null}
      </span>
    )
  })
}

/** Three cards flying to the next Dealer's badge. */
function DealerMoves({ from, to }: { from: string; to: string }) {
  const [path] = useState(() => {
    const a = boxOf(rowOf(from))
    const b = boxOf(rowOf(to))
    return a && b
      ? {
          from: { x: a.left + 18, y: a.top + a.height },
          to: { x: b.left + 18, y: b.top + b.height },
        }
      : null
  })
  if (!path) return null
  const dx = path.to.x - path.from.x
  const dy = path.to.y - path.from.y
  return [0, 1, 2].map((i) => (
    <At
      key={i}
      x={path.from.x + i * 2}
      y={path.from.y - i * 2}
      className="h-5.5 w-4 rounded-[3px] border border-background bg-primary"
      keyframes={[
        { transform: "translate(0, 0) rotate(-10deg)", opacity: 0 },
        { opacity: 1, offset: 0.1 },
        {
          transform: `translate(${dx}px, ${dy}px) rotate(${10 + i * 6}deg)`,
          opacity: 1,
          offset: 0.85,
        },
        {
          transform: `translate(${dx}px, ${dy}px) rotate(${10 + i * 6}deg)`,
          opacity: 0,
        },
      ]}
      options={{
        duration: 650,
        delay: i * 40,
        easing: "cubic-bezier(0.32, 0.72, 0, 1)",
      }}
    />
  ))
}

/** Cards dealt onto every row, then the countdown ("3, 2, 1, Schwimmen!"). */
function GameStarts({
  ids,
  reduced,
}: {
  ids: ReadonlyArray<string>
  reduced: boolean
}) {
  const boxes = useBoxes(ids)
  const origin = { x: window.innerWidth / 2, y: window.innerHeight + 40 }
  const steps = useShow().words.countdown
  const count = useLettering("huge")
  const go = useLettering("big")
  return (
    <>
      {reduced
        ? null
        : boxes.map(({ id, box }, i) => {
            const target = {
              x: box.left + box.width - 110,
              y: box.top + box.height / 2,
            }
            return (
              <At
                key={id}
                x={origin.x}
                y={origin.y}
                className="h-10 w-7 rounded-[5px] border-[1.5px] border-background bg-primary shadow-md"
                keyframes={[
                  { transform: "translate(0, 0) rotate(0)", opacity: 1 },
                  {
                    transform: `translate(${target.x - origin.x}px, ${target.y - origin.y}px) rotate(${540 + i * 23}deg)`,
                    opacity: 1,
                    offset: 0.75,
                  },
                  {
                    transform: `translate(${target.x - origin.x}px, ${target.y - origin.y}px) rotate(${540 + i * 23}deg)`,
                    opacity: 0,
                  },
                ]}
                options={{
                  duration: 800,
                  delay: i * 90,
                  easing: "cubic-bezier(0.32, 0.72, 0, 1)",
                }}
              />
            )
          })}
      {steps.map((step, i) => (
        <At
          key={step}
          x={window.innerWidth / 2}
          y={window.innerHeight * 0.42}
          className={
            i === steps.length - 1
              ? cn(go, "text-swimmer")
              : cn(count, "text-primary")
          }
          keyframes={
            reduced
              ? [
                  { opacity: 0 },
                  { opacity: 1, offset: 0.2 },
                  { opacity: 1, offset: 0.7 },
                  { opacity: 0 },
                ]
              : [
                  { transform: "scale(1.8)", opacity: 0 },
                  { transform: "scale(1)", opacity: 1, offset: 0.25 },
                  { transform: "scale(1)", opacity: 1, offset: 0.7 },
                  { transform: "scale(0.7)", opacity: 0 },
                ]
          }
          options={{
            duration: i === steps.length - 1 ? 900 : 700,
            delay: 200 + i * 700,
          }}
        >
          {step}
        </At>
      ))}
    </>
  )
}

/** The label in the corner while a step is taken back. */
const undoLabelVariants = cva(
  "flex items-center gap-1.5 bg-foreground px-2.5 py-1 text-background",
  {
    variants: {
      lettering: {
        comic:
          "rounded-md font-mono text-xl font-bold [&_svg]:size-5 [&_svg]:fill-current",
        arcade: "rounded-none font-arcade text-sm [&_svg]:size-4",
        medieval: "rounded-sm font-medieval text-2xl [&_svg]:size-5",
      } satisfies Record<Lettering, string>,
    },
  }
)

/** Undo: the screen rewinds like a video tape. */
function Rewinding({ reduced }: { reduced: boolean }) {
  const { icons, words, lettering } = useShow()
  useOnStage(() => {
    if (reduced) return
    pageElement()?.animate(
      [
        { transform: "translateX(0) skewX(0)", filter: "none" },
        {
          transform: "translateX(-4px) skewX(2deg)",
          filter: "contrast(1.3) saturate(0.4)",
        },
        {
          transform: "translateX(3px) skewX(-1deg)",
          filter: "contrast(1.3) saturate(0.4)",
        },
        {
          transform: "translateX(-2px) skewX(1deg)",
          filter: "contrast(1.2) saturate(0.6)",
        },
        { transform: "translateX(0) skewX(0)", filter: "none" },
      ],
      { duration: 800 }
    )
  })
  return (
    <>
      {reduced ? null : (
        <>
          <Piece
            className="inset-0 [background:repeating-linear-gradient(0deg,color-mix(in_oklab,var(--foreground)_14%,transparent)_0_2px,transparent_2px_5px)]"
            keyframes={[
              { opacity: 0 },
              { opacity: 1, offset: 0.1 },
              { opacity: 1, offset: 0.8 },
              { opacity: 0 },
            ]}
            options={{ duration: 900 }}
          />
          <Piece
            className="inset-x-0 top-0 h-10 bg-foreground/20 blur-[2px]"
            keyframes={[
              { transform: "translateY(110vh)" },
              { transform: "translateY(-60px)" },
            ]}
            options={{ duration: 420, iterations: 2 }}
          />
        </>
      )}
      <Piece
        className={cn(
          "top-[calc(env(safe-area-inset-top)+72px)] left-5",
          undoLabelVariants({ lettering })
        )}
        keyframes={[
          { opacity: 0 },
          { opacity: 1, offset: 0.1 },
          { opacity: 0.3, offset: 0.35 },
          { opacity: 1, offset: 0.55 },
          { opacity: 1, offset: 0.85 },
          { opacity: 0 },
        ]}
        options={{ duration: 950 }}
      >
        <icons.undo />
        {words.undo}
      </Piece>
    </>
  )
}

function Confetti() {
  const { confetti } = useShow().pieces
  const [pieces] = useState(() =>
    Array.from({ length: 80 }, (_, i) => ({
      x: Math.random() * window.innerWidth,
      drift: Math.random() * 120 - 60,
      spin: Math.random() * 900 - 450,
      delay: Math.random() * 700,
      duration: 2200 + Math.random() * 1200,
      shape: confetti[i % confetti.length],
    }))
  )
  return pieces.map((piece, i) => (
    <Piece
      key={i}
      className={cn("top-0", piece.shape)}
      style={{ left: piece.x }}
      keyframes={[
        { transform: "translate(0, -20px) rotate(0)", opacity: 1 },
        { opacity: 1, offset: 0.8 },
        {
          transform: `translate(${piece.drift}px, ${window.innerHeight + 20}px) rotate(${piece.spin}deg)`,
          opacity: 0,
        },
      ]}
      options={{
        duration: piece.duration,
        delay: piece.delay,
        easing: "cubic-bezier(0.3, 0.2, 0.6, 1)",
      }}
    />
  ))
}

/**
 * The end: a trophy springs in with a shine and confetti falls. Unbreakable:
 * the lifebuoy turns into a crown; Untouchable: a shining shield.
 */
function WinnerShown({
  kind,
  reduced,
}: {
  kind: WinnerKind
  reduced: boolean
}) {
  const { icons } = useShow()
  const x = window.innerWidth / 2
  const y = window.innerHeight * 0.4
  const enter: Array<Keyframe> = reduced
    ? [
        { opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { opacity: 1, offset: 0.85 },
        { opacity: 0 },
      ]
    : [
        { transform: "translateY(260px) scale(0.3)", opacity: 0 },
        { transform: "translateY(-20px) scale(1.1)", opacity: 1, offset: 0.16 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.22 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.85 },
        { transform: "translateY(-30px) scale(0.9)", opacity: 0 },
      ]
  // Unbreakable and Untouchable keep their names in every theme.
  const label =
    kind === "unbreakable"
      ? "Unbreakable"
      : kind === "untouchable"
        ? "Untouchable"
        : null
  return (
    <>
      {reduced ? null : <Confetti />}
      {kind === "unbreakable" ? (
        <>
          <At
            x={x}
            y={y}
            className="text-swimmer"
            keyframes={
              reduced
                ? [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }]
                : [
                    { transform: "translateY(260px) scale(0.3)", opacity: 0 },
                    {
                      transform: "translateY(0) scale(1)",
                      opacity: 1,
                      offset: 0.4,
                    },
                    {
                      transform: "rotate(0) scale(1)",
                      opacity: 1,
                      offset: 0.75,
                    },
                    { transform: "rotate(360deg) scale(0)", opacity: 0 },
                  ]
            }
            options={{ duration: 1300 }}
          >
            <icons.unbreakableFrom className="size-28" strokeWidth={1.8} />
          </At>
          <At
            x={x}
            y={y}
            className="text-bomb drop-shadow-[0_0_24px_var(--bomb)]"
            keyframes={
              reduced
                ? [
                    { opacity: 0 },
                    { opacity: 1, offset: 0.15 },
                    { opacity: 1, offset: 0.85 },
                    { opacity: 0 },
                  ]
                : [
                    { transform: "rotate(-360deg) scale(0)", opacity: 0 },
                    {
                      transform: "rotate(0) scale(1.2)",
                      opacity: 1,
                      offset: 0.12,
                    },
                    {
                      transform: "rotate(0) scale(1)",
                      opacity: 1,
                      offset: 0.18,
                    },
                    {
                      transform: "rotate(0) scale(1)",
                      opacity: 1,
                      offset: 0.85,
                    },
                    { transform: "translateY(-30px) scale(0.9)", opacity: 0 },
                  ]
            }
            options={{ duration: 2800, delay: reduced ? 600 : 1250 }}
          >
            <icons.unbreakable
              className="size-28 fill-bomb-muted"
              strokeWidth={1.6}
            />
          </At>
        </>
      ) : (
        <At
          x={x}
          y={y}
          className={cn(
            kind === "untouchable"
              ? "text-primary drop-shadow-[0_0_28px_var(--primary)]"
              : "text-bomb drop-shadow-[0_0_24px_color-mix(in_oklab,var(--bomb)_70%,transparent)]"
          )}
          keyframes={enter}
          options={{
            duration: 3800,
            easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        >
          {kind === "untouchable" ? (
            <icons.untouchable
              className="size-28 fill-primary/35"
              strokeWidth={1.8}
            />
          ) : (
            <icons.winner
              className="size-28 fill-bomb-muted"
              strokeWidth={1.8}
            />
          )}
        </At>
      )}
      {reduced ? null : (
        <Shine x={x} y={y} delay={kind === "unbreakable" ? 1450 : 650} />
      )}
      {label ? (
        <WordHold
          x={x}
          y={y + 90}
          delay={kind === "unbreakable" ? 1400 : 700}
          reduced={reduced}
        >
          {label}
        </WordHold>
      ) : null}
    </>
  )
}

/** Sparkles flashing around a point: the shine on the trophy. */
function Shine({ x, y, delay }: { x: number; y: number; delay: number }) {
  const { sparkle: Twinkle } = useShow().icons
  return Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2
    return (
      <At
        key={i}
        x={x + Math.cos(angle) * 85}
        y={y + Math.sin(angle) * 85}
        className="text-bomb"
        keyframes={[
          { transform: "scale(0) rotate(0)", opacity: 0 },
          { transform: "scale(1.2) rotate(90deg)", opacity: 1, offset: 0.4 },
          { transform: "scale(0) rotate(180deg)", opacity: 0 },
        ]}
        options={{ duration: 700, delay: delay + (i % 4) * 120 }}
      >
        <Twinkle className="size-5 fill-current" />
      </At>
    )
  })
}

/** Lettering under the trophy that stays while it does. */
function WordHold({
  x,
  y,
  delay,
  reduced,
  children,
}: {
  x: number
  y: number
  delay: number
  reduced: boolean
  children: ReactNode
}) {
  return (
    <At
      x={x}
      y={y}
      className={cn(useLettering("label"), "text-primary")}
      keyframes={
        reduced
          ? [
              { opacity: 0 },
              { opacity: 1, offset: 0.15 },
              { opacity: 1, offset: 0.85 },
              { opacity: 0 },
            ]
          : [
              { transform: "scale(0) rotate(-6deg)", opacity: 0 },
              {
                transform: "scale(1.2) rotate(-6deg)",
                opacity: 1,
                offset: 0.1,
              },
              { transform: "scale(1) rotate(-6deg)", opacity: 1, offset: 0.16 },
              { transform: "scale(1) rotate(-6deg)", opacity: 1, offset: 0.85 },
              { transform: "scale(0.9) rotate(-6deg)", opacity: 0 },
            ]
      }
      options={{ duration: 3400 - delay, delay }}
    >
      {children}
    </At>
  )
}

/** Two left: the edge of the screen pulses with the heartbeat. */
function CloseCall({ reduced }: { reduced: boolean }) {
  return (
    <Piece
      className="inset-0 shadow-[inset_0_0_0_5px_var(--destructive),inset_0_0_60px_10px_color-mix(in_oklab,var(--destructive)_55%,transparent)]"
      keyframes={
        reduced
          ? [{ opacity: 0 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0 }]
          : [
              { opacity: 0 },
              { opacity: 1, offset: 0.08 },
              { opacity: 0.2, offset: 0.18 },
              { opacity: 0.8, offset: 0.25 },
              { opacity: 0 },
            ]
      }
      options={{ duration: reduced ? 2500 : 850, iterations: reduced ? 1 : 3 }}
    />
  )
}

/** A long Game: a clock that sweats. */
function SweatingClock({ reduced }: { reduced: boolean }) {
  const { icons, words } = useShow()
  const x = window.innerWidth / 2
  const y = window.innerHeight * 0.3
  return (
    <>
      {words.longGame ? (
        <Word
          x={x}
          y={y + 70}
          tilt={0}
          size="small"
          className="text-foreground"
        >
          {words.longGame}
        </Word>
      ) : null}
      <At
        x={x}
        y={y}
        className="text-foreground"
        keyframes={
          reduced
            ? [
                { opacity: 0 },
                { opacity: 1, offset: 0.15 },
                { opacity: 1, offset: 0.85 },
                { opacity: 0 },
              ]
            : [
                { transform: "scale(0) rotate(0)", opacity: 0 },
                {
                  transform: "scale(1.1) rotate(-8deg)",
                  opacity: 1,
                  offset: 0.1,
                },
                {
                  transform: "scale(1) rotate(8deg)",
                  opacity: 1,
                  offset: 0.25,
                },
                {
                  transform: "scale(1) rotate(-8deg)",
                  opacity: 1,
                  offset: 0.4,
                },
                {
                  transform: "scale(1) rotate(8deg)",
                  opacity: 1,
                  offset: 0.55,
                },
                {
                  transform: "scale(1) rotate(-6deg)",
                  opacity: 1,
                  offset: 0.7,
                },
                { transform: "scale(1) rotate(0)", opacity: 1, offset: 0.85 },
                { transform: "scale(0.8)", opacity: 0 },
              ]
        }
        options={{ duration: 2400 }}
      >
        <icons.longGame className="size-20" strokeWidth={2} />
      </At>
      {reduced
        ? null
        : [-1, 1, -1, 1].map((side, i) => (
            <At
              key={i}
              x={x + side * (38 + i * 3)}
              y={y - 20 + i * 6}
              className="text-swimmer"
              keyframes={[
                { transform: "translate(0, 0) scale(0.4)", opacity: 0 },
                {
                  transform: "translate(0, 0) scale(1)",
                  opacity: 1,
                  offset: 0.2,
                },
                {
                  transform: `translate(${side * 10}px, 60px) scale(1)`,
                  opacity: 0,
                },
              ]}
              options={{
                duration: 900,
                delay: 300 + i * 380,
                easing: "ease-in",
              }}
            >
              <icons.sweat className="size-5 fill-current" />
            </At>
          ))}
    </>
  )
}
