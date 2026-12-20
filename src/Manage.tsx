import { useState, useEffect } from 'react'
import { type Store, type Profile, uid, ordered, parts } from './model'
import { type Update } from './useWork'
import { current, active, repo, saveMaster, checkpoint, merge, migrate, download } from './repo'
import { type useAccount, type useSync } from './sync'
import { Modal, Field, Select } from './controls'
import { rows } from './render'
import { score } from './engine'
type Shared = { s: Store; update: Update; close: () => void }
const stamp = (n: number) => new Date(n).toLocaleString()
export function Library({
  s,
  update,
  close,
  reset,
  start,
}: Shared & { reset: () => void; start: () => void }) {
  const [q, search] = useState(''),
    [status, set] = useState('Active'),
    [sort, order] = useState('Recent')
  const list = s.groups
    .filter(
      (g) =>
        g.status === status &&
        [g.title, g.job.company, g.job.title].join(' ').toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => (sort === 'Recent' ? b.at - a.at : a.title.localeCompare(b.title)))
  return (
    <Modal title="My resumes" close={close} wide>
      <div className="stack">
        <div className="between">
          <button className="primary" onClick={start}>
            New resume
          </button>
          <button className="link" onClick={() => update((x) => (x.prefs.grid = !x.prefs.grid))}>
            {s.prefs.grid ? 'List' : 'Grid'} view
          </button>
        </div>
        <Field name="Search by role or company" value={q} on={search} />
        <div className="fields">
          <Select name="Filter" value={status} on={set} options={['Active', 'Archived', 'Trash']} />
          <Select name="Sort" value={sort} on={order} options={['Recent', 'Title']} />
        </div>
        {!list.length && <p>No resumes here yet.</p>}
        <div className={s.prefs.grid ? 'fields' : 'stack'}>
          {list.map((g) => (
            <div className="inset" key={g.id}>
              <button
                className="link"
                onClick={() => {
                  update((x) => {
                    x.current = g.id
                    x.index = 0
                  })
                  reset()
                }}
              >
                {g.title} · {g.job.company || 'General'}
              </button>
              <small>{stamp(g.at)} · 3 drafts</small>
              <div className="row wrap">
                <button
                  onClick={() => {
                    const t = prompt('Resume title', g.title)
                    if (t) update((x) => (x.groups.find((a) => a.id === g.id)!.title = t))
                  }}
                >
                  Rename
                </button>
                <button
                  onClick={() =>
                    update(
                      (x) =>
                        x.groups.unshift({
                          ...structuredClone(g),
                          id: uid(),
                          title: g.title + ' copy',
                          at: Date.now(),
                          status: 'Active',
                          drafts: structuredClone(g.drafts).map((a) => ({ ...a, id: uid() })),
                        }),
                      'Duplicated',
                    )
                  }
                >
                  Duplicate
                </button>
                {(['Active', 'Archived', 'Trash'] as const)
                  .filter((a) => a !== status)
                  .map((a) => (
                    <button
                      key={a}
                      onClick={() => {
                        if (a !== 'Trash' || confirm('Move to trash?'))
                          update((x) => {
                            x.groups.find((b) => b.id === g.id)!.status = a
                            if (x.current === g.id) x.current = ''
                          })
                      }}
                    >
                      {a === 'Active' ? 'Restore' : a === 'Archived' ? 'Archive' : 'Delete'}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
const plain = (p: Profile) =>
  rows(p).map((r) =>
    [r.left, r.right, ...(r.urls?.map((u) => u.name + ' ' + u.url) || [])]
      .filter(Boolean)
      .join(' · '),
  )
function Diff({ a, b }: { a: Profile; b: Profile }) {
  const left = plain(a),
    right = plain(b)
  return (
    <div className="fields">
      <div>
        Current
        <pre>
          {left.map((l, i) => (
            <div className={right[i] !== l ? 'removed' : ''} key={i}>
              {l}
            </div>
          ))}
        </pre>
      </div>
      <div>
        Proposed
        <pre>
          {right.map((l, i) => (
            <div className={left[i] !== l ? 'added' : ''} key={i}>
              {l}
            </div>
          ))}
        </pre>
      </div>
    </div>
  )
}
function locked(p: Profile) {
  return p.entries.some((e) => e.locked || parts(e).some((a) => a.bullets.some((l) => l.locked)))
}
export function Timeline({ s, update, close, master }: Shared & { master: boolean }) {
  const d = active(s),
    data = master ? s.master : d!.data,
    history = master ? s.previous : d!.history
  function replace(p: Profile, toMaster = false) {
    if (locked(toMaster || master ? s.master : data)) {
      alert('Unlock protected entries before replacing this version.')
      return
    }
    if (confirm('Apply this version? The current version will be saved first.')) {
      update((x) => {
        if (toMaster || master) saveMaster(x, p)
        else {
          const a = active(x)!
          checkpoint(a, 'Before restore')
          a.data = structuredClone(p)
          if (p === s.master) a.base = x.base
        }
      }, 'Restored')
      close()
    }
  }
  return (
    <Modal title={master ? 'Master history' : 'Version history'} close={close} wide>
      <div className="stack">
        <button
          className="outline"
          onClick={() =>
            update((x) => {
              if (master)
                x.previous.push({
                  label: 'Saved master',
                  data: structuredClone(x.master),
                  at: Date.now(),
                  rev: x.base,
                })
              else checkpoint(active(x)!, 'Saved draft')
            }, 'Checkpoint saved')
          }
        >
          Save checkpoint
        </button>
        {!master && (
          <>
            <p>
              Built from master revision {d!.base}. Current master revision {s.base}.
            </p>
            <details>
              <summary>Update draft from master</summary>
              <Diff a={data} b={s.master} />
              <button className="primary" onClick={() => replace(s.master)}>
                Replace draft
              </button>
            </details>
            <details>
              <summary>Update master from draft</summary>
              <Diff a={s.master} b={data} />
              <button className="primary" onClick={() => replace(data, true)}>
                Replace master
              </button>
            </details>
          </>
        )}
        {[...history].reverse().map((h, i) => (
          <details key={i}>
            <summary>
              {h.label} · {stamp(h.at)} · r{h.rev}
            </summary>
            <Diff a={data} b={h.data} />
            <button className="primary" onClick={() => replace(h.data)}>
              Restore checkpoint
            </button>
          </details>
        ))}
      </div>
    </Modal>
  )
}
export function Compare({ s, update, close }: Shared) {
  const group = current(s)!,
    target = active(s)!,
    [index, set] = useState((s.index + 1) % 3),
    other = group.drafts[index]
  const report = score(other.data, s.master, group.job, s.prefs)
  return (
    <Modal title="Compare versions" wide close={close}>
      <div className="stack">
        <div className="seg">
          {group.drafts.map((d, i) => (
            <button key={d.id} aria-pressed={i === index} onClick={() => set(i)}>
              {d.name}
            </button>
          ))}
        </div>
        <p>
          {other.name} ·{' '}
          {report.overall == null ? 'Not assessed' : Math.round(report.overall) + '/100'} ·
          provisional
        </p>
        {plain(target.data).join() === plain(other.data).join() && (
          <p>These versions overlap because the available evidence ranks in the same order.</p>
        )}
        <details>
          <summary>Why these entries?</summary>
          {other.reason.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </details>
        {index !== s.index && (
          <>
            <div className="row wrap">
              Copy into {target.name}
              {ordered(other.data).map((section) => (
                <button
                  key={section}
                  className="outline"
                  onClick={() => {
                    if (
                      locked({
                        ...target.data,
                        entries: target.data.entries.filter((e) => e.section === section),
                      })
                    )
                      return alert('Unlock this section first.')
                    if (confirm('Replace this section?'))
                      update((x) => {
                        const a = active(x)!
                        checkpoint(a, 'Before section copy')
                        const entry = a.data.entries.findIndex((e) => e.section === section)
                        a.data.entries = a.data.entries.filter((e) => e.section !== section)
                        a.data.entries.splice(
                          entry < 0 ? a.data.entries.length : entry,
                          0,
                          ...structuredClone(
                            other.data.entries.filter((e) => e.section === section),
                          ),
                        )
                      }, 'Section copied')
                  }}
                >
                  {section}
                </button>
              ))}
            </div>
          </>
        )}
        <Diff a={target.data} b={other.data} />
      </div>
    </Modal>
  )
}
export function Preferences({
  s,
  update,
  close,
  account,
  sync,
  status,
}: Shared & {
  account: ReturnType<typeof useAccount>
  sync: ReturnType<typeof useSync>
  status: string
}) {
  const [backup, preview] = useState<Store>(),
    [error, fail] = useState(''),
    [forks, conflicts] = useState<Awaited<ReturnType<typeof repo.conflicts>>>([])
  useEffect(() => {
    repo
      .conflicts(account.owner)
      .then(conflicts)
      .catch(() => fail('Cannot load conflicting saves.'))
  }, [account.owner])
  const p = s.prefs
  function restore(replace: boolean) {
    if (
      !backup ||
      !confirm(
        replace
          ? 'Replace this entire workspace with the backup?'
          : 'Merge groups and keep incoming master in Master history?',
      )
    )
      return
    update(
      (x) => Object.assign(x, replace ? structuredClone(backup) : merge(x, backup)),
      'Backup restored',
    )
    close()
  }
  return (
    <Modal title="Settings" close={close}>
      <div className="stack">
        <h3>Data and recovery</h3>
        <p>
          {status}. Clearing site data erases local work. Backups contain your private notes and
          drafts. Store them securely.
        </p>
        <button
          className="outline"
          onClick={() => download('ResumeLoom-backup.json', JSON.stringify(s, null, 2))}
        >
          Download backup
        </button>
        <label>
          Restore JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              preview(undefined)
              if (!f) return
              try {
                if (f.size > 50e6) throw Error()
                preview(migrate(JSON.parse(await f.text())))
                fail('')
              } catch {
                fail('Invalid or oversized backup. Local work is unchanged.')
              }
            }}
          />
        </label>
        {forks.map((f) => (
          <button className="link" key={String(f.key)} onClick={() => preview(f.value)}>
            Review conflict · {stamp(f.value.at)}
          </button>
        ))}
        {error && <p className="error">{error}</p>}
        {backup && (
          <div className="inset">
            <p>
              {backup.master.name} · {backup.groups.length} applications · {stamp(backup.at)}
            </p>
            <Diff a={s.master} b={backup.master} />
            <div className="row">
              <button className="outline" onClick={() => restore(false)}>
                Merge
              </button>
              <button className="outline" onClick={() => restore(true)}>
                Replace
              </button>
            </div>
          </div>
        )}
        <details>
          <summary>Personal rules</summary>
          <div className="stack">
            <Field
              name="Avoid words (comma separated)"
              value={p.avoid}
              on={(v) => update((x) => (x.prefs.avoid = v))}
            />
            <Select
              name="Spelling"
              value={p.english}
              options={['English (UK)', 'English (US)']}
              on={(v) => update((x) => (x.prefs.english = v))}
            />
            <label>
              Target bullet length · {p.length} characters
              <input
                type="range"
                min="30"
                max="600"
                value={p.length}
                onChange={(e) => update((x) => (x.prefs.length = Number(e.target.value)))}
              />
            </label>
            <Field
              name="Prioritize terms (comma separated)"
              value={p.pin}
              on={(v) => update((x) => (x.prefs.pin = v))}
            />
            {(['metrics', 'omit', 'useInstructions'] as const).map((k, i) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={p[k]}
                  onChange={() => update((x) => (x.prefs[k] = !p[k]))}
                />
                {
                  ['Emphasize metrics', 'Omit summary in new drafts', 'Use enhanced instructions'][
                    i
                  ]
                }
              </label>
            ))}
            <Field
              name="Enhanced instructions"
              area
              value={p.instructions}
              on={(v) => update((x) => (x.prefs.instructions = v))}
            />
          </div>
        </details>
        <h3>Account and sync</h3>
        {!account.configured ? (
          <p>Guest mode. Google sign-in and sync are not configured.</p>
        ) : account.owner === 'guest' ? (
          <button className="outline" onClick={account.login}>
            Sign in with Google
          </button>
        ) : (
          <>
            <p>
              {account.email} · {sync.message || 'Local only'}
            </p>
            <p>
              Sync uploads your profile, notes, preferences, jobs, drafts and history to your
              account. Uploaded files and PDFs stay off the database. Guest work stays separate
              unless you merge it.
            </p>
            <div className="row wrap">
              <button className="outline" onClick={sync.toggle}>
                {sync.enabled ? 'Disable sync' : 'Enable sync'}
              </button>
              <button className="outline" onClick={sync.retry}>
                Retry
              </button>
              <button
                className="outline"
                onClick={async () => {
                  if (confirm('Copy guest content into this account?')) {
                    const guest = await repo.read('guest')
                    update((x) =>
                      Object.assign(
                        x,
                        merge(x, guest),
                        x.base ? {} : { master: guest.master, base: guest.base },
                      ),
                    )
                  }
                }}
              >
                Merge guest work
              </button>
              <button className="outline" onClick={account.logout}>
                Log out
              </button>
              <button className="outline" onClick={sync.erase}>
                Delete cloud data
              </button>
            </div>
          </>
        )}
        <button
          className="link danger"
          onClick={async () => {
            if (confirm('Erase all local work and cached PDFs for this profile?')) {
              await repo.clear(account.owner)
              location.reload()
            }
          }}
        >
          Clear this profile on device
        </button>
      </div>
    </Modal>
  )
}
