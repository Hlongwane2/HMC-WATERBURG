-- Create a profiles table for user metadata
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE,
  email TEXT,
  status TEXT DEFAULT 'Active',
  security_level TEXT DEFAULT 'Medium',
  sessions INTEGER DEFAULT 1,
  member_since TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  location TEXT,
  phone TEXT
);

-- Enable RLS (Row Level Security)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Create policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Public profiles are viewable by everyone.'
  ) THEN
    CREATE POLICY "Public profiles are viewable by everyone." ON public.profiles
      FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Users can insert their own profile.'
  ) THEN
    CREATE POLICY "Users can insert their own profile." ON public.profiles
      FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Users can update own profile.'
  ) THEN
    CREATE POLICY "Users can update own profile." ON public.profiles
      FOR UPDATE USING (auth.uid() = id);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.services_content (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.events_content (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.highlights_content (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.services_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlights_content ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'services_content'
      AND policyname = 'Services are viewable by everyone.'
  ) THEN
    CREATE POLICY "Services are viewable by everyone."
      ON public.services_content FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'events_content'
      AND policyname = 'Events are viewable by everyone.'
  ) THEN
    CREATE POLICY "Events are viewable by everyone."
      ON public.events_content FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'highlights_content'
      AND policyname = 'Highlights are viewable by everyone.'
  ) THEN
    CREATE POLICY "Highlights are viewable by everyone."
      ON public.highlights_content FOR SELECT USING (true);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.sync_content_image_url_from_storage()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  section_name TEXT;
  target_id BIGINT;
  public_url TEXT;
BEGIN
  IF NEW.bucket_id <> 'church-images' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.bucket_id = OLD.bucket_id AND NEW.name = OLD.name THEN
      RETURN NEW;
    END IF;
  END IF;

  section_name := split_part(NEW.name, '/', 1);
  IF split_part(NEW.name, '/', 2) = '' THEN
    RETURN NEW;
  END IF;

  IF NEW.name LIKE '%/.emptyFolderPlaceholder'
     OR (
       COALESCE(NEW.metadata->>'mimetype', '') NOT LIKE 'image/%'
       AND lower(NEW.name) !~ '\.(jpg|jpeg|png|gif|webp|bmp|tif|tiff|avif)$'
     ) THEN
    RETURN NEW;
  END IF;

  public_url :=
    'https://azgbmemnmmunsisugvyl.supabase.co/storage/v1/object/public/church-images/'
    || replace(replace(replace(replace(NEW.name, '%', '%25'), ' ', '%20'), '#', '%23'), '?', '%3F');

  IF section_name = 'services' THEN
    SELECT id INTO target_id
    FROM public.services_content
    ORDER BY created_at DESC NULLS LAST, id DESC
    LIMIT 1;

    IF target_id IS NOT NULL THEN
      UPDATE public.services_content SET image_url = public_url WHERE id = target_id;
    END IF;
  ELSIF section_name = 'events' THEN
    SELECT id INTO target_id
    FROM public.events_content
    ORDER BY created_at DESC NULLS LAST, id DESC
    LIMIT 1;

    IF target_id IS NOT NULL THEN
      UPDATE public.events_content SET image_url = public_url WHERE id = target_id;
    END IF;
  ELSIF section_name = 'highlights' THEN
    SELECT id INTO target_id
    FROM public.highlights_content
    ORDER BY created_at DESC NULLS LAST, id DESC
    LIMIT 1;

    IF target_id IS NOT NULL THEN
      UPDATE public.highlights_content SET image_url = public_url WHERE id = target_id;
    END IF;
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS sync_content_image_url_after_insert ON storage.objects;
CREATE TRIGGER sync_content_image_url_after_insert
  AFTER INSERT ON storage.objects
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_content_image_url_from_storage();

DROP TRIGGER IF EXISTS sync_content_image_url_after_path_update ON storage.objects;
CREATE TRIGGER sync_content_image_url_after_path_update
  AFTER UPDATE OF bucket_id, name ON storage.objects
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_content_image_url_from_storage();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'services_content'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.services_content';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'events_content'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.events_content';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'highlights_content'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.highlights_content';
  END IF;
END
$$;

-- Public media URLs allow the gallery to display stored images and videos.
INSERT INTO storage.buckets (id, name, public, allowed_mime_types)
VALUES
  ('church-images', 'church-images', TRUE, ARRAY['image/*']),
  ('church-videos', 'church-videos', TRUE, ARRAY['video/*'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Authenticated users can upload church images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload church videos" ON storage.objects;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Authenticated users can list church images'
  ) THEN
    CREATE POLICY "Authenticated users can list church images"
      ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'church-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Authenticated users can list church videos'
  ) THEN
    CREATE POLICY "Authenticated users can list church videos"
      ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'church-videos');
  END IF;
END
$$;
