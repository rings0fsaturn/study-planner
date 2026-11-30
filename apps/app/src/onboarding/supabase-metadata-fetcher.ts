import type { SupabaseClient } from '@supabase/supabase-js'
import type { MetadataFetcher, MetadataResult } from './metadata-fetcher'

export class SupabaseMetadataFetcher implements MetadataFetcher {
  constructor(private readonly supabase: SupabaseClient) {}

  async fetchMetadata(url: string): Promise<MetadataResult> {
    try {
      const response = await this.supabase.functions.invoke<MetadataResult>('materials-metadata', {
        body: { url },
      })
      if (response.error) {
        // The SDK types the failure branch's error as any; narrow it structurally.
        const failure: unknown = response.error
        const message =
          typeof failure === 'object' &&
          failure !== null &&
          'message' in failure &&
          typeof failure.message === 'string'
            ? failure.message
            : 'Metadata fetch failed'
        return { type: 'error', message }
      }
      return response.data ?? { type: 'error', message: 'Metadata fetch failed' }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Metadata fetch failed'
      const isCorsOrNetwork =
        message.includes('Failed to fetch') || message.includes('NetworkError')
      return {
        type: 'error',
        message: isCorsOrNetwork
          ? 'Could not reach the metadata service. The edge function may not be deployed.'
          : message,
      }
    }
  }
}
