import { PlayerProfileScreen } from "@/components/player/PlayerProfileScreen"

type PlayerPageProps = {
  params: Promise<{ id: string }>
}

// The page carries no data (the screen reads it in the browser), so it is built once and prefetched: tapping a name
// changes screen at once instead of waiting for the server. One placeholder is built with the app: without any,
// Next 16 serves every address of this route as not prefetchable.
export function generateStaticParams() {
  return [{ id: "_" }]
}

export default async function PlayerPage({ params }: PlayerPageProps) {
  const { id } = await params

  return <PlayerProfileScreen playerIdOrSlug={id} mode="public" />
}
