import { openDB } from 'idb'
import { fresh, schema, type Store, type Profile, type Draft, uid } from './model'
import { type Checks } from './engine'
const connect = () =>
  openDB('resumeloom', 2, {
    upgrade(d, old) {
      if (old < 1) d.createObjectStore('work')
      if (old < 2) {
        d.createObjectStore('pdf')
        d.createObjectStore('sync')
      }
    },
  })
let connection: ReturnType<typeof connect> | undefined
const db = () => (connection ??= connect())
export function migrate(data: unknown) {
  if (data && typeof data === 'object' && 'version' in data && data.version === 1)
    return schema.parse({ ...fresh(), ...data, version: 2 })
  return schema.parse(data)
}
export const current = (s: Store) => s.groups.find((g) => g.id === s.current)
export const active = (s: Store) => current(s)?.drafts[s.index]
export function checkpoint(d: Draft, label: string) {
  d.history.push({ label, at: Date.now(), data: structuredClone(d.data), rev: d.rev })
}
export function saveMaster(s: Store, p: Profile, label = 'Before master update') {
  s.previous.push({ label, at: Date.now(), data: s.master, rev: s.base })
  s.master = structuredClone(p)
  s.base++
}
export function merge(local: Store, remote: Store) {
  const result = structuredClone(local)
  if (JSON.stringify(local.master) !== JSON.stringify(remote.master))
    result.previous.push({
      at: remote.at,
      data: structuredClone(remote.master),
      rev: remote.base,
      label: 'Imported master',
    })
  result.previous.push(...remote.previous)
  for (const group of remote.groups) {
    const same = result.groups.find((g) => g.id === group.id)
    if (!same) result.groups.push(group)
    else if (JSON.stringify(same) !== JSON.stringify(group))
      result.groups.push({
        ...group,
        id: uid(),
        title: group.title + ' (conflict)',
        drafts: group.drafts.map((d) => ({ ...d, id: uid() })),
      })
  }
  return result
}
export const repo = {
  async read(owner: string): Promise<Store> {
    const data = await (await db()).get('work', owner)
    return data ? migrate(data) : fresh()
  },
  async write(owner: string, s: Store, previous: number) {
    const conn = await db(),
      tx = conn.transaction('work', 'readwrite'),
      existing = await tx.store.get(owner)
    if (existing && (existing.rev !== previous || existing.id !== s.id)) {
      await tx.store.put(s, owner + ':fork:' + uid())
      await tx.done
      throw Error(
        'Another tab saved first. Both copies are kept. Download a backup or reopen and merge in Settings.',
      )
    }
    await tx.store.put(schema.parse(s), owner)
    await tx.done
  },
  async conflicts(owner: string) {
    const conn = await db()
    return Promise.all(
      (await conn.getAllKeys('work'))
        .filter((k) => String(k).startsWith(owner + ':fork:'))
        .map(async (key) => ({ key, value: migrate(await conn.get('work', key)) })),
    )
  },

  async clear(owner: string) {
    const conn = await db()
    for (const name of ['work', 'pdf', 'sync']) {
      const tx = conn.transaction(name, 'readwrite')
      for (const k of await tx.store.getAllKeys())
        if (k === owner || String(k).startsWith(owner + ':')) await tx.store.delete(k)
      await tx.done
    }
  },
  async cached(key: string): Promise<Compiled | undefined> {
    return (await db()).get('pdf', key)
  },
  async put(key: string, value: Compiled) {
    await (await db()).put('pdf', value, key)
  },
  async sync(owner: string): Promise<Sync | undefined> {
    return (await db()).get('sync', owner)
  },
  async mark(owner: string, meta: Sync) {
    await (await db()).put('sync', meta, owner)
  },
}
export type Sync = { enabled: boolean; cloud: number; local: number }
export type Compiled = { blob: Blob; pages: number; checks: Checks; source: string }
export function download(file: string, data: string | Blob) {
  const url = URL.createObjectURL(
    typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data,
  )
  const a = document.createElement('a')
  a.download = file
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export const endpoint = import.meta.env.VITE_API_ORIGIN || 'http://localhost:8000'
