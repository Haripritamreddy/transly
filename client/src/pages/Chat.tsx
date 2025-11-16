import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { getSocket, disconnectSocket } from '../api/socket';
import { chatsApi } from '../api';
import ChatSidebar from '../components/ChatSidebar';
import ChatRoom from '../components/ChatRoom';
import NewChatModal from '../components/NewChatModal';
import type { Message } from '../types/shared/types';

export default function Chat() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const { activeChat, updateChatLastMessage, chatExists, setChats } = useChatStore();
  const [showNewChat, setShowNewChat] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    // Initialize Socket.IO connection
    const socket = getSocket();

    // Global listener for messages in all rooms (for sidebar updates)
    socket.on('new_message', async (message: Message) => {
      // Check if this is a new chat that doesn't exist in our list
      if (!chatExists(message.roomId)) {
        console.log('[Chat] New chat detected, refreshing chat list');
        try {
          const { data } = await chatsApi.getAll();
          setChats(data);

          // Join the new room
          const newChat = data.find((c) => c.id === message.roomId);
          if (newChat) {
            socket.emit('join_room', { roomId: newChat.id, roomType: newChat.type });
          }
        } catch (error) {
          console.error('[Chat] Failed to refresh chats:', error);
        }
      }

      // Always update sidebar for messages not in the current active chat
      if (!activeChat || message.roomId !== activeChat.id) {
        updateChatLastMessage(message.roomId, {
          text: message.text,
          timestamp: message.timestamp,
          fromMe: message.senderId === user?.id,
          senderName: message.senderName
        });
      }
    });

    return () => {
      socket.off('new_message');
      disconnectSocket();
    };
  }, [isAuthenticated, navigate, user?.id]);

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div style={styles.container}>
      <ChatSidebar onNewChat={() => setShowNewChat(true)} />
      <ChatRoom />
      {showNewChat && <NewChatModal onClose={() => setShowNewChat(false)} />}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    height: '100vh',
    overflow: 'hidden',
  },
};
