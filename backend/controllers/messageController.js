
const Message = require("../models/Message");
const User = require("../models/User");
const cloudinary = require("../config/cloudinary");
const mongoose = require("mongoose");

// Upload file to Cloudinary
const uploadToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "auto",
        folder: "chatapp/messages",
        use_filename: true,
        unique_filename: true,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    uploadStream.end(file.buffer);
  });
};


// Detect message type
const getMessageType = (files) => {
  if (!files || files.length === 0) return "text";

  const mime = files[0].mimetype;

  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";

  return "file";
};


// SEND MESSAGE
const sendMessage = async (req, res) => {
  try {
    const { receiver, text } = req.body;
    const files = req.files || [];

    if (!receiver || !mongoose.Types.ObjectId.isValid(receiver)) {
      return res.status(400).json({
        success: false,
        message: "Valid receiver ID required",
      });
    }

    if (receiver === req.userId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot message yourself",
      });
    }

    if ((!text || !text.trim()) && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Message or attachment is required",
      });
    }

    const receiverUser = await User.findById(receiver);

    if (!receiverUser || !receiverUser.isVerified) {
      return res.status(404).json({
        success: false,
        message: "Receiver not found",
      });
    }

    // Upload all attachments
    const uploadedFiles = await Promise.all(
      files.map(async (file) => {
        const result = await uploadToCloudinary(file);

        return {
          url: result.secure_url,
          publicId: result.public_id,
          fileName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          resourceType: result.resource_type,
        };
      })
    );

    const messageType = getMessageType(files);

    
    const newMessage = await Message.create({
        sender: req.userId,
        receiver,
        text: text?.trim() || "",
        messageType,
        attachments: uploadedFiles,
    });

    // Populate sender and receiver details
    const populatedMessage = await Message.findById(newMessage._id)
        .populate("sender", "name profileImage")
        .populate("receiver", "name profileImage");

    // Send message to receiver through Socket.IO
    const io = req.app.get("io");

    io.to(receiver.toString()).emit(
        "new_message",
        populatedMessage
    );


    res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: populatedMessage,
    });

  } catch (error) {
    console.error("Send message error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to send message",
    });
  }
};


// GET CONVERSATION
const getMessages = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (userId === req.userId.toString()) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation",
      });
    }

    const otherUser = await User.findById(userId);

    if (!otherUser || !otherUser.isVerified) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const messages = await Message.find({
      $or: [
        { sender: req.userId, receiver: userId },
        { sender: userId, receiver: req.userId },
      ],
    })
      .populate("sender", "name profileImage")
      .populate("receiver", "name profileImage")
      .sort({ createdAt: 1 })
      .limit(500);

    res.status(200).json({
      success: true,
      messages,
    });

  } catch (error) {
    console.error("Get messages error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};


module.exports = {
  sendMessage,
  getMessages,
};
