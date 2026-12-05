import { Badge } from "@/components/ui/badge"

/**
 * The Dealer's pill (`Badge variant="dealer"`). On a row ("corner") it hangs
 * off the lower left corner, and a glow in `primary` spreads from that
 * corner over the Dealer's card, cut off at its edge; the row needs
 * `relative isolate` and a radius. Elsewhere it sits next to the name
 * ("inline").
 *
 * In the corner every row can carry it and `active` says whose it is: the
 * others keep it hidden, so when the Dealer moves on, pill and glow shrink
 * and fade on one card and grow and fade in on the next (#64). Without
 * effects or with reduced motion they simply switch.
 */
export function DealerBadge({
  placement = "inline",
  active = true,
}: {
  placement?: "inline" | "corner"
  /** Corner only: whether this row's Participant deals. */
  active?: boolean
}) {
  const pill = (
    <Badge variant="dealer">
      <CardsIcon />
      Dealer
    </Badge>
  )
  if (placement === "inline") return pill
  return (
    <>
      <span
        aria-hidden="true"
        data-slot="dealer-glow"
        data-active={active}
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit] transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[active=false]:opacity-0 still:transition-none"
      >
        <span className="absolute -bottom-14 -left-14 size-32 rounded-full bg-primary/30 blur-2xl" />
      </span>
      <span
        data-slot="dealer-badge"
        data-active={active}
        aria-hidden={!active}
        className="absolute -bottom-1.75 -left-1.5 z-[2] origin-left transition-[opacity,scale,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[active=false]:invisible data-[active=false]:scale-50 data-[active=false]:opacity-0 still:transition-none"
      >
        {pill}
      </span>
    </>
  )
}

/** Two playing cards (Lucide has no such icon). */
function CardsIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="6" width="12" height="16" rx="2" />
      <path d="M9 2h10a2 2 0 0 1 2 2v14" />
    </svg>
  )
}
