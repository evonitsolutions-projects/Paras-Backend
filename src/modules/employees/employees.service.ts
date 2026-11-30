import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import {
  EMPLOYEE_DOC_KEYS,
  type Employee,
  type EmployeeDocKey,
  type EmployeeFields,
  type EmployeeFilter,
  type UploadedEmployeeDocs,
} from './employees.types.js';

export interface EmployeesService {
  list(filter: EmployeeFilter): Promise<Employee[]>;
  get(id: number): Promise<Employee>;
  create(fields: EmployeeFields, docs: UploadedEmployeeDocs): Promise<Employee>;
  /** A document is replaced only when a new file is uploaded; `replaced` lists the orphaned old files. */
  update(id: number, fields: EmployeeFields, docs: UploadedEmployeeDocs): Promise<{ employee: Employee; replaced: string[] }>;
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

  async function checkRefs(f: EmployeeFields): Promise<void> {
    const issues = [];
    if (!(await repo.departmentExists(f.departmentId))) issues.push({ path: 'departmentId', message: 'Department not found' });
    if (!(await repo.positionExists(f.positionId))) issues.push({ path: 'positionId', message: 'Position not found' });
    if (issues.length) throw new ValidationError('Validation failed', issues);
  }

  return {
    list: (filter) => repo.list(filter),
    get: mustGet,
    async create(fields, docs) {
      await checkRefs(fields);
      return mustGet(await repo.create(fields, { pan: docs.pan ?? '', licence: docs.licence ?? '' }));
    },
    async update(id, fields, docs) {
      const prev = await mustGet(id);
      await checkRefs(fields);
      const merged = { pan: prev.pan, licence: prev.licence };
      const replaced: string[] = [];
      for (const k of EMPLOYEE_DOC_KEYS) {
        const next = docs[k];
        if (next) {
          if (prev[k]) replaced.push(prev[k]);
          merged[k] = next;
        }
      }
      await repo.update(id, fields, merged);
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
