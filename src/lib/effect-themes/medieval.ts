import {
  Anchor,
  Bird,
  Castle,
  Crown,
  Droplet,
  Flag,
  Flame,
  Hourglass,
  Scroll,
  Shield,
  ShieldOff,
  Skull,
  Sparkles,
  Swords,
} from "lucide-react"
import { bell, melody, noise, tone } from "@/lib/game-sounds"
import type { EffectTheme, SoundSlot } from "./index"
import type { Sound } from "@/lib/game-sounds"

// Mittelalter/Ritter: blackletter lettering, horns, church bells, war drums
// and a cannon. The Swimmer keeps afloat at anchor in the moat, ravens rise
// from the fallen, the Unbreakable gets a castle.

const G4 = 392
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99

/** A brass horn: a soft sawtooth. */
function horn(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  notes: Array<[number, number, number]>
) {
  melody(ctx, out, at, notes, "sawtooth", 0.14, 1400)
}

/** A plucked string (lute, harp): a quickly fading soft triangle. */
function pluck(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  frequency: number
) {
  tone(ctx, out, at, {
    type: "triangle",
    from: frequency,
    length: 0.6,
    volume: 0.3,
    attack: 0.003,
    lowpass: 2500,
  })
}

/** A big drum. */
function drum(ctx: AudioContext, out: AudioNode, at: number, volume = 1) {
  tone(ctx, out, at, { from: 110, to: 45, length: 0.35, volume })
  noise(ctx, out, at, { length: 0.12, frequency: 600, volume: 0.3 * volume })
}

