const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-pdfs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const scripts = path.join(root, 'scripts');
  fs.mkdirSync(scripts);
  const script = path.join(scripts, 'copy-pdfs.js');
  fs.copyFileSync(path.join(__dirname, 'copy-pdfs.js'), script);
  const assembler = path.join(root, 'build', 'assembler');
  const output = path.join(root, 'exports');
  function run(...args) {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: root, env: { ...process.env, PDF_OUTPUT_DIR: output }, encoding: 'utf8',
    });
    if (result.error) throw result.error;
    return result;
  }
  return { assembler, output, run };
}

test('copies each component and paper size to a distinct file', (t) => {
  const { assembler, output, run } = fixture(t);
  const exports = [
    ['a4', 'filex', Buffer.from([0, 1, 255])],
    ['letter', 'filex', Buffer.from([0, 2, 255])],
    ['a4', 'threadx', Buffer.from([0, 3, 255])],
  ];
  for (const [size, component, bytes] of exports) {
    const dir = path.join(assembler, size, component, 'main', '_exports');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.pdf'), bytes);
  }
  const dest = path.join(output, 'release');
  const result = run('--output', dest);
  assert.equal(result.status, 0, result.stderr);
  const expected = exports.map(([size, component]) => `eclipse-threadx-${component}-user-guide-${size}.pdf`);
  assert.deepEqual(fs.readdirSync(dest).sort(), [...expected].sort());
  for (const [i, name] of expected.entries()) {
    assert.deepEqual(fs.readFileSync(path.join(dest, name)), exports[i][2]);
  }
});

test('an assembler tree without a PDF fails collection', (t) => {
  const { assembler, output, run } = fixture(t);
  fs.mkdirSync(path.join(assembler, 'a4', 'filex', 'main', '_exports'), { recursive: true });
  fs.writeFileSync(path.join(assembler, 'a4', 'filex', 'main', '_exports', 'index.html'), 'HTML');
  const result = run();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /no PDFs found/i);
  assert.equal(fs.existsSync(path.join(output, 'eclipse-threadx-filex-user-guide-a4.pdf')), false);
});
