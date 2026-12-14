import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, FileText } from 'lucide-react'
import { GithubIcon, LinkedinIcon } from '@/components/common/brand-icons'
import { Chip, SectionHeader } from '@/components/common/section-header'
import { careerIntro } from '@/data/career'
import {
  capabilities,
  certificates,
  principles,
  skillGroups,
  strengths,
  type ValueItem,
} from '@/data/overview'
import { profile } from '@/data/profile'
import { allProjectDocs, projects } from '@/data/projects'
import { careerSlug, projectAnchor, sortedCareer, totalWorkMonths } from '@/lib/career'

/* ───────────────────────── 데이터 파생값 ───────────────────────── */

const workYears = Math.floor(totalWorkMonths() / 12)
const companies = sortedCareer.filter((entry) => entry.type === 'work')
const caseStudies = sortedCareer.flatMap((entry) => entry.projects ?? [])
const docCount = projects.reduce((sum, p) => sum + allProjectDocs(p).length, 0)
const domains = [...new Set(companies.map((entry) => entry.domain.split(' · ')[0]))]

/** 회사 프로젝트마다 대표 성과 1개. '가설:'로 시작하는 지표는 결과가 아니므로 건너뛴다. */
const impactLog = sortedCareer.flatMap((entry) =>
  (entry.projects ?? []).flatMap((project, i) => {
    const metric = project.metrics?.find((m) => !m.startsWith('가설'))
    if (!metric) return []
    return [
      {
        metric,
        title: project.title,
        org: entry.company,
        period: project.period,
        to: `/career/${careerSlug(entry)}#${projectAnchor(i)}`,
      },
    ]
  }),
)

/* ───────────────────────── Hero ───────────────────────── */

