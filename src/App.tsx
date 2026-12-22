import { ChevronDown, Moon, Sun } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router';
import { ALGORITHMS, GROUPS } from './algorithms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TooltipProvider } from './components/ui/tooltip';
import { setCharacterKeys, useCharacterKeys } from './lib/shortcuts';
import { useTheme } from './lib/useTheme';
import { cn } from './lib/utils';

const PLAYER_KEYS = [
  ['Space', 'play or pause'],
  ['← →', 'one step'],
  ['Home End', 'first, last'],
  ['+ −', 'speed'],
];

function Logo() {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center gap-2.5 rounded-md px-2 font-semibold tracking-tight lg:text-lg"
    >
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path d="M12 1a11 11 0 0 1 11 11h-6a5 5 0 0 0-5-5z" fill="#f7be16" />
        <path d="M23 12a11 11 0 0 1-11 11v-6a5 5 0 0 0-5-5z" fill="#ff7f69" />
        <path d="M12 23a11 11 0 0 1 0-22v6a5 5 0 0 0 0 10z" fill="#fff" />
      </svg>
      algoviz
    </Link>
  );
}

/** Every algorithm, by group. The menu on wide screens, a sheet on phones. */
function AlgorithmList({ onPick }: { onPick?: () => void }) {
  return GROUPS.filter((g) => ALGORITHMS.some((a) => a.group === g)).map((group) => (
    <div key={group}>
      <h2 className="mb-1 px-2 text-xs font-medium text-white/80">{group}</h2>
      <ul className="grid grid-cols-2 gap-0.5 sm:grid-cols-3 lg:grid-cols-1">
        {ALGORITHMS.filter((a) => a.group === group).map((a) => (
          <li key={a.slug}>
            <NavLink
              to={`/algorithm/${a.slug}`}
              onClick={onPick}
              title={a.hint}
              className={({ isActive }) =>
                cn(
                  'group block rounded-md px-2 py-1.5 text-sm font-medium transition-colors duration-150 lg:px-2.5',
                  isActive ? 'bg-white text-[#12182b]' : 'hover:bg-rail-hover',
                )
              }
            >
              {a.name}
              <span className="hidden text-xs font-normal opacity-80 group-aria-[current=page]:block">
                {a.hint}
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  ));
}

function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      className="flex shrink-0 items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors duration-150 hover:bg-rail-hover"
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      <span className="sr-only lg:not-sr-only">{dark ? 'Light theme' : 'Dark theme'}</span>
    </button>
  );
}

function Rail() {
  const characterKeys = useCharacterKeys();
  const { pathname } = useLocation();
  const page = ALGORITHMS.find((a) => pathname === `/algorithm/${a.slug}`);
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Phones: one bar, the list opens as a sheet under it. */}
      <nav
        aria-label="Algorithms"
        className="on-rail sticky top-0 z-30 bg-rail text-white lg:hidden"
      >
        <div className="flex items-center gap-1 px-2 py-2">
          <Logo />
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="ml-1 flex min-w-0 items-center gap-1 rounded-md bg-white/10 px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 hover:bg-rail-hover"
          >
            <span className="truncate">{page?.name ?? 'Algorithms'}</span>
            <ChevronDown
              className={cn(
                'size-4 shrink-0 transition-transform duration-200',
                open && 'rotate-180',
              )}
              aria-hidden
            />
          </button>
          <span className="ml-auto">
            <ThemeButton />
          </span>
        </div>
        {open && (
          <div className="flex max-h-[75dvh] flex-col gap-4 overflow-y-auto border-t border-white/20 px-2 pt-3 pb-5">
            <AlgorithmList onPick={() => setOpen(false)} />
          </div>
        )}
      </nav>
      <nav
        aria-label="Algorithms"
        className="on-rail hidden w-56 shrink-0 flex-col gap-4 bg-rail py-5 text-white lg:flex"
      >
        <div className="px-3">
          <Logo />
        </div>
        <div className="flex min-h-0 flex-1 [scrollbar-width:thin] flex-col gap-4 overflow-y-auto px-3">
          <AlgorithmList />
        </div>
        <div className="flex flex-col gap-3 px-3">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-2 text-xs">
            {[...PLAYER_KEYS, ...(page?.keys ?? [])].map(([key, what]) => (
              <div key={key} className="contents">
                <dt className="font-mono">{key}</dt>
                <dd className="text-white/80">{what}</dd>
              </div>
            ))}
          </dl>
          <label className="flex items-center gap-2 px-2 text-xs">
            <input
              type="checkbox"
              className="size-4 accent-white"
              checked={characterKeys}
              onChange={(e) => setCharacterKeys(e.target.checked)}
            />
            Letter and number keys
          </label>
          <ThemeButton />
        </div>
      </nav>
    </>
  );
}

function AlgorithmRoute() {
  const { slug } = useParams();
  const entry = ALGORITHMS.find((a) => a.slug === slug);
  useEffect(() => {
    document.title = entry ? `${entry.name} · algoviz` : 'algoviz';
  }, [entry]);
  if (!entry) return <NotFound />;
  return (
    <Suspense fallback={<p className="p-6 text-muted">Loading {entry.name}…</p>}>
      <ErrorBoundary key={entry.slug}>
        <entry.Page />
      </ErrorBoundary>
    </Suspense>
  );
}

function NotFound() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold">There is no such algorithm here</h1>
      <p className="mt-2 text-muted">
        Pick one from the menu, or{' '}
        <Link to="/algorithm/dijkstra" className="text-ink underline underline-offset-4">
          start with Dijkstra
        </Link>
        .
      </p>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={400}>
        <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
          <Rail />
          <main className="min-w-0 flex-1">
            <Routes>
              <Route path="/" element={<Navigate to="/algorithm/dijkstra" replace />} />
              <Route path="/algorithm/:slug" element={<AlgorithmRoute />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}
