-- payment_tokens: koniec z publicznym odczytem (dane do strony /pay/[token] idą teraz przez serwer)
drop policy if exists "Read by token (public)" on payment_tokens;
revoke all on payment_tokens from anon;
