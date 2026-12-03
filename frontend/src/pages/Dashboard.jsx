
import { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import {
  Search,
  MessageCircle,
  Users,
  Settings,
  ArrowLeft,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Send,
  CheckCheck,
  LogOut,
  FileText,
  X,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import CallManager from "../components/CallManager";

const API = "http://localhost:5000/api";
const SOCKET_URL = "http://localhost:5000";

export default function Dashboard() {
  const navigate = useNavigate();

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const selectedRef = useRef(null);

  const token = localStorage.getItem("token");

  let savedUser = {};

  try {
    savedUser = JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    savedUser = {};
  }

  const [user] = useState(savedUser);

  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);

  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("chats");

  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const [callActions, setCallActions] = useState(null);

  const activeUser = contacts.find(
    (contact) => contact._id === selected
  );

  // Keep selected conversation updated for Socket.IO
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  // Authentication
  useEffect(() => {
    if (!token) {
      navigate("/login");
    }
  }, [token, navigate]);

  // Fetch registered users
  useEffect(() => {
    if (!token) return;

    const fetchUsers = async () => {
      try {
        const response = await fetch(`${API}/profile/users`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to fetch users");
        }

        setContacts(data.users || []);
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [token]);

  // Socket.IO connection
  useEffect(() => {
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
    });

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
    });

    socket.on("connect_error", (err) => {
      console.error("Socket error:", err.message);
    });

    socket.on("new_message", (incomingMessage) => {
      const senderId =
        incomingMessage.sender?._id ||
        incomingMessage.sender;

      const receiverId =
        incomingMessage.receiver?._id ||
        incomingMessage.receiver;

      const currentUserId = user._id?.toString();
      const activeChatId = selectedRef.current?.toString();

      if (
        senderId?.toString() === activeChatId &&
        receiverId?.toString() === currentUserId
      ) {
        setMessages((prev) => {
          const exists = prev.some(
            (msg) => msg._id === incomingMessage._id
          );

          if (exists) return prev;

          return [...prev, incomingMessage];
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user._id]);

  // Fetch conversation
  useEffect(() => {
    if (!selected || !token) return;

    let cancelled = false;

    const fetchMessages = async () => {
      setMessagesLoading(true);

      try {
        const response = await fetch(
          `${API}/messages/${selected}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load messages");
        }

        if (!cancelled) {
          setMessages(data.messages || []);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setMessagesLoading(false);
        }
      }
    };

    fetchMessages();

    return () => {
      cancelled = true;
    };
  }, [selected, token]);

  // Auto scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  // File selection
  const handleFile = (e) => {
    const selectedFile = e.target.files?.[0];

    if (!selectedFile) return;

    if (selectedFile.size > 25 * 1024 * 1024) {
      alert("Maximum file size is 25 MB");
      e.target.value = "";
      return;
    }

    setFile(selectedFile);
    e.target.value = "";
  };

  // Send message
  const sendMessage = async (e) => {
    e.preventDefault();

    if (
      (!message.trim() && !file) ||
      !selected ||
      sending
    ) {
      return;
    }

    const formData = new FormData();

    formData.append("receiver", selected);
    formData.append("text", message.trim());

    if (file) {
      formData.append("attachments", file);
    }

    setSending(true);

    try {
      const response = await fetch(`${API}/messages/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Message sending failed");
      }

      setMessages((prev) => {
        const exists = prev.some(
          (msg) => msg._id === data.data._id
        );

        if (exists) return prev;

        return [...prev, data.data];
      });

      setMessage("");
      setFile(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setSending(false);
    }
  };

  // Logout
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  // Message ownership
  const isOwnMessage = (msg) => {
    const senderId =
      typeof msg.sender === "object"
        ? msg.sender?._id
        : msg.sender;

    return senderId?.toString() === user._id?.toString();
  };

  // Render attachments
  const renderAttachment = (attachment) => {
    const type = attachment.mimeType || "";

    if (type.startsWith("image/")) {
      return (
        <a
          href={attachment.url}
          target="_blank"
          rel="noreferrer"
        >
          <img
            src={attachment.url}
            alt={attachment.fileName || "Shared image"}
            className="max-w-full max-h-64 rounded-lg object-contain"
          />
        </a>
      );
    }

    if (type.startsWith("video/")) {
      return (
        <video
          src={attachment.url}
          controls
          playsInline
          className="max-w-full max-h-64 rounded-lg"
        />
      );
    }

    if (type.startsWith("audio/")) {
      return (
        <audio
          src={attachment.url}
          controls
          className="w-full max-w-[240px]"
        />
      );
    }

    return (
      <a
        href={attachment.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 bg-white/60 p-3 rounded-lg"
      >
        <FileText size={25} />

        <span className="text-xs break-all">
          {attachment.fileName || "Download file"}
        </span>
      </a>
    );
  };

  // Avatar
  const Avatar = ({ person, size = "w-12 h-12" }) => {
    if (person?.profileImage) {
      return (
        <img
          src={person.profileImage}
          alt={person.name || "Profile"}
          className={`${size} rounded-full object-cover shrink-0`}
        />
      );
    }

    return (
      <div
        className={`${size} rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold shrink-0`}
      >
        {(person?.name || "U").charAt(0).toUpperCase()}
      </div>
    );
  };

  const filteredContacts = contacts.filter((contact) =>
    (contact.name || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // ==============================
  // CHAT SCREEN
  // ==============================

  if (selected && activeUser) {
    return (
      <div className="h-[100dvh] flex flex-col bg-[#efeae2] overflow-hidden">

        {/* Chat header */}
        <header className="bg-emerald-600 text-white px-3 py-3 flex items-center gap-3 shrink-0">

          <button
            onClick={() => {
              setSelected(null);
              selectedRef.current = null;
              setMessages([]);
              setMessage("");
              setFile(null);
              setCallActions(null);
            }}
          >
            <ArrowLeft size={24} />
          </button>

          <Avatar person={activeUser} size="w-10 h-10" />

          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-sm truncate">
              {activeUser.name}
            </h2>

            <p className="text-xs text-emerald-100">
              {activeUser.about || "Available"}
            </p>
          </div>

          <button
            title="Audio call"
            onClick={() => callActions?.startCall("audio")}
            className="p-2"
          >
            <Phone size={20} />
          </button>

          <button
            title="Video call"
            onClick={() => callActions?.startCall("video")}
            className="p-2"
          >
            <Video size={21} />
          </button>

          <button title="More options">
            <MoreVertical size={21} />
          </button>

        </header>

        {/* Call manager */}
        <CallManager
          currentUserId={user._id}
          activeUser={activeUser}
          onReady={setCallActions}
        />

        {/* Messages */}
        <section className="flex-1 overflow-y-auto px-3 py-4 space-y-3">

          {messagesLoading && (
            <p className="text-center text-sm text-slate-500">
              Loading messages...
            </p>
          )}

          {!messagesLoading && messages.length === 0 && (
            <div className="text-center mt-16">
              <p className="bg-white/80 inline-block px-4 py-2 rounded-lg text-sm text-slate-500">
                Say hello to {activeUser.name} 👋
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const own = isOwnMessage(msg);

            return (
              <div
                key={msg._id}
                className={`flex ${
                  own ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] min-w-[80px] p-2 rounded-xl shadow-sm ${
                    own
                      ? "bg-[#d9fdd3] rounded-tr-none"
                      : "bg-white rounded-tl-none"
                  }`}
                >

                  {msg.text && (
                    <p className="text-sm text-slate-800 break-words whitespace-pre-wrap">
                      {msg.text}
                    </p>
                  )}

                  {msg.attachments?.map((attachment, index) => (
                    <div
                      key={`${msg._id}-${index}`}
                      className="mt-1"
                    >
                      {renderAttachment(attachment)}
                    </div>
                  ))}

                  <div className="flex justify-end items-center gap-1 mt-1">

                    <span className="text-[10px] text-slate-500">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>

                    {own && (
                      <CheckCheck
                        size={14}
                        className="text-blue-500"
                      />
                    )}

                  </div>

                </div>
              </div>
            );
          })}

          <div ref={messagesEndRef} />

        </section>

        {/* File preview */}
        {file && (
          <div className="bg-white px-3 py-2 flex items-center gap-2 border-t">

            <FileText size={20} className="text-emerald-600" />

            <p className="flex-1 text-xs truncate">
              {file.name}
            </p>

            <button onClick={() => setFile(null)}>
              <X size={19} />
            </button>

          </div>
        )}

        {/* Message composer */}
        <form
          onSubmit={sendMessage}
          className="shrink-0 bg-[#f0f2f5] px-2 py-2 flex items-center gap-2"
          style={{
            paddingBottom: "max(8px, env(safe-area-inset-bottom))",
          }}
        >

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
            onChange={handleFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-slate-500 p-1"
          >
            <Paperclip size={23} />
          </button>

          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Message"
            className="flex-1 min-w-0 bg-white rounded-full px-4 py-3 text-sm outline-none"
          />

          <button
            type="submit"
            disabled={sending || (!message.trim() && !file)}
            className="w-11 h-11 shrink-0 bg-emerald-600 text-white rounded-full flex items-center justify-center disabled:opacity-50"
          >
            <Send size={19} />
          </button>

        </form>

      </div>
    );
  }

  // ==============================
  // HOME SCREEN
  // ==============================

  return (
    <div className="h-[100dvh] bg-white flex flex-col overflow-hidden">

      {/* Home header */}
      <header className="bg-emerald-600 text-white px-5 pt-5 pb-4 shrink-0">

        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">
            ChatApp
          </h1>

          <MoreVertical size={22} />
        </div>

        <p className="text-emerald-100 text-xs mt-2">
          Stay connected with everyone
        </p>

        {/* Search */}
        <div className="mt-5 flex items-center bg-white/15 rounded-xl px-4 py-3 gap-3">

          <Search size={19} />

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="bg-transparent outline-none text-sm text-white placeholder:text-emerald-100 w-full"
          />

        </div>

      </header>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">

        {/* Chats */}
        {tab === "chats" && (
          <>
            <div className="px-5 py-4">
              <h2 className="font-bold text-slate-800">
                Registered Users
              </h2>
            </div>

            {loading && (
              <p className="text-center py-10 text-slate-500">
                Loading users...
              </p>
            )}

            {error && (
              <p className="text-center py-10 text-red-500">
                {error}
              </p>
            )}

            {!loading && !error && filteredContacts.length === 0 && (
              <p className="text-center py-10 text-slate-500">
                No users found.
              </p>
            )}

            {!loading &&
              !error &&
              filteredContacts.map((contact) => (
                <button
                  key={contact._id}
                  onClick={() => setSelected(contact._id)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-emerald-50"
                >

                  <Avatar person={contact} />

                  <div className="flex-1 min-w-0 border-b border-slate-100 pb-3">

                    <h3 className="font-semibold text-sm text-slate-800">
                      {contact.name}
                    </h3>

                    <p className="text-xs text-slate-500 mt-2 truncate">
                      {contact.about || "Available"}
                    </p>

                  </div>

                </button>
              ))}
          </>
        )}

        {/* Contacts */}
        {tab === "contacts" && (
          <div className="p-5">

            <h2 className="font-bold text-lg mb-4">
              Contacts
            </h2>

            {filteredContacts.map((contact) => (
              <button
                key={contact._id}
                onClick={() => setSelected(contact._id)}
                className="w-full flex items-center gap-3 py-3 text-left"
              >

                <Avatar person={contact} />

                <div>
                  <p className="font-medium">
                    {contact.name}
                  </p>

                  <p className="text-xs text-slate-500">
                    {contact.phone}
                  </p>
                </div>

              </button>
            ))}

          </div>
        )}

        {/* Settings */}
        {tab === "settings" && (
          <div className="p-5">

            <h2 className="font-bold text-lg mb-6">
              Settings
            </h2>

            <div className="flex items-center gap-3 mb-7">

              <Avatar person={user} size="w-16 h-16" />

              <div>
                <h3 className="font-semibold">
                  {user.name || "User"}
                </h3>

                <p className="text-sm text-slate-500">
                  {user.phone}
                </p>
              </div>

            </div>

            <button
              onClick={() => navigate("/profile")}
              className="w-full text-left py-4 border-b"
            >
              Edit Profile
            </button>

            <button
              onClick={logout}
              className="w-full text-left py-4 text-red-500"
            >
              <LogOut size={18} className="inline mr-2" />
              Logout
            </button>

          </div>
        )}

      </main>

      {/* Bottom navigation */}
      <nav
        className="shrink-0 bg-white border-t grid grid-cols-3"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >

        <button
          onClick={() => setTab("chats")}
          className={`py-3 flex flex-col items-center gap-1 ${
            tab === "chats"
              ? "text-emerald-600"
              : "text-slate-400"
          }`}
        >
          <MessageCircle size={22} />
          <span className="text-[11px]">
            Chats
          </span>
        </button>

        <button
          onClick={() => setTab("contacts")}
          className={`py-3 flex flex-col items-center gap-1 ${
            tab === "contacts"
              ? "text-emerald-600"
              : "text-slate-400"
          }`}
        >
          <Users size={22} />
          <span className="text-[11px]">
            Contacts
          </span>
        </button>

        <button
          onClick={() => setTab("settings")}
          className={`py-3 flex flex-col items-center gap-1 ${
            tab === "settings"
              ? "text-emerald-600"
              : "text-slate-400"
          }`}
        >
          <Settings size={22} />
          <span className="text-[11px]">
            Settings
          </span>
        </button>

      </nav>

    </div>
  );
}
