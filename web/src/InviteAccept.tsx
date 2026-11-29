import { type FormEvent, useEffect, useState } from "react";
import { createAuthService, type AuthRole, type AuthSession } from "./auth";

type Preview = { email: string; role: AuthRole };

function tokenFromPath(pathname: string) {
  const match = pathname.match(/^\/invite\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : "";
}

export default function InviteAccept() {
  const auth = createAuthService();
  const token = tokenFromPath(window.location.pathname);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setError("This invite link is incomplete.");
      return;
    }
    fetch(`${auth.apiUrl}/api/invites/${encodeURIComponent(token)}`)
      .then(async response => {
        if (!response.ok) throw new Error("This invite is no longer valid.");
        return response.json() as Promise<Preview>;
      })
      .then(body => { if (!cancelled) setPreview(body); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "This invite is no longer valid."); });
    return () => { cancelled = true; };
  }, [auth.apiUrl, token]);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${auth.apiUrl}/api/auth/accept-invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name: String(form.get("name") ?? ""), password: String(form.get("password") ?? "") }),
      });
      const body = await response.json().catch(() => null) as { accessToken?: string; expiresAt?: string; error?: string } | null;
      if (!response.ok || !body?.accessToken || !body.expiresAt) throw new Error(body?.error || "This invite could not be accepted.");
      sessionStorage.setItem("ctosfit.local.session", JSON.stringify({ accessToken: body.accessToken, expiresAt: Date.parse(body.expiresAt) }));
      const restored = await auth.restore();
      setSession(restored);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This invite could not be accepted.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="not-found-page" id="main-content">
    <a className="wordmark" href="/"><span className="brand-mark" aria-hidden="true">C</span><span>ctosfit</span></a>
    <p className="eyebrow"><span className="eyebrow-line" /> INVITE</p>
    <h1>Join your box.</h1>
    {preview && <p>{preview.email} is invited as {preview.role.replaceAll("_", " ").toLowerCase()}.</p>}
    {!session && preview && <form className="workspace-form" onSubmit={event => void accept(event)}>
      <label>Name<input name="name" required maxLength={120} autoComplete="name" /></label>
      <label>Password<input name="password" type="password" required minLength={12} maxLength={200} autoComplete="new-password" /></label>
      <button className="button button-dark" disabled={busy} type="submit">Create account</button>
    </form>}
    {session && <p>Your account is ready. <a href="/">Continue to Ctosfit</a></p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </main>;
}
