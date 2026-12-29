/**
 * Apply `transform` to a markdown body and leave its fenced code blocks alone.
 *
 * The `.md` copies strip MDX syntax with regular expressions, and code looks
 * like MDX to them: `import asyncio` is an import statement, `# a comment` a
 * leading h1, `<<EOF … >` a component tag (#472). So each fence is swapped for
 * a placeholder no pattern matches, and put back byte for byte afterwards.
 */
export function outsideCode(
  body: string,
  transform: (prose: string) => string
): string {
  const blocks: string[] = [];
  const prose = body.replace(
    // An opening fence, then everything up to a closing fence at least as long.
    // Backticks after the opening ones make it inline code, not a fence.
    /^([ \t>]*)(`{3,}(?![^\n]*`)|~{3,})[^\n]*\n(?:[\s\S]*?\n)??[ \t>]*\2[`~]*[ \t]*$/gm,
    (block) => `\ue000${blocks.push(block) - 1}\ue000`
  );
  return transform(prose).replace(
    /\ue000(\d+)\ue000/g,
    (_m, i: string) => blocks[Number(i)]
  );
}
