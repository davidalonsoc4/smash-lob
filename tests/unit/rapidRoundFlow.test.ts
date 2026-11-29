import { afterEach, describe, expect, it, vi } from "vitest"
import { generateDynamicMexicanoRound, predictMexicanoRests, type MexicanoMatch } from "@/lib/dynamicMexicano"
import { generateFixedRapidRound, predictFixedRests, type FixedTournamentTeam } from "@/lib/fixedRapidTournament"
import { getRapidRoundFollowUp } from "@/lib/rapidRoundFollowUp"
import { buildRapidCues, getEffectiveRapidRounds, getRapidLiveState, getRapidReleases, RAPID_RELEASE_LEAD_MS, type RapidTournamentTimingConfig } from "@/lib/rapidTournamentTiming"
import { fetchTournament, forgetTournamentSnapshot, getTournamentRefreshDelay, readTournamentSnapshot, rememberTournamentSnapshot } from "@/lib/tournamentClientData"
import { loadRapidKeepAwake, saveRapidKeepAwake } from "@/lib/rapidAudioSettings"

const config: RapidTournamentTimingConfig = { rounds: 3, roundMinutes: 10, transitionMinutes: 3, preparationMinutes: 2 }
const startedAt = "2026-09-01T10:00:00.000Z"
const at = (minutes: number) => Date.parse(startedAt) + minutes * 60_000
const iso = (minutes: number) => new Date(at(minutes)).toISOString()

describe("dynamic rounds wait for their generation", () => {
  const releases = getRapidReleases("dynamic_mexicano", [{ round: 1, releasedAt: startedAt }, { round: 2 }, { round: 3 }])

  it("only applies to the dynamic format", () => {
    expect(getRapidReleases("balanced_americana", [{ round: 1, releasedAt: startedAt }])).toBeUndefined()
    expect(releases).toEqual({ 1: at(0) })
  })

  it("counts the pause down and then waits for the missing round", () => {
    expect(getRapidLiveState(startedAt, at(13), config, releases)).toMatchObject({ phase: "transition", round: 2, until: at(15) })
    expect(getRapidLiveState(startedAt, at(40), config, releases)).toMatchObject({ phase: "waiting", round: 2, remaining: 0 })
  })

  it("starts a late round shortly after it is generated and keeps its full length", () => {
    const late = { ...releases, 2: at(20) }
    const start = at(20) + RAPID_RELEASE_LEAD_MS
    expect(getRapidLiveState(startedAt, at(20), config, late)).toMatchObject({ phase: "transition", round: 2, until: start, remaining: 10 })
    expect(getRapidLiveState(startedAt, start, config, late)).toMatchObject({ phase: "playing", round: 2, until: start + 600_000 })
  })

  it("keeps the planned start for a round generated during the pause", () => {
    expect(getRapidLiveState(startedAt, at(13), config, { ...releases, 2: at(12.5) })).toMatchObject({ phase: "transition", round: 2, until: at(15) })
  })

  it("moves the following rounds along", () => {
    const rounds = [1, 2, 3].map((round) => ({ round, startsAt: iso(0), endsAt: iso(0) }))
    const effective = getEffectiveRapidRounds(rounds, startedAt, config, { ...releases, 2: at(20) }, at(21))
    expect(Date.parse(effective[2].startsAt)).toBe(at(30) + RAPID_RELEASE_LEAD_MS + 180_000)
  })

  it("announces nothing for rounds that do not exist yet", () => {
    const cues = buildRapidCues(startedAt, true, config, releases)
    expect(cues.every((cue) => cue.round === 1)).toBe(true)
    expect(cues.map((cue) => cue.id)).toContain("end-1")
  })
})

describe("rests known before generating", () => {
  const seed = 31
  const score = (matches: readonly Omit<MexicanoMatch, "round" | "scoreA" | "scoreB">[], round: number): MexicanoMatch[] => matches.map((match, index) => ({ ...match, round, scoreA: 10 + ((round + index) % 5), scoreB: 7 }))

  it.each([[5, 1], [10, 2], [13, 3]])("match the rotating rounds generated later (%i players, %i courts)", (count, courts) => {
    const players = Array.from({ length: count }, (_, index) => ({ id: `p${index}`, name: `P${index}` }))
    const predicted = predictMexicanoRests({ players, history: [], courts, rounds: 8, seed })
    let history: MexicanoMatch[] = []
    for (let round = 1; round <= 8; round++) {
      const generated = generateDynamicMexicanoRound({ players, history, courts, round, seed })
      expect([...predicted.get(round)!].sort()).toEqual([...generated.restingIds].sort())
      history = [...history, ...score(generated.matches, round)]
      // Predicting again from a longer history gives the same answer.
      for (const [later, resting] of predictMexicanoRests({ players, history, courts, rounds: 8, seed })) expect(resting).toEqual(predicted.get(later))
    }
  })

  it.each([[6, 1], [10, 2], [14, 2]])("match the fixed-pair rounds generated later (%i players, %i courts)", (count, courts) => {
    const teams: FixedTournamentTeam[] = Array.from({ length: count / 2 }, (_, index) => ({ id: `team-${index}`, playerIds: [`p${index * 2}`, `p${index * 2 + 1}`] }))
    const predicted = predictFixedRests({ teams, history: [], courts, rounds: 8, seed })
    let history: MexicanoMatch[] = []
    for (let round = 1; round <= 8; round++) {
      const generated = generateFixedRapidRound({ teams, history, courts, round, seed, format: "dynamic_mexicano" })
      expect([...predicted.get(round)!].sort()).toEqual([...generated.restingIds].sort())
      history = [...history, ...score(generated.matches, round)]
    }
  })
})

