import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginRoleFor } from '../../../src/modules/employees/login-role.js';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryEmployeesRepository, sampleEmployee } from './employees.memory.js';

// Memory refs: department 1 OFFICE, 2 VEHICLE STAFF, 3 Trip Sheet Assigner; position 1 DRIVER, 2 HELPER.
const DRIVER = { departmentId: 2, positionId: 1 };
const NOBODY = { departmentId: 1, positionId: 2 };
const body = {
  fname: 'Amit', lname: 'Shah', address: 'Mumbai', email: 'amit@example.com', dob: '1992-02-02', contactNumber: '', joinDate: '2025-01-01',
  monthlySalary: 12000, ...DRIVER,
};

async function setup() {
  const repo = createMemoryEmployeesRepository([sampleEmployee({ email: 'ravi@example.com', ...DRIVER })]);
  const api = await buildTestApp({ repos: { employees: repo } }).agent();
  return { repo, api };
}

describe('loginRoleFor', () => {
  it('reads the role from the department, then the position', () => {
    expect(loginRoleFor('DRIVER', 'HAMAL')).toBe('driver');
    expect(loginRoleFor('VEHICLE STAFF', 'DRIVER')).toBe('driver');
    expect(loginRoleFor('Trip Sheet Assigner', 'DRIVER')).toBe('trip_assigner');
    expect(loginRoleFor('OFFICE', 'Manager')).toBe('manager');
    expect(loginRoleFor('Branch Manager', 'HELPER')).toBe('manager');
    expect(loginRoleFor('DRIVER', 'Manager')).toBe('driver');
    expect(loginRoleFor('OFFICE', 'MANEGER')).toBeNull();
  });
});

describe('employee app login', () => {
  it('takes the role from department / position and the username from the email, ignoring what the client says', async () => {
    const { repo, api } = await setup();
    const res = await api.post('/api/employees').send({ ...body, loginPassword: 'drive-pass-1', loginRole: 'admin', loginUsername: 'root' }).expect(201);
    expect(res.body.login).toEqual({ username: 'amit@example.com', role: 'driver' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|drive-pass/i);
    expect(repo.logins.get(res.body.id)!.passwordHash).toMatch(/^\$2/);
    const assigner = await api.post('/api/employees').send({ ...body, email: 'a2@example.com', departmentId: 3, loginPassword: 'assign-pass-1' }).expect(201);
    expect(assigner.body.login.role).toBe('trip_assigner');
  });

  it('creates no login without a password', async () => {
    const { api } = await setup();
    expect((await api.post('/api/employees').send(body).expect(201)).body.login).toBeNull();
  });

  it('refuses a password without an email, for a non-login department, or too short', async () => {
    const { repo, api } = await setup();
    const noEmail = await api.post('/api/employees').send({ ...body, email: '', loginPassword: 'drive-pass-1' }).expect(422);
    expect(noEmail.body.error.details[0].path).toBe('email');
    const office = await api.post('/api/employees').send({ ...body, ...NOBODY, loginPassword: 'drive-pass-1' }).expect(422);
    expect(office.body.error.details[0].path).toBe('loginPassword');
    await api.post('/api/employees').send({ ...body, loginPassword: 'short' }).expect(422);
    expect(repo.rows).toHaveLength(1);
  });

  it('refuses an email already used as a username', async () => {
    const { repo, api } = await setup();
    await api.post('/api/employees').send({ ...body, loginPassword: 'drive-pass-1' }).expect(201);
    const dup = await api.post('/api/employees').send({ ...body, email: 'AMIT@example.com', loginPassword: 'drive-pass-1' }).expect(422);
    expect(dup.body.error.details[0].path).toBe('email');
    expect(repo.rows).toHaveLength(2);
  });

  it('keeps the password, moves the username with the email, and removes the login on leaving', async () => {
    const { repo, api } = await setup();
    const ravi = { ...body, email: 'ravi@example.com' };
    await api.put('/api/employees/1').send({ ...ravi, loginPassword: 'drive-pass-1' }).expect(200);
    const hash = repo.logins.get(1)!.passwordHash;
    const renamed = await api.put('/api/employees/1').send({ ...ravi, email: 'ravi.new@example.com' }).expect(200);
    expect(renamed.body.login).toEqual({ username: 'ravi.new@example.com', role: 'driver' });
    expect(repo.logins.get(1)!.passwordHash).toBe(hash);
    await api.put('/api/employees/1').send({ ...ravi, email: '' }).expect(422);
    expect((await api.put('/api/employees/1').send({ ...ravi, email: 'ravi.new@example.com', ...NOBODY }).expect(200)).body.login).toBeNull();
  });

  it('leaves a hand-made login alone while department and position stay the same', async () => {
    const repo = createMemoryEmployeesRepository([sampleEmployee({ email: 'office@example.com', ...NOBODY })]);
    repo.logins.set(1, { username: 'office.assigner', role: 'trip_assigner', passwordHash: 'h' });
    const api = await buildTestApp({ repos: { employees: repo } }).agent();
    const res = await api.put('/api/employees/1').send({ ...body, email: 'office@example.com', ...NOBODY, monthlySalary: 20000 }).expect(200);
    expect(res.body.login).toEqual({ username: 'office.assigner', role: 'trip_assigner' });
  });
});

describe('driver role', () => {
  it('may only manage its own session', async () => {
    const { app, container } = buildTestApp();
    const cookie = `prl_token=${container.tokens.sign({ id: 3, email: 'driver', role: 'driver' })}`;
    for (const path of ['/api/employees', '/api/dashboard/today', '/api/tripsheets/trips', '/api/cities']) {
      await request(app).get(path).set('Cookie', cookie).expect(403);
    }
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
  });
});
