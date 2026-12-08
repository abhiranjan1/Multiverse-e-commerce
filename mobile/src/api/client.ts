import AsyncStorage from "@react-native-async-storage/async-storage";

// Point at your machine's LAN IP when testing on a physical device
// (localhost refers to the device itself, not your dev machine).
export const API_HOST = "http://localhost:4000";
const API_BASE = `${API_HOST}/api`;

export async function api<T>(path: string, options: { method?: string; body?: any } = {}): Promise<T> {
  const token = await AsyncStorage.getItem("token");
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json();
}
