import { Sparkles, Volume2 } from "lucide-react"
import { Item, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { setEffects, useEffectsChoice } from "@/lib/effect-themes"
import { useSoundOn } from "@/lib/game-sounds"
import type { EffectsChoice } from "@/lib/effect-themes"

// The Game's effects and sound for this device (#64): in the profile and in
// the Game's menu, as rows of an `ItemGroup`.

/**
 * How the Game shows its steps: Standard, with reduced motion, or without
 * animations and effects.
 *
 * ```tsx
 * <ItemGroup className="gap-0">
 *   <EffectsSetting />
 *   <SoundSetting />
 * </ItemGroup>
 * ```
 */
export function EffectsSetting() {
  const choice = useEffectsChoice()
  return (
    <Item variant="row" size="menu" className="flex-nowrap">
      <ItemMedia>
        <Sparkles />
      </ItemMedia>
      <ItemContent>
        <ItemTitle id="effects-setting">Effekte</ItemTitle>
      </ItemContent>
      <NativeSelect
        size="sm"
        aria-labelledby="effects-setting"
        className="max-w-48 min-w-0 shrink"
        value={choice}
        onChange={(event) => setEffects(event.target.value as EffectsChoice)}
      >
        <NativeSelectOption value="standard">Standard</NativeSelectOption>
        <NativeSelectOption value="reduced">
          Reduzierte Bewegung
        </NativeSelectOption>
        <NativeSelectOption value="off">
          Keine Animationen und Effekte
        </NativeSelectOption>
      </NativeSelect>
    </Item>
  )
}

/** Sound on or off; off and greyed out without effects. */
export function SoundSetting() {
  const off = useEffectsChoice() === "off"
  const [soundOn, setSoundOn] = useSoundOn()
  return (
    <Item variant="row" size="menu" render={<label />}>
      <ItemMedia>
        <Volume2 />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Sound</ItemTitle>
      </ItemContent>
      <Switch
        checked={soundOn && !off}
        disabled={off}
        onCheckedChange={setSoundOn}
      />
    </Item>
  )
}
