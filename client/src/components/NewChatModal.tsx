import { useState, useEffect } from 'react';
import { usersApi, chatsApi, groupsApi } from '../api';
import { getSocket } from '../api/socket';
import { useChatStore } from '../store/chatStore';
import type { User } from '../types/shared/types';

interface NewChatModalProps {
  onClose: () => void;
}

export default function NewChatModal({ onClose }: NewChatModalProps) {
  const [tab, setTab] = useState<'dm' | 'group'>('dm');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [groupName, setGroupName] = useState('');
  const [loading, setLoading] = useState(false);
  const { setActiveChat, setChats } = useChatStore();

  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      searchUsers();
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const searchUsers = async () => {
    try {
      const { data } = await usersApi.search(searchQuery);
      setSearchResults(data);
    } catch (error) {
      console.error('Search failed:', error);
    }
  };

  const handleStartDM = async (user: User) => {
    setLoading(true);
    try {
      const { data } = await chatsApi.startDM(user.id);
      setActiveChat(data);

      // Refresh chats list
      const { data: chatsData } = await chatsApi.getAll();
      setChats(chatsData);

      // Join the new DM room
      const socket = getSocket();
      socket.emit('join_room', { roomId: data.id, roomType: data.type });

      onClose();
    } catch (error) {
      console.error('Failed to start DM:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selectedUsers.length === 0) return;

    setLoading(true);
    try {
      const { data } = await groupsApi.create({
        name: groupName,
        memberIds: selectedUsers.map((u) => u.id),
      });

      // Refresh chats list
      const { data: chatsData } = await chatsApi.getAll();
      setChats(chatsData);

      // Set the new group as active
      const newChat = chatsData.find((c) => c.id === data.id);
      if (newChat) {
        setActiveChat(newChat);

        // Join the new group room
        const socket = getSocket();
        socket.emit('join_room', { roomId: newChat.id, roomType: newChat.type });
      }

      onClose();
    } catch (error) {
      console.error('Failed to create group:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleUserSelection = (user: User) => {
    if (selectedUsers.find((u) => u.id === user.id)) {
      setSelectedUsers(selectedUsers.filter((u) => u.id !== user.id));
    } else {
      setSelectedUsers([...selectedUsers, user]);
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>New Chat</h2>
          <button onClick={onClose} style={styles.closeBtn}>
            ✕
          </button>
        </div>

        <div style={styles.tabs}>
          <button
            onClick={() => setTab('dm')}
            style={{
              ...styles.tab,
              ...(tab === 'dm' ? styles.tabActive : {}),
            }}
          >
            Direct Message
          </button>
          <button
            onClick={() => setTab('group')}
            style={{
              ...styles.tab,
              ...(tab === 'group' ? styles.tabActive : {}),
            }}
          >
            Group Chat
          </button>
        </div>

        {tab === 'group' && (
          <div style={styles.inputGroup}>
            <label style={styles.label}>Group Name</label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Enter group name"
              style={styles.input}
            />
          </div>
        )}

        <div style={styles.inputGroup}>
          <label style={styles.label}>
            {tab === 'dm' ? 'Search Users' : 'Add Members'}
          </label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type username or email..."
            style={styles.input}
          />
        </div>

        {tab === 'group' && selectedUsers.length > 0 && (
          <div style={styles.selectedUsers}>
            {selectedUsers.map((user) => (
              <div key={user.id} style={styles.selectedUser}>
                {user.username}
                <button
                  onClick={() => toggleUserSelection(user)}
                  style={styles.removeBtn}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={styles.userList}>
          {searchResults.length === 0 && searchQuery.length >= 2 && (
            <div style={styles.noResults}>No users found</div>
          )}
          {searchResults.map((user) => (
            <div
              key={user.id}
              onClick={() =>
                tab === 'dm' ? handleStartDM(user) : toggleUserSelection(user)
              }
              style={{
                ...styles.userItem,
                ...(selectedUsers.find((u) => u.id === user.id)
                  ? styles.userItemSelected
                  : {}),
              }}
            >
              <div>
                <div style={styles.userName}>{user.username}</div>
                <div style={styles.userEmail}>{user.email}</div>
              </div>
              <div style={styles.userLang}>{user.preferredLanguage.toUpperCase()}</div>
            </div>
          ))}
        </div>

        {tab === 'group' && (
          <button
            onClick={handleCreateGroup}
            disabled={!groupName.trim() || selectedUsers.length === 0 || loading}
            style={styles.createBtn}
          >
            {loading ? 'Creating...' : 'Create Group'}
          </button>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.4)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    backdropFilter: 'blur(4px)',
  },
  modal: {
    background: 'white',
    borderRadius: '16px',
    width: '90%',
    maxWidth: '520px',
    maxHeight: '80vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
  },
  header: {
    padding: '1.25rem 1.5rem',
    borderBottom: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    margin: 0,
    fontSize: '1.25rem',
    fontWeight: '700',
    color: '#111827',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: '1.5rem',
    cursor: 'pointer',
    color: '#9ca3af',
    transition: 'color 0.2s',
    padding: '0.25rem',
  },
  tabs: {
    display: 'flex',
    borderBottom: '1px solid #e5e7eb',
    background: '#f9fafb',
  },
  tab: {
    flex: 1,
    padding: '0.875rem',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: '0.9375rem',
    color: '#6b7280',
    fontWeight: '600',
    transition: 'all 0.2s',
  },
  tabActive: {
    color: '#3b82f6',
    borderBottom: '2px solid #3b82f6',
    background: '#ffffff',
  },
  inputGroup: {
    padding: '1.25rem 1.5rem',
    borderBottom: '1px solid #f3f4f6',
  },
  label: {
    display: 'block',
    marginBottom: '0.5rem',
    fontSize: '0.875rem',
    fontWeight: '600',
    color: '#374151',
  },
  input: {
    width: '100%',
    padding: '0.75rem 1rem',
    border: '1.5px solid #e5e7eb',
    borderRadius: '8px',
    fontSize: '0.9375rem',
    outline: 'none',
    transition: 'all 0.2s',
    backgroundColor: '#ffffff',
  },
  selectedUsers: {
    padding: '1rem 1.5rem',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
    borderBottom: '1px solid #f3f4f6',
    background: '#f9fafb',
  },
  selectedUser: {
    background: '#eff6ff',
    padding: '0.5rem 0.75rem',
    borderRadius: '8px',
    fontSize: '0.8125rem',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    border: '1px solid #dbeafe',
    fontWeight: '600',
    color: '#1e40af',
  },
  removeBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#3b82f6',
    fontSize: '1rem',
    padding: '0',
    display: 'flex',
    alignItems: 'center',
  },
  userList: {
    flex: 1,
    overflowY: 'auto',
    padding: '0.75rem',
  },
  noResults: {
    textAlign: 'center',
    color: '#6b7280',
    padding: '2rem',
    fontSize: '0.875rem',
  },
  userItem: {
    padding: '0.875rem',
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '0.5rem',
    transition: 'all 0.15s',
    border: '1px solid transparent',
  },
  userItemSelected: {
    background: '#eff6ff',
    border: '1px solid #3b82f6',
  },
  userName: {
    fontWeight: '600',
    marginBottom: '0.25rem',
    color: '#111827',
    fontSize: '0.9375rem',
  },
  userEmail: {
    fontSize: '0.8125rem',
    color: '#6b7280',
  },
  userLang: {
    fontSize: '0.75rem',
    background: '#f3f4f6',
    padding: '0.375rem 0.625rem',
    borderRadius: '6px',
    fontWeight: '600',
    color: '#374151',
  },
  createBtn: {
    margin: '1rem 1.5rem',
    padding: '0.875rem',
    background: '#3b82f6',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.9375rem',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
    letterSpacing: '0.01em',
  },
};
