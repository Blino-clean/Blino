-- Tabela zgłoszeń rekrutacyjnych sprzątaczek
CREATE TABLE IF NOT EXISTS cleaner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  email text,
  city text NOT NULL,
  experience text NOT NULL, -- 'none' | 'less1' | '1to3' | 'more3'
  availability text NOT NULL, -- 'full' | 'part' | 'weekends' | 'flexible'
  has_own_supplies boolean DEFAULT false,
  has_driving_license boolean DEFAULT false,
  message text,
  status text DEFAULT 'new', -- 'new' | 'contacted' | 'rejected' | 'hired'
  created_at timestamptz DEFAULT now()
);

-- RLS: tylko admin może czytać, insert publiczny (bez auth)
ALTER TABLE cleaner_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can insert applications"
  ON cleaner_applications FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Admins can read applications"
  ON cleaner_applications FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

CREATE POLICY "Admins can update applications"
  ON cleaner_applications FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

GRANT INSERT ON cleaner_applications TO anon, authenticated;
GRANT SELECT, UPDATE ON cleaner_applications TO authenticated;
