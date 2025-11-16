// ============================================
// SHARED CONSTANTS
// Share this file with your frontend team
// ============================================

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', name: 'French', flag: '🇫🇷' },
  { code: 'de', name: 'German', flag: '🇩🇪' },
  { code: 'zh', name: 'Chinese', flag: '🇨🇳' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
  { code: 'hi', name: 'Hindi', flag: '🇮🇳' },
  { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
  { code: 'pt', name: 'Portuguese', flag: '🇵🇹' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺' },
  { code: 'it', name: 'Italian', flag: '🇮🇹' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷' },
] as const;

export type LanguageCode = typeof SUPPORTED_LANGUAGES[number]['code'];

export const ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  GROUP_NOT_FOUND: 'GROUP_NOT_FOUND',
  INVALID_INPUT: 'INVALID_INPUT',
  TRANSLATION_FAILED: 'TRANSLATION_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export const MESSAGE_LIMITS = {
  MAX_MESSAGE_LENGTH: 5000,
  MAX_GROUP_NAME_LENGTH: 100,
  MAX_USERNAME_LENGTH: 50,
  MESSAGE_HISTORY_DEFAULT_LIMIT: 50,
  MESSAGE_HISTORY_MAX_LIMIT: 200,
} as const;
