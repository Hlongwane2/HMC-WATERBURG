function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
    },
  })
}

function isPublicSupabaseKey(key) {
  if (key.startsWith('sb_publishable_')) return true

  const payloadPart = key.split('.')[1]
  if (!payloadPart) return false

  try {
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    return JSON.parse(atob(paddedBase64)).role === 'anon'
  } catch {
    return false
  }
}

export async function onRequestGet({ env }) {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : ''
  const anonKey = typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : ''

  if (!url || !anonKey) {
    return jsonResponse({
      error: 'Supabase variables are missing from the Pages Function environment.',
      missingUrl: !url,
      missingAnonKey: !anonKey,
    }, 503)
  }

  if (!isPublicSupabaseKey(anonKey)) {
    return jsonResponse({ error: 'The configured key is not a public Supabase anon/publishable key.' }, 503)
  }

  try {
    if (new URL(url).protocol !== 'https:') {
      return jsonResponse({ error: 'Supabase URL must use HTTPS.' }, 503)
    }
  } catch {
    return jsonResponse({ error: 'Supabase URL is invalid.' }, 503)
  }

  return jsonResponse({ url, anonKey })
}
