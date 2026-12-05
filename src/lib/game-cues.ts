import type { Change, GameEvent, RuleSet } from "@/rules-engine"

/**
 * One thing the Game's effects show and play (`GameEffects`). Effects of a
 * step come as a list, each with the moment it starts (`at`, ms after the
 * step), so a Bomb can fall before those it hits go Out.
 */
export type Cue = { at?: number } & (
  | { type: "lifeLost"; ids: Array<string>; sound?: boolean }
  | { type: "bomb"; thrower: string; hit: Array<string> }
  | { type: "tiebreak"; ids: Array<string> }
  /** `deal`: the how-many-th deal of the Round this is (2 for the first Extra Round). */
  | { type: "extraRound"; deal: number }
  | { type: "swimmer"; id: string }
  /** `drowned`: the Swimmer among them, who sinks instead. */
  | { type: "out"; ids: Array<string>; drowned: string | null }
  | { type: "dealer"; from: string; to: string }
  | { type: "start"; ids: Array<string> }
  | { type: "undo" }
  | { type: "winner"; id: string; kind: WinnerKind }
  /** Only two players left. */
  | { type: "closeCall" }
  /** The third Bomb of one player in a Game. */
  | { type: "bomber"; id: string }
  /** A Game that goes on and on. */
  | { type: "longGame" }
)

export type CueType = Cue["type"]

/** Unbreakable: won as the Swimmer; Untouchable: won without losing a Life. */
export type WinnerKind = "plain" | "unbreakable" | "untouchable"

/** How many Bombs make a "Bombenleger". */
const BOMBER_BOMBS = 3

/** The effects of one step of a Game, from what it changed. */
export function cuesFor(
  change: Change,
  ruleSet: RuleSet,
  /** The Game's Events after the step. */
  events: ReadonlyArray<GameEvent>
): Array<Cue> {
  if (change.type === "undone") return [{ type: "undo" }]
  if (change.type === "tiebreakAdded") {
    return [{ type: "tiebreak", ids: change.tiebreak }]
  }
  const { event, effects, before, after } = change
  const cues: Array<Cue> = []
  // After a Bomb, the Swimmer and those Out follow once it went off.
  let next = 0
  if (event.type === "extraRound") {
    // The Extra Rounds in a row at the end, plus the first deal.
    let deal = 1
    for (let i = events.length - 1; events[i]?.type === "extraRound"; i--) {
      deal++
    }
    cues.push({ type: "extraRound", deal })
    return cues
  }
  const outNow = new Set(effects.out)
  if (event.type === "bomb") {
    const hit = before.participants
      .filter((p) => p.status !== "out" && p.id !== event.thrower)
      .map((p) => p.id)
    cues.push({ type: "bomb", thrower: event.thrower, hit })
    next = 1100
    const bombs = events.filter(
      (e) => e.type === "bomb" && e.thrower === event.thrower
    ).length
    if (bombs === BOMBER_BOMBS) {
      cues.push({ type: "bomber", id: event.thrower, at: 2600 })
    }
  } else {
    const hit = effects.lostLife.filter((id) => !outNow.has(id))
    if (hit.length > 0) cues.push({ type: "lifeLost", ids: hit })
  }
  if (effects.becameSwimmer) {
    cues.push({ type: "swimmer", id: effects.becameSwimmer, at: next })
  }
  if (effects.out.length > 0) {
    cues.push({
      type: "out",
      ids: effects.out,
      drowned: effects.out.find((id) => id === before.swimmer) ?? null,
      at: next,
    })
  }
  if (effects.winner) {
    const winner = after.participants.find((p) => p.id === effects.winner)
    cues.push({
      type: "winner",
      id: effects.winner,
      kind:
        after.swimmer === effects.winner
          ? "unbreakable"
          : winner?.lives === ruleSet.startingLives
            ? "untouchable"
            : "plain",
      at: next + (effects.out.length > 0 ? 1400 : 600),
    })
    return cues
  }
  const remainingBefore = before.participants.filter((p) => p.status !== "out")
  const remainingAfter = after.participants.filter((p) => p.status !== "out")
  if (remainingBefore.length > 2 && remainingAfter.length === 2) {
    cues.push({ type: "closeCall", at: next + 1500 })
  }
  if (after.dealer !== before.dealer) {
    cues.push({
      type: "dealer",
      from: before.dealer,
      to: after.dealer,
      at: next + 500,
    })
  }
  return cues
}
