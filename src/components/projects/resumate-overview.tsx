import type { ReactNode } from 'react'
import {
  Arrow,
  CaseSection as Section,
  MetaRows,
  MvpResults,
  type MvpMetric,
  type MvpValidation,
} from '@/components/projects/case-study'

function FlowBox({
  tone = 'muted',
  title,
  note,
}: {
  tone?: 'muted' | 'accent'
  title: string
  note: string
}) {
  const styles =
    tone === 'accent'
      ? 'bg-brand/10 text-brand-foreground ring-1 ring-brand/25'
      : 'bg-secondary text-muted-foreground'
  return (
    <div className={`flex-1 rounded-lg px-4 py-3 text-center ${styles}`}>
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-0.5 text-xs opacity-80">{note}</p>
    </div>
  )
}

function Feature({ title, body, why }: { title: string; body: string; why: string }) {
  return (
    <div className="border-border border-t py-3.5 first:border-t-0 first:pt-0">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
        {body} <span className="text-brand">{why}</span>
      </p>
    </div>
  )
}

const metaRows: { label: string; value: ReactNode }[] = [
  {
    label: 'Role',
    value: '서비스 기획 · 에이전트 하네스 설계 · 바이브 코딩 · 배포',
  },
  {
    label: 'Stack',
    value: (
      <div className="flex flex-wrap gap-1.5">
        {['Next.js 16', 'React 19', 'Supabase', 'Tailwind CSS 4', 'shadcn/ui', 'Tiptap', 'Vercel'].map(
          (s) => (
            <span key={s} className="bg-secondary rounded-md px-2 py-0.5 text-xs">
              {s}
            </span>
          ),
        )}
      </div>
    ),
  },
  {
    label: 'AI',
    value: 'OpenAI · Google Gen AI · Anthropic SDK — 사용자 본인 키(BYOK)로 1개 공급자 활성',
  },
  {
    label: 'Period',
    value: '2026.10 ~ 2026.11 · 약 4주, 커밋 306개 · PR 80개',
  },
  {
    label: 'Links',
    value: (
      <a
        href="https://github.com/j-hyunn/resumate"
        target="_blank"
        rel="noreferrer"
        className="border-border hover:border-brand/60 hover:text-brand inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors"
      >
        ↗ GitHub
      </a>
    ),
  },
]

const problems = [
  {
    id: 'PB-1',
    problem: '경력이 정리되어 있지 않다',
    detail: '경력이 여러 회사·프로젝트에 흩어져 있고, 성과 수치는 기억에 의존한다.',
    solution: '커리어 + AI 작성 대화',
  },
  {
    id: 'PB-2',
    problem: 'JD마다 어필 포인트를 찾기 어렵다',
    detail: '같은 경력이라도 JD에 따라 강조할 부분이 다르다.',
    solution: '인사이트',
  },
  {
    id: 'PB-3',
    problem: '서류 작성 반복 비용이 크다',
    detail: '지원처마다 다시 쓴다. 범용 AI는 없는 경험을 섞는다.',
    solution: '자소서 문항 답변 대화',
  },
  {
    id: 'PB-5',
    problem: '지원 건별 준비물과 진행 상황이 흩어진다',
    detail: 'JD, 자소서, 전형 단계가 뒤섞인다.',
    solution: '자기소개서 관리 + 지원 현황 보드',
  },
]

const principles = [
  {
    title: 'AI는 선택 확장',
    body: '커리어 정리와 지원 관리는 키 없이도 동작한다. AI가 없을 때도 쓸 이유가 있어야 키를 연결할 동기도 생긴다.',
  },
  {
    title: 'BYOK — 운영자 AI 비용 0',
    body: '사용자가 본인 키로 토큰 비용을 낸다. 대신 공급자 × 기능별 사용량 미터와 7가지 원인별 한도·오류 안내를 준다. 키는 봉투 암호화로 서버에만 보관한다.',
  },
  {
    title: 'Gemini 무료 키를 기본 경로로',
    body: '결제 등록 없이 발급돼 진입 장벽이 가장 낮다. 무료 등급은 입력이 서비스 개선에 쓰일 수 있어 연결할 때 따로 고지하고 별도 동의를 받는다.',
  },
  {
    title: '근거 기반 출력',
    body: 'AI는 사용자가 쓰지 않은 사실을 만들지 않고, 모든 출력은 커리어 데이터·공고 원문 문장으로 추적된다. 근거 검증은 공급자와 무관하게 서버에서 같은 규칙으로 한다.',
  },
]

