// ============================================================
// SecureVault v2 - Cryptography layer
//
//   File encryption     XChaCha20-Poly1305 (256-bit key, 192-bit nonce)
//   Key agreement       X25519 (ephemeral-static, "sealed box" style)
//   Key derivation      HKDF-SHA256 (for key agreement and key separation)
//   Password hashing    Argon2id (memory-hard, runs in a Web Worker)
//
// Everything runs in the browser. The server only ever stores ciphertext,
// public keys and wrapped (encrypted) keys.
// ============================================================

import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { argon2id } from "./kdf.js";

export const ALGORITHMS = {
  cipher: "XChaCha20-Poly1305",
  keyAgreement: "X25519",
  kdf: "HKDF-SHA256",
  passwordKdf: "Argon2id",
};

// OWASP-style Argon2id cost: 32 MiB of memory, 3 passes, 1 lane.
export const DEFAULT_KDF_PARAMS = { m: 32768, t: 3, p: 1 };

const NONCE_BYTES = 24;
const KEY_BYTES = 32;
const TAG_BYTES = 16;
const MAGIC = new Uint8Array([0x53, 0x56, 0x02, 0x00]); // "SV" + version 2
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- encoding helpers ----------

export function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

// ---------- 1. Password -> keys (Argon2id + HKDF) ----------

export function randomSalt() {
  return randomBytes(16);
}

/**
 * One password, two independent keys:
 *  - authKey  is sent to the server as the "password" (the server hashes it again)
 *  - wrapKey  protects the private key and NEVER leaves the browser
 * Because they come from HKDF with different labels, the server cannot
 * work backwards from authKey to wrapKey.
 */
export async function deriveAccountKeys(password, salt, params = DEFAULT_KDF_PARAMS) {
  if (!password || typeof password !== "string") throw new Error("A valid password is required.");
  const master = await argon2id(enc.encode(password), salt, params);
  const wrapKey = hkdf(sha256, master, salt, enc.encode("securevault/v2/private-key-wrap"), KEY_BYTES);
  const authKey = hkdf(sha256, master, salt, enc.encode("securevault/v2/server-auth"), KEY_BYTES);
  master.fill(0);
  return { wrapKey, authKey: bytesToHex(authKey) };
}

// ---------- 2. X25519 identity key pair ----------

export function generateKeyPair() {
  const { secretKey, publicKey } = x25519.keygen();
  return { secretKey, publicKey };
}

export const exportPublicKey = (publicKey) => toBase64(publicKey);
export const importPublicKey = (text) => {
  const bytes = fromBase64(text);
  if (bytes.length !== 32) throw new Error("Invalid public key.");
  return bytes;
};

/** Short, human-comparable fingerprint such as "A1B2 C3D4 E5F6 7890 1A2B". */
export function fingerprint(publicKey) {
  const bytes = typeof publicKey === "string" ? fromBase64(publicKey) : publicKey;
  return bytesToHex(sha256(bytes).slice(0, 10)).toUpperCase().match(/.{4}/g).join(" ");
}

// ---------- 3. Protect the private key with the password ----------

export function sealPrivateKey(secretKey, wrapKey) {
  const nonce = randomBytes(NONCE_BYTES);
  const sealed = xchacha20poly1305(wrapKey, nonce, enc.encode("securevault/v2/private-key")).encrypt(secretKey);
  return { encryptedPrivateKey: toBase64(sealed), keyNonce: toBase64(nonce) };
}

export function openPrivateKey({ encryptedPrivateKey, keyNonce }, wrapKey) {
  try {
    return xchacha20poly1305(wrapKey, fromBase64(keyNonce), enc.encode("securevault/v2/private-key")).decrypt(
      fromBase64(encryptedPrivateKey)
    );
  } catch {
    throw new Error("Wrong password. Your encryption key could not be unlocked.");
  }
}

// ---------- 4. Key wrapping: X25519 + HKDF + XChaCha20-Poly1305 ----------
// wrapped = ephemeralPublicKey (32) | nonce (24) | ciphertext (32 + 16 tag)

function wrapKeyMaterial(sharedSecret, ephemeralPublic, recipientPublic) {
  return hkdf(
    sha256,
    sharedSecret,
    concat(ephemeralPublic, recipientPublic),
    enc.encode("securevault/v2/file-key-wrap"),
    KEY_BYTES
  );
}

