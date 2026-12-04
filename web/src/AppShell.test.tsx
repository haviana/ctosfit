import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AppShell from "./AppShell";

describe("AppShell", () => {
  it("gives coaches Today, Program, Library, and Account", () => {
    const markup = renderToStaticMarkup(
      <AppShell role="coach" title="Program" view="program" onView={() => undefined}><p>Board</p></AppShell>,
    );
    expect(markup).toContain("Today");
    expect(markup).toContain("Program");
    expect(markup).toContain("Library");
    expect(markup).toContain("Account");
    expect(markup).toContain("Board");
    expect(markup).toContain("app-shell-tabbar");
    expect(markup).toContain('data-theme="light"');
    expect(markup).toContain('aria-current="page"');
  });

  it.each(["today", "library", "account"] as const)("uses the dark athlete theme on %s and hides programming", view => {
    const markup = renderToStaticMarkup(
      <AppShell role="athlete" title="Today" view={view} onView={() => undefined}><p>Day</p></AppShell>,
    );
    expect(markup).toContain("Today");
    expect(markup).not.toContain("Program");
    expect(markup).toContain('data-theme="dark"');
    expect(markup).toContain("Day");
  });
});
