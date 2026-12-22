/** Rodzaje usług: nazwy i listy kontrolne w jednym miejscu (panel klienta, sprzątaczki, admina i e-maile). */
export const SERVICE_LABELS: Record<string, string> = {
  standard: 'Standardowe',
  deep: 'Głębokie',
  airbnb: 'Airbnb',
  move_in_out: 'Przeprowadzka',
};
export const SERVICE_EMOJI: Record<string, string> = { standard: '🧹', deep: '✨', airbnb: '🏠', move_in_out: '📦' };

export const serviceLabel = (type: string) => SERVICE_LABELS[type] ?? type;
export const serviceTitle = (type: string) => `${SERVICE_EMOJI[type] ?? '🧹'} ${serviceLabel(type)}`;

export const CHECKLISTS: Record<string, string[]> = {
  standard: [
    'Odkurzanie wszystkich pokoi', 'Mycie podłóg', 'Czyszczenie łazienki', 'Czyszczenie kuchni i zlewu',
    'Wycieranie kurzu z mebli', 'Mycie luster', 'Wyniesienie śmieci',
  ],
  deep: [
    'Wszystko ze standardowego', 'Czyszczenie szafek kuchennych w środku', 'Mycie piekarnika i lodówki w środku',
    'Mycie okien od wewnątrz', 'Czyszczenie listew i grzejników', 'Czyszczenie futryn i włączników',
  ],
  airbnb: [
    'Zmiana pościeli i ręczników', 'Uzupełnienie środków czystości i papieru', 'Sprawdzenie braków i uszkodzeń',
    'Odkurzanie i mycie podłóg', 'Czyszczenie łazienki', 'Zdjęcie wysprzątanego mieszkania',
  ],
  move_in_out: [
    'Mycie szafek wewnątrz i na zewnątrz', 'Mycie okien od wewnątrz', 'Czyszczenie sprzętów AGD', 'Czyszczenie futryn',
    'Odkurzanie i mycie podłóg', 'Dokładne czyszczenie łazienki i WC', 'Zdjęcia stanu lokalu',
  ],
};
