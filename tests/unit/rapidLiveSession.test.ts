import { beforeEach, describe, expect, it, vi } from "vitest"
import { dropDeletedTournament, followRapidTournament, readRapidLive, readStoredRapidFollow, toggleRapidSound, unfollowRapidTournament, updateRapidTournament } from "@/lib/rapidLiveSession"
import { toFollowedTournament } from "@/lib/rapidLiveData"

const audio = vi.hoisted(() => ({ enabled: "", works: true }))
vi.mock("@/lib/rapidTournamentAudio", () => ({
  cancelRapidPlayback: vi.fn(),
  disableRapidAudio: () => { audio.enabled = "" },
  enableRapidAudio: async (id: string) => { if (audio.works) audio.enabled = id; return audio.works },
  rapidAudioEnabled: (id: string) => audio.enabled === id,
}))

const configuration = { players: 12, courts: 2, reservationMinutes: 120, rounds: 6, roundMinutes: 16, transitionMinutes: 3, preparationMinutes: 2 }
const read = (over: Record<string, unknown> = {}, id = "one") => ({
  access: { role: "creator" }, serverNow: "2026-10-17T07:00:00.000Z", clockOffset: 0,
  tournament: { id, name: "Americana", accentColor: null, startedAt: "2026-10-17T07:00:00.000Z", status: "in_progress", configuration, ...over },
  players: Array.from({ length: 12 }), rounds: [],
})
const followable = (over: Record<string, unknown> = {}, id = "one") => toFollowedTournament(read(over, id))!

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => { storage.set(key, value) }, removeItem: (key: string) => { storage.delete(key) } })
  unfollowRapidTournament()
  audio.enabled = ""; audio.works = true
})

describe("what can be followed", () => {
  it("only follows a rapid tournament that is running", () => {
    expect(toFollowedTournament(read())).toMatchObject({ id: "one", organiser: true, players: 12 })
    expect(toFollowedTournament(read({ status: "draft", startedAt: null }))).toBeNull()
    expect(toFollowedTournament(read({ status: "finished" }))).toBeNull()
    expect(toFollowedTournament({ ...read(), traditional: {} })).toBeNull()
  })
  it("tells players apart from who runs it", () => {
    expect(toFollowedTournament({ ...read(), access: { role: "player" } })?.organiser).toBe(false)
  })
})

describe("followed tournament", () => {
  it("remembers it and keeps its clock between reads of the same start", () => {
    followRapidTournament(followable())
    const first = readRapidLive().tournament
    followRapidTournament({ ...followable(), clockOffset: 900 })
    expect(readRapidLive().tournament).toBe(first)
    followRapidTournament({ ...followable(), name: "Otro nombre", clockOffset: 900 })
    expect(readRapidLive().tournament).toMatchObject({ name: "Otro nombre", clockOffset: 0 })
    expect(readStoredRapidFollow()).toBe("one")
  })
  it("takes the new clock when the tournament starts again", () => {
    followRapidTournament(followable())
    followRapidTournament({ ...followable({ startedAt: "2026-10-17T08:00:00.000Z" }), clockOffset: 900 })
    expect(readRapidLive().tournament?.clockOffset).toBe(900)
  })
  it("ignores refreshes of one that is not followed", () => {
    updateRapidTournament(followable())
    expect(readRapidLive().tournament).toBeNull()
  })
  it("silences and forgets it when closed", async () => {
    followRapidTournament(followable())
    await toggleRapidSound()
    unfollowRapidTournament("other")
    expect(readRapidLive().sound).toBe(true)
    unfollowRapidTournament("one")
    expect(readRapidLive()).toMatchObject({ tournament: null, sound: false })
    expect(audio.enabled).toBe("")
    expect(readStoredRapidFollow()).toBeNull()
  })
  it("silences a deleted tournament without touching another one that is running", async () => {
    followRapidTournament(followable())
    await toggleRapidSound()
    dropDeletedTournament("qa@example.test", "mistake")
    expect(readRapidLive()).toMatchObject({ sound: true, tournament: { id: "one" } })
    expect(audio.enabled).toBe("one")
    dropDeletedTournament("qa@example.test", "one")
    expect(readRapidLive()).toMatchObject({ sound: false, tournament: null })
    expect(audio.enabled).toBe("")
  })
  it("silences the previous one when another is opened", async () => {
    followRapidTournament(followable())
    await toggleRapidSound()
    followRapidTournament(followable({}, "two"))
    expect(audio.enabled).toBe("")
    expect(readRapidLive()).toMatchObject({ sound: false, tournament: { id: "two" } })
  })
  it("reports alerts that cannot be turned on", async () => {
    followRapidTournament(followable())
    audio.works = false
    expect(await toggleRapidSound()).toBe(false)
    expect(readRapidLive()).toMatchObject({ sound: false, audioError: true })
  })
})
