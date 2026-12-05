import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PublicLanding, { PublicFooter, PublicHeader } from "./PublicLanding";

describe("public landing", () => {
  it("explains the product with two sample views and four capabilities", () => {
    const markup = renderToStaticMarkup(<PublicLanding />);
    expect(markup).toContain("For CrossFit boxes");
    expect(markup).toContain("Coach studio · Sample");
    expect(markup).toContain("Athlete phone · Sample");
    expect(markup).toContain("<caption>Workout prescriptions</caption>");
    for (const heading of ["Programming studio", "Workout prescriptions", "Result logging", "History and personal bests"]) {
      expect(markup).toContain(`<h3>${heading}</h3>`);
    }
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
  });

  it("links to the demo and preserves workspace entry links", () => {
    const landing = renderToStaticMarkup(<PublicLanding />);
    const navigation = renderToStaticMarkup(<><PublicHeader /><PublicFooter /></>);
    expect(landing).toMatch(/href="#demo">Explore the pilot demo/);
    expect(landing).not.toContain("<form");
    expect(navigation).toMatch(/href="\/sign-in">Sign in/);
    expect(navigation).toMatch(/href="\/coach">Coach studio/);
    expect(navigation).toMatch(/href="\/athlete">Athlete today/);
  });
});
