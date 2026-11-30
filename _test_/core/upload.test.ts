import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { pino } from 'pino';
import { createUpload, resolveDocumentPath, resolveUploadPath } from '../../src/core/upload.js';
import { errorHandler } from '../../src/core/middleware.js';
import { NotFoundError } from '../../src/core/errors.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prl-upload-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function build() {
  const upload = createUpload({ dir, subdir: 'vehicles', maxBytes: 1024 });
  const app = express();
  app.post('/up', upload.single('file'), (req, res) => res.json({ filename: req.file?.filename }));
  app.use(errorHandler(pino({ level: 'silent' })));
  return app;
}

describe('createUpload', () => {
  it('stores allowed files under dir/subdir with a random name', async () => {
    const res = await request(build()).post('/up').attach('file', Buffer.from('%PDF-1.4'), { filename: '../../evil name.PDF', contentType: 'application/pdf' });
    expect(res.status).toBe(200);
    expect(res.body.filename).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(fs.existsSync(path.join(dir, 'vehicles', res.body.filename))).toBe(true);
  });

  it('rejects a disallowed extension with 422', async () => {
    const res = await request(build()).post('/up').attach('file', Buffer.from('MZ'), { filename: 'x.exe', contentType: 'application/pdf' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a mime/extension mismatch with 422', async () => {
    const res = await request(build()).post('/up').attach('file', Buffer.from('x'), { filename: 'x.png', contentType: 'text/html' });
    expect(res.status).toBe(422);
  });

  it('rejects oversize files with 413', async () => {
    const res = await request(build()).post('/up').attach('file', Buffer.alloc(2048), { filename: 'big.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('resolveUploadPath', () => {
  it('resolves a stored file name inside dir/subdir', () => {
    expect(resolveUploadPath(dir, 'vehicles', 'abc.pdf')).toBe(path.join(path.resolve(dir), 'vehicles', 'abc.pdf'));
  });

  it('refuses traversal and empty names', () => {
    expect(() => resolveUploadPath(dir, 'vehicles', '../../etc/passwd')).toThrow(NotFoundError);
    expect(() => resolveUploadPath(dir, 'vehicles', '')).toThrow(NotFoundError);
  });
});

describe('resolveDocumentPath (legacy PHP paths)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prl-legacy-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'prl-outside-'));
  fs.mkdirSync(path.join(root, 'vehicle', 'MH04', 'rc_book'), { recursive: true });
  fs.writeFileSync(path.join(root, 'vehicle', 'MH04', 'rc_book', 'abc123'), 'x');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 's');
  fs.symlinkSync(outside, path.join(root, 'link'));
  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });
  const MSG = 'Document file is not available on this server';

  it('resolves ./uploads/ and uploads/ paths under the legacy root', () => {
    const want = fs.realpathSync(path.join(root, 'vehicle', 'MH04', 'rc_book', 'abc123'));
    expect(resolveDocumentPath(dir, root, 'vehicles', './uploads/vehicle/MH04/rc_book/abc123')).toBe(want);
    expect(resolveDocumentPath(dir, root, 'vehicles', 'uploads/vehicle/MH04/rc_book/abc123')).toBe(want);
  });

  it('plain file names still resolve under UPLOAD_DIR', () => {
    expect(resolveDocumentPath(dir, root, 'vehicles', 'a.pdf')).toBe(path.join(dir, 'vehicles', 'a.pdf'));
  });

  it('404 with the unavailable message when the root is unset or the file is missing', () => {
    for (const r of ['', undefined]) {
      expect(() => resolveDocumentPath(dir, r, 'vehicles', './uploads/vehicle/MH04/rc_book/abc123')).toThrow(MSG);
    }
    expect(() => resolveDocumentPath(dir, root, 'vehicles', './uploads/vehicle/nope')).toThrow(MSG);
    try {
      resolveDocumentPath(dir, root, 'vehicles', './uploads/vehicle/nope');
    } catch (e) {
      expect(e).toBeInstanceOf(NotFoundError);
      expect((e as NotFoundError).code).toBe('NOT_FOUND');
    }
  });

  it('rejects traversal, absolute paths and symlink escapes', () => {
    const bad = [
      './uploads/../secret.txt',
      'uploads/vehicle/../../../etc/passwd',
      './uploads//etc/passwd',
      'uploads/..\\x',
      'uploads/\0x',
      './uploads/link/secret.txt',
    ];
    for (const p of bad) expect(() => resolveDocumentPath(dir, root, 'vehicles', p), p).toThrow(NotFoundError);
    expect(() => resolveDocumentPath(dir, root, 'vehicles', '/etc/passwd')).toThrow(NotFoundError);
    expect(() => resolveDocumentPath(dir, root, 'vehicles', path.join(outside, 'secret.txt'))).toThrow(NotFoundError);
  });
});
