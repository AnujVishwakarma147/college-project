import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import AuthShell from "../components/ui/AuthShell";
import Progress from "../components/ui/Progress";
import { deriveAccountKeys, fromBase64, openPrivateKey } from "../utils/crypto";
import { json, request } from "../lib/api";
import { setSecretKey } from "../lib/keyring";

const STEPS = ["Fetching your key settings", "Deriving keys with Argon2id", "Signing in", "Unlocking your private key"];

export default function Login() {
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ email: "", password: "" });
  const busy = step >= 0;

  const change = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const email = form.email.trim().toLowerCase();
    if (!email || !form.password) return setError("Enter your email and password.");

    try {
      setStep(0);
      const kdf = await (await request(`/api/auth/kdf?email=${encodeURIComponent(email)}`)).json();

      setStep(1);
      const { wrapKey, authKey } = await deriveAccountKeys(form.password, fromBase64(kdf.kdfSalt), kdf.kdfParams);

      setStep(2);
      const data = await (await request("/api/auth/login", { method: "POST", ...json({ email, password: authKey }) })).json();

      setStep(3);
      const storage = remember ? localStorage : sessionStorage;
      (remember ? sessionStorage : localStorage).removeItem("token");
      (remember ? sessionStorage : localStorage).removeItem("user");
      storage.setItem("token", data.token);
      storage.setItem("user", JSON.stringify(data.user));
      try {
        setSecretKey(openPrivateKey(data.user, wrapKey));
      } catch {
        /* the dashboard will ask for the password again */
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in.");
      setStep(-1);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to open your vault."
      aside={{
        title: "Your password never travels the way you think.",
        body: "Argon2id turns it into two separate keys inside your browser. One signs you in. The other unlocks your files and is never sent anywhere.",
        points: [
          ["Memory-hard.", "Each guess costs an attacker 32 MiB of RAM, not just CPU time."],
          ["Split keys.", "The server sees a login key, never your decryption key."],
        ],
      }}
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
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
            <input id="password" type={show ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Your password" value={form.password} onChange={change} disabled={busy} />
            <button type="button" onClick={() => setShow(!show)} className="text-bone-faint hover:text-bone" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-bone-dim">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[var(--color-brass)]" />
          Keep me signed in on this device
        </label>

        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm text-danger">{error}</p>}
        {busy && <Progress steps={STEPS} current={step} />}

        <button type="submit" disabled={busy} className="btn btn-brass w-full !py-3.5">
          {busy ? "Signing in…" : "Sign in"}
          {!busy && <ArrowRight size={17} />}
        </button>
      </form>
      <p className="mt-7 text-center text-sm text-bone-dim">
        New here? <Link to="/register" className="font-semibold text-brass-soft hover:underline">Create a vault</Link>
      </p>
    </AuthShell>
  );
}
