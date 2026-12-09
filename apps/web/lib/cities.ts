export type District = {
  id: string;
  name: string;
};

export type City = {
  id: string;
  name: string;
  districts: District[];
};

export const CITIES: City[] = [
  {
    id: 'warszawa',
    name: 'Warszawa',
    districts: [
      { id: 'srodmiescie', name: 'Śródmieście' },
      { id: 'wola', name: 'Wola' },
      { id: 'praga-polnoc', name: 'Praga-Północ' },
      { id: 'praga-poludnie', name: 'Praga-Południe' },
      { id: 'mokotow', name: 'Mokotów' },
      { id: 'ursynow', name: 'Ursynów' },
      { id: 'wilanow', name: 'Wilanów' },
      { id: 'zoliborz', name: 'Żoliborz' },
      { id: 'bielany', name: 'Bielany' },
      { id: 'bemowo', name: 'Bemowo' },
    ],
  },
];

export function getCityById(id: string): City | undefined {
  const key = id.trim().toLowerCase();
  return CITIES.find((c) => c.id === key || c.name.toLowerCase() === key);
}

export function getDistrictsByCity(cityId: string): District[] {
  return getCityById(cityId)?.districts ?? [];
}
