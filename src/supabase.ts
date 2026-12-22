import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://avkijxvwfrxjexvxzvfj.supabase.co'
const supabaseAnonKey = 'sb_publishable_K0Q9pRTUEnQpRNDSH_q4vg_mA4yb_G0'

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)
export const supabaseEndpointHost = (() => { try { return supabaseUrl ? new URL(supabaseUrl).host : '' } catch { return 'invalid-url' } })()

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
