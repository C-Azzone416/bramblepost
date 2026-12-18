// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getAdapter, memoryAdapter, setAdapter } from "../src/save/adapter";
import { CURRENT_VERSION } from "../src/save/core";
import { STARS_KEY, VERSION_KEY } from "../src/save/keys";
import { loadSave, recordBest } from "../src/ui/save";

const original = getAdapter();
const saved = { stars: 2, moves: 7 };

beforeEach(() => setAdapter(memoryAdapter({ [VERSION_KEY]: String(CURRENT_VERSION) })));
afterEach(() => setAdapter(original));

describe("malformed best records", () => {
  it.each([null, true, "bad", 1, [], [{}]])("recovers a writable map for damaged container %#", (best) => {
    getAdapter().setItem(STARS_KEY, JSON.stringify({ best }));
    const save = loadSave();
    expect(save.best).toEqual({});
    recordBest(save, "first", 2, 7);
    expect(loadSave().best).toEqual({ first: saved });
  });

  it("retains valid peers and drops invalid scores before comparing a finish", () => {
    getAdapter().setItem(STARS_KEY, JSON.stringify({
      best: {
        retained: saved, first: {}, large: { stars: 9, moves: 1 }, empty: { stars: 0, moves: 2 },
        missing: null, malformed: { stars: 2, moves: "1" }, invalid: { stars: 2, moves: -1 },
        fractional: { stars: 1.5, moves: 1 }, partial: { stars: 2, moves: 1.5 }, constructor: saved,
      },
    }));
    const save = loadSave();
    expect(save.best).toEqual({ retained: saved });
    recordBest(save, "first", 2, 7);
    expect(loadSave().best).toEqual({ first: saved, retained: saved });
  });

  it("can recover broken JSON without mutating newer formats", () => {
    getAdapter().setItem(STARS_KEY, "{");
    recordBest(loadSave(), "first", 2, 7);
    expect(loadSave().best).toEqual({ first: saved });
    getAdapter().setItem(VERSION_KEY, String(CURRENT_VERSION + 1));
    getAdapter().setItem(STARS_KEY, '{"best":true}');
    recordBest(loadSave(), "first", 2, 7);
    expect(getAdapter().getItem(STARS_KEY)).toBe('{"best":true}');
  });
});
