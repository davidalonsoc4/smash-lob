import { CompetitionsOverview } from "@/components/competitions/CompetitionsOverview"
import { TournamentListGate } from "@/components/tournament/TournamentGates"

export default function TournamentsPage() {
  return <TournamentListGate><CompetitionsOverview view="tournaments" /></TournamentListGate>
}
