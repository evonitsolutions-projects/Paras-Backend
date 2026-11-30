import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { NotFoundError, ValidationError } from '../../../src/core/errors.js';
import type { EmployeeFields } from '../../../src/modules/employees/employees.types.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryEmployeesRepository, sampleEmployee } from './employees.memory.js';

const fields: EmployeeFields = {
  fname: 'Amit', lname: 'Shah', address: 'Mumbai', email: '', dob: '1992-02-02', contactNumber: '', joinDate: '2025-01-01',
  monthlySalary: 12000, departmentId: 1, positionId: 2,
};

function setup() {
  const repo = createMemoryEmployeesRepository([sampleEmployee()]);
  return { repo, svc: createContainer({ env: testEnv(), repos: { employees: repo } }).services.employees };
}

describe('employees service', () => {
  it('creates an employee, docs default to empty', async () => {
    const { svc } = setup();
    expect(await svc.create(fields, {})).toMatchObject({ fname: 'Amit', pan: '', licence: '' });
    expect(await svc.create(fields, { pan: 'p.pdf', licence: 'l.pdf' })).toMatchObject({ pan: 'p.pdf', licence: 'l.pdf' });
  });

  it('rejects an unknown department or position', async () => {
    const { svc } = setup();
    const err = await svc.create({ ...fields, departmentId: 9, positionId: 9 }, {}).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.details.map((d: { path: string }) => d.path)).toEqual(['departmentId', 'positionId']);
  });

  it('update keeps existing documents unless a new file is uploaded', async () => {
    const { svc } = setup();
    const a = await svc.update(1, fields, {});
    expect(a.employee).toMatchObject({ fname: 'Amit', pan: 'pan-old.pdf' });
    expect(a.replaced).toEqual([]);
    const b = await svc.update(1, fields, { pan: 'pan-new.pdf', licence: 'lic.pdf' });
    expect(b.employee).toMatchObject({ pan: 'pan-new.pdf', licence: 'lic.pdf' });
    expect(b.replaced).toEqual(['pan-old.pdf']);
  });

  it('404s on missing employee for get/update/remove/document', async () => {
    const { svc } = setup();
    await expect(svc.get(5)).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.update(5, fields, {})).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.remove(5)).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.documentFile(1, 'licence')).rejects.toBeInstanceOf(NotFoundError);
    expect(await svc.documentFile(1, 'pan')).toBe('pan-old.pdf');
  });

  it('removes an employee', async () => {
    const { svc, repo } = setup();
    await svc.remove(1);
    expect(repo.rows).toEqual([]);
  });
});
