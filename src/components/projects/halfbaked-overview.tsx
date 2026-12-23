import { useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Arrow, CaseSection as Section, MetaRows } from '@/components/projects/case-study'
import { ProjectLink } from '@/components/projects/project-link'

const INSTALL_COMMAND = 'npx skills add j-hyunn/halfbaked'

const metaRows: { label: string; value: ReactNode }[] = [
  { label: '형태', value: '설치형 에이전트 스킬 · 오픈소스 (MIT)' },
  {
    label: '사용 환경',
    value: (
      <div className="flex flex-wrap gap-1.5">
        {['Claude Code', 'Codex', 'Agent Skills 지원 도구'].map((s) => (
          <span key={s} className="bg-secondary rounded-md px-2 py-0.5 text-xs">
            {s}
          </span>
        ))}
      </div>
    ),
  },
  { label: '버전', value: '0.3.1 · 2026.12' },
]

type Turn = { who: 'user' | 'baker'; text: string; options?: string[] }

const dialogue: Turn[] = [
  { who: 'user', text: '/halfbaked 회의 내용을 AI로 요약하는 기능을 넣고 싶어' },
  {
    who: 'baker',
    text: '요약을 정하기 전에 하나만 여쭤볼게요. 최근에 회의 내용이 정리되지 않아서 문제가 된 적이 있나요?',
  },
  {
    who: 'user',
    text: '지난주에 배포 공지를 아무도 안 보냈어요. 회의에서 하기로 했는데 서로 상대가 하는 줄 알았어요.',
  },
  {
    who: 'baker',
    text: '그럼 풀 문제는 요약이 없는 게 아니라, 담당자 없이 끝난 일이네요. 그런데 AI가 “한번 볼게요” 같은 말을 약속으로 적으면 본인도 모르는 할 일이 생겨요. 할 일을 어떻게 확정할까요?',
    options: [
      'A. AI가 후보를 뽑고, 담당자가 수락한 것만 등록한다 (추천: 본인이 모르는 할 일이 생기지 않음)',
      'B. 회의 주최자가 한 번에 확인한다. 빠르지만 주최자의 기억이 틀리면 그대로 등록된다',
      'C. AI 없이 회의 끝에 함께 적는다. 확실하지만 매번 시간을 따로 써야 한다',
    ],
  },
  { who: 'user', text: 'A' },
  {
    who: 'baker',
    text: '배포 공지처럼 아무도 맡겠다고 하지 않은 일은요? AI가 맡을 사람을 짐작하는 대신 “담당자 없음”으로 보여 줄까요?',
  },
  { who: 'user', text: '좋아요' },
]

const agents = [
  {
    name: 'Baker',
    role: '진행',
    body: '사용자와 대화하는 유일한 에이전트. 질문을 고르고, 결정을 기록하고, 문서를 쓴다.',
  },
  {
    name: 'Pantry',
    role: '조사',
    body: '기획에 필요한 외부 사실을 찾아 출처와 신뢰도를 붙여 돌려준다.',
  },
  {
    name: 'Cutter',
    role: '대안',
    body: '뚜렷하게 다른 방향 2~3개를 각각 끝까지 풀어 비교할 수 있게 한다.',
  },
  {
    name: 'Oven',
    role: '상세',
    body: '확정된 요구사항을 기능과 스펙으로 옮기고, 잘못될 수 있는 상황까지 적는다.',
  },
  {
    name: 'Toothpick',
    role: '검토',
    body: '대화를 보지 않은 상태에서 문서만 읽고, 빠진 상황과 모순을 찾는다.',
  },
]

const teamwork = [
  {
    title: '독립된 일은 동시에 한다',
    body: '조사, 대안 비교, 서로 다른 기능의 상세 작성은 여러 에이전트가 함께 진행한다. 저장하기 전에 결과끼리 용어와 규칙이 맞는지 대조한다.',
    note: '더 빠른 대신 토큰을 더 쓴다. 가볍게 쓰려면 Baker만 따로 부른다.',
  },
  {
    title: '검토는 대화를 못 본 쪽이 한다',
    body: '기획을 함께 쓴 AI는 적히지 않은 의도까지 읽어 버린다. 그래서 Toothpick은 대화 내용을 모르는 별도 에이전트로 실행한다.',
    note: '별도 에이전트를 못 쓰는 도구에서는 새 대화에 붙여 넣을 검토 요청문을 만들어 준다.',
  },
]

