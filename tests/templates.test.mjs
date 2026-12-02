import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, getTemplate, templatePreview, templateThumbnail } from '../lib/templates.mjs';
import { validateHTML } from '../lib/sandbox.mjs';

test('every catalog template is a distinct runnable document with a matching preview and image', () => {
  assert.equal(catalog.length, 6);
  assert.equal(new Set(catalog.map(t => t.id)).size, catalog.length);
  const htmls = new Set();
  for (const item of catalog) {
    const template = getTemplate(item.id);
    assert.equal(template.plan.templateId, item.id);
    assert.deepEqual(validateHTML(template.html), [], item.id);
    assert.match(templatePreview(template), /window.atomStore=/);
    assert.match(templatePreview(template), /new Map/);
    assert.match(templateThumbnail(template), /^<svg/);
    assert.ok(template.features.length >= 3);
    htmls.add(template.html);
  }
  assert.equal(htmls.size, catalog.length);
  assert.equal(getTemplate('not-a-template'), null);
});
