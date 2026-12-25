import assert from 'node:assert/strict';
import test from 'node:test';
import { languages, messages, resolveLanguage } from '../src/ui/i18n.js';

test('every language has every message with the same placeholders', () => {
  const placeholders = text => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const language of languages) {
    assert.deepEqual(Object.keys(messages[language]).sort(), Object.keys(messages.en).sort(), language);
    for (const [key, text] of Object.entries(messages[language])) {
      assert.ok(text.trim(), `${language}.${key}`);
      assert.deepEqual(placeholders(text), placeholders(messages.en[key]), `${language}.${key}`);
    }
  }
});

test('a saved language wins and system follows the first supported preference', () => {
  assert.equal(resolveLanguage('zh-CN', ['en-US']), 'zh-CN');
  assert.equal(resolveLanguage('en', ['zh-CN']), 'en');
  for (const [preferred, expected] of [
    [['zh-CN', 'en'], 'zh-CN'], [['zh-Hans-CN'], 'zh-CN'], [['zh-TW'], 'zh-CN'],
    [['fr-FR', 'zh', 'en'], 'zh-CN'], [['en-GB', 'zh-CN'], 'en'], [['fr-FR'], 'en'], [[], 'en'], [undefined, 'en'],
  ]) assert.equal(resolveLanguage('system', preferred), expected, String(preferred));
});
