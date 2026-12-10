"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import { saveSession, SessionUser } from "../../lib/auth";
import { Alert, Spinner } from "../../components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await api<{ token: string; user: SessionUser }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      saveSession(result.token, result.user);
      router.push(result.user.role === "admin" ? "/admin" : result.user.role.startsWith("vendor") ? "/vendor" : "/");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function fill(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("ChangeMe123!");
  }

  return (
    <main className="page-narrow" style={{ paddingTop: 64, paddingBottom: 64 }}>
      <div className="card card-pad-lg fade-in">
        <h1 className="text-2xl font-extrabold">Welcome back</h1>
        <p className="text-muted text-sm mt-1 mb-6">Sign in to continue to Multiverse.</p>

        <form className="grid-form" onSubmit={login}>
          <div className="field">
            <label>Email</label>
            <input className="input" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label>Password</label>
            <input className="input" type="password" required placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <Alert kind="danger">{error}</Alert>}
          <button className="btn btn-primary btn-block mt-2" disabled={loading} type="submit">
            {loading ? <Spinner /> : "Sign in"}
          </button>
        </form>

        <p className="text-sm text-muted mt-4">
          New here? <Link href="/signup" className="text-brand font-semibold">Create an account</Link>
        </p>

        <hr className="divider" style={{ margin: "20px 0" }} />
        <p className="text-xs text-faint mb-2">Demo accounts (password: ChangeMe123!)</p>
        <div className="row gap-2 wrap">
          <button type="button" className="chip" onClick={() => fill("admin@example.com")}>Admin</button>
          <button type="button" className="chip" onClick={() => fill("priya@freshmart.example")}>Vendor</button>
        </div>
      </div>
    </main>
  );
}
