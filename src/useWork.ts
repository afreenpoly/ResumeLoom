import { useState, useEffect, useRef } from 'react'
import { type Store, fresh } from './model'
import { repo, active, current } from './repo'
export type Update = (f: (s: Store) => void, message?: string) => void
export function useWork(owner: string) {
  const [s, set] = useState(fresh),
    [status, setStatus] = useState('Opening…'),
    [notice, say] = useState(''),
    [failure, fail] = useState(''),
    [online, network] = useState(navigator.onLine)
  const undo = useRef<Store[]>([]),
    redo = useRef<Store[]>([]),
    state = useRef(s),
    queue = useRef(Promise.resolve())
  useEffect(() => {
    let live = true
    repo
      .read(owner)
      .then((v) => {
        if (live) {
          state.current = v
          set(v)
          setStatus('Saved locally')
        }
      })
      .catch(() => {
        fail('Local storage unavailable. Download a backup before closing.')
        setStatus('Unsaved')
      })
    const online = () => network(navigator.onLine)
    window.addEventListener('online', online)
    window.addEventListener('offline', online)
    return () => {
      live = false
      window.removeEventListener('online', online)
      window.removeEventListener('offline', online)
    }
  }, [owner])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => say(''), 5000)
    return () => clearTimeout(id)
  }, [notice])
  function persist(next: Store) {
    const before = state.current
    next.id = before.id
    next.rev = before.rev + 1
    next.at = Date.now()
    state.current = next
    set(next)
    setStatus('Saving…')
    queue.current = queue.current
      .then(() => repo.write(owner, next, before.rev))
      .then(() => {
        if (next === state.current) {
          setStatus('Saved locally')
          fail('')
        }
      })
      .catch((e) => {
        fail(String(e))
        setStatus('Unsaved')
      })
  }
  const update: Update = (f, message = '') => {
    const prev = state.current,
      next = structuredClone(prev)
    f(next)
    const group = current(next),
      draft = active(next),
      old = active(prev)
    if (
      group &&
      draft &&
      draft.id === old?.id &&
      (JSON.stringify(draft.data) !== JSON.stringify(old.data) ||
        JSON.stringify(group.job) !== JSON.stringify(current(prev)?.job))
    ) {
      draft.rev = old.rev + 1
      group.at = Date.now()
      group.rev++
    }
    undo.current = [...undo.current.slice(-39), prev]
    redo.current = []
    persist(next)
    if (message) say(message)
  }
  function travel(back: boolean) {
    const from = back ? undo : redo,
      to = back ? redo : undo
    const next = from.current.pop()
    if (!next) return
    to.current.push(state.current)
    persist(structuredClone(next))
    say(back ? 'Undone' : 'Redone')
  }
  return {
    s,
    status,
    notice,
    say,
    failure,
    online,
    update,
    travel,
    canUndo: !!undo.current.length,
    canRedo: !!redo.current.length,
  }
}
