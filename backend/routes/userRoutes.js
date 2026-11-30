import express from "express";
import protect from "../middleware/authMiddleware.js";
import User from "../models/User.js";

const router = express.Router();

router.get("/profile", protect, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Profile fetched successfully",
    user: { id: req.user._id, name: req.user.name, email: req.user.email, publicKey: req.user.publicKey },
  });
});

// Find another user's public key so a file key can be wrapped for them.
router.get("/lookup", protect, async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";
  if (!email) return res.status(400).json({ success: false, message: "Enter the recipient's email address" });
  const user = await User.findOne({ email }).select("name email publicKey");
  if (!user) return res.status(404).json({ success: false, message: "No SecureVault account uses this email" });
  if (user._id.equals(req.user._id)) {
    return res.status(400).json({ success: false, message: "That is your own account" });
  }
  res.json({ success: true, user: { id: user._id, name: user.name, email: user.email, publicKey: user.publicKey } });
});

export default router;
