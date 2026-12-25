import assert from "node:assert/strict";
import test from "node:test";

import { gridColumnCount, groupIntoRows, rowLengths } from "./useGridColumns";

test("grid columns respect available width and item count", () => {
  assert.equal(gridColumnCount(4, 860), 3);
  assert.equal(gridColumnCount(6, 860), 3);
  assert.equal(gridColumnCount(2, 1400), 2);
  assert.equal(gridColumnCount(0, 1400), 1);
});

test("row lengths stay balanced without a single stretched card", () => {
  assert.deepEqual(rowLengths(4, 3), [2, 2]);
  assert.deepEqual(rowLengths(5, 3), [3, 2]);
  assert.deepEqual(rowLengths(7, 3), [3, 2, 2]);
  assert.deepEqual(rowLengths(10, 4), [4, 3, 3]);
  assert.deepEqual(rowLengths(1, 3), [1]);
  assert.deepEqual(rowLengths(0, 3), []);
});

test("rows preserve order and keep every card inside a full-width row", () => {
  assert.deepEqual(groupIntoRows([1, 2, 3, 4], 3), [
    [1, 2],
    [3, 4],
  ]);
  assert.deepEqual(groupIntoRows([1, 2, 3, 4, 5, 6, 7], 3), [
    [1, 2, 3],
    [4, 5],
    [6, 7],
  ]);
  assert.deepEqual(groupIntoRows([], 3), []);
});
