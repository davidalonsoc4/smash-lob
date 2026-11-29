import { TournamentPeoplePanel } from "@/components/tournament/TournamentPeoplePanel"

export default async function TournamentPeoplePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <TournamentPeoplePanel tournamentId={id} />
}
