import { create } from 'zustand';
import type { Chat, Message, TypingIndicator } from '../types/shared/types';

interface ChatState {
  chats: Chat[];
  activeChat: Chat | null;
  messages: Record<string, Message[]>;
  typingUsers: TypingIndicator[];

  setChats: (chats: Chat[]) => void;
  setActiveChat: (chat: Chat | null) => void;
  addMessage: (roomId: string, message: Message) => void;
  setMessages: (roomId: string, messages: Message[]) => void;
  addTyping: (typing: TypingIndicator) => void;
  removeTyping: (roomId: string, userId: string) => void;
  updateChatLastMessage: (roomId: string, message: { text: string; timestamp: string; fromMe?: boolean; senderName?: string }) => void;
  addChat: (chat: Chat) => void;
  chatExists: (roomId: string) => boolean;
}

export const useChatStore = create<ChatState>((set) => ({
  chats: [],
  activeChat: null,
  messages: {},
  typingUsers: [],

  setChats: (chats) => set({ chats }),

  setActiveChat: (chat) => set({ activeChat: chat }),

  addMessage: (roomId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [roomId]: [...(state.messages[roomId] || []), message],
      },
    })),

  setMessages: (roomId, messages) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [roomId]: messages,
      },
    })),

  addTyping: (typing) =>
    set((state) => {
      const exists = state.typingUsers.some(
        (t) => t.roomId === typing.roomId && t.userId === typing.userId
      );
      if (exists) return state;
      return { typingUsers: [...state.typingUsers, typing] };
    }),

  removeTyping: (roomId, userId) =>
    set((state) => ({
      typingUsers: state.typingUsers.filter(
        (t) => !(t.roomId === roomId && t.userId === userId)
      ),
    })),

  updateChatLastMessage: (roomId, message) =>
    set((state) => ({
      chats: state.chats.map((chat) =>
        chat.id === roomId
          ? { ...chat, lastMessage: message }
          : chat
      ),
    })),

  addChat: (chat) =>
    set((state) => {
      // Check if chat already exists
      const exists = state.chats.some((c) => c.id === chat.id);
      if (exists) return state;

      // Add new chat to the beginning of the list
      return { chats: [chat, ...state.chats] };
    }),

  chatExists: (roomId) => {
    const state = useChatStore.getState();
    return state.chats.some((chat) => chat.id === roomId);
  },
}));
