import express from "express";
import { registerUser, loginUser, getKdfParams } from "../controllers/authController.js";

const router = express.Router();

router.get("/kdf", getKdfParams); // Argon2id salt + cost for an email
router.post("/register", registerUser);
router.post("/login", loginUser);

export default router;
