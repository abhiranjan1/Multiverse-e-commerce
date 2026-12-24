"use client";

import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { useVendor } from "../../../lib/useVendor";
import { Alert, EmptyState, PageSpinner, Spinner } from "../../../components/ui";

interface StaffMember {
  uid: string;
  name: string;
  email: string;
  isOwner: boolean;
}

export default function VendorTeamPage() {
  const { vendor, loading: vendorLoading } = useVendor();
  const [members, setMembers] = useState<StaffMember[] | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  function load() {
    if (vendor) api<StaffMember[]>(`/vendors/${vendor.id}/staff`).then(setMembers).catch((e) => setError(e.message));
  }
  useEffect(load, [vendor?.id]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setInviting(true);
    setError("");
    try {
      await api(`/vendors/${vendor!.id}/staff`, { method: "POST", body: { email } });
      setEmail("");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setInviting(false);
    }
  }

  async function remove(uid: string) {
    if (!window.confirm("Remove this person from your team? They'll lose access to this store.")) return;
    setRemoving(uid);
    setError("");
    try {
      await api(`/vendors/${vendor!.id}/staff/${uid}`, { method: "DELETE" });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRemoving(null);
    }
  }

  if (vendorLoading) return <PageSpinner />;
  if (!vendor) return <EmptyState title="No store found" body="Register a store first from the vendor panel." />;

  return (
    <main>
      <h1 className="text-2xl font-extrabold mb-2">Team</h1>
      <p className="text-muted text-sm mb-6">
        Invite staff to help manage {vendor.storeName} — they get the same access to products, orders and shipments
        as you, scoped to this store only. They need a Multiverse account already.
      </p>

      <form className="card card-pad row gap-2 mb-6" onSubmit={invite}>
        <input
          className="input flex-1"
          type="email"
          required
          placeholder="teammate@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn btn-primary" disabled={inviting} type="submit">
          {inviting ? <Spinner size={14} /> : "Invite"}
        </button>
      </form>

      {error && <Alert kind="danger">{error}</Alert>}

      {members === null ? (
        <PageSpinner />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.uid}>
                  <td className="font-medium">{m.name}</td>
                  <td className="text-muted">{m.email}</td>
                  <td>{m.isOwner ? "Owner" : "Staff"}</td>
                  <td>
                    {!m.isOwner && (
                      <button
                        className="btn btn-ghost btn-sm"
                        disabled={removing === m.uid}
                        onClick={() => remove(m.uid)}
                      >
                        {removing === m.uid ? <Spinner size={14} /> : "Remove"}
                      </button>
                    )}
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
