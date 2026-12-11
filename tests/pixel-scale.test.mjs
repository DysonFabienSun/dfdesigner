import assert from 'node:assert/strict';
import test from 'node:test';
import { pixelScale } from '../src/ui/pixel-scale.js';

test('scales raster frames to whole multiples in a grid thumbnail', () => {
  const sizes = [16, 32, 48, 256];
  assert.deepEqual(sizes.map(size => pixelScale(size, size, 280, 175)), [4, 4, 3, 0]);
});

test('uses the strip height to fit raster frames', () => {
  const sizes = [16, 32, 48, 256];
  assert.deepEqual(sizes.map(size => pixelScale(size, size, 112, 64)), [4, 2, 1, 0]);
});

test('honors an explicit scale cap', () => {
  assert.equal(pixelScale(16, 16, 280, 175, 2), 2);
});

test('fits both axes of a non-square image or falls back to contain', () => {
  assert.equal(pixelScale(60, 25, 160, 100), 2);
  assert.equal(pixelScale(25, 40, 160, 100), 2);
  assert.equal(pixelScale(160, 25, 160, 100), 0);
  assert.equal(pixelScale(25, 101, 160, 100), 0);
  assert.equal(pixelScale(0, 0, 160, 100), 0);
});
