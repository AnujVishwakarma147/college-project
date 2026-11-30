import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, User } from "lucide-react";
import AuthShell from "../components/ui/AuthShell";
import Progress from "../components/ui/Progress";
import {
  DEFAULT_KDF_PARAMS, deriveAccountKeys, exportPublicKey, generateKeyPair, randomSalt, sealPrivateKey, toBase64,
} from "../utils/crypto";
import { json, request } from "../lib/api";
import { setSecretKey } from "../lib/keyring";

const STEPS = ["Deriving keys with Argon2id", "Generating your X25519 key pair", "Sealing the private key", "Creating your account"];

function strength(password) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}
const STRENGTH = [
  ["Too short", "bg-danger"], ["Weak", "bg-danger"], ["Fair", "bg-brass"], ["Good", "bg-brass-soft"], ["Strong", "bg-sage"],
];

export default function Register() {
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", ack: false });
  const busy = step >= 0;
  const score = useMemo(() => strength(form.password), [form.password]);

  const change = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const email = form.email.trim().toLowerCase();
    if (!form.name.trim() || !email || !form.password) return setError("Fill in every field.");
    if (form.password.length < 8) return setError("Use at least 8 characters for your password.");
    if (form.password !== form.confirm) return setError("The two passwords do not match.");
    if (!form.ack) return setError("Confirm that you understand a lost password cannot be recovered.");

    try {
      setStep(0);
      const salt = randomSalt();
      const { wrapKey, authKey } = await deriveAccountKeys(form.password, salt, DEFAULT_KDF_PARAMS);

      setStep(1);
      const { secretKey, publicKey } = generateKeyPair();

      setStep(2);
      const sealed = sealPrivateKey(secretKey, wrapKey);

      setStep(3);
      const data = await (
        await request("/api/auth/register", {
          method: "POST",
          ...json({
            name: form.name.trim(),
            email,
            password: authKey,
            publicKey: exportPublicKey(publicKey),
            ...sealed,
            kdfSalt: toBase64(salt),
            kdfParams: DEFAULT_KDF_PARAMS,
          }),
        })
      ).json();

      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify(data.user));
      setSecretKey(secretKey);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Could not create the account.");
      setStep(-1);
    }
  };

  return (
    <AuthShell
      title="Create your vault"
      subtitle="Takes a few seconds. Your keys are made in this browser."
      aside={{
        title: "A key pair that only you can open.",
        body: "When you sign up, your browser creates an X25519 key pair and locks the private half with a key derived from your password.",
        points: [
          ["XChaCha20-Poly1305", "encrypts each file with its own random key."],
          ["X25519 + HKDF", "wraps that key for you, or for anyone you share with."],
          ["No recovery.", "Nobody, including us, can reset a lost password and keep your files."],
        ],
      }}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="name" className="label">Full name</label>
          <div className="field">
            <User size={17} className="text-bone-faint" />
            <input id="name" name="name" autoComplete="name" placeholder="Your name" value={form.name} onChange={change} disabled={busy} />
          </div>
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <div className="field">
            <Mail size={17} className="text-bone-faint" />
            <input id="email" type="email" name="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={change} disabled={busy} />
          </div>
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <div className="field">
            <LockKeyhole size={17} className="text-bone-faint" />
            <input id="password" type={show ? "text" : "password"} name="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={change} disabled={busy} />
            <button type="button" onClick={() => setShow(!show)} className="text-bone-faint hover:text-bone" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {form.password && (
            <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
              <div className="flex flex-1 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className={`h-1 flex-1 rounded-full ${score >= n ? STRENGTH[score][1] : "bg-ink-600"}`} />
                ))}
              </div>
              <span className="w-16 text-right text-xs text-bone-dim">{STRENGTH[score][0]}</span>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="confirm" className="label">Confirm password</label>
          <div className="field">
            <LockKeyhole size={17} className="text-bone-faint" />
            <input id="confirm" type={show ? "text" : "password"} name="confirm" autoComplete="new-password" placeholder="Repeat your password" value={form.confirm} onChange={change} disabled={busy} />
          </div>
        </div>
        <label className="flex items-start gap-2.5 text-sm leading-snug text-bone-dim">
          <input type="checkbox" name="ack" checked={form.ack} onChange={change} className="mt-0.5 size-4 shrink-0 accent-[var(--color-brass)]" />
          I understand that if I forget my password, my encrypted files cannot be recovered.
        </label>

        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm text-danger">{error}</p>}
        {busy && <Progress steps={STEPS} current={step} />}

        <button type="submit" disabled={busy} className="btn btn-brass w-full !py-3.5">
          {busy ? "Creating your vault…" : "Create vault"}
          {!busy && <ArrowRight size={17} />}
        </button>
      </form>
      <p className="mt-7 text-center text-sm text-bone-dim">
        Already have a vault? <Link to="/login" className="font-semibold text-brass-soft hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
