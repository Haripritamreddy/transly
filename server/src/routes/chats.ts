import { Router, Response } from 'express';
import { supabase } from '../config/supabase.js';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';
import { isUserOnline } from '../config/redis.js';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

/**
 * GET /chats
 * Get all recent chats (groups + DMs) for the sidebar
 */
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    // Get all groups user is a member of
    const { data: groupMemberships } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', userId);

    const groupIds = groupMemberships?.map(m => m.group_id) || [];

    // Get group details with last message
    let groupChats: any[] = [];
    if (groupIds.length > 0) {
      const { data: groups } = await supabase
        .from('groups')
        .select('id, name, created_at')
        .in('id', groupIds);

      if (groups) {
        groupChats = await Promise.all(
          groups.map(async (group) => {
            // Get member count
            const { count: memberCount } = await supabase
              .from('group_members')
              .select('*', { count: 'exact', head: true })
              .eq('group_id', group.id);

            // Get last message
            const { data: lastMessage } = await supabase
              .from('messages')
              .select('original_text, created_at, sender_id, users!messages_sender_id_fkey(username)')
              .eq('room_id', group.id)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();

            return {
              type: 'group',
              id: group.id,
              name: group.name,
              memberCount: memberCount || 0,
              lastMessage: lastMessage ? {
                text: lastMessage.original_text,
                timestamp: lastMessage.created_at,
                senderName: (lastMessage.users as any)?.username || 'Unknown'
              } : null,
              createdAt: group.created_at,
            };
          })
        );
      }
    }

    // Get all DM conversations (rooms where user has sent or received messages)
    const { data: dmMessages } = await supabase
      .from('messages')
      .select('room_id')
      .or(`sender_id.eq.${userId},room_id.like.%${userId}%`)
      .not('room_id', 'in', `(${groupIds.join(',') || 'null'})`)
      .order('created_at', { ascending: false });

    // Extract unique DM room IDs
    const dmRoomIds = [...new Set(dmMessages?.map(m => m.room_id).filter(rid => rid.includes(':')) || [])];

    // Get DM chat details
    const dmChats = await Promise.all(
      dmRoomIds.map(async (roomId) => {
        // Extract other user ID from room ID (format: userId1:userId2)
        const userIds = roomId.split(':');
        const otherUserId = userIds.find(id => id !== userId);

        if (!otherUserId) return null;

        // Get other user's details
        const { data: otherUser } = await supabase
          .from('users')
          .select('id, username, preferred_language')
          .eq('id', otherUserId)
          .single();

        if (!otherUser) return null;

        // Get last message
        const { data: lastMessage } = await supabase
          .from('messages')
          .select('original_text, created_at, sender_id')
          .eq('room_id', roomId)
          .order('created_at', { ascending: false })
          .limit(1)
          .single();

        // Check if other user is online
        const online = await isUserOnline(otherUserId);

        return {
          type: 'dm',
          id: roomId,
          name: otherUser.username,
          otherUser: {
            id: otherUser.id,
            username: otherUser.username,
            preferredLanguage: otherUser.preferred_language,
            online,
          },
          lastMessage: lastMessage ? {
            text: lastMessage.original_text,
            timestamp: lastMessage.created_at,
            fromMe: lastMessage.sender_id === userId,
          } : null,
        };
      })
    );

    // Filter out nulls and combine chats
    const allChats = [
      ...groupChats,
      ...dmChats.filter(chat => chat !== null),
    ];

    // Sort by last message timestamp (most recent first)
    allChats.sort((a, b) => {
      const aTime = a.lastMessage?.timestamp || a.createdAt || '';
      const bTime = b.lastMessage?.timestamp || b.createdAt || '';
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

    res.json(allChats);
  } catch (error) {
    console.error('[Chats] Fetch error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * POST /chats/dm
 * Start a DM conversation with a user
 */
router.post('/dm', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { otherUserId } = req.body;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    if (!otherUserId) {
      res.status(400).json({
        error: 'otherUserId is required',
        code: 'INVALID_INPUT',
      });
      return;
    }

    // Verify other user exists
    const { data: otherUser } = await supabase
      .from('users')
      .select('id, username, preferred_language')
      .eq('id', otherUserId)
      .single();

    if (!otherUser) {
      res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Create consistent room ID (sorted user IDs)
    const roomId = [userId, otherUserId].sort().join(':');

    // Check if other user is online
    const online = await isUserOnline(otherUserId);

    res.json({
      type: 'dm',
      id: roomId,
      name: otherUser.username,
      otherUser: {
        id: otherUser.id,
        username: otherUser.username,
        preferredLanguage: otherUser.preferred_language,
        online,
      },
    });
  } catch (error) {
    console.error('[Chats] Start DM error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

export default router;
