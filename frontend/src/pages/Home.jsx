import { ArrowRight, FileKey2, Gauge, ScanEye, ShieldAlert, Users2 } from "lucide-react";
import { Link } from "react-router-dom";
import Logo from "../components/ui/Logo";
import LiveCipher from "../components/LiveCipher";

const COMPARE = [
  {
    job: "Encrypting a file",
    before: "AES-256-GCM",
    now: "XChaCha20-Poly1305",
    why: "A 192-bit nonce can be picked at random without ever repeating. AES-GCM's 96-bit nonce needs more care, and a repeat breaks it.",
  },
  {
    job: "Sharing the file key",
    before: "RSA-OAEP, 2048-bit",
    now: "X25519 + HKDF-SHA256",
    why: "Keys are 32 bytes instead of 294, a key pair is made in under a millisecond, and every wrap uses a fresh ephemeral key.",
  },
  {
    job: "Protecting your password",
    before: "PBKDF2-SHA256",
    now: "Argon2id",
    why: "Argon2id forces each guess to use 32 MiB of memory, which takes away the advantage of GPUs and custom hardware.",
  },
];

const KEPT = [
  "File contents, names and types are encrypted before upload.",
  "The server never receives your password or your decryption key.",
  "A changed byte in a stored file is detected when you open it.",
  "A shared file can be opened only by the person you chose.",
];
const NOT_KEPT = [
  "Who you are, when you upload, and how large a file is.",
  "Malicious JavaScript served to your browser could read what you open. Serve the app over HTTPS you trust.",
  "A forgotten password. There is no reset that keeps your files.",
  "A file a recipient already downloaded before you revoked access.",
];

function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-ink-950/75 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8" aria-label="Main">
        <Logo />
        <div className="hidden items-center gap-8 text-sm text-bone-dim md:flex">
          <a href="#how" className="hover:text-bone">How it works</a>
          <a href="#features" className="hover:text-bone">Features</a>
          <a href="#compare" className="hover:text-bone">Algorithms</a>
          <a href="#limits" className="hover:text-bone">Limits</a>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/login" className="btn btn-quiet">Sign in</Link>
          <Link to="/register" className="btn btn-brass !py-2.5">Create vault</Link>
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pt-24">
      <div>
        <h1 className="display text-[2.9rem] sm:text-[4.1rem] lg:text-[4.6rem]">
          Your files lock in your browser. <span className="text-bone-faint">Nobody else holds the key.</span>
        </h1>
        <p className="mt-7 max-w-[34rem] text-[1.08rem] leading-relaxed text-bone-dim">
          SecureVault encrypts every file on your device before it uploads. The server keeps ciphertext it cannot read, and you can share a file with one person without sharing a password.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to="/register" className="btn btn-brass !px-6 !py-3.5">Create your vault <ArrowRight size={17} /></Link>
          <a href="#how" className="btn btn-ghost !px-6 !py-3.5">See how it works</a>
        </div>
        <p className="mt-10 max-w-[34rem] text-sm leading-relaxed text-bone-faint">
          Built with XChaCha20-Poly1305 for files, X25519 with HKDF for keys, and Argon2id for passwords.
        </p>
      </div>
      <LiveCipher />
    </section>
  );
}

