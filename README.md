# SecureVault

SecureVault is a browser-based encrypted file vault. Files are encrypted on the user's device before upload, so the server only ever stores ciphertext, public keys and wrapped keys. Two users can share a file without sharing a password.

## Cryptography (v2)

| Job | Algorithm | Where |
| --- | --- | --- |
| File encryption | **XChaCha20-Poly1305** (256-bit key, 192-bit random nonce) | `frontend/src/utils/crypto.js` |
| Key agreement and key wrapping | **X25519** ephemeral-static + **HKDF-SHA256** | same file |
| Password to keys | **Argon2id** (32 MiB, 3 passes, 1 lane) in a Web Worker | `utils/kdf.js`, `utils/kdf.worker.js` |

Previously: AES-256-GCM, RSA-OAEP 2048 and PBKDF2-SHA256.

How it fits together:

1. **Sign up.** The browser runs Argon2id on the password and splits the result with HKDF into two unrelated keys: a `wrapKey` that never leaves the browser, and an `authKey` that is sent to the server as the login secret (the server bcrypt-hashes it). The server therefore cannot derive the key that protects the private key. The browser also generates an X25519 key pair and stores the private key sealed with XChaCha20-Poly1305 under `wrapKey`.
2. **Upload.** Each file gets a random 256-bit key and 192-bit nonce. The file, and its name, type and size, are sealed with XChaCha20-Poly1305. The file key is wrapped to the owner's public key (`ephemeral public key | nonce | sealed key`, 104 bytes).
3. **Share.** The owner unwraps the file key, wraps it again for the recipient's public key and uploads only that wrapped key. The ciphertext is not re-encrypted or re-uploaded. Users can compare public key fingerprints before sharing, and the owner can revoke access.
4. **Open.** The recipient unwraps the key with their private key and decrypts. The Poly1305 tag detects any modified byte.

Stored file format: `"SV" 0x02 0x00 | nonce (24) | ciphertext | tag (16)`.

## Pages

- **Home**: live XChaCha20-Poly1305 demo, how it works, old vs new algorithm comparison, security limits.
- **Sign in / Create vault**: Argon2id progress, password strength.
- **Dashboard**: My files, Shared with me, Server view (what you see vs what the server stores), How it works (animated flow for upload, download and share), Benchmark (old AES/RSA/PBKDF2 vs new, measured live in your browser).

## Run locally

1. Install Node.js 20.19+ and run MongoDB locally, or use a MongoDB connection string.
2. Copy `backend/.env.example` to `backend/.env`, set `MONGODB_URI` and a long random `JWT_SECRET`.
3. In `backend`: `npm install` then `npm run dev`.
4. In `frontend`: `npm install` then `npm run dev`.
5. Open `http://localhost:5173` and create an account.

Set `VITE_API_URL` in the frontend environment if the API is not at `http://localhost:5000`.

**Upgrading from the AES/RSA version:** accounts and files created by the old version use a different key format and cannot be opened. Clear the `users` and `files` collections (and `backend/uploads`) and register again.

## Tests

`cd frontend && npm run test:crypto` runs unit tests for key derivation, private key sealing, key wrapping, file encrypt/share/decrypt and tamper detection.

## API additions

- `GET /api/auth/kdf?email=` returns the Argon2id salt and cost (a stable fake for unknown emails).
- `GET /api/users/lookup?email=` returns a user's public key (authenticated).
- `GET /api/files/shared` lists files shared with you.
- `POST /api/files/:id/shares`, `GET /api/files/:id/shares`, `DELETE /api/files/:id/shares/:shareId` manage sharing.

## Storage

The default `STORAGE_DRIVER=local` keeps encrypted blobs under `backend/uploads`. To use private AWS S3, set `STORAGE_DRIVER=s3`, `AWS_REGION`, `S3_BUCKET`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in `backend/.env`, and attach `aws/securevault-s3-policy.json` to the IAM identity. The app uploads ciphertext only. Do not commit `.env`.

## Security boundaries

This is a learning project and has not had an independent security review. Use HTTPS in deployment. The server can see account email, ciphertext size and activity timing. Zero-knowledge holds only while the JavaScript delivered to the browser is trustworthy. A forgotten password cannot be recovered. Revoking a share stops new downloads but cannot take back a copy already saved. The upload limit is 20 MiB. XChaCha20-Poly1305 runs in JavaScript, so large files encrypt slower than with the browser's hardware-accelerated AES-GCM. The Benchmark tab shows the exact difference.
