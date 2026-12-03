
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const jwt = require("jsonwebtoken");

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const profileRoutes = require("./routes/profileRoutes");
const messageRoutes = require("./routes/messageRoutes");

const app = express();
const server = http.createServer(app);

const io = require("socket.io")(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/messages", messageRoutes);

// Make Socket.IO available in controllers
app.set("io", io);

// Socket authentication
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    socket.userId = decoded.userId;

    next();
  } catch (error) {
    next(new Error("Invalid authentication token"));
  }
});

// Socket connection

io.on("connection", (socket) => {
  const currentUserId = socket.userId.toString();

  console.log("User connected:", currentUserId);

  // Join personal room
  socket.join(currentUserId);

  // =========================
  // INITIATE AUDIO / VIDEO CALL
  // =========================

  socket.on("call_user", ({ to, offer, callType }) => {
    if (!to || !offer) return;

    if (!["audio", "video"].includes(callType)) return;

    io.to(to.toString()).emit("incoming_call", {
      from: currentUserId,
      offer,
      callType,
    });
  });

  // =========================
  // ACCEPT CALL
  // =========================

  socket.on("answer_call", ({ to, answer }) => {
    if (!to || !answer) return;

    io.to(to.toString()).emit("call_accepted", {
      from: currentUserId,
      answer,
    });
  });

  // =========================
  // REJECT CALL
  // =========================

  socket.on("reject_call", ({ to }) => {
    if (!to) return;

    io.to(to.toString()).emit("call_rejected", {
      from: currentUserId,
    });
  });

  // =========================
  // ICE CANDIDATE
  // =========================

  socket.on("ice_candidate", ({ to, candidate }) => {
    if (!to || !candidate) return;

    io.to(to.toString()).emit("ice_candidate", {
      from: currentUserId,
      candidate,
    });
  });

  // =========================
  // END CALL
  // =========================

  socket.on("end_call", ({ to }) => {
    if (!to) return;

    io.to(to.toString()).emit("call_ended", {
      from: currentUserId,
    });
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", currentUserId);
  });
});


// Home route
app.get("/", (req, res) => {
  res.send("ChatApp API is running");
});

// Start server
const PORT = process.env.PORT || 5000;

connectDB();

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
