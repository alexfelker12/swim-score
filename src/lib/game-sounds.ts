import { useSyncExternalStore } from "react"

// The sounds of the Game's effects, made with Web Audio instead of audio
// files: nothing to download or keep in the app's cache, and every sound
// starts at once. Played only while the device's sound switch is on.

export type SoundName =
  | "bonk"
  | "fuse"
  | "explosion"
  | "clang"
  | "gong"
  | "splash"
  | "sadTrombone"
  | "glug"
  | "deal"
  | "countdown"
  | "rewind"
  | "fanfare"
  | "fanfareUnbreakable"
  | "fanfareUntouchable"
  | "heartbeat"
  | "jingle"
  | "tick"

const STORAGE_KEY = "swim-score:sound"

// ---- The sound switch, kept per device -----------------------------------

const listeners = new Set<() => void>()

function readSoundOn(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off"
  } catch {
    return true
  }
}

let soundOn: boolean | null = null

function isSoundOn() {
  soundOn ??= readSoundOn()
  return soundOn
}

/** Sound on or off for this device (on unless switched off). */
export function setSoundOn(on: boolean) {
  soundOn = on
  try {
    if (on) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, "off")
  } catch {
    // Not kept for next time; the choice still applies now.
  }
  if (on) unlock()
  listeners.forEach((listener) => listener())
}

/** The device's sound switch; on in the server render. */
export function useSoundOn(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    isSoundOn,
    () => true
  )
  return [on, setSoundOn]
}

// ---- Audio --------------------------------------------------------------

let context: AudioContext | null = null
let master: GainNode | null = null

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null
  if (!context) {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = 0.5
    master.connect(context.destination)
  }
  return { ctx: context, out: master! }
}

/**
 * Browsers only let a page make sounds after someone touched it. The first
 * tap anywhere wakes the audio, so sounds of Rounds counted by others (live)
 * play too; the Scorekeeper's own taps do it anyway.
 */
function unlock() {
  const found = audio()
  if (found && found.ctx.state !== "running") void found.ctx.resume()
}

if (typeof window !== "undefined") {
  const wake = () => {
    if (!isSoundOn()) return
    unlock()
    if (context?.state === "running") {
      window.removeEventListener("pointerdown", wake, true)
      window.removeEventListener("keydown", wake, true)
    }
  }
  window.addEventListener("pointerdown", wake, true)
  window.addEventListener("keydown", wake, true)
}

/** Plays a sound now, `delay` seconds later, if sound is on. */
export function playSound(name: SoundName, delay = 0) {
  if (!isSoundOn()) return
  const found = audio()
  if (!found) return
  unlock()
  const { ctx, out } = found
  sounds[name](ctx, out, ctx.currentTime + 0.01 + delay)
}

type Synth = (ctx: AudioContext, out: AudioNode, at: number) => void

/** A tone that fades out: `from` Hz gliding to `to` Hz over its length. */
function tone(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  {
    type = "sine",
    from,
    to = from,
    length,
    volume = 0.6,
    attack = 0.005,
    vibrato = 0,
  }: {
    type?: OscillatorType
    from: number
    to?: number
    length: number
    volume?: number
    attack?: number
    vibrato?: number
  }
) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length)
  if (vibrato > 0) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = 6
    depth.gain.value = vibrato
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(at)
    lfo.stop(at + length)
  }
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(out)
  osc.start(at)
  osc.stop(at + length + 0.05)
}

let noiseBuffer: AudioBuffer | null = null

/** Filtered white noise that fades out: hiss, whoosh, blast. */
function noise(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  {
    length,
    volume = 0.5,
    filter = "lowpass",
    frequency,
    toFrequency = frequency,
    q = 1,
    attack = 0.005,
  }: {
    length: number
    volume?: number
    filter?: BiquadFilterType
    frequency: number
    toFrequency?: number
    q?: number
    attack?: number
  }
) {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer
  source.loop = true
  const shape = ctx.createBiquadFilter()
  shape.type = filter
  shape.Q.value = q
  shape.frequency.setValueAtTime(frequency, at)
  if (toFrequency !== frequency) {
    shape.frequency.exponentialRampToValueAtTime(toFrequency, at + length)
  }
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  source.connect(shape).connect(gain).connect(out)
  source.start(at, Math.random())
  source.stop(at + length + 0.05)
}

