import type { SupabaseClient } from '@supabase/supabase-js'
import { logger } from '../lib/logger'
import type { MetadataFetcher, MetadataResult } from './metadata-fetcher'

export class DevMetadataFetcher implements MetadataFetcher {
  constructor(private readonly supabase: SupabaseClient) {}

  async fetchMetadata(url: string): Promise<MetadataResult> {
    try {
      const {
        data: { session },
      } = await this.supabase.auth.getSession()
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`
      }

      const resp = await fetch('/supabase-fn/materials-metadata', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url }),
      })
      if (!resp.ok) {
        const body: unknown = await resp.json().catch(() => null)
        const message =
          typeof body === 'object' &&
          body !== null &&
          'message' in body &&
          typeof body.message === 'string'
            ? body.message
            : `Edge function returned ${resp.status}`
        return {
          type: 'error',
          message,
        }
      }
      return (await resp.json()) as MetadataResult
    } catch (err) {
      logger.warn('[DevMetadataFetcher] Fetch failed, edge function may not be deployed:', err)
      return {
        type: 'error',
        message:
          'Metadata fetch unavailable in dev mode. Deploy the edge function or use `supabase functions serve`.',
      }
    }
  }
}
