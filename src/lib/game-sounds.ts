import { useSyncExternalStore } from "react"

// The sounds of the Game's effects: the device's sound switch, playing,
// and the building blocks the effect themes make their sounds from
// (`src/lib/effect-themes`). Sounds are made with Web Audio instead of audio
// files: nothing to download or keep in the app's cache, and every sound
// starts at once (ADR 0018).

/**
 * A sound of an effect theme: schedules itself on `out` at time `at`. A
 * theme with recorded sounds would decode its file here instead.
 */
export type Sound = (ctx: AudioContext, out: AudioNode, at: number) => void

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

/** Plays a sound now, or `delay` seconds later, if sound is on. */
export function playSound(sound: Sound, delay = 0) {
  if (!isSoundOn()) return
  const found = audio()
  if (!found) return
  unlock()
  const { ctx, out } = found
  sound(ctx, out, ctx.currentTime + 0.01 + delay)
}

/** A tone that fades out: `from` Hz gliding to `to` Hz over its length. */
export function tone(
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
    lowpass,
  }: {
    type?: OscillatorType
    from: number
    to?: number
    length: number
    volume?: number
    attack?: number
    vibrato?: number
    /** Softens bright waves (horns, plucked strings). */
    lowpass?: number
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
  if (lowpass) {
    const soften = ctx.createBiquadFilter()
    soften.type = "lowpass"
    soften.frequency.value = lowpass
    osc.connect(soften).connect(gain).connect(out)
  } else {
    osc.connect(gain).connect(out)
  }
  osc.start(at)
  osc.stop(at + length + 0.05)
}

let noiseBuffer: AudioBuffer | null = null

/** Filtered white noise that fades out: hiss, whoosh, blast. */
export function noise(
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
export function bell(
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
export function melody(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  notes: Array<[number, number, number]>,
  type: OscillatorType = "square",
  volume = 0.18,
  lowpass?: number
) {
  for (const [frequency, start, length] of notes) {
    tone(ctx, out, at + start, {
      type,
      from: frequency,
      length,
      volume,
      attack: 0.01,
      lowpass,
    })
  }
}
