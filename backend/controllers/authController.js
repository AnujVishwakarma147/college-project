import { createHmac } from "crypto";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const normalizeEmail = (email) => email.trim().toLowerCase();
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isB64 = (value, min = 8, max = 4096) =>
  typeof value === "string" && value.length >= min && value.length <= max && /^[A-Za-z0-9+/=]+$/.test(value);

// authKey = 32 bytes derived in the browser (hex). It is NOT the user's password.
const isAuthKey = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

const DEFAULT_KDF = { m: 32768, t: 3, p: 1 };
const validKdf = (k) =>
  k && Number.isInteger(k.m) && Number.isInteger(k.t) && Number.isInteger(k.p) &&
  k.m >= 8192 && k.m <= 262144 && k.t >= 1 && k.t <= 10 && k.p >= 1 && k.p <= 4;

const createToken = (userId) => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "1d" });

const publicUser = (user, includeKeys = false) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  publicKey: user.publicKey,
  ...(includeKeys && {
    encryptedPrivateKey: user.encryptedPrivateKey,
    keyNonce: user.keyNonce,
    kdfSalt: user.kdfSalt,
    kdfParams: { m: user.kdfParams.m, t: user.kdfParams.t, p: user.kdfParams.p },
  }),
});

// Step 1 of login: the browser needs the Argon2id salt before it can derive its keys.
// Unknown emails get a stable fake salt so this endpoint cannot be used to list accounts.
export const getKdfParams = async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email : "";
  if (!isValidEmail(email.trim())) {
    return res.status(400).json({ success: false, message: "Please provide a valid email address" });
  }
  const user = await User.findOne({ email: normalizeEmail(email) }).select("kdfSalt kdfParams");
  const salt = user
    ? user.kdfSalt
    : createHmac("sha256", process.env.JWT_SECRET).update(normalizeEmail(email)).digest().subarray(0, 16).toString("base64");
  const params = user ? { m: user.kdfParams.m, t: user.kdfParams.t, p: user.kdfParams.p } : DEFAULT_KDF;
  res.json({ success: true, kdfSalt: salt, kdfParams: params });
};

export const registerUser = async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { name, email, password: authKey, publicKey, encryptedPrivateKey, keyNonce, kdfSalt, kdfParams } = body;

    if (typeof name !== "string" || typeof email !== "string" || !name.trim() || !email.trim()) {
      return res.status(400).json({ success: false, message: "Name and email are required" });
    }
    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }
    if (!isAuthKey(authKey)) {
      return res.status(400).json({ success: false, message: "Invalid credential format" });
    }
    if (!isB64(publicKey, 40, 60) || !isB64(encryptedPrivateKey, 40, 200) || !isB64(keyNonce, 30, 40) || !isB64(kdfSalt, 20, 30) || !validKdf(kdfParams)) {
      return res.status(400).json({ success: false, message: "Encryption key material is missing or invalid" });
    }

    if (await User.findOne({ email: normalizeEmail(email) })) {
      return res.status(409).json({ success: false, message: "User already exists with this email" });
    }

    const user = await User.create({
      name: name.trim().slice(0, 80),
      email: normalizeEmail(email),
      password: await bcrypt.hash(authKey, 12),
      publicKey,
      encryptedPrivateKey,
      keyNonce,
      kdfSalt,
      kdfParams: { m: kdfParams.m, t: kdfParams.t, p: kdfParams.p },
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      token: createToken(user._id),
      user: publicUser(user, true),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: "User already exists with this email" });
    }
    console.error("Registration Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const loginUser = async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { email, password: authKey } = body;

    if (typeof email !== "string" || !email.trim() || !isAuthKey(authKey)) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }
    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }

    const user = await User.findOne({ email: normalizeEmail(email) });
    if (!user || !(await bcrypt.compare(authKey, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: createToken(user._id),
      user: publicUser(user, true),
    });
  } catch (error) {
    console.error("Login Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
