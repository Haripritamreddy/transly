import { useEffect, useState, useRef } from 'react';
import { messagesApi } from '../api';
import { getSocket } from '../api/socket';
import { useChatStore } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';
import type { Message } from '../types/shared/types';

export default function ChatRoom() {
  const { activeChat, messages, addMessage, setMessages, typingUsers, addTyping, removeTyping, updateChatLastMessage } = useChatStore();
  const user = useAuthStore((state) => state.user);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (!activeChat) return;

    loadMessages();

    const socket = getSocket();
    socket.emit('join_room', { roomId: activeChat.id, roomType: activeChat.type });

    socket.on('new_message', (message: Message) => {
      console.log('[ChatRoom] Received message:', message);
      addMessage(activeChat.id, message);

      // Update sidebar with last message
      updateChatLastMessage(activeChat.id, {
        text: message.text,
        timestamp: message.timestamp,
        fromMe: message.senderId === user?.id,
        senderName: message.senderName
      });
    });

    socket.on('user_typing', ({ roomId, userId, username }) => {
      if (userId !== user?.id) {
        addTyping({ roomId, userId, username });

        // Clear any existing timeout for this user
        const timeoutKey = `${roomId}-${userId}`;
        if ((window as any).typingTimeouts?.[timeoutKey]) {
          clearTimeout((window as any).typingTimeouts[timeoutKey]);
        }

        // Set new timeout
        if (!(window as any).typingTimeouts) {
          (window as any).typingTimeouts = {};
        }
        (window as any).typingTimeouts[timeoutKey] = setTimeout(() => {
          removeTyping(roomId, userId);
        }, 3000);
      }
    });

    return () => {
      socket.emit('leave_room', { roomId: activeChat.id });
      socket.off('new_message');
      socket.off('user_typing');
    };
  }, [activeChat?.id]);

  useEffect(() => {
    scrollToBottom();
  }, [messages[activeChat?.id || '']]);

  const loadMessages = async () => {
    if (!activeChat) return;

    setLoading(true);
    try {
      const { data } = await messagesApi.getHistory(activeChat.id);
      setMessages(activeChat.id, data.messages);
    } catch (error) {
      console.error('Failed to load messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeChat) return;

    const socket = getSocket();
    socket.emit('send_message', {
      roomId: activeChat.id,
      text: messageText,
      language: user?.preferredLanguage || 'en',
      roomType: activeChat.type,
    });

    // Update sidebar immediately with the sent message
    updateChatLastMessage(activeChat.id, {
      text: messageText,
      timestamp: new Date().toISOString(),
      fromMe: true,
      senderName: user?.username || 'You'
    });

    setMessageText('');

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    socket.emit('typing_stop', { roomId: activeChat.id });
  };

  const handleTyping = (text: string) => {
    setMessageText(text);

    if (!activeChat) return;

    const socket = getSocket();
    socket.emit('typing_start', { roomId: activeChat.id });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing_stop', { roomId: activeChat.id });
    }, 1000);
  };

  if (!activeChat) {
    return (
      <div style={styles.empty}>
        <h2 style={styles.emptyTitle}>Welcome to Transly</h2>
        <p style={styles.emptyText}>Select a chat to start messaging</p>
      </div>
    );
  }

  const currentMessages = messages[activeChat.id] || [];
  const typing = typingUsers.filter((t) => t.roomId === activeChat.id);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.chatName}>{activeChat.name}</h2>
        {activeChat.type === 'group' && (
          <span style={styles.memberCount}>{activeChat.memberCount} members</span>
        )}
        {activeChat.type === 'dm' && activeChat.otherUser.online && (
          <span style={styles.onlineStatus}>● Online</span>
        )}
      </div>

      <div style={styles.messagesContainer}>
        {loading ? (
          <div style={styles.loading}>Loading messages...</div>
        ) : currentMessages.length === 0 ? (
          <div style={styles.noMessages}>No messages yet. Start the conversation!</div>
        ) : (
          currentMessages.map((message) => {
            const isMe = message.senderId === user?.id;
            return (
              <div
                key={message.id}
                style={{
                  ...styles.messageWrapper,
                  justifyContent: isMe ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  style={{
                    ...styles.message,
                    ...(isMe ? styles.messageMe : styles.messageOther),
                  }}
                >
                  {!isMe && (
                    <div style={styles.senderName}>{message.senderName}</div>
                  )}
                  <div style={styles.messageText}>{message.text}</div>
                  {message.isTranslated && (
                    <div style={styles.translatedBadge}>Translated</div>
                  )}
                  <div style={styles.messageTime}>
                    {new Date(message.timestamp).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {typing.length > 0 && (
          <div style={styles.typingIndicator}>
            {typing.map((t) => t.username).join(', ')} {typing.length === 1 ? 'is' : 'are'} typing...
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} style={styles.inputContainer}>
        <input
          type="text"
          value={messageText}
          onChange={(e) => handleTyping(e.target.value)}
          placeholder="Type a message..."
          style={styles.input}
        />
        <button type="submit" disabled={!messageText.trim()} style={styles.sendBtn}>
          Send
        </button>
      </form>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
  },
  empty: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    background: '#f8f9fa',
  },
  emptyTitle: {
    margin: 0,
    fontSize: '2rem',
    color: '#333',
  },
  emptyText: {
    color: '#666',
    marginTop: '0.5rem',
  },
  header: {
    padding: '1rem',
    borderBottom: '1px solid #e0e0e0',
    background: 'white',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatName: {
    margin: 0,
    fontSize: '1.25rem',
    fontWeight: '500',
  },
  memberCount: {
    fontSize: '0.875rem',
    color: '#666',
  },
  onlineStatus: {
    fontSize: '0.875rem',
    color: '#4caf50',
  },
  messagesContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '1rem',
    background: '#f8f9fa',
  },
  loading: {
    textAlign: 'center',
    padding: '2rem',
    color: '#666',
  },
  noMessages: {
    textAlign: 'center',
    padding: '2rem',
    color: '#666',
  },
  messageWrapper: {
    display: 'flex',
    marginBottom: '1rem',
  },
  message: {
    maxWidth: '70%',
    padding: '0.75rem',
    borderRadius: '12px',
    wordWrap: 'break-word',
  },
  messageMe: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
  },
  messageOther: {
    background: 'white',
    color: '#333',
  },
  senderName: {
    fontSize: '0.75rem',
    fontWeight: '500',
    marginBottom: '0.25rem',
    opacity: 0.8,
  },
  messageText: {
    marginBottom: '0.25rem',
  },
  translatedBadge: {
    fontSize: '0.7rem',
    opacity: 0.7,
    fontStyle: 'italic',
    marginTop: '0.25rem',
  },
  messageTime: {
    fontSize: '0.7rem',
    opacity: 0.7,
    marginTop: '0.25rem',
  },
  typingIndicator: {
    fontSize: '0.875rem',
    color: '#666',
    fontStyle: 'italic',
    padding: '0.5rem',
  },
  inputContainer: {
    padding: '1rem',
    borderTop: '1px solid #e0e0e0',
    background: 'white',
    display: 'flex',
    gap: '0.5rem',
  },
  input: {
    flex: 1,
    padding: '0.75rem',
    border: '1px solid #ddd',
    borderRadius: '24px',
    fontSize: '1rem',
    outline: 'none',
  },
  sendBtn: {
    padding: '0.75rem 1.5rem',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '24px',
    fontSize: '1rem',
    fontWeight: '500',
    cursor: 'pointer',
  },
};