const sounds: Record<SoundSlot, Sound> = {
  // A blow on a shield: a dull thud with a short ring of iron.
  hit: (ctx, out, at) => {
    noise(ctx, out, at, { length: 0.18, frequency: 500, volume: 0.8 })
    tone(ctx, out, at, { from: 160, to: 70, length: 0.2, volume: 0.6 })
    bell(ctx, out, at, 620, [
      [1, 0.12, 0.35],
      [2.3, 0.06, 0.25],
    ])
  },
  // Pitch burning: crackling fire.
  fuse: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 0.9,
      filter: "bandpass",
      frequency: 1200,
      q: 0.8,
      volume: 0.25,
      attack: 0.1,
    })
    for (let i = 0; i < 9; i++) {
      noise(ctx, out, at + Math.random() * 0.8, {
        length: 0.02,
        filter: "highpass",
        frequency: 1800,
        volume: 0.5,
      })
    }
  },
  // A cannon: a deep boom rolling away.
  blast: (ctx, out, at) => {
    tone(ctx, out, at, { from: 90, to: 28, length: 1.3, volume: 1 })
    noise(ctx, out, at, {
      length: 1.8,
      frequency: 900,
      toFrequency: 80,
      volume: 0.8,
    })
  },
  // Swords crossing: a long ringing clash, twice.
  clash: (ctx, out, at) => {
    const steel: Array<[number, number, number]> = [
      [1, 0.22, 0.9],
      [1.51, 0.16, 0.7],
      [2.37, 0.1, 0.5],
      [3.1, 0.06, 0.4],
    ]
    for (const [start, base] of [
      [0, 980],
      [0.28, 1120],
    ]) {
      bell(ctx, out, at + start, base, steel)
      noise(ctx, out, at + start, {
        length: 0.06,
        filter: "highpass",
        frequency: 3000,
        volume: 0.4,
      })
    }
  },
  // A church bell: "ding dong".
  bell: (ctx, out, at) => {
    const ring: Array<[number, number, number]> = [
      [0.5, 0.25, 2.2],
      [1, 0.35, 1.8],
      [1.19, 0.15, 1.4],
      [2, 0.12, 1],
      [2.7, 0.06, 0.7],
    ]
    bell(ctx, out, at, 392, ring)
    bell(ctx, out, at + 0.7, 330, ring)
  },
  // Into the moat.
  splash: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 0.6,
      filter: "bandpass",
      frequency: 1100,
      toFrequency: 300,
      q: 0.7,
      volume: 0.7,
    })
    tone(ctx, out, at + 0.05, { from: 300, to: 120, length: 0.25, volume: 0.4 })
  },
  // Fallen: a drum and a mourning horn.
  out: (ctx, out, at) => {
    drum(ctx, out, at)
    horn(ctx, out, at + 0.15, [
      [G4, 0, 0.45],
      [311.13, 0.45, 0.45],
      [293.66, 0.9, 1.1],
    ])
  },
  // Sinking: slow, deep bubbles.
  drown: (ctx, out, at) => {
    for (let i = 0; i < 5; i++) {
      tone(ctx, out, at + i * 0.26, {
        from: 110 - i * 8,
        to: 320 - i * 25,
        length: 0.16,
        volume: 0.6,
      })
    }
  },
  // Parchment cards.
  deal: (ctx, out, at) => {
    for (let i = 0; i < 6; i++) {
      noise(ctx, out, at + i * 0.1, {
        length: 0.09,
        filter: "bandpass",
        frequency: 1800,
        toFrequency: 900,
        q: 1,
        volume: 0.35,
      })
    }
  },
  // Three drum beats, then the horn calls to battle.
  countdown: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) drum(ctx, out, at + i * 0.7)
    horn(ctx, out, at + 2.1, [
      [C5, 0, 0.15],
      [C5, 0.17, 0.15],
      [G5, 0.34, 0.6],
    ])
  },
  // A harp running down.
  undo: (ctx, out, at) => {
    const scale = [G5 * 2, E5 * 2, C5 * 2, G5, E5, C5, G4, 329.63, 261.63]
    scale.forEach((frequency, i) => pluck(ctx, out, at + i * 0.06, frequency))
  },
  // The heralds' fanfare.
  win: (ctx, out, at) => {
    horn(ctx, out, at, [
      [G4, 0, 0.16],
      [C5, 0.18, 0.16],
      [E5, 0.36, 0.16],
      [G5, 0.54, 0.4],
      [E5, 0.96, 0.16],
      [G5, 1.14, 1],
    ])
    horn(ctx, out, at + 1.14, [[C5, 0, 1]])
    drum(ctx, out, at + 0.54, 0.7)
    drum(ctx, out, at + 1.14, 0.9)
  },
  winUnbreakable: (ctx, out, at) => {
    sounds.win(ctx, out, at)
    sounds.bell(ctx, out, at + 1.6)
  },
  winUntouchable: (ctx, out, at) => {
    sounds.win(ctx, out, at)
    const up = [C5, E5, G5, C5 * 2, E5 * 2, G5 * 2]
    up.forEach((frequency, i) =>
      pluck(ctx, out, at + 1.5 + i * 0.07, frequency)
    )
  },
  // War drums.
  heartbeat: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) {
      drum(ctx, out, at + i * 0.85)
      drum(ctx, out, at + i * 0.85 + 0.2, 0.7)
    }
  },
  // A lute's flourish.
  bomber: (ctx, out, at) => {
    const notes = [293.66, 349.23, 440, 587.33, 440, 587.33]
    notes.forEach((frequency, i) => pluck(ctx, out, at + i * 0.09, frequency))
  },
  // Sand running through the hourglass, then a small bell.
  longGame: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 1.6,
      filter: "highpass",
      frequency: 5000,
      volume: 0.12,
      attack: 0.3,
    })
    bell(ctx, out, at + 1.5, 1320, [
      [1, 0.15, 0.8],
      [2.76, 0.05, 0.5],
    ])
  },
}

export const medieval: EffectTheme = {
  id: "medieval",
  name: "Ritter",
  sounds,
  show: {
    lettering: "medieval",
    icons: {
      hit: ShieldOff,
      bomb: Flame,
      thrower: Castle,
      tiebreak: Swords,
      extraRound: Flag,
      swimmer: Anchor,
      out: Skull,
      soul: Bird,
      undo: Scroll,
      winner: Crown,
      unbreakableFrom: Anchor,
      unbreakable: Castle,
      untouchable: Shield,
      sparkle: Sparkles,
      bomber: Flame,
      longGame: Hourglass,
      sweat: Droplet,
    },
    words: {
      hit: "Getroffen!",
      blast: "Feuer!",
      out: "Gefallen",
      drowned: "Versunken",
      extraRound: (deal) => `${deal}. Waffengang`,
      countdown: ["3", "2", "1", "Zum Angriff!"],
      undo: "Zurück!",
      bomber: "Brandstifter!",
      longGame: "Die Stunden verrinnen",
    },
    pieces: {
      projectile: "fill-bomb text-destructive",
      shard: "h-1 w-3 rounded-full bg-muted-foreground",
      debris: "size-2.5 rounded-full bg-muted-foreground",
      confetti: [
        "size-2.5 rounded-full bg-bomb",
        "size-2.5 rounded-[60%_0] bg-destructive",
        "size-2 rounded-full bg-bomb",
        "size-2.5 rounded-[0_60%] bg-destructive",
      ],
    },
  },
}
