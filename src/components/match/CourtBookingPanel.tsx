"use client"

import { StatusHelp } from "@/components/ui/StatusHelp"

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import {
  type CourtBooking,
  type CourtBookingReservation,
  useMatchData,
} from "@/context/MatchDataProvider"
import { formatMoney, getBookingPaymentSummary } from "@/lib/courtBooking"
import {
  getBadgeClassName,
  getStatusToneClassName,
} from "@/lib/statusStyles"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"
import type { PlayerProfile } from "@/data/fakeData"
import { FitText } from "@/components/ui/FitText"
import { SectionHeader } from "@/components/ui/SectionHeader"
import { matchPrimaryButton, matchSecondaryButton, matchDestructiveButton, matchSoftBadge, matchToggleClass } from "./matchPanelStyles"

type CourtBookingPanelProps = {
  /** "sheet": shown inside a bottom sheet (no card, nothing to fold, people listed instead of drop-downs). */
  variant?: "card" | "sheet"
  matchId: string
  teamA: string[]
  teamB: string[]
  players: PlayerProfile[]
  currentUserId: string
  canManage: boolean
  canManageAllPayments?: boolean
  booking: CourtBooking
  ballPurchasesDisabled?: boolean
  shouldFocusBooking?: boolean
  initiallyExpanded?: boolean
  actions?: {
    update: (input: {
      participantIds: string[]
      reservations: CourtBookingReservation[]
      ballPurchases: CourtBookingReservation[]
    }) => Promise<boolean>
    clear: () => Promise<boolean>
    updateTransfer: (transferId: string, isPaid: boolean) => Promise<boolean>
    sendReminder?: () => Promise<boolean>
  }
}

type ReservationInput = {
  playerId: string
  amount: string
}

// Someone who left the match is not in the list of players: their name (and @username, to find them) travels in the transfers.
function getPlayerName(playerId: string, players: PlayerProfile[], departed?: { id: string; name: string; handle?: string | null }) {
  const player = players.find((item) => item.id === playerId)
  if (player) return player.displayName
  return departed?.id === playerId ? `${departed.name}${departed.handle ? ` (@${departed.handle})` : ""}` : playerId
}

function getInitialReservationInputs({
  participantIds,
  reservations,
}: {
  participantIds: string[]
  reservations: CourtBookingReservation[]
}) {
  return participantIds.map((playerId) => {
    const reservation = reservations.find((item) => item.playerId === playerId)

    return {
      playerId,
      amount: reservation ? String(reservation.amount).replace(".", ",") : "",
    }
  })
}

function getInitialSelectedPayerIds({
  participantIds,
  reservations,
}: {
  participantIds: string[]
  reservations: CourtBookingReservation[]
}) {
  return reservations
    .map((reservation) => reservation.playerId)
    .filter((playerId) => participantIds.includes(playerId))
}

function getInitialSelectedSinglePayerId({
  participantIds,
  reservations,
}: {
  participantIds: string[]
  reservations: CourtBookingReservation[]
}) {
  return reservations.find((reservation) =>
    participantIds.includes(reservation.playerId)
  )?.playerId ?? ""
}

function parseAmount(value: string) {
  const normalizedValue = value.replace(",", ".").trim()
  const parsedValue = Number(normalizedValue)

  if (!Number.isFinite(parsedValue) || parsedValue < 0) {
    return null
  }

  return Math.round((parsedValue + Number.EPSILON) * 100) / 100
}

function parseReservations(inputs: ReservationInput[]) {
  return inputs
    .map((input) => {
      const amount = parseAmount(input.amount)

      if (!amount || amount <= 0) {
        return null
      }

      return {
        playerId: input.playerId,
        amount,
      }
    })
    .filter((item): item is CourtBookingReservation => Boolean(item))
}

function getPayerSummary(playerIds: string[], players: PlayerProfile[]) {
  if (playerIds.length === 0) {
    return "Seleccionar"
  }

  if (playerIds.length === 1) {
    return getPlayerName(playerIds[0], players)
  }

  return `${getPlayerName(playerIds[0], players)} + ${playerIds.length - 1}`
}

function SheetWrapper({ children }: { children: React.ReactNode }) {
  return <div className="space-y-3">{children}</div>
}

const CHECK_ICON = <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0"><path d="m4 10.5 4 4 8-9" /></svg>

