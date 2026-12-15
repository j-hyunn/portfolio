import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { Chip } from '@/components/common/section-header'
import { useSectionSpy } from '@/components/projects/use-section-spy'
import type { CareerProject } from '@/data/career'
import { careerDuration, careerSlug, findCareer, projectAnchor, sortedCareer } from '@/lib/career'

function ProjectArticle({ project, index }: { project: CareerProject; index: number }) {
  return (
    <article
      id={projectAnchor(index)}
      data-toc={`${String(index + 1).padStart(2, '0')} — ${project.navLabel ?? project.title}`}
      className="border-border bg-card/40 scroll-mt-24 rounded-2xl border p-6 sm:p-8"
    >
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span className="text-brand">#{String(index + 1).padStart(2, '0')}</span>
        <span>{project.period}</span>
      </div>
      <h2 className="mt-4 text-2xl font-semibold tracking-tight">{project.title}</h2>
      {project.role && <p className="text-muted-foreground mt-2 text-sm">{project.role}</p>}

      <p className="text-foreground/90 mt-5 leading-relaxed">{project.summary}</p>

      {project.metrics && project.metrics.length > 0 && (
        <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {project.metrics.map((metric) => (
            <li
              key={metric}
              className="bg-brand/[0.07] text-brand-foreground ring-brand/20 rounded-xl px-4 py-3 font-mono text-[13px] leading-snug ring-1"
            >
              {metric}
            </li>
          ))}
        </ul>
      )}

      {project.goal && (
        <p className="text-muted-foreground mt-5 text-sm">
          <span className="text-foreground font-mono text-xs tracking-wider uppercase">Goal</span>
          <span className="mx-2 opacity-40">/</span>
          {project.goal}
        </p>
      )}

      {project.sections && project.sections.length > 0 && (
        <div className="border-border mt-8 space-y-8 border-t pt-8">
          {project.sections.map((section, i) => (
            <section key={section.heading} className="grid gap-3 md:grid-cols-[160px_1fr] md:gap-8">
              <h3 className="text-foreground flex items-baseline gap-2 text-sm font-semibold">
                <span className="text-muted-foreground/60 font-mono text-xs">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {section.heading}
              </h3>
              <div className="min-w-0">
                {section.quote && (
                  <blockquote className="border-brand/60 text-foreground mb-3 border-l-2 pl-4 leading-relaxed">
                    {section.quote}
                  </blockquote>
                )}
                {section.body && (
                  <p className="text-muted-foreground leading-relaxed">{section.body}</p>
                )}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="text-muted-foreground mt-3 space-y-2 leading-relaxed first:mt-0">
                    {section.bullets.map((bullet) => (
                      <li key={bullet} className="flex gap-3">
                        <span className="bg-brand/70 mt-[0.7em] size-1 shrink-0 rounded-full" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {((project.tags && project.tags.length > 0) || (project.links && project.links.length > 0)) && (
        <div className="border-border mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <div className="flex flex-wrap gap-1.5">
            {project.tags?.map((tag) => <Chip key={tag}>{tag}</Chip>)}
          </div>
          <div className="flex flex-wrap gap-2">
            {project.links?.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="border-border text-muted-foreground hover:border-brand/40 hover:text-foreground inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors"
              >
                {link.label}
                <ArrowUpRight className="size-3.5" />
              </a>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}

export default function CareerDetail() {
  const { slug } = useParams<{ slug: string }>()
  const entry = findCareer(slug)
  const spy = useSectionSpy(`career/${slug}`)

  if (!entry) {
    return (
      <main className="mx-auto max-w-6xl px-6 pt-32">
        <h1 className="text-2xl font-semibold">경력 항목을 찾을 수 없습니다</h1>
        <Link to={{ pathname: '/', hash: '#career' }} className="text-brand mt-4 inline-block text-sm">
          경력 목록으로 돌아가기
        </Link>
      </main>
    )
  }

  const projects = entry.projects ?? []
  const others = sortedCareer.filter((e) => e !== entry && (e.projects?.length ?? 0) > 0)

  return (
    <main className="mx-auto max-w-6xl px-6 pt-28">
      {/* 헤더 바로 아래에 읽기 진행률을 표시한다. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-16 z-40 h-0.5">
        <div
          className="bg-brand h-full origin-left"
          style={{ transform: `scaleX(${spy.progress})` }}
        />
      </div>

      <Link
        to={{ pathname: '/', hash: '#career' }}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 font-mono text-xs transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        ~/career
      </Link>

      <header className="border-border mt-8 border-b pb-10">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={entry.type === 'education' ? 'brand' : 'muted'}>
            {entry.type === 'education' ? 'Education' : 'Work'}
          </Chip>
          <span className="text-muted-foreground font-mono text-xs">
            {entry.period} · {careerDuration(entry)}
          </span>
        </div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{entry.company}</h1>
        <p className="text-muted-foreground mt-3 text-lg">
          {[entry.role, entry.domain].filter(Boolean).join(' · ')}
        </p>
        {entry.description && (
          <p className="text-foreground/80 mt-5 max-w-3xl leading-relaxed">{entry.description}</p>
        )}
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[220px_1fr]">
        <nav aria-label="프로젝트 목차" className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
            Projects · {projects.length}
          </p>
          <ol className="border-border mt-4 space-y-0.5 border-l">
            {projects.map((project, i) => {
              const isActive = spy.activeId === projectAnchor(i)
              return (
                <li key={project.title}>
                  <a
                    href={`#${projectAnchor(i)}`}
                    aria-current={isActive ? 'location' : undefined}
                    className={`-ml-px flex gap-3 border-l py-1.5 pl-3 text-sm leading-snug transition-colors ${
                      isActive
                        ? 'border-brand text-foreground font-medium'
                        : 'text-muted-foreground hover:text-foreground border-transparent'
                    }`}
                  >
                    <span
                      className={`font-mono text-xs leading-5 ${isActive ? 'text-brand' : 'text-muted-foreground/50'}`}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>{project.navLabel ?? project.title}</span>
                  </a>
                </li>
              )
            })}
          </ol>
        </nav>

        <div className="min-w-0 space-y-6">
          {projects.map((project, i) => (
            <ProjectArticle key={project.title} project={project} index={i} />
          ))}

          {others.length > 0 && (
            <div className="grid gap-3 pt-6 sm:grid-cols-2">
              {others.map((other) => (
                <Link
                  key={other.company}
                  to={`/career/${careerSlug(other)}`}
                  className="border-border hover:border-brand/40 group rounded-2xl border p-5 transition-colors"
                >
                  <p className="text-muted-foreground font-mono text-xs">Next →</p>
                  <p className="mt-2 font-medium">{other.company}</p>
                  <p className="text-muted-foreground mt-1 text-sm">{other.period}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
