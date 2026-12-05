import { useSyncExternalStore } from "react"
import { arcade } from "./arcade"
import { comic } from "./comic"
import { medieval } from "./medieval"
import { standard } from "./standard"
import type { ComponentType } from "react"
import type { Sound } from "@/lib/game-sounds"

// The effect themes (#64): everything the Game's effects show and play that
// can be swapped. The effects themselves (`GameEffects`) keep what happens
// when and where (choreography, timing, colours of the meaning: red for a
// lost Life, blue for the Swimmer); a theme brings the assets. A new theme is
// one more file here, put into `effectThemes`.
//
// Standard has no show: the table changes smoothly, with quiet sounds. The
// extras (Comic, Arcade, Ritter) put a show on the stage on top.

export type EffectThemeId = "standard" | "comic" | "arcade" | "medieval"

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
  sounds: Record<SoundSlot, Sound>
  /** What the theme shows on the stage; null shows nothing but soft tints. */
  show: EffectShow | null
}

/** The assets of a theme's show on the stage. */
export type EffectShow = {
  lettering: Lettering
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
  standard,
  comic,
  arcade,
  medieval,
}

/** The extras: for now only on the playground, not in the Game. */
export const extraThemes = [comic, arcade, medieval]

// ---- The effects chosen on this device ------------------------------------

/**
 * How the Game shows its steps on this device: Standard, Standard with
 * reduced motion (nothing moves, rows only tint), or "off": no animations,
 * effects or sounds at all.
 */
export type EffectsChoice = "standard" | "reduced" | "off"

const STORAGE_KEY = "swim-score:effects"
const DEFAULT: EffectsChoice = "standard"
const listeners = new Set<() => void>()
let chosen: EffectsChoice | null = null

function isChoice(value: unknown): value is EffectsChoice {
  return value === "standard" || value === "reduced" || value === "off"
}

function chosenEffects(): EffectsChoice {
  if (chosen) return chosen
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    // An extra chosen on the playground before counts as Standard.
    chosen = isChoice(stored) ? stored : DEFAULT
  } catch {
    chosen = DEFAULT
  }
  return chosen
}

export function setEffects(choice: EffectsChoice) {
  chosen = choice
  try {
    window.localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // Not kept for next time; the choice still applies now.
  }
  listeners.forEach((listener) => listener())
}

/** The effects chosen on this device (Standard unless chosen). */
export function useEffectsChoice(): EffectsChoice {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    chosenEffects,
    () => DEFAULT
  )
}

/**
 * How the table moves (`data-effects` on `ParticipantRows`): "off" and
 * "reduced" not at all, "standard" smoothly, "show" with an extra's Swimmer
 * in the water. Set by `GameEffects`.
 */
export type TableMotion = "off" | "reduced" | "standard" | "show"
