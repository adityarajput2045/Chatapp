
import { useState } from "react";
import {
  MessageCircle,
  ArrowLeft,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const API_URL = "http://localhost:5000/api/auth";

export default function Login() {
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const navigate = useNavigate();

  // SEND OTP
  const sendOTP = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Please enter a valid mobile number");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/send-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to send OTP");
      }

      setStep("otp");
      setSuccess("OTP generated! Check your backend terminal.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // VERIFY OTP
  const verifyOTP = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!/^\d{6}$/.test(otp)) {
      setError("Enter a valid 6 digit OTP");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/verify-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone, otp }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "OTP verification failed");
      }

      // Save authentication details
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      if (data.user.name?.trim()) {
        navigate("/dashboard");
      }else {
        navigate("/profile");
      }

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">

      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-8 sm:p-10">

        <div className="flex justify-center mb-8">
          <div className="bg-emerald-500 p-4 rounded-2xl text-white">
            <MessageCircle size={35} />
          </div>
        </div>

        {step === "phone" ? (
          <>
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold text-slate-800">
                Welcome to ChatApp
              </h1>

              <p className="text-slate-500 mt-3 text-sm">
                Enter your mobile number to continue
              </p>
            </div>

            <form onSubmit={sendOTP}>
              <label className="block text-sm font-semibold mb-2">
                Mobile Number
              </label>

              <div className="flex border border-slate-200 rounded-xl overflow-hidden focus-within:border-emerald-500">
                <span className="bg-slate-100 px-4 py-4 text-slate-700">
                  🇮🇳 +91
                </span>

                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Enter mobile number"
                  className="w-full px-4 outline-none"
                />
              </div>

              {error && (
                <p className="text-red-500 text-sm mt-3">{error}</p>
              )}

              <button
                disabled={loading}
                className="w-full mt-6 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white py-4 rounded-xl font-semibold flex justify-center items-center gap-2"
              >
                {loading ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Send OTP"
                )}
              </button>
            </form>
          </>
        ) : (
          <>
            <button
              onClick={() => {
                setStep("phone");
                setOtp("");
                setError("");
                setSuccess("");
              }}
              className="flex items-center gap-2 text-slate-500 mb-7"
            >
              <ArrowLeft size={18} />
              Change number
            </button>

            <div className="text-center mb-8">
              <ShieldCheck
                size={45}
                className="text-emerald-500 mx-auto mb-4"
              />

              <h1 className="text-3xl font-bold text-slate-800">
                Verify OTP
              </h1>

              <p className="text-slate-500 mt-3 text-sm">
                Enter the code for +91 {phone}
              </p>
            </div>

            <form onSubmit={verifyOTP}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, ""))
                }
                placeholder="000000"
                className="w-full border border-slate-200 rounded-xl px-4 py-4 text-center tracking-[12px] text-2xl font-bold outline-none focus:border-emerald-500"
              />

              {error && (
                <p className="text-red-500 text-sm mt-3">{error}</p>
              )}

              {success && (
                <p className="text-emerald-600 text-sm mt-3 text-center">
                  {success}
                </p>
              )}

              <button
                disabled={loading}
                className="w-full mt-6 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white py-4 rounded-xl font-semibold flex justify-center items-center gap-2"
              >
                {loading ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Verify & Login"
                )}
              </button>
            </form>
          </>
        )}

        <p className="text-center text-xs text-slate-400 mt-10">
          Secure messaging starts here.
        </p>
      </div>
    </div>
  );
}
