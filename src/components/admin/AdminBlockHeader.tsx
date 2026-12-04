
import { useAdminSearching } from "@/components/admin/AdminSearch"

/** Numbered heading that groups related admin sections (same look in league and season admin). */
export function AdminBlockHeader({
  id,
  number,
  title,
  description,
  danger = false,
}: {
  id: string
  number: number
  title: string
  description: string
  danger?: boolean
}) {
  if (useAdminSearching()) return null

  return (
    <div id={id} className="flex items-start gap-3 px-1 pt-3">
      <span aria-hidden="true" className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full type-caption font-black text-white ${danger ? "bg-red-600" : "bg-neutral-950"}`}>
        {number}
      </span>
      <div className="min-w-0">
        <p className={`type-caption font-black uppercase tracking-[0.2em] ${danger ? "text-red-500" : "text-neutral-600"}`}>
          {title}
        </p>
        <p className={`mt-1 text-xs font-semibold leading-5 ${danger ? "text-red-600" : "text-neutral-500"}`}>
          {description}
        </p>
      </div>
    </div>
  )
}
