import { Link } from "react-router-dom";

// A combination-lock dial: tick ring, bone outline, brass keyhole.
export function DialMark({ size = 30, className = "" }) {
  const ticks = Array.from({ length: 24 }, (_, i) => i);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="22" stroke="var(--color-bone)" strokeOpacity="0.55" strokeWidth="1.5" />
      {ticks.map((i) => (
        <line
          key={i}
          x1="24" y1="4.5" x2="24" y2={i % 6 === 0 ? 9 : 7}
          stroke="var(--color-bone)" strokeOpacity={i % 6 === 0 ? 0.9 : 0.4} strokeWidth="1.2" strokeLinecap="round"
          transform={`rotate(${i * 15} 24 24)`}
        />
      ))}
      <circle cx="24" cy="22" r="4.6" fill="var(--color-brass)" />
      <path d="M22 25.5 L26 25.5 L27 34 L21 34 Z" fill="var(--color-brass)" />
    </svg>
  );
}

export default function Logo({ to = "/", size = 30 }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="SecureVault home">
      <DialMark size={size} />
      <span className="serif text-[1.35rem] leading-none tracking-tight">SecureVault</span>
    </Link>
  );
}
