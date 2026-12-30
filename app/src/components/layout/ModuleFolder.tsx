import { Folder } from 'lucide-react'

const tints = ['fill-res', 'fill-repl', 'fill-amber', 'fill-async', 'fill-bad', 'fill-accent-strong', 'fill-req']

export function ModuleFolder({ index, className = 'size-4' }: { index: number; className?: string }) {
  return <Folder aria-hidden="true" strokeWidth={1.5} className={`shrink-0 text-ink-2 ${tints[index % tints.length]} ${className}`} />
}
