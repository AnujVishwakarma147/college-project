// Argon2id runs in a Web Worker so the page stays smooth while the
// memory-hard hash is computed. In Node (tests) it runs directly.
import { argon2id as argon2idSync } from "@noble/hashes/argon2.js";

let worker;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./kdf.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    };
  }
  return worker;
}

export function argon2id(password, salt, { m, t, p }) {
  if (typeof Worker === "undefined") {
    return Promise.resolve(argon2idSync(password, salt, { m, t, p, dkLen: 32 }));
  }
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, password, salt, m, t, p });
  });
}