const principles = [
  {
    title: '해결책보다 문제를 먼저 묻는다',
    body: '기능을 들고 오면 그 뒤에 있는 문제부터 확인한다.',
  },
  {
    title: '질문은 한 번에 1~3개만 한다',
    body: '선택지와 추천을 함께 준다. 답이 기획을 바꾸지 않는 질문은 하지 않는다.',
  },
  {
    title: '결정은 사용자가 한다',
    body: 'AI의 추천은 사용자가 확인하기 전까지 가정으로 남고, 문서에는 TBD로 표시된다.',
  },
  {
    title: '민감한 주제는 추측으로 정하지 않는다',
    body: '개인정보, 건강, 결제, 안전, 법은 반드시 묻고, 답이 없으면 비워 둔다.',
  },
]

const aiChecks = [
  {
    q: '적합성',
    d: 'AI가 꼭 필요한가',
    a: '약속은 매번 다른 말로 나와 AI로 찾는다. 마감 알림은 날짜만 있으면 되니 쓰지 않는다.',
  },
  {
    q: '구성',
    d: '무엇에 기대는가',
    a: '말한 사람이 구분된 회의 기록, 참석자의 동의, 후보를 확인하는 담당자.',
  },
  {
    q: '실패',
    d: '어떻게 틀리고, 무엇이 가장 해로운가',
    a: '가볍게 한 말을 약속으로 적는다. 본인이 모르는 할 일이 생긴다.',
  },
  {
    q: '경험',
    d: '틀렸을 때 무엇을 보고 어떻게 고치는가',
    a: '근거가 된 발언을 함께 보고, 수락하거나 고치거나 거절한다.',
  },
  {
    q: '근거',
    d: '결과가 좋은지 어떻게 아는가',
    a: '지난 회의에서 참석자가 직접 고른 할 일과 비교해, 빠뜨린 것과 잘못 넣은 것을 센다.',
  },
  {
    q: '운영',
    d: '출시 뒤 누가 품질을 지켜보는가',
    a: '아직 정하지 않았다. 점검할 사람과 주기를 열린 질문으로 남긴다.',
  },
]

const samples = [
  { slug: 'prd', title: 'PRD', body: '문제, 해결 방향, 성공 지표' },
  { slug: 'features', title: '기능 명세', body: '요구사항 1개와 기능 2개' },
  { slug: 'decisions', title: '결정 로그', body: '결정 13건과 버린 선택지' },
  { slug: 'questions', title: '열린 질문', body: '정하지 않은 4건과 추천' },
]

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // 클립보드 권한이 없으면 사용자가 직접 선택해 복사한다.
    }
  }
  return (
    <div className="border-border bg-card mt-3 flex items-center justify-between gap-3 rounded-xl border py-2 pr-2 pl-4">
      <code className="min-w-0 overflow-x-auto font-mono text-sm whitespace-nowrap">{command}</code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? '복사됨' : '설치 명령어 복사'}
        className="text-muted-foreground hover:text-foreground hover:bg-foreground/5 shrink-0 rounded-md p-2 transition-colors"
      >
        {copied ? <Check className="text-brand size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  )
}

