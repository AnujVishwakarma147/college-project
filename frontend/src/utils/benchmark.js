// Old vs new: measures the original SecureVault stack (AES-256-GCM, RSA-OAEP
// 2048, PBKDF2) against the new one (XChaCha20-Poly1305, X25519 + HKDF,
// Argon2id). Both run on this device, in this browser, so the numbers are real.
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { DEFAULT_KDF_PARAMS, generateKeyPair, unwrapFileKey, wrapFileKey } from "./crypto.js";
import { argon2id } from "./kdf.js";

const subtle = globalThis.crypto.subtle;
const now = () => performance.now();
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function time(fn, runs = 3) {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const start = now();
    await fn();
    samples.push(now() - start);
  }
  return median(samples);
}

const fill = (size) => {
  const data = new Uint8Array(size);
  for (let offset = 0; offset < size; offset += 65536) {
    globalThis.crypto.getRandomValues(data.subarray(offset, Math.min(offset + 65536, size)));
  }
  return data;
};

export const bench = {
  async fileEncryption(sizeMB) {
    const data = fill(sizeMB * 1024 * 1024);
    const aesKey = await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const key = randomBytes(32);
    const aes = await time(async () => {
      await subtle.encrypt({ name: "AES-GCM", iv: globalThis.crypto.getRandomValues(new Uint8Array(12)) }, aesKey, data);
    });
    const xchacha = await time(async () => {
      xchacha20poly1305(key, randomBytes(24)).encrypt(data);
    });
    return { old: aes, next: xchacha };
  },

  async keyGeneration() {
    const rsa = await time(
      () => subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["wrapKey", "unwrapKey"]),
      3
    );
    const x = await time(async () => x25519.keygen(), 20);
    return { old: rsa, next: x };
  },

  async keyWrapping() {
    const rsaPair = await subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["wrapKey", "unwrapKey"]);
    const fileKey = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
    const xPair = generateKeyPair();
    const rawKey = randomBytes(32);
    const rsa = await time(async () => {
      const wrapped = await subtle.wrapKey("raw", fileKey, rsaPair.publicKey, { name: "RSA-OAEP" });
      await subtle.unwrapKey("raw", wrapped, rsaPair.privateKey, { name: "RSA-OAEP" }, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    }, 5);
    const x = await time(async () => {
      unwrapFileKey(wrapFileKey(rawKey, xPair.publicKey), xPair.secretKey);
    }, 20);
    return { old: rsa, next: x };
  },

  async passwordHashing() {
    const salt = randomBytes(16);
    const base = await subtle.importKey("raw", new TextEncoder().encode("benchmark-password"), "PBKDF2", false, ["deriveBits"]);
    const pbkdf2 = await time(() => subtle.deriveBits({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, 256), 3);
    const argon = await time(() => argon2id(new TextEncoder().encode("benchmark-password"), salt, DEFAULT_KDF_PARAMS), 2);
    return { old: pbkdf2, next: argon };
  },
};

// Sizes of the artefacts that are stored on the server (bytes).
export const SIZES = {
  publicKey: { old: 294, next: 32, label: "Public key" },
  wrappedKey: { old: 256, next: 32 + 24 + 32 + 16, label: "Wrapped file key" },
  nonce: { old: 12, next: 24, label: "Nonce / IV" },
};

export const STEPS = [
  { id: "enc1", label: "Encrypt 1 MB", unit: "ms", run: () => bench.fileEncryption(1) },
  { id: "enc10", label: "Encrypt 10 MB", unit: "ms", run: () => bench.fileEncryption(10) },
  { id: "keygen", label: "Generate key pair", unit: "ms", run: () => bench.keyGeneration() },
  { id: "wrap", label: "Wrap + unwrap file key", unit: "ms", run: () => bench.keyWrapping() },
  { id: "kdf", label: "Hash password", unit: "ms", run: () => bench.passwordHashing() },
];
