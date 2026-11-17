import { scrollToId } from '../../lib/scroll'
import { Logo } from '../ui/Logo'

export function Footer() {
  return (
    <footer className="border-t border-zinc-200/70 bg-white py-12">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-zinc-500">
            Hosting, email, webdesign and AI in one sandbox. This page is an interactive prototype: every result is
            simulated in your browser.
          </p>
        </div>
        <nav aria-label="Footer" className="flex gap-10 text-sm">
          <ul className="flex flex-col gap-3">
            {[
              ['sandbox', 'Sandbox'],
              ['services', 'Services'],
              ['pro', 'Upgrade path'],
            ].map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    scrollToId(id!)
                  }}
                  className="text-zinc-600 transition-colors hover:text-ink"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mx-auto mt-10 w-full max-w-6xl px-5 text-xs text-zinc-400 sm:px-8">© 2026 Oikio. Prototype build.</p>
    </footer>
  )
}
