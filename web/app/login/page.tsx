"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";

/** Real login screen — replaces the old "set localStorage manually" workaround. */
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function login() {
    try {
      const result = await api<{ token: string; user: { role: string } }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      localStorage.setItem("token", result.token);
      router.push(result.user.role === "admin" ? "/admin" : "/");
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <main style={{ maxWidth: 360, margin: "80px auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Sign in</h1>
      <input
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        style={{ display: "block", width: "100%", padding: 10, marginBottom: 12 }}
      />
      <input
        placeholder="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        style={{ display: "block", width: "100%", padding: 10, marginBottom: 12 }}
      />
      {error && <p style={{ color: "red" }}>{error}</p>}
      <button onClick={login} style={{ width: "100%", padding: 10 }}>
        Sign in
      </button>
      <p style={{ fontSize: 13, color: "#666", marginTop: 16 }}>
        Seeded accounts: admin@example.com / ChangeMe123! (admin), priya@freshmart.example / ChangeMe123! (vendor)
      </p>
    </main>
  );
}
