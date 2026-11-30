import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },

    // bcrypt hash of the client-derived authKey (the real password never reaches the server)
    password: { type: String, required: true },

    // X25519 identity key pair. Only the public half is readable by the server.
    publicKey: { type: String, required: true },
    encryptedPrivateKey: { type: String, required: true }, // XChaCha20-Poly1305 sealed with the Argon2id-derived key
    keyNonce: { type: String, required: true },

    // Argon2id parameters, so the browser can re-derive the same keys at login
    kdfSalt: { type: String, required: true },
    kdfParams: {
      m: { type: Number, required: true },
      t: { type: Number, required: true },
      p: { type: Number, required: true },
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);
