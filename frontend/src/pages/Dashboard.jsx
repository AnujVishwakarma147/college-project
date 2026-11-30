import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { Folder, Gauge, KeyRound, LockKeyhole, LogOut, ScanEye, Unlock, Upload, Users2, Workflow } from "lucide-react";
import Logo from "../components/ui/Logo";
import FilesTab from "../components/dashboard/FilesTab";
import SharedTab from "../components/dashboard/SharedTab";
import ServerViewTab from "../components/dashboard/ServerViewTab";
import FlowTab from "../components/dashboard/FlowTab";
import BenchmarkTab from "../components/dashboard/BenchmarkTab";
import UnlockModal from "../components/dashboard/UnlockModal";
import ShareModal from "../components/dashboard/ShareModal";
import {
  decryptFile, decryptMeta, encryptFile, fingerprint, importPublicKey, unwrapFileKey,
} from "../utils/crypto";
import { clearSession, formatSize, readSession, request } from "../lib/api";
import { clearSecretKey, getSecretKey, setSecretKey, subscribeKeyring } from "../lib/keyring";

const MAX_BYTES = 20 * 1024 * 1024;

const TABS = [
  { id: "files", label: "My files", icon: Folder },
  { id: "shared", label: "Shared with me", icon: Users2 },
  { id: "server", label: "Server view", icon: ScanEye },
  { id: "flow", label: "How it works", icon: Workflow },
  { id: "bench", label: "Benchmark", icon: Gauge },
];

