import { useEffect, useMemo, useState } from "react";
import { ReactFlow, MarkerType } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Play, RotateCcw } from "lucide-react";

const FLOWS = {
  upload: {
    blurb: "A fresh key for every file, wrapped to your public key.",
    steps: [
      { title: "Your file", sub: "Chosen in browser", zone: "client", note: "You pick a file. Nothing has left your device yet." },
      { title: "XChaCha20-Poly1305", sub: "Random key + nonce", zone: "client", note: "The browser makes a random 256-bit file key and seals the file and its name with it." },
      { title: "X25519 + HKDF", sub: "Wrap the file key", zone: "client", note: "An ephemeral X25519 key agrees a secret with your public key. HKDF turns it into a wrapping key for the file key." },
      { title: "Server API", sub: "JWT checked", zone: "server", note: "Only ciphertext and the wrapped key are sent. The server checks your login token and cannot read either." },
      { title: "Storage", sub: "MongoDB + disk or S3", zone: "server", note: "Ciphertext goes to disk or a private S3 bucket. Metadata goes to MongoDB." },
    ],
  },
  download: {
    blurb: "Only your private key can turn the wrapped key back into the file key.",
    steps: [
      { title: "Storage", sub: "MongoDB + disk or S3", zone: "server", note: "The server finds the ciphertext you are allowed to read." },
      { title: "Server API", sub: "JWT checked", zone: "server", note: "It returns ciphertext and the wrapped key addressed to you." },
      { title: "Argon2id", sub: "Unlock private key", zone: "client", note: "Your password is stretched with Argon2id to open your X25519 private key. This happens once per session." },
      { title: "X25519 + HKDF", sub: "Unwrap file key", zone: "client", note: "Your private key and the ephemeral public key rebuild the wrapping key, and the file key comes out." },
      { title: "Your file", sub: "Verified and saved", zone: "client", note: "XChaCha20-Poly1305 decrypts the file and checks the tag. A single changed byte makes it fail." },
    ],
  },
  share: {
    blurb: "Sharing re-wraps 32 bytes. The file itself is never re-encrypted or re-uploaded.",
    steps: [
      { title: "Find recipient", sub: "Public key lookup", zone: "server", note: "The server returns the recipient's X25519 public key. You compare fingerprints to be sure it is theirs." },
      { title: "Unwrap file key", sub: "With your private key", zone: "client", note: "Your browser recovers the file key from your own wrapped copy." },
      { title: "X25519 + HKDF", sub: "Wrap for recipient", zone: "client", note: "A new ephemeral key and the recipient's public key produce a wrapped copy only they can open." },
      { title: "Server API", sub: "Stores wrapped key", zone: "server", note: "The server saves one row linking file, recipient and wrapped key. It still cannot read any of it." },
      { title: "Recipient opens", sub: "With their private key", zone: "client", note: "They unwrap the key with their private key and decrypt the same stored ciphertext." },
    ],
  },
};

const COLORS = {
  client: { border: "#7fc8a0", glow: "rgba(127,200,160,0.35)", bg: "rgba(127,200,160,0.1)" },
  server: { border: "#8fa9d0", glow: "rgba(143,169,208,0.35)", bg: "rgba(143,169,208,0.1)" },
};

export default function FlowTab() {
  const [mode, setMode] = useState("upload");
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const { steps, blurb } = FLOWS[mode];

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      setActive((v) => {
        if (v >= steps.length - 1) { setPlaying(false); return v; }
        return v + 1;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [playing, steps.length]);

  const reset = () => { setPlaying(false); setActive(-1); };
  const play = () => { setActive(0); setPlaying(true); };

  const nodes = useMemo(() => steps.map((s, i) => {
    const c = COLORS[s.zone];
    const on = i <= active;
    return {
      id: String(i),
      position: { x: i * 230, y: 40 },
      draggable: false,
      data: { label: (<div><div style={{ fontWeight: 700, fontSize: 14 }}>{s.title}</div><div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>{s.sub}</div></div>) },
      style: {
        width: 176, padding: 14, borderRadius: 14, color: "#ece7da", textAlign: "center",
        border: `1.5px solid ${on ? c.border : "rgba(236,231,218,0.16)"}`,
        background: on ? c.bg : "rgba(236,231,218,0.03)",
        boxShadow: i === active ? `0 0 28px ${c.glow}` : "none",
        opacity: active === -1 || on ? 1 : 0.55, transition: "all 0.4s ease",
      },
      sourcePosition: "right", targetPosition: "left",
    };
  }), [steps, active]);

  const edges = useMemo(() => steps.slice(1).map((_, i) => ({
    id: `e${i}`, source: String(i), target: String(i + 1), animated: i < active,
    markerEnd: { type: MarkerType.ArrowClosed, color: i < active ? "#d4a64a" : "#476059" },
    style: { stroke: i < active ? "#d4a64a" : "#476059", strokeWidth: 2 },
  })), [steps, active]);

  return (
    <section className="rise panel p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="serif text-xl">How your file is protected</h3>
          <p className="mt-1 text-sm text-bone-dim">{blurb}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-[10px] border border-[var(--line-strong)] p-1 text-sm">
            {Object.keys(FLOWS).map((id) => (
              <button key={id} onClick={() => { setMode(id); reset(); }} className={`rounded-[7px] px-3.5 py-1.5 capitalize transition ${mode === id ? "bg-bone/15 text-bone" : "text-bone-dim hover:text-bone"}`}>{id}</button>
            ))}
          </div>
          <button onClick={play} className="btn btn-brass !py-2.5"><Play size={15} /> Play</button>
          <button onClick={reset} aria-label="Reset" className="btn btn-ghost !p-2.5"><RotateCcw size={15} /></button>
        </div>
      </div>

      <div className="mt-4 flex gap-5 text-xs text-bone-dim">
        <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-sage" />Your browser (keys live here)</span>
        <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-steel" />Server (ciphertext only)</span>
      </div>

      <div className="mt-2 h-64 w-full" aria-hidden="true">
        <ReactFlow key={mode} nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.1 }}
          nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} panOnDrag={false}
          zoomOnScroll={false} zoomOnPinch={false} zoomOnDoubleClick={false} preventScrolling={false} colorMode="dark" />
      </div>

      <div className="well min-h-16 p-4 text-sm text-bone-dim" aria-live="polite">
        {active === -1
          ? <>Press <b className="text-bone">Play</b> to watch the {mode} step by step.</>
          : <><b className="text-bone">Step {active + 1}: {steps[active].title}.</b> {steps[active].note}</>}
      </div>
    </section>
  );
}
