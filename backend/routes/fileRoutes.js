import express from "express";
import protect from "../middleware/authMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";
import {
  uploadFile, listFiles, listSharedWithMe, downloadFile, deleteFile, getFileMetadata,
  shareFile, listShares, revokeShare,
} from "../controllers/fileController.js";

const router = express.Router();

router.get("/", protect, listFiles);
router.get("/shared", protect, listSharedWithMe); // must stay above "/:id"
router.post("/upload", protect, upload.single("file"), uploadFile);

router.get("/:id/content", protect, downloadFile);
router.get("/:id/metadata", protect, getFileMetadata);
router.delete("/:id", protect, deleteFile);

router.post("/:id/shares", protect, shareFile);
router.get("/:id/shares", protect, listShares);
router.delete("/:id/shares/:shareId", protect, revokeShare);

export default router;
