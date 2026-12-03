const express = require("express");
const router = express.Router();
const { updateProfile, getAllUsers } = require("../controllers/profileController");
const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../config/multer");


router.get("/users", authMiddleware, getAllUsers);
router.put(
  "/update",
  authMiddleware,
  upload.single("profileImage"),
  updateProfile
);


module.exports = router;