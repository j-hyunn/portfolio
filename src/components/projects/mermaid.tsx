import { useEffect, useRef, useState } from 'react'
import { useTheme, type Theme } from '@/lib/theme'

let mermaidPromise: Promise<typeof import('mermaid').default> | null = null

/** mermaid는 번들이 커서 다이어그램이 실제로 있을 때만 지연 로드한다. */
function loadMermaid(theme: Theme) {
  mermaidPromise ??= import('mermaid').then((mod) => mod.default)
  return mermaidPromise.then((mermaid) => {
    // 테마가 바뀌면 다시 그려야 하므로 렌더할 때마다 현재 테마로 설정한다.
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === 'dark' ? 'dark' : 'default',
      themeVariables: { background: 'transparent', fontSize: '14px' },
      securityLevel: 'strict',
      fontFamily: 'inherit',
    })
    return mermaid
  })
}

let idCounter = 0

export function Mermaid({ code }: { code: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const theme = useTheme()

  useEffect(() => {
    let cancelled = false
    const id = `mermaid-${(idCounter += 1)}`

    loadMermaid(theme)
      .then((mermaid) => mermaid.render(id, code))
      .then(({ svg }) => {
        if (cancelled || !containerRef.current) return
        containerRef.current.innerHTML = svg
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [code, theme])

  if (failed) {
    return (
      <pre>
        <code>{code}</code>
      </pre>
    )
  }

  return (
    <div className="border-border my-6 overflow-x-auto rounded-xl border bg-card/60 p-5">
      <div ref={containerRef} className="[&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" />
    </div>
  )
}
