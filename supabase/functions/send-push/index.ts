/**
 * Supabase Edge Function: send-push
 *
 * Wysyła powiadomienie push przez Expo Push API.
 * Uruchamiaj z triggerów bazodanowych albo ręcznie z panelu admina.
 *
 * Deploy:
 *   supabase functions deploy send-push
 *
 * Wywołanie:
 *   POST /functions/v1/send-push
 *   Authorization: Bearer <service_role_key>
 *   {
 *     "userId": "uuid",
 *     "title": "Nowe zlecenie!",
 *     "body": "Masz nowe zlecenie na jutro o 10:00",
 *     "data": { "bookingId": "uuid", "type": "new_job" }
 *   }
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCaller } from '../_shared/common.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Tylko serwer: bez tego każdy mógłby wysyłać powiadomienia do dowolnego użytkownika
  if (!(await getCaller(req))?.server) return json({ error: 'Unauthorized' }, 401);

  try {
    const { userId, title, body, data } = await req.json();

    if (!userId || !title || !body) {
      return json({ error: 'userId, title i body są wymagane' }, 400);
    }

    // Pobierz tokeny użytkownika
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: tokens, error } = await supabase
      .from('push_tokens')
      .select('token, platform')
      .eq('user_id', userId);

    if (error) return json({ error: error.message }, 500);
    if (!tokens || tokens.length === 0) {
      return json({ sent: 0, message: 'Brak tokenów dla tego użytkownika' });
    }

    // Wyślij do Expo Push API
    const messages = tokens.map(({ token }) => ({
      to: token,
      title,
      body,
      data: data || {},
      sound: 'default',
      badge: 1,
      priority: 'high',
    }));

    const expoRes = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      body: JSON.stringify(messages),
    });

    const expoData = await expoRes.json();

    // Zapisz notyfikację w bazie
    await supabase.from('notifications').insert({
      user_id: userId,
      title,
      body,
      type: data?.type || 'general',
      data: data || {},
    });

    return json({ sent: tokens.length, expo: expoData });

  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
