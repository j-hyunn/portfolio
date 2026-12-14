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
    <section
      id={id}
      data-toc={eyebrow}
      className="border-border mt-14 scroll-mt-32 border-t pt-10 lg:scroll-mt-20"
    >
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

export type MvpMetric = {
  label: string
  value?: string
  unit?: string
  note?: string
  why?: string
  target?: string
  met?: boolean
}
export type MvpValidation = { nps?: string; quotes?: string[] }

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
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
        {m.met !== undefined && (
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium ${
              m.met ? 'bg-brand text-brand-ink' : 'bg-secondary text-muted-foreground'
            }`}
          >
            {m.met ? '목표 달성' : '목표 미달'}
          </span>
        )}
      </div>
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
      {(m.target || m.note) && (
        <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
          {m.target && <span className="text-foreground font-medium">목표 {m.target}</span>}
          {m.target && m.note && ' · '}
          {m.note}
        </p>
      )}
    </div>
  )
}

export function SuccessMetrics({ metrics }: { metrics: MvpMetric[] }) {
  return (
    <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
      {metrics.map((m) => (
        <div key={m.label} className="bg-secondary rounded-xl p-4">
          <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
          <p className="mt-2 text-2xl font-medium">
            <span className="text-muted-foreground mr-1.5 text-sm font-normal">목표</span>
            {m.target}
          </p>
          {m.why && (
            <p className="text-muted-foreground mt-2 text-xs leading-relaxed">
              <span className="text-brand">›</span> {m.why}
            </p>
          )}
        </div>
      ))}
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
      <h3 className="mt-8 font-medium">성공 지표 결과</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {usage.map((m) => (
          <MetricTile key={m.label} m={m} />
        ))}
      </div>

      <h3 className="mt-8 font-medium">사용자 검증 · 인터뷰 · NPS</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <MetricTile m={{ label: 'NPS', value: validation.nps, unit: '/ 10' }} />
        {validation.quotes?.map((q) => (
          <figure
            key={q}
            className="border-border flex flex-col justify-center rounded-xl border px-5 py-4"
          >
            <p className="text-muted-foreground text-xs">정성 인터뷰</p>
            <blockquote className="mt-2 text-sm leading-relaxed">“{q}”</blockquote>
          </figure>
        ))}
      </div>
    </div>
  )
}

export type RetroItem = { title: string; body: string }

export function Retrospective({
  keep,
  problem,
  insights,
}: {
  keep: RetroItem[]
  problem: RetroItem[]
  insights: RetroItem[]
}) {
  const column = (label: string, items: RetroItem[], accent: boolean) => (
    <div className="border-border rounded-xl border p-5">
      <p
        className={`text-xs font-medium tracking-wide ${accent ? 'text-brand' : 'text-muted-foreground'}`}
      >
        {label}
      </p>
      <ul className="mt-3">
        {items.map((it) => (
          <li
            key={it.title}
            className="border-border border-t py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <p className="text-sm font-medium">{it.title}</p>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{it.body}</p>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <div>
      <h3 className="mt-8 font-medium">회고</h3>
      <div className="mt-3 grid gap-2.5 md:grid-cols-2">
        {column('잘된 점', keep, true)}
        {column('아쉬운 점', problem, false)}
      </div>

      <h3 className="mt-8 font-medium">인사이트</h3>
      <div className="mt-3 space-y-2.5">
        {insights.map((it, i) => (
          <div
            key={it.title}
            className="bg-brand/10 ring-brand/25 grid grid-cols-[36px_1fr] rounded-xl px-5 py-4 ring-1"
          >
            <span className="text-brand text-sm font-medium">
              {String(i + 1).padStart(2, '0')}
            </span>
            <div>
              <p className="font-medium">{it.title}</p>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{it.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
