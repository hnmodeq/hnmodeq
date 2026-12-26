const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'gallery-new');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'main.js'), 'utf8');

test('gallery-new uses the source-measured insets and title metrics', () => {
  assert.match(css, /--inset:\s*clamp\(22px,\s*8\.3vw/);
  assert.match(css, /--head-pad:\s*clamp\(20px,\s*2\.6vw/);
  assert.match(css, /font-size:\s*clamp\(46px,\s*min\(12\.3vw,\s*22vh\)/);
  assert.match(css, /font-weight:\s*500;\s*\n\s*\/\* FOUSSARD spans/);
  assert.match(css, /line-height:\s*0\.82;/);
  assert.match(css, /height:\s*30\.8vh;/); // source progress line height
});

test('gallery-new has none of the invented works-list chrome', () => {
  for (const banned of ['works-count', 'Hover to preview', 'work-index', 'work-size', 'work-arrow']) {
    assert.equal(html.includes(banned), false, `index.html should not contain ${banned}`);
    assert.equal(js.includes(banned), false, `main.js should not contain ${banned}`);
    assert.equal(css.includes(banned), false, `styles.css should not contain ${banned}`);
  }
  assert.equal(js.includes('fmtSize'), false);
  // source rows are a plain Works heading, name left, "YYYY | MM" right
  assert.match(html, /<h2 class="works-title reveal">Works<\/h2>/);
  assert.match(js, /getUTCFullYear\(\)\} \| \$\{/);
});

test('hero form is the monochrome metaball ribbon, not the rainbow orb', () => {
  for (const banned of ['sparkR', 'sparkB', 'rimCol', 'orbCol', 'u_vel * 1.1 * exp']) {
    assert.equal(js.includes(banned), false, `shader should not contain ${banned}`);
  }
  assert.match(js, /field \+= rr \/ \(d2 \+ rr \* 0\.45\)/);
  assert.match(js, /smoothstep\(2\.0, 3\.4, field\)/);
});

test('preloader is time-based with a hard fail-safe, cursor reads HOLD', () => {
  assert.match(js, /setTimeout\(finishPreload, 3400\)/);
  assert.match(js, /dataReady/);
  assert.match(html, /<span id="cursor-label">HOLD<\/span>/);
  assert.match(js, /setCursor\("hold", "HOLD"\)/);
});

test('about portrait is a local file, not a hotlink', () => {
  assert.match(html, /<img src="portrait\.jpg"/);
  assert.equal(html.includes('thibautfoussard.com/images/portrait'), false);
  assert.equal(fs.existsSync(path.join(dir, 'portrait.jpg')), true);
});
