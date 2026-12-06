import axios from "axios";
import toast from "react-hot-toast";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8080",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15_000,
});

// ── Request interceptor: attach JWT from localStorage once ──
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor: handle errors globally ──
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const data = error.response?.data;
      const message =
        (typeof data === "string"
          ? data
          : (data as { message?: string; detail?: string })?.message ??
            (data as { detail?: string })?.detail) || error.message;

      // Login/signup failures are not "session expired" — let the forms show
      // the field-level error themselves instead of clearing auth here.
      if (error.config?.url?.includes("/api/auth/")) {
        return Promise.reject(error);
      }

      if (status === 401) {
        // No or expired login: clear it and let the AuthGuard send the user to the login page.
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.dispatchEvent(new CustomEvent("auth:logout"));
        toast.error("Session expired. Please log in again.");
      } else if (status === 403) {
        // Logged in, but not allowed (closed meeting, someone else's meeting): say why, keep the session.
        toast.error(message || "You don't have access to this.");
      } else if (!error.response) {
        toast.error(
          error.code === "ECONNABORTED"
            ? "The server took too long to answer. Please try again."
            : "Can't reach the server. Check that the backend is running."
        );
      } else if (status && status >= 500) {
        toast.error(message || "Server error. Please try again later.");
      } else if (message) {
        toast.error(message);
      }
    }
    return Promise.reject(error);
  }
);

export default api;