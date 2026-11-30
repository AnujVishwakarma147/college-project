import mongoose from "mongoose";
import fs from "fs/promises";
import File from "../models/File.js";
import Share from "../models/Share.js";
import User from "../models/User.js";
import { removeEncryptedFile, sendEncryptedFile, storeEncryptedFile } from "../config/storage.js";

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const validId = (id) => mongoose.isValidObjectId(id);
const isB64 = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && /^[A-Za-z0-9+/=]+$/.test(value);

// A file can be opened by its owner, or by someone it was shared with.
// Returns the file plus the wrapped key that belongs to *this* requester.
async function findAccessible(userId, fileId) {
  if (!validId(fileId)) return null;
  const file = await File.findById(fileId);
  if (!file) return null;
  if (file.owner.equals(userId)) return { file, encryptedFileKey: file.encryptedFileKey, role: "owner" };
  const share = await Share.findOne({ file: file._id, recipient: userId });
  return share ? { file, encryptedFileKey: share.encryptedFileKey, role: "recipient" } : null;
}

export const uploadFile = async (req, res) => {
  try {
    if (!req.file) return fail(res, 400, "No file uploaded");
    const { encryptedMeta, encryptedFileKey } = req.body;
    if (!isB64(encryptedMeta, 4096) || !isB64(encryptedFileKey, 512)) {
      await fs.unlink(req.file.path);
      return fail(res, 400, "Required encryption metadata is missing");
    }

    await storeEncryptedFile(req.user._id.toString(), req.file.filename, req.file.path);
    const file = await File.create({
      owner: req.user._id,
      storedName: req.file.filename,
      size: req.file.size,
      encryptedMeta,
      encryptedFileKey,
    });

    return res.status(201).json({
      success: true,
      message: "Encrypted file uploaded successfully",
      file: { id: file._id, size: file.size, createdAt: file.createdAt },
    });
  } catch (error) {
    console.error("File Upload Error:", error);
    if (req.file) await fs.unlink(req.file.path).catch(() => {});
    return fail(res, 500, "File upload failed");
  }
};

export const listFiles = async (req, res) => {
  const files = await File.find({ owner: req.user._id }).sort({ createdAt: -1 }).lean();
  const counts = await Share.aggregate([
    { $match: { file: { $in: files.map((f) => f._id) } } },
    { $group: { _id: "$file", n: { $sum: 1 } } },
  ]);
  const shared = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({
    success: true,
    files: files.map((f) => ({
      id: f._id,
      encryptedMeta: f.encryptedMeta,
      encryptedFileKey: f.encryptedFileKey,
      size: f.size,
      createdAt: f.createdAt,
      sharedWith: shared.get(String(f._id)) || 0,
    })),
  });
};

export const listSharedWithMe = async (req, res) => {
  const shares = await Share.find({ recipient: req.user._id }).sort({ createdAt: -1 }).populate("file").populate("owner", "name email").lean();
  res.json({
    success: true,
    files: shares
      .filter((s) => s.file && s.owner)
      .map((s) => ({
        id: s.file._id,
        encryptedMeta: s.file.encryptedMeta,
        encryptedFileKey: s.encryptedFileKey,
        size: s.file.size,
        sharedAt: s.createdAt,
        from: { name: s.owner.name, email: s.owner.email },
      })),
  });
};

export const downloadFile = async (req, res) => {
  const access = await findAccessible(req.user._id, req.params.id);
  if (!access) return fail(res, 404, "File not found");
  await sendEncryptedFile(access.file.owner.toString(), access.file.storedName, res);
};

export const getFileMetadata = async (req, res) => {
  const access = await findAccessible(req.user._id, req.params.id);
  if (!access) return fail(res, 404, "File not found");
  res.set("Cache-Control", "no-store");
  res.json({
    success: true,
    file: {
      encryptedFileKey: access.encryptedFileKey,
      encryptedMeta: access.file.encryptedMeta,
      algorithm: access.file.algorithm,
      role: access.role,
    },
  });
};

export const deleteFile = async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 404, "File not found");
  const file = await File.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
  if (!file) return fail(res, 404, "File not found");
  await Share.deleteMany({ file: file._id });
  await removeEncryptedFile(req.user._id.toString(), file.storedName);
  res.json({ success: true, message: "Encrypted file deleted" });
};

// ---------- sharing ----------

export const shareFile = async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 404, "File not found");
  const { recipientId, encryptedFileKey } = req.body || {};
  if (!validId(recipientId) || !isB64(encryptedFileKey, 512)) return fail(res, 400, "Recipient and wrapped key are required");
  const file = await File.findOne({ _id: req.params.id, owner: req.user._id });
  if (!file) return fail(res, 404, "File not found");
  if (req.user._id.equals(recipientId)) return fail(res, 400, "You already own this file");
  const recipient = await User.findById(recipientId).select("name email");
  if (!recipient) return fail(res, 404, "Recipient not found");

  const share = await Share.findOneAndUpdate(
    { file: file._id, recipient: recipient._id },
    { owner: req.user._id, encryptedFileKey },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.status(201).json({ success: true, share: { id: share._id, recipient: { id: recipient._id, name: recipient.name, email: recipient.email } } });
};

export const listShares = async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 404, "File not found");
  const file = await File.findOne({ _id: req.params.id, owner: req.user._id }).select("_id");
  if (!file) return fail(res, 404, "File not found");
  const shares = await Share.find({ file: file._id }).populate("recipient", "name email publicKey").lean();
  res.json({
    success: true,
    shares: shares.filter((s) => s.recipient).map((s) => ({
      id: s._id,
      createdAt: s.createdAt,
      recipient: { id: s.recipient._id, name: s.recipient.name, email: s.recipient.email, publicKey: s.recipient.publicKey },
    })),
  });
};

export const revokeShare = async (req, res) => {
  if (!validId(req.params.id) || !validId(req.params.shareId)) return fail(res, 404, "Share not found");
  const result = await Share.findOneAndDelete({ _id: req.params.shareId, file: req.params.id, owner: req.user._id });
  if (!result) return fail(res, 404, "Share not found");
  res.json({ success: true, message: "Access revoked" });
};
