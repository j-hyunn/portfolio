import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { HalfbakedOverview } from '@/components/projects/halfbaked-overview'
import { MarkdownDoc } from '@/components/projects/markdown-doc'
import { PlayballOverview } from '@/components/projects/playball-overview'
import { ProjectLink } from '@/components/projects/project-link'
import { ReplaiDevHarness } from '@/components/projects/replai-dev-harness'
import { ReplaiOverview } from '@/components/projects/replai-overview'
import { ResumateDevHarness } from '@/components/projects/resumate-dev-harness'
import { ResumateOverview } from '@/components/projects/resumate-overview'
import {
  scrollToSection,
  useSectionSpy,
  type TocSection,
} from '@/components/projects/use-section-spy'
import { markdownDocs } from '@/data/project-docs'
import {
  allProjectDocs,
  projects,
  type ProjectDocGroup,
  type ProjectEntry,
} from '@/data/projects'

/** 직접 만든 산출물 본문. 키는 `${projectSlug}/${docSlug}`. */
const customDocs: Record<string, () => React.JSX.Element> = {
  'replai/dev-harness': ReplaiDevHarness,
  'resumate/dev-harness': ResumateDevHarness,
}

function navItemClass(isActive: boolean, nested = false) {
  return `block rounded-md py-2 text-sm transition-colors ${nested ? 'pr-3 pl-6' : 'px-3'} ${
    isActive
      ? 'bg-brand/10 text-brand-foreground font-medium'
      : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground'
  }`
}

