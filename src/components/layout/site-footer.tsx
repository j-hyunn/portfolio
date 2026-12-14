import { ArrowUpRight, Mail, Phone } from 'lucide-react'
import { GithubIcon, LinkedinIcon } from '@/components/common/brand-icons'
import { profile } from '@/data/profile'

export function SiteFooter() {
  const links = [
    { href: `mailto:${profile.email}`, label: profile.email, icon: Mail, external: false },
    {
      href: `tel:${profile.phone.replace(/\s/g, '')}`,
      label: profile.phone,
      icon: Phone,
      external: false,
    },
    { href: profile.links.github, label: 'GitHub', icon: GithubIcon, external: true },
    { href: profile.links.linkedin, label: 'LinkedIn', icon: LinkedinIcon, external: true },
  ].filter((link) => link.href)

  return (
    <footer id="contact" className="border-border relative mt-32 overflow-hidden border-t">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="relative mx-auto max-w-6xl px-6 pt-20 pb-10">
        <p className="text-brand font-mono text-xs tracking-widest uppercase">// Contact</p>
        <h2 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
          Let&apos;s build
          <br />
          <span className="text-gradient">something that works.</span>
        </h2>
        <a
          href={`mailto:${profile.email}`}
          className="bg-brand text-brand-ink hover:bg-brand/90 mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors"
        >
          이메일 보내기
          <ArrowUpRight className="size-4" />
        </a>

        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {links.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="border-border bg-card/40 hover:border-brand/40 hover:bg-card group flex items-center gap-3 rounded-xl border px-4 py-3.5 text-sm transition-colors"
              >
                <link.icon className="text-muted-foreground group-hover:text-brand size-4 shrink-0 transition-colors" />
                <span className="text-muted-foreground group-hover:text-foreground min-w-0 truncate transition-colors">
                  {link.label}
                </span>
              </a>
            </li>
          ))}
        </ul>

        <div className="text-muted-foreground/70 mt-16 flex flex-col justify-between gap-2 font-mono text-xs sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {profile.nameEn}
          </p>
          <p>Built with React · TypeScript · Tailwind</p>
        </div>
      </div>
    </footer>
  )
}
