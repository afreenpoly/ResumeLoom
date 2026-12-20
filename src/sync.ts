import { useEffect, useState, useRef } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Store } from './model'
import type { Update } from './useWork'
import { repo, merge, migrate } from './repo'
import { clearKey } from './Enhanced'
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export function useAccount() {
  const [client, set] = useState<SupabaseClient>(),
    [user, setUser] = useState({ owner: 'guest', email: '' })
  useEffect(() => {
    if (!url || !key) return
    let live = true,
      stop = () => {}
    import('@supabase/supabase-js').then(({ createClient }) => {
      if (!live) return
      const c = createClient(url, key, { auth: { flowType: 'pkce' } })
      set(c)
      const { data } = c.auth.onAuthStateChange((_event, session) => {
        clearKey()
        setUser({ owner: session?.user.id || 'guest', email: session?.user.email || '' })
      })
      stop = () => data.subscription.unsubscribe()
    })
    return () => {
      live = false
      stop()
    }
  }, [])
  return {
    ...user,
    client,
    configured: !!client,
    login: () =>
      client?.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + '/' },
      }),
    logout: async () => {
      clearKey()
      await client?.auth.signOut({ scope: 'local' })
    },
  }
}
export function useSync(
  { owner, client }: ReturnType<typeof useAccount>,
  s: Store,
  update: Update,
  status: string,
  online: boolean,
) {
  const [enabled, set] = useState(false),
    [message, show] = useState(''),
    [attempt, inc] = useState(0),
    working = useRef(false)

  const retry = () => inc((n) => n + 1)
  useEffect(() => {
    if (!enabled) return
    window.addEventListener('focus', retry)
    return () => window.removeEventListener('focus', retry)
  }, [enabled])
  useEffect(() => {
    if (owner !== 'guest')
      repo
        .sync(owner)
        .then((m) => set(!!m?.enabled))
        .catch(() => show('Storage error'))
  }, [owner])
  useEffect(() => {
    if (!enabled || !client || owner === 'guest' || status !== 'Saved locally') return
    show('Sync pending')
    if (!online) return
    let live = true
    const id = setTimeout(async () => {
      if (working.current) {
        retry()
        return
      }
      working.current = true
      try {
        const meta = await repo.sync(owner)
        if (!meta?.enabled || !live) return
        const table = client.from('workspaces')
        const { data, error } = await table.select('revision,body').eq('owner', owner).maybeSingle()
        if (error) throw error
        if (!live) return
        if (data && data.revision !== meta.cloud) {
          const remote = migrate(data.body)
          const clean = meta.local === s.rev || !s.rev
          if (live) {
            update(
              (x) => Object.assign(x, clean ? remote : merge(x, remote)),
              clean
                ? 'Cloud changes saved locally'
                : 'Conflicts preserved in My resumes and history',
            )
            await repo.mark(owner, { ...meta, cloud: data.revision, local: clean ? s.rev + 1 : -1 })
          }
          return
        }
        if (!data && meta.cloud) throw Error('Remote missing')
        if (meta.local !== s.rev) {
          const revision = meta.cloud + 1
          const query = data
            ? table.update({ revision, body: s }).eq('owner', owner).eq('revision', meta.cloud)
            : table.insert({ owner, body: s, revision })
          const saved = await query.select('revision').single()
          if (saved.error) throw saved.error
          if (live) await repo.mark(owner, { enabled: true, cloud: revision, local: s.rev })
        }
        if (live) show('Synced')
      } catch {
        if (live) show('Sync error · retry in Settings')
      } finally {
        working.current = false
      }
    }, 1200)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [owner, client, enabled, attempt, s, status, online])
  async function toggle() {
    if (!enabled && !confirm('Upload this account workspace and merge existing cloud revisions?'))
      return
    const meta = await repo.sync(owner)
    await repo.mark(owner, { cloud: 0, local: -1, ...meta, enabled: !enabled })
    set(!enabled)
    show('')
  }
  async function erase() {
    if (!client || !confirm('Delete this account’s cloud workspace and turn off sync?')) return
    if (working.current) {
      show('Sync busy · retry shortly')
      return
    }
    set(false)
    await repo.mark(owner, { enabled: false, cloud: 0, local: -1 })
    const { error } = await client.from('workspaces').delete().eq('owner', owner)
    show(error ? 'Cloud deletion failed' : 'Cloud data deleted')
  }
  return { enabled, message, toggle, erase, retry }
}
