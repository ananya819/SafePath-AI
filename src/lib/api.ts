const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function signup(name: string, email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "Signup failed");
  return res.json();
}

export async function login(email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "Login failed");
  return res.json();
}

export async function getMe() {
  const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Not authenticated");
  return res.json();
}

export async function getMyStats() {
  const res = await fetch(`${API_BASE}/users/me/stats`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not fetch stats");
  return res.json();
}

export async function getHazards(status?: string) {
  const url = status ? `${API_BASE}/hazards?status=${status}` : `${API_BASE}/hazards`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch hazards");
  return res.json();
}

export async function getDashboardStats() {
  const res = await fetch(`${API_BASE}/dashboard`);
  if (!res.ok) throw new Error("Failed to fetch dashboard stats");
  return res.json();
}