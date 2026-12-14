import bcrypt from 'bcryptjs';
import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import {
  EMPLOYEE_DOC_KEYS,
  type Employee,
  type EmployeeDocKey,
  type EmployeeFields,
  type EmployeeFilter,
  type LoginWrite,
  type UploadedEmployeeDocs,
} from './employees.types.js';
import { USERNAME_RE, type EmployeeBody } from './employees.schema.js';
import { loginRoleFor } from './login-role.js';
import type { EmployeeRole } from '../../core/roles.js';

export interface EmployeesService {
  list(filter: EmployeeFilter): Promise<Employee[]>;
  get(id: number): Promise<Employee>;
  create(body: EmployeeBody, docs: UploadedEmployeeDocs): Promise<Employee>;
  /** A document is replaced only when a new file is uploaded; `replaced` lists the orphaned old files. */
  update(id: number, body: EmployeeBody, docs: UploadedEmployeeDocs): Promise<{ employee: Employee; replaced: string[] }>;
  remove(id: number): Promise<void>;
  documentFile(id: number, doc: EmployeeDocKey): Promise<string>;
}

export function createEmployeesService(ctx: ServiceContext): EmployeesService {
  const repo = ctx.repos.employees;

  async function mustGet(id: number): Promise<Employee> {
    const e = await repo.get(id);
    if (!e) throw new NotFoundError('Employee not found');
    return e;
  }

  /** 422 unless both exist; returns the app login role their names call for. */
  async function checkRefs(f: EmployeeFields): Promise<EmployeeRole | null> {
    const department = await repo.departmentName(f.departmentId);
    const position = await repo.positionName(f.positionId);
    const issues = [];
    if (department === null) issues.push({ path: 'departmentId', message: 'Department not found' });
    if (position === null) issues.push({ path: 'positionId', message: 'Position not found' });
    if (issues.length) throw new ValidationError('Validation failed', issues);
    return loginRoleFor(department!, position!);
  }

  const invalid = (path: string, message: string) => new ValidationError('Validation failed', [{ path, message }]);

  /**
   * Splits the request body and decides the login: the role follows the department / position, the username is
   * the email. An existing login keeps its role while department and position are unchanged.
   */
  async function prepare(body: EmployeeBody, current: Employee | null) {
    const { loginPassword, ...fields } = body;
    const matched = await checkRefs(fields);
    const existing = current?.login ?? null;
    const moved = current?.departmentId !== fields.departmentId || current?.positionId !== fields.positionId;
    const role = existing && !moved ? existing.role : matched;

    if (!role) {
      if (loginPassword) throw invalid('loginPassword', 'This department and position cannot have an app login');
      return { fields, login: existing ? null : undefined };
    }

    const renamed = !existing || moved || fields.email !== current!.email;
    const username = renamed ? fields.email : existing.username;
    const changed = Boolean(loginPassword) || (existing !== null && (role !== existing.role || username !== existing.username));
    if (!changed) return { fields, login: undefined };

    if (!USERNAME_RE.test(username)) {
      throw invalid('email', username ? 'This email cannot be used as a username' : 'Email is required: it is the login username');
    }
    if (await repo.usernameTaken(username, current?.id)) throw invalid('email', 'This email is already used by another login');
    const login: NonNullable<LoginWrite> = { username, role };
    if (loginPassword) login.passwordHash = await bcrypt.hash(loginPassword, ctx.env.BCRYPT_ROUNDS);
    return { fields, login };
  }

  return {
    list: (filter) => repo.list(filter),
    get: mustGet,
    async create(body, docs) {
      const { fields, login } = await prepare(body, null);
      return mustGet(await repo.create(fields, { pan: docs.pan ?? '', licence: docs.licence ?? '' }, login));
    },
    async update(id, body, docs) {
      const prev = await mustGet(id);
      const { fields, login } = await prepare(body, prev);
      const merged = { pan: prev.pan, licence: prev.licence };
      const replaced: string[] = [];
      for (const k of EMPLOYEE_DOC_KEYS) {
        const next = docs[k];
        if (next) {
          if (prev[k]) replaced.push(prev[k]);
          merged[k] = next;
        }
      }
      await repo.update(id, fields, merged, login);
      return { employee: await mustGet(id), replaced };
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Employee not found');
    },
    async documentFile(id, doc) {
      const file = (await mustGet(id))[doc];
      if (!file) throw new NotFoundError('Document not found');
      return file;
    },
  };
}
