import type { ReactNode } from 'react'

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2.5 text-xs font-medium tracking-wider text-brand uppercase">
      <span className="h-px w-5 bg-brand" />
      {children}
    </p>
  )
}

export function CaseSection({
  id,
  eyebrow,
  title,
  lead,
  children,
}: {
  id: string
  eyebrow: string
  title: string
  lead?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="border-border mt-14 border-t pt-10">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 text-2xl font-bold tracking-tight">{title}</h2>
      {lead && <p className="text-muted-foreground mt-2 max-w-2xl">{lead}</p>}
      {children}
    </section>
  )
}

export function Arrow({ tone = 'muted' }: { tone?: 'muted' | 'accent' }) {
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 text-sm ${tone === 'accent' ? 'text-brand' : 'text-muted-foreground/50'}`}
    >
      →
    </span>
  )
}

export function MetaRows({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="border-border mt-8 space-y-4 border-t pt-6">
      {rows.map((row) => (
        <div key={row.label} className="grid gap-y-1 sm:grid-cols-[92px_1fr] sm:gap-x-6">
          <dt className="text-muted-foreground text-xs tracking-wide">{row.label}</dt>
          <dd className="text-muted-foreground text-sm">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export type MvpMetric = { label: string; value?: string; unit?: string; note?: string }
export type MvpValidation = { interviews?: string; nps?: string; quotes?: string[] }

function Pending() {
  return (
    <span className="bg-secondary text-muted-foreground inline-block rounded-md px-2 py-0.5 text-xs font-normal">
      집계 중
    </span>
  )
}

function MetricTile({ m }: { m: MvpMetric }) {
  return (
    <div className="border-brand/30 bg-brand/10 rounded-xl border p-4">
      <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
      <p className="mt-2 text-2xl font-medium">
        {m.value ? (
          <>
            {m.value}
            {m.unit && (
              <span className="text-muted-foreground ml-0.5 text-sm font-normal">{m.unit}</span>
            )}
          </>
        ) : (
          <Pending />
        )}
      </p>
      {m.note && <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">{m.note}</p>}
    </div>
  )
}

export function MvpResults({
  usage,
  validation,
}: {
  usage: MvpMetric[]
  validation: MvpValidation
}) {
  return (
    <div>
      <h3 className="mt-8 font-medium">사용 지표</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {usage.map((m) => (
          <MetricTile key={m.label} m={m} />
        ))}
      </div>

      <h3 className="mt-8 font-medium">사용자 검증 · 인터뷰 · NPS</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <MetricTile m={{ label: '사용자 인터뷰', value: validation.interviews, unit: '명' }} />
        <MetricTile m={{ label: 'NPS', value: validation.nps }} />
      </div>
      {validation.quotes && validation.quotes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {validation.quotes.map((q) => (
            <li
              key={q}
              className="border-border text-muted-foreground flex gap-2 rounded-xl border px-4 py-3 text-sm leading-relaxed"
            >
              <span className="text-brand">“</span>
              <span>{q}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
