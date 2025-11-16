import { useState } from 'react';
import { usersApi } from '../api';
import { useAuthStore } from '../store/authStore';
import { SUPPORTED_LANGUAGES } from '../types/shared/constants';

interface SettingsModalProps {
  onClose: () => void;
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
  const user = useAuthStore((state) => state.user);
  const setAuth = useAuthStore((state) => state.setAuth);
  const token = useAuthStore((state) => state.token);
  const refreshToken = useAuthStore((state) => state.refreshToken);

  const [selectedLanguage, setSelectedLanguage] = useState(user?.preferredLanguage || 'en');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSave = async () => {
    if (!user || !token || !refreshToken) return;

    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      await usersApi.updateLanguage(selectedLanguage);

      // Update user in store
      const updatedUser = { ...user, preferredLanguage: selectedLanguage };
      setAuth(updatedUser, token, refreshToken);

      setSuccess(true);

      // Close modal after 1 second
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to update language';
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>Settings</h2>
          <button onClick={onClose} style={styles.closeBtn}>
            ✕
          </button>
        </div>

        <div style={styles.content}>
          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>Preferred Language</h3>
            <p style={styles.sectionDescription}>
              All messages will be automatically translated to your preferred language
            </p>

            <div style={styles.languageGrid}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <div
                  key={lang.code}
                  onClick={() => setSelectedLanguage(lang.code)}
                  style={{
                    ...styles.languageCard,
                    ...(selectedLanguage === lang.code ? styles.languageCardActive : {}),
                  }}
                >
                  <span style={styles.languageFlag}>{lang.flag}</span>
                  <div style={styles.languageInfo}>
                    <div style={styles.languageName}>{lang.name}</div>
                    <div style={styles.languageCode}>{lang.code.toUpperCase()}</div>
                  </div>
                  {selectedLanguage === lang.code && (
                    <div style={styles.checkmark}>✓</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {error && <div style={styles.error}>{error}</div>}
          {success && <div style={styles.success}>Language updated successfully!</div>}

          <div style={styles.footer}>
            <button onClick={onClose} style={styles.cancelBtn}>
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={loading || selectedLanguage === user?.preferredLanguage}
              style={styles.saveBtn}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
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
    maxWidth: '600px',
    maxHeight: '85vh',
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
  content: {
    padding: '1.5rem',
    flex: 1,
    overflowY: 'auto',
  },
  section: {
    marginBottom: '1.5rem',
  },
  sectionTitle: {
    margin: '0 0 0.5rem 0',
    fontSize: '1rem',
    fontWeight: '600',
    color: '#111827',
  },
  sectionDescription: {
    margin: '0 0 1.25rem 0',
    fontSize: '0.875rem',
    color: '#6b7280',
    lineHeight: '1.5',
  },
  languageGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
    gap: '0.75rem',
  },
  languageCard: {
    padding: '1rem',
    border: '1.5px solid #e5e7eb',
    borderRadius: '12px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    position: 'relative',
  },
  languageCardActive: {
    borderColor: '#3b82f6',
    background: '#eff6ff',
  },
  languageFlag: {
    fontSize: '2rem',
    lineHeight: 1,
  },
  languageInfo: {
    flex: 1,
  },
  languageName: {
    fontSize: '0.9375rem',
    fontWeight: '600',
    color: '#111827',
    marginBottom: '0.125rem',
  },
  languageCode: {
    fontSize: '0.75rem',
    color: '#6b7280',
    fontWeight: '500',
  },
  checkmark: {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    background: '#3b82f6',
    color: 'white',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.75rem',
    fontWeight: '700',
  },
  error: {
    color: '#dc2626',
    fontSize: '0.875rem',
    padding: '0.75rem',
    background: '#fef2f2',
    borderRadius: '8px',
    border: '1px solid #fee2e2',
    marginBottom: '1rem',
  },
  success: {
    color: '#059669',
    fontSize: '0.875rem',
    padding: '0.75rem',
    background: '#f0fdf4',
    borderRadius: '8px',
    border: '1px solid #d1fae5',
    marginBottom: '1rem',
  },
  footer: {
    display: 'flex',
    gap: '0.75rem',
    justifyContent: 'flex-end',
    paddingTop: '1rem',
    borderTop: '1px solid #e5e7eb',
  },
  cancelBtn: {
    padding: '0.625rem 1.25rem',
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '0.9375rem',
    fontWeight: '600',
    color: '#374151',
    transition: 'all 0.2s',
  },
  saveBtn: {
    padding: '0.625rem 1.5rem',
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
