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

export type ResultStat = { label: string; value: string; unit?: string; note?: string }

export function ResultStats({ stats }: { stats: ResultStat[] }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-2.5 md:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="border-brand/30 bg-brand/10 rounded-xl border p-4">
          <p className="text-muted-foreground text-xs leading-snug">{s.label}</p>
          <p className="mt-2 text-2xl font-medium">
            {s.value}
            {s.unit && (
              <span className="text-muted-foreground ml-0.5 text-sm font-normal">{s.unit}</span>
            )}
          </p>
          {s.note && <p className="text-muted-foreground mt-1 text-xs">{s.note}</p>}
        </div>
      ))}
    </div>
  )
}