function DocGroupNav({
  group,
  projectSlug,
  activeDoc,
  defaultOpen,
  toc,
  onNavigate,
}: {
  group: ProjectDocGroup
  projectSlug: string
  activeDoc?: string
  defaultOpen: boolean
  toc: React.ReactNode
  onNavigate: () => void
}) {
  const hasActive = group.docs.some((doc) => doc.slug === activeDoc)
  const [open, setOpen] = useState(defaultOpen)
  // 다른 그룹의 문서로 이동했다가 돌아와도 활성 항목이 보이도록 펼친다.
  const expanded = open || hasActive

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!expanded)}
        aria-expanded={expanded}
        className="text-muted-foreground hover:text-foreground flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors hover:bg-foreground/5"
      >
        <span className="font-medium">{group.title}</span>
        <ChevronDown
          className={`size-3.5 transition-transform ${expanded ? '' : '-rotate-90'}`}
          aria-hidden="true"
        />
      </button>
      {expanded && (
        <ul className="mt-0.5 space-y-0.5">
          {group.docs.map((doc) => (
            <li key={doc.slug}>
              <Link
                to={`/projects/${projectSlug}/${doc.slug}`}
                onClick={onNavigate}
                className={navItemClass(activeDoc === doc.slug, true)}
              >
                {doc.title}
              </Link>
              {activeDoc === doc.slug && toc}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** Overview 본문의 섹션 목차. 지금 읽고 있는 섹션을 강조한다. */
function SectionToc({
  sections,
  activeId,
  nested = false,
  onNavigate,
}: {
  sections: TocSection[]
  activeId: string | null
  nested?: boolean
  onNavigate: () => void
}) {
  return (
    <ul
      className={`border-border mt-1 mb-2 space-y-0.5 border-l ${nested ? 'ml-6' : 'ml-3'}`}
    >
      {sections.map((s) => {
        const isActive = s.id === activeId
        return (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault()
                scrollToSection(s.id)
                history.replaceState(null, '', `#${s.id}`)
                onNavigate()
              }}
              aria-current={isActive ? 'location' : undefined}
              className={`-ml-px flex gap-2 border-l py-1.5 pr-2 pl-3 text-[13px] leading-snug transition-colors ${
                isActive
                  ? 'border-brand text-foreground font-medium'
                  : 'text-muted-foreground hover:text-foreground border-transparent'
              }`}
            >
              <span
                className={`font-mono text-[11px] leading-[1.6] tabular-nums ${isActive ? 'text-brand' : 'text-muted-foreground/60'}`}
              >
                {s.num}
              </span>
              <span>{s.label}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

function ProjectNav({
  project,
  activeDoc,
  sections,
  activeSectionId,
  progress,
}: {
  project: ProjectEntry
  activeDoc?: string
  sections: TocSection[]
  activeSectionId: string | null
  progress: number
}) {
  const groups = project.docGroups ?? []
  const docs = allProjectDocs(project)
  const isEmpty = docs.length === 0
  // 모바일에서는 문서 목록이 길어져 본문을 밀어내므로 드롭다운으로 접어 둔다.
  const [mobileOpen, setMobileOpen] = useState(false)
  const closeMobile = () => setMobileOpen(false)
  const currentTitle = docs.find((doc) => doc.slug === activeDoc)?.title ?? 'Overview'
  const activeSection = sections.find((s) => s.id === activeSectionId)
  const hasToc = sections.length > 0
  const tocFor = (nested: boolean) =>
    hasToc ? (
      <SectionToc
        sections={sections}
        activeId={activeSectionId}
        nested={nested}
        onNavigate={closeMobile}
      />
    ) : null
  const wrapperRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)

  // 문서 목록이 길어 사이드바가 스크롤되면, 현재 섹션 항목이 사이드바 안에서 보이도록 맞춘다.
  useEffect(() => {
    for (const box of [wrapperRef.current, navRef.current]) {
      if (!box || box.scrollHeight <= box.clientHeight) continue
      const item = box.querySelector<HTMLElement>('[aria-current="location"]')
      if (!item) continue
      const boxRect = box.getBoundingClientRect()
      // 페이지 끝에서 사이드바가 위로 밀려 헤더(64px) 아래로 가려진 부분은 보이지 않는 영역으로 본다.
      const hidden = Math.max(0, 80 - boxRect.top)
      const itemTop = item.getBoundingClientRect().top - boxRect.top + box.scrollTop
      box.scrollTo({ top: itemTop - hidden - 48 })
    }
  }, [activeSectionId, mobileOpen])

  return (
    /* 모바일에서는 상단 헤더(h-16) 바로 아래에 드롭다운 트리거를 고정한다. */
    <div
      ref={wrapperRef}
      className="bg-background/90 sticky top-16 z-30 -mx-6 px-6 py-2 backdrop-blur lg:top-24 lg:bg-transparent lg:backdrop-blur-none lg:mx-0 lg:w-52 lg:shrink-0 lg:self-start lg:px-0 lg:py-0 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]"
    >
      <button
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        className="flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-sm transition-colors hover:bg-foreground/5 lg:hidden"
      >
        <span className="min-w-0 truncate">
          <span className="text-muted-foreground">{project.title}</span>
          <span className="text-muted-foreground/50 mx-1.5">/</span>
          <span className={activeSection ? 'text-muted-foreground' : 'text-foreground font-medium'}>
            {currentTitle}
          </span>
          {activeSection && (
            <>
              <span className="text-muted-foreground/50 mx-1.5">/</span>
              <span className="text-foreground font-medium">
                <span className="text-brand font-mono text-xs">{activeSection.num}.</span>{' '}
                {activeSection.label}
              </span>
            </>
          )}
        </span>
        <ChevronDown
          className={`text-muted-foreground size-4 shrink-0 transition-transform ${mobileOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <p className="text-muted-foreground hidden px-3 pb-3 font-mono text-xs tracking-wide lg:block">
        ~/projects/{project.slug}
      </p>

      <nav
        ref={navRef}
        className={`bg-popover absolute inset-x-6 top-full max-h-[60vh] overflow-y-auto rounded-md border p-1 shadow-lg lg:static lg:max-h-none lg:overflow-visible lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none lg:bg-transparent ${
          mobileOpen ? 'block' : 'hidden lg:block'
        }`}
      >
        <ul className="space-y-0.5">
          <li>
            <Link
              to={`/projects/${project.slug}`}
              onClick={closeMobile}
              className={navItemClass(!activeDoc)}
            >
              Overview
            </Link>
            {!activeDoc && tocFor(false)}
          </li>
          {project.docs.map((doc) => (
            <li key={doc.slug}>
              <Link
                to={`/projects/${project.slug}/${doc.slug}`}
                onClick={closeMobile}
                className={navItemClass(activeDoc === doc.slug)}
              >
                {doc.title}
              </Link>
              {activeDoc === doc.slug && tocFor(false)}
            </li>
          ))}
          {groups.map((group) => (
            <DocGroupNav
              // 목차가 있으면 잘 보이도록 다른 문서 그룹은 접어 둔다(현재 문서가 속한 그룹은 펼쳐진다).
              key={`${group.title}-${hasToc ? 'toc' : 'all'}`}
              defaultOpen={!hasToc}
              toc={tocFor(true)}
              group={group}
              projectSlug={project.slug}
              activeDoc={activeDoc}
              onNavigate={closeMobile}
            />
          ))}
        </ul>
        {isEmpty && <p className="text-muted-foreground/70 mt-2 px-3 text-xs">산출물 준비 중</p>}
      </nav>

      {/* 모바일: 고정 바 하단에 읽기 진행률을 표시한다. */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 lg:hidden">
        <div
          className="bg-brand h-full origin-left"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </div>
  )
}

function ProjectOverview({ project }: { project: ProjectEntry }) {
  if (project.slug === 'replai') return <ReplaiOverview />
  if (project.slug === 'playball') return <PlayballOverview />
  if (project.slug === 'resumate') return <ResumateOverview />
  if (project.slug === 'halfbaked') return <HalfbakedOverview />

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">{project.title}</h1>
      <p className="text-muted-foreground mt-2 text-sm">{project.period}</p>
      <p className="text-muted-foreground mt-4 leading-relaxed">{project.description}</p>
      <ProjectLink slug={project.slug} />
    </div>
  )
}

/** 번들에 실린 문서는 바로, 따로 불러오는 문서는 로드가 끝난 뒤 돌려준다. */
function useMarkdownSource(docKey: string): { source?: string; loading: boolean } {
  const entry = docKey ? markdownDocs[docKey] : undefined
  const [loaded, setLoaded] = useState<{ key: string; source: string } | null>(null)

  useEffect(() => {
    if (typeof entry !== 'function') return
    let cancelled = false
    entry().then((source) => {
      if (!cancelled) setLoaded({ key: docKey, source })
    })
    return () => {
      cancelled = true
    }
  }, [docKey, entry])

  if (typeof entry === 'string') return { source: entry, loading: false }
  if (typeof entry === 'function') {
    return loaded?.key === docKey ? { source: loaded.source, loading: false } : { loading: true }
  }
  return { loading: false }
}

export default function ProjectDetail() {
  const { slug, docSlug } = useParams<{ slug: string; docSlug?: string }>()
  const project = projects.find((p) => p.slug === slug)
  const docKey = project && docSlug ? `${project.slug}/${docSlug}` : ''
  const { source: markdownSource, loading: markdownLoading } = useMarkdownSource(docKey)
  const spy = useSectionSpy(`${slug}/${docSlug ?? ''}/${markdownSource ? 1 : 0}`)

  if (!project) {
    return (
      <main className="mx-auto max-w-6xl px-6 pt-32">
        <h1 className="text-2xl font-bold tracking-tight">프로젝트를 찾을 수 없습니다</h1>
        <Link to={{ pathname: '/', hash: '#work' }} className="text-brand mt-4 inline-block text-sm">
          프로젝트 목록으로 돌아가기
        </Link>
      </main>
    )
  }

  const doc = allProjectDocs(project).find((d) => d.slug === docSlug)
  const DocBody = docSlug ? customDocs[docKey] : undefined

  return (
    <main className="mx-auto max-w-6xl px-6 pt-28">
      {/* 데스크톱: 헤더 바로 아래에 읽기 진행률을 표시한다. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-16 z-40 hidden h-0.5 lg:block">
        <div
          className="bg-brand h-full origin-left"
          style={{ transform: `scaleX(${spy.progress})` }}
        />
      </div>

      <Link
        to={{ pathname: '/', hash: '#work' }}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 font-mono text-xs transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        ~/projects
      </Link>

      <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:gap-14">
        <ProjectNav
          project={project}
          activeDoc={docSlug}
          sections={spy.sections}
          activeSectionId={spy.activeId}
          progress={spy.progress}
        />

        <div className="min-w-0 flex-1">
          {!docSlug ? (
            <ProjectOverview project={project} />
          ) : DocBody ? (
            <DocBody />
          ) : markdownSource && doc ? (
            <MarkdownDoc title={doc.title} source={markdownSource} />
          ) : markdownLoading && doc ? (
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{doc.title}</h1>
              <p className="text-muted-foreground mt-4 text-sm">문서를 불러오는 중…</p>
            </div>
          ) : (
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {doc ? doc.title : '산출물을 찾을 수 없습니다'}
              </h1>
              <p className="text-muted-foreground mt-4 text-sm">산출물 문서는 준비 중입니다.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
