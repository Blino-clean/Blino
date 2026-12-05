-- Dodaj kolumnę district do client_addresses
ALTER TABLE client_addresses ADD COLUMN IF NOT EXISTS district text;
