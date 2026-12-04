"use client"

import { useEffect, useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import {
  addLinkedAccount,
  fetchLinkedAccounts,
  removeLinkedAccount,
  signOutCurrentAccount,
  switchLinkedAccount,
  type LinkedAccountView,
} from "@/lib/clientLinkedAccounts"

const imageProps = { referrerPolicy: "no-referrer" } as const

export function LinkedAccountsSection() {
  const { tx, t } = useI18n()
  const [accounts, setAccounts] = useState<LinkedAccountView[]>([])
  const [max, setMax] = useState(3)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchLinkedAccounts().then((result) => {
      if (cancelled || !result) return
      setAccounts(result.accounts)
      setMax(result.max)
    })
    return () => { cancelled = true }
  }, [])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    try { await action() } finally { setBusy(false) }
  }

  return (
    <div className="divide-y divide-neutral-100">
      {accounts.map((account) => (
        <div key={account.email} className="flex items-center gap-3 px-3 py-3">
          <button
            type="button"
            disabled={busy || account.active}
            onClick={() => account.slot !== null && void run(() => switchLinkedAccount(account.slot as number))}
            className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {account.image ? <img src={account.image} alt="" className="h-9 w-9 rounded-full object-cover" {...imageProps} /> : <span className="h-9 w-9 rounded-full bg-neutral-200" aria-hidden="true" />}
            <span className="min-w-0">
              <span className="block truncate text-sm font-black">{account.name}</span>
              <span className="block truncate text-xs font-semibold text-neutral-500">{account.email}</span>
            </span>
          </button>
          {account.active ? (
            <span className="rounded-full bg-neutral-950 px-2 py-0.5 type-caption font-black text-white">{tx("Activa")}</span>
          ) : (
            <button
              type="button"
              disabled={busy}
              aria-label={tx("Quitar cuenta de este dispositivo")}
              onClick={() => void run(async () => {
                if (await removeLinkedAccount(account.slot as number)) setAccounts((current) => current.filter((item) => item.email !== account.email))
              })}
              className="text-xs font-black text-red-700"
            >
              {tx("Quitar")}
            </button>
          )}
        </div>
      ))}
      {accounts.length > 0 && accounts.length < max ? (
        <button type="button" disabled={busy} onClick={() => void run(addLinkedAccount)} className="w-full px-3 py-3 text-left text-sm font-black transition active:bg-neutral-50">
          {tx("Añadir otra cuenta")}
        </button>
      ) : null}
      <button type="button" disabled={busy} onClick={() => void run(signOutCurrentAccount)} className="w-full px-3 py-3 text-left text-sm font-black text-red-700 transition active:bg-red-50">
        {t.auth.signOut}
      </button>
    </div>
  )
}