// Read names/types only when the private key is available.
function decodeAll(items, secretKey) {
  return items.map((item) => {
    const base = { ...item, date: new Date(item.createdAt || item.sharedAt).toLocaleDateString() };
    if (!secretKey) return base;
    try {
      const fileKey = unwrapFileKey(item.encryptedFileKey, secretKey);
      const meta = decryptMeta(item.encryptedMeta, fileKey);
      fileKey.fill(0);
      return { ...base, name: meta.name, meta };
    } catch {
      return { ...base, name: "Unreadable file" };
    }
  });
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { token, user } = readSession();
  const secretKey = useSyncExternalStore(subscribeKeyring, getSecretKey);
  const unlockRequest = useRef(null);

  const [tab, setTab] = useState("files");
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [timings, setTimings] = useState([]);
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [sharing, setSharing] = useState(null);

  const call = useCallback((path, options) => request(path, { token, ...options }), [token]);

  const refresh = useCallback(async () => {
    const [mine, theirs] = await Promise.all([
      call("/api/files").then((r) => r.json()),
      call("/api/files/shared").then((r) => r.json()),
    ]);
    setOwned(mine.files);
    setShared(theirs.files);
  }, [call]);

  useEffect(() => {
    let active = true;
    refresh().catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [refresh]);

  const items = useMemo(() => decodeAll(owned, secretKey), [owned, secretKey]);
  const sharedItems = useMemo(() => decodeAll(shared, secretKey), [shared, secretKey]);

  // Ask for the password only when something needs the private key.
  const ensureKey = useCallback(() => {
    const existing = getSecretKey();
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      unlockRequest.current = { resolve, reject };
      setUnlocking(true);
    });
  }, []);

  const handleUnlocked = (key) => {
    setSecretKey(key);
    setUnlocking(false);
    unlockRequest.current?.resolve(key);
    unlockRequest.current = null;
  };
  const handleUnlockClosed = () => {
    setUnlocking(false);
    unlockRequest.current?.reject(new Error("Unlock cancelled"));
    unlockRequest.current = null;
  };

  const guard = (fn) => async (...args) => {
    setError("");
    setNotice("");
    try {
      await fn(...args);
    } catch (err) {
      if (err.message !== "Unlock cancelled") setError(err.message || "Something went wrong.");
    }
  };

  const handleUpload = guard(async (file) => {
    if (file.size > MAX_BYTES) throw new Error("That file is larger than 20 MB.");
    if (!user?.publicKey) throw new Error("No encryption key is linked to this account.");
    setBusy(true);
    try {
      const t0 = performance.now();
      const sealed = await encryptFile(file, importPublicKey(user.publicKey));
      const t1 = performance.now();
      const body = new FormData();
      body.append("file", sealed.encryptedBlob, "encrypted.bin");
      body.append("encryptedMeta", sealed.encryptedMeta);
      body.append("encryptedFileKey", sealed.encryptedFileKey);
      await call("/api/files/upload", { method: "POST", body });
      const t2 = performance.now();
      setTimings((list) => [...list, { name: file.name, size: formatSize(file.size), encryptMs: Math.round(t1 - t0), uploadMs: Math.round(t2 - t1) }]);
      await refresh();
      setNotice(`“${file.name}” was encrypted and uploaded.`);
    } finally {
      setBusy(false);
    }
  });

  const handleDownload = guard(async (file) => {
    setActiveId(file.id);
    try {
      const key = await ensureKey();
      const detail = (await (await call(`/api/files/${file.id}/metadata`)).json()).file;
      const fileKey = unwrapFileKey(detail.encryptedFileKey, key);
      const meta = decryptMeta(detail.encryptedMeta, fileKey);
      const encrypted = await (await call(`/api/files/${file.id}/content`)).blob();
      const blob = await decryptFile(encrypted, fileKey, meta.type);
      fileKey.fill(0);
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement("a"), { href: url, download: meta.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setActiveId(null);
    }
  });

  const handleDelete = guard(async (file) => {
    if (!window.confirm(`Delete ${file.name || "this encrypted file"}? This also removes access for anyone you shared it with.`)) return;
    await call(`/api/files/${file.id}`, { method: "DELETE" });
    await refresh();
  });

  const handleShare = guard(async (file) => {
    await ensureKey();
    setSharing(file);
  });

  const logout = () => {
    clearSecretKey();
    clearSession();
    navigate("/login", { replace: true });
  };

  const totalSize = owned.reduce((sum, f) => sum + f.size, 0);
  const sharedOut = owned.reduce((sum, f) => sum + (f.sharedWith || 0), 0);
  const unlocked = Boolean(secretKey);
  const current = TABS.find((t) => t.id === tab);

  return (
    <div className="backdrop min-h-screen lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="border-b border-[var(--line)] bg-ink-900/70 backdrop-blur-xl lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 lg:py-6"><Logo to="/dashboard" /></div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0" aria-label="Dashboard">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
              className={`flex items-center gap-3 whitespace-nowrap rounded-[10px] px-3.5 py-2.5 text-sm font-medium transition ${tab === id ? "bg-brass/12 text-brass-soft" : "text-bone-dim hover:bg-white/5 hover:text-bone"}`}>
              <Icon size={18} />
              {label}
              {id === "shared" && sharedItems.length > 0 && <span className="ml-auto rounded-full bg-steel/20 px-2 text-xs text-steel">{sharedItems.length}</span>}
            </button>
          ))}
        </nav>
        <div className="hidden border-t border-[var(--line)] p-4 lg:block">
          <p className="truncate text-sm font-semibold">{user?.name || "Your account"}</p>
          <p className="truncate text-xs text-bone-faint">{user?.email}</p>
          {user?.publicKey && (
            <div className="mt-3">
              <p className="flex items-center gap-1.5 text-xs text-bone-faint"><KeyRound size={12} /> Your fingerprint</p>
              <p className="mono mt-1 break-words text-[0.68rem] leading-relaxed text-sage">{fingerprint(user.publicKey)}</p>
            </div>
          )}
          <button onClick={logout} className="btn btn-ghost mt-4 w-full !py-2"><LogOut size={15} /> Sign out</button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="mx-auto flex max-w-5xl flex-col gap-5 px-5 pb-2 pt-8 sm:px-8 md:flex-row md:items-end md:justify-between lg:pt-12">
          <div>
            <h1 className="display text-[2.2rem] sm:text-[2.8rem]">{current.label}</h1>
            <p className="mt-2 text-bone-dim">Files are encrypted in your browser before they reach the server.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => (unlocked ? undefined : ensureKey().catch(() => {}))} disabled={unlocked}
              className={`btn ${unlocked ? "border border-sage/30 bg-sage/10 !text-sage" : "btn-ghost"}`}>
              {unlocked ? <Unlock size={16} /> : <LockKeyhole size={16} />}
              {unlocked ? "Vault unlocked" : "Unlock vault"}
            </button>
            <label className={`btn btn-brass cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
              <Upload size={16} /> {busy ? "Encrypting…" : "Upload file"}
              <input type="file" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); e.target.value = ""; }} />
            </label>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-5 pb-16 pt-6 sm:px-8">
          <dl className="panel mb-6 grid grid-cols-2 divide-[var(--line)] sm:grid-cols-4 sm:divide-x">
            {[
              ["Files", owned.length],
              ["Encrypted storage", formatSize(totalSize)],
              ["Shared out", sharedOut],
              ["Cipher", "XChaCha20"],
            ].map(([label, value]) => (
              <div key={label} className="px-5 py-4">
                <dt className="text-xs text-bone-faint">{label}</dt>
                <dd className="serif mt-1 text-2xl">{value}</dd>
              </div>
            ))}
          </dl>

          {error && <p role="alert" className="mb-5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
          {notice && <p role="status" className="mb-5 rounded-xl border border-sage/30 bg-sage/10 px-4 py-3 text-sm text-sage">{notice}</p>}

          {tab === "files" && (
            <FilesTab items={items} locked={!unlocked} onUnlock={() => ensureKey().catch(() => {})} onUpload={handleUpload} busy={busy}
              onDownload={handleDownload} onDelete={handleDelete} onShare={handleShare} activeId={activeId} />
          )}
          {tab === "shared" && <SharedTab items={sharedItems} locked={!unlocked} onUnlock={() => ensureKey().catch(() => {})} onDownload={handleDownload} activeId={activeId} />}
          {tab === "server" && <ServerViewTab items={items} call={call} secretKey={secretKey} onUnlock={() => ensureKey().catch(() => {})} />}
          {tab === "flow" && <FlowTab />}
          {tab === "bench" && <BenchmarkTab timings={timings} />}

          <p className="mt-10 text-center text-xs text-bone-faint">The server stores only ciphertext and wrapped keys. It never sees your password or your private key.</p>
          <button onClick={logout} className="btn btn-ghost mx-auto mt-6 flex lg:hidden"><LogOut size={15} /> Sign out</button>
        </main>
      </div>

      {unlocking && <UnlockModal user={user} onUnlocked={handleUnlocked} onClose={handleUnlockClosed} />}
      {sharing && <ShareModal file={sharing} user={user} call={call} ensureKey={ensureKey} onClose={() => setSharing(null)} onChanged={() => refresh().catch(() => {})} />}
    </div>
  );
}
