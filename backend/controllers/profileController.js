
const User = require("../models/User");
const cloudinary = require("../config/cloudinary");
const { Readable } = require("stream");

const updateProfile = async (req, res) => {
  try {
    const { name, about } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name is required",
      });
    }

    if (name.trim().length > 50) {
      return res.status(400).json({
        success: false,
        message: "Name must be under 50 characters",
      });
    }

    if (about && about.length > 150) {
      return res.status(400).json({
        success: false,
        message: "About must be under 150 characters",
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.name = name.trim();
    user.about = about?.trim() || "";

    // Upload profile image to Cloudinary
    if (req.file) {
      const uploadResult = await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "chatapp/profiles",
            resource_type: "image",
          },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        );

        Readable.from(req.file.buffer).pipe(uploadStream);
      });

      user.profileImage = uploadResult.secure_url;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        about: user.about,
        profileImage: user.profileImage,
      },
    });

  } catch (error) {
    console.error("Profile Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Profile update failed",
    });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({
      _id: { $ne: req.userId },
      isVerified: true,
    })
      .select("name phone profileImage about")
      .limit(50)
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      users,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch users",
    });
  }
};

module.exports = { updateProfile, getAllUsers };
