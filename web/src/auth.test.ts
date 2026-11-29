import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthService, readAuthMode } from "./auth";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("readAuthMode", () => {
  it("uses local sign-in unless the build selects oidc", () => {
    vi.stubEnv("VITE_AUTH_MODE", "");
    expect(readAuthMode()).toBe("local");
    vi.stubEnv("VITE_AUTH_MODE", "oidc");
    expect(readAuthMode()).toBe("oidc");
  });
});

describe("local auth", () => {
  it("stores the login token and loads the current user", async () => {
    vi.stubEnv("VITE_AUTH_MODE", "local");
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const storage = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/api/auth/login")) {
        return new Response(JSON.stringify({ accessToken: "local-token", tokenType: "Bearer", expiresIn: 900, expiresAt: "2099-01-01T00:00:00Z" }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: "user-1", email: "ada@box.test", name: "Ada", roles: ["ATHLETE"] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const auth = createAuthService();
    const session = await auth.login({ email: "ada@box.test", password: "long-password" });
    expect(session.accessToken).toBe("local-token");
    expect(auth.currentUser()?.roles).toEqual(["ATHLETE"]);
    expect(auth.getAccessToken()).toBe("local-token");
    const loginCall = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const loginBody = JSON.parse(String(loginCall[1].body));
    expect(loginBody.password).toBe("long-password");
    auth.logout();
    expect(auth.getAccessToken()).toBeNull();
  });
});
