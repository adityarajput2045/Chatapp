
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../config/multer");

const {
  sendMessage,
  getMessages,
} = require("../controllers/messageController");

router.post(
  "/send",
  authMiddleware,
  upload.array("attachments", 5),
  sendMessage
);

router.get(
  "/:userId",
  authMiddleware,
  getMessages
);

module.exports = router;