/** A struck bell or metal: a few partials decaying at their own pace. */
function bell(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  base: number,
  partials: Array<[ratio: number, volume: number, length: number]>
) {
  for (const [ratio, volume, length] of partials) {
    tone(ctx, out, at, { from: base * ratio, length, volume, attack: 0.002 })
  }
}

/** Notes one after another: [frequency, start, length] in seconds. */
function melody(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  notes: Array<[number, number, number]>,
  type: OscillatorType = "square",
  volume = 0.18
) {
  for (const [frequency, start, length] of notes) {
    tone(ctx, out, at + start, {
      type,
      from: frequency,
      length,
      volume,
      attack: 0.01,
    })
  }
}

const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5

const sounds: Record<SoundName, Synth> = {
  // Comic "bonk": a hollow knock dropping in pitch.
  bonk: (ctx, out, at) => {
    tone(ctx, out, at, { from: 520, to: 90, length: 0.22, volume: 0.8 })
    tone(ctx, out, at, {
      type: "triangle",
      from: 1200,
      to: 300,
      length: 0.06,
      volume: 0.3,
    })
    noise(ctx, out, at, { length: 0.04, frequency: 2500, volume: 0.3 })
  },
  // A burning fuse: crackling hiss.
  fuse: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 0.9,
      filter: "bandpass",
      frequency: 4000,
      toFrequency: 7000,
      q: 2,
      volume: 0.35,
      attack: 0.05,
    })
    for (let i = 0; i < 7; i++) {
      noise(ctx, out, at + 0.08 + i * 0.11 + Math.random() * 0.04, {
        length: 0.025,
        filter: "highpass",
        frequency: 3000,
        volume: 0.4,
      })
    }
  },
  // The blast: a deep thump under a roar of noise.
  explosion: (ctx, out, at) => {
    tone(ctx, out, at, { from: 120, to: 30, length: 0.9, volume: 1 })
    noise(ctx, out, at, {
      length: 1.4,
      frequency: 1800,
      toFrequency: 120,
      volume: 0.9,
    })
    noise(ctx, out, at, {
      length: 0.25,
      filter: "highpass",
      frequency: 2000,
      volume: 0.4,
    })
  },
  // Two swords clashing: bright, inharmonic metal, twice.
  clang: (ctx, out, at) => {
    const metal: Array<[number, number, number]> = [
      [1, 0.25, 0.5],
      [1.47, 0.2, 0.4],
      [2.09, 0.15, 0.35],
      [2.83, 0.1, 0.3],
    ]
    bell(ctx, out, at, 1250, metal)
    noise(ctx, out, at, {
      length: 0.05,
      filter: "highpass",
      frequency: 4000,
      volume: 0.5,
    })
    bell(ctx, out, at + 0.22, 1400, metal)
    noise(ctx, out, at + 0.22, {
      length: 0.05,
      filter: "highpass",
      frequency: 4000,
      volume: 0.5,
    })
  },
  // The boxing bell: "Ding Ding".
  gong: (ctx, out, at) => {
    const ring: Array<[number, number, number]> = [
      [1, 0.4, 1.4],
      [2.76, 0.2, 0.9],
      [5.4, 0.1, 0.5],
    ]
    bell(ctx, out, at, 880, ring)
    bell(ctx, out, at + 0.32, 880, ring)
  },
  // Into the water: a splash and a few bubbles.
  splash: (ctx, out, at) => {
    noise(ctx, out, at, {
      length: 0.5,
      filter: "bandpass",
      frequency: 1500,
      toFrequency: 400,
      q: 0.7,
      volume: 0.7,
      attack: 0.01,
    })
    for (let i = 0; i < 4; i++) {
      tone(ctx, out, at + 0.25 + i * 0.09, {
        from: 300 + i * 80,
        to: 900 + i * 120,
        length: 0.07,
        volume: 0.3,
      })
    }
  },
  // Out: "wah wah wah waaah".
  sadTrombone: (ctx, out, at) => {
    const notes: Array<[number, number, number, number]> = [
      [293.66, 0, 0.32, 0],
      [277.18, 0.36, 0.32, 0],
      [261.63, 0.72, 0.32, 0],
      [246.94, 1.08, 0.9, 6],
    ]
    for (const [frequency, start, length, vibrato] of notes) {
      tone(ctx, out, at + start, {
        type: "sawtooth",
        from: frequency,
        to: vibrato ? frequency * 0.97 : frequency,
        length,
        volume: 0.16,
        attack: 0.04,
        vibrato,
      })
    }
  },
  // Drowning: "gluck gluck", big bubbles rising.
  glug: (ctx, out, at) => {
    for (let i = 0; i < 5; i++) {
      const start = at + i * 0.22 + (i % 2) * 0.04
      tone(ctx, out, start, {
        from: 180 - i * 15,
        to: 520 - i * 40,
        length: 0.12,
        volume: 0.55,
      })
    }
  },
  // Cards dealt: quick flicks.
  deal: (ctx, out, at) => {
    for (let i = 0; i < 6; i++) {
      noise(ctx, out, at + i * 0.09, {
        length: 0.06,
        filter: "bandpass",
        frequency: 3000 + (i % 3) * 600,
        q: 1.5,
        volume: 0.45,
      })
    }
  },
  // "3, 2, 1, Schwimmen!"
  countdown: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) {
      tone(ctx, out, at + i * 0.7, {
        type: "square",
        from: 660,
        length: 0.14,
        volume: 0.15,
      })
    }
    tone(ctx, out, at + 2.1, {
      type: "square",
      from: 1320,
      length: 0.45,
      volume: 0.15,
    })
  },
  // A tape rewinding: a warbling whine rising fast.
  rewind: (ctx, out, at) => {
    tone(ctx, out, at, {
      type: "sawtooth",
      from: 220,
      to: 1600,
      length: 0.7,
      volume: 0.12,
      attack: 0.05,
      vibrato: 40,
    })
    noise(ctx, out, at, {
      length: 0.7,
      filter: "bandpass",
      frequency: 1200,
      toFrequency: 5000,
      q: 1,
      volume: 0.25,
      attack: 0.05,
    })
    tone(ctx, out, at + 0.72, {
      from: 800,
      to: 200,
      length: 0.08,
      volume: 0.3,
    })
  },
  fanfare: (ctx, out, at) => {
    melody(ctx, out, at, [
      [G5 / 2, 0, 0.14],
      [C5, 0.15, 0.14],
      [E5, 0.3, 0.14],
      [G5, 0.45, 0.3],
      [E5, 0.78, 0.14],
      [G5, 0.93, 0.9],
    ])
    melody(ctx, out, at + 0.93, [[C5, 0, 0.9]], "triangle", 0.2)
  },
  // The lifebuoy turned crown: the fanfare a step higher, with chimes.
  fanfareUnbreakable: (ctx, out, at) => {
    sounds.fanfare(ctx, out, at)
    melody(
      ctx,
      out,
      at + 1.2,
      [
        [C6, 0, 0.3],
        [E5 * 2, 0.12, 0.3],
        [G5 * 2, 0.24, 0.6],
      ],
      "sine",
      0.2
    )
  },
  // The shining shield: the fanfare with a shimmer on top.
  fanfareUntouchable: (ctx, out, at) => {
    sounds.fanfare(ctx, out, at)
    for (let i = 0; i < 8; i++) {
      tone(ctx, out, at + 1.0 + i * 0.07, {
        from: 2000 + i * 180,
        length: 0.25,
        volume: 0.08,
      })
    }
  },
  // Two left: "lub-dub", three times.
  heartbeat: (ctx, out, at) => {
    for (let i = 0; i < 3; i++) {
      const beat = at + i * 0.85
      tone(ctx, out, beat, { from: 70, to: 45, length: 0.16, volume: 1 })
      tone(ctx, out, beat + 0.2, { from: 60, to: 40, length: 0.2, volume: 0.8 })
    }
  },
  // A title for someone (the "Bombenleger"): short and cheeky.
  jingle: (ctx, out, at) => {
    melody(ctx, out, at, [
      [E5, 0, 0.1],
      [G5, 0.11, 0.1],
      [C6, 0.22, 0.1],
      [G5, 0.33, 0.1],
      [C6, 0.44, 0.35],
    ])
  },
  // A clock ticking.
  tick: (ctx, out, at) => {
    for (let i = 0; i < 4; i++) {
      noise(ctx, out, at + i * 0.5, {
        length: 0.03,
        filter: "bandpass",
        frequency: i % 2 ? 2400 : 3200,
        q: 8,
        volume: 0.6,
      })
    }
  },
}
