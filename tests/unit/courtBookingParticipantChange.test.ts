import { describe, expect, it } from "vitest"
import { buildCourtBooking, departedPayersOf, handOverPayments, refundsForDeparted, repaymentsFromDeparted } from "@/lib/courtBooking"

describe("court booking when the players of a friendly change", () => {
  const ids = ["a", "b", "c", "d"]

  it("keeps the payer when he stays and moves the debt of the one who leaves to the one who arrives", () => {
    const { payments, notes } = handOverPayments([{ playerId: "a", amount: 40 }], [{ id: "d", displayName: "Dani" }], [{ id: "e", displayName: "Eva" }])
    expect(notes).toEqual([])
    const booking = buildCourtBooking({ participantIds: ["a", "b", "c", "e"], reservations: payments })
    expect(booking.reservations).toEqual([{ playerId: "a", amount: 40 }])
    expect(booking.transfers.map((transfer) => [transfer.fromPlayerId, transfer.toPlayerId, transfer.amount]).sort()).toEqual([["b", "a", 10], ["c", "a", 10], ["e", "a", 10]])
  })

  it("hands over what a payer who leaves had paid to his replacement and says so", () => {
    const { payments, notes } = handOverPayments([{ playerId: "d", amount: 40 }], [{ id: "d", displayName: "Dani" }], [{ id: "e", displayName: "Eva" }])
    expect(payments).toEqual([{ playerId: "e", amount: 40 }])
    expect(notes).toHaveLength(1)
    expect(notes[0]).toContain("Dani")
    expect(notes[0]).toContain("Eva")
    const booking = buildCourtBooking({ participantIds: ["a", "b", "c", "e"], reservations: payments })
    expect(booking.transfers.every((transfer) => transfer.toPlayerId === "e")).toBe(true)
  })

  it("leaves everything as it is when nobody changes", () => {
    const { payments, notes } = handOverPayments([{ playerId: "a", amount: 40 }, { playerId: "b", amount: 8 }], [], [])
    expect(payments).toEqual([{ playerId: "a", amount: 40 }, { playerId: "b", amount: 8 }])
    expect(notes).toEqual([])
    expect(buildCourtBooking({ participantIds: ids, reservations: payments }).transfers.length).toBeGreaterThan(0)
  })
})

describe("refund to someone who leaves after paying", () => {
  const paid = { id: "t", fromPlayerId: "d", toPlayerId: "a", amount: 10, isPaid: true, paidAt: "2026-11-25T10:00:00Z" }
  const unpaid = { ...paid, isPaid: false, paidAt: null }
  const playing = new Set(["a", "b", "c", "e"])
  const dani = [{ id: "d", displayName: "Dani", userId: "u-d" }]

  it("owes him back what he paid, and the newcomer owes it again", () => {
    const { refunds, notes } = refundsForDeparted([paid], dani, playing)
    expect(refunds).toHaveLength(1)
    expect(refunds[0]).toMatchObject({ fromPlayerId: "a", toPlayerId: "d", amount: 10, isPaid: false, departed: { id: "d", name: "Dani", userId: "u-d" } })
    expect(notes[0]).toContain("Dani")
    const booking = buildCourtBooking({ participantIds: ["a", "b", "c", "e"], reservations: [{ playerId: "a", amount: 40 }], previousTransfers: [paid] })
    expect(booking.transfers.find((transfer) => transfer.fromPlayerId === "e")).toMatchObject({ toPlayerId: "a", amount: 10, isPaid: false })
  })

  it("needs no refund when he had not paid", () => {
    expect(refundsForDeparted([unpaid], dani, playing).refunds).toEqual([])
  })

  it("keeps the refund when the booking is rebuilt later", () => {
    const { refunds } = refundsForDeparted([paid], dani, playing)
    const booking = buildCourtBooking({ participantIds: ["a", "b", "c", "e"], reservations: [{ playerId: "a", amount: 40 }], previousTransfers: refunds })
    expect(booking.transfers.some((transfer) => transfer.departed?.id === "d")).toBe(true)
  })
})

