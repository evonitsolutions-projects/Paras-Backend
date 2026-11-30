import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../src/core/errors.js';
import type { VehicleFields } from '../../../src/modules/vehicles/vehicles.types.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryVehiclesRepository, sampleVehicle } from './vehicles.memory.js';

const fields: VehicleFields = {
  vehicleNo: 'KA22Z9999', chesisNo: 'CH9', ownerName: 'Suresh', type: 'DOST', brand: 'Ashok', mobile: '9898123456', capacity: '1T',
  registerDate: '2025-05-05', availableStatus: 1, rcEx: '2026-01-01', licenseEx: '2026-02-01', insuranceEx: '2026-03-01', pucEx: '2026-04-01',
};
const docs = { rcBook: 'a.pdf', license: 'b.pdf', insurance: 'c.pdf', puc: 'd.pdf' };

function setup(seed = [sampleVehicle()], types = [{ id: 1, name: 'Tempo' }]) {
  const repo = createMemoryVehiclesRepository(seed, types);
  const svc = createContainer({ env: testEnv(), repos: { vehicles: repo } }).services.vehicles;
  return { repo, svc };
}

describe('vehicles service', () => {
  it('creates a vehicle with all four documents', async () => {
    const { svc, repo } = setup();
    const v = await svc.create(fields, docs);
    expect(v).toMatchObject({ vehicleNo: 'KA22Z9999', rcBook: 'a.pdf', puc: 'd.pdf' });
    expect(repo.rows).toHaveLength(2);
  });

  it('rejects a create with a missing document (all four required)', async () => {
    const { svc } = setup();
    await expect(svc.create(fields, { rcBook: 'a.pdf' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('update keeps existing document paths when no new file is given and reports replaced files', async () => {
    const { svc } = setup();
    const kept = await svc.update(1, { ...fields, ownerName: 'New Owner' }, {});
    expect(kept.vehicle).toMatchObject({ ownerName: 'New Owner', rcBook: 'rc-old.pdf', license: 'lic-old.pdf', insurance: 'ins-old.pdf', puc: 'puc-old.pdf' });
    expect(kept.replaced).toEqual([]);
    const replaced = await svc.update(1, fields, { insurance: 'new-ins.pdf' });
    expect(replaced.vehicle).toMatchObject({ insurance: 'new-ins.pdf', rcBook: 'rc-old.pdf' });
    expect(replaced.replaced).toEqual(['ins-old.pdf']);
  });

  it('update of a missing vehicle is 404', async () => {
    const { svc } = setup();
    await expect(svc.update(99, fields, {})).rejects.toBeInstanceOf(NotFoundError);
  });

  it('available() returns only available_status 1', async () => {
    const { svc } = setup([sampleVehicle(), sampleVehicle({ id: 2, availableStatus: 2 })]);
    expect((await svc.available()).map((v) => v.id)).toEqual([1]);
  });

  it('list filters by register date range', async () => {
    const { svc } = setup([sampleVehicle(), sampleVehicle({ id: 2, registerDate: '2025-06-01' })]);
    expect((await svc.list({ from: '2025-01-01', to: '2025-12-31' })).map((v) => v.id)).toEqual([2]);
  });

  it('expiry maps each document to its own expiry date', async () => {
    const { svc } = setup();
    expect(await svc.expiry()).toEqual([
      {
        id: 1, vehicleNo: 'MH12AB1234', ownerName: 'Ramesh', rcEx: '2027-01-01', licenseEx: '2027-02-01', insuranceEx: '2027-03-01', pucEx: '2027-04-01',
        rcBook: 'rc-old.pdf', license: 'lic-old.pdf', insurance: 'ins-old.pdf', puc: 'puc-old.pdf',
      },
    ]);
  });

  it('remove deletes or 404s', async () => {
    const { svc, repo } = setup();
    await svc.remove(1);
    expect(repo.rows).toHaveLength(0);
    await expect(svc.remove(1)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('adds a vehicle type once; a duplicate is a conflict', async () => {
    const { svc } = setup();
    expect(await svc.createType('407')).toMatchObject({ name: '407' });
    await expect(svc.createType('Tempo')).rejects.toBeInstanceOf(ConflictError);
    expect((await svc.listTypes()).map((t) => t.name)).toEqual(['Tempo', '407']);
  });

  it('documentFile returns the stored name, 404 when none', async () => {
    const { svc } = setup([sampleVehicle({ puc: '' })]);
    expect(await svc.documentFile(1, 'rcBook')).toBe('rc-old.pdf');
    await expect(svc.documentFile(1, 'puc')).rejects.toBeInstanceOf(NotFoundError);
  });
});
