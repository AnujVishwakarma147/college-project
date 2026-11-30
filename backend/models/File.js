import mongoose from "mongoose";

const fileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    storedName: { type: String, required: true, unique: true },
    size: { type: Number, required: true },

    // File name, MIME type and size, encrypted with the file key (XChaCha20-Poly1305)
    encryptedMeta: { type: String, required: true },

    // The file key, wrapped for the owner with X25519 + HKDF + XChaCha20-Poly1305
    encryptedFileKey: { type: String, required: true },

    algorithm: { type: String, default: "xchacha20poly1305-x25519-v2" },
  },
  { timestamps: true }
);

export default mongoose.model("File", fileSchema);