function How() {
  const steps = [
    ["Unlock", "Argon2id turns your password into two keys in your browser. One signs you in, the other opens your private key.", "client"],
    ["Encrypt", "Each file gets its own random key and is sealed with XChaCha20-Poly1305. Its name and type are sealed with the same key.", "client"],
    ["Wrap", "The file key is wrapped to your X25519 public key with HKDF, so only your private key can unwrap it.", "client"],
    ["Store", "The server saves the ciphertext and the wrapped key. It has nothing it can decrypt.", "server"],
  ];
  return (
    <section id="how" className="border-y border-[var(--line)] bg-ink-900/60">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <h2 className="display max-w-2xl text-[2.3rem] sm:text-5xl">What happens to a file when you upload it</h2>
        <ol className="mt-14 grid gap-px overflow-hidden rounded-[18px] border border-[var(--line)] bg-[var(--line)] md:grid-cols-4">
          {steps.map(([title, body, zone], i) => (
            <li key={title} className="bg-ink-900 p-6">
              <div className="flex items-center gap-2.5">
                <span className={`grid size-7 place-items-center rounded-full border text-sm font-semibold ${zone === "client" ? "border-sage/50 text-sage" : "border-steel/50 text-steel"}`}>{i + 1}</span>
                <h3 className="serif text-xl">{title}</h3>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-bone-dim">{body}</p>
              <p className={`mt-5 text-xs font-medium ${zone === "client" ? "text-sage" : "text-steel"}`}>
                {zone === "client" ? "Happens in your browser" : "Happens on the server"}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
      <h2 className="display max-w-2xl text-[2.3rem] sm:text-5xl">Private by default, shareable on purpose</h2>
      <div className="mt-14 grid gap-5 lg:grid-cols-6">
        <article className="panel p-7 lg:col-span-4">
          <Users2 className="text-brass" size={26} />
          <h3 className="serif mt-5 text-[1.7rem]">Share a file, not a password</h3>
          <p className="mt-3 max-w-xl leading-relaxed text-bone-dim">
            Pick a person by email. Your browser unwraps the file key, wraps it again for their public key, and uploads only that. They can open the file. Nobody else can, including the server.
          </p>
          <div className="well mono mt-6 grid gap-3 p-4 text-xs sm:grid-cols-2">
            <div><div className="text-bone-faint">Your fingerprint</div><div className="mt-1 text-sage">9F2A 71C0 B8E4 3D56 0A1B</div></div>
            <div><div className="text-bone-faint">Their fingerprint</div><div className="mt-1 text-brass-soft">C41E 5B07 92AD E3F8 6D20</div></div>
          </div>
          <p className="mt-3 text-xs text-bone-faint">Compare fingerprints out loud to be sure you are sharing with the right person.</p>
        </article>

        <article className="panel p-7 lg:col-span-2">
          <FileKey2 className="text-brass" size={26} />
          <h3 className="serif mt-5 text-[1.4rem]">Names are encrypted too</h3>
          <p className="mt-3 text-sm leading-relaxed text-bone-dim">The server stores an unreadable blob where “salary-slip.pdf” would be.</p>
        </article>

        <article className="panel p-7 lg:col-span-2">
          <ShieldAlert className="text-brass" size={26} />
          <h3 className="serif mt-5 text-[1.4rem]">Tampering is caught</h3>
          <p className="mt-3 text-sm leading-relaxed text-bone-dim">Every file carries a Poly1305 tag. Change one byte in storage and opening the file fails loudly.</p>
        </article>

        <article className="panel p-7 lg:col-span-2">
          <ScanEye className="text-brass" size={26} />
          <h3 className="serif mt-5 text-[1.4rem]">See the server’s view</h3>
          <p className="mt-3 text-sm leading-relaxed text-bone-dim">Open any file and compare what you see with the bytes the server actually stores.</p>
        </article>

        <article className="panel p-7 lg:col-span-2">
          <Gauge className="text-brass" size={26} />
          <h3 className="serif mt-5 text-[1.4rem]">Measure it yourself</h3>
          <p className="mt-3 text-sm leading-relaxed text-bone-dim">Run the old AES and RSA setup against the new one on your own device and read the numbers.</p>
        </article>
      </div>
    </section>
  );
}

function Compare() {
  return (
    <section id="compare" className="border-y border-[var(--line)] bg-ink-900/60">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <h2 className="display max-w-3xl text-[2.3rem] sm:text-5xl">Why we moved on from AES and RSA</h2>
        <p className="mt-5 max-w-2xl leading-relaxed text-bone-dim">
          AES-256-GCM and RSA are not broken. We chose newer primitives that are harder to misuse and smaller to store, and we measured the cost honestly.
        </p>
        <div className="mt-12 overflow-hidden rounded-[18px] border border-[var(--line)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink-800 text-bone-dim">
              <tr>
                <th className="px-5 py-4 font-medium">Job</th>
                <th className="px-5 py-4 font-medium">Before</th>
                <th className="px-5 py-4 font-medium">Now</th>
                <th className="hidden px-5 py-4 font-medium md:table-cell">Why it changed</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr key={row.job} className="border-t border-[var(--line)] align-top">
                  <td className="px-5 py-5 font-medium">{row.job}</td>
                  <td className="px-5 py-5 text-bone-faint line-through decoration-bone-faint/50">{row.before}</td>
                  <td className="px-5 py-5 font-semibold text-brass-soft">{row.now}</td>
                  <td className="hidden max-w-sm px-5 py-5 leading-relaxed text-bone-dim md:table-cell">{row.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-5 text-sm text-bone-faint">
          Trade-off: in the browser, AES-GCM uses built-in hardware acceleration and encrypts large files faster than XChaCha20 written in JavaScript. The Benchmark tab in your dashboard shows the exact gap on your machine.
        </p>
      </div>
    </section>
  );
}

function Limits() {
  return (
    <section id="limits" className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
      <h2 className="display max-w-2xl text-[2.3rem] sm:text-5xl">What it protects, and what it cannot</h2>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <div>
          <h3 className="serif text-2xl text-sage">Protected</h3>
          <ul className="mt-5 space-y-3.5">
            {KEPT.map((t) => <li key={t} className="flex gap-3 leading-relaxed text-bone-dim"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-sage" />{t}</li>)}
          </ul>
        </div>
        <div>
          <h3 className="serif text-2xl text-danger">Not protected</h3>
          <ul className="mt-5 space-y-3.5">
            {NOT_KEPT.map((t) => <li key={t} className="flex gap-3 leading-relaxed text-bone-dim"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-danger" />{t}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center">
        <h2 className="display max-w-xl text-[2.3rem] sm:text-5xl">Lock your first file in under a minute.</h2>
        <Link to="/register" className="btn btn-brass !px-7 !py-4 text-base">Create your vault <ArrowRight size={18} /></Link>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="backdrop min-h-screen">
      <Nav />
      <main>
        <Hero />
        <How />
        <Features />
        <Compare />
        <Limits />
        <Closing />
      </main>
      <footer className="border-t border-[var(--line)] px-5 py-8 text-center text-xs text-bone-faint">
        SecureVault is a learning project and has not had an independent security review.
      </footer>
    </div>
  );
}