describe("the one who paid the court leaves the friendly", () => {
  const dani = { id: "d", name: "Dani", userId: "u-d", handle: "dani_r" }
  const stay = ["a", "b", "c", "e"]

  it("hands the payment to the player the editor chose, not to whoever arrives", () => {
    const chosen = new Map([["d", { id: "b", displayName: "Bea" }]])
    const { payments, notes } = handOverPayments([{ playerId: "d", amount: 40 }], [{ id: "d", displayName: "Dani" }], [{ id: "e", displayName: "Eva" }], chosen)
    expect(payments).toEqual([{ playerId: "b", amount: 40 }])
    expect(notes[0]).toContain("Bea")
    const booking = buildCourtBooking({ participantIds: stay, reservations: payments })
    expect(booking.transfers.every((transfer) => transfer.toPlayerId === "b")).toBe(true)
    expect(booking.transfers.map((transfer) => transfer.fromPlayerId).sort()).toEqual(["a", "c", "e"])
  })

  it("keeps the debt with him: the four players owe him their share and nobody else is the creditor", () => {
    const booking = buildCourtBooking({ participantIds: stay, reservations: [{ playerId: "d", amount: 40 }], departedPayers: [dani] })
    expect(booking.reservations).toEqual([{ playerId: "d", amount: 40 }])
    expect(booking.transfers.map((transfer) => [transfer.fromPlayerId, transfer.toPlayerId, transfer.amount]).sort()).toEqual([["a", "d", 10], ["b", "d", 10], ["c", "d", 10], ["e", "d", 10]])
    expect(booking.transfers.every((transfer) => transfer.departed?.handle === "dani_r" && transfer.departed.name === "Dani")).toBe(true)
  })

  it("is still the same debt after the booking is rebuilt and keeps what was already paid", () => {
    const first = buildCourtBooking({ participantIds: stay, reservations: [{ playerId: "d", amount: 40 }], departedPayers: [dani] })
    const settled = first.transfers.map((transfer) => (transfer.fromPlayerId === "a" ? { ...transfer, isPaid: true, paidAt: "2026-12-03T10:00:00Z" } : transfer))
    const again = buildCourtBooking({ participantIds: stay, reservations: [{ playerId: "d", amount: 40 }], previousTransfers: settled, departedPayers: [dani] })
    expect(again.transfers).toHaveLength(4)
    expect(again.transfers.find((transfer) => transfer.fromPlayerId === "a")?.isPaid).toBe(true)
    expect(departedPayersOf(again, stay)).toEqual([dani])
  })

  it("lets someone else pay part of it while his payment stays", () => {
    const booking = buildCourtBooking({ participantIds: stay, reservations: [{ playerId: "d", amount: 40 }], ballPurchases: [{ playerId: "a", amount: 8 }], departedPayers: [dani] })
    const owed = (id: string) => booking.transfers.filter((transfer) => transfer.fromPlayerId === id).reduce((sum, transfer) => sum + transfer.amount, 0)
    expect(booking.transfers.reduce((sum, transfer) => sum + transfer.amount, 0)).toBeCloseTo(40, 5)
    expect(owed("b")).toBeCloseTo(12, 5)
    expect(owed("a")).toBeCloseTo(4, 5)
  })

  it("ignores a payment of someone who left when it is not kept as a debt", () => {
    expect(buildCourtBooking({ participantIds: stay, reservations: [{ playerId: "d", amount: 40 }] }).isReserved).toBe(false)
  })
})

describe("the payer who leaves gives back what the others had already paid him", () => {
  const paidToPayer = { id: "b--d--10.00", fromPlayerId: "b", toPlayerId: "d", amount: 10, isPaid: true, paidAt: "2026-12-03T10:00:00Z" }
  const pendingToPayer = { ...paidToPayer, id: "c--d--10.00", fromPlayerId: "c", isPaid: false, paidAt: null }
  const playing = new Set(["a", "b", "c", "e"])
  const payer = [{ id: "d", displayName: "Dani", userId: "u-d" }]

  it("makes him return only the paid transfers, to the ones who paid", () => {
    const { refunds, notes } = repaymentsFromDeparted([paidToPayer, pendingToPayer], payer, playing)
    expect(refunds).toHaveLength(1)
    expect(refunds[0]).toMatchObject({ fromPlayerId: "d", toPlayerId: "b", amount: 10, isPaid: false, departed: { id: "d", userId: "u-d" } })
    expect(notes[0]).toContain("Dani")
  })

  it("does nothing when nobody had paid him or the payer is not leaving", () => {
    expect(repaymentsFromDeparted([pendingToPayer], payer, playing).refunds).toEqual([])
    expect(repaymentsFromDeparted([paidToPayer], [{ id: "x", displayName: "Xavi" }], playing).refunds).toEqual([])
  })

  it("keeps the return after the booking is rebuilt with the new payer", () => {
    const { refunds } = repaymentsFromDeparted([paidToPayer], payer, playing)
    const rebuilt = buildCourtBooking({ participantIds: ["a", "b", "c", "e"], reservations: [{ playerId: "a", amount: 40 }], previousTransfers: [paidToPayer, ...refunds] })
    expect(rebuilt.transfers.filter((transfer) => transfer.id.startsWith("refund--"))).toHaveLength(1)
    expect(rebuilt.transfers.find((transfer) => transfer.fromPlayerId === "b" && transfer.toPlayerId === "a")?.isPaid).toBe(false)
  })
})
