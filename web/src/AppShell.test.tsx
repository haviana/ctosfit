import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AppShell from "./AppShell";

describe("AppShell", () => {
  it("gives coaches a rail with Today, Week, Program, Library, and Account", () => {
    const markup = renderToStaticMarkup(
      <AppShell role="coach" view="program" onView={() => undefined}><p>Board</p></AppShell>,
    );
    expect(markup).toContain('<nav class="app-shell-nav" aria-label="Coach workspace">');
    expect(markup).not.toContain("app-shell-tabbar");
    for (const label of ["Today", "Week", "Program", "Library", "Account"]) {
      expect(markup).toContain(`>${label}</button>`);
    }
    expect(markup).toContain('<button type="button" aria-current="page">Program</button>');
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toContain('data-theme="light"');
    expect(markup).toContain("<h1>Program</h1>");
    expect(markup).toContain('href="#route-content">Skip to workspace');
    expect(markup).toContain('<main id="route-content" class="app-shell-content" tabindex="-1"><p>Board</p>');

    const weekMarkup = renderToStaticMarkup(
      <AppShell role="coach" view="week" onView={() => undefined}><p>Calendar</p></AppShell>,
    );
    expect(weekMarkup).toContain('<button type="button" aria-current="page">Week</button>');
    expect(weekMarkup).toContain("<h1>Week</h1>");
  });

  it.each([["today", "Today"], ["library", "Library"], ["account", "Account"]] as const)(
    "gives athletes a tab bar and a useful title for %s without Week or Program", (view, title) => {
      const markup = renderToStaticMarkup(
        <AppShell role="athlete" view={view} onView={() => undefined}><p>Day</p></AppShell>,
      );
      expect(markup).toContain('<nav class="app-shell-tabbar" aria-label="Athlete workspace">');
      expect(markup).not.toContain("app-shell-nav");
      expect(markup).not.toContain("Program");
      expect(markup).not.toContain("Week");
      expect(markup).toContain('data-theme="dark"');
      expect(markup).toContain(`<h1>${title}</h1>`);
      expect(markup).toContain(`aria-current="page">${title}</button>`);
      expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
      expect(markup).toContain('href="#route-content">Skip to workspace');
    },
  );
});
