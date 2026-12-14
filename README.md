# HMC-WATERBURG

## Gemini quiz setup

Create an API key in [Google AI Studio](https://aistudio.google.com/app/apikey) and add it to the local `.env` file as `GEMINI_API_KEY`.
Keep this key server-side: do not prefix it with `VITE_` or commit `.env`.
Restart `npm run dev` after adding the key.

## Cloudflare Pages deployment

Create a Cloudflare Pages project connected to this GitHub repository. Use `hmc-waterberg` as the project name, `npm run build` as the build command, and `dist` as the build output directory. The free site address will be `https://hmc-waterberg.pages.dev` if that project name is available.

Add these environment variables in the Cloudflare Pages project settings for production and preview:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (use the public anon key, never the service-role key)
- `GEMINI_API_KEY` (keep this as a secret; do not use the `VITE_` prefix)

The Supabase settings are loaded by a Cloudflare Pages Function at runtime so they do not depend on Vite build-time variables. The Gemini quiz endpoint is also implemented as a Pages Function. Do not commit `.env` or paste secret keys into GitHub.
If `GEMINI_API_KEY` is not configured in Cloudflare, the quiz uses its offline question pool.

## Supabase media gallery

The authenticated Pictures page reads from the public `church-images` Storage bucket, and the Videos page reads from the public `church-videos` bucket. Upload media through the Supabase Dashboard; the website is read-only and refreshes the open gallery every five seconds. Run the media bucket and policy section in `setup.sql` in the Supabase SQL Editor to configure listing access and remove the app's former authenticated upload policies. Because both buckets are public, anyone with a media URL can view its file.

## Supabase-managed site content

The Services, Events, and Highlights pages read from `services_content`, `events_content`, and `highlights_content`. Add or edit rows in Supabase; open pages subscribe to Supabase Realtime and refresh every five seconds as a fallback. Run the content table, SELECT policy, image URL trigger, and Realtime publication sections in `setup.sql` to configure the tables and live updates.

To automatically attach a Storage image to the newest content row in a section, upload it to `church-images` inside the matching folder: `services/`, `events/`, or `highlights/`. The database trigger writes the image's public URL into that section's newest row. Add the content row before uploading its image.