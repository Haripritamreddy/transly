/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState, useRef } from 'react';
import { messagesApi } from '../api';
import { getSocket } from '../api/socket';
import { useChatStore } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';
import SettingsModal from './SettingsModal';
import type { Message } from '../types/shared/types';

export default function ChatRoom() {
  const { activeChat, messages, addMessage, setMessages, typingUsers, addTyping, removeTyping, updateChatLastMessage } = useChatStore();
  const user = useAuthStore((state) => state.user);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeChat || !user) return;

    const socket = getSocket();
    let textToSend = messageText;

    // If user's preferred language is not English, translate the message first
    if (user.preferredLanguage !== 'en') {
      try {
        const { data } = await messagesApi.translate(messageText, user.preferredLanguage);
        textToSend = data.translatedText;
      } catch (error) {
        console.error('[ChatRoom] Translation failed, sending original text:', error);
        // If translation fails, send original text
      }
    }

    socket.emit('send_message', {
      roomId: activeChat.id,
      text: textToSend,
      roomType: activeChat.type,
    });

    // Update sidebar immediately with the sent message
    updateChatLastMessage(activeChat.id, {
      text: textToSend,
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
        <div>
          <h2 style={styles.chatName}>{activeChat.name}</h2>
          {activeChat.type === 'group' && (
            <span style={styles.memberCount}>{activeChat.memberCount} members</span>
          )}
          {activeChat.type === 'dm' && activeChat.otherUser.online && (
            <span style={styles.onlineStatus}>● Online</span>
          )}
        </div>
        <button onClick={() => setShowSettings(true)} style={styles.settingsBtn} title="Settings">
          ⚙️
        </button>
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

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    background: '#ffffff',
  },
  empty: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    background: '#f9fafb',
  },
  emptyTitle: {
    margin: 0,
    fontSize: '1.875rem',
    color: '#111827',
    fontWeight: '700',
  },
  emptyText: {
    color: '#6b7280',
    marginTop: '0.5rem',
    fontSize: '0.9375rem',
  },
  header: {
    padding: '1.25rem 1.5rem',
    borderBottom: '1px solid #e5e7eb',
    background: '#ffffff',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatName: {
    margin: 0,
    fontSize: '1.125rem',
    fontWeight: '600',
    color: '#111827',
  },
  settingsBtn: {
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    padding: '0.5rem 0.75rem',
    cursor: 'pointer',
    fontSize: '1.25rem',
    transition: 'all 0.2s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberCount: {
    fontSize: '0.8125rem',
    color: '#6b7280',
    fontWeight: '500',
  },
  onlineStatus: {
    fontSize: '0.8125rem',
    color: '#10b981',
    fontWeight: '600',
  },
  messagesContainer: {
    flex: 1,
    overflowY: 'auto',
    padding: '1.5rem',
    background: '#f9fafb',
  },
  loading: {
    textAlign: 'center',
    padding: '2rem',
    color: '#6b7280',
    fontSize: '0.875rem',
  },
  noMessages: {
    textAlign: 'center',
    padding: '2rem',
    color: '#6b7280',
    fontSize: '0.875rem',
  },
  messageWrapper: {
    display: 'flex',
    marginBottom: '0.75rem',
  },
  message: {
    maxWidth: '65%',
    padding: '0.75rem 1rem',
    borderRadius: '12px',
    wordWrap: 'break-word',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
  },
  messageMe: {
    background: '#3b82f6',
    color: 'white',
  },
  messageOther: {
    background: '#ffffff',
    color: '#111827',
    border: '1px solid #e5e7eb',
  },
  senderName: {
    fontSize: '0.75rem',
    fontWeight: '600',
    marginBottom: '0.375rem',
    opacity: 0.9,
  },
  messageText: {
    marginBottom: '0.25rem',
    fontSize: '0.9375rem',
    lineHeight: '1.5',
  },
  translatedBadge: {
    fontSize: '0.6875rem',
    opacity: 0.75,
    fontStyle: 'italic',
    marginTop: '0.25rem',
  },
  messageTime: {
    fontSize: '0.6875rem',
    opacity: 0.75,
    marginTop: '0.25rem',
  },
  typingIndicator: {
    fontSize: '0.8125rem',
    color: '#6b7280',
    fontStyle: 'italic',
    padding: '0.5rem 0.75rem',
  },
  inputContainer: {
    padding: '1rem 1.5rem',
    borderTop: '1px solid #e5e7eb',
    background: '#ffffff',
    display: 'flex',
    gap: '0.75rem',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    padding: '0.75rem 1rem',
    border: '1.5px solid #e5e7eb',
    borderRadius: '12px',
    fontSize: '0.9375rem',
    outline: 'none',
    transition: 'all 0.2s',
    backgroundColor: '#f9fafb',
  },
  sendBtn: {
    padding: '0.75rem 1.5rem',
    background: '#3b82f6',
    color: 'white',
    border: 'none',
    borderRadius: '12px',
    fontSize: '0.9375rem',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
    letterSpacing: '0.01em',
  },
};
