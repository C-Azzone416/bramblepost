// Failure diagnostics only. Never return browser strings, property names or values.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function pairs(input: unknown) {
  if (!Array.isArray(input)) return null;
  const names = new Set<string>();
  const keys: string[] = [];
  for (const pair of input) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string"
        || typeof pair[1] !== "string" || names.has(pair[0])) return null;
    names.add(pair[0]);
    keys.push(JSON.stringify(pair));
  }
  return keys.sort();
}

// Refine a failed tree comparison only. A shape change ends positional pairing.
function treeChanges(a: unknown, b: unknown): string[] {
  const fields = new Set<string>();
  const pending = [[a, b]];
  let budget = 8192;
  while (pending.length) {
    const [x, y] = pending.pop()!;
    if (!Array.isArray(x) || !Array.isArray(y) || ![2, 3].includes(x.length)) return [];
    if (x.length !== y.length || x[0] !== y[0]) return ["tree-structure"];
    if (x.length === 2) {
      if (x[1] !== y[1]) fields.add("tree-text");
      continue;
    }
    const attrs = x[1], next = y[1], children = x[2], other = y[2];
    if (!Array.isArray(attrs) || !Array.isArray(next) || !Array.isArray(children) || !Array.isArray(other)) return [];
    if (children.length !== other.length) return ["tree-structure"];
    budget -= children.length + attrs.length + next.length;
    if (budget < 0) return [];
    for (let i = 0; i < children.length; i++) pending.push([children[i], other[i]]);
    if (attrs.length !== next.length) {
      fields.add("tree-attributes");
      continue;
    }
    for (let i = 0; i < attrs.length; i++) {
      const p = attrs[i], q = next[i];
      if (!Array.isArray(p) || !Array.isArray(q) || p.length !== 2 || q.length !== 2) return [];
      if (p[0] !== q[0]) fields.add("tree-attributes");
      else if (p[1] !== q[1]) {
        if (x[0] === "rect" && ["x", "y", "width", "height"].includes(p[0])) fields.add("tree-rect-geometry");
        else if (p[0] === "class") fields.add("tree-class");
        else if (p[0] === "style") fields.add("tree-style");
        else fields.add("tree-value");
      }
    }
  }
  return [...fields];
}

function differingFields(left: string, right: string): string[] {
  if (left === right) return [];
  try {
    const a = JSON.parse(left), b = JSON.parse(right);
    const changed = new Set<string>();
    for (const field of ["tree", "viewport", "scroll", "dpr"]) {
      if (!same(a[field], b[field])) changed.add(field);
    }
    if (changed.has("tree")) for (const field of treeChanges(a.tree, b.tree)) changed.add(field);
    if (!Array.isArray(a.layout) || !Array.isArray(b.layout)) return ["unknown"];
    if (a.layout.length !== b.layout.length) changed.add("element-count");
    // Each measured row has a tag, attributes, rectangle, two scroll offsets and computed style pairs.
    const labels = ["tag", "attributes", "rectangle", "scroll-x", "scroll-y"];
    for (let i = 0; i < Math.min(a.layout.length, b.layout.length); i++) {
      const x = a.layout[i], y = b.layout[i];
      if (!Array.isArray(x) || !Array.isArray(y) || x.length !== 6 || y.length !== 6) return ["unknown"];
      for (const [j, label] of labels.entries()) if (!same(x[j], y[j])) changed.add(label);
      if (same(x[5], y[5])) continue;
      const u = pairs(x[5]), v = pairs(y[5]);
      if (!u || !v) return ["unknown"];
      if (same(u, v)) {
        changed.add("style-order");
        // Reconstruct on a private parse to prove that reordering intact pairs accounts for the whole delta.
        x[5] = y[5];
      } else changed.add("style-content");
    }
    if (!changed.size || (changed.size === 1 && changed.has("style-order") && JSON.stringify(a) !== right)) {
      changed.add("unknown");
    }
    return [...changed];
  } catch {
    return ["unknown"];
  }
}

export function snapshotDiff(left: Record<string, string>, right: Record<string, string>) {
  const a = Object.keys(left), b = Object.keys(right);
  const keys = [...new Set([...a, ...b])];
  // There are six capture slots. Report their ordinals, never their names.
  return {
    keysDiffer: !same(a, b),
    truncated: keys.length > 6,
    slots: keys.slice(0, 6).map((key) => a.includes(key) && b.includes(key)
      ? differingFields(left[key], right[key]) : ["missing"]),
  };
}
