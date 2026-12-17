import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Logger } from '../../config/logger.js';
import type { TokenService } from '../../core/auth.js';
import { AppError, ForbiddenError, UnauthorizedError } from '../../core/errors.js';
import { isRole } from '../../core/roles.js';
import type { AdminRepository } from './auth.repository.js';
import type { AdminRecord, PublicUser } from './auth.types.js';

export interface LoginOptions {
  /** Login from the mobile app (`X-Client: mobile`): only `trip_assigner` users are let in. */
  mobile?: boolean;
  /** Login from the driver app (`X-Client: driver`): only `driver` users are let in. */
  driver?: boolean;
}

export interface AuthService {
  login(email: string, password: string, opts?: LoginOptions): Promise<{ user: PublicUser; token: string }>;
  me(id: number): Promise<PublicUser>;
  /**
   * Verifies the current password, then stores a bcrypt hash of the new one. A wrong current password is
   * 400 INVALID_CURRENT_PASSWORD (not 401, so clients do not mistake it for an expired session).
   */
  changePassword(id: number, currentPassword: string, newPassword: string): Promise<void>;
}

export interface AuthServiceDeps {
  admin: AdminRepository;
  tokens: TokenService;
  logger: Logger;
  bcryptRounds: number;
}

const BCRYPT_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export const isBcryptHash = (value: string): boolean => BCRYPT_RE.test(value);

/** An unknown `role` value gets no access at all (403), never a default. */
function toPublic(a: AdminRecord): PublicUser {
  if (!isRole(a.role)) throw new ForbiddenError('Your account has no valid role. Contact the administrator.');
  return { id: a.id, email: a.username, username: a.username, role: a.role };
}

function plaintextEquals(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const invalid = () => new UnauthorizedError('Invalid username or password', 'INVALID_CREDENTIALS');
const wrongCurrent = () => new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
const mobileNotAllowed = () => new ForbiddenError('This app is only for trip sheet assigners.', 'ROLE_NOT_ALLOWED');

const driverNotAllowed = () => new ForbiddenError('This app is only for drivers.', 'ROLE_NOT_ALLOWED');

export function createAuthService(deps: AuthServiceDeps): AuthService {
  // Compared against when the email is unknown, so both failure paths cost one bcrypt compare.
  const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), deps.bcryptRounds);

  /**
   * Legacy upgrade: the PHP app stored plaintext admin passwords. If a stored value is not a bcrypt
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
    async login(email, password, opts = {}) {
      const admin = await deps.admin.findByUsername(email);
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
      // Role checks only after the password is verified, so they never reveal whether an account exists.
      const user = toPublic(admin);
      if (opts.mobile && user.role !== 'trip_assigner') throw mobileNotAllowed();
      if (opts.driver && user.role !== 'driver') throw driverNotAllowed();
      return { user, token: deps.tokens.sign({ id: user.id, email: user.email, role: user.role }) };
    },
    async me(id) {
      const admin = await deps.admin.findById(id);
      if (!admin) throw new UnauthorizedError('Session user no longer exists');
      return toPublic(admin);
    },
    async changePassword(id, currentPassword, newPassword) {
      const admin = await deps.admin.findById(id);
      if (!admin) throw new UnauthorizedError('Session user no longer exists');
      const valid = isBcryptHash(admin.password)
        ? await bcrypt.compare(currentPassword, admin.password)
        : plaintextEquals(currentPassword, admin.password);
      if (!valid) throw wrongCurrent();
      await deps.admin.updatePassword(id, await bcrypt.hash(newPassword, deps.bcryptRounds));
    },
  };
}
