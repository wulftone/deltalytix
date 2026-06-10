import type { SupabaseClient } from '@supabase/supabase-js'

export function createBrowserClient(url: string, key: string, options?: object): SupabaseClient
export function createServerClient(url: string, key: string, options?: {
  cookies: {
    getAll(): any[]
    setAll(cookiesToSet: any[]): void
  }
}): SupabaseClient