function CodeCard() {
  // 프로필 데이터를 코드 스니펫처럼 보여준다. 값은 전부 src/data 에서 온다.
  const str = (v: string) => <span className="text-emerald-300">&apos;{v}&apos;</span>
  const arr = (items: string[]) => (
    <>
      [
      {items.map((item, i) => (
        <span key={item}>
          {str(item)}
          {i < items.length - 1 && ', '}
        </span>
      ))}
      ]
    </>
  )
  const rows: [string, React.ReactNode][] = [
    ['name', str(profile.name)],
    ['role', str(profile.title)],
    ['experience', str(`${workYears}+ years`)],
    ['domains', arr(domains)],
    ['strengths', arr(strengths.map((s) => s.title))],
    ['tools', arr(skillGroups[0] ?? [])],
  ]

  return (
    <div className="border-border bg-card/70 relative overflow-hidden rounded-2xl border shadow-2xl shadow-black/40 backdrop-blur">
      <div className="border-border flex items-center gap-2 border-b px-4 py-3">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="text-muted-foreground ml-3 font-mono text-xs">profile.ts</span>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-6">
        <code>
          <span className="text-muted-foreground/60">{'// 문제를 성과로 바꾸는 PM'}</span>
          {'\n'}
          <span className="text-violet-300">export const</span>{' '}
          <span className="text-brand">pm</span> = {'{'}
          {rows.map(([key, value]) => (
            <span key={key} className="block pl-4 whitespace-pre-wrap">
              <span className="text-sky-200">{key}</span>: {value},
            </span>
          ))}
          {'}'}
          <span className="bg-brand ml-1 inline-block h-4 w-2 translate-y-0.5 animate-pulse" />
        </code>
      </pre>
    </div>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      <div className="bg-brand/20 pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full blur-[120px]" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="border-border bg-card/60 text-muted-foreground inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs backdrop-blur">
            <span className="relative flex size-2">
              <span className="bg-brand absolute inline-flex size-full animate-ping rounded-full opacity-60" />
              <span className="bg-brand relative inline-flex size-2 rounded-full" />
            </span>
            {profile.title} · {profile.location}
          </p>

          <h1 className="mt-6 text-4xl leading-[1.2] font-semibold tracking-tight sm:text-5xl lg:text-[3.5rem]">
            {profile.headline.map((line, i) => (
              <span key={line} className={`block ${i === profile.headline.length - 1 ? 'text-gradient' : ''}`}>
                {line}
              </span>
            ))}
          </h1>

          <div className="text-muted-foreground mt-6 max-w-xl text-base leading-relaxed sm:text-lg">
            {profile.intro.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              to={{ hash: '#work' }}
              className="bg-foreground text-background hover:bg-foreground/90 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors"
            >
              프로젝트 보기
              <ArrowDown className="size-4" />
            </Link>
            <a
              href={profile.links.github}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className="border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 flex size-10 items-center justify-center rounded-full border transition-colors"
            >
              <GithubIcon className="size-4" />
            </a>
            <a
              href={profile.links.linkedin}
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              className="border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 flex size-10 items-center justify-center rounded-full border transition-colors"
            >
              <LinkedinIcon className="size-4" />
            </a>
          </div>
        </div>

        <CodeCard />
      </div>

      <dl className="relative mx-auto mt-20 grid max-w-6xl grid-cols-2 px-6 md:grid-cols-4">
        {[
          { value: `${workYears}+`, unit: 'yrs', label: '실무 경력' },
          { value: companies.length, unit: '', label: '재직 회사' },
          { value: caseStudies.length, unit: '', label: '프로젝트 케이스' },
          { value: docCount, unit: '', label: '공개 산출물 문서' },
        ].map((stat, i) => (
          <div
            key={stat.label}
            className={`border-border border-t py-6 md:border-t-0 md:border-l md:px-6 ${
              i % 2 === 1 ? 'border-l pl-6' : ''
            } ${i === 0 ? 'md:border-l-0 md:pl-0' : ''}`}
          >
            <dt className="text-muted-foreground font-mono text-xs">{stat.label}</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight">
              {stat.value}
              {stat.unit && (
                <span className="text-muted-foreground ml-1 text-base font-normal">{stat.unit}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/* ───────────────────────── 01 Work ───────────────────────── */

function Work() {
  return (
    <section id="work" className="mx-auto max-w-6xl px-6 pt-24">
      <SectionHeader
        index="01"
        label="Selected Work"
        title="직접 만든 프로덕트"
        description="기획 문서부터 아키텍처, 출시까지 — 산출물 문서를 그대로 공개합니다."
      />

      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        {projects.map((project) => {
          const docs = allProjectDocs(project)
          return (
            <Link
              key={project.slug}
              to={`/projects/${project.slug}`}
              className="group border-border bg-card/40 hover:border-brand/40 relative flex flex-col overflow-hidden rounded-2xl border p-7 transition-all hover:-translate-y-0.5"
            >
              <div className="bg-brand/0 group-hover:bg-brand/10 pointer-events-none absolute -top-24 -right-24 size-64 rounded-full blur-3xl transition-colors duration-500" />

              <div className="text-muted-foreground flex items-center justify-between font-mono text-xs">
                <span>~/projects/{project.slug}</span>
                <span>{project.period}</span>
              </div>

              <h3 className="mt-6 flex items-baseline gap-3 text-2xl font-semibold tracking-tight">
                {project.title}
                {project.subtitle && (
                  <span className="text-muted-foreground text-sm font-normal">{project.subtitle}</span>
                )}
              </h3>
              <p className="text-muted-foreground mt-3 leading-relaxed">{project.description}</p>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <Chip key={tag}>{tag}</Chip>
                ))}
              </div>

              {docs.length > 0 && (
                <ul className="border-border mt-7 space-y-1.5 border-t pt-5 font-mono text-xs">
                  {docs.slice(0, 4).map((doc) => (
                    <li key={doc.slug} className="text-muted-foreground flex items-center gap-2">
                      <FileText className="size-3.5 shrink-0 opacity-60" />
                      <span className="truncate">{doc.title}</span>
                    </li>
                  ))}
                  {docs.length > 4 && (
                    <li className="text-muted-foreground/60 pl-5.5">+ {docs.length - 4} more docs</li>
                  )}
                </ul>
              )}

              <span className="text-foreground mt-auto inline-flex items-center gap-1.5 pt-7 text-sm font-medium">
                케이스 스터디 보기
                <ArrowRight className="text-brand size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

/* ───────────────────────── 02 Impact ───────────────────────── */

function Impact() {
  return (
    <section id="impact" className="mx-auto max-w-6xl px-6 pt-32">
      <SectionHeader
        index="02"
        label="Impact Log"
        title="숫자로 남은 결과"
        description="프로젝트마다 대표 성과 지표 하나씩. 행을 누르면 문제 정의부터 의사결정까지 볼 수 있습니다."
      />

      <div className="border-border mt-12 overflow-hidden rounded-2xl border">
        <div className="border-border bg-card/60 text-muted-foreground hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_240px_24px] gap-6 border-b px-6 py-3 font-mono text-[11px] tracking-wider uppercase md:grid">
          <span>Metric</span>
          <span>Project</span>
          <span>Org</span>
          <span />
        </div>
        <ul className="divide-border divide-y">
          {impactLog.map((row) => (
            <li key={row.to}>
              <Link
                to={row.to}
                className="group grid gap-1.5 px-6 py-5 transition-colors hover:bg-white/[0.025] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_240px_24px] md:items-center md:gap-6"
              >
                <span className="text-brand-foreground font-mono text-sm font-medium">{row.metric}</span>
                <span className="text-foreground text-[15px]">{row.title}</span>
                <span className="text-muted-foreground text-xs md:text-sm">
                  <span className="block truncate">{row.org}</span>
                  <span className="text-muted-foreground/60 block font-mono text-[11px]">
                    {row.period}
                  </span>
                </span>
                <ArrowUpRight className="text-muted-foreground group-hover:text-brand hidden size-4 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 md:block" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────────────────── 03 Career ───────────────────────── */

function Career() {
  return (
    <section id="career" className="mx-auto max-w-6xl px-6 pt-32">
      <SectionHeader index="03" label="Career" title="경력" description={careerIntro} />

      <ol className="relative mt-12">
        <span className="bg-border absolute top-2 bottom-2 left-[5px] w-px md:left-[189px]" />
        {sortedCareer.map((entry) => {
          const count = entry.projects?.length ?? 0
          const body = (
            <>
              <div className="text-muted-foreground pl-7 font-mono text-xs md:w-[170px] md:shrink-0 md:pt-1.5 md:pl-0 md:text-right">
                <p>{entry.period}</p>
                <p className="text-muted-foreground/60 mt-1">{entry.duration}</p>
              </div>

              <span
                className={`absolute top-[36px] left-[5px] size-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 md:top-[42px] md:left-[189px] ${
                  entry.endDate === null || entry === sortedCareer[0]
                    ? 'border-brand bg-brand/30'
                    : 'border-muted-foreground/50 bg-background'
                }`}
              />

              <div className="mt-3 min-w-0 flex-1 pl-7 md:mt-0 md:pl-10">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-semibold tracking-tight">{entry.company}</h3>
                  <Chip tone={entry.type === 'education' ? 'brand' : 'muted'}>
                    {entry.type === 'education' ? 'Education' : 'Work'}
                  </Chip>
                </div>
                <p className="text-muted-foreground mt-1.5 text-sm">
                  {[entry.role, entry.domain].filter(Boolean).join(' · ')}
                </p>
                {entry.description && (
                  <p className="text-muted-foreground/90 mt-3 text-[15px] leading-relaxed">
                    {entry.description}
                  </p>
                )}
                {count > 0 && (
                  <span className="text-foreground mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
                    프로젝트 {count}건 보기
                    <ArrowRight className="text-brand size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                )}
              </div>
            </>
          )

          return (
            <li key={entry.company} className="relative">
              {count > 0 ? (
                <Link
                  to={`/career/${careerSlug(entry)}`}
                  className="group -mx-4 flex flex-col rounded-2xl px-4 py-7 transition-colors hover:bg-white/[0.025] md:flex-row"
                >
                  {body}
                </Link>
              ) : (
                <div className="-mx-4 flex flex-col px-4 py-7 md:flex-row">{body}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/* ───────────────────────── 04 Skills ───────────────────────── */

function ValueGrid({ title, items }: { title: string; items: ValueItem[] }) {
  return (
    <div className="border-border bg-card/40 rounded-2xl border p-6">
      <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">{title}</p>
      <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title}>
            <dt className="text-foreground flex items-center gap-2 font-medium">
              <span className="bg-brand size-1.5 rounded-full" />
              {item.title}
            </dt>
            <dd className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{item.body}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Skills() {
  return (
    <section id="skills" className="mx-auto max-w-6xl px-6 pt-32">
      <SectionHeader index="04" label="Skills & Principles" title="일하는 방식과 역량" />

      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        <ValueGrid title="Principles" items={principles} />
        <ValueGrid title="Strengths" items={strengths} />

        <div className="border-border bg-card/40 rounded-2xl border p-6">
          <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
            Core Competency
          </p>
          <dl className="mt-5 space-y-5">
            {capabilities.map((capability) => (
              <div key={capability.category}>
                <dt className="text-foreground font-medium">{capability.category}</dt>
                <dd className="mt-2.5 flex flex-wrap gap-1.5">
                  {capability.items.map((item) => (
                    <span
                      key={item}
                      className="text-muted-foreground rounded-lg bg-white/[0.04] px-3 py-1.5 text-sm ring-1 ring-white/[0.06]"
                    >
                      {item}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="border-border bg-card/40 rounded-2xl border p-6">
          <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
            Hard &amp; Soft Skills
          </p>
          <div className="mt-5 space-y-4">
            {skillGroups.map((group, i) => (
              <div key={group.join()} className="flex flex-wrap gap-1.5">
                {group.map((skill) => (
                  <span
                    key={skill}
                    className={`rounded-lg px-3 py-1.5 text-sm ring-1 ${
                      i === 0
                        ? 'bg-brand/10 text-brand-foreground ring-brand/25 font-mono text-[13px]'
                        : 'text-muted-foreground bg-white/[0.04] ring-white/[0.06]'
                    }`}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="border-border bg-card/40 rounded-2xl border p-6 lg:col-span-2">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
                Education
              </p>
              <p className="text-foreground mt-4 font-medium">{profile.education[0]}</p>
              <p className="text-muted-foreground mt-1 text-sm">
                {profile.education.slice(1).join(' · ')}
              </p>
            </div>
            {certificates.map((group) => (
              <div key={group.label}>
                <p className="text-muted-foreground font-mono text-xs tracking-wider uppercase">
                  {group.label}
                </p>
                <ul className="mt-4 space-y-2">
                  {group.items.map((item) => (
                    <li key={item} className="text-foreground/90 text-sm leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <main>
      <Hero />
      <Work />
      <Impact />
      <Career />
      <Skills />
    </main>
  )
}
