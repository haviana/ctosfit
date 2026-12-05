import { describe, expect, it } from "vitest";
import { resolveAppRoute, resolveRouteForRender, signInDestination } from "./routes";

describe("resolveAppRoute", () => {
  it.each([
    ["/sign-in", "sign-in"],
    ["/sign-in/", "sign-in"],
    ["/coach", "coach"],
    ["/coach/", "coach"],
    ["/athlete", "athlete"],
    ["/athlete/", "athlete"],
    ["/", "home"],
    ["/invite/token", "invite"],
    ["/invite/", "not-found"],
    ["/unknown", "not-found"],
  ] as const)("maps %s to %s", (path, expected) => {
    expect(resolveAppRoute(path)).toBe(expected);
  });
});

describe("resolveRouteForRender", () => {
  it("renders the originating athlete route on a dedicated OIDC callback path", () => {
    expect(resolveRouteForRender("/auth/callback", true, "/athlete")).toBe("athlete");
  });

  it("renders the focused sign-in screen for callbacks started there", () => {
    expect(resolveRouteForRender("/auth/callback", true, "/sign-in?workspace=athlete")).toBe("sign-in");
    expect(resolveRouteForRender("/invite/token", false, "/sign-in")).toBe("invite");
  });

  it("keeps unknown non-callback paths on the not-found route", () => {
    expect(resolveRouteForRender("/auth/callback", false, "/athlete")).toBe("not-found");
  });
});


describe("signInDestination", () => {
  it.each([
    ["?workspace=coach", "/coach"],
    ["?workspace=athlete", "/athlete"],
    ["", "/#member-workspace"],
    ["?workspace=https://other.example", "/#member-workspace"],
    ["?workspace=coach&next=//other.example", "/#member-workspace"],
  ])("restricts %s to a known local destination", (search, path) => {
    expect(signInDestination(search)).toBe(path);
  });
});
