import { career, type CareerEntry } from '@/data/career'

/** 회사명에서 URL 슬러그를 만든다. 데이터에 별도 slug 필드를 두지 않기 위함. */
export function careerSlug(entry: CareerEntry) {
  return entry.company
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** 시작일 기준 최신순 */
export const sortedCareer = [...career].sort((a, b) => b.startDate.localeCompare(a.startDate))

export function findCareer(slug: string | undefined) {
  return sortedCareer.find((entry) => careerSlug(entry) === slug)
}

/** 회사 프로젝트 앵커 id. 상세 페이지 목차와 메인의 지표 카드가 같은 규칙을 쓴다. */
export function projectAnchor(index: number) {
  return `p-${index + 1}`
}

function ym(dateStr: string) {
  const [y, m] = dateStr.split('-').map(Number)
  return y * 12 + (m - 1)
}

/** 'work' 항목의 재직 개월 수 합계 (교육 과정 제외). 시작·종료월 모두 포함해 센다. */
export function totalWorkMonths() {
  const now = new Date()
  const nowYm = now.getFullYear() * 12 + now.getMonth()
  return career
    .filter((entry) => entry.type === 'work')
    .reduce((sum, entry) => {
      const end = entry.endDate ? ym(entry.endDate) : nowYm
      return sum + (end - ym(entry.startDate) + 1)
    }, 0)
}

/**
 * 화면에 보일 재직 기간. 종료된 항목은 데이터의 duration 을 그대로 쓰고,
 * 재직 중(endDate: null)인 항목만 시작·현재 달을 모두 포함해 다시 센다.
 */
export function careerDuration(entry: CareerEntry) {
  if (entry.endDate) return entry.duration
  const now = new Date()
  const months = now.getFullYear() * 12 + now.getMonth() - ym(entry.startDate) + 1
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [years > 0 ? `${years}년` : '', rest > 0 ? `${rest}개월` : ''].filter(Boolean).join(' ')
}
