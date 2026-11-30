import type { Db } from '../../core/db.js';
import type { Member, MemberInput } from './members.types.js';

export interface MembersRepository {
  list(): Promise<Member[]>;
  findById(id: number): Promise<Member | null>;
  create(input: MemberInput): Promise<number>;
  update(id: number, input: MemberInput): Promise<boolean>;
  remove(id: number): Promise<boolean>;
}

interface Row {
  id: number;
  cust_name: string;
  cust_phone: string;
  cust_phone1: string;
  email: string;
  cust_landmark: string;
  cust_city: string;
  cust_state: string;
  cust_pincode: string;
}

const COLUMNS = 'id, cust_name, cust_phone, cust_phone1, email, cust_landmark, cust_city, cust_state, cust_pincode';

const toDto = (r: Row): Member => ({
  id: r.id,
  name: r.cust_name,
  phone: r.cust_phone,
  phone1: r.cust_phone1,
  email: r.email,
  landmark: r.cust_landmark,
  city: r.cust_city,
  state: r.cust_state,
  pincode: r.cust_pincode,
});

export function createMySqlMembersRepository(db: Db): MembersRepository {
  return {
    async list() {
      return (await db.query<Row>(`SELECT ${COLUMNS} FROM add_customer ORDER BY id DESC`)).map(toDto);
    },
    async findById(id) {
      const rows = await db.query<Row>(`SELECT ${COLUMNS} FROM add_customer WHERE id = ?`, [id]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async create(i) {
      const res = await db.exec(
        "INSERT INTO add_customer (cust_name, cust_phone, cust_phone1, email, cust_landmark, cust_city, cust_state, cust_pincode) VALUES (?, ?, ?, ?, ?, ?, '', '')",
        [i.name, i.phone, i.phone1, i.email, i.landmark, i.city],
      );
      return res.insertId;
    },
    async update(id, i) {
      // affectedRows counts matched rows (mysql2 default CLIENT_FOUND_ROWS), so unchanged data still returns true.
      const res = await db.exec(
        'UPDATE add_customer SET cust_name = ?, cust_phone = ?, cust_phone1 = ?, email = ?, cust_landmark = ?, cust_city = ? WHERE id = ?',
        [i.name, i.phone, i.phone1, i.email, i.landmark, i.city, id],
      );
      return res.affectedRows > 0;
    },
    async remove(id) {
      return (await db.exec('DELETE FROM add_customer WHERE id = ?', [id])).affectedRows > 0;
    },
  };
}
