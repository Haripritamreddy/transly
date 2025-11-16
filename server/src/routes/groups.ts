import { Router, Response } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../config/supabase.js';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Validation schemas
const createGroupSchema = z.object({
  name: z.string().min(1).max(100),
  memberIds: z.array(z.string().uuid()),
});

/**
 * POST /groups
 * Create a new group
 */
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, memberIds } = createGroupSchema.parse(req.body);

    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    // Create group
    const groupId = uuidv4();
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .insert({
        id: groupId,
        name,
        created_by: userId,
      })
      .select()
      .single();

    if (groupError || !group) {
      console.error('[Groups] Create error:', groupError);
      res.status(500).json({
        error: 'Failed to create group',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    // Add creator and members to group
    const allMemberIds = [userId, ...memberIds.filter(id => id !== userId)];
    const memberInserts = allMemberIds.map(memberId => ({
      group_id: groupId,
      user_id: memberId,
    }));

    const { error: membersError } = await supabase
      .from('group_members')
      .insert(memberInserts);

    if (membersError) {
      console.error('[Groups] Add members error:', membersError);
      // Cleanup group if member addition fails
      await supabase.from('groups').delete().eq('id', groupId);
      res.status(500).json({
        error: 'Failed to add group members',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    // Fetch members with details
    const { data: members } = await supabase
      .from('users')
      .select('id, username, preferred_language')
      .in('id', allMemberIds);

    res.status(201).json({
      id: group.id,
      name: group.name,
      createdBy: group.created_by,
      createdAt: group.created_at,
      members: members || [],
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.errors,
      });
      return;
    }

    console.error('[Groups] Create error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * GET /groups
 * Get all groups for the current user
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

    // Get user's groups
    const { data: memberships, error } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', userId);

    if (error) {
      console.error('[Groups] Fetch memberships error:', error);
      res.status(500).json({
        error: 'Failed to fetch groups',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    if (!memberships || memberships.length === 0) {
      res.json([]);
      return;
    }

    const groupIds = memberships.map(m => m.group_id);

    // Get group details with member counts and last message
    const { data: groups } = await supabase
      .from('groups')
      .select(`
        id,
        name,
        created_by,
        created_at
      `)
      .in('id', groupIds);

    if (!groups) {
      res.json([]);
      return;
    }

    // Enrich with member count and last message
    const enrichedGroups = await Promise.all(
      groups.map(async (group) => {
        // Get member count
        const { count: memberCount } = await supabase
          .from('group_members')
          .select('*', { count: 'exact', head: true })
          .eq('group_id', group.id);

        // Get last message
        const { data: lastMessage } = await supabase
          .from('messages')
          .select('original_text, created_at')
          .eq('room_id', group.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .single();

        return {
          id: group.id,
          name: group.name,
          memberCount: memberCount || 0,
          lastMessage: lastMessage
            ? {
                text: lastMessage.original_text,
                timestamp: lastMessage.created_at,
              }
            : undefined,
        };
      })
    );

    res.json(enrichedGroups);
  } catch (error) {
    console.error('[Groups] Fetch error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * GET /groups/:groupId
 * Get details for a specific group
 */
router.get('/:groupId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { groupId } = req.params;
    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    // Verify user is member of group
    const { data: membership } = await supabase
      .from('group_members')
      .select()
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .single();

    if (!membership) {
      res.status(403).json({
        error: 'Not a member of this group',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    // Get group details
    const { data: group, error } = await supabase
      .from('groups')
      .select('*')
      .eq('id', groupId)
      .single();

    if (error || !group) {
      res.status(404).json({
        error: 'Group not found',
        code: 'GROUP_NOT_FOUND',
      });
      return;
    }

    // Get all members
    const { data: memberIds } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', groupId);

    const userIds = memberIds?.map(m => m.user_id) || [];

    const { data: members } = await supabase
      .from('users')
      .select('id, username, preferred_language, created_at')
      .in('id', userIds);

    res.json({
      id: group.id,
      name: group.name,
      createdBy: group.created_by,
      createdAt: group.created_at,
      members: members || [],
    });
  } catch (error) {
    console.error('[Groups] Fetch group error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

export default router;