export function CourtBookingPanel({
  variant = "card",
  matchId,
  teamA,
  teamB,
  players,
  currentUserId,
  canManage,
  canManageAllPayments = false,
  booking,
  ballPurchasesDisabled = false,
  shouldFocusBooking = false,
  initiallyExpanded,
  actions,
}: CourtBookingPanelProps) {
  const { tx } = useI18n()
  const { t } = useI18n()
  const isSheet = variant === "sheet"
  const {
    updateCourtBooking,
    clearCourtBooking,
    updateCourtBookingTransferPaymentStatus,
    sendCourtBookingPaymentReminder,
  } = useMatchData()
  const participantIds = useMemo(() => {
    const ids = Array.from(new Set([...teamA, ...teamB]))

    return ids.sort((playerA, playerB) => {
      if (playerA === currentUserId) return -1
      if (playerB === currentUserId) return 1
      return 0
    })
  }, [currentUserId, teamA, teamB])
  const effectiveBallPurchases = ballPurchasesDisabled ? [] : booking.ballPurchases
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [isExpanded, setIsExpanded] = useState(
    shouldFocusBooking || (initiallyExpanded ?? (!booking.isReserved && canManage))
  )
  const expanded = isSheet || isExpanded
  const [isEditing, setIsEditing] = useState(!booking.isReserved && canManage)
  const [reservationInputs, setReservationInputs] = useState(() =>
    getInitialReservationInputs({
      participantIds,
      reservations: booking.reservations,
    })
  )
  const [ballPurchaseInputs, setBallPurchaseInputs] = useState(() =>
    getInitialReservationInputs({
      participantIds,
      reservations: effectiveBallPurchases,
    })
  )
  const [selectedPayerIds, setSelectedPayerIds] = useState(() => {
    const selectedIds = getInitialSelectedPayerIds({
      participantIds,
      reservations: booking.reservations,
    })

    if (selectedIds.length === 0 && participantIds.includes(currentUserId)) {
      return [currentUserId]
    }

    return selectedIds
  })
  const [selectedBallBuyerId, setSelectedBallBuyerId] = useState(() =>
    getInitialSelectedSinglePayerId({
      participantIds,
      reservations: effectiveBallPurchases,
    })
  )
  const [isPayerSelectorOpen, setIsPayerSelectorOpen] = useState(false)
  const [isBallBuyerSelectorOpen, setIsBallBuyerSelectorOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isSendingReminder, setIsSendingReminder] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setErrorSource] = useState<string | null>(null)
  // Failures are said with the app's notice (it does not change the size of the panel or the sheet around it).
  useEffect(() => { if (error) showActionFeedback({ tone: "error", message: error }) }, [error])

  useEffect(() => {
    if (!shouldFocusBooking) {
      return
    }

    const scrollTimeout = window.setTimeout(() => {
      setIsExpanded(true)
      panelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      })
    }, 80)

    return () => window.clearTimeout(scrollTimeout)
  }, [shouldFocusBooking])

  const selectedReservationInputs = reservationInputs.filter((input) =>
    selectedPayerIds.includes(input.playerId)
  )
  const selectedBallPurchaseInputs = ballPurchaseInputs.filter(
    (input) => input.playerId === selectedBallBuyerId
  )
  const parsedReservations = parseReservations(selectedReservationInputs)
  const parsedBallPurchases = parseReservations(selectedBallPurchaseInputs)
  const courtAmountsAreValid =
    selectedReservationInputs.length > 0 &&
    selectedReservationInputs.every((input) => {
      const amount = parseAmount(input.amount)
      return amount !== null && amount > 0
    })
  const ballAmountIsValid =
    selectedBallBuyerId.length === 0 ||
    selectedBallPurchaseInputs.every((input) => {
      const amount = parseAmount(input.amount)
      return amount !== null && amount > 0
    })
  const selectedAmountsAreValid =
    (courtAmountsAreValid || parsedBallPurchases.length > 0) && ballAmountIsValid
  const totalAmount = parsedReservations.reduce(
    (sum, reservation) => sum + reservation.amount,
    0
  ) + parsedBallPurchases.reduce((sum, purchase) => sum + purchase.amount, 0)
  const isCurrentUserBookingPayer = [
    ...booking.reservations,
    ...effectiveBallPurchases,
  ].some((payment) => payment.playerId === currentUserId)
  const isCurrentUserReservationPayer = booking.reservations.some(
    (reservation) => reservation.playerId === currentUserId
  )
  const canCreateBooking = canManage && !booking.isReserved
  const hasRecordedBookingPayer = booking.reservations.length > 0 || effectiveBallPurchases.length > 0
  const canManageExistingBooking =
    canManage &&
    booking.isReserved &&
    (isCurrentUserBookingPayer || canManageAllPayments || !hasRecordedBookingPayer)
  const canManageBooking = canCreateBooking || canManageExistingBooking
  const canCancelBooking =
    canManageExistingBooking &&
    (isCurrentUserReservationPayer || canManageAllPayments || booking.reservations.length === 0)
  const canSave = canManageBooking && !isSaving && selectedAmountsAreValid
  const currentUserTransfers = booking.transfers.filter(
    (transfer) => transfer.fromPlayerId === currentUserId
  )
  const pendingCurrentUserTransfers = currentUserTransfers.filter(
    (transfer) => !transfer.isPaid
  )
  const totalReservedAmount = booking.reservations.reduce(
    (sum, reservation) => sum + reservation.amount,
    0
  ) + effectiveBallPurchases.reduce(
    (sum, purchase) => sum + purchase.amount,
    0
  )
  const paidByCount = new Set(
    [...booking.reservations, ...effectiveBallPurchases].map(
      (payment) => payment.playerId
    )
  ).size
  const pendingTransfersCount = booking.transfers.filter(
    (transfer) => !transfer.isPaid
  ).length
  const paymentSummary = getBookingPaymentSummary(booking, currentUserId, participantIds.includes(currentUserId))
  const paymentTone = paymentSummary.state === "pay" || paymentSummary.state === "both" || paymentSummary.state === "receive" ? "blue" : paymentSummary.state === "settled" || paymentSummary.state === "personal-settled" ? "green" : "neutral"
  const paymentLabel = paymentSummary.state === "incomplete" ? tx("Por completar") : paymentSummary.state === "pay" ? `${tx("Pendiente de pagar")} · ${formatMoney(paymentSummary.toPay)}` : paymentSummary.state === "receive" ? `${tx("Pendiente de cobrar")} · ${formatMoney(paymentSummary.toReceive)}` : paymentSummary.state === "both" ? `${tx("Pagar")} ${formatMoney(paymentSummary.toPay)} · ${tx("Cobrar")} ${formatMoney(paymentSummary.toReceive)}` : paymentSummary.state === "settled" ? tx("Todo saldado") : paymentSummary.state === "personal-settled" ? tx("Tu parte saldada") : tx("Pagos pendientes")
  const departedById = new Map(booking.transfers.flatMap((transfer) => (transfer.departed ? [[transfer.departed.id, transfer.departed] as const] : [])))
  const savedPayerNames = booking.reservations
    .map((reservation) => getPlayerName(reservation.playerId, players, departedById.get(reservation.playerId)))
    .join(", ")
  const savedBallBuyerName = effectiveBallPurchases[0]
    ? getPlayerName(effectiveBallPurchases[0].playerId, players, departedById.get(effectiveBallPurchases[0].playerId))
    : ""
  const payerSummary = getPayerSummary(selectedPayerIds, players)
  const ballBuyerSummary = getPayerSummary(
    selectedBallBuyerId ? [selectedBallBuyerId] : [],
    players
  )
  const hasMultipleSelectedPayers = selectedReservationInputs.length > 1
  const singleReservationInput =
    selectedReservationInputs.length === 1 ? selectedReservationInputs[0] : null
  const selectedBallPurchaseInput =
    selectedBallPurchaseInputs.length === 1 ? selectedBallPurchaseInputs[0] : null
  const fallbackBallPurchaseInput =
    ballPurchaseInputs.find((input) => input.playerId === currentUserId) ?? null
  const editableBallPurchaseInput =
    selectedBallPurchaseInput ?? fallbackBallPurchaseInput

  function updateReservationAmount(playerId: string, amount: string) {
    setReservationInputs((currentInputs) =>
      currentInputs.map((input) =>
        input.playerId === playerId
          ? {
              ...input,
              amount,
            }
          : input
      )
    )
    setError(null)
  }

  function updateBallPurchaseAmount(playerId: string, amount: string) {
    setBallPurchaseInputs((currentInputs) =>
      currentInputs.map((input) =>
        input.playerId === playerId
          ? {
              ...input,
              amount,
            }
          : input
      )
    )
    setError(null)
  }

  function selectBallBuyer(playerId: string) {
    const currentAmount = selectedBallPurchaseInput?.amount ?? ""

    setSelectedBallBuyerId(playerId)
    setBallPurchaseInputs((currentInputs) =>
      currentInputs.map((input) =>
        input.playerId === playerId && currentAmount
          ? {
              ...input,
              amount: currentAmount,
            }
          : input
      )
    )
    setIsBallBuyerSelectorOpen(false)
    setError(null)
  }

  function togglePayer(playerId: string) {
    setSelectedPayerIds((currentIds) => {
      if (currentIds.includes(playerId)) {
        return currentIds.filter((currentId) => currentId !== playerId)
      }

      if (currentIds.length === 1) {
        const currentAmount =
          reservationInputs.find((input) => input.playerId === currentIds[0])
            ?.amount ?? ""

        if (currentAmount) {
          setReservationInputs((currentInputs) =>
            currentInputs.map((input) =>
              input.playerId === playerId
                ? {
                    ...input,
                    amount: currentAmount,
                  }
                : input
            )
          )
        }
      }

      return [...currentIds, playerId]
    })
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!canSave) {
      return
    }

    setIsSaving(true)
    setError(null)
    setErrorSource(null)

    const bookingInput = {
      participantIds,
      reservations: parsedReservations,
      ballPurchases: parsedBallPurchases,
    }
    const saved = await (actions ? actions.update(bookingInput) : updateCourtBooking(matchId, bookingInput)).catch(() => false)

    setIsSaving(false)

    if (!saved) {
      setError(
        "No se ha podido guardar la reserva en la base de datos. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    setIsPayerSelectorOpen(false)
    setIsBallBuyerSelectorOpen(false)
    setIsEditing(false)
    setIsExpanded(true)
  }

  async function handleClearBooking() {
    if (!canManageExistingBooking || isSaving) {
      return
    }
    if (!window.confirm(tx("¿Eliminar los datos de reserva y pagos de este partido? Esto no cancela la reserva con el club."))) return

    setIsSaving(true)
    setError(null)
    setErrorSource(null)

    const saved = await (actions ? actions.clear() : clearCourtBooking(matchId)).catch(() => false)

    setIsSaving(false)

    if (!saved) {
      setError(
        "No se han podido eliminar los datos de reserva. Inténtalo de nuevo."
      )
      return
    }

    setReservationInputs(
      getInitialReservationInputs({
        participantIds,
        reservations: [],
      })
    )
    setBallPurchaseInputs(
      getInitialReservationInputs({
        participantIds,
        reservations: [],
      })
    )
    setSelectedPayerIds(
      participantIds.includes(currentUserId) ? [currentUserId] : []
    )
    setSelectedBallBuyerId("")
    setIsPayerSelectorOpen(false)
    setIsBallBuyerSelectorOpen(false)
    setIsExpanded(true)
    setIsEditing(true)
  }

  async function handleSendReminder() {
    if (
      !canManageExistingBooking ||
      isSendingReminder ||
      pendingTransfersCount === 0
    ) {
      return
    }

    setIsSendingReminder(true)
    setError(null)
    setErrorSource("reminder")

    const sent = await (actions?.sendReminder ? actions.sendReminder() : sendCourtBookingPaymentReminder(matchId)).catch(() => false)

    setIsSendingReminder(false)

    if (!sent) {
      setError(
        "No se ha podido enviar el recordatorio. Inténtalo de nuevo."
      )
    }
  }

  async function handleUpdatePaymentStatus(transferId: string, isPaid: boolean) {
    if (isSaving) {
      return
    }

    setIsSaving(true)
    setError(null)
    setErrorSource(transferId)

    const saved = await (actions ? actions.updateTransfer(transferId, isPaid) : updateCourtBookingTransferPaymentStatus(matchId, transferId, isPaid)).catch(() => false)

    setIsSaving(false)

    if (!saved) {
      setError(
        "No se ha podido actualizar el pago. Inténtalo de nuevo."
      )
    }
  }

  return (
    <div ref={panelRef} className="scroll-mt-4">
      {(() => { const Wrapper = isSheet ? SheetWrapper : AppCard; return (
      <Wrapper>
      {isSheet ? null : <SectionHeader title={<FitText noWrap minFontSize={12}>{tx("Pagos y reservas")}</FitText>} titleClassName="min-w-0 flex-1" action={<div className="flex shrink-0 items-center gap-1.5">
        {paymentSummary.toReceive > 0 ? <StatusHelp kind="payment" status="receive" className={`${getBadgeClassName("blue")} ${matchSoftBadge}`}>{tx("Por cobrar")} · {formatMoney(paymentSummary.toReceive)}</StatusHelp> : null}
        <button
          type="button"
          onClick={() => setIsExpanded((currentValue) => !currentValue)}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? t.courtBooking.collapse : t.courtBooking.expand}
          title={isExpanded ? t.courtBooking.collapse : t.courtBooking.expand}
          className={matchToggleClass}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
          >
            <path
              d="m6 8 4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button></div>} />}
      {paymentSummary.toPay > 0 || paymentSummary.toReceive === 0 ? <div className="mt-2 flex flex-wrap gap-1.5">
        {paymentSummary.toPay > 0 ? <StatusHelp kind="payment" status="pay" className={`${getBadgeClassName("blue")} ${matchSoftBadge}`}>{tx("Por pagar")} · {formatMoney(paymentSummary.toPay)}</StatusHelp> : null}

        {paymentSummary.toPay === 0 && paymentSummary.toReceive === 0 ? <StatusHelp kind="payment" status={paymentSummary.state === "none" ? "pending" : paymentSummary.state} className={`${getBadgeClassName(paymentTone)} ${matchSoftBadge}`}>{paymentLabel}</StatusHelp> : null}
      </div> : null}

      {expanded && !isSheet ? <p className="mt-3 type-caption font-semibold leading-4 text-neutral-500">{tx("Indica quién pagó pista y bolas. La app calcula las transferencias.")}</p> : null}

      <div className="mt-1.5 grid grid-cols-3 divide-x divide-neutral-200 overflow-hidden rounded-lg bg-neutral-100 text-center">
        <div className="px-2 py-1">
          <p className="type-caption font-black uppercase tracking-wide text-neutral-500">
            {tx("Total")}
          </p>
          <p className="text-xs font-black text-neutral-950">
            {(booking.isReserved ? totalReservedAmount : totalAmount) > 0 ? formatMoney(booking.isReserved ? totalReservedAmount : totalAmount) : "—"}
          </p>
        </div>
        <div className="px-2 py-1">
          <p className="type-caption font-black uppercase tracking-wide text-neutral-500">
            {tx("Pagan")}
          </p>
          <p className="text-xs font-black text-neutral-950">
            {booking.isReserved ? paidByCount : new Set([...parsedReservations, ...parsedBallPurchases].map((payment) => payment.playerId)).size}
          </p>
        </div>
        <div className="px-2 py-1">
          <p className="type-caption font-black uppercase tracking-wide text-neutral-500">
            {tx("Pend.")}
          </p>
          <p className="text-xs font-black text-neutral-950">
            {pendingTransfersCount}
          </p>
        </div>
      </div>

      {expanded && !isEditing && booking.isReserved ? (
        <div className="mt-1.5 space-y-1.5">
          <div className="rounded-lg bg-neutral-50 px-2.5 py-1.5">
            <p className="text-xs font-semibold leading-5 text-neutral-700">
              <span className="font-black text-neutral-950">{tx("Pista pagada por:")}</span>{" "}
              <span className="font-bold">
                {savedPayerNames || tx("Sin pagador informado")}
              </span>
            </p>
            {!ballPurchasesDisabled && savedBallBuyerName ? (
              <p className="text-xs font-semibold leading-5 text-neutral-700">
                <span className="font-black text-neutral-950">{tx("Bolas compradas por:")}</span>{" "}
                <span className="font-bold">
                  {savedBallBuyerName}
                </span>
              </p>
            ) : null}
          </div>

          {booking.transfers.length > 0 ? (
            <div className="space-y-1.5">
              {[false, true].map((paid) => { const transfers = booking.transfers.filter((transfer) => transfer.isPaid === paid).sort((a, b) => Number(b.fromPlayerId === currentUserId && !b.isPaid) - Number(a.fromPlayerId === currentUserId && !a.isPaid)); return transfers.length ? <div key={String(paid)} className="space-y-1.5"><p className="text-xs font-black uppercase tracking-wide text-neutral-500">{paid ? tx("Transferencias pagadas") : tx("Transferencias pendientes")}</p>
              {transfers.map((transfer) => {
                const isCurrentUserTransfer = transfer.fromPlayerId === currentUserId
                const isCurrentUserPayer = transfer.toPlayerId === currentUserId
                const canCurrentUserMarkOwnDebtPaid =
                  isCurrentUserTransfer && !transfer.isPaid && !isCurrentUserPayer
                const canPayerManageTransfer = isCurrentUserPayer

                return (
                  <div
                    key={transfer.id}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs ${isCurrentUserTransfer && !transfer.isPaid ? `${getStatusToneClassName("blue")} border-sky-200` : "border-neutral-200"}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2 leading-snug text-neutral-900"><span className="font-semibold text-neutral-500">{tx("Paga")}</span><span className="break-words font-bold">{getPlayerName(transfer.fromPlayerId, players, transfer.departed)}{transfer.id.startsWith("refund--") ? <span className="ml-1.5 rounded-full bg-neutral-200 px-1.5 py-0.5 type-caption font-black text-neutral-700">{tx("Devolución")}</span> : null}</span></p>
                        <p className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2 leading-snug text-neutral-900"><span className="font-semibold text-neutral-500">{tx("Recibe")}</span><span className="break-words font-bold">{getPlayerName(transfer.toPlayerId, players, transfer.departed)}</span></p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-base font-bold text-neutral-950">
                          {formatMoney(transfer.amount)}
                        </p>



                      </div>
                      </div>
                    </div>

                    <div className="mt-1.5 flex justify-end">
                        {canPayerManageTransfer ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdatePaymentStatus(
                                transfer.id,
                                !transfer.isPaid
                              )
                            }
                            disabled={isSaving}
                            className={`ml-auto ${transfer.isPaid ? matchSecondaryButton : matchPrimaryButton}`}
                            aria-label={
                              transfer.isPaid
                                ? tx("Marcar transferencia como pendiente")
                                : tx("Marcar transferencia como recibida")
                            }
                          >
                            {isSaving
                              ? "..."
                              : transfer.isPaid
                                ? tx("↩ Marcar pendiente")
                                : tx("Marcar recibido")}
                          </button>
                        ) : null}
                    </div>
                    {canCurrentUserMarkOwnDebtPaid ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdatePaymentStatus(transfer.id, true)
                        }
                        disabled={isSaving}
                        className={`ml-auto mt-1.5 ${matchPrimaryButton}`}
                      >
                        {isSaving ? tx("Guardando...") : tx("Marcar pagado")}
                      </button>
                    ) : null}
                  </div>
                )
              })}</div> : null })}
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
              <p className="font-black">{tx("No hay pagos pendientes.")}</p>
              <p className="mt-0.5 text-xs font-semibold">
                {tx("El importe ya queda compensado entre los jugadores.")}{" "}</p>
            </div>
          )}

          {pendingCurrentUserTransfers.length > 0 ? (
            <div className="rounded-lg bg-orange-100 px-2.5 py-1.5 text-xs text-orange-900">
              <p className="font-black">{tx("Tienes pagos pendientes")}</p>
              <div className="mt-1.5 space-y-1">
                {pendingCurrentUserTransfers.map((transfer) => (
                  <p key={transfer.id} className="text-xs font-semibold">
                    {tx("Paga")} {formatMoney(transfer.amount)} {tx("a")} {getPlayerName(transfer.toPlayerId, players, transfer.departed)}.
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {canManageExistingBooking ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 pt-2">
              {pendingTransfersCount > 0 && (!actions || actions.sendReminder) ? (
                <button
                  type="button"
                  onClick={handleSendReminder}
                  disabled={isSendingReminder}
                  className={matchSecondaryButton}
                >
                  {isSendingReminder ? "Enviando..." : "Mandar recordatorio"}
                </button>
              ) : null}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className={matchSecondaryButton}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path d="m15 5 4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15Z" /></svg>
                  {tx("Editar")}{" "}</button>
                <button
                  type="button"
                  onClick={handleClearBooking}
                  disabled={isSaving || !canCancelBooking}
                  className={matchDestructiveButton}
                >
                  {tx("Eliminar datos de reserva")}{" "}</button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {expanded && isEditing && canManageBooking ? (
        <form onSubmit={handleSubmit} className="mt-1.5 space-y-1.5">
          {isSheet ? (
            <div className="space-y-5" data-court-pickers>
              <section className="space-y-2">
                <p className="text-xs font-black uppercase tracking-wide text-neutral-500">{tx("Quién pagó la pista")}</p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label={tx("Quién pagó la pista")}>
                  {participantIds.map((playerId) => {
                    const on = selectedPayerIds.includes(playerId)
                    return (
                      <button key={playerId} type="button" aria-pressed={on} data-court-payer onClick={() => togglePayer(playerId)} disabled={isSaving} className="app-choice flex min-h-12 items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-sm font-black text-neutral-900 disabled:opacity-60">
                        <span className="min-w-0 truncate">{getPlayerName(playerId, players)}</span>{on ? CHECK_ICON : null}
                      </button>
                    )
                  })}
                </div>
                {selectedReservationInputs.map((input) => (
                  <label key={input.playerId} className="flex items-center justify-between gap-3 rounded-xl bg-neutral-100 px-3 py-2">
                    <span className="min-w-0 truncate text-sm font-black text-neutral-800">{getPlayerName(input.playerId, players)}</span>
                    <span className="flex w-32 shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-2">
                      <input inputMode="decimal" value={input.amount} disabled={isSaving} onChange={(event) => updateReservationAmount(input.playerId, event.target.value)} placeholder="0,00" className="min-w-0 flex-1 bg-transparent text-right text-base font-black text-neutral-900 outline-none" />
                      <span className="text-sm font-black text-neutral-500">€</span>
                    </span>
                  </label>
                ))}
              </section>
              {!ballPurchasesDisabled ? (
                <section className="space-y-2">
                  <p className="text-xs font-black uppercase tracking-wide text-neutral-500">{tx("Quién compró las bolas")}</p>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={tx("Quién compró las bolas")}>
                    {participantIds.map((playerId) => {
                      const on = selectedBallBuyerId === playerId
                      return (
                        <button key={playerId} type="button" aria-pressed={on} data-court-ball-buyer onClick={() => (on ? setSelectedBallBuyerId("") : selectBallBuyer(playerId))} disabled={isSaving} className="app-choice flex min-h-12 items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-sm font-black text-neutral-900 disabled:opacity-60">
                          <span className="min-w-0 truncate">{getPlayerName(playerId, players)}</span>{on ? CHECK_ICON : null}
                        </button>
                      )
                    })}
                  </div>
                  {selectedBallPurchaseInput ? (
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-neutral-100 px-3 py-2">
                      <span className="min-w-0 truncate text-sm font-black text-neutral-800">{getPlayerName(selectedBallPurchaseInput.playerId, players)}</span>
                      <span className="flex w-32 shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-2">
                        <input inputMode="decimal" value={selectedBallPurchaseInput.amount} disabled={isSaving} onChange={(event) => updateBallPurchaseAmount(selectedBallPurchaseInput.playerId, event.target.value)} placeholder="0,00" className="min-w-0 flex-1 bg-transparent text-right text-base font-black text-neutral-900 outline-none" />
                        <span className="text-sm font-black text-neutral-500">€</span>
                      </span>
                    </label>
                  ) : <p className="type-caption font-semibold text-neutral-500">{tx("Si nadie las compró, déjalo sin elegir.")}</p>}
                </section>
              ) : null}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2.5 text-sm">
                <p className="font-bold text-neutral-700">{tx("Total informado")}</p>
                <p className="font-black text-neutral-950">{formatMoney(totalAmount)}</p>
              </div>
            </div>
          ) : null}
          {isSheet ? null : !hasMultipleSelectedPayers ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
                <button
                  type="button"
                  onClick={() => setIsPayerSelectorOpen((currentValue) => !currentValue)}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-left shadow-sm"
                >
                  <span className="min-w-0">
                    <span className="block type-caption font-semibold text-neutral-500">
                      {tx("Pagó la pista")}{" "}</span>
                    <span className="block truncate text-sm font-black text-neutral-950">
                      {payerSummary}
                    </span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-sm font-black text-neutral-400">
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 ${isPayerSelectorOpen ? "rotate-180" : ""}`}><path d="m6 8 4 4 4-4" /></svg>
                  </span>
                </button>

                <label className="flex min-w-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 shadow-sm">
                  <input
                    inputMode="decimal"
                    value={singleReservationInput?.amount ?? ""}
                    disabled={isSaving || !singleReservationInput}
                    onChange={(event) => {
                      if (!singleReservationInput) {
                        return
                      }

                      updateReservationAmount(
                        singleReservationInput.playerId,
                        event.target.value
                      )
                    }}
                    placeholder="0,00"
                    className="min-w-0 flex-1 bg-transparent text-right text-sm font-black text-neutral-900 outline-none disabled:text-neutral-300"
                  />
                  <span className="text-xs font-black text-neutral-500">€</span>
                </label>
              </div>

              {isPayerSelectorOpen ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-neutral-200 bg-white p-1.5 shadow-sm">
                  {participantIds.map((playerId) => {
                    const isSelected = selectedPayerIds.includes(playerId)

                    return (
                      <button
                        key={playerId}
                        type="button"
                        onClick={() => togglePayer(playerId)}
                        disabled={isSaving}
                        className={`rounded-lg border px-2 py-1.5 text-left text-xs font-black transition ${
                          isSelected
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-200 bg-neutral-50 text-neutral-700 active:bg-neutral-100"
                        } disabled:opacity-60`}
                      >
                        <span className="block truncate">{getPlayerName(playerId, players)}</span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-neutral-200 bg-white p-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsPayerSelectorOpen((currentValue) => !currentValue)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <span className="min-w-0">
                    <span className="block type-caption font-semibold text-neutral-500">
                      {tx("Pagaron la pista")}{" "}</span>
                    <span className="block truncate text-sm font-black text-neutral-950">
                      {payerSummary}
                    </span>
                  </span>
                  <span className="inline-flex h-6 shrink-0 items-center rounded-md bg-neutral-100 px-2 type-caption font-black text-neutral-700">
                    {tx("Cambiar")}
                  </span>
                </button>

                {isPayerSelectorOpen ? (
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {participantIds.map((playerId) => {
                      const isSelected = selectedPayerIds.includes(playerId)

                      return (
                        <button
                          key={playerId}
                          type="button"
                          onClick={() => togglePayer(playerId)}
                          disabled={isSaving}
                          className={`rounded-lg border px-2 py-1.5 text-left text-xs font-black transition ${
                            isSelected
                              ? "border-neutral-950 bg-neutral-950 text-white"
                              : "border-neutral-200 bg-neutral-50 text-neutral-700 active:bg-neutral-100"
                          } disabled:opacity-60`}
                        >
                          <span className="block truncate">{getPlayerName(playerId, players)}</span>
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                {selectedReservationInputs.map((input) => (
                  <label
                    key={input.playerId}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 shadow-sm"
                  >
                    <span className="min-w-0 truncate text-sm font-black text-neutral-800">
                      {getPlayerName(input.playerId, players)}
                    </span>
                    <div className="flex w-28 shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-1">
                      <input
                        inputMode="decimal"
                        value={input.amount}
                        disabled={isSaving}
                        onChange={(event) =>
                          updateReservationAmount(input.playerId, event.target.value)
                        }
                        placeholder="0,00"
                        className="min-w-0 flex-1 bg-transparent text-right text-sm font-black text-neutral-900 outline-none disabled:text-neutral-400"
                      />
                      <span className="text-xs font-black text-neutral-500">€</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs">
                <p className="font-bold text-neutral-700">{tx("Total informado")}</p>
                <p className="font-black text-neutral-950">{formatMoney(totalAmount)}</p>
              </div>
            </>
          )}

          {isSheet ? null : <div className="space-y-1.5">
            {!ballPurchasesDisabled ? <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
              <button
                type="button"
                onClick={() =>
                  setIsBallBuyerSelectorOpen((currentValue) => !currentValue)
                }
                className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-left shadow-sm"
              >
                <span className="min-w-0">
                  <span className="block type-caption font-semibold text-neutral-500">
                    {tx("Compró las bolas")}{" "}</span>
                  <span className="block truncate text-sm font-black text-neutral-950">
                    {ballBuyerSummary}
                  </span>
                </span>
                <span aria-hidden="true" className="shrink-0 text-sm font-black text-neutral-400">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={`h-4 w-4 ${isBallBuyerSelectorOpen ? "rotate-180" : ""}`}><path d="m6 8 4 4 4-4" /></svg>
                </span>
              </button>

              <label className="flex min-w-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 shadow-sm">
                <input
                  inputMode="decimal"
                  value={editableBallPurchaseInput?.amount ?? ""}
                  disabled={isSaving || !editableBallPurchaseInput}
                  onFocus={() => {
                    if (!selectedBallBuyerId && editableBallPurchaseInput) {
                      selectBallBuyer(editableBallPurchaseInput.playerId)
                    }
                  }}
                  onChange={(event) => {
                    if (!editableBallPurchaseInput) {
                      return
                    }

                    if (!selectedBallBuyerId) {
                      setSelectedBallBuyerId(editableBallPurchaseInput.playerId)
                    }
                    updateBallPurchaseAmount(
                      editableBallPurchaseInput.playerId,
                      event.target.value
                    )
                  }}
                  placeholder="0,00"
                  className="min-w-0 flex-1 bg-transparent text-right text-sm font-black text-neutral-900 outline-none disabled:text-neutral-300"
                />
                <span className="text-xs font-black text-neutral-500">€</span>
              </label>
            </div> : null}

            {isBallBuyerSelectorOpen ? (
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-neutral-200 bg-white p-1.5 shadow-sm">
                {participantIds.map((playerId) => {
                  const isSelected = selectedBallBuyerId === playerId

                  return (
                    <button
                      key={playerId}
                      type="button"
                      onClick={() => selectBallBuyer(playerId)}
                      disabled={isSaving}
                      className={`rounded-lg border px-2 py-1.5 text-left text-xs font-black transition ${
                        isSelected
                          ? "border-neutral-950 bg-neutral-950 text-white"
                          : "border-neutral-200 bg-neutral-50 text-neutral-700 active:bg-neutral-100"
                      } disabled:opacity-60`}
                    >
                      <span className="block truncate">{getPlayerName(playerId, players)}</span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>}


          <div className="flex flex-wrap justify-end gap-2">
            {booking.isReserved ? (
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className={matchSecondaryButton}
              >
                {tx("Cancelar")}{" "}</button>
            ) : isSheet ? null : (
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                disabled={isSaving}
                className={matchSecondaryButton}
              >
                {tx("Cerrar")}{" "}</button>
            )}

            <button
              type="submit"
              disabled={!canSave}
              className={matchPrimaryButton}
            >
              {isSaving ? "Guardando..." : tx("Guardar pagos")}
            </button>
          </div>
        </form>
      ) : null}
      </Wrapper>
      ) })()}
    </div>
  )
}