const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function expectedAuthority(host, port) {
  const h = String(host || '').toLowerCase();
  const formatted = h.includes(':') && !h.startsWith('[') ? `[${h}]` : h;
  return `${formatted}:${Number(port)}`;
}

function isSameOriginRequest(req, host, port) {
  const authority = expectedAuthority(host, port);
  if (String(req.headers.host || '').toLowerCase() !== authority) return false;

  const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (site && site !== 'same-origin' && site !== 'none') return false;

  let expectedOrigin;
  try {
    expectedOrigin = new URL(`http://${authority}`).origin;
  } catch (_) {
    return false;
  }

  if (req.headers.origin != null) {
    if (String(req.headers.origin).toLowerCase() === 'null') return false;
    try {
      return new URL(String(req.headers.origin)).origin === expectedOrigin;
    } catch (_) {
      return false;
    }
  }

  if (req.headers.referer) {
    try {
      return new URL(String(req.headers.referer)).origin === expectedOrigin;
    } catch (_) {
      return false;
    }
  }

  // Same-origin GET/HEAD requests may omit Origin and Referer. Mutations must
  // provide one of them so a cross-site form or no-CORS POST cannot clear data.
  return req.method === 'GET' || req.method === 'HEAD';
}

function cookieValue(req, name) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0 || part.slice(0, i).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(i + 1).trim());
    } catch (_) {
      return '';
    }
  }
  return '';
}

function atomicWriteFileSync(file, data, fsImpl = fs) {
  const dir = path.dirname(file);
  fsImpl.mkdirSync(dir, { recursive: true });
  const temp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  let fd = null;
  try {
    fd = fsImpl.openSync(temp, 'wx', 0o600);
    fsImpl.writeFileSync(fd, data);
    fsImpl.fsyncSync(fd);
    fsImpl.closeSync(fd);
    fd = null;
    fsImpl.renameSync(temp, file);
    try {
      const dirFd = fsImpl.openSync(dir, 'r');
      try { fsImpl.fsyncSync(dirFd); } finally { fsImpl.closeSync(dirFd); }
    } catch (_) {
      // Directory fsync is unavailable on some supported Windows filesystems.
    }
  } catch (error) {
    if (fd !== null) {
      try { fsImpl.closeSync(fd); } catch (_) {}
    }
    try { if (fsImpl.existsSync(temp)) fsImpl.unlinkSync(temp); } catch (_) {}
    throw error;
  }
}

module.exports = { expectedAuthority, isSameOriginRequest, cookieValue, atomicWriteFileSync };
