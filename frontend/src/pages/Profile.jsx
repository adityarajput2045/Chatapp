
import { useState } from "react";
import {
  Camera,
  UserRound,
  MessageCircle,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Profile() {
  const [name, setName] = useState("");
  const [about, setAbout] = useState(
    "Hey there! I am using ChatApp."
  );
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleImage = (e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    setError("Please select an image");
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    setError("Image must be under 2MB");
    return;
  }

  setImage(file);
  setPreview(URL.createObjectURL(file));
  setError("");
};

  const saveProfile = async (e) => {
  e.preventDefault();
  setError("");

  if (!name.trim()) {
    setError("Please enter your name");
    return;
  }

  try {
    setLoading(true);

    const token = localStorage.getItem("token");

    const formData = new FormData();

    formData.append("name", name);
    formData.append("about", about);

    if (image) {
      formData.append("profileImage", image);
    }

    const response = await fetch(
      "http://localhost:5000/api/profile/update",
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Profile update failed");
    }

    localStorage.setItem("user", JSON.stringify(data.user));

    navigate("/dashboard");  

  } catch (error) {
    setError(error.message);
  } finally {
    setLoading(false);
  }
};

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">

      <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl p-8 sm:p-10">

        <div className="flex justify-center mb-6">
          <div className="bg-emerald-500 p-3 rounded-2xl text-white">
            <MessageCircle size={30} />
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Complete Your Profile
          </h1>

          <p className="text-slate-500 text-sm mt-3">
            Let's make your account personal.
          </p>
        </div>

        <form onSubmit={saveProfile}>

          <div className="flex justify-center mb-8">
            <label className="relative cursor-pointer group">

              <div className="w-32 h-32 rounded-full bg-emerald-50 border-4 border-emerald-100 overflow-hidden flex items-center justify-center">

                {preview ? (
                  <img
                    src={preview}
                    alt="Profile preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserRound
                    size={55}
                    className="text-emerald-500"
                  />
                )}

              </div>

              <div className="absolute bottom-1 right-1 bg-emerald-500 text-white p-3 rounded-full border-4 border-white">
                <Camera size={18} />
              </div>

              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImage}
              />

            </label>
          </div>

          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Your Name
          </label>

          <input
            type="text"
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            className="w-full px-4 py-4 border border-slate-200 rounded-xl outline-none focus:border-emerald-500"
          />

          <label className="block text-sm font-semibold text-slate-700 mt-6 mb-2">
            About
          </label>

          <textarea
            value={about}
            maxLength={150}
            onChange={(e) => setAbout(e.target.value)}
            rows={3}
            placeholder="Write something about yourself..."
            className="w-full px-4 py-4 border border-slate-200 rounded-xl outline-none focus:border-emerald-500 resize-none"
          />

          <p className="text-right text-xs text-slate-400 mt-1">
            {about.length}/150
          </p>

          {error && (
            <p className="text-red-500 text-sm mt-4">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-6 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white py-4 rounded-xl font-semibold flex items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 className="animate-spin" />
            ) : (
              <>
                Save & Continue
                <ArrowRight size={19} />
              </>
            )}
          </button>

        </form>

        <p className="text-center text-xs text-slate-400 mt-8">
          Your profile helps friends recognize you.
        </p>

      </div>
    </div>
  );
}