function DialogueTurn({ turn }: { turn: Turn }) {
  const isUser = turn.who === 'user'
  return (
    <li className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <span className="text-muted-foreground mb-1 text-xs">{isUser ? '사용자' : 'Baker'}</span>
      <div
        className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
          isUser ? 'bg-secondary' : 'bg-brand/10 ring-brand/25 ring-1'
        }`}
      >
        <p>{turn.text}</p>
        {turn.options && (
          <ul className="mt-2 space-y-1.5">
            {turn.options.map((option) => (
              <li key={option}>{option}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

export function HalfbakedOverview() {
  return (
    <div>
      {/* Hero */}
      <section>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
          ◆ Open Source Agent
        </span>

        <div className="mt-5 flex items-baseline gap-3">
          <h1 className="text-4xl font-bold tracking-tight">halfbaked</h1>
          <span className="text-muted-foreground text-base">하프베이크</span>
        </div>

        <p className="mt-4 max-w-xl text-xl leading-relaxed font-medium">
          쓰기 전에 <span className="bg-brand/15 text-brand-foreground">먼저 묻는</span> AI 기획
          에이전트
        </p>

        <p className="text-muted-foreground mt-4 max-w-2xl leading-relaxed">
          한 줄 아이디어를 바로 문서로 쓰지 않는다. 정해야 할 것을 찾아 중요한 질문만 하고,
          사용자가 정한 것만 PRD와 기능 명세로 옮긴다. 접속하는 서비스가 아니라 AI 코딩 도구에
          설치해 쓰는 에이전트다.
        </p>

        <ProjectLink slug="halfbaked" />
        <MetaRows rows={metaRows} />
      </section>

      {/* 01 대화 예시 */}
      <Section
        id="dialogue"
        eyebrow="01 — 대화 예시"
        title="‘회의 요약’이 ‘할 일 확인’이 되기까지"
        lead="기능을 말하면 그 뒤의 문제부터 묻는다. AI가 틀렸을 때 생길 일까지 짚고 나면, 만들 것이 달라진다."
      >
        <div className="border-border mt-6 rounded-xl border p-5">
          <ol className="space-y-4">
            {dialogue.map((turn) => (
              <DialogueTurn key={turn.text} turn={turn} />
            ))}
          </ol>
        </div>
        <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
          사용 흐름을 보여 주려고 구성한 예시 대화다. 실제 사용자의 대화 기록이 아니다.
        </p>
      </Section>

      {/* 02 만든 이유 */}
      <Section
        id="why"
        eyebrow="02 — 만든 이유"
        title="AI는 정하지 않은 것까지 써 버린다"
        lead="AI에게 한 줄 아이디어를 주면 PRD가 바로 나온다. 하지만 그 빈칸은 아무도 내린 적 없는 결정으로 채워져 있다."
      >
        <div className="border-border mt-6 space-y-6 rounded-xl border p-5">
          <div>
            <p className="text-muted-foreground text-xs font-medium">바로 쓰는 AI</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="bg-secondary rounded-lg px-4 py-3">한 줄 아이디어</span>
              <Arrow />
              <span className="bg-secondary rounded-lg px-4 py-3">AI가 빈칸을 추측</span>
              <Arrow />
              <span className="bg-secondary rounded-lg px-4 py-3">완성돼 보이는 PRD</span>
            </div>
          </div>
          <div className="border-border border-t pt-6">
            <p className="text-brand text-xs font-medium">halfbaked</p>
            <div className="text-brand-foreground mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="bg-brand/10 ring-brand/25 rounded-lg px-4 py-3 ring-1">
                한 줄 아이디어
              </span>
              <Arrow tone="accent" />
              <span className="bg-brand/10 ring-brand/25 rounded-lg px-4 py-3 ring-1">
                중요한 것만 질문
              </span>
              <Arrow tone="accent" />
              <span className="bg-brand/10 ring-brand/25 rounded-lg px-4 py-3 ring-1">
                정한 것 + 남은 질문
              </span>
            </div>
          </div>
        </div>

        <h3 className="mt-8 font-medium">일하는 원칙</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {principles.map((p) => (
            <div key={p.title} className="bg-secondary rounded-xl p-4">
              <p className="text-sm font-medium">{p.title}</p>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{p.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* 03 에이전트 팀 */}
      <Section
        id="team"
        eyebrow="03 — 에이전트 팀"
        title="말을 거는 건 Baker 하나"
        lead="Baker가 대화를 이끌고, 필요할 때만 나머지 넷을 부른다. 각 에이전트는 따로 불러 쓸 수도 있다."
      >
        <div className="border-border mt-6 rounded-xl border px-5">
          {agents.map((agent) => (
            <div
              key={agent.name}
              className="border-border grid gap-x-6 gap-y-1 border-t py-4 first:border-t-0 sm:grid-cols-[150px_1fr]"
            >
              <p className="flex items-baseline gap-2">
                <span className="font-medium">{agent.name}</span>
                <span className="text-brand text-xs">{agent.role}</span>
              </p>
              <p className="text-muted-foreground text-sm leading-relaxed">{agent.body}</p>
            </div>
          ))}
        </div>

        <h3 className="mt-8 font-medium">함께 일하는 방식</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {teamwork.map((t) => (
            <div key={t.title} className="border-border rounded-xl border p-5">
              <p className="font-medium">{t.title}</p>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{t.body}</p>
              <p className="text-muted-foreground mt-2 flex gap-1.5 text-xs leading-relaxed">
                <span className="text-brand shrink-0">›</span>
                <span>{t.note}</span>
              </p>
            </div>
          ))}
        </div>

        <h3 className="mt-8 font-medium">AI 기능을 기획할 때는 여섯 가지를 더 확인한다</h3>
        <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
          AI 기능은 같은 입력에도 결과가 달라지고, 일부는 틀린다. 그래서 틀렸을 때의 경험까지
          기획에 넣는다. 아래는 위 대화의 ‘할 일 확인’을 점검한 결과다.
        </p>
        <dl className="border-border mt-3 rounded-xl border px-5">
          {aiChecks.map((c) => (
            <div
              key={c.q}
              className="border-border grid gap-x-6 gap-y-1.5 border-t py-4 first:border-t-0 sm:grid-cols-[190px_1fr]"
            >
              <dt>
                <span className="block text-sm font-medium">{c.q}</span>
                <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
                  {c.d}
                </span>
              </dt>
              <dd className="text-sm leading-relaxed">{c.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* 04 결정 로그와 산출물 */}
      <Section
        id="outputs"
        eyebrow="04 — 결정 로그와 산출물"
        title="무엇을 버렸는지도 남긴다"
        lead="결과물은 프로젝트 폴더에 쌓이는 마크다운 파일이다. 결정마다 이유와 버린 선택지를 적고, 정하지 않은 것은 질문으로 남긴다."
      >
        <h3 className="mt-6 font-medium">위 대화에서 나온 결정</h3>
        <div className="border-border mt-3 rounded-xl border p-5">
          <p className="font-medium">
            <span className="text-brand mr-2 font-mono text-sm">D-002</span>
            담당자가 수락한 것만 할 일로 등록한다
          </p>
          <dl className="mt-3 space-y-2 text-sm leading-relaxed">
            {[
              { k: '이유', v: 'AI가 가볍게 한 말을 약속으로 적으면, 본인이 모르는 할 일이 생긴다' },
              {
                k: '버린 선택지',
                v: '주최자가 한 번에 확인하기(주최자의 기억이 틀리면 그대로 등록됨), AI 없이 회의 끝에 함께 적기(매번 시간을 따로 써야 함)',
              },
              { k: '영향', v: 'PRD, REQ-001, FEAT-002' },
            ].map((row) => (
              <div key={row.k} className="grid gap-x-4 sm:grid-cols-[92px_1fr]">
                <dt className="text-muted-foreground">{row.k}</dt>
                <dd>{row.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <h3 className="mt-8 font-medium">Toothpick이 찾은 빈틈</h3>
        <div className="mt-3 grid items-stretch gap-3 md:grid-cols-2">
          <div className="bg-secondary rounded-xl p-4">
            <p className="text-muted-foreground text-xs">검토에서 나온 지적</p>
            <p className="mt-1.5 text-sm leading-relaxed">
              담당자가 거절한 후보를 모두 “담당자 없음”으로 옮기면, AI가 잘못 뽑은 말이 쌓여 정말로 빠진 일을 가린다.
            </p>
          </div>
          <div className="bg-brand/10 ring-brand/25 rounded-xl p-4 ring-1">
            <p className="text-brand text-xs">추가된 결정 D-007</p>
            <p className="mt-1.5 text-sm leading-relaxed">
              거절할 때 ‘내 일이 아님’과 ‘정한 일이 아님’을 나누고, 뒤의 것은 목록에서 뺀다.
            </p>
          </div>
        </div>

        <h3 className="mt-8 font-medium">기획서 샘플 전체 보기</h3>
        <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
          같은 예시 아이디어를 halfbaked의 지침대로 기능 단계까지 진행한 결과다.
        </p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {samples.map((doc) => (
            <Link
              key={doc.slug}
              to={`/projects/halfbaked/${doc.slug}`}
              className="border-border hover:border-brand/40 flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors"
            >
              <span>
                <span className="block text-sm font-medium">{doc.title}</span>
                <span className="text-muted-foreground mt-0.5 block text-xs">{doc.body}</span>
              </span>
              <Arrow tone="accent" />
            </Link>
          ))}
        </div>
      </Section>

      {/* 05 설치 */}
      <Section
        id="install"
        eyebrow="05 — 설치"
        title="명령어 한 줄로 설치한다"
        lead="Node.js 22.20 이상이 필요하다."
      >
        <h3 className="mt-6 text-sm font-medium">1. 터미널에서 설치</h3>
        <CopyCommand command={INSTALL_COMMAND} />
        <h3 className="mt-6 text-sm font-medium">2. AI 코딩 도구에서 아이디어와 함께 부르기</h3>
        <div className="border-border mt-3 rounded-xl border px-5">
          {[
            { tool: 'Claude Code', use: '/halfbaked 동네 러닝 모임을 찾는 앱' },
            { tool: 'Codex', use: '$halfbaked 동네 러닝 모임을 찾는 앱' },
          ].map((row) => (
            <div
              key={row.tool}
              className="border-border grid gap-x-6 gap-y-1 border-t py-3 text-sm first:border-t-0 sm:grid-cols-[110px_1fr]"
            >
              <span className="text-muted-foreground">{row.tool}</span>
              <code className="font-mono">{row.use}</code>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
          이미 써 둔 기획서가 있으면 아이디어 대신 파일 경로를 넣는다. 원본은 고치지 않고, 빈틈과
          모순만 골라 묻는다.
        </p>
      </Section>
    </div>
  )
}
