import { describe, expect, it } from "vitest";
import { outsideCode } from "../lib/outside-code";
import { stripSvg } from "../lib/strip-svg";

const wipe = (body: string) =>
  outsideCode(body, (p) => p.replace(/[a-z`]/g, "x"));

describe("outsideCode", () => {
  it.each([
    ["a backtick fence", "```python\nimport asyncio\n\n\n# x\n```"],
    ["a tilde fence", "~~~\n<Tag>\n~~~"],
    ["a longer fence around a shorter one", "````md\n```\na\n```\n````"],
    ["an indented fence in a list", "  ```bash\n  cat <<EOF > f\n  ```"],
    ["an empty fence", "```\n```"],
    ["a replacement pattern", "```bash\necho $& $1 $$\n```"],
  ])("keeps %s and transforms the prose around it", (_name, block) => {
    expect(wipe(`ab\n\n${block}\n\ncd`)).toBe(`xx\n\n${block}\n\nxx`);
  });

  it("ends a block at its own closing fence", () => {
    expect(wipe("```\na\n```\nprose\n```\nb\n```")).toBe(
      "```\na\n```\nxxxxx\n```\nb\n```"
    );
  });

  it("does not take a line of inline code for a fence", () => {
    expect(wipe("```a``` b\nc\n```\nd\n```")).toBe("xxxxxxx x\nx\n```\nd\n```");
  });

  it("keeps an SVG shown as code, and drops one that is drawn", () => {
    const code = "```html\n<svg><path /></svg>\n\n\n```";
    expect(stripSvg(`<svg><path /></svg>\n\n${code}`)).toBe(code);
  });
});
