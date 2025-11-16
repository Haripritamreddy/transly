import { LingoDotDevEngine } from 'lingo.dev/sdk';
import { supabase } from '../config/supabase.js';
import { getCachedTranslation, setCachedTranslation } from '../config/redis.js';
import dotenv from 'dotenv';

dotenv.config();

// Initialize lingo.dev engine
const lingoDotDev = new LingoDotDevEngine({
  apiKey: process.env.LINGODOTDEV_API_KEY,
});

// In-memory LRU cache (Layer 1)
class LRUCache<T> {
  private cache: Map<string, { value: T; timestamp: number }>;
  private maxSize: number;
  private ttl: number;

  constructor(maxSize: number = 1000, ttlMs: number = 3600000) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.ttl = ttlMs;
  }

  get(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;

    // Check if expired
    if (Date.now() - item.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }

    // Move to end (LRU)
    this.cache.delete(key);
    this.cache.set(key, item);
    return item.value;
  }

  set(key: string, value: T): void {
    // Remove oldest if at capacity
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }

    this.cache.set(key, { value, timestamp: Date.now() });
  }

  clear(): void {
    this.cache.clear();
  }
}

// In-memory cache instance
const memoryCache = new LRUCache<string>(10000, 3600000); // 10k items, 1 hour TTL

/**
 * Translate text with 3-layer caching:
 * Layer 1: In-memory LRU cache (fastest, 10k items, 1 hour TTL)
 * Layer 2: Redis cache (fast, distributed, 7 day TTL)
 * Layer 3: PostgreSQL (permanent storage)
 */
export async function translateText(
  messageId: string,
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string> {
  // If source and target are the same, return original
  if (sourceLang === targetLang) {
    return text;
  }

  const cacheKey = `${messageId}:${sourceLang}:${targetLang}`;

  // Layer 1: Check in-memory cache
  const memCached = memoryCache.get(cacheKey);
  if (memCached) {
    console.log(`[Translation] Memory cache hit for ${cacheKey}`);
    return memCached;
  }

  // Layer 2: Check Redis cache
  const redisCached = await getCachedTranslation(messageId, targetLang);
  if (redisCached) {
    console.log(`[Translation] Redis cache hit for ${cacheKey}`);
    memoryCache.set(cacheKey, redisCached); // Populate memory cache
    return redisCached;
  }

  // Layer 3: Check PostgreSQL
  const { data: dbCached } = await supabase
    .from('translation_cache')
    .select('translated_text')
    .eq('message_id', messageId)
    .eq('target_language', targetLang)
    .single();

  if (dbCached) {
    console.log(`[Translation] Database cache hit for ${cacheKey}`);
    const translation = dbCached.translated_text;

    // Backfill caches
    memoryCache.set(cacheKey, translation);
    await setCachedTranslation(messageId, targetLang, translation);

    return translation;
  }

  // Cache miss - call lingo.dev API
  console.log(`[Translation] Cache miss, calling lingo.dev API for ${cacheKey}`);

  try {
    const result = await lingoDotDev.localizeText(text, {
      sourceLocale: sourceLang,
      targetLocale: targetLang,
    });

    const translation = typeof result === 'string' ? result : result.text || text;

    // Store in all 3 cache layers
    memoryCache.set(cacheKey, translation);
    await setCachedTranslation(messageId, targetLang, translation, 604800); // 7 days

    // Store in PostgreSQL (permanent)
    await supabase.from('translation_cache').insert({
      message_id: messageId,
      target_language: targetLang,
      translated_text: translation,
    });

    return translation;
  } catch (error) {
    console.error('[Translation] Error calling lingo.dev API:', error);
    // Return original text on error
    return text;
  }
}

/**
 * Batch translate to multiple languages at once
 * Used for group chats to translate a message for all members
 */
export async function batchTranslateText(
  messageId: string,
  text: string,
  sourceLang: string,
  targetLangs: string[]
): Promise<Record<string, string>> {
  const results: Record<string, string> = {};

  // Filter out source language and duplicates
  const uniqueTargets = [...new Set(targetLangs)].filter(lang => lang !== sourceLang);

  if (uniqueTargets.length === 0) {
    results[sourceLang] = text;
    return results;
  }

  // Check which translations we already have cached
  const uncachedLangs: string[] = [];

  for (const targetLang of uniqueTargets) {
    const cached = await translateText(messageId, text, sourceLang, targetLang);
    results[targetLang] = cached;

    // Check if it was from cache or API call
    const cacheKey = `${messageId}:${sourceLang}:${targetLang}`;
    if (!memoryCache.get(cacheKey) && cached === text) {
      // This was a fallback (API failed), add to uncached
      uncachedLangs.push(targetLang);
    }
  }

  // If we have uncached languages, try batch API
  if (uncachedLangs.length > 0) {
    try {
      console.log(`[Translation] Batch translating to ${uncachedLangs.length} languages`);

      const batchResults = await lingoDotDev.batchLocalizeText(text, {
        sourceLocale: sourceLang,
        targetLocales: uncachedLangs,
      });

      // Store batch results in all caches
      for (let i = 0; i < uncachedLangs.length; i++) {
        const targetLang = uncachedLangs[i];
        const translation = batchResults[i] || text;

        results[targetLang] = translation;

        const cacheKey = `${messageId}:${sourceLang}:${targetLang}`;
        memoryCache.set(cacheKey, translation);
        await setCachedTranslation(messageId, targetLang, translation, 604800);

        await supabase.from('translation_cache').upsert({
          message_id: messageId,
          target_language: targetLang,
          translated_text: translation,
        });
      }
    } catch (error) {
      console.error('[Translation] Batch translation error:', error);
      // Results already have fallback values
    }
  }

  // Always include original language
  results[sourceLang] = text;

  return results;
}

/**
 * Get unique languages needed for a group
 */
export async function getGroupLanguages(groupId: string): Promise<string[]> {
  const { data: members } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId);

  if (!members || members.length === 0) return [];

  const userIds = members.map(m => m.user_id);

  const { data: users } = await supabase
    .from('users')
    .select('preferred_language')
    .in('id', userIds);

  if (!users) return [];

  return [...new Set(users.map(u => u.preferred_language))];
}

/**
 * Clear translation caches (useful for testing or maintenance)
 */
export function clearTranslationCache(): void {
  memoryCache.clear();
  console.log('[Translation] Memory cache cleared');
}
