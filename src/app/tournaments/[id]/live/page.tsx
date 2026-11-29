import { redirect } from "next/navigation"

// "En vivo" is now part of Inicio; links saved before the change still work.
export default async function TournamentLivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/tournaments/${encodeURIComponent(id)}`)
}
