export const resumateHarnesses = [
  {
    name: '기획 하네스',
    agents: ['product-planner', 'ux-planner', 'ai-feature-designer', 'data-architect', 'spec-reviewer'],
    body: '사용자 결정 → 기획 문서(PRD · AI 기능 명세 · 데이터 모델 등) 개정 → 사이클별 리뷰 → 백엔드·UI 후속 목록.',
  },
  {
    name: 'UI 하네스',
    agents: ['ui-designer', 'frontend-engineer', 'ui-qa'],
    body: '기획 문서를 디자인 시스템과 실제 화면으로 옮기고, 화면별 진행 현황을 추적한다. 기획 공백은 "기획 확인 필요"로 넘긴다.',
  },
  {
    name: '백엔드 하네스',
    agents: ['db-engineer', 'api-engineer', 'ai-pipeline-engineer', 'backend-qa'],
    body: '기획을 명세로 삼아 마이그레이션·RLS·RPC, Server Action·SSE, BYOK AI 파이프라인을 슬라이스 단위로 구현한다.',
  },
]

export const resumateHarnessStats = [
  { label: '에이전트', value: '12' },
  { label: 'Supabase 마이그레이션', value: '168' },
  { label: 'pgTAP 테스트 파일', value: '65' },
  { label: 'Vitest 테스트 파일', value: '159' },
]

function HarnessCard({
  harness,
  accent = false,
}: {
  harness: (typeof resumateHarnesses)[number]
  accent?: boolean
}) {
  return (
    <div
      className={`rounded-lg px-4 py-3.5 ${
        accent ? 'bg-brand/10 ring-1 ring-brand/25' : 'bg-violet-400/10'
      }`}
    >
      <p className={`text-sm font-medium ${accent ? 'text-brand-foreground' : 'text-violet-200'}`}>
        {harness.name}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {harness.agents.map((agent) => (
          <li
            key={agent}
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
              accent ? 'bg-brand/15 text-brand-foreground/80' : 'bg-violet-400/10 text-violet-300/90'
            }`}
          >
            {agent}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-2.5 text-xs leading-relaxed">{harness.body}</p>
    </div>
  )
}

export function ResumateDevHarness() {
  const [planning, ...builders] = resumateHarnesses

  return (
    <article>
      <p className="flex items-center gap-2.5 text-xs font-medium tracking-wider text-brand uppercase">
        <span className="h-px w-5 bg-brand" />
        산출물
      </p>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">개발 하네스 에이전트 팀</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
        기획·UI·백엔드를 각각의 Claude Code 에이전트 팀으로 나누고, 소유 범위를 겹치지 않게 했다.
        기획 하네스가 문서를 고치면, UI와 백엔드 하네스가 그 문서를 명세로 삼아 구현한다.
      </p>

      <div className="border-border mt-8 space-y-3 rounded-xl border p-5">
        <div className="mx-auto max-w-md">
          <HarnessCard harness={planning} accent />
        </div>

        <p className="text-muted-foreground text-center text-xs">↓ 기획 문서 · 후속 목록</p>

        <div className="grid gap-2 sm:grid-cols-2">
          {builders.map((harness) => (
            <HarnessCard key={harness.name} harness={harness} />
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {resumateHarnessStats.map((m) => (
          <div key={m.label} className="bg-secondary rounded-xl p-4">
            <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
            <p className="mt-2 text-2xl font-medium">{m.value}</p>
          </div>
        ))}
      </div>

      <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
        원격 Supabase는 운영 겸용 1개라 에이전트는 로컬 스택에만 쓰고, 원격 마이그레이션은 사용자가
        체크리스트를 보고 직접 실행한다. 배포 순서는 db push → main 병합(= Vercel 운영 배포)이다.
      </p>
    </article>
  )
}
