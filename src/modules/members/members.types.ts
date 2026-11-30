/** Mirrors frontend `Customer` (legacy add_customer row). */
export interface Member {
  id: number;
  name: string;
  phone: string;
  phone1: string;
  email: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}
export type MemberInput = Pick<Member, 'name' | 'phone' | 'phone1' | 'email' | 'landmark' | 'city'>;
