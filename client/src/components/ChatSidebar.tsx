import { useEffect, useState, useCallback } from 'react';
import { chatsApi } from '../api';
import { getSocket } from '../api/socket';
import { useChatStore } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';

interface ChatSidebarProps {
  onNewChat: () => void;
}

export default function ChatSidebar({ onNewChat }: ChatSidebarProps) {
  const { chats, setChats, activeChat, setActiveChat } = useChatStore();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [loading, setLoading] = useState(true);

  const loadChats = useCallback(async () => {
    try {
      const { data } = await chatsApi.getAll();
      setChats(data);

      // Join all rooms to receive notifications
      const socket = getSocket();
      data.forEach((chat) => {
        socket.emit('join_room', { roomId: chat.id, roomType: chat.type });
      });
    } catch (error) {
      console.error('Failed to load chats:', error);
    } finally {
      setLoading(false);
    }
  }, [setChats]);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));

    if (hours < 24) {
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Transly</h2>
          <p style={styles.username}>{user?.username}</p>
        </div>
        <button onClick={logout} style={styles.logoutBtn}>
          Logout
        </button>
      </div>

      <button onClick={onNewChat} style={styles.newChatBtn}>
        + New Chat
      </button>

      <div style={styles.chatList}>
        {loading ? (
          <div style={styles.loading}>Loading chats...</div>
        ) : chats.length === 0 ? (
          <div style={styles.empty}>
            <p>No chats yet</p>
            <p style={styles.emptySubtext}>Start a new conversation!</p>
          </div>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => setActiveChat(chat)}
              style={{
                ...styles.chatItem,
                ...(activeChat?.id === chat.id ? styles.chatItemActive : {}),
              }}
            >
              <div style={styles.chatInfo}>
                <div style={styles.chatHeader}>
                  <div style={styles.chatNameContainer}>
                    <h3 style={styles.chatName}>{chat.name}</h3>
                    {chat.type === 'dm' && chat.otherUser.online && (
                      <span style={styles.onlineDot}></span>
                    )}
                  </div>
                  {chat.lastMessage && (
                    <span style={styles.chatTime}>
                      {formatTime(chat.lastMessage.timestamp)}
                    </span>
                  )}
                </div>
                {chat.lastMessage && (
                  <p style={styles.chatLastMessage}>
                    {chat.type === 'group' && chat.lastMessage.senderName
                      ? `${chat.lastMessage.senderName}: `
                      : chat.type === 'dm' && !chat.lastMessage.fromMe
                      ? ''
                      : 'You: '}
                    {chat.lastMessage.text}
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: '320px',
    height: '100vh',
    background: '#ffffff',
    borderRight: '1px solid #e5e7eb',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    padding: '1.25rem 1rem',
    borderBottom: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: '#ffffff',
  },
  title: {
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: '700',
    color: '#111827',
    letterSpacing: '-0.025em',
  },
  username: {
    margin: '0.25rem 0 0 0',
    fontSize: '0.8125rem',
    color: '#6b7280',
    fontWeight: '500',
  },
  logoutBtn: {
    padding: '0.5rem 0.875rem',
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '0.8125rem',
    fontWeight: '600',
    color: '#374151',
    transition: 'all 0.2s',
  },
  newChatBtn: {
    margin: '1rem',
    padding: '0.75rem',
    background: '#3b82f6',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '0.9375rem',
    fontWeight: '600',
    transition: 'all 0.2s',
    letterSpacing: '0.01em',
  },
  chatList: {
    flex: 1,
    overflowY: 'auto',
    background: '#f9fafb',
  },
  loading: {
    padding: '2rem',
    textAlign: 'center',
    color: '#6b7280',
    fontSize: '0.875rem',
  },
  empty: {
    padding: '3rem 2rem',
    textAlign: 'center',
    color: '#6b7280',
  },
  emptySubtext: {
    fontSize: '0.875rem',
    marginTop: '0.5rem',
    color: '#9ca3af',
  },
  chatItem: {
    padding: '0.875rem 1rem',
    borderBottom: '1px solid #f3f4f6',
    cursor: 'pointer',
    transition: 'all 0.15s',
    position: 'relative',
    background: '#ffffff',
  },
  chatItemActive: {
    background: '#eff6ff',
    borderLeft: '3px solid #3b82f6',
  },
  chatInfo: {
    flex: 1,
  },
  chatHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '0.375rem',
  },
  chatNameContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    flex: 1,
    minWidth: 0,
  },
  chatName: {
    margin: 0,
    fontSize: '0.9375rem',
    fontWeight: '600',
    color: '#111827',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  chatTime: {
    fontSize: '0.75rem',
    color: '#9ca3af',
    fontWeight: '500',
    flexShrink: 0,
  },
  chatLastMessage: {
    margin: 0,
    fontSize: '0.8125rem',
    color: '#6b7280',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    lineHeight: '1.4',
  },
  onlineDot: {
    width: '8px',
    height: '8px',
    background: '#10b981',
    borderRadius: '50%',
    flexShrink: 0,
    boxShadow: '0 0 0 2px #ffffff, 0 0 4px rgba(16, 185, 129, 0.4)',
  },
};
