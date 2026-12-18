import { useEffect, useRef } from 'react'
import { useMyEscrows } from '../hooks/useMyEscrows'
import { useNotifications } from '../hooks/useNotifications'
import { useLanguage } from '../context/LanguageContext'

/**
 * Panel de notificaciones in-app.
 *
 * Se abre desde la campana del navbar. Al abrirse refresca los escrows del
 * usuario y marca las notificaciones como leídas.
 */
export function NotificationsPanel({ walletAddress, onClose }) {
  const { escrows, loading, error, fetchEscrows } = useMyEscrows()
  const { notifications, unread, markAllRead, clearAll } = useNotifications(walletAddress, escrows)
  const { t } = useLanguage()
  const n = t.notifications
  const panelRef = useRef(null)

  useEffect(() => {
    fetchEscrows(walletAddress)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletAddress])

  useEffect(() => {
    const t0 = setTimeout(markAllRead, 600)
    return () => clearTimeout(t0)
  }, [markAllRead])

  useEffect(() => {
    function onDocClick(ev) {
      if (panelRef.current && !panelRef.current.contains(ev.target)) onClose()
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [onClose])

  function labelFor(notif) {
    const map = n?.events ?? {}
    return map[notif.kind] ?? notif.kind
  }

  return (
    <div className="notif-panel" ref={panelRef}>
      <div className="notif-header">
        <span className="drawer-tag">{n?.tag}</span>
        <div className="notif-header-actions">
          {notifications.length > 0 && (
            <button className="notif-quiet-btn" onClick={clearAll}>{n?.clearAll}</button>
          )}
          <button className="drawer-close" onClick={onClose} aria-label={n?.close}>×</button>
        </div>
      </div>

      <div className="notif-body">
        {loading && (
          <div className="drawer-loading">
            <span className="spinner" style={{ width: 18, height: 18 }} />
            <span>{n?.loading}</span>
          </div>
        )}

        {!loading && error && <div className="drawer-error">{error}</div>}

        {!loading && !error && notifications.length === 0 && (
          <div className="notif-empty">
            <span className="drawer-empty-icon">⬡</span>
            <p>{n?.empty}</p>
            <p className="drawer-empty-sub">{n?.emptySub}</p>
          </div>
        )}

        {notifications.map(notif => (
          <div key={notif.id} className={`notif-item ${notif.read ? '' : 'notif-item--unread'}`}>
            <span className={`notif-dot notif-dot--${notif.kind}`} />
            <div className="notif-item-main">
              <span className="notif-item-title">{notif.title || n?.untitled}</span>
              <span className="notif-item-kind">{labelFor(notif)}</span>
            </div>
            <span className="notif-item-time">{formatTime(notif.ts, n?.timeLocale)}</span>
          </div>
        ))}
      </div>

      {notifications.length > 0 && (
        <div className="notif-footer">
          {unread > 0
            ? `${unread} ${n?.unreadSuffix}`
            : n?.allRead}
        </div>
      )}
    </div>
  )
}

function formatTime(ts, locale) {
  if (!ts) return ''
  return new Date(ts).toLocaleString(locale || 'es-MX', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}
