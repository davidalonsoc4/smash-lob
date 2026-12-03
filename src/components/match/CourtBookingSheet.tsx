"use client"

import { type ComponentProps } from "react"
import { CourtBookingPanel } from "@/components/match/CourtBookingPanel"
import { BottomSheet } from "@/components/ui/BottomSheet"
import { useI18n } from "@/i18n/I18nProvider"

type Props = Omit<ComponentProps<typeof CourtBookingPanel>, "variant" | "initiallyExpanded"> & { onClose: () => void }

/** "Pista y pagos" of a league match: the same bottom sheet friendlies use, opened from the actions menu. */
export function CourtBookingSheet({ onClose, ...props }: Props) {
  const { tx } = useI18n()
  return (
    <BottomSheet title={tx("Pista y pagos")} hint={tx("Indica quién pagó pista y bolas. La app calcula las transferencias.")} onClose={onClose} heightClass="h-[88dvh]" dataAttribute="data-court-sheet">
      <CourtBookingPanel {...props} variant="sheet" />
    </BottomSheet>
  )
}
