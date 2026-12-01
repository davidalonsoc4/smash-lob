import { notFound } from "next/navigation"
import { PlayerCardScreen } from "@/components/personal/PlayerCardScreen"
import { validateUuid } from "@/lib/serverRequest"

// The page carries no data, so it is built once and prefetched: tapping a name changes screen at once. The data
// comes from /api/players/[userId]/card, which is where access is checked. One placeholder (nobody's id) is built
// with the app: without any, Next 16 serves every address of this route as not prefetchable.
export function generateStaticParams() {
  return [{ userId: "00000000-0000-4000-8000-000000000000" }]
}

export default async function PlayerCardPage({ params }: { params: Promise<{ userId: string }> }) {
  const userId = validateUuid((await params).userId)
  if (!userId) notFound()
  return <PlayerCardScreen userId={userId} />
}
