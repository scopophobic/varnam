import type { Metadata } from 'next'
import { connection } from 'next/server'
import SettlementGenerator from '@/components/SettlementGenerator'
import { newSettlementDraft } from '@/lib/settlement'

export const metadata: Metadata = {
  title: 'Payment settlement | Varnam',
  robots: { index: false, follow: false },
}

export default async function SettlementPage() {
  await connection()
  return <SettlementGenerator initialDraft={newSettlementDraft()} />
}
