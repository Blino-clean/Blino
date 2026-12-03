/**
 * Hook do rejestracji push tokenów przez Expo.
 * Importuj w _layout.tsx po zalogowaniu.
 *
 * Wymaga zainstalowania:
 *   expo install expo-notifications expo-device expo-constants
 */
import { useEffect, useRef } from 'react';
import { Platform, Alert } from 'react-native';
import { savePushToken } from '../notifications';

// Lazy imports — nie importujemy na górze, bo moduły Expo
// mogą nie być dostępne w środowisku web / testowym
async function getExpoPushToken() {
  const Device = await import('expo-device');
  const Notifications = await import('expo-notifications');
  const Constants = await import('expo-constants');

  if (!Device.default.isDevice) {
    // Symulator — zwróć null (tokeny push działają tylko na prawdziwym urządzeniu)
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return null;
  }

  const projectId = Constants.default.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.warn('[Blino] Brak EAS projectId w app.json — push tokeny nie działają');
    return null;
  }

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
  return tokenData.data;
}

export function usePushNotifications(userId: string | null) {
  const registered = useRef(false);

  useEffect(() => {
    if (!userId || registered.current) return;
    if (Platform.OS === 'web') return;

    registered.current = true;

    (async () => {
      try {
        const token = await getExpoPushToken();
        if (!token) return;

        const platform = Platform.OS as 'ios' | 'android';
        await savePushToken(userId, token, platform);

        // Ustaw handler dla powiadomień odebranych gdy apka jest otwarta
        const Notifications = await import('expo-notifications');

        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
          }),
        });
      } catch (err) {
        console.warn('[Blino] Błąd rejestracji push:', err);
      }
    })();
  }, [userId]);
}

// ─── Pomocnicze typy eventów notyfikacji ─────────────────────────────────────
export type NotificationType =
  | 'booking_assigned'    // "Sprzątaczka przypisana do Twojego zlecenia"
  | 'booking_confirmed'   // "Sprzątaczka potwierdziła zlecenie"
  | 'booking_started'     // "Sprzątanie się rozpoczęło"
  | 'booking_completed'   // "Sprzątanie zakończone, zostaw opinię"
  | 'booking_cancelled'   // "Zlecenie zostało anulowane"
  | 'new_job'             // (cleaner) "Nowe zlecenie do potwierdzenia"
  | 'payment_received';   // (cleaner) "Płatność zaksięgowana"
