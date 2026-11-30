import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../../src/core/errors.js';
import { mapGroupDeleteError } from '../../../src/modules/groups/groups.repository.js';

const fk = (table: string, constraint: string) => ({
  code: 'ER_ROW_IS_REFERENCED_2',
  sqlMessage: `Cannot delete or update a parent row: a foreign key constraint fails (\`db\`.\`${table}\`, CONSTRAINT \`${constraint}\` FOREIGN KEY (\`grp_id\`) REFERENCES \`create_group\` (\`id\`))`,
});

describe('mapGroupDeleteError', () => {
  it('maps the sent_sms FK to a sent-messages message', () => {
    const e = mapGroupDeleteError(fk('sent_sms', 'fk_grp_id_g'));
    expect(e).toBeInstanceOf(ConflictError);
    expect((e as ConflictError).message).toBe('Group has sent messages and cannot be deleted');
  });
  it('keeps the parcel-links message for add_cust_in_grp', () => {
    expect((mapGroupDeleteError(fk('add_cust_in_grp', 'fk_x')) as ConflictError).message).toBe('Group is referenced by parcel group links');
  });
  it('passes other errors through', () => {
    const other = new Error('boom');
    expect(mapGroupDeleteError(other)).toBe(other);
  });
});
