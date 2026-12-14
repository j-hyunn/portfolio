import { useLayoutEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link } from 'react-router-dom'
import { Mermaid } from '@/components/projects/mermaid'

/** ```mermaid 코드블록이면 다이어그램 소스를 돌려준다. */
function mermaidSource(className: unknown, children: unknown): string | null {
  if (typeof className !== 'string' || !className.includes('language-mermaid')) return null
  return String(children).replace(/\n$/, '')
}

/** 목차에서 뺄 제목. */
const TOC_SKIP = new Set(['관련 문서'])

/**
 * 문서의 큰 제목들에 id 와 `data-toc` 를 달아 사이드바 목차·스크롤 스파이가 읽게 한다.
 * 문서마다 최상위 제목 레벨이 달라(# 또는 ##), 두 개 이상 있는 가장 높은 레벨을 쓴다.
 */
function markTocHeadings(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-toc]').forEach((el) => {
    el.removeAttribute('data-toc')
  })
  for (const tag of ['h1', 'h2', 'h3']) {
    const headings = Array.from(root.querySelectorAll<HTMLElement>(tag)).filter(
      (el) => !TOC_SKIP.has(el.textContent?.trim() ?? ''),
    )
    if (headings.length < 2) continue
    headings.forEach((el, i) => {
      const text = (el.textContent ?? '').trim()
      // "3. 기능 명세" 처럼 제목에 번호가 있으면 그 번호를, 없으면 순서를 쓴다.
      const own = text.match(/^(\d+(?:\.\d+)*)[.)]?\s+(.+)$/)
      const num = own ? own[1] : String(i + 1).padStart(2, '0')
      const label = own ? own[2] : text
      el.id = `sec-${i + 1}`
      el.dataset.toc = `${num} — ${label}`
      el.classList.add('scroll-mt-32', 'lg:scroll-mt-20')
    })
    return
  }
}

export function MarkdownDoc({ title, source }: { title: string; source: string }) {
  const bodyRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (bodyRef.current) markTocHeadings(bodyRef.current)
  }, [source])

  return (
    <article>
      <p className="flex items-center gap-2.5 text-xs font-medium tracking-wider text-brand uppercase">
        <span className="h-px w-5 bg-brand" />
        산출물
      </p>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{title}</h1>

      <div
        ref={bodyRef}
        className="prose dark:prose-invert mt-8 max-w-none prose-p:text-foreground/80 prose-li:text-foreground/80 prose-strong:text-foreground prose-th:text-foreground prose-hr:border-border prose-pre:bg-card prose-pre:border prose-pre:border-border
          prose-headings:font-semibold prose-headings:tracking-tight
          prose-h1:text-2xl prose-h2:text-xl prose-h3:text-lg prose-h4:text-base
          prose-a:text-brand prose-a:no-underline hover:prose-a:underline
          prose-code:before:content-none prose-code:after:content-none
          prose-blockquote:border-l-brand/50 prose-blockquote:not-italic
          prose-table:text-sm prose-th:whitespace-nowrap
          prose-pre:text-sm
          [&_:not(pre)>code]:bg-secondary [&_:not(pre)>code]:rounded
          [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5
          [&_:not(pre)>code]:font-normal"
      >
        <ReactMarkdown
          remarkPlugins={[[remarkGfm, { singleTilde: false }]]}
          components={{
            a: ({ href, children }) =>
              href?.startsWith('/') ? (
                <Link to={href}>{children}</Link>
              ) : (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              ),
            table: ({ children }) => (
              <div className="overflow-x-auto">
                <table>{children}</table>
              </div>
            ),
            // mermaid 블록은 <pre> 대신 다이어그램으로 렌더한다.
            pre: ({ children, ...props }) => {
              const child = Array.isArray(children) ? children[0] : children
              const code =
                child && typeof child === 'object' && 'props' in child
                  ? mermaidSource(
                      (child.props as { className?: unknown }).className,
                      (child.props as { children?: unknown }).children,
                    )
                  : null
              return code ? <Mermaid code={code} /> : <pre {...props}>{children}</pre>
            },
          }}
        >
          {source}
        </ReactMarkdown>
      </div>
    </article>
  )
}
