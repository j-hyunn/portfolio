import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react'
import { profile } from '@/data/profile'
import { setTheme, useTheme } from '@/lib/theme'

/** 메인 원페이지의 섹션 앵커. Home.tsx 의 section id 와 맞춘다. */
const homeSections = [
  { id: 'career', label: 'Career' },
  { id: 'work', label: 'Work' },
  { id: 'skills', label: 'Skills' },
] as const

/** 메인에서 지금 화면에 걸친 섹션 id. 다른 페이지에서는 상위 경로로 판정한다. */
function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) {
      setActive(null)
      return
    }
    const targets = homeSections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el != null)

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
      },
      // 화면 상단 40% 지점을 지나는 섹션을 활성으로 본다.
      { rootMargin: '-40% 0px -55% 0px' },
    )
    targets.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [enabled])

  return active
}

function ThemeToggle() {
  const theme = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      aria-label={next === 'light' ? '라이트 모드로 전환' : '다크 모드로 전환'}
      title={next === 'light' ? '라이트 모드' : '다크 모드'}
      onClick={() => setTheme(next)}
      className="text-muted-foreground hover:text-foreground hover:bg-foreground/5 flex size-9 items-center justify-center rounded-md transition-colors"
    >
      {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  )
}

export function SiteHeader() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const homeActive = useActiveSection(isHome)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // 페이지가 바뀌면 모바일 메뉴를 닫는다.
  useEffect(() => setOpen(false), [location.pathname, location.hash])

  const active = isHome
    ? homeActive
    : location.pathname.startsWith('/projects')
      ? 'work'
      : location.pathname.startsWith('/career')
        ? 'career'
        : null

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        open
          ? 'border-border bg-background border-b'
          : scrolled
            ? 'border-border bg-background/75 border-b backdrop-blur-xl'
            : 'border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link
          to="/"
          onClick={() => isHome && window.scrollTo({ top: 0 })}
          className="group flex items-center gap-2.5 font-mono text-sm"
        >
          <span className="bg-brand/15 text-brand ring-brand/30 flex size-7 items-center justify-center rounded-md text-xs font-semibold ring-1">
            {profile.nameEn.slice(0, 1)}
          </span>
          <span className="text-foreground">
            {profile.nameEn.toLowerCase().replace(/\s+/g, '.')}
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="주요 메뉴">
          {homeSections.map((section) => (
            <Link
              key={section.id}
              to={{ pathname: '/', hash: `#${section.id}` }}
              aria-current={active === section.id ? 'true' : undefined}
              className={`relative rounded-md px-3 py-1.5 text-sm transition-colors ${
                active === section.id
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {section.label}
              {active === section.id && (
                <span className="bg-brand absolute inset-x-3 -bottom-[17px] h-px" />
              )}
            </Link>
          ))}
          <span className="ml-2">
            <ThemeToggle />
          </span>
          <a
            href={`mailto:${profile.email}`}
            className="bg-foreground text-background hover:bg-foreground/90 ml-2 inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-medium transition-colors"
          >
            Contact
            <ArrowUpRight className="size-3.5" />
          </a>
        </nav>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            aria-label={open ? '메뉴 닫기' : '메뉴 열기'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-md transition-colors hover:bg-foreground/5"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-border border-t px-6 py-3 md:hidden" aria-label="모바일 메뉴">
          <ul className="space-y-1">
            {homeSections.map((section, i) => (
              <li key={section.id}>
                <Link
                  to={{ pathname: '/', hash: `#${section.id}` }}
                  className="text-muted-foreground hover:text-foreground flex items-center gap-3 rounded-md py-2.5 text-base transition-colors"
                >
                  <span className="text-brand font-mono text-xs">0{i + 1}</span>
                  {section.label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={`mailto:${profile.email}`}
                className="text-foreground flex items-center gap-1 py-2.5 text-base font-medium"
              >
                Contact
                <ArrowUpRight className="size-4" />
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
