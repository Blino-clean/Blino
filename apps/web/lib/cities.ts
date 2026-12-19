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
      { id: 'bemowo', name: 'Bemowo' },
      { id: 'bialoleka', name: 'Białołęka' },
      { id: 'bielany', name: 'Bielany' },
      { id: 'mokotow', name: 'Mokotów' },
      { id: 'ochota', name: 'Ochota' },
      { id: 'praga-poludnie', name: 'Praga-Południe' },
      { id: 'praga-polnoc', name: 'Praga-Północ' },
      { id: 'rembertow', name: 'Rembertów' },
      { id: 'srodmiescie', name: 'Śródmieście' },
      { id: 'targowek', name: 'Targówek' },
      { id: 'ursus', name: 'Ursus' },
      { id: 'ursynow', name: 'Ursynów' },
      { id: 'wawer', name: 'Wawer' },
      { id: 'wesola', name: 'Wesoła' },
      { id: 'wilanow', name: 'Wilanów' },
      { id: 'wlochy', name: 'Włochy' },
      { id: 'wola', name: 'Wola' },
      { id: 'zoliborz', name: 'Żoliborz' },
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

/** Nazwy dzielnic miasta (jedno źródło prawdy dla całej aplikacji). */
export function getDistrictNames(cityName: string): string[] {
  return getDistrictsByCity(cityName).map((d) => d.name);
}
