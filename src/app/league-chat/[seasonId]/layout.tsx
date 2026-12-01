import { Suspense, type ReactNode } from "react"

// The screens below read their data in the browser, so the shell is built once and prefetched: tapping a link changes
// screen at once instead of waiting for the server. One placeholder is built with the app: without any, Next 16 serves
// every address of this route as not prefetchable.
export function generateStaticParams() {
  return [{ seasonId: "_" }]
}

export default function Layout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}>{children}</Suspense>
}
