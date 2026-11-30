import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SIZES, STEPS } from "../../utils/benchmark";

// Validated for dark surfaces: lightness band, chroma and colour-blind separation all pass.
const OLD = "#6b9ae6";
const NEXT = "#cf8f1f";
const axis = { stroke: "#7d8e87", fontSize: 12, tickLine: false, axisLine: false };

const fmt = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : ms >= 10 ? `${ms.toFixed(0)} ms` : `${ms.toFixed(2)} ms`);

function verdict(r) {
  if (!r) return "—";
  const ratio = r.old / r.next;
  return ratio >= 1 ? `${ratio.toFixed(ratio >= 10 ? 0 : 1)}× faster` : `${(1 / ratio).toFixed(1 / ratio >= 10 ? 0 : 1)}× slower`;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[var(--line-strong)] bg-ink-900 px-3.5 py-2.5 text-sm shadow-xl">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-bone-dim">
          <i className="size-2.5 rounded-sm" style={{ background: p.color }} />
          {p.name}: <b className="text-bone">{fmt(p.value)}</b>
        </p>
      ))}
    </div>
  );
}

export default function BenchmarkTab({ timings }) {
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(-1);
  const [error, setError] = useState("");
  const done = Object.keys(results).length;

  const run = async () => {
    setError("");
    setResults({});
    try {
      for (let i = 0; i < STEPS.length; i++) {
        setRunning(i);
        await new Promise((r) => setTimeout(r, 30)); // let the UI paint
        const out = await STEPS[i].run();
        setResults((prev) => ({ ...prev, [STEPS[i].id]: out }));
      }
    } catch (err) {
      setError(err.message || "The benchmark could not finish in this browser.");
    } finally {
      setRunning(-1);
    }
  };

  const data = STEPS.filter((s) => results[s.id]).map((s) => ({ name: s.label, before: +results[s.id].old.toFixed(3), now: +results[s.id].next.toFixed(3) }));

  return (
    <section className="rise space-y-6">
      <div className="panel p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="serif text-xl">Old stack against new stack</h3>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-bone-dim">
              Runs on this device. Before: AES-256-GCM, RSA-OAEP 2048 and PBKDF2 (310,000 rounds) through the browser’s built-in crypto. Now: XChaCha20-Poly1305, X25519 with HKDF and Argon2id (32 MiB).
            </p>
          </div>
          <button onClick={run} disabled={running >= 0} className="btn btn-brass shrink-0">
            {running >= 0 ? <><Loader2 size={16} className="animate-spin" /> {STEPS[running].label}…</> : <><Play size={15} /> {done ? "Run again" : "Run benchmark"}</>}
          </button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm text-danger">{error}</p>}

        {data.length > 0 ? (
          <>
            <div className="mt-6 h-72" role="img" aria-label="Grouped bar chart comparing time in milliseconds for the old and new algorithms. The same numbers appear in the table below.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} barGap={2} margin={{ left: 0, right: 8 }}>
                  <CartesianGrid stroke="rgba(236,231,218,0.07)" vertical={false} />
                  <XAxis dataKey="name" {...axis} interval={0} tick={{ ...axis, fontSize: 11 }} />
                  <YAxis {...axis} scale="log" domain={[0.1, 2000]} ticks={[0.1, 1, 10, 100, 1000]} allowDataOverflow tickFormatter={(v) => (v >= 1000 ? "1 s" : `${v} ms`)} width={54} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(236,231,218,0.05)" }} />
                  <Legend wrapperStyle={{ color: "#aab5ad", fontSize: 12 }} />
                  <Bar dataKey="before" name="Before: AES · RSA · PBKDF2" fill={OLD} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="now" name="Now: XChaCha20 · X25519 · Argon2id" fill={NEXT} radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-xs text-bone-faint">Log scale, shorter is better. Each value is the median of several runs.</p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[28rem] text-left text-sm">
                <thead className="text-bone-faint"><tr><th className="py-2 pr-4 font-medium">Operation</th><th className="py-2 pr-4 font-medium">Before</th><th className="py-2 pr-4 font-medium">Now</th><th className="py-2 font-medium">Result</th></tr></thead>
                <tbody>
                  {STEPS.map((s) => (
                    <tr key={s.id} className="border-t border-[var(--line)]">
                      <td className="py-2.5 pr-4">{s.label}</td>
                      <td className="py-2.5 pr-4 text-bone-dim">{results[s.id] ? fmt(results[s.id].old) : "—"}</td>
                      <td className="py-2.5 pr-4 text-bone-dim">{results[s.id] ? fmt(results[s.id].next) : "—"}</td>
                      <td className={`py-2.5 font-semibold ${results[s.id] && results[s.id].old >= results[s.id].next ? "text-sage" : "text-brass-soft"}`}>{verdict(results[s.id])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="well mt-6 px-5 py-10 text-center text-sm text-bone-dim">{running >= 0 ? "Running. Argon2id takes about a second." : "Press Run benchmark to measure both stacks on this device."}</p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel p-6">
          <h3 className="serif text-xl">What gets stored</h3>
          <p className="mt-1 text-sm text-bone-dim">Size of the key material the server keeps per user and per file.</p>
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-bone-faint"><tr><th className="py-2 font-medium">Item</th><th className="py-2 font-medium">Before</th><th className="py-2 font-medium">Now</th></tr></thead>
            <tbody>
              {Object.values(SIZES).map((s) => (
                <tr key={s.label} className="border-t border-[var(--line)]"><td className="py-2.5">{s.label}</td><td className="py-2.5 text-bone-dim">{s.old} B</td><td className="py-2.5 font-semibold text-brass-soft">{s.next} B</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs leading-relaxed text-bone-faint">The wrapped key is larger now because it carries its own ephemeral public key and nonce. That is what lets each wrap use fresh randomness.</p>
        </div>

        <div className="panel p-6">
          <h3 className="serif text-xl">Your uploads this session</h3>
          <p className="mt-1 text-sm text-bone-dim">Measured on each upload you make while this tab is open.</p>
          {timings.length ? (
            <table className="mt-4 w-full text-left text-sm">
              <thead className="text-bone-faint"><tr><th className="py-2 font-medium">File</th><th className="py-2 font-medium">Size</th><th className="py-2 font-medium">Encrypt</th><th className="py-2 font-medium">Upload</th></tr></thead>
              <tbody>
                {timings.map((t, i) => (
                  <tr key={i} className="border-t border-[var(--line)]">
                    <td className="max-w-[9rem] truncate py-2.5">{t.name}</td><td className="py-2.5 text-bone-dim">{t.size}</td>
                    <td className="py-2.5 text-brass-soft">{t.encryptMs} ms</td><td className="py-2.5 text-bone-dim">{t.uploadMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="well mt-4 px-4 py-8 text-center text-sm text-bone-dim">Upload a file to see how long encryption takes next to the network upload.</p>
          )}
        </div>
      </div>
    </section>
  );
}
