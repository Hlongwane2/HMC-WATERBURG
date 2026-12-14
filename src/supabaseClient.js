import { createClient } from '@supabase/supabase-js'

export let supabase = null
export let isSupabaseConfigured = false

function configureSupabase(url, anonKey) {
  const supabaseUrl = typeof url === 'string' ? url.trim() : ''
  const supabaseAnonKey = typeof anonKey === 'string' ? anonKey.trim() : ''

  if (!supabaseUrl || !supabaseAnonKey) return false

  try {
    supabase = createClient(supabaseUrl, supabaseAnonKey)
    isSupabaseConfigured = true
    return true
  } catch {
    console.error('Supabase configuration is invalid. Check the URL and public anon key.')
    return false
  }
}

export async function initializeSupabase() {
  if (configureSupabase(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)) return

  if (!import.meta.env.PROD) {
    console.warn('Supabase settings are missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your local .env file.')
    return
  }

  let response
  try {
    response = await fetch('/api/supabase-config', {
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    console.error('Unable to load Supabase settings for this deployment.', error)
    return
  }

  if (!response.ok) {
    console.warn(`Supabase settings are unavailable for this deployment (HTTP ${response.status}).`)
    return
  }

  let config
  try {
    config = await response.json()
  } catch (error) {
    console.error('The Supabase settings endpoint returned invalid JSON.', error)
    return
  }

  if (!config || typeof config !== 'object' || !configureSupabase(config.url, config.anonKey)) {
    console.warn('Supabase settings are missing or invalid for this deployment.')
  }
}
