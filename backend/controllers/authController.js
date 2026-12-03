
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { randomInt } = require("crypto");

// SEND OTP
const sendOTP = async (req, res) => {
  try {
    const { phone } = req.body;

    if (!/^[6-9]\d{9}$/.test(phone || "")) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid Indian mobile number",
      });
    }

    let user = await User.findOne({ phone });

    if (!user) {
      user = new User({ phone });
    }

    // Generate 6 digit OTP
    const otp = randomInt(100000, 1000000).toString();

    // Hash OTP before saving
    const otpHash = await bcrypt.hash(otp, 10);

    user.otpHash = otpHash;
    user.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await user.save();

    // Development only: show OTP in backend terminal
    if (process.env.NODE_ENV !== "production") {
      console.log(`Development OTP for ${phone}: ${otp}`);
    }

    return res.status(200).json({
      success: true,
      message: "OTP generated successfully. Check backend terminal in development.",
    });

  } catch (error) {
    console.error("Send OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to generate OTP",
    });
  }
};


// VERIFY OTP
const verifyOTP = async (req, res) => {
  try {
    const { phone, otp } = req.body;

    if (!/^[6-9]\d{9}$/.test(phone || "") ||
        !/^\d{6}$/.test(otp || "")) {
      return res.status(400).json({
        success: false,
        message: "Invalid phone number or OTP",
      });
    }

    const user = await User.findOne({ phone });

    if (!user || !user.otpHash || !user.otpExpiresAt) {
      return res.status(400).json({
        success: false,
        message: "Please request a new OTP",
      });
    }

    if (user.otpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({
        success: false,
        message: "OTP expired. Please request a new OTP.",
      });
    }

    const isMatch = await bcrypt.compare(otp, user.otpHash);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Incorrect OTP",
      });
    }

    // Mark user verified
    user.isVerified = true;
    user.otpHash = null;
    user.otpExpiresAt = null;

    await user.save();

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        phone: user.phone,
        name: user.name,
        profileImage: user.profileImage,
      },
    });

  } catch (error) {
    console.error("Verify OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "OTP verification failed",
    });
  }
};

module.exports = { sendOTP, verifyOTP };
