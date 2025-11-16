import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase configuration. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Database helper types
export interface DbUser {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  preferred_language: string;
  created_at: string;
  updated_at: string;
}

export interface DbMessage {
  id: string;
  room_id: string;
  sender_id: string;
  original_text: string;
  original_language: string;
  created_at: string;
}

export interface DbGroup {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface DbGroupMember {
  group_id: string;
  user_id: string;
  joined_at: string;
}

export interface DbTranslationCache {
  id: string;
  message_id: string;
  target_language: string;
  translated_text: string;
  created_at: string;
}
