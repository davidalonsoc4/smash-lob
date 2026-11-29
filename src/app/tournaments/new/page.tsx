import { RapidTournamentCreateForm } from "@/components/tournament/RapidTournamentPage"
import { TournamentCreationGate } from "@/components/tournament/TournamentGates"
export default async function NewTournamentPage({ searchParams }: { searchParams: Promise<{ sourceLeagueId?: string; sourceSeasonId?: string; sourceLeagueName?: string; duplicateOf?: string }> }) {
  const params = await searchParams
  if (params.duplicateOf) return <TournamentCreationGate><RapidTournamentCreateForm key={params.duplicateOf} duplicateOf={params.duplicateOf} /></TournamentCreationGate>
  const initialSource = params.sourceLeagueId && params.sourceSeasonId ? { leagueId: params.sourceLeagueId, seasonId: params.sourceSeasonId, leagueName: params.sourceLeagueName?.slice(0, 80) } : null
  return <TournamentCreationGate><RapidTournamentCreateForm key={initialSource?.seasonId ?? "independent"} initialSource={initialSource} /></TournamentCreationGate>
}
