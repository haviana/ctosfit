import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createAuthService, sessionRoles } from "./auth";
import { signInDestination } from "./routes";
import { Button, TextField, Toast } from "./workspace-components";

export default function SignInScreen() {
  const auth = useMemo(() => createAuthService(), []);
  const [phase, setPhase] = useState<"restoring" | "ready" | "submitting">("restoring");
  const [error, setError] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;
    auth.restore().then(session => {
      if (!active) return;
      if (session) window.location.replace(signInDestination(window.location.search, sessionRoles(session)));
      else setPhase("ready");
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "Sign-in could not be completed.");
      setPhase("ready");
    });
    return () => { active = false; };
  }, [auth]);

  async function signIn(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (phase !== "ready" || submitting.current) return;
    const form = event ? new FormData(event.currentTarget) : null;
    submitting.current = true;
    setError("");
    setPhase("submitting");
    try {
      const session = await auth.login({ email: String(form?.get("email") ?? ""), password: String(form?.get("password") ?? "") });
      window.location.replace(signInDestination(window.location.search, sessionRoles(session)));
    } catch (reason) {
      submitting.current = false;
      setPhase("ready");
      setError(reason instanceof Error ? reason.message : "Sign-in could not be completed.");
    }
  }

  return <main className="sign-in-screen">
    <div className="sign-in-panel">
      <a className="wordmark" href="/" aria-label="Ctosfit home">
        <span className="brand-mark" aria-hidden="true">C</span><span>ctosfit</span>
      </a>
      <h1>Sign in to Ctosfit</h1>
      <p>Access is by invitation. Ask your box owner or coach for an invite if you need an account.</p>
      {phase === "restoring" ? <Toast>Checking your session…</Toast>
        : auth.mode === "local" ? <form className="sign-in-form" onSubmit={event => void signIn(event)}>
          <TextField label="Email" name="email" type="email" autoComplete="username" required />
          <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
          <Button type="submit" disabled={phase === "submitting"}>{phase === "submitting" ? "Signing in…" : "Sign in"}</Button>
        </form>
        : auth.isConfigured() ? <Button onClick={() => void signIn()} disabled={phase === "submitting"}>
          {phase === "submitting" ? "Connecting…" : "Continue with your identity provider"}
        </Button>
        : <Toast tone="error">Identity provider sign-in is unavailable. Contact your box administrator.</Toast>}
      {error && <Toast tone="error">{error}</Toast>}
    </div>
  </main>;
}
