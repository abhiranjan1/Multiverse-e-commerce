"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import { saveSession, SessionUser } from "../../lib/auth";
import { Alert, Spinner } from "../../components/ui";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function signup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await api<{ token: string; user: SessionUser }>("/auth/signup", {
        method: "POST",
        body: { name, email, phone: phone || undefined, password },
      });
      saveSession(result.token, result.user);
      router.push("/");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-narrow" style={{ paddingTop: 64, paddingBottom: 64 }}>
      <div className="card card-pad-lg fade-in">
        <h1 className="text-2xl font-extrabold">Create your account</h1>
        <p className="text-muted text-sm mt-1 mb-6">Join Multiverse to shop or start selling.</p>

        <form className="grid-form" onSubmit={signup}>
          <div className="field">
            <label>Full name</label>
            <input className="input" required placeholder="Jane Doe" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input className="input" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label>Phone (optional)</label>
            <input className="input" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field">
            <label>Password</label>
            <input className="input" type="password" required minLength={8} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <Alert kind="danger">{error}</Alert>}
          <button className="btn btn-primary btn-block mt-2" disabled={loading} type="submit">
            {loading ? <Spinner /> : "Create account"}
          </button>
        </form>

        <p className="text-sm text-muted mt-4">
          Already have an account? <Link href="/login" className="text-brand font-semibold">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
