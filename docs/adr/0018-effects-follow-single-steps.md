# Game effects follow single steps, sounds are made in the browser

Games get animations and sounds (#64): a heart breaking when someone loses a Life, a Bomb falling onto the others, a trophy at the end. They play for the Scorekeeper, the other Participants and Spectators alike, but only for what just happened at the table, never for a Game opened later or Rounds that arrive in a batch.

## Rules

- **Effects come from the step between two shown Event logs.** `changeBetween` in the rules engine compares the Events shown before and after an update: exactly one Event recorded, the last one taken back, or a Tiebreak added to the last loss. Anything else gives no change and plays nothing: the Game as first shown, Rounds sent after being offline, catching up after a lost connection, another Scorekeeper's log. Steps the server refused are dropped from the screen without a sound or rewind (`useQuietGameCues`, called on the refusal). The Scorekeeper sees their own steps at once (optimistic, ADR 0007), so their effects play on the tap; the others' play when the Game reloads live (ADR 0005).
- **One building block, `GameEffects`** (`src/components/game-effects.tsx`): a stage over the page that takes no taps, `useGameEffects()` to play cues on it and `useGameCues` to play the cues of each step. Which cues a step gives is `cuesFor` (`src/lib/game-cues.ts`); a new effect is a cue type, its view on the stage and its sound.
- **Effects never block counting.** They run on their own layer with Web Animations; a row is found by `data-participant` and only animated, never replaced, so the next tap works while an effect still runs.
- **The Game plays Standard; per device it can be calmed or switched off** (`EffectsSetting` in the profile and the Game's menu: „Standard“, „Reduzierte Bewegung“, „Keine Animationen und Effekte“; plus the sound switch). Standard puts no show on the stage: the table itself changes smoothly (a lost heart fades, the Dealer badge and its glow shrink away on one card and grow on the next, rows fade to Swimmer or Out), rows tint softly, and its sounds are quiet. Reduced motion, chosen here or the phone's „Bewegung reduzieren“, keeps only the tints and changes the table at once. „Keine Animationen und Effekte“ switches all of it off, sounds included, as before #64. `GameEffects` tells the table how to move (`useTableMotion`, `data-effects` on `ParticipantRows`, Tailwind variants `still:` and `show:`).
- **Effect themes bring the assets** (`src/lib/effect-themes`): sounds for every effect, and for the extras (Comic, Arcade, Ritter) the show: icons, words, lettering and flying bits, as one `EffectTheme` per theme. `GameEffects` keeps the choreography: what happens when and where, and the colours of the meaning (red for a lost Life, blue for the Swimmer). The extras are still being worked on and only play on the playground (`GameEffects theme`), not in the Game. Unbreakable and Untouchable keep their names in every theme. Arcade and Ritter letter in their own fonts (Press Start 2P, Pirata One), loaded on first use.
- **Sounds are synthesised with Web Audio** (`src/lib/game-sounds.ts`), not played from audio files: nothing to download or keep in the service worker's cache (ADR 0011), and a sound starts on the tap. The sound switch is kept per device, on by default.
- **Reduced motion** (the device's setting) leaves only gentle tints on the stage, and the table changes at once; nothing moves, flies or shakes. Sounds follow the sound switch alone.

## Considered Options

- **Effects from the version number:** a newer version can be a Takeover or a cancelled Game, and says nothing about how many steps came at once.
- **Audio files:** each one a download and part of the cache of the installed app, and the browser decodes it before the first play. A theme could still bring recorded sounds: a `Sound` is a function that may as well play a decoded file.
- **Themes as CSS only** (classes swapped by a data attribute): icons, words and sounds can't be swapped that way.
- **The sound switch on the account** like the theme: whether the phone may make noise depends on the device and the table, not on the person.

## Consequences

- Spectators lose the Game when it ends (their link expires), so they see no winner effect. And the step that ends the Game shows the end screen at once: the last Out or lost Life of that Round has no row to play on, only the winner effect plays.
- Spectators see no profile pictures (they are only served to signed-in Players), so their rows show initials.
- Browsers only let a page make sounds after someone touched it. Participants and Spectators hear effects only after their first tap on the page; the Scorekeeper taps anyway.
- The sounds are simple synth sounds, comic rather than realistic.
