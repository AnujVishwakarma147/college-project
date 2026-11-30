import Logo, { DialMark } from "./Logo";

function Dial() {
  const ticks = Array.from({ length: 72 }, (_, i) => i);
  return (
    <svg viewBox="0 0 400 400" className="dial-slow absolute -bottom-80 -left-24 h-[34rem] w-[34rem] opacity-[0.16]" aria-hidden="true">
      <circle cx="200" cy="200" r="190" fill="none" stroke="var(--color-bone)" strokeWidth="1.5" />
      <circle cx="200" cy="200" r="130" fill="none" stroke="var(--color-bone)" strokeWidth="1" />
      {ticks.map((i) => (
        <line key={i} x1="200" y1="10" x2="200" y2={i % 6 === 0 ? 38 : 24} stroke="var(--color-bone)" strokeWidth={i % 6 === 0 ? 2 : 1} transform={`rotate(${i * 5} 200 200)`} />
      ))}
    </svg>
  );
}

export default function AuthShell({ title, subtitle, aside, children }) {
  return (
    <div className="backdrop grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden border-r border-[var(--line)] p-12 lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <Dial />
        <div className="relative max-w-md">
          <h2 className="display text-[2.6rem] text-bone">{aside.title}</h2>
          <p className="mt-5 leading-relaxed text-bone-dim">{aside.body}</p>
          <ul className="mt-8 space-y-4 text-sm">
            {aside.points.map(([head, text]) => (
              <li key={head} className="flex gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brass" />
                <span className="text-bone-dim"><b className="font-semibold text-bone">{head}</b> {text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-bone-faint">Keys are generated and used only inside your browser.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[26rem]">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <div className="mb-8 flex items-center gap-3">
            <DialMark size={34} className="hidden sm:block" />
            <div>
              <h1 className="serif text-[2rem] leading-tight">{title}</h1>
              <p className="mt-1 text-sm text-bone-dim">{subtitle}</p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
