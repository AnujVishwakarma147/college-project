export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export function readSession() {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const value = localStorage.getItem("user") || sessionStorage.getItem("user");
  try {
    return { token, user: value ? JSON.parse(value) : null };
  } catch {
    return { token, user: null };
  }
}

export function clearSession() {
  [localStorage, sessionStorage].forEach((s) => {
    s.removeItem("token");
    s.removeItem("user");
  });
}

export async function request(path, { token, ...options } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
    });
  } catch {
    throw new Error("Cannot reach the server. Check that the backend is running.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "Request failed. Please try again.");
  }
  return response;
}

export const json = (body) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const formatSize = (bytes) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