const decisions = [
  {
    title: 'AI 모의 면접을 MVP에서 뺐다',
    body: '기능군 전체(화면 4개, AI 기능 4개, 면접 테이블 5개)를 "보류"로 남기지 않고 지웠다. 제품 축이 커리어 데이터 관리와 지원 프로젝트 두 개가 됐고, 지원 단계도 4개로 줄었다.',
    note: 'DB는 DESTRUCTIVE 표시한 drop 마이그레이션으로 정리하고, 원격 반영은 사용자가 직접 실행하는 규칙을 지켰다.',
  },
  {
    title: '경력기술서를 서비스에서 뺐다',
    body: '자기소개서 흐름을 재설계하면서 경력기술서 작성 기능을 없애고, 지원 건마다 자소서 문항 답변 하나에 집중했다.',
    note: '운영 DB에 옛 초안이 0행인 것을 확인하고 이관 없이 정리했다. 행이 있으면 멈추는 가드를 함께 뒀다.',
  },
  {
    title: '채용 공고의 AI 처리를 폐기했다',
    body: 'JD 요건 추출 AI를 없애고 공고 원문을 그대로 저장한다. 원문은 인사이트만 읽고, 자소서 대화는 인사이트와 커리어 데이터만 읽는다.',
    note: '근거 단위는 원문 문장 ID(Sn). 원문은 언제든 고칠 수 있고, 바뀌면 기존 인사이트에 "공고가 바뀌었어요"가 뜬다.',
  },
  {
    title: '서류 작성을 채팅형으로 바꿨다',
    body: '"포함 항목 설정 → 한 번에 생성 → 편집기"에서, 문항마다 AI와 대화하며 제안을 [반영]해 채우는 구조로 바꿨다.',
    note: '서류 정본은 대화 밖 한 행에 두고 대화에는 제안만 담는다. 대화를 지워도 본문은 남고, 키 없이도 직접 쓸 수 있다.',
  },
]

const harnesses = [
  {
    name: '기획 하네스',
    team: 'product-planner · ux-planner · ai-feature-designer · data-architect · spec-reviewer',
    body: '사용자 결정 → 네 문서(PRD · 유저 플로우 · AI 기능 · 데이터 모델) 개정 → 사이클별 리뷰 → 백엔드·UI 후속 목록.',
  },
  {
    name: 'UI 하네스',
    team: 'ui-designer · frontend-engineer · ui-qa',
    body: '기획 문서를 디자인 시스템과 실제 화면으로 옮기고, 화면별 진행 현황을 추적한다. 기획 공백은 "기획 확인 필요"로 넘긴다.',
  },
  {
    name: '백엔드 하네스',
    team: 'db-engineer · api-engineer · ai-pipeline-engineer · backend-qa',
    body: '기획을 명세로 삼아 마이그레이션·RLS·RPC, Server Action·SSE, BYOK AI 파이프라인을 슬라이스 단위로 구현한다.',
  },
]

const metrics = [
  { label: '커리어 정리 활성화율 (7일)', value: '45', unit: '%' },
  { label: '자기소개서 등록률 (7일)', value: '50', unit: '%' },
  { label: 'AI 연결률 (30일)', value: '30', unit: '%' },
  { label: '4주 재방문율', value: '30', unit: '%' },
]

const mvpUsage: MvpMetric[] = [
  { label: '재방문율', value: '34', unit: '%', note: '17 / 50명' },
  {
    label: 'AI 자기소개서 완주 비율',
    value: '24',
    unit: '%',
    note: '4 / 17명 · 자기소개서 작성 시작 → 완료',
  },
]

const mvpValidation: MvpValidation = {
  nps: '4.3',
  quotes: ['이력서나 포트폴리오에 대한 니즈를 충족하지 못했다.'],
}

