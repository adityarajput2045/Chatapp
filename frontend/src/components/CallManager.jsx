
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
} from "lucide-react";

const SOCKET_URL = "http://localhost:5000";

const ICE_SERVERS = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302",
    },
  ],
};

export default function CallManager({
  currentUserId,
  activeUser,
  onReady,
}) {
  const socketRef = useRef(null);
  const peerRef = useRef(null);

  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);

  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const localVideoRef = useRef(null);

  const pendingCandidatesRef = useRef([]);
  const peerUserIdRef = useRef(null);

  const [incomingCall, setIncomingCall] = useState(null);
  const [callStatus, setCallStatus] = useState("idle");
  const [callType, setCallType] = useState("audio");

  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);

  const [isMuted, setIsMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callError, setCallError] = useState("");

  const activeUserId = activeUser?._id || activeUser?.id;

  // --------------------------------
  // MEDIA STREAM
  // --------------------------------

  const getMedia = useCallback(async (type) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === "video",
    });

    localStreamRef.current = stream;
    setLocalStream(stream);

    return stream;
  }, []);

  // --------------------------------
  // CLEANUP
  // --------------------------------

  const cleanupCall = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.onicecandidate = null;
      peerRef.current.ontrack = null;
      peerRef.current.onconnectionstatechange = null;

      peerRef.current.close();
      peerRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        track.stop();
      });

      localStreamRef.current = null;
    }

    remoteStreamRef.current = null;

    setLocalStream(null);
    setRemoteStream(null);

    setIncomingCall(null);
    setCallStatus("idle");

    setIsMuted(false);
    setCameraOff(false);
    setCallError("");

    pendingCandidatesRef.current = [];
    peerUserIdRef.current = null;
  }, []);

  // --------------------------------
  // CREATE WEBRTC PEER
  // --------------------------------

  const createPeer = useCallback((remoteUserId) => {
    const peer = new RTCPeerConnection(ICE_SERVERS);

    peerRef.current = peer;
    peerUserIdRef.current = remoteUserId;

    peer.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit("ice_candidate", {
          to: remoteUserId,
          candidate: event.candidate,
        });
      }
    };

    peer.ontrack = (event) => {
      let stream = remoteStreamRef.current;

      if (!stream) {
        stream = new MediaStream();
        remoteStreamRef.current = stream;
      }

      const alreadyAdded = stream
        .getTracks()
        .some((track) => track.id === event.track.id);

      if (!alreadyAdded) {
        stream.addTrack(event.track);
      }

      setRemoteStream(stream);
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        setCallStatus("connected");
      }

      if (
        peer.connectionState === "failed" ||
        peer.connectionState === "closed"
      ) {
        cleanupCall();
      }
    };

    return peer;
  }, [cleanupCall]);

  // --------------------------------
  // FLUSH PENDING ICE CANDIDATES
  // --------------------------------

  const flushPendingCandidates = useCallback(async () => {
    const peer = peerRef.current;

    if (!peer || !peer.remoteDescription) return;

    const candidates = [...pendingCandidatesRef.current];

    pendingCandidatesRef.current = [];

    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (error) {
        console.error("ICE candidate error:", error);
      }
    }
  }, []);

  // --------------------------------
  // START AUDIO / VIDEO CALL
  // --------------------------------

  const startCall = useCallback(async (type = "audio") => {
    if (!activeUserId) {
      setCallError("Please select a contact first.");
      return;
    }

    if (callStatus !== "idle") return;

    try {
      setCallError("");
      setCallType(type);
      setCallStatus("calling");

      peerUserIdRef.current = activeUserId;

      const stream = await getMedia(type);

      const peer = createPeer(activeUserId);

      stream.getTracks().forEach((track) => {
        peer.addTrack(track, stream);
      });

      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      socketRef.current.emit("call_user", {
        to: activeUserId,
        offer,
        callType: type,
      });
    } catch (error) {
      console.error("Start call error:", error);

      setCallError(
        error.name === "NotAllowedError"
          ? "Microphone/camera permission denied."
          : "Unable to start call."
      );

      cleanupCall();
    }
  }, [
    activeUserId,
    callStatus,
    getMedia,
    createPeer,
    cleanupCall,
  ]);

  // --------------------------------
  // ACCEPT INCOMING CALL
  // --------------------------------

  const acceptCall = useCallback(async () => {
    if (!incomingCall) return;

    try {
      setCallError("");
      setCallStatus("connecting");
      setCallType(incomingCall.callType);

      const callerId = incomingCall.from;

      peerUserIdRef.current = callerId;

      const stream = await getMedia(incomingCall.callType);

      const peer = createPeer(callerId);

      stream.getTracks().forEach((track) => {
        peer.addTrack(track, stream);
      });

      await peer.setRemoteDescription(
        new RTCSessionDescription(incomingCall.offer)
      );

      await flushPendingCandidates();

      const answer = await peer.createAnswer();

      await peer.setLocalDescription(answer);

      socketRef.current.emit("answer_call", {
        to: callerId,
        answer,
      });

      setIncomingCall(null);
    } catch (error) {
      console.error("Accept call error:", error);

      setCallError("Unable to accept call.");

      cleanupCall();
    }
  }, [
    incomingCall,
    getMedia,
    createPeer,
    flushPendingCandidates,
    cleanupCall,
  ]);

  // --------------------------------
  // REJECT CALL
  // --------------------------------

  const rejectCall = useCallback(() => {
    if (incomingCall && socketRef.current) {
      socketRef.current.emit("reject_call", {
        to: incomingCall.from,
      });
    }

    cleanupCall();
  }, [incomingCall, cleanupCall]);

  // --------------------------------
  // END CALL
  // --------------------------------

  const endCall = useCallback(() => {
    const remoteUserId = peerUserIdRef.current;

    if (remoteUserId && socketRef.current) {
      socketRef.current.emit("end_call", {
        to: remoteUserId,
      });
    }

    cleanupCall();
  }, [cleanupCall]);

  // --------------------------------
  // MUTE MICROPHONE
  // --------------------------------

  const toggleMute = () => {
    const stream = localStreamRef.current;

    if (!stream) return;

    stream.getAudioTracks().forEach((track) => {
      track.enabled = isMuted;
    });

    setIsMuted((previous) => !previous);
  };

  // --------------------------------
  // CAMERA ON / OFF
  // --------------------------------

  const toggleCamera = () => {
    const stream = localStreamRef.current;

    if (!stream) return;

    stream.getVideoTracks().forEach((track) => {
      track.enabled = cameraOff;
    });

    setCameraOff((previous) => !previous);
  };

  // --------------------------------
  // SOCKET CONNECTION
  // --------------------------------

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    socket.on("connect_error", (error) => {
      console.error("Call socket error:", error.message);
    });

    // Incoming call
    socket.on("incoming_call", (data) => {
      if (callStatus !== "idle") {
        socket.emit("reject_call", {
          to: data.from,
        });
        return;
      }

      peerUserIdRef.current = data.from;

      setIncomingCall(data);
      setCallType(data.callType);
      setCallStatus("incoming");
    });

    // Call accepted by receiver
    socket.on("call_accepted", async (data) => {
      try {
        if (!peerRef.current) return;

        await peerRef.current.setRemoteDescription(
          new RTCSessionDescription(data.answer)
        );

        await flushPendingCandidates();

        setCallStatus("connecting");
      } catch (error) {
        console.error("Call answer error:", error);
        cleanupCall();
      }
    });

    // ICE candidate received
    socket.on("ice_candidate", async (data) => {
      try {
        if (!peerRef.current || !peerRef.current.remoteDescription) {
          pendingCandidatesRef.current.push(data.candidate);
          return;
        }

        await peerRef.current.addIceCandidate(
          new RTCIceCandidate(data.candidate)
        );
      } catch (error) {
        console.error("Received ICE error:", error);
      }
    });

    // Call rejected
    socket.on("call_rejected", () => {
      cleanupCall();
      setCallError("Call was rejected.");
    });

    // Call ended by other user
    socket.on("call_ended", () => {
      cleanupCall();
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }

      cleanupCall();
    };
  }, [flushPendingCandidates, cleanupCall]);

  // --------------------------------
  // EXPOSE START CALL TO DASHBOARD
  // --------------------------------

  useEffect(() => {
    onReady?.({
      startCall,
    });
  }, [onReady, startCall]);

  // --------------------------------
  // ATTACH STREAMS TO VIDEO ELEMENTS
  // --------------------------------

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [localStream, remoteStream]);

  // --------------------------------
  // UI
  // --------------------------------

  const displayName =
    activeUser?.name || "Unknown user";

  if (
    callStatus === "idle" &&
    !incomingCall &&
    !callError
  ) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 text-white">

      <div className="relative flex h-full max-h-[850px] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-[#111b21]">

        {/* Incoming Call */}

        {incomingCall && (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6">

            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#075e54] text-4xl font-bold">
              {displayName.charAt(0).toUpperCase()}
            </div>

            <div className="text-center">
              <h2 className="text-2xl font-semibold">
                {displayName}
              </h2>

              <p className="mt-2 text-gray-400">
                Incoming {incomingCall.callType} call...
              </p>
            </div>

            <div className="mt-10 flex items-center gap-12">

              <button
                onClick={rejectCall}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600"
              >
                <PhoneOff size={28} />
              </button>

              <button
                onClick={acceptCall}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-green-600"
              >
                <Phone size={28} />
              </button>

            </div>
          </div>
        )}

        {/* Active Call */}

        {!incomingCall && callStatus !== "idle" && (
          <div className="flex flex-1 flex-col">

            {/* Header */}

            <div className="p-5 text-center">
              <h2 className="text-xl font-semibold">
                {displayName}
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                {callStatus === "calling" && "Calling..."}
                {callStatus === "connecting" && "Connecting..."}
                {callStatus === "connected" && "Connected"}
              </p>
            </div>

            {/* Remote Video */}

            <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">

              {callType === "video" && remoteStream && (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              )}

              {callType === "audio" && (
                <audio
                  ref={remoteAudioRef}
                  autoPlay
                />
              )}

              {!remoteStream && (
                <div className="text-center text-gray-400">
                  <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-[#075e54] text-3xl font-bold">
                    {displayName.charAt(0).toUpperCase()}
                  </div>

                  <p>Waiting for other person...</p>
                </div>
              )}

              {/* Local Video Preview */}

              {callType === "video" && localStream && (
                <div className="absolute right-4 top-4 h-32 w-24 overflow-hidden rounded-xl border border-white/30 bg-gray-900">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

            </div>

            {/* Controls */}

            <div className="flex items-center justify-center gap-6 bg-[#202c33] p-7">

              <button
                onClick={toggleMute}
                className={`flex h-14 w-14 items-center justify-center rounded-full ${
                  isMuted ? "bg-white text-black" : "bg-[#374248]"
                }`}
              >
                {isMuted ? <MicOff /> : <Mic />}
              </button>

              {callType === "video" && (
                <button
                  onClick={toggleCamera}
                  className={`flex h-14 w-14 items-center justify-center rounded-full ${
                    cameraOff ? "bg-white text-black" : "bg-[#374248]"
                  }`}
                >
                  {cameraOff ? <VideoOff /> : <Video />}
                </button>
              )}

              <button
                onClick={endCall}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600"
              >
                <PhoneOff />
              </button>

            </div>
          </div>
        )}

        {/* Error Message */}

        {callError && (
          <div className="absolute bottom-5 left-4 right-4 rounded-xl bg-red-600 p-4 text-center text-sm">
            {callError}

            <button
              onClick={() => setCallError("")}
              className="ml-3 font-bold underline"
            >
              Close
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
