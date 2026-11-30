import mongoose from "mongoose";

// One row per (file, recipient). It holds the same file key as File.encryptedFileKey,
// but wrapped for the recipient's X25519 public key, so the server cannot read it.
const shareSchema = new mongoose.Schema(
  {
    file: { type: mongoose.Schema.Types.ObjectId, ref: "File", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    encryptedFileKey: { type: String, required: true },
  },
  { timestamps: true }
);

shareSchema.index({ file: 1, recipient: 1 }, { unique: true });

export default mongoose.model("Share", shareSchema);
