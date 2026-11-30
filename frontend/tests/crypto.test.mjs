// Run with: npm run test:crypto
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  deriveAccountKeys, generateKeyPair, sealPrivateKey, openPrivateKey, wrapFileKey, unwrapFileKey,
  encryptFile, decryptFile, decryptMeta, randomSalt, fingerprint, exportPublicKey, importPublicKey,
  FILE_OVERHEAD, fromBase64,
} from "../src/utils/crypto.js";

const fast = { m: 1024, t: 1, p: 1 }; // low cost only to keep tests quick

test("Argon2id derivation is deterministic and splits into two different keys", async () => {
  const salt = randomSalt();
  const a = await deriveAccountKeys("correct horse", salt, fast);
  const b = await deriveAccountKeys("correct horse", salt, fast);
  const c = await deriveAccountKeys("wrong horse", salt, fast);
  assert.deepEqual(a.wrapKey, b.wrapKey);
  assert.equal(a.authKey, b.authKey);
  assert.notEqual(a.authKey, c.authKey);
  assert.notEqual(Buffer.from(a.wrapKey).toString("hex"), a.authKey);
});

test("private key round-trips and rejects a wrong password", async () => {
  const salt = randomSalt();
  const { wrapKey } = await deriveAccountKeys("pw-12345", salt, fast);
  const { secretKey } = generateKeyPair();
  const sealed = sealPrivateKey(secretKey, wrapKey);
  assert.deepEqual(openPrivateKey(sealed, wrapKey), secretKey);
  const other = (await deriveAccountKeys("pw-99999", salt, fast)).wrapKey;
  assert.throws(() => openPrivateKey(sealed, other), /Wrong password/);
});

test("file key wrap: only the intended recipient can unwrap", () => {
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  const fileKey = crypto.getRandomValues(new Uint8Array(32));
  const wrapped = wrapFileKey(fileKey, bob.publicKey);
  assert.deepEqual(unwrapFileKey(wrapped, bob.secretKey), fileKey);
  assert.throws(() => unwrapFileKey(wrapped, alice.secretKey));
  assert.notEqual(wrapFileKey(fileKey, bob.publicKey), wrapped); // fresh ephemeral key every time
  assert.equal(fromBase64(wrapped).length, 32 + 24 + 32 + 16);
});

test("file encrypt -> share -> decrypt, with metadata", async () => {
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  const data = new Uint8Array(randomBytes(300_000));
  const file = new File([data], "report.pdf", { type: "application/pdf" });

  const { encryptedBlob, encryptedMeta, encryptedFileKey } = await encryptFile(file, alice.publicKey);
  assert.equal(encryptedBlob.size, data.length + FILE_OVERHEAD);

  // Alice opens it
  const aliceKey = unwrapFileKey(encryptedFileKey, alice.secretKey);
  const meta = decryptMeta(encryptedMeta, aliceKey);
  assert.equal(meta.name, "report.pdf");
  const out = await decryptFile(encryptedBlob, aliceKey, meta.type);
  assert.deepEqual(new Uint8Array(await out.arrayBuffer()), data);

  // Alice shares with Bob: re-wrap only the 32-byte key
  const forBob = wrapFileKey(aliceKey, bob.publicKey);
  const bobKey = unwrapFileKey(forBob, bob.secretKey);
  const outBob = await decryptFile(encryptedBlob, bobKey);
  assert.deepEqual(new Uint8Array(await outBob.arrayBuffer()), data);
  assert.equal(decryptMeta(encryptedMeta, bobKey).name, "report.pdf");
});

test("tampering with the ciphertext is detected", async () => {
  const alice = generateKeyPair();
  const file = new File([new Uint8Array(1000)], "a.bin");
  const { encryptedBlob, encryptedFileKey } = await encryptFile(file, alice.publicKey);
  const bytes = new Uint8Array(await encryptedBlob.arrayBuffer());
  bytes[100] ^= 1;
  const key = unwrapFileKey(encryptedFileKey, alice.secretKey);
  await assert.rejects(decryptFile(new Blob([bytes]), key), /Integrity check failed/);
});

test("fingerprint and public key encoding", () => {
  const { publicKey } = generateKeyPair();
  assert.deepEqual(importPublicKey(exportPublicKey(publicKey)), publicKey);
  assert.match(fingerprint(publicKey), /^([0-9A-F]{4} ){4}[0-9A-F]{4}$/);
});
