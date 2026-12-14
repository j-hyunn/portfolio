import { useEffect, useState } from 'react'

export type TocSection = { id: string; num: string; label: string }

/** "01 — 문제 정의" → { num: '01', label: '문제 정의' } */
function parseEyebrow(text: string): { num: string; label: string } {
  const match = text.match(/^\s*([\d.]+?)\.?\s+[—–-]\s*(.+)$/)
  return match ? { num: match[1], label: match[2].trim() } : { num: '', label: text.trim() }
}

/** 이 지점(뷰포트 상단에서의 px)을 지난 마지막 섹션을 현재 섹션으로 본다. */
function activeLine() {
  return window.innerWidth >= 1024 ? 140 : 180
}

/**
 * 케이스 스터디 본문의 `[data-toc]` 섹션 목록과, 지금 읽고 있는 섹션, 페이지 읽기 진행률(0~1)을 돌려준다.
 * `key` 가 바뀌면(다른 프로젝트·문서로 이동) 섹션을 다시 찾는다.
 */
export function useSectionSpy(key: string) {
  const [sections, setSections] = useState<TocSection[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('main [data-toc]'))
    setSections(els.map((el) => ({ id: el.id, ...parseEyebrow(el.dataset.toc ?? '') })))

    let frame = 0
    const update = () => {
      frame = 0
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)

      const line = activeLine()
      let current: string | null = null
      for (const el of els) {
        if (el.getBoundingClientRect().top <= line) current = el.id
      }
      // 페이지 끝에 닿으면 짧은 마지막 섹션도 활성으로 표시한다.
      if (els.length && max > 0 && window.scrollY >= max - 2) current = els[els.length - 1].id
      setActiveId(current)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // 이미지·다이어그램 로드로 높이가 바뀌면 진행률을 다시 계산한다.
    const ro = new ResizeObserver(schedule)
    ro.observe(document.body)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      ro.disconnect()
    }
  }, [key])

  return { sections, activeId, progress }
}

export function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
