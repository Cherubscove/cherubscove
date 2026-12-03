-- Pre-orders for physical copies of Jesse Falodun's books
-- (first: "Offense Dey Off Sense"), paid by bank transfer with
-- proof of payment uploaded to a private storage bucket.

CREATE TABLE IF NOT EXISTS book_preorders (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_slug          TEXT NOT NULL,
  full_name          TEXT NOT NULL,
  email              TEXT NOT NULL,
  phone              TEXT NOT NULL,
  quantity           INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 500),
  format             TEXT,
  unit_price_naira   INTEGER,
  amount_naira       INTEGER,
  delivery_method    TEXT NOT NULL DEFAULT 'delivery' CHECK (delivery_method IN ('delivery', 'pickup')),
  address            TEXT,
  city               TEXT,
  state              TEXT,
  country            TEXT DEFAULT 'Nigeria',
  notes              TEXT,
  payment_proof_path TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'fulfilled', 'cancelled')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE book_preorders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can place a preorder" ON book_preorders;
CREATE POLICY "Anyone can place a preorder"
  ON book_preorders FOR INSERT
  WITH CHECK (status = 'pending');

DROP POLICY IF EXISTS "Authenticated users can view preorders" ON book_preorders;
CREATE POLICY "Authenticated users can view preorders"
  ON book_preorders FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated users can update preorders" ON book_preorders;
CREATE POLICY "Authenticated users can update preorders"
  ON book_preorders FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE INDEX IF NOT EXISTS idx_book_preorders_book ON book_preorders (book_slug, created_at DESC);

-- Private bucket for payment receipts: 5 MB max, images or PDF.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('preorder-receipts', 'preorder-receipts', false, 5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- The public can upload receipts but never list or read them back.
DROP POLICY IF EXISTS "Anyone can upload a preorder receipt" ON storage.objects;
CREATE POLICY "Anyone can upload a preorder receipt"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'preorder-receipts');

DROP POLICY IF EXISTS "Authenticated users can read preorder receipts" ON storage.objects;
CREATE POLICY "Authenticated users can read preorder receipts"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'preorder-receipts' AND auth.role() = 'authenticated');
