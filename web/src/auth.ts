import { beginSignIn, clearSession, finishSignInOnce, readOidcConfig, readSession } from "./oidc";

export type AuthRole = "BOX_OWNER" | "COACH" | "ATHLETE";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  roles: AuthRole[];
};

export type AuthSession = {
  accessToken: string;
  expiresAt: number;
  user: AuthUser | null;
};

export type AuthService = {
  mode: "local" | "oidc";
  apiUrl: string;
  isConfigured(): boolean;
  login(credentials: { email: string; password: string }): Promise<AuthSession>;
  logout(): void;
  getAccessToken(): string | null;
  currentUser(): AuthUser | null;
  restore(): Promise<AuthSession | null>;
};

const KNOWN_ROLES: readonly AuthRole[] = ["BOX_OWNER", "COACH", "ATHLETE"];

/**
 * Account roles for routing and onboarding hints. Uses the loaded user when present, otherwise the unverified
 * `roles` claim of the access token. Never use this for authorization; the API checks the token itself.
 */
export function sessionRoles(session: AuthSession): AuthRole[] {
  if (session.user) return session.user.roles;
  try {
    const payload = session.accessToken.split(".")[1];
    if (!payload) return [];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))) as { roles?: unknown };
    if (!Array.isArray(claims.roles)) return [];
    return claims.roles.filter((role): role is AuthRole => KNOWN_ROLES.includes(role as AuthRole));
  } catch {
    return [];
  }
}

const LOCAL_SESSION_KEY = "ctosfit.local.session";

export function storeLocalSession(accessToken: string, expiresAt: number) {
  sessionStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ accessToken, expiresAt }));
}

export function readAuthMode(): "local" | "oidc" {
  return import.meta.env.VITE_AUTH_MODE?.trim() === "oidc" ? "oidc" : "local";
}

export function readApiUrl(): string {
  return (import.meta.env.VITE_API_URL?.trim() || "http://localhost:8080").replace(/\/+$/, "");
}

type StoredLocalSession = { accessToken: string; expiresAt: number };

function readStoredLocalSession(): StoredLocalSession | null {
  const raw = sessionStorage.getItem(LOCAL_SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as StoredLocalSession;
    if (!session.accessToken || session.expiresAt <= Date.now()) {
      sessionStorage.removeItem(LOCAL_SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    sessionStorage.removeItem(LOCAL_SESSION_KEY);
    return null;
  }
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error || fallback;
}

class LocalAuth implements AuthService {
  readonly mode = "local" as const;
  readonly apiUrl = readApiUrl();
  private session: AuthSession | null = null;

  isConfigured() { return true; }

  async login(credentials: { email: string; password: string }): Promise<AuthSession> {
    const response = await fetch(`${this.apiUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: credentials.email, password: credentials.password }),
    });
    if (!response.ok) throw new Error(await errorMessage(response, "Invalid email or password."));
    const token = await response.json() as { accessToken?: string; expiresIn?: number; expiresAt?: string };
    if (!token.accessToken || !token.expiresAt) throw new Error("Sign-in did not return a session.");
    const stored = { accessToken: token.accessToken, expiresAt: Date.parse(token.expiresAt) };
    storeLocalSession(stored.accessToken, stored.expiresAt);
    const user = await this.loadUser(stored.accessToken);
    this.session = { ...stored, user };
    return this.session;
  }

  logout() {
    sessionStorage.removeItem(LOCAL_SESSION_KEY);
    this.session = null;
  }

  getAccessToken() { return this.session?.accessToken ?? readStoredLocalSession()?.accessToken ?? null; }

  currentUser() { return this.session?.user ?? null; }

  async restore(): Promise<AuthSession | null> {
    const stored = readStoredLocalSession();
    if (!stored) {
      this.session = null;
      return null;
    }
    try {
      const user = await this.loadUser(stored.accessToken);
      this.session = { ...stored, user };
      return this.session;
    } catch {
      this.logout();
      return null;
    }
  }

  private async loadUser(accessToken: string): Promise<AuthUser> {
    const response = await fetch(`${this.apiUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error(await errorMessage(response, "Your session expired. Sign in again."));
    return response.json() as Promise<AuthUser>;
  }
}

class OidcAuth implements AuthService {
  readonly mode = "oidc" as const;
  readonly apiUrl = readApiUrl();
  private session: AuthSession | null = null;

  isConfigured() { return readOidcConfig() !== null; }

  async login(): Promise<AuthSession> {
    const config = readOidcConfig();
    if (!config) throw new Error("Sign-in needs setup. Configure the OIDC issuer and client ID.");
    await beginSignIn(config);
    return new Promise(() => {});
  }

  logout() {
    clearSession();
    this.session = null;
  }

  getAccessToken() { return this.session?.accessToken ?? readSession()?.accessToken ?? null; }

  currentUser() { return this.session?.user ?? null; }

  async restore(): Promise<AuthSession | null> {
    const config = readOidcConfig();
    if (config) await finishSignInOnce(config);
    const stored = readSession();
    if (!stored) {
      this.session = null;
      return null;
    }
    this.session = { accessToken: stored.accessToken, expiresAt: stored.expiresAt, user: null };
    return this.session;
  }
}

export function createAuthService(): AuthService {
  return readAuthMode() === "oidc" ? new OidcAuth() : new LocalAuth();
}
