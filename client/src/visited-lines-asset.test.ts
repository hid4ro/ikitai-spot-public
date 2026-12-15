import { describe, expect, test } from "bun:test";
import { RIDDEN_LINE_GEOMETRIES } from "./assets/visited-lines";

// Guard against a scrubbed/corrupted asset snapshot reaching production:
// a copy in which coordinate substrings were replaced (lat/lon collapsing
// to 0) once circulated as the "newer" asset and broke 27 coverage/ghost
// tests. The shipped asset must stay inside the Japan bbox the generator
// clips to (lon 122.0-146.2, lat 24.0-45.7).
describe("visited-lines asset integrity", () => {
  test("every vertex is inside the Japan bbox", () => {
    let vertices = 0;
    for (const entry of Object.values(RIDDEN_LINE_GEOMETRIES)) {
      for (const part of entry.geometry.coordinates) {
        for (const [lng, lat] of part) {
          vertices++;
          expect(lng).toBeGreaterThanOrEqual(122.0);
          expect(lng).toBeLessThanOrEqual(146.2);
          expect(lat).toBeGreaterThanOrEqual(24.0);
          expect(lat).toBeLessThanOrEqual(45.7);
        }
      }
    }
    expect(vertices).toBeGreaterThan(0);
  });

  test("line count matches the nationwide asset", () => {
    expect(Object.keys(RIDDEN_LINE_GEOMETRIES)).toHaveLength(597);
  });
});
