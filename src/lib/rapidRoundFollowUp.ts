export type RapidRoundFollowUp = { round: number; mode: "save" | "generate" | "finish" }

type Match = { round: number; scoreA: number | null; scoreB: number | null }

/** What the organiser still has to do about the last round that ended, if anything. */
export function getRapidRoundFollowUp(input: { phase: string; phaseRound: number; rounds: number; generatedRounds: number; dynamic: boolean; matches: readonly Match[] }): RapidRoundFollowUp | null {
  const { phase, phaseRound, rounds, generatedRounds, dynamic, matches } = input
  const round = phase === "ended" ? rounds : phase === "transition" || phase === "waiting" || (phase === "playing" && !dynamic) ? phaseRound - 1 : 0
  if (round < 1 || round > generatedRounds) return null
  const pending = (match: Match) => match.scoreA === null || match.scoreB === null
  const missing = matches.some((match) => match.round === round && pending(match))
  if (dynamic && round < rounds && generatedRounds === round) return { round, mode: "generate" }
  // Finishing needs every result: earlier gaps are completed from the rounds screen first.
  if (phase === "ended" && !matches.some((match) => match.round !== round && pending(match))) return { round, mode: "finish" }
  return missing ? { round, mode: "save" } : null
}
