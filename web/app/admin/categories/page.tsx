"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { Alert, EmptyState, PageSpinner, Spinner } from "../../../components/ui";

interface Category {
  id: string;
  name: string;
  parentId?: string | null;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Record<string, string>>({});

  function load() {
    api<Category[]>("/admin/categories").then(setCategories).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/admin/categories", { method: "POST", body: { name, parentId: parentId || undefined } });
      setName("");
      setParentId("");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function rename(id: string) {
    const newName = editing[id]?.trim();
    if (!newName) return;
    setBusy(id);
    setError("");
    try {
      await api(`/admin/categories/${id}`, { method: "PATCH", body: { name: newName } });
      setEditing((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this category? Products already using it will keep the stale id.")) return;
    setBusy(id);
    setError("");
    try {
      await api(`/admin/categories/${id}`, { method: "DELETE" });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-2">Categories</h1>
      <p className="text-muted text-sm mb-6">
        Manage the categories shown on the homepage and in vendors&apos; product forms.
      </p>

      <form className="card card-pad row gap-2 wrap mb-6" onSubmit={create}>
        <input className="input flex-1" required placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="select" value={parentId} onChange={(e) => setParentId(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="">No parent (top-level)</option>
          {(categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button className="btn btn-primary" disabled={saving} type="submit">
          {saving ? <Spinner size={14} /> : "Add category"}
        </button>
      </form>

      {error && <Alert kind="danger">{error}</Alert>}

      {categories === null ? (
        <PageSpinner />
      ) : categories.length === 0 ? (
        <EmptyState title="No categories yet" body="Add your first category above." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Parent</th><th></th></tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td>
                    <input
                      className="input"
                      style={{ maxWidth: 240 }}
                      value={editing[c.id] ?? c.name}
                      onChange={(e) => setEditing((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    />
                  </td>
                  <td className="text-muted">{categories.find((p) => p.id === c.parentId)?.name ?? "—"}</td>
                  <td>
                    <div className="row gap-2">
                      <button className="btn btn-secondary btn-sm" disabled={busy === c.id} onClick={() => rename(c.id)}>
                        {busy === c.id ? <Spinner size={14} /> : "Save"}
                      </button>
                      <button className="btn btn-ghost btn-sm" disabled={busy === c.id} onClick={() => remove(c.id)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
