import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewVersion, comparisonPreview } from '../lib/review.mjs';
import { validateHTML } from '../lib/sandbox.mjs';

const html = '<!doctype html><html><head><style>body{color:red}</style></head><body><h1>旧标题</h1><script>const title="old";</script></body></html>';
const before = { id: 'v1', number: 1, html };

test('review separates source evidence from claims about behavior', () => {
  assert.equal(reviewVersion(html, before).changed, false);
  assert.equal(reviewVersion('\n' + html + '\n', before).changed, false);
  const style = reviewVersion(html.replace('color:red', 'color:green'), before, '改成绿色');
  assert.deepEqual(style.changes, { markup: false, styles: true, scripts: false });
  assert.equal(style.request, '改成绿色');
  assert.equal(style.baseVersionId, 'v1');
  assert.deepEqual(style.staticErrors, []);
  assert.deepEqual(reviewVersion(html.replace('旧标题', '新标题'), before).changes, { markup: true, styles: false, scripts: false });
  assert.deepEqual(reviewVersion(html.replace('title="old"', 'title="new"'), before).changes, { markup: false, styles: false, scripts: true });
  assert.ok(reviewVersion(html.replace('const title="old"', 'const = 1'), before).staticErrors.length);
});

test('initial version and isolated comparison preview do not require project data', () => {
  const initial = reviewVersion(html);
  assert.equal(initial.baseVersionId, null);
  assert.equal(initial.changes, null);
  assert.equal(initial.bytesAfter, Buffer.byteLength(html));
  const preview = comparisonPreview(html);
  assert.match(preview, /const data=new Map/);
  assert.doesNotMatch(preview, /postMessage|localStorage|\/api\//);
  assert.deepEqual(validateHTML(preview), []);
});
