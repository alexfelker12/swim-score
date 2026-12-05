import { bell, melody, noise, tone } from "@/lib/game-sounds"
import type { EffectTheme, SoundSlot } from "./index"
import type { Sound } from "@/lib/game-sounds"

// Standard: no show on the stage. What changes on the table changes
// smoothly (a lost heart fades, the Dealer badge moves over, rows fade to
// Out; see `ParticipantRows`), rows tint softly, and the sounds are quiet
// and short.

const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5

/** A soft sine "tock" or chime. */
function soft(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  from: number,
  to = from,
  length = 0.18,
  volume = 0.25
) {
  tone(ctx, out, at, { from, to, length, volume, attack: 0.008 })
}

const sounds: Record<SoundSlot, Sound> = {
  hit: (ctx, out, at) => soft(ctx, out, at, 330, 220, 0.16, 0.3),
  fuse: () => {},
  blast: (ctx, out, at) => {
    soft(ctx, out, at, 160, 70, 0.35, 0.4)
    noise(ctx, out, at, { length: 0.3, frequency: 700, volume: 0.15 })
  },
  clash: (ctx, out, at) => {
    bell(ctx, out, at, 1320, [
      [1, 0.08, 0.3],
      [2.1, 0.03, 0.2],
    ])
  },
  bell: (ctx, out, at) => {
    bell(ctx, out, at, 880, [
      [1, 0.15, 0.7],
      [2.76, 0.04, 0.4],
    ])
  },
  splash: (ctx, out, at) => {
    soft(ctx, out, at, 420, 840, 0.12, 0.25)
    soft(ctx, out, at + 0.09, 560, 1120, 0.1, 0.18)
  },
  out: (ctx, out, at) => {
    soft(ctx, out, at, 392, 392, 0.22, 0.22)
    soft(ctx, out, at + 0.2, 294, 294, 0.35, 0.22)
  },
  drown: (ctx, out, at) => {
    soft(ctx, out, at, 300, 150, 0.25, 0.25)
    soft(ctx, out, at + 0.18, 220, 110, 0.3, 0.2)
  },
  deal: () => {},
  countdown: () => {},
  undo: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 0.25,
      filter: "bandpass",
      frequency: 2400,
      toFrequency: 900,
      q: 1,
      volume: 0.12,
      attack: 0.04,
    })
  },
  win: (ctx, out, at) =>
    melody(
      ctx,
      out,
      at,
      [
        [C5, 0, 0.5],
        [E5, 0.12, 0.5],
        [G5, 0.24, 0.5],
        [C6, 0.36, 0.9],
      ],
      "sine",
      0.18
    ),
  winUnbreakable: (ctx, out, at) => sounds.win(ctx, out, at),
  winUntouchable: (ctx, out, at) => sounds.win(ctx, out, at),
  heartbeat: () => {},
  bomber: () => {},
  longGame: () => {},
}

export const standard: EffectTheme = {
  id: "standard",
  name: "Standard",
  sounds,
  show: null,
}
