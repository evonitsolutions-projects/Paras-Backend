import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryEmployeesRepository, sampleEmployee } from './employees.memory.js';

const body = {
  fname: 'Amit', lname: 'Shah', address: 'Mumbai', email: '', dob: '1992-02-02', contactNumber: '', joinDate: '2025-01-01',
  monthlySalary: 12000, departmentId: 1, positionId: 2,
};
const login = { loginRole: 'driver', loginUsername: 'amit.driver', loginPassword: 'drive-pass-1' };

async function setup() {
  const repo = createMemoryEmployeesRepository([sampleEmployee()]);
  const api = await buildTestApp({ repos: { employees: repo } }).agent();
  return { repo, api };
}

describe('employee app login', () => {
  it('creates an employee with a hashed login and never returns the password', async () => {
    const { repo, api } = await setup();
    const res = await api.post('/api/employees').send({ ...body, ...login }).expect(201);
    expect(res.body.login).toEqual({ username: 'amit.driver', role: 'driver' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|drive-pass/i);
    expect(repo.logins.get(res.body.id)!.passwordHash).toMatch(/^\$2/);
  });

  it('creates an employee without a login', async () => {
    const { api } = await setup();
    expect((await api.post('/api/employees').send(body).expect(201)).body.login).toBeNull();
  });

  it('needs a username and password for a new login, and refuses the admin role', async () => {
    const { repo, api } = await setup();
    const noName = await api.post('/api/employees').send({ ...body, loginRole: 'driver', loginPassword: 'drive-pass-1' }).expect(422);
    expect(noName.body.error.details[0].path).toBe('body.loginUsername');
    const noPass = await api.put('/api/employees/1').send({ ...body, loginRole: 'driver', loginUsername: 'ravi' }).expect(422);
    expect(noPass.body.error.details[0].path).toBe('loginPassword');
    await api.post('/api/employees').send({ ...body, ...login, loginPassword: 'short' }).expect(422);
    await api.post('/api/employees').send({ ...body, ...login, loginRole: 'admin' }).expect(422);
    expect(repo.rows).toHaveLength(1);
  });

  it('refuses a username already in use', async () => {
    const { repo, api } = await setup();
    await api.post('/api/employees').send({ ...body, ...login }).expect(201);
    const dup = await api.post('/api/employees').send({ ...body, ...login, loginUsername: 'AMIT.driver' }).expect(422);
    expect(dup.body.error.details[0].path).toBe('loginUsername');
    expect(repo.rows).toHaveLength(2);
  });

  it('updates: keeps the password when blank, leaves the login when absent, removes it when role is empty', async () => {
    const { repo, api } = await setup();
    await api.put('/api/employees/1').send({ ...body, ...login }).expect(200);
    const hash = repo.logins.get(1)!.passwordHash;
    const changed = await api.put('/api/employees/1').send({ ...body, loginRole: 'trip_assigner', loginUsername: 'amit', loginPassword: '' }).expect(200);
    expect(changed.body.login).toEqual({ username: 'amit', role: 'trip_assigner' });
    expect(repo.logins.get(1)!.passwordHash).toBe(hash);
    expect((await api.put('/api/employees/1').send(body).expect(200)).body.login).not.toBeNull();
    expect((await api.put('/api/employees/1').send({ ...body, loginRole: '' }).expect(200)).body.login).toBeNull();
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
