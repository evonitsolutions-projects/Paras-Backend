import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { NotFoundError, ValidationError } from './errors.js';

export interface AllowedFileType {
  ext: string; // lower-case, with dot
  mime: string;
}

/** Default allow-list for documents (vehicle RC/insurance/PUC, employee licence/PAN). */
export const DOCUMENT_TYPES: readonly AllowedFileType[] = [
  { ext: '.pdf', mime: 'application/pdf' },
  { ext: '.jpg', mime: 'image/jpeg' },
  { ext: '.jpeg', mime: 'image/jpeg' },
  { ext: '.png', mime: 'image/png' },
];

export interface UploadOptions {
  /** Root upload dir (env.UPLOAD_DIR). */
  dir: string;
  /** Per-module folder, e.g. 'vehicles' or 'employees'. */
  subdir: string;
  maxBytes: number;
  allowed?: readonly AllowedFileType[];
  maxFiles?: number;
}

/**
 * Multer instance storing files as `<dir>/<subdir>/<uuid><ext>` (client name is never used on disk).
 * Rejects unknown extensions or mime/extension mismatches with 422 and oversize files with 413.
 * Use `upload.single('rc')` or `upload.fields([{ name: 'rc', maxCount: 1 }, ...])`.
 */
export function createUpload(opts: UploadOptions): multer.Multer {
  const allowed = opts.allowed ?? DOCUMENT_TYPES;
  const target = path.join(path.resolve(opts.dir), opts.subdir);
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdir(target, { recursive: true }, (err) => cb(err ?? null, target));
      },
      filename: (_req, file, cb) => {
        cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
      },
    }),
    limits: { fileSize: opts.maxBytes, files: opts.maxFiles ?? 10 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const ok = allowed.some((a) => a.ext === ext && a.mime === file.mimetype);
      if (ok) return cb(null, true);
      const exts = [...new Set(allowed.map((a) => a.ext))].join(', ');
      cb(new ValidationError(`File type not allowed (allowed: ${exts})`, [{ path: file.fieldname, message: 'File type not allowed' }]));
    },
  });
}

/** Safe absolute path for serving a stored upload; 404 for anything that is not a plain file name. */
export function resolveUploadPath(dir: string, subdir: string, filename: string): string {
  const base = path.join(path.resolve(dir), subdir);
  if (!filename || filename !== path.basename(filename) || filename.startsWith('.')) throw new NotFoundError('File not found');
  const full = path.join(base, filename);
  if (path.dirname(full) !== base) throw new NotFoundError('File not found');
  return full;
}

const LEGACY_PREFIX = /^(\.\/)?uploads\//;
export const LEGACY_UNAVAILABLE = 'Document file is not available on this server';

/**
 * Resolves a stored document value to an absolute file path.
 * - Plain file names (new uploads) live under `<uploadDir>/<subdir>`.
 * - Legacy PHP values (`./uploads/vehicle/<no>/rc_book/<hash>`, `uploads/...`) resolve under `legacyRoot`
 *   (the legacy app's `uploads` directory) with the `uploads/` prefix removed. Traversal segments, absolute
 *   paths and symlinks leaving the root are rejected; an unset root or a missing file is a 404.
 */
export function resolveDocumentPath(uploadDir: string, legacyRoot: string | undefined, subdir: string, stored: string): string {
  if (!LEGACY_PREFIX.test(stored)) return resolveUploadPath(uploadDir, subdir, stored);
  if (!legacyRoot) throw new NotFoundError(LEGACY_UNAVAILABLE);
  const rel = stored.replace(LEGACY_PREFIX, '');
  const parts = rel.split('/');
  if (!rel || rel.includes('\0') || rel.includes('\\') || path.isAbsolute(rel) || parts.some((p) => p === '' || p === '.' || p === '..')) {
    throw new NotFoundError('File not found');
  }
  let root: string;
  let real: string;
  try {
    root = fs.realpathSync(path.resolve(legacyRoot));
    real = fs.realpathSync(path.join(root, ...parts));
  } catch {
    throw new NotFoundError(LEGACY_UNAVAILABLE);
  }
  if (!real.startsWith(root + path.sep)) throw new NotFoundError('File not found');
  if (!fs.statSync(real).isFile()) throw new NotFoundError(LEGACY_UNAVAILABLE);
  return real;
}
