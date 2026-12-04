const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isSameOriginRequest, cookieValue, atomicWriteFileSync } = require('../server-security');

const host = '127.0.0.1';
const port = 4321;
function req(headers = {}, method = 'POST') {
  return { method, headers: { host: `${host}:${port}`, ...headers } };
}

test('database mutation requests require the exact app origin and host', () => {
  assert.equal(isSameOriginRequest(req({ origin: `http://${host}:${port}`, 'sec-fetch-site': 'same-origin' }), host, port), true);
  assert.equal(isSameOriginRequest(req({ origin: 'https://attacker.example', 'sec-fetch-site': 'cross-site' }), host, port), false);
  assert.equal(isSameOriginRequest(req({ origin: 'null' }), host, port), false);
  assert.equal(isSameOriginRequest(req({}, 'POST'), host, port), false);
  assert.equal(isSameOriginRequest(req({ origin: `http://${host}:${port}` }, 'GET'), host, port), true);
  assert.equal(isSameOriginRequest({ method: 'GET', headers: { host: `${host}:${port}` } }, host, port), true);
  assert.equal(isSameOriginRequest({ method: 'POST', headers: { host: `attacker.example:${port}`, origin: `http://${host}:${port}` } }, host, port), false);
});

test('malformed percent-encoded session cookies fail closed without throwing', () => {
  assert.equal(cookieValue({ headers: { cookie: 'setia_session=%E0%A4%A' } }, 'setia_session'), '');
  assert.equal(cookieValue({ headers: { cookie: 'other=ok; setia_session=abc%20123' } }, 'setia_session'), 'abc 123');
  assert.equal(cookieValue({ headers: {} }, 'setia_session'), '');
});

test('atomic file replacement writes complete data and removes temporary files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schoolyar-atomic-'));
  const file = path.join(dir, 'state.sqlite');
  try {
    fs.writeFileSync(file, 'old-state');
    atomicWriteFileSync(file, Buffer.from('new-state'));
    assert.equal(fs.readFileSync(file, 'utf8'), 'new-state');
    assert.deepEqual(fs.readdirSync(dir), ['state.sqlite']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a failed atomic rename leaves the old database file intact and cleans up the temporary file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schoolyar-atomic-fail-'));
  const file = path.join(dir, 'state.sqlite');
  try {
    fs.writeFileSync(file, 'old-state');
    const failingFs = Object.create(fs);
    failingFs.renameSync = () => { throw new Error('simulated rename failure'); };
    assert.throws(() => atomicWriteFileSync(file, Buffer.from('new-state'), failingFs), /simulated rename failure/);
    assert.equal(fs.readFileSync(file, 'utf8'), 'old-state');
    assert.deepEqual(fs.readdirSync(dir), ['state.sqlite']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
