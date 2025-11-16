import { Router, Response } from 'express';
import { z } from 'zod';
import { supabase } from '../config/supabase.js';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';
import { translateText } from '../services/translation.js';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Validation schema for translate endpoint
const translateSchema = z.object({
  text: z.string().min(1).max(5000),
  targetLanguage: z.string().min(2).max(10),
});

/**
 * POST /messages/translate
 * Translate text to target language (for user input translation)
 */
router.post('/translate', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { text, targetLanguage } = translateSchema.parse(req.body);

    // Assume source is English (or auto-detect in future)
    // Use a temporary message ID for translation
    const tempMessageId = `temp-${Date.now()}`;

    const translatedText = await translateText(
      tempMessageId,
      text,
      'en', // Assume English source for now
      targetLanguage
    );

    res.json({
      translatedText,
      sourceText: text,
      targetLanguage
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.issues,
      });
      return;
    }

    console.error('[Messages] Translate error:', error);
    res.status(500).json({
      error: 'Translation failed',
      code: 'TRANSLATION_FAILED',
    });
  }
});

/**
 * GET /messages/:roomId?limit=50&offset=0
 * Get message history for a room (translated to user's language)
 */
router.get('/:roomId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { roomId } = req.params;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const offset = parseInt(req.query.offset as string) || 0;

    const userId = req.user?.userId;
    const userLang = req.user?.preferredLanguage || 'en';

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    // TODO: Add authorization check - verify user is member of room/group

    // Fetch messages
    const { data: messages, error, count } = await supabase
      .from('messages')
      .select('*, users!messages_sender_id_fkey(username)', { count: 'exact' })
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[Messages] Fetch error:', error);
      res.status(500).json({
        error: 'Failed to fetch messages',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    // Translate messages to user's language
    const translatedMessages = await Promise.all(
      messages.map(async (msg: any) => {
        const text = await translateText(
          msg.id,
          msg.original_text,
          msg.original_language,
          userLang
        );

        return {
          id: msg.id,
          roomId: msg.room_id,
          senderId: msg.sender_id,
          senderName: msg.users?.username || 'Unknown',
          text,
          originalText: msg.original_text,
          originalLanguage: msg.original_language,
          timestamp: msg.created_at,
          isTranslated: msg.original_language !== userLang,
        };
      })
    );

    res.json({
      messages: translatedMessages.reverse(), // Return in chronological order
      hasMore: (count || 0) > offset + limit,
      total: count || 0,
    });
  } catch (error) {
    console.error('[Messages] Fetch error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

export default router;
