CREATE TABLE IF NOT EXISTS public.keepalive (
  id integer PRIMARY KEY,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.keepalive (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.keepalive ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.keepalive TO anon;
CREATE POLICY "keepalive_anon_select" ON public.keepalive FOR SELECT TO anon USING (true);
