import { AppLayout } from '@/components/layout/AppLayout'
import { Glossary } from '@/components/ui'

export function GlossaryRoute() {
  return <AppLayout main={<div className="mx-auto max-w-3xl">{<Glossary />}</div>} />
}
