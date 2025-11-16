import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error('Missing Redis configuration. Please set REDIS_URL in .env');
}

// Create Redis client
export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redis.on('connect', () => {
  console.log('✅ Redis connected');
});

redis.on('error', (err) => {
  console.error('❌ Redis connection error:', err);
});

// Redis helper functions for chat operations

export const RedisKeys = {
  // Translation cache: trans:{messageId}:{targetLang}
  translationCache: (messageId: string, targetLang: string) =>
    `trans:${messageId}:${targetLang}`,

  // User presence: presence:{roomId}
  presence: (roomId: string) => `presence:${roomId}`,

  // Typing indicator: typing:{roomId}:{userId}
  typing: (roomId: string, userId: string) => `typing:${roomId}:${userId}`,

  // Recent messages cache: messages:{roomId}
  messages: (roomId: string) => `messages:${roomId}`,

  // User language preference: user:{userId}:lang
  userLanguage: (userId: string) => `user:${userId}:lang`,

  // Online users set
  onlineUsers: () => 'online:users',
};

// Translation cache operations
export async function getCachedTranslation(
  messageId: string,
  targetLang: string
): Promise<string | null> {
  const key = RedisKeys.translationCache(messageId, targetLang);
  return await redis.get(key);
}

export async function setCachedTranslation(
  messageId: string,
  targetLang: string,
  translation: string,
  ttlSeconds: number = 604800 // 7 days default
): Promise<void> {
  const key = RedisKeys.translationCache(messageId, targetLang);
  await redis.setex(key, ttlSeconds, translation);
}

// Presence operations
export async function addUserToRoom(roomId: string, userId: string): Promise<void> {
  const key = RedisKeys.presence(roomId);
  await redis.zadd(key, Date.now(), userId);
}

export async function removeUserFromRoom(roomId: string, userId: string): Promise<void> {
  const key = RedisKeys.presence(roomId);
  await redis.zrem(key, userId);
}

export async function getRoomUsers(roomId: string): Promise<string[]> {
  const key = RedisKeys.presence(roomId);
  return await redis.zrange(key, 0, -1);
}

// Typing indicator operations
export async function setTypingIndicator(
  roomId: string,
  userId: string,
  ttlSeconds: number = 3
): Promise<void> {
  const key = RedisKeys.typing(roomId, userId);
  await redis.setex(key, ttlSeconds, '1');
}

export async function removeTypingIndicator(roomId: string, userId: string): Promise<void> {
  const key = RedisKeys.typing(roomId, userId);
  await redis.del(key);
}

// Online users operations
export async function setUserOnline(userId: string): Promise<void> {
  await redis.sadd(RedisKeys.onlineUsers(), userId);
}

export async function setUserOffline(userId: string): Promise<void> {
  await redis.srem(RedisKeys.onlineUsers(), userId);
}

export async function isUserOnline(userId: string): Promise<boolean> {
  return (await redis.sismember(RedisKeys.onlineUsers(), userId)) === 1;
}

export async function getOnlineUsers(): Promise<string[]> {
  return await redis.smembers(RedisKeys.onlineUsers());
}
