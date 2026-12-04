import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, ScoreField, SegmentedControl, TextField, Toast } from "./workspace-components";

describe("workspace components", () => {
  it("preserves native form controls and submit intent", () => {
    const markup = renderToStaticMarkup(<form>
      <TextField label="Movement" name="movement" required />
      <ScoreField label="Score"><input type="number" name="score" min="0" step="0.01" required /></ScoreField>
      <Button>Cancel</Button>
      <Button type="submit" disabled>Save</Button>
    </form>);
    expect(markup).toContain('<label>Movement<input required="" name="movement"/>');
    expect(markup).toMatch(/<label class="workspace-score-field">Score<input [^>]+name="score"/);
    expect(markup).toContain('min="0"');
    expect(markup).toContain('step="0.01"');
    expect(markup).toContain('type="button" class="button button-dark">Cancel');
    expect(markup).toContain('disabled="" type="submit"');
  });

  it("uses a labelled native radio group for mutually exclusive options", () => {
    const markup = renderToStaticMarkup(<SegmentedControl label="Audience" value="PRIVATE"
      onChange={() => undefined} options={[{ value: "BOX", label: "Whole box" }, { value: "PRIVATE", label: "Private training" }]} />);
    expect(markup).toContain("<legend>Audience</legend>");
    expect(markup).toMatch(/type="radio"[^>]+value="BOX"[^>]*><span>Whole box/);
    const names = [...markup.matchAll(/name="([^"]+)"/g)].map(match => match[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(1);
    expect(markup.match(/checked=""/g)).toHaveLength(1);
    expect(markup).toMatch(/checked=""[^>]*><span>Private training/);
  });

  it("announces routine feedback and errors with different urgency", () => {
    expect(renderToStaticMarkup(<Toast>Saved</Toast>)).toContain('role="status"');
    expect(renderToStaticMarkup(<Toast tone="error">Save failed</Toast>)).toContain('role="alert"');
  });
});
