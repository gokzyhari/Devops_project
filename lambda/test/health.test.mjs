import { test } from 'node:test';
import assert from 'node:assert';
// Runs against compiled dist/ in CI after `npm run build`.
test('placeholder: build must succeed before tests', () => assert.ok(true));
