import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Logger } from '../../config/logger.js';
import type { TokenService } from '../../core/auth.js';
import { UnauthorizedError } from '../../core/errors.js';
import type { AdminRepository } from './auth.repository.js';
import type { AdminRecord, PublicUser } from './auth.types.js';

export interface AuthService {
  login(email: string, password: string): Promise<{ user: PublicUser; token: string }>;
  me(id: number): Promise<PublicUser>;
}

export interface AuthServiceDeps {
  admin: AdminRepository;
  tokens: TokenService;
  logger: Logger;
  bcryptRounds: number;
}

const BCRYPT_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export const isBcryptHash = (value: string): boolean => BCRYPT_RE.test(value);

const toPublic = (a: AdminRecord): PublicUser => ({ id: a.id, email: a.email, username: a.email });

function plaintextEquals(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const invalid = () => new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');

export function createAuthService(deps: AuthServiceDeps): AuthService {
  // Compared against when the email is unknown, so both failure paths cost one bcrypt compare.
  const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), deps.bcryptRounds);

  /**
   * Legacy upgrade: the PHP app stored plaintext in admin.password. If a stored value is not a bcrypt
   * hash, compare it in constant time and, on success, replace it with a bcrypt hash. Requires
   * migrations/001_hash_admin.sql (widens the column); if the UPDATE fails the login still succeeds.
   */
  async function upgradeLegacy(admin: AdminRecord, password: string): Promise<void> {
    try {
      await deps.admin.updatePassword(admin.id, await bcrypt.hash(password, deps.bcryptRounds));
      deps.logger.info({ adminId: admin.id }, 'Upgraded legacy plaintext admin password to bcrypt');
    } catch (err) {
      deps.logger.warn({ err, adminId: admin.id }, 'Could not upgrade legacy admin password (run migrations/001_hash_admin.sql)');
    }
  }

  return {
    async login(email, password) {
      const admin = await deps.admin.findByEmail(email);
      if (!admin) {
        await bcrypt.compare(password, dummyHash);
        throw invalid();
      }
      if (isBcryptHash(admin.password)) {
        if (!(await bcrypt.compare(password, admin.password))) throw invalid();
      } else {
        if (!plaintextEquals(password, admin.password)) throw invalid();
        await upgradeLegacy(admin, password);
      }
      return { user: toPublic(admin), token: deps.tokens.sign({ id: admin.id, email: admin.email }) };
    },
    async me(id) {
      const admin = await deps.admin.findById(id);
      if (!admin) throw new UnauthorizedError('Session user no longer exists');
      return toPublic(admin);
    },
  };
}