export function ResumateOverview() {
  return (
    <div>
      {/* Hero */}
      <section>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
          ◆ Vibe Coding
        </span>

        <div className="mt-5 flex items-baseline gap-3">
          <h1 className="text-4xl font-bold tracking-tight">Resumate</h1>
          <span className="text-muted-foreground text-base">레주메이트</span>
        </div>

        <p className="mt-4 max-w-xl text-xl leading-relaxed font-medium">
          경력은 한 번 정리하고,{' '}
          <span className="bg-brand/15 text-brand-foreground">지원할 때마다 근거로 꺼내 쓰는</span>{' '}
          커리어 관리 서비스
        </p>

        <p className="text-muted-foreground mt-4 max-w-2xl leading-relaxed">
          경력직 이직자가 경력·교육·프로젝트를 STAR 구조로 정리해 두고, 지원하는 회사마다 공고
          원문과 커리어 데이터를 근거로 인사이트와 자기소개서를 만든다. 지원 건은 칸반 보드로
          관리한다. AI는 사용자가 본인 키(GPT · Gemini · Claude 중 1개)를 연결하면 열리는 선택
          확장이다.
        </p>

        <MetaRows rows={metaRows} />
      </section>

      {/* 01 문제 정의 */}
      <Section
        id="why"
        eyebrow="01 — 문제 정의"
        title="경력은 흩어져 있고, 지원은 매번 처음부터"
        lead="주 타겟은 재직 중에 퇴근 후·주말로 이직을 준비하는 3~15년 차 경력직이다. 지금은 노션·엑셀 메모와 범용 AI 챗봇에 이력을 붙여넣는 방식으로 버틴다."
      >
        <div className="mt-6 grid gap-2.5 md:grid-cols-2">
          {problems.map((p) => (
            <div key={p.id} className="border-border rounded-xl border p-5">
              <p className="text-xs font-medium text-brand">{p.id}</p>
              <p className="mt-1.5 font-medium">{p.problem}</p>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{p.detail}</p>
              <p className="text-muted-foreground mt-3 flex gap-1.5 text-xs">
                <span className="shrink-0 text-brand">→</span>
                <span>{p.solution}</span>
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* 02 핵심 기능 */}
      <Section
        id="what"
        eyebrow="02 — 핵심 기능"
        title="커리어 데이터 하나로 지원까지"
        lead="왼쪽 메뉴는 커리어 / 자기소개서 관리 / 지원 현황 세 개다. 커리어에 쌓은 데이터가 자기소개서의 근거가 된다."
      >
        <div className="border-border mt-6 rounded-xl border p-5">
          <div className="flex flex-wrap items-stretch gap-2">
            <FlowBox tone="accent" title="커리어" note="STAR로 한 번 정리" />
            <div className="flex items-center">
              <Arrow tone="accent" />
            </div>
            <FlowBox tone="accent" title="공고 원문 → 인사이트" note="강점·보완점 파악" />
            <div className="flex items-center">
              <Arrow tone="accent" />
            </div>
            <FlowBox tone="accent" title="자소서 문항 대화" note="근거 연결된 제안" />
            <div className="flex items-center">
              <Arrow tone="accent" />
            </div>
            <FlowBox title="지원 현황" note="전형 단계 칸반" />
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="border-border rounded-xl border p-5">
            <p className="font-medium">◫ 커리어</p>
            <p className="text-muted-foreground mt-1 mb-4 text-xs">키 없이도 동작 — 경력을 재사용 가능한 데이터로</p>
            <Feature
              title="시작 연도별 2단 화면"
              body="경력·교육·독립 프로젝트를 시작 연도별 목록으로 놓고, 고른 항목의 상세를 오른쪽에 보여 준다."
              why="흩어진 경력을 한 화면에."
            />
            <Feature
              title="프로젝트마다 STAR 1개"
              body="상황 / 역할 / 행동 / 결과·성과 / 배운 점. 독립 프로젝트는 내용과 마크다운 산출물로 쓴다."
              why="정량 성과는 따로 받지 않고 결과·성과에 서술."
            />
            <Feature
              title="Resumate AI 작성 대화"
              body="대화로 STAR를 채운다. AI는 사용자가 말한 내용만 정리하고, 사용자가 확인해야 반영된다."
              why="빈 항목은 꼬리 질문으로 구체화."
            />
          </div>

          <div className="border-border rounded-xl border p-5">
            <p className="font-medium">◑ 자기소개서 관리 · 지원 현황</p>
            <p className="text-muted-foreground mt-1 mb-4 text-xs">지원 건마다 — 공고부터 서류, 전형까지</p>
            <Feature
              title="2단계 추가 모달"
              body="공고 URL을 넣으면 서버가 원문을 가져오고, 실패하면 직접 붙여넣는다. 기업명·포지션·마감일은 직접 입력."
              why="공고는 AI 가공 없이 원문 그대로."
            />
            <Feature
              title="인사이트 + 문항별 작성 대화"
              body="AI가 연결돼 있으면 인사이트가 자동으로 시작되고, 문항(최대 5개)마다 제목·내용을 대화로 채운다."
              why="제안 → [반영] → 저장하기."
            />
            <Feature
              title="지원 현황 칸반"
              body="지원 전 / 서류 / 과제 / 종료 4개 열. 종료로 옮기면 결과를 고른다."
              why="전형 단계는 여기서만 바꾼다."
            />
          </div>
        </div>
      </Section>

      {/* 03 설계 원칙 */}
      <Section
        id="principles"
        eyebrow="03 — 설계 원칙"
        title="AI는 선택, 근거는 필수"
        lead="AI를 붙이되, 서비스의 가치와 비용 구조가 AI에 묶이지 않게 설계했다."
      >
        <div className="mt-6 grid gap-2.5 md:grid-cols-2">
          {principles.map((p) => (
            <div key={p.title} className="bg-secondary rounded-xl p-5">
              <p className="font-medium">{p.title}</p>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{p.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* 04 핵심 의사결정 */}
      <Section
        id="decisions"
        eyebrow="04 — 핵심 의사결정"
        title="더하기보다 덜어낸 결정들"
        lead="기획 문서를 결정 사이클 단위로 개정하며, 범위를 줄이는 결정을 미루지 않았다."
      >
        <div className="mt-6 space-y-2.5">
          {decisions.map((d, i) => (
            <div
              key={d.title}
              className="border-border grid grid-cols-[36px_1fr] rounded-xl border px-5 py-4"
            >
              <span className="text-sm font-medium text-brand">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <p className="font-medium">{d.title}</p>
                <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{d.body}</p>
                <p className="text-muted-foreground mt-2 flex gap-1.5 text-xs leading-relaxed">
                  <span className="shrink-0 text-brand">›</span>
                  <span>{d.note}</span>
                </p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 05 개발 방식 */}
      <Section
        id="harness"
        eyebrow="05 — 개발 방식"
        title="세 개의 에이전트 하네스"
        lead="기획·UI·백엔드를 각각의 Claude Code 에이전트 팀으로 나누고, 소유 범위를 겹치지 않게 했다."
      >
        <div className="mt-6 space-y-2.5">
          {harnesses.map((h) => (
            <div key={h.name} className="border-border rounded-xl border p-5">
              <p className="font-medium">{h.name}</p>
              <p className="text-muted-foreground mt-1 font-mono text-xs">{h.team}</p>
              <p className="text-muted-foreground mt-2.5 text-sm leading-relaxed">{h.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {[
            { label: '에이전트', value: '12' },
            { label: 'Supabase 마이그레이션', value: '168' },
            { label: 'pgTAP 테스트 파일', value: '65' },
            { label: 'Vitest 테스트 파일', value: '159' },
          ].map((m) => (
            <div key={m.label} className="bg-secondary rounded-xl p-4">
              <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
              <p className="mt-2 text-2xl font-medium">{m.value}</p>
            </div>
          ))}
        </div>

        <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
          원격 Supabase는 운영 겸용 1개라 에이전트는 로컬 스택에만 쓰고, 원격 마이그레이션은
          사용자가 체크리스트를 보고 직접 실행한다. 배포 순서는 db push → main 병합(= Vercel 운영
          배포)이다.
        </p>
      </Section>

      {/* 06 지표 */}
      <Section id="kpi" eyebrow="06 — 지표 · 검증 설계" title="목표와 측정 설계">
        <p className="bg-secondary text-muted-foreground mt-5 flex gap-2 rounded-lg px-4 py-3 text-sm">
          <span className="text-brand">◆</span>
          <span>
            아래는 달성 결과가 아니라 PRD에 <strong className="text-foreground font-medium">가정으로 둔 목표치</strong>다. 운영자 비용 KPI는 BYOK라 두지 않았고, AI 의존 지표는 키를 연결한 사용자를 모수로 한다.
          </span>
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label} className="bg-secondary rounded-xl p-4">
              <p className="text-muted-foreground text-xs leading-snug">{m.label}</p>
              <p className="mt-2 text-2xl font-medium">
                {m.value}
                <span className="text-muted-foreground ml-0.5 text-sm font-normal">{m.unit}</span>
              </p>
            </div>
          ))}
        </div>

        <ul className="border-border text-muted-foreground mt-5 list-disc space-y-2 rounded-xl border p-5 pl-9 text-sm leading-relaxed">
          <li>
            <strong className="text-foreground font-medium">근거 없는 주장 비율</strong> — 내부 평가
            세트 기준 공급자별 2% 이하, AI 작성 대화는 0%.
          </li>
          <li>
            <strong className="text-foreground font-medium">키 연결 완료율</strong> — AI 연결을
            시작한 사용자 중 검증 성공까지 간 비율 70%.
          </li>
          <li>
            <strong className="text-foreground font-medium">AI 작성 대화 반영 전환율</strong> —
            시작한 대화 중 제안을 반영하고 저장까지 간 비율 60%.
          </li>
        </ul>
      </Section>

      {/* 07 성과 */}
      <Section
        id="results"
        eyebrow="07 — 성과"
        title="MVP 성과"
        lead="2026.10.23 ~ 11.20, 4주간 PR 79개 · 테스트 파일 159개로 만든 MVP의 사용 지표와 사용자 검증 결과다."
      >
        <MvpResults usage={mvpUsage} validation={mvpValidation} />
      </Section>
    </div>
  )
}
