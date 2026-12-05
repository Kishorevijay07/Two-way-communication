import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../src/storage.js';

test('imports exported and legacy JSON without trusting delivery status', () => {
  const message = { id: 'one', text: 'Keep this thought', createdAt: '2026-12-02T12:00:00Z', status: 'pending' };
  const result = parseBackup({ version: 1, messages: [message] });
  assert.equal(result[0].status, 'imported');
  assert.equal(result[0].text, message.text);
  assert.deepEqual(parseBackup([message]), result);
});
test('rejects invalid backups before import can write any records', () => {
  const valid = { id: 'one', text: 'Hello', createdAt: '2026-12-02T12:00:00Z' };
  for (const value of [null, {}, { messages: 'bad' }, [valid, { ...valid, text: '' }], [{ ...valid, createdAt: 'invalid' }], [{ ...valid, id: '../invalid' }], [{ ...valid, text: 'x'.repeat(10001) }]]) {
    assert.throws(() => parseBackup(value));
  }
});
