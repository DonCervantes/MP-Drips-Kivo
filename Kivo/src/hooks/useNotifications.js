import { useCallback, useEffect, useState } from 'react'

/**
 * Notificaciones in-app derivadas del estado de los escrows del usuario.
 *
 * Sin backend: el hook compara el estado visible de cada escrow contra un
 * snapshot persistido en localStorage (por wallet) y genera un evento cuando
 * aparece un escrow nuevo o cuando su estado cambia. Así sobreviven recargas
 * y sesiones nuevas.
 */

const STORAGE_PREFIX = 'kivo:notif:'
const MAX_NOTIFICATIONS = 50

function statusKey(escrow) {
  const f = escrow?.flags ?? {}
  if (f.released) return 'released'
  if (f.resolved) return 'resolved'
  if (f.disputed) return 'disputed'
  if (f.approved) return 'approved'
  return 'active'
}

function storageKey(addr) {
  return STORAGE_PREFIX + String(addr).toLowerCase()
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // almacenamiento no disponible (modo privado): seguimos en memoria
  }
}

/**
 * @param {string|null} walletAddress
 * @param {Array}        escrows       lista actual de escrows del usuario
 * @returns {{ notifications, unread, markAllRead, clearAll }}
 */
export function useNotifications(walletAddress, escrows) {
  const [notifications, setNotifications] = useState([])

  // Reset al cambiar de wallet (diferido: evita setState síncrono en el efecto)
  useEffect(() => {
    if (!walletAddress) {
      const t = setTimeout(() => setNotifications([]), 0)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setNotifications(load(storageKey(walletAddress), [])), 0)
    return () => clearTimeout(t)
  }, [walletAddress])

  // Diff de estados: genera notificaciones nuevas y persiste el snapshot
  useEffect(() => {
    if (!walletAddress || !escrows) return

    const key = storageKey(walletAddress)
    const prevSnapshot = load(`${key}:snapshot`, {})   // { id: status }
    const prevList = load(key, [])
    const nextSnapshot = {}
    const events = []

    for (const e of escrows) {
      const id = e.engagementId || e.contractId
      if (!id) continue
      const status = statusKey(e)
      nextSnapshot[id] = status

      const prev = prevSnapshot[id]
      if (prev === undefined) {
        if (Object.keys(prevSnapshot).length > 0 || prevList.length > 0) {
          // solo avisamos de "nuevo" si ya existía un estado previo conocido
          events.push({ kind: 'new', contractId: e.contractId || id, title: e.title || '' })
        }
      } else if (prev !== status) {
        events.push({ kind: status, contractId: e.contractId || id, title: e.title || '' })
      }
    }

    persist(`${key}:snapshot`, nextSnapshot)

    if (events.length > 0) {
      const stamped = events.map(ev => ({
        ...ev,
        id: `${ev.kind}:${ev.contractId}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
        ts: Date.now(),
        read: false,
      }))
      const merge = setTimeout(() => {
        setNotifications(prev => [...stamped, ...prev].slice(0, MAX_NOTIFICATIONS))
      }, 0)
      return () => clearTimeout(merge)
    }
  }, [walletAddress, escrows])

  // Persiste la lista de notificaciones en cada cambio
  useEffect(() => {
    if (!walletAddress) return
    persist(storageKey(walletAddress), notifications)
    persist(`${storageKey(walletAddress)}:unread`, notifications.filter(n => !n.read).length)
  }, [walletAddress, notifications])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const clearAll = useCallback(() => {
    setNotifications([])
  }, [])

  const unread = notifications.filter(n => !n.read).length

  return { notifications, unread, markAllRead, clearAll }
}

/**
 * Contador de no leídas para el badge de la campana.
 * Lee el valor persistido por useNotifications para no duplicar fetchs
 * ni estados entre el navbar y el panel.
 */
export function useUnreadBadge(walletAddress) {
  const [count, setCount] = useState(0)

  useEffect(() => {
    const read = () =>
      setCount(walletAddress ? load(`${storageKey(walletAddress)}:unread`, 0) : 0)
    const initial = setTimeout(read, 0)
    const interval = setInterval(read, 3000)
    window.addEventListener('focus', read)
    return () => {
      clearTimeout(initial)
      clearInterval(interval)
      window.removeEventListener('focus', read)
    }
  }, [walletAddress])

  return count
}
