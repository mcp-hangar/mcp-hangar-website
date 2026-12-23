/**
 * Explicit heading ids: `### hangar_list {#hangar_list}`.
 *
 * The docs write them where a generated slug would not match what links use:
 * 23 headings in reference/tools.md. Nothing in the pipeline read the syntax,
 * so `{#hangar_list}` was printed as heading text and rehype-slug made
 * `hangar_list-hangar_list` out of the two, which no link pointed at.
 *
 * Runs before rehype-slug, which leaves a heading that already has an id alone,
 * and before the headings are collected, so the contents rail loses the marker
 * too.
 */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const MARKER = /\s*\{#([A-Za-z][\w.:-]*)\}\s*$/;

export default function rehypeHeadingIds() {
  return (tree: HastNode) => {
    const visit = (node: HastNode) => {
      const last = node.children?.at(-1);
      if (
        node.tagName &&
        /^h[1-6]$/.test(node.tagName) &&
        last?.type === "text"
      ) {
        const id = MARKER.exec(last.value ?? "")?.[1];
        if (id) {
          last.value = last.value!.replace(MARKER, "");
          node.properties = { ...node.properties, id };
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
