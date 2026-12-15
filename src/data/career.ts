import { paprikaProjects } from './paprika-projects'
import { techupProjects } from './techup-projects'
import { newlinkProjects } from './newlink-projects'

// 카드를 클릭하면 열리는 중첩 드로어의 상세 본문 한 덩어리
export type ProjectSection = {
  heading: string
  body?: string
  bullets?: string[]
  quote?: string
}

// 커리어 항목을 클릭하면 열리는 드로어에 카드로 나열되는 회사 프로젝트
export type CareerProject = {
  title: string
  // 상세 페이지 좌측 목차에 쓰는 짧은 이름. 비우면 title 을 쓴다.
  navLabel?: string
  period: string
  summary: string
  role?: string
  goal?: string
  // 카드 하단에 뱃지로 노출되는 핵심 성과 지표
  metrics?: string[]
  tags?: string[]
  // 중첩 드로어에서 보여줄 상세 내용
  sections?: ProjectSection[]
  // 상세 드로어 하단에 노출되는 외부 자료 링크
  links?: { label: string; url: string }[]
}

export type CareerEntry = {
  type: 'work' | 'education'
  company: string
  // 교육 과정처럼 포지션이 없는 항목은 비워 두면 노출되지 않는다.
  role?: string
  domain: string
  startDate: string
  endDate: string | null
  period: string
  duration: string
  description: string
  projects?: CareerProject[]
}

export const careerIntro =
  '사용자의 행동 데이터와 인터뷰를 기반으로 문제를 정의하고 제품으로 풀어온 PM입니다.'

export const career: CareerEntry[] = [
  {
    type: 'work',
    company: 'Nuvon Labs',
    role: 'Product Manager',
    domain: 'Wellness · 기획/디자인실',
    startDate: '2026-11',
    endDate: null,
    period: '2026.11 - 재직중',
    // 재직 중 항목은 화면에서 현재 날짜 기준으로 다시 계산한다 (src/lib/career.ts careerDuration)
    duration: '2개월',
    description:
      '비접촉 헬스/웰니스 데이터 측정 기준 설계, 멀티유저 권한 모델 설계, LLM 기반 답변 및 규칙 기반 로직 설계',
  },
  {
    type: 'education',
    company: '[Tech Up] Product Management 1기',
    domain: 'Bootcamp · KT Cloud',
    startDate: '2025-09',
    endDate: '2026-04',
    period: '2025.09 - 2026.04',
    duration: '7개월',
    description: '',
    projects: techupProjects,
  },
  {
    type: 'work',
    company: 'Paprika Data Lab Inc.',
    role: 'Product Manager',
    domain: 'B2B SaaS · 프로덕트팀',
    startDate: '2023-11',
    endDate: '2025-09',
    period: '2023.11 - 2025.09',
    duration: '1년 11개월',
    description: '데이터 기반 기능 기획 및 디자인, 고객사 인터뷰 / 시장조사, 일정 관리',
    projects: paprikaProjects,
  },
  {
    type: 'work',
    company: 'Newlink',
    role: '서비스 기획 · Product Designer',
    domain: 'B2C Fintech · 서비스개발실',
    startDate: '2022-01',
    endDate: '2023-10',
    period: '2022.01 - 2023.10',
    duration: '1년 10개월',
    description: 'VoC 기반 문제 정의, UI/UX 개선 전략 수립, 디자인 시스템 구축',
    projects: newlinkProjects,
  },
  {
    type: 'work',
    company: 'Brave People',
    role: 'BX Designer',
    domain: 'B2C Commerce · 기획전략실',
    startDate: '2020-07',
    endDate: '2021-08',
    period: '2020.07 - 2021.08',
    duration: '1년 1개월',
    description: '사용자 피드백 기반 제품 포지셔닝, SNS 채널 및 이벤트 운영',
  },
]
