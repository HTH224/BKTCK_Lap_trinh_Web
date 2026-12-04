import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useBillingStore } from "./billingStore";

const AuthContext = createContext(null);
const API_BASE_URL = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function apiUrl(path) {
  if (import.meta.env.PROD && !API_BASE_URL) {
    throw new Error("Chưa cấu hình địa chỉ API cho website đã triển khai (VITE_API_URL).");
  }
  return `${API_BASE_URL}${path}`;
}

function normalizeUser(user = {}) {
  const email = typeof user.email === "string" ? user.email : "";
  const fullName = typeof user.fullName === "string" && user.fullName.trim()
    ? user.fullName.trim()
    : typeof user.name === "string" && user.name.trim()
      ? user.name.trim()
      : email.split("@")[0] || "Người dùng";

  return { ...user, fullName, email, role: user.role || "tenant" };
}

async function sendAuthRequest(path, data, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(apiUrl(path), {
    method: data ? "POST" : "GET",
    headers,
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.message || "Không gửi được yêu cầu. Vui lòng thử lại.");
    error.status = response.status;
    throw error;
  }

  return result;
}

async function sendApiRequest(path, options, token) {
  const headers = {};
  if (options.body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(apiUrl(path), {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const result = response.status === 204 ? null : await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result?.message || "Không gửi được yêu cầu. Vui lòng thử lại.");
    error.status = response.status;
    throw error;
  }

  return result;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("nhaTroToken"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  const apiRequest = useCallback(
    (path, options = {}) => sendApiRequest(path, options, token),
    [token]
  );

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    sendAuthRequest("/api/auth/me", null, token)
      .then((result) => {
        if (active) setUser(normalizeUser(result.user));
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          localStorage.removeItem("nhaTroToken");
          setToken(null);
        }
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function saveSession(path, data) {
    const result = await sendAuthRequest(path, data);
    localStorage.setItem("nhaTroToken", result.token);
    setToken(result.token);
    setUser(normalizeUser(result.user));
  }

  function register(fullName, email, password) {
    return saveSession("/api/auth/register", { fullName, email, password });
  }

  function login(email, password) {
    return saveSession("/api/auth/login", { email, password });
  }

  function logout() {
    localStorage.removeItem("nhaTroToken");
    useBillingStore.getState().clearBills();
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, register, login, logout, apiRequest }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth cần được dùng bên trong AuthProvider.");
  return context;
}
