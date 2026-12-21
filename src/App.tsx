import { Moon, Sun } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { Suspense, useEffect } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router';
import { ALGORITHMS } from './algorithms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TooltipProvider } from './components/ui/tooltip';
import { setCharacterKeys, useCharacterKeys } from './lib/shortcuts';
import { useTheme } from './lib/useTheme';
import { cn } from './lib/utils';

const GROUPS = [...new Set(ALGORITHMS.map((a) => a.group))];
const PLAYER_KEYS = [
  ['Space', 'play or pause'],
  ['← →', 'one step'],
  ['Home End', 'first, last'],
  ['+ −', 'speed'],
];

function Rail() {
  const { dark, toggle } = useTheme();
  const characterKeys = useCharacterKeys();
  const { pathname } = useLocation();
  const page = ALGORITHMS.find((a) => pathname === `/algorithm/${a.slug}`);
  return (
    <nav
      aria-label="Algorithms"
      className="on-rail flex shrink-0 items-center gap-1 overflow-x-auto bg-rail px-2 py-2 text-white lg:w-52 lg:flex-col lg:items-stretch lg:gap-6 lg:overflow-visible lg:px-3 lg:py-5"
    >
      <Link
        to="/"
        className="flex shrink-0 items-center gap-2.5 rounded-md px-2 font-semibold tracking-tight lg:text-lg"
      >
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
          <path d="M12 1a11 11 0 0 1 11 11h-6a5 5 0 0 0-5-5z" fill="#f7be16" />
          <path d="M23 12a11 11 0 0 1-11 11v-6a5 5 0 0 0 5-5z" fill="#ff7f69" />
          <path d="M12 23a11 11 0 0 1 0-22v6a5 5 0 0 0 0 10z" fill="#fff" />
        </svg>
        <span className="sr-only sm:not-sr-only">algoviz</span>
      </Link>
      {GROUPS.map((group) => (
        <div key={group} className="flex shrink-0 gap-1 lg:block">
          <h2 className="mb-1.5 hidden px-2 text-xs font-medium text-white/80 lg:block">{group}</h2>
          <ul className="flex gap-1 lg:flex-col">
            {ALGORITHMS.filter((a) => a.group === group).map((a) => (
              <li key={a.slug}>
                <NavLink
                  to={`/algorithm/${a.slug}`}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-md px-2 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 lg:px-2.5 lg:py-2',
                      isActive ? 'bg-white text-[#12182b]' : 'hover:bg-rail-hover',
                    )
                  }
                >
                  {a.name}
                  <span className="hidden text-xs font-normal opacity-80 lg:block">{a.hint}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <dl className="mt-auto hidden grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-2 text-xs lg:grid">
        {[...PLAYER_KEYS, ...(page?.keys ?? [])].map(([key, what]) => (
          <div key={key} className="contents">
            <dt className="font-mono">{key}</dt>
            <dd className="text-white/80">{what}</dd>
          </div>
        ))}
      </dl>
      <label className="hidden items-center gap-2 px-2 text-xs lg:flex">
        <input
          type="checkbox"
          className="size-4 accent-white"
          checked={characterKeys}
          onChange={(e) => setCharacterKeys(e.target.checked)}
        />
        Letter and number keys
      </label>
      <button
        type="button"
        onClick={toggle}
        className="ml-auto flex shrink-0 items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors duration-150 hover:bg-rail-hover lg:ml-0"
      >
        {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        <span className="sr-only lg:not-sr-only">{dark ? 'Light theme' : 'Dark theme'}</span>
      </button>
    </nav>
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
