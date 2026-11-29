import { type FormEvent, useEffect, useState } from "react";
import type { AuthRole } from "./auth";

type PendingInvite = { id: string; email: string; role: AuthRole; expiresAt: string; createdAt: string; inviteLink?: string };

const roleLabels: Record<AuthRole, string> = {
  BOX_OWNER: "Box owner",
  COACH: "Coach",
  ATHLETE: "Athlete",
};

export default function InviteManager({ apiUrl, accessToken, roles }: { apiUrl: string; accessToken: string; roles: AuthRole[] }) {
  const canInviteOwner = roles.includes("BOX_OWNER");
  const choices: AuthRole[] = canInviteOwner ? ["BOX_OWNER", "COACH", "ATHLETE"] : ["ATHLETE"];
  const [pending, setPending] = useState<PendingInvite[]>([]);
  const [latestLink, setLatestLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load() {
    const response = await fetch(`${apiUrl}/api/invites`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error("Invites could not be loaded.");
    setPending(await response.json() as PendingInvite[]);
  }

  useEffect(() => { load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Invites could not be loaded.")); }, [accessToken, apiUrl]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const response = await fetch(`${apiUrl}/api/invites`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email: String(form.get("email") ?? ""), role: String(form.get("role") ?? "ATHLETE") }),
      });
      const body = await response.json().catch(() => null) as { inviteLink?: string; error?: string } | null;
      if (!response.ok || !body?.inviteLink) throw new Error(body?.error || "The invite could not be created.");
      setLatestLink(body.inviteLink);
      event.currentTarget.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The invite could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError("");
    const response = await fetch(`${apiUrl}/api/invites/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) {
      setError("The invite could not be revoked.");
      return;
    }
    setPending(items => items.filter(item => item.id !== id));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(latestLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return <div className="connected-card">
    <h3>Invite someone</h3>
    <p>Create a single-use link and share it yourself. It expires after 7 days. No email is sent.</p>
    <form className="workspace-form" onSubmit={event => void create(event)}>
      <label>Email<input name="email" type="email" required autoComplete="off" /></label>
      <label>Role<select name="role" defaultValue={choices[0]}>{choices.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
      <button className="button button-dark" disabled={busy} type="submit">Create invite</button>
    </form>
    {latestLink && <div className="invite-link-row">
      <label>Invite link<input readOnly value={latestLink} onFocus={event => event.currentTarget.select()} /></label>
      <button className="button button-outline" type="button" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</button>
    </div>}
    <ul className="invite-list">
      {pending.map(invite => <li key={invite.id}>
        <span>{invite.email}</span>
        <span>{roleLabels[invite.role]}</span>
        <button type="button" onClick={() => void revoke(invite.id)}>Revoke</button>
      </li>)}
    </ul>
    {pending.length === 0 && <p>No pending invites.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
