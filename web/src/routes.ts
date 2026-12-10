export type AppRoute = "home" | "sign-in" | "coach" | "athlete" | "invite" | "not-found";

export function resolveAppRoute(pathname: string): AppRoute {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/") return "home";
  if (path === "/sign-in") return "sign-in";
  if (path === "/coach") return "coach";
  if (path === "/athlete") return "athlete";
  if (/^\/invite\/[^/]+$/.test(path)) return "invite";
  return "not-found";
}

export function resolveRouteForRender(pathname: string, isOidcCallback: boolean, returnPath: string): AppRoute {
  return resolveAppRoute(isOidcCallback ? returnPath.split("?")[0] : pathname);
}


/**
 * Where to go after signing in. An explicit `?workspace=` hint wins; otherwise the account's roles pick the
 * workspace. This is a navigation convenience only: the API enforces what each role may actually do.
 */
export function signInDestination(
  search: string,
  roles: readonly string[] = [],
): "/coach" | "/athlete" | "/#member-workspace" {
  if (search === "?workspace=coach") return "/coach";
  if (search === "?workspace=athlete") return "/athlete";
  if (roles.includes("BOX_OWNER") || roles.includes("COACH")) return "/coach";
  if (roles.includes("ATHLETE")) return "/athlete";
  return "/#member-workspace";
}
