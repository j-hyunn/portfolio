export type ProjectDoc = {
  slug: string
  title: string
}

export type ProjectDocGroup = {
  title: string
  docs: ProjectDoc[]
}

export type ProjectEntry = {
  slug: string
  title: string
  subtitle?: string
  description: string
  /** 홈 카드에 노출되는 한 줄 요약 */
  summary: string
  period: string
  /**
   * 홈 카드 제목 오른쪽 상태.
   * 서비스는 접속 가능 여부(파랑 가능/회색 만료), 접속할 서비스가 없는 프로덕트는 배포 형태 문구를 넣는다.
   */
  status: { live: boolean } | { label: string }
  tags: string[]
  /** 상세 페이지 상단에 버튼으로 노출되는 외부 링크. 공개된 주소가 있을 때만 넣는다. */
  link?: { label: string; url: string }
  /** 그룹 없이 왼쪽 메뉴에 단독으로 노출되는 산출물 */
  docs: ProjectDoc[]
  /** 왼쪽 메뉴에서 아코디언으로 묶여 노출되는 산출물 그룹 */
  docGroups?: ProjectDocGroup[]
}

/** 왼쪽 메뉴에 노출되는 모든 산출물 (단독 + 그룹) */
export function allProjectDocs(project: ProjectEntry): ProjectDoc[] {
  return [...project.docs, ...(project.docGroups ?? []).flatMap((group) => group.docs)]
}

export const projects: ProjectEntry[] = [
  {
    slug: 'halfbaked',
    title: 'halfbaked',
    subtitle: '하프베이크',
    description:
      '한 줄 아이디어를 바로 문서로 쓰지 않고, 정해야 할 것부터 물어 PRD와 기능 명세로 만드는 AI 기획 에이전트. Claude Code, Codex 같은 AI 코딩 도구에 설치해 쓴다.',
    summary: '쓰기 전에 먼저 묻는 AI 기획 에이전트',
    period: '2026.12',
    status: { label: '설치형 · 오픈소스' },
    tags: ['Agent Skills', 'Claude Code', 'Codex', 'MIT'],
    link: { label: 'GitHub에서 보기', url: 'https://github.com/j-hyunn/halfbaked' },
    docs: [],
    docGroups: [
      {
        title: '기획서 샘플',
        docs: [
          { slug: 'prd', title: 'PRD' },
          { slug: 'features', title: '기능 명세' },
          { slug: 'decisions', title: '결정 로그' },
          { slug: 'questions', title: '열린 질문' },
        ],
      },
    ],
  },
  {
    slug: 'resumate',
    title: 'Resumate',
    subtitle: '레주메이트',
    description:
      '경력·프로젝트를 STAR로 한 번 정리해 두고, 지원하는 회사마다 공고 원문과 커리어 데이터를 근거로 인사이트·자기소개서를 쓰는 경력직 이직자용 커리어 관리 서비스. AI는 사용자 본인 키(BYOK)로 연결한다.',
    summary: 'JD 별 AI 맞춤 자기소개서 및 커리어 관리 서비스',
    period: '2026.10 ~ 2026.11',
    status: { live: false },
    tags: ['Next.js', 'Supabase', 'BYOK (GPT · Gemini · Claude)', 'Vercel'],
    docs: [
      { slug: 'prd', title: 'PRD' },
      { slug: 'trd', title: 'TRD' },
      { slug: 'ai-features', title: 'AI 기능 명세' },
      { slug: 'data-model', title: '데이터 모델' },
      { slug: 'dev-harness', title: '개발 하네스 에이전트 팀' },
    ],
  },
  {
    slug: 'replai',
    title: 'Replai',
    subtitle: '리플레이',
    description:
      '하나의 마스터 이력서로 회사별 제출용 이력서를 만들고, 그 이력서를 그대로 읽은 AI 면접관과 모의면접까지 이어서 진행하는 서비스.',
    summary: 'AI 맞춤 이력서 및 모의 면접 서비스',
    period: '2026.03 ~ 2026.08',
    status: { live: false },
    tags: ['Next.js', 'Google ADK', 'Supabase', 'Gemini'],
    docs: [
      { slug: 'prd', title: 'PRD' },
      { slug: 'trd', title: 'TRD' },
      { slug: 'ai-features', title: 'AI 기능 명세' },
      { slug: 'data-model', title: '데이터 모델' },
      { slug: 'dev-harness', title: '개발 하네스 에이전트 팀' },
    ],
  },
  {
    slug: 'playball',
    title: 'Playball',
    subtitle: '플레이볼',
    description:
      'KBO 티켓팅의 좌석 핫스팟 쏠림을, 온보딩 선호 기반 블록 추천 + 연석 자동배정으로 완화해 좌석 확보 성공률을 높이는 티켓팅 플랫폼.',
    summary: '개인 선호 기반 KBO 추천 좌석 티켓팅 플랫폼',
    period: '2026.01 – 2026.04',
    status: { live: false },
    tags: ['KT Cloud Tech UP', '14인 팀 프로젝트', 'MSA', 'AI 봇 방어'],
    docs: [
      { slug: 'prd', title: 'PRD' },
      { slug: 'brd', title: 'BRD' },
    ],
    docGroups: [
      {
        title: '기능 명세',
        docs: [
          { slug: 'auth', title: '로그인 · 회원가입' },
          { slug: 'onboarding', title: '온보딩' },
          { slug: 'match-detail', title: '구단 · 경기 상세페이지' },
          { slug: 'ticketing', title: '티켓 예매' },
          { slug: 'block-recommendation', title: '추천블럭 계산 가이드' },
          { slug: 'order-payment', title: '주문서 및 결제' },
          { slug: 'mypage', title: '마이페이지' },
        ],
      },
      {
        title: '운영 · 정책',
        docs: [
          { slug: 'access-policy', title: '회원 접근 정책' },
          { slug: 'queue-policy', title: '대기열 정책' },
          { slug: 'vqa-policy', title: 'VQA 정책' },
          { slug: 'recommendation-policy', title: '추천 정책' },
          { slug: 'cancellation-policy', title: '취소 · 환불 정책' },
          { slug: 'stadium-template', title: '경기장 템플릿' },
          { slug: 'business-metrics', title: '비즈니스 지표' },
          { slug: 'load-test', title: '부하테스트 시나리오' },
          { slug: 'staging-test-case', title: 'Staging Test Case' },
        ],
      },
      {
        title: '약관',
        docs: [
          { slug: 'terms', title: '이용 약관' },
          { slug: 'privacy', title: '개인정보 처리방침' },
        ],
      },
    ],
  },
]