export function wrapFileKey(fileKey, recipientPublicKey) {
  const ephemeral = x25519.keygen();
  const shared = x25519.getSharedSecret(ephemeral.secretKey, recipientPublicKey);
  const kek = wrapKeyMaterial(shared, ephemeral.publicKey, recipientPublicKey);
  const nonce = randomBytes(NONCE_BYTES);
  const aad = concat(ephemeral.publicKey, recipientPublicKey);
  const sealed = xchacha20poly1305(kek, nonce, aad).encrypt(fileKey);
  kek.fill(0);
  shared.fill(0);
  return toBase64(concat(ephemeral.publicKey, nonce, sealed));
}

export function unwrapFileKey(wrapped, secretKey) {
  try {
    const bytes = fromBase64(wrapped);
    const ephemeralPublic = bytes.slice(0, 32);
    const nonce = bytes.slice(32, 32 + NONCE_BYTES);
    const sealed = bytes.slice(32 + NONCE_BYTES);
    const recipientPublic = x25519.getPublicKey(secretKey);
    const shared = x25519.getSharedSecret(secretKey, ephemeralPublic);
    const kek = wrapKeyMaterial(shared, ephemeralPublic, recipientPublic);
    const fileKey = xchacha20poly1305(kek, nonce, concat(ephemeralPublic, recipientPublic)).decrypt(sealed);
    kek.fill(0);
    shared.fill(0);
    return fileKey;
  } catch {
    throw new Error("This file key was not issued for your account, or it has been tampered with.");
  }
}

// ---------- 5. File encryption ----------
// blob = "SV\x02\x00" | nonce (24) | ciphertext | tag (16)

export const FILE_OVERHEAD = MAGIC.length + NONCE_BYTES + TAG_BYTES;

export async function encryptFile(file, recipientPublicKey) {
  const fileKey = randomBytes(KEY_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const plaintext = new Uint8Array(await file.arrayBuffer());
  const sealed = xchacha20poly1305(fileKey, nonce, MAGIC).encrypt(plaintext);

  // File name and type are encrypted under the same file key, so sharing a
  // file only needs the 32-byte key to be re-wrapped for the other person.
  const metaNonce = randomBytes(NONCE_BYTES);
  const meta = JSON.stringify({ name: file.name, type: file.type || "application/octet-stream", size: file.size });
  const metaSealed = xchacha20poly1305(fileKey, metaNonce, enc.encode("securevault/v2/meta")).encrypt(enc.encode(meta));

  const result = {
    encryptedBlob: new Blob([MAGIC, nonce, sealed], { type: "application/octet-stream" }),
    encryptedMeta: toBase64(concat(metaNonce, metaSealed)),
    encryptedFileKey: wrapFileKey(fileKey, recipientPublicKey),
  };
  fileKey.fill(0);
  return result;
}

export function decryptMeta(encryptedMeta, fileKey) {
  const bytes = fromBase64(encryptedMeta);
  const plain = xchacha20poly1305(fileKey, bytes.slice(0, NONCE_BYTES), enc.encode("securevault/v2/meta")).decrypt(
    bytes.slice(NONCE_BYTES)
  );
  return JSON.parse(dec.decode(plain));
}

export async function decryptFile(encryptedBlob, fileKey, mimeType) {
  const bytes = new Uint8Array(await encryptedBlob.arrayBuffer());
  if (!MAGIC.every((b, i) => bytes[i] === b)) throw new Error("Unsupported or corrupted file format.");
  const nonce = bytes.slice(MAGIC.length, MAGIC.length + NONCE_BYTES);
  const sealed = bytes.slice(MAGIC.length + NONCE_BYTES);
  let plain;
  try {
    plain = xchacha20poly1305(fileKey, nonce, MAGIC).decrypt(sealed);
  } catch {
    throw new Error("Integrity check failed. The stored file was modified or corrupted.");
  }
  return new Blob([plain], { type: mimeType || "application/octet-stream" });
}

// ---------- 6. Small helpers used by the UI ----------

/** Encrypt/decrypt a short text with a throw-away key (used by the live demo). */
export function sealText(text) {
  const key = randomBytes(KEY_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const sealed = xchacha20poly1305(key, nonce).encrypt(enc.encode(text));
  return {
    key: bytesToHex(key),
    nonce: bytesToHex(nonce),
    ciphertext: bytesToHex(sealed.slice(0, -TAG_BYTES)),
    tag: bytesToHex(sealed.slice(-TAG_BYTES)),
  };
}
