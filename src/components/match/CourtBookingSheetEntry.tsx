"use client"

import { type ComponentProps, useState } from "react"
import { CourtBookingPanel } from "@/components/match/CourtBookingPanel"
import { AppCard } from "@/components/ui/AppCard"
import { BottomSheet } from "@/components/ui/BottomSheet"
import { useI18n } from "@/i18n/I18nProvider"

type Props = Omit<ComponentProps<typeof CourtBookingPanel>, "variant" | "initiallyExpanded">

/**
 * "Pista y pagos" of a league match: a short card in the page that opens the same bottom sheet friendlies use,
 * instead of an inline panel that folds open inside the page.
 */
export function CourtBookingSheetEntry(props: Props) {
  const { tx } = useI18n()
  const [open, setOpen] = useState(Boolean(props.shouldFocusBooking))
  const { booking, currentUserId } = props
  const pending = booking.transfers.some((transfer) => !transfer.isPaid && (transfer.fromPlayerId === currentUserId || transfer.toPlayerId === currentUserId))
  const status = booking.isReserved ? (pending ? tx("Tienes pagos pendientes") : tx("Pista reservada")) : tx("Sin reservar todavía")

  return (
    <>
      <AppCard data-court-entry>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="type-panel-title app-panel-title">{tx("Pista y pagos")}</p>
            <p className={`mt-0.5 text-xs font-semibold ${pending ? "text-amber-700" : "text-neutral-500"}`}>{status}</p>
          </div>
          <button type="button" data-court-open onClick={() => setOpen(true)} className="app-action-button app-action-secondary flex min-h-10 shrink-0 items-center justify-center rounded-xl px-4 text-center text-sm font-black">{tx("Abrir")}</button>
        </div>
      </AppCard>
      {open ? (
        <BottomSheet title={tx("Pista y pagos")} hint={tx("Indica quién pagó pista y bolas. La app calcula las transferencias.")} onClose={() => setOpen(false)} heightClass="h-[88dvh]" dataAttribute="data-court-sheet">
          <CourtBookingPanel {...props} variant="sheet" />
        </BottomSheet>
      ) : null}
    </>
  )
}
