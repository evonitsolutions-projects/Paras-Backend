export interface City { id: number; name: string }
export type CityInput = Omit<City, 'id'>;
