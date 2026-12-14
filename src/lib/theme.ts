import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

/** index.html 인라인 스크립트와 같은 키를 쓴다. */
const STORAGE_KEY = 'theme'

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function getTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/** 사용자가 고른 테마를 적용하고 저장한다. 이후로는 시스템 설정 변경을 따르지 않는다. */
export function setTheme(theme: Theme) {
  apply(theme)
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // 저장이 막힌 환경에서는 이번 방문에만 적용된다.
  }
}

function subscribe(onChange: () => void) {
  // 직접 고른 적이 없으면 시스템 설정 변경을 그대로 따른다.
  const onSystem = (e: MediaQueryListEvent) => {
    if (!storedTheme()) apply(e.matches ? 'dark' : 'light')
  }
  const mq = media()
  mq.addEventListener('change', onSystem)
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => {
    mq.removeEventListener('change', onSystem)
    observer.disconnect()
  }
}

/** 현재 테마. html 의 dark 클래스를 진실 공급원으로 본다. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => 'dark')
}
