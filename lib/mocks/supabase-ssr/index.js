import { createClient } from '@supabase/supabase-js'

/**
 * Create a Supabase browser client (mock)
 * @param {string} _url
 * @param {string} _key
 * @param {object} [_options]
 */
export function createBrowserClient(_url, _key, _options) {
  return createClient(_url, _key, _options)
}

/**
 * Create a Supabase server client (mock)
 * @param {string} _url
 * @param {string} _key
 * @param {object} [_options]
 */
export function createServerClient(_url, _key, _options) {
  return createClient(_url, _key, _options)
}