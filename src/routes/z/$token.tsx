import { useMemo, useState } from "react"
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { Link, createFileRoute, notFound } from "@tanstack/react-router"
import {
  LastEventBar,
  ParticipantRows,
  ScorekeeperStatus,
} from "@/components/game-board"
import {
  LinkGone,
  LinkGoneContent,
  LinkGoneDescription,
  LinkGoneFooter,
  LinkGoneTitle,
} from "@/components/link-gone"
import { GameEffects, useGameCues } from "@/components/game-effects"
import { AppMark } from "@/components/logo"
import {
  PageHeader,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Page } from "@/components/page"
import { describeExtraRound, describeLastEvent, nameOf } from "@/lib/game-text"
import { spectatorGameChanged, spectatorGameQuery } from "@/lib/queries"
import { useLiveGame } from "@/lib/use-live-game"
import type { SpectatorView } from "@/server/games"

/**
 * A Spectator link: the running Game live and read-only, for anyone who
 * has the link, with or without an account.
 */
export const Route = createFileRoute("/z/$token")({
  loader: async ({ context, params }) => {
    const result = await context.queryClient.query(
      spectatorGameQuery(params.token)
    )
    if (!result.ok && result.code === "spectatorLinkNotFound") throw notFound()
  },
  head: () => ({
    meta: [
      { title: "Swim Score · Live" },
      // A shared link is no reason for search engines to list the Game.
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SpectatorPage,
})

function SpectatorPage() {
  const { token } = Route.useParams()
  const queryClient = useQueryClient()
  const { data: result } = useSuspenseQuery(spectatorGameQuery(token))
  const game = result.ok ? result.value : null
  // Once the Game is over the link shows nothing, but keeps listening: an
  // undone end makes the Game run again.
  const [gameId, setGameId] = useState(game?.id ?? null)
  if (game && game.id !== gameId) setGameId(game.id)
  useLiveGame({
    gameId,
    version: game?.version ?? null,
    onChange: () => void spectatorGameChanged(queryClient, token),
  })
  return game ? (
    <GameEffects>
      <LiveGame game={game} />
    </GameEffects>
  ) : (
    <GameOver />
  )
}

function LiveGame({ game }: { game: SpectatorView }) {
  const { state } = game
  const seatingOrder = useMemo(
    () => game.participants.map((p) => p.id),
    [game.participants]
  )
  // The effects of each step, as for the Participants (#64).
  useGameCues({ ruleSet: game.ruleSet, seatingOrder, events: game.events })
  const name = nameOf(game.participants)
  return (
    <Page height="screen">
      <PageHeader>
        <span className="justify-self-center">
          <AppMark />
        </span>
        <PageHeaderContent>
          <PageHeaderTitle size="lg">Runde {state.round}</PageHeaderTitle>
          <PageHeaderDescription>
            {describeExtraRound(game.events, name(state.dealer)) ??
              game.groupName}
          </PageHeaderDescription>
        </PageHeaderContent>
      </PageHeader>
      <ScorekeeperStatus
        viewer="spectator"
        scorekeeper={game.scorekeeper}
        offlineSince={game.scorekeeperOfflineSince}
        serverTime={game.serverTime}
      />
      <ParticipantRows
        participants={game.participants}
        states={state.participants}
        dealer={state.dealer}
        startingLives={game.ruleSet.startingLives}
      />
      <div className="shrink-0 px-4 pt-3 pb-5">
        <LastEventBar
          last={describeLastEvent(game)}
          emptyText={`Noch keine Runde gezählt. ${name(state.dealer)} ist Dealer.`}
        />
      </div>
    </Page>
  )
}

function GameOver() {
  return (
    <LinkGone>
      <LinkGoneContent>
        <LinkGoneTitle>Dieses Spiel ist vorbei</LinkGoneTitle>
        <LinkGoneDescription>
          Zuschauer-Links gelten nur, solange ein Spiel läuft. Das Ergebnis
          sehen alle Spieler der Gruppe in der App.
        </LinkGoneDescription>
      </LinkGoneContent>
      <LinkGoneFooter>
        <Button size="xl" nativeButton={false} render={<Link to="/" />}>
          Swim Score öffnen
        </Button>
      </LinkGoneFooter>
    </LinkGone>
  )
}
