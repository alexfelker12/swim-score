import { useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import {
  Accessibility,
  Award,
  Bell,
  Bomb,
  Clock,
  Crown,
  Droplets,
  Ghost,
  HeartCrack,
  HeartPulse,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Swords,
  Trophy,
  Undo2,
  Volume2,
  Waves,
} from "lucide-react"
import {
  GameEffects,
  useGameCues,
  useGameEffects,
} from "@/components/game-effects"
import {
  LastEventAction,
  LastEventBar,
  ParticipantRows,
  TablePrompt,
} from "@/components/game-board"
import { Page } from "@/components/page"
import {
  PageHeader,
  PageHeaderAction,
  PageHeaderBack,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@/components/page-header"
import { Section, SectionDescription, SectionTitle } from "@/components/section"
import { Button } from "@/components/ui/button"
import {
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { effectThemeList, useEffectTheme } from "@/lib/effect-themes"
import { describeExtraRound, describeLastEvent, nameOf } from "@/lib/game-text"
import { useSoundOn } from "@/lib/game-sounds"
import { preview, replay, standardRuleSet } from "@/rules-engine"
import type { ReactNode } from "react"
import type { Cue } from "@/lib/game-cues"
import type { EffectThemeId } from "@/lib/effect-themes"
import type { GameEvent } from "@/rules-engine"

/**
 * The playground for the Game's animations and sounds (#64): not linked
 * anywhere. An example Game counted with the real rows and rules, where
 * each step plays what it would in a Game, and every effect on its own.
 */
export const Route = createFileRoute("/playground")({
  head: () => ({
    meta: [
      { title: "Swim Score · Spielwiese" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlaygroundPage,
})

const participants = [
  { id: "anna", name: "Anna" },
  { id: "ben", name: "Ben" },
  { id: "carla", name: "Carla" },
  { id: "dario", name: "Dario" },
  { id: "ella", name: "Ella" },
]
const seatingOrder = participants.map((p) => p.id)
const ruleSet = standardRuleSet
const name = nameOf(participants)

function PlaygroundPage() {
  const [reducedMotion, setReducedMotion] = useState(false)
  return (
    <GameEffects reducedMotion={reducedMotion || undefined}>
      <Playground
        reducedMotion={reducedMotion}
        onReducedMotion={setReducedMotion}
      />
    </GameEffects>
  )
}

function Playground({
  reducedMotion,
  onReducedMotion,
}: {
  reducedMotion: boolean
  onReducedMotion: (reduced: boolean) => void
}) {
  const [events, setEvents] = useState<Array<GameEvent>>([])
  const [bombMode, setBombMode] = useState(false)
  const [soundOn, setSoundOn] = useSoundOn()
  const [theme, setTheme] = useEffectTheme()
  const play = useGameEffects()
  const state = replay(ruleSet, seatingOrder, events)
  useGameCues({ ruleSet, seatingOrder, events })

  const game = { ruleSet, participants, events }
  const last = describeLastEvent(game)
  const remaining = state.participants
    .filter((p) => p.status !== "out")
    .map((p) => p.id)

  function record(event: GameEvent) {
    if (preview(state, ruleSet, event).ok) setEvents([...events, event])
  }

  function tap(id: string) {
    if (!bombMode) return record({ type: "lost", loser: id })
    setBombMode(false)
    const result = preview(state, ruleSet, { type: "bomb", thrower: id })
    // Several on their last Life: the first of them swims.
    record(
      !result.ok && result.reason.code === "swimmerChoiceRequired"
        ? { type: "bomb", thrower: id, swimmer: result.reason.candidates[0] }
        : { type: "bomb", thrower: id }
    )
  }

  const tiebreakFor =
    last?.event.type === "lost" &&
    !last.event.tiebreak &&
    last.before.participants.filter((p) => p.status !== "out").length > 2
      ? last.event.loser
      : null

  function addTiebreak(loser: string) {
    const other = last?.before.participants.find(
      (p) => p.status !== "out" && p.id !== loser
    )
    if (!other) return
    setEvents([
      ...events.slice(0, -1),
      { type: "lost", loser, tiebreak: [loser, other.id] },
    ])
  }

  // Targets for the single effects: whoever is in the right place now.
  const [first = "anna", second = "ben", third = "carla"] = remaining
  const swimmer = state.swimmer ?? second
  const single: Array<{ label: string; icon: ReactNode; cues: Array<Cue> }> = [
    {
      label: "Leben verlieren",
      icon: <HeartCrack />,
      cues: [{ type: "lifeLost", ids: [second] }],
    },
    {
      label: "Bombe",
      icon: <Bomb />,
      cues: [
        {
          type: "bomb",
          thrower: first,
          hit: remaining.filter((id) => id !== first),
        },
      ],
    },
    {
      label: "Stechen",
      icon: <Swords />,
      cues: [{ type: "tiebreak", ids: [second, third] }],
    },
    {
      label: "Extra-Runde",
      icon: <Bell />,
      cues: [{ type: "extraRound", deal: 2 }],
    },
    {
      label: "Schwimmer",
      icon: <Waves />,
      cues: [{ type: "swimmer", id: second }],
    },
    {
      label: "Ausscheiden",
      icon: <Ghost />,
      cues: [{ type: "out", ids: [third], drowned: null }],
    },
    {
      label: "Ertrinken",
      icon: <Droplets />,
      cues: [{ type: "out", ids: [swimmer], drowned: swimmer }],
    },
    {
      label: "Dealer-Wechsel",
      icon: <Layers />,
      cues: [
        {
          type: "dealer",
          from: state.dealer,
          to: first === state.dealer ? second : first,
        },
      ],
    },
    {
      label: "Spielstart",
      icon: <Play />,
      cues: [{ type: "start", ids: remaining }],
    },
    { label: "Rückgängig", icon: <Undo2 />, cues: [{ type: "undo" }] },
    {
      label: "Spielende",
      icon: <Trophy />,
      cues: [{ type: "winner", id: first, kind: "plain" }],
    },
    {
      label: "Unbreakable",
      icon: <Crown />,
      cues: [{ type: "winner", id: first, kind: "unbreakable" }],
    },
    {
      label: "Untouchable",
      icon: <ShieldCheck />,
      cues: [{ type: "winner", id: first, kind: "untouchable" }],
    },
    {
      label: "Zwei übrig",
      icon: <HeartPulse />,
      cues: [{ type: "closeCall" }],
    },
    {
      label: "Bombenleger",
      icon: <Award />,
      cues: [{ type: "bomber", id: first }],
    },
    { label: "Langes Spiel", icon: <Clock />, cues: [{ type: "longGame" }] },
  ]

  return (
    <Page data-motion={reducedMotion ? "reduced" : undefined}>
      <PageHeader>
        <PageHeaderBack render={<Link to="/" />} label="Zur Startseite" />
        <PageHeaderContent>
          <PageHeaderTitle size="lg">
            {state.finished ? "Spiel beendet" : `Runde ${state.round}`}
          </PageHeaderTitle>
          <PageHeaderDescription>
            {describeExtraRound(events, name(state.dealer)) ?? "Spielwiese"}
          </PageHeaderDescription>
        </PageHeaderContent>
        <PageHeaderAction
          label="Neues Spiel"
          onClick={() => {
            setBombMode(false)
            setEvents([])
            play([{ type: "start", ids: seatingOrder }])
          }}
          className="col-start-3"
        >
          <RotateCcw />
        </PageHeaderAction>
      </PageHeader>

      <TablePrompt bomb={bombMode}>
        {state.finished
          ? `${name(state.winner ?? "")} gewinnt.`
          : bombMode
            ? "Wer hat die Bombe geworfen?"
            : "Wer hat die Runde verloren?"}
      </TablePrompt>
      <div className="flex h-[430px] shrink-0 flex-col">
        <ParticipantRows
          participants={participants}
          states={state.participants}
          dealer={state.dealer}
          startingLives={ruleSet.startingLives}
          bombMode={bombMode}
          onTap={state.finished ? null : tap}
        />
      </div>

      <div className="flex flex-col gap-2.5 px-4 pt-3">
        <LastEventBar
          last={last}
          emptyText={`Tippe auf eine Zeile wie beim Zählen. ${name(state.dealer)} ist Dealer.`}
        >
          {tiebreakFor ? (
            <LastEventAction
              label="Stechen angeben"
              tone="primary"
              onClick={() => addTiebreak(tiebreakFor)}
            >
              <Swords />
            </LastEventAction>
          ) : null}
          {last ? (
            <LastEventAction
              label="Rückgängig"
              onClick={() => {
                setBombMode(false)
                setEvents(events.slice(0, -1))
              }}
            >
              <Undo2 />
            </LastEventAction>
          ) : null}
        </LastEventBar>
        {state.finished ? null : (
          <div className="flex gap-2.5 *:flex-1">
            {bombMode ? (
              <Button
                variant="secondary"
                size="xl"
                onClick={() => setBombMode(false)}
              >
                Keine Bombe
              </Button>
            ) : null}
            {!bombMode && remaining.length === 2 ? (
              <Button
                variant="secondary"
                size="xl"
                onClick={() => record({ type: "extraRound" })}
              >
                Extra-Runde
              </Button>
            ) : null}
            {bombMode ? null : (
              <Button
                variant="bomb"
                size="xl"
                onClick={() => setBombMode(true)}
              >
                <Bomb />
                Bombe
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6 px-4 pt-7 pb-10">
        <Section>
          <SectionTitle>Einzeln auslösen</SectionTitle>
          <SectionDescription>
            Jeder Effekt für sich, auf die Zeilen oben, im gewählten Theme.
          </SectionDescription>
          <Tabs
            value={theme.id}
            onValueChange={(id) => setTheme(id as EffectThemeId)}
          >
            <TabsList aria-label="Theme" className="w-full">
              {effectThemeList.map((option) => (
                <TabsTrigger key={option.id} value={option.id}>
                  {option.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="grid grid-cols-2 gap-2">
            {single.map((effect) => (
              <Button
                key={effect.label}
                variant="secondary"
                size="sm"
                className="justify-start"
                onClick={() => play(effect.cues)}
              >
                {effect.icon}
                {effect.label}
              </Button>
            ))}
          </div>
        </Section>

        <Section>
          <SectionTitle>Einstellungen</SectionTitle>
          <ItemGroup className="gap-0">
            <Item variant="row" size="menu" render={<label />}>
              <ItemMedia>
                <Volume2 />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Sound</ItemTitle>
              </ItemContent>
              <Switch checked={soundOn} onCheckedChange={setSoundOn} />
            </Item>
            <Item variant="row" size="menu" render={<label />}>
              <ItemMedia>
                <Accessibility />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Bewegung reduzieren (Vorschau)</ItemTitle>
              </ItemContent>
              <Switch
                checked={reducedMotion}
                onCheckedChange={onReducedMotion}
              />
            </Item>
          </ItemGroup>
        </Section>
      </div>
    </Page>
  )
}
