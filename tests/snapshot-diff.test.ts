import { expect, it } from "vitest";
import { snapshotDiff } from "./phone/snapshot-diff";

const first = [["--a", "1"], ["--b", "2"]];
const swapped = [first[1], first[0]];
const row = ["span", [], [0, 0, 10, 10], 0, 0, first];
const sample = { tree: [], layout: [row], viewport: [10, 10], scroll: [0, 0, 10, 10], dpr: 1 };
const baseline = JSON.stringify(sample);
const capture = (pairs: string[][]) => JSON.stringify({ ...sample, layout: [[...row.slice(0, 5), pairs]] });
const compare = (next: string) => snapshotDiff({ a: baseline }, { a: next }).slots[0];

it("distinguishes a permutation of intact pairs from a value or membership change", () => {
  expect(compare(baseline)).toEqual([]);
  expect(compare(capture(swapped))).toEqual(["style-order"]);
  expect(compare(capture([["--a", "2"], ["--b", "1"]]))).toEqual(["style-content"]);
  expect(compare(capture([first[0]]))).toEqual(["style-content"]);
  expect(compare(capture([first[0], first[0]]))).toEqual(["unknown"]);
  expect(compare(JSON.stringify({ ...JSON.parse(capture(swapped)), extra: 1 }))).toContain("unknown");
});

it("keeps independent layout and page differences even if the style pairs also move", () => {
  const layout = [["div", [["x", "y"]], [1, 0, 10, 10], 5, 6, swapped], row];
  const changed = { tree: [1], layout, viewport: [11, 10], scroll: [0, 1, 10, 10], dpr: 2 };
  expect(compare(JSON.stringify(changed))).toEqual([
    "tree", "viewport", "scroll", "dpr", "element-count", "tag", "attributes",
    "rectangle", "scroll-x", "scroll-y", "style-order",
  ]);
});

it("bounds output and keeps keys and browser data out of the report", () => {
  expect(snapshotDiff({ a: baseline, b: baseline }, { b: baseline, a: baseline })).toEqual({
    keysDiffer: true, truncated: false, slots: [[], []],
  });
  expect(snapshotDiff({ a: baseline }, { a: baseline, b: baseline }).slots).toEqual([[], ["missing"]]);
  expect(compare(JSON.stringify({ ...sample, layout: [] }))).toEqual(["element-count"]);
  expect(compare(JSON.stringify({ ...sample, layout: [[1]] }))).toEqual(["unknown"]);
  const extraCell = ["div", ...row.slice(1), 1];
  expect(compare(JSON.stringify({ ...sample, layout: [extraCell] }))).toEqual(["unknown"]);
  const left = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`private-${i}`, baseline]));
  const right = { "private-0": "bad data", "private-2": capture([["--x", "private-value"]]) };
  expect(snapshotDiff(left, right)).toEqual({
    keysDiffer: true, truncated: true,
    slots: [["unknown"], ["missing"], ["style-content"], ["missing"], ["missing"], ["missing"]],
  });
});

it("separates resize writes from structural and unrelated changes without emitting DOM data", () => {
  const left = ["svg", [], [["rect", [["x", "0"]], []]]];
  const diff = (a: unknown, b: unknown) => snapshotDiff(
    { a: JSON.stringify({ ...sample, tree: a }) },
    { a: JSON.stringify({ ...sample, tree: b }) },
  ).slots[0];
  const element = (tag: string, key: string, value: string) => [tag, [[key, value]], []];
  expect(diff(left, ["svg", [], [element("rect", "x", "1")]])).toEqual(["tree", "tree-rect-geometry"]);
  expect(diff(left, ["svg", [], []])).toEqual(["tree", "tree-structure"]);
  expect(diff(left, ["svg", [], [element("rect", "y", "0")]])).toEqual(["tree", "tree-attributes"]);
  for (const key of ["x", "y", "width", "height"]) {
    expect(diff(element("rect", key, "0"), element("rect", key, "1"))).toEqual(["tree", "tree-rect-geometry"]);
    expect(diff(element("span", key, "0"), element("span", key, "1"))).toEqual(["tree", "tree-value"]);
  }
  expect(diff(element("rect", "class", "a"), element("rect", "class", "b"))).toEqual(["tree", "tree-class"]);
  const mixed = (value: string) => ["div", [["style", value], ["private-key", value]], [[3, value]]];
  expect(diff(mixed("a"), mixed("private-value"))).toEqual(["tree", "tree-style", "tree-value", "tree-text"]);
  expect(diff(["div", [], []], element("div", "private-key", "b"))).toEqual(["tree", "tree-attributes"]);
  expect(diff(left, ["svg", [], [element("span", "x", "1")]])).toEqual(["tree", "tree-structure"]);
  expect(diff(left, ["svg", [], [["rect", [[]], []]]])).toEqual(["tree"]);
  const large = ["svg", [], Array(8193).fill([3, "a"])];
  expect(diff(large, ["svg", [], Array(8193).fill([3, "b"])])).toEqual(["tree"]);
});
