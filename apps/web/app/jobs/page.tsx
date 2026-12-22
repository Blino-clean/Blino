import { redirect } from 'next/navigation';

// Dawny drugi panel sprzątaczki. Wszystko jest teraz w /cleaner; adres zostaje, bo mógł trafić do zakładek i SMS-ów.
export default function JobsPage() {
  redirect('/cleaner');
}
