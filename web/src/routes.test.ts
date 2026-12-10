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

describe("signInDestination by role", () => {
  it.each([
    [["BOX_OWNER"], "/coach"],
    [["COACH"], "/coach"],
    [["ATHLETE"], "/athlete"],
    [["ATHLETE", "COACH"], "/coach"],
    [[], "/#member-workspace"],
  ] as const)("sends %j to %s when no workspace is requested", (roles, path) => {
    expect(signInDestination("", roles)).toBe(path);
  });

  it("lets an explicit workspace request win over the account roles", () => {
    expect(signInDestination("?workspace=athlete", ["BOX_OWNER"])).toBe("/athlete");
    expect(signInDestination("?workspace=coach", ["ATHLETE"])).toBe("/coach");
  });

  it("ignores unknown search values and roles", () => {
    expect(signInDestination("?workspace=https://other.example", ["ATHLETE"])).toBe("/athlete");
    expect(signInDestination("", ["SUPERUSER"])).toBe("/#member-workspace");
  });
});
