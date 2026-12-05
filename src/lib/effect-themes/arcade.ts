import {
  Bomb,
  Crown,
  Droplet,
  Gamepad2,
  Ghost,
  HeartCrack,
  HeartPlus,
  Hourglass,
  Joystick,
  RotateCcw,
  Skull,
  Star,
  Trophy,
  Zap,
} from "lucide-react"
import { melody, noise, tone } from "@/lib/game-sounds"
import type { EffectTheme, SoundSlot } from "./index"
import type { Sound } from "@/lib/game-sounds"

// Arcade: pixel lettering, 8-bit square-wave sounds, "GAME OVER"; the new
// Swimmer gets an extra life.

/** A note's frequency, semitones from A4. */
const note = (semitones: number) => 440 * 2 ** (semitones / 12)

/** Square-wave notes in a row, each `step` seconds: chiptune melodies. */
function chip(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  semitones: Array<number>,
  step = 0.07,
  last = step
) {
  melody(
    ctx,
    out,
    at,
    semitones.map((s, i) => [
      note(s),
      i * step,
      i === semitones.length - 1 ? last : step * 0.9,
    ]),
    "square",
    0.13
  )
}

/** Noise in steps getting deeper: the 8-bit crunch of an explosion. */
function crunch(ctx: AudioContext, out: AudioNode, at: number, length = 0.8) {
  const steps = 8
  for (let i = 0; i < steps; i++) {
    noise(ctx, out, at + (i * length) / steps, {
      length: length / steps + 0.02,
      frequency: 4000 / (i + 1),
      volume: 0.7 - i * 0.07,
      attack: 0.002,
    })
  }
}

const sounds: Record<SoundSlot, Sound> = {
  // "Power down": three notes falling.
  hit: (ctx, out, at) => chip(ctx, out, at, [7, 3, -2], 0.06, 0.12),
  fuse: (ctx, out, at) =>
    chip(ctx, out, at, [12, 14, 16, 17, 19, 21, 23, 24, 26, 28], 0.075),
  blast: (ctx, out, at) => {
    crunch(ctx, out, at, 0.9)
    tone(ctx, out, at, {
      type: "square",
      from: 140,
      to: 40,
      length: 0.6,
      volume: 0.2,
    })
  },
  // Two laser zaps.
  clash: (ctx, out, at) => {
    for (const start of [0, 0.18]) {
      tone(ctx, out, at + start, {
        type: "square",
        from: 1800,
        to: 300,
        length: 0.14,
        volume: 0.14,
      })
    }
  },
  // "Next level".
  bell: (ctx, out, at) => chip(ctx, out, at, [0, 4, 7, 12, 7, 12], 0.08, 0.3),
  // An extra life.
  splash: (ctx, out, at) =>
    chip(ctx, out, at, [4, 7, 16, 12, 14, 19], 0.09, 0.25),
  // "Game over": slow, falling, the last note wavering.
  out: (ctx, out, at) => {
    chip(ctx, out, at, [7, 6, 5], 0.22, 0.2)
    tone(ctx, out, at + 0.66, {
      type: "square",
      from: note(4),
      to: note(-8),
      length: 0.7,
      volume: 0.13,
      vibrato: 8,
    })
  },
  drown: (ctx, out, at) => {
    for (let i = 0; i < 6; i++) {
      tone(ctx, out, at + i * 0.13, {
        type: "square",
        from: note(-12 + i),
        to: note(i),
        length: 0.08,
        volume: 0.12,
      })
    }
  },
  deal: (ctx, out, at) => chip(ctx, out, at, [12, 12, 12, 12, 12], 0.09, 0.05),
  // Three beeps and a higher one, like a racing game.
  countdown: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) chip(ctx, out, at + i * 0.7, [0], 0.14)
    chip(ctx, out, at + 2.1, [12], 0.4)
  },
  undo: (ctx, out, at) =>
    chip(ctx, out, at, [24, 21, 17, 14, 12, 9, 5, 2, 0], 0.045, 0.08),
  win: (ctx, out, at) =>
    chip(ctx, out, at, [0, 4, 7, 12, 7, 12, 16, 19, 24], 0.1, 0.6),
  winUnbreakable: (ctx, out, at) => {
    sounds.win(ctx, out, at)
    chip(ctx, out, at + 1.2, [24, 28, 31, 36], 0.07, 0.4)
  },
  winUntouchable: (ctx, out, at) => {
    sounds.win(ctx, out, at)
    chip(ctx, out, at + 1.2, [31, 28, 31, 36, 31, 36], 0.06, 0.4)
  },
  heartbeat: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) {
      chip(ctx, out, at + i * 0.85, [-24], 0.12)
      chip(ctx, out, at + i * 0.85 + 0.18, [-26], 0.12)
    }
  },
  // A combo.
  bomber: (ctx, out, at) =>
    chip(ctx, out, at, [12, 16, 19, 24, 19, 24, 28], 0.06, 0.3),
  longGame: (ctx, out, at) => {
    for (let i = 0; i < 4; i++)
      chip(ctx, out, at + i * 0.5, [i % 2 ? 7 : 12], 0.05)
  },
}

export const arcade: EffectTheme = {
  id: "arcade",
  name: "Arcade",
  sounds,
  show: {
    lettering: "arcade",
    icons: {
      hit: HeartCrack,
      bomb: Bomb,
      thrower: Joystick,
      tiebreak: Zap,
      extraRound: Gamepad2,
      swimmer: HeartPlus,
      out: Skull,
      soul: Ghost,
      undo: RotateCcw,
      winner: Trophy,
      unbreakableFrom: HeartPlus,
      unbreakable: Crown,
      untouchable: Star,
      sparkle: Star,
      bomber: Zap,
      longGame: Hourglass,
      sweat: Droplet,
    },
    words: {
      hit: "-1",
      blast: "KABUMM",
      out: "GAME OVER",
      drowned: "BLUBB",
      extraRound: (deal) => `Runde ${deal}`,
      countdown: ["3", "2", "1", "LOS!"],
      undo: "ZURÜCK",
      bomber: "Combo x3",
      longGame: "Zeit!",
    },
    pieces: {
      projectile: "fill-foreground text-foreground",
      shard: "size-2 bg-destructive",
      debris: "size-3 bg-bomb",
      confetti: [
        "size-2 bg-primary",
        "size-2 bg-bomb",
        "size-2 bg-swimmer",
        "size-2 bg-destructive",
      ],
    },
  },
}
