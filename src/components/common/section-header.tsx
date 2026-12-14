import type { ReactNode } from 'react'

/** `01 / Work` 형태의 모노 인덱스 + 제목 + 보조 설명 */
export function SectionHeader({
  index,
  label,
  title,
  description,
  action,
}: {
  index: string
  label: string
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
      <div className="max-w-2xl">
        <p className="flex items-center gap-3 font-mono text-xs tracking-widest uppercase">
          <span className="text-brand">{index}</span>
          <span className="bg-border h-px w-8" />
          <span className="text-muted-foreground">{label}</span>
        </p>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        {description && (
          <p className="text-muted-foreground mt-3 text-base leading-relaxed">{description}</p>
        )}
      </div>
      {action}
    </div>
  )
}

/** 모노 폰트 작은 칩 (태그·스택 표기) */
export function Chip({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'brand' }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] leading-5 ${
        tone === 'brand'
          ? 'bg-brand/10 text-brand-foreground ring-brand/25 ring-1'
          : 'bg-foreground/[0.04] text-muted-foreground ring-1 ring-foreground/[0.08]'
      }`}
    >
      {children}
    </span>
  )
}
