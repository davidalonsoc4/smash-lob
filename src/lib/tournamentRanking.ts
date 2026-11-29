import { calculateMexicanoStandings, type MexicanoPlayer } from "./dynamicMexicano"
import { calculateFixedRapidStandings, fixedTeamsFromPlayers } from "./fixedRapidTournament"
import { calculateRapidStandings } from "./rapidTournament"

type RankingMatch = { round: number; court: number; teamA: readonly string[]; teamB: readonly string[]; teamAIds: [string, string]; teamBIds: [string, string]; scoreA: number | null; scoreB: number | null }

export type RankingRow = { id: string; position: number; names: string[]; playerIds: readonly string[]; wins: number; draws: number; losses: number; pointsFor: number; pointsAgainst: number; score: number }
export type RankingRests = { done: number; now: boolean; pending: number }

/** One row per player, or per fixed pair, ordered by the rules of each format. */
export function buildRankingRows({ players, matches, dynamic, fixed }: { players: ReadonlyArray<MexicanoPlayer & { pairNumber?: number | null }>; matches: readonly RankingMatch[]; dynamic: boolean; fixed: boolean }): RankingRow[] {
  const names = new Map(players.map((player) => [player.id, player.name]))
  const row = (item: { position: number; wins: number; draws: number; losses: number; pointsFor: number; pointsAgainst: number }, playerIds: readonly string[], score: number): RankingRow => ({
    id: playerIds.join("|"), position: item.position, names: playerIds.map((id) => names.get(id) ?? ""), playerIds,
    wins: item.wins, draws: item.draws, losses: item.losses, pointsFor: item.pointsFor, pointsAgainst: item.pointsAgainst, score,
  })
  if (fixed) return calculateFixedRapidStandings(fixedTeamsFromPlayers(players), matches, dynamic ? "dynamic_mexicano" : "balanced_americana").map((item) => row(item, item.playerIds, dynamic ? item.rating : item.averagePercent))
  const records = calculateMexicanoStandings(players, matches)
  if (dynamic) return records.map((item) => row(item, [item.id], item.rating))
  // Americana orders by average percentage; draws and losses come from the same results.
  const byName = new Map(records.map((item) => [item.name, item]))
  return calculateRapidStandings(players.map((player) => player.name), matches).map((item) => {
    const record = byName.get(item.player)!
    return row({ ...record, position: item.position }, [record.id], item.averagePercent)
  })
}

/**
 * Splits each player's rests by whether the ranking already reflects them. The open
 * round is the first one still missing results: whoever sits it out will not score.
 */
export function getRankingRests(rounds: ReadonlyArray<{ round: number; restingIds: readonly string[]; scored: boolean }>, inProgress: boolean) {
  const open = rounds.find((round) => !round.scored)?.round
  return {
    openRound: inProgress ? open : undefined,
    of(playerId: string): RankingRests {
      const resting = rounds.filter((round) => round.restingIds.includes(playerId)).map((round) => round.round)
      const done = resting.filter((round) => open === undefined || round < open).length
      const now = inProgress && open !== undefined && resting.includes(open)
      return { done, now, pending: resting.length - done - Number(now) }
    },
  }
}
