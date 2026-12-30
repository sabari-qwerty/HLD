import { Ban, Clock, HelpCircle, Scale, Wrench, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { Lesson } from '../../content/schema/lesson'
import { Citations } from './Citation'
import { InlineText } from './InlineText'
import { card, eyebrow } from './styles'

export function WhyWhenHowCard({ wwh }: { wwh: Lesson['wwh'] }) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className={`${card} @container`}>
      <h2 id={headingId} className="text-lg font-extrabold">
        Why / When / How
      </h2>

      <div className="mt-3 grid gap-3 @2xl:grid-cols-3">
        <Column title="Why" icon={HelpCircle} items={wwh.why} tone="bg-sky" />
        <Column title="When" icon={Clock} items={wwh.when} tone="bg-good" />
        <Column title="How" icon={Wrench} items={wwh.how} tone="bg-lavender" />
      </div>

      {(wwh.whenNot.length > 0 || wwh.tradeoffs.length > 0) && (
        <div className="mt-3 grid gap-3 @lg:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
          {wwh.whenNot.length > 0 && <Column title="When NOT to" icon={Ban} items={wwh.whenNot} tone="bg-warn" />}
          {wwh.tradeoffs.length > 0 && <Column title="Trade-offs" icon={Scale} items={wwh.tradeoffs} tone="bg-panel-2" />}
        </div>
      )}

      {wwh.facts.length > 0 && (
        <p className="mt-3 text-xs text-ink-2">
          Sources: <Citations ids={wwh.facts} />
        </p>
      )}
    </section>
  )
}

function Column({ title, icon: Icon, items, tone }: { title: string; icon: LucideIcon; items: string[]; tone: string }) {
  return (
    <div className={`min-w-0 rounded-pill border border-border p-3 ${tone}`}>
      <h3 className={`${eyebrow} flex items-center gap-1.5 text-ink!`}>
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        {title}
      </h3>
      <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 text-xs leading-5 wrap-break-word">
        {items.map((item, i) => (
          <li key={i}>
            <InlineText>{item}</InlineText>
          </li>
        ))}
      </ul>
    </div>
  )
}
