import { useSyncExternalStore } from "react"
import { arcade } from "./arcade"
import { comic } from "./comic"
import { medieval } from "./medieval"
import type { ComponentType } from "react"
import type { Sound } from "@/lib/game-sounds"

// The effect themes (#64): everything the Game's effects show and play that
// can be swapped. The effects themselves (`GameEffects`) keep what happens
// when and where (choreography, timing, colours of the meaning: red for a
// lost Life, blue for the Swimmer); a theme brings the assets. A new theme is
// one more file here, put into `effectThemes`.

export type EffectThemeId = "comic" | "arcade" | "medieval"

/** An icon or picture, sized and coloured by the effect (lucide or own SVG). */
export type EffectIcon = ComponentType<{
  className?: string
  strokeWidth?: number
}>

/** The look of words and banners, see `letteringVariants`. */
export type Lettering = "comic" | "arcade" | "medieval"

/** The moments that make a sound; each theme brings all of them. */
export type SoundSlot =
  /** A Life lost. */
  | "hit"
  /** The Bomb's fuse while it falls. */
  | "fuse"
  /** The Bomb going off. */
  | "blast"
  /** Weapons clashing in a Tiebreak. */
  | "clash"
  /** An Extra Round begins. */
  | "bell"
  /** Someone becomes the Swimmer. */
  | "splash"
  /** Someone is Out. */
  | "out"
  /** The Swimmer is Out (drowns). */
  | "drown"
  /** Cards dealt at the start. */
  | "deal"
  /** "3, 2, 1, …" at the start. */
  | "countdown"
  /** The last step taken back. */
  | "undo"
  | "win"
  | "winUnbreakable"
  | "winUntouchable"
  /** Only two left. */
  | "heartbeat"
  /** The third Bomb of one player. */
  | "bomber"
  /** A Game that goes on and on. */
  | "longGame"

export type EffectTheme = {
  id: EffectThemeId
  /** Shown where the theme is chosen. */
  name: string
  lettering: Lettering
  sounds: Record<SoundSlot, Sound>
  icons: {
    /** Over the row's lives as a Life is lost. */
    hit: EffectIcon
    /** What falls onto the others. */
    bomb: EffectIcon
    /** Next to the thrower once the Bomb went off. */
    thrower: EffectIcon
    /** Between those in a Tiebreak. */
    tiebreak: EffectIcon
    /** On the Extra Round's banner. */
    extraRound: EffectIcon
    /** Dropping onto the new Swimmer's row. */
    swimmer: EffectIcon
    /** On the row of someone Out. */
    out: EffectIcon
    /** Rising from the row of someone Out. */
    soul: EffectIcon
    /** With the word when a step is taken back. */
    undo: EffectIcon
    winner: EffectIcon
    /** Unbreakable: this turns into `unbreakable`. */
    unbreakableFrom: EffectIcon
    unbreakable: EffectIcon
    untouchable: EffectIcon
    /** Twinkling around the winner. */
    sparkle: EffectIcon
    bomber: EffectIcon
    longGame: EffectIcon
    /** Dropping off the long Game's icon. */
    sweat: EffectIcon
  }
  /** Lettering on the stage; null shows none. */
  words: {
    hit: string | null
    blast: string
    out: string | null
    drowned: string
    extraRound: (deal: number) => string
    /** One after another at the start; the last one is the "go". */
    countdown: Array<string>
    undo: string
    unbreakable: string
    untouchable: string
    bomber: string
    longGame: string | null
  }
  /** Flying bits, as Tailwind classes with size, shape and colour. */
  pieces: {
    /** How the falling `bomb` icon is filled and coloured. */
    projectile: string
    /** Splinters of the `hit` icon. */
    shard: string
    /** Bits flying from the blast. */
    debris: string
    /** Falling at the end, picked in turn. */
    confetti: Array<string>
  }
}

export const effectThemes: Record<EffectThemeId, EffectTheme> = {
  comic,
  arcade,
  medieval,
}

export const effectThemeList = Object.values(effectThemes)

// ---- The theme chosen on this device ---------------------------------------

const STORAGE_KEY = "swim-score:effect-theme"
const DEFAULT: EffectThemeId = "comic"
const listeners = new Set<() => void>()
let chosen: EffectThemeId | null = null

function isThemeId(value: unknown): value is EffectThemeId {
  return typeof value === "string" && value in effectThemes
}

function chosenTheme(): EffectThemeId {
  if (chosen) return chosen
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    chosen = isThemeId(stored) ? stored : DEFAULT
  } catch {
    chosen = DEFAULT
  }
  return chosen
}

export function setEffectTheme(id: EffectThemeId) {
  chosen = id
  try {
    window.localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // Not kept for next time; the choice still applies now.
  }
  listeners.forEach((listener) => listener())
}

/** The effect theme chosen on this device (Comic unless chosen). */
export function useEffectTheme(): [EffectTheme, (id: EffectThemeId) => void] {
  const id = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    chosenTheme,
    () => DEFAULT
  )
  return [effectThemes[id], setEffectTheme]
}
