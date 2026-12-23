import { ArrowUpRight } from 'lucide-react'
import { GithubIcon } from '@/components/common/brand-icons'
import { projects } from '@/data/projects'

/** projects.ts 에 `link` 가 있는 프로젝트만 상세 페이지 상단에 외부 링크 버튼을 보여 준다. */
export function ProjectLink({ slug }: { slug: string }) {
  const link = projects.find((p) => p.slug === slug)?.link
  if (!link) return null

  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      className="bg-brand text-brand-ink hover:bg-brand/90 mt-6 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors"
    >
      {link.url.startsWith('https://github.com/') && <GithubIcon className="size-4" />}
      {link.label}
      <ArrowUpRight className="size-4" />
    </a>
  )
}