describe("what the organiser has pending after a round", () => {
  const done = (round: number) => ({ round, scoreA: 10, scoreB: 8 })
  const open = (round: number) => ({ round, scoreA: null, scoreB: null })
  const base = { rounds: 3, dynamic: true, generatedRounds: 1, matches: [open(1)] }

  it("asks to generate the next dynamic round once the current one ends", () => {
    expect(getRapidRoundFollowUp({ ...base, phase: "playing", phaseRound: 1 })).toBeNull()
    expect(getRapidRoundFollowUp({ ...base, phase: "transition", phaseRound: 2 })).toEqual({ round: 1, mode: "generate" })
    expect(getRapidRoundFollowUp({ ...base, phase: "waiting", phaseRound: 2, matches: [done(1)] })).toEqual({ round: 1, mode: "generate" })
    expect(getRapidRoundFollowUp({ ...base, phase: "transition", phaseRound: 2, generatedRounds: 2, matches: [done(1), open(2)] })).toBeNull()
  })

  it("asks to finish after the last round only when nothing older is missing", () => {
    const input = { rounds: 2, dynamic: false, generatedRounds: 2, phase: "ended", phaseRound: 2 }
    expect(getRapidRoundFollowUp({ ...input, matches: [done(1), open(2)] })).toEqual({ round: 2, mode: "finish" })
    expect(getRapidRoundFollowUp({ ...input, matches: [open(1), open(2)] })).toEqual({ round: 2, mode: "save" })
    expect(getRapidRoundFollowUp({ ...input, matches: [open(1), done(2)] })).toBeNull()
  })

  it("asks for the previous americana results, even without a pause", () => {
    const input = { rounds: 3, dynamic: false, generatedRounds: 3, phase: "playing", phaseRound: 2 }
    expect(getRapidRoundFollowUp({ ...input, matches: [open(1), open(2)] })).toEqual({ round: 1, mode: "save" })
    expect(getRapidRoundFollowUp({ ...input, matches: [done(1), open(2)] })).toBeNull()
    expect(getRapidRoundFollowUp({ ...input, phase: "preparation", phaseRound: 1, matches: [open(1)] })).toBeNull()
  })
})

describe("tournament reads shared between screens", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("keeps each account apart and forgets on request", () => {
    rememberTournamentSnapshot("Ana@Example.com", "t1", { name: "A" })
    expect(readTournamentSnapshot("ana@example.com", "t1")).toEqual({ name: "A" })
    expect(readTournamentSnapshot("otra@example.com", "t1")).toBeNull()
    expect(readTournamentSnapshot(undefined, "t1")).toBeNull()
    forgetTournamentSnapshot("ana@example.com", "t1")
    expect(readTournamentSnapshot("ana@example.com", "t1")).toBeNull()
  })

  it("joins a read in flight only when asked, and never after forgetting", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    const first = fetchTournament("t2")
    expect(fetchTournament("t2", true)).toBe(first)
    forgetTournamentSnapshot("ana@example.com", "t2")
    expect(fetchTournament("t2", true)).not.toBe(first)
    await expect(first).resolves.toEqual({ ok: true, data: { ok: 1 } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("reports the status of a refused read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })))
    await expect(fetchTournament("t3")).resolves.toEqual({ ok: false, status: 403 })
  })
})

describe("refreshing other devices", () => {
  const delay = (status: string, phase: string, organiser: boolean, players = 8) => getTournamentRefreshDelay({ status, phase, organiser, players })

  it("lets players see the start, the results and the next round by themselves", () => {
    expect(delay("draft", "", false)).toBe(20_000)
    expect(delay("in_progress", "playing", false)).toBe(30_000)
    expect(delay("in_progress", "transition", false)).toBe(15_000)
    expect(delay("in_progress", "waiting", false)).toBe(8_000)
    expect(delay("finished", "", false)).toBeNull()
  })

  it("only reads between rounds for the organiser", () => {
    expect(delay("draft", "", true)).toBeNull()
    expect(delay("in_progress", "playing", true)).toBeNull()
    expect(delay("in_progress", "waiting", true)).toBe(15_000)
  })

  it("keeps a full tournament on one network under the read limit", () => {
    for (const players of [8, 12, 24, 32]) {
      const every = delay("in_progress", "waiting", false, players)!
      expect(players * (60_000 / every)).toBeLessThanOrEqual(120)
    }
  })
})

describe("keeping the screen on", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("is on until this device turns it off", () => {
    const saved = new Map<string, string>()
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key, value) } })
    expect(loadRapidKeepAwake()).toBe(true)
    saveRapidKeepAwake(false)
    expect(loadRapidKeepAwake()).toBe(false)
    saveRapidKeepAwake(true)
    expect(loadRapidKeepAwake()).toBe(true)
  })

  it("stays on when the device refuses storage", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } })
    expect(() => saveRapidKeepAwake(false)).not.toThrow()
    expect(loadRapidKeepAwake()).toBe(true)
  })
})
