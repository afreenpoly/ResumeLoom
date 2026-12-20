import { useState, useEffect, useMemo } from 'react'
import {
  ArrowLeft,
  Settings,
  Sun,
  Moon,
  Upload,
  Check,
  Download,
  Undo2,
  Redo2,
  History,
  Plus,
  RefreshCw,
  Columns2,
  BriefcaseBusiness,
  FolderOpen,
  UserRound,
  Menu,
} from 'lucide-react'
import {
  type Profile,
  type Job,
  appName,
  uid,
  hasProfile,
  emptyJob,
  variants,
  parts,
  printable,
} from './model'
import { repo, active, current, checkpoint, saveMaster, type Compiled } from './repo'
import { sample, sampleJob } from './demo'
import { generate, score, pattern } from './engine'
import { tex } from './render'
import { Paper } from './Paper'
import { Editor } from './Editor'
import { Modal } from './controls'
import { Export } from './Export'
import { Review, Criteria } from './Review'
import { Library, Timeline, Compare, Preferences } from './Manage'
import { Import, analyze } from './Import'
import { useAccount, useSync } from './sync'
import { useWork } from './useWork'
import { Start } from './Start'
export function App() {
  const account = useAccount()
  const [theme, setTheme] = useState(() => {
    try {
      return (
        localStorage.getItem('theme') ||
        (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')
      )
    } catch {
      return 'light'
    }
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.title = appName
    try {
      localStorage.setItem('theme', theme)
    } catch {
      alert('Theme could not be saved.')
    }
  }, [theme])
  return (
    <Workspace
      key={account.owner}
      account={account}
      dark={theme === 'dark'}
      theme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
    />
  )
}
function Workspace({
  account,
  dark,
  theme,
}: {
  account: ReturnType<typeof useAccount>
  dark: boolean
  theme: () => void
}) {
  const owner = account.owner
  const { s, status, notice, say, failure, online, update, travel, canUndo, canRedo } =
    useWork(owner)
  const sync = useSync(account, s, update, status, online)
  const [full, collapse] = useState(false)
  const [modal, open] = useState(''),
    [tab, setTab] = useState('Job'),
    [focus, setFocus] = useState(''),
    [selected, pick] = useState(''),
    [cid, select] = useState(''),
    [busy, wait] = useState(false),
    [result, setResult] = useState<{ key: string; data: Compiled }>()
  const g = current(s),
    d = active(s),
    p = d?.data || s.master,
    has = hasProfile(s.master),
    demo = useMemo(sample, []),
    example = !hasProfile(p) && !d
  const pdfKey = owner + ':' + (d?.id || s.id) + ':' + (d?.rev ?? s.base)
  let compiled = result?.key === pdfKey ? result.data : undefined
  if (compiled)
    try {
      if (compiled.source !== tex(printable(p))) compiled = undefined
    } catch {
      compiled = undefined
    }
  const report = useMemo(
    () => (g ? score(p, s.master, g.job, s.prefs, compiled?.checks) : null),
    [g, p, s.master, s.prefs, compiled],
  )
  useEffect(() => {
    let live = true
    repo
      .cached(pdfKey)
      .then((c) => {
        if (live && c) setResult({ key: pdfKey, data: c })
      })
      .catch(() => say('Local cache unavailable.'))
    return () => {
      live = false
    }
  }, [pdfKey, say])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) {
        pick('')
        select('')
        setTab('Job')
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [modal])
  function reset() {
    collapse(false)
    setTab('Job')
    pick('')
    select('')
    setFocus('')
    open('')
  }
  function start() {
    update((x) => {
      x.current = ''
      x.index = 0
      x.brief = emptyJob()
    })
    reset()
  }
  function master() {
    setFocus('')
    open('master')
  }
  function create(job: Job, profile = s.master) {
    if (!hasProfile(profile)) {
      master()
      say('Add a name, education or project first.')
      return
    }
    update((x) => {
      const id = uid()
      if (profile !== s.master) saveMaster(x, profile)
      x.groups.unshift({
        id,
        title: job.general ? 'General resume' : job.title || 'Untitled role',
        job: structuredClone(job),
        rev: 1,
        at: Date.now(),
        status: 'Active',
        drafts: variants.map((_, i) => generate(x.master, job, x.prefs, x.base, i)),
      })
      x.current = id
      x.index = 0
      x.brief = emptyJob()
    }, 'Three drafts saved')
    reset()
  }
  async function inspect(value = s.brief.description, example = false) {
    if (!value.trim()) {
      say('Paste a job description first.')
      return
    }
    wait(true)
    try {
      const job = await analyze(value)
      if (example) create(job, demo)
      else {
        if (s.brief.criteria.length && s.brief.description === value) Object.assign(job, s.brief)
        update((x) => (x.brief = job))
        open('confirm')
      }
    } catch (e) {
      say(String(e))
    } finally {
      wait(false)
    }
  }
  const change = (v: Profile) =>
    update((x) => {
      if (d) active(x)!.data = v
      else {
        x.master = v
        x.base++
      }
    })
  const choose = (id: string) => {
    select(cid === id ? '' : id)
    pick('')
  }
  const show = (entry: string, line: string) => {
    collapse(false)
    setFocus(entry)
    pick(line)
    if (!line || !g) {
      if (d) setTab('Edit')
      else open('master')
      return
    }
    const t =
      parts(p.entries.find((e) => e.id === entry)!)
        .flatMap((a) => a.bullets)
        .find((l) => l.id === line)?.text || ''
    select(g.job.criteria.find((c) => pattern(c.label).test(t))?.id || '')
    setTab('Review')
  }
  const close = () => open('')
  const nav = (
    <>
      <button className="nav active" onClick={reset}>
        <BriefcaseBusiness />
        Workspace
      </button>
      <button className="nav" onClick={() => open('library')}>
        <FolderOpen />
        My resumes
      </button>
      <button className="nav" onClick={master}>
        <UserRound />
        Master profile
      </button>
    </>
  )
  const stale = !!result && result.key.split(':')[1] === pdfKey.split(':')[1] && !compiled
  const historyButtons = (
    <>
      <button className="icon" title="Undo" disabled={!canUndo} onClick={() => travel(true)}>
        <Undo2 />
      </button>
      <button className="icon" title="Redo" disabled={!canRedo} onClick={() => travel(false)}>
        <Redo2 />
      </button>
    </>
  )
  const creating = status === 'Opening…'
  const exportButton = (
    <button
      className="primary"
      aria-label="Export"
      title={stale ? 'PDF out of date' : 'Export'}
      onClick={() => open('export')}
    >
      <Download />
      Export
    </button>
  )
  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden>
            <path
              d="M3 24V11Q3 4 10 4H25Q32 4 32 11Q32 18 25 18H11Q4 18 4 25Q4 32 11 32Q18 32 18 25V11Q18 4 11 4Q4 4 4 11Q4 18 11 18H18L32 32M11 25V11H25M25 25L32 25"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {appName}
        </div>
        <nav>{nav}</nav>
        <div className="row compact user">
          <span className="saved">
            <Check />
            {online ? sync.message || status : 'Offline · ' + status}
          </span>
          <button className="icon" title={dark ? 'Light mode' : 'Dark mode'} onClick={theme}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button className="icon" title="Settings" onClick={() => open('settings')}>
            <Settings />
          </button>
          <button className="icon mobileOnly" title="Menu" onClick={() => open('menu')}>
            <Menu />
          </button>
        </div>
      </header>
      {failure && (
        <div className="error" role="alert">
          {failure} <button onClick={() => open('settings')}>Back up now</button>
        </div>
      )}
      {d && g && (
        <div className="draftBar between">
          <div className="row">
            <button title="New resume" className="icon" onClick={start}>
              <ArrowLeft />
            </button>
            <strong>
              {g.title}
              {g.job.company ? ' · ' + g.job.company : ''}
            </strong>
          </div>
          <div className="seg">
            {g.drafts.map((a, i) => (
              <button
                key={a.id}
                aria-pressed={i === s.index}
                onClick={() => {
                  update((x) => (x.index = i))
                  pick('')
                }}
              >
                {a.name}
              </button>
            ))}
          </div>
          <div className="row compact">
            {historyButtons}
            <button className="icon" title="Version history" onClick={() => open('history')}>
              <History />
            </button>
            <button className="icon" title="Compare drafts" onClick={() => open('compare')}>
              <Columns2 />
            </button>
            {exportButton}
          </div>
        </div>
      )}
      <div className="mobileTabs seg">
        {(d ? ['Job', 'Resume', 'Edit', 'Review'] : ['Job', 'Resume']).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <main className={(d ? 'draft ' : '') + (full ? 'full' : '')} aria-busy={creating}>
        <aside className={tab === 'Resume' ? 'mobileHide' : ''}>
          {!d || !g || !report ? (
            <Start
              {...{ s, update, master, open, say }}
              disabled={creating || busy}
              inspect={() => inspect()}
              general={() => create({ ...emptyJob(), general: true })}
            />
          ) : (
            <div className="stack">
              <div className="seg desktopTabs">
                {['Job', 'Edit', 'Review'].map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t || (tab === 'Resume' && t === 'Job')}
                    onClick={() => setTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === 'Edit' ? (
                <>
                  <div className="between">
                    <h2>Edit draft</h2>
                    <button className="link" onClick={() => open('history')}>
                      Sync with master
                    </button>
                  </div>
                  <Editor key={focus} p={p} focus={focus} on={change} />
                </>
              ) : (
                <>
                  {d.reason.some((r) => r.includes('shortlist')) && tab === 'Job' && (
                    <small>
                      Some projects were set aside. Compare explains why. Show them again in Edit.
                    </small>
                  )}
                  <Review
                    key={selected + s.index}
                    {...{ s, update, report, selected, choose, cid }}
                    editing={tab === 'Review'}
                    openJob={() => open('criteria')}
                    edit={() => setTab('Edit')}
                  />
                </>
              )}
              <div className="row wrap">
                <button className="outline" onClick={() => open('compare')}>
                  <Columns2 />
                  Compare
                </button>
                <button
                  className="outline"
                  onClick={() => {
                    if (confirm('Re-rank this version? Manual edits and locks are preserved.'))
                      update((x) => {
                        const a = active(x)!
                        checkpoint(a, 'Before regeneration')
                        current(x)!.drafts[x.index] = generate(
                          x.master,
                          g.job,
                          x.prefs,
                          x.base,
                          x.index,
                          a,
                        )
                      }, 'Regenerated this draft')
                  }}
                >
                  <RefreshCw />
                  Regenerate
                </button>
              </div>
              <button className="link" onClick={start}>
                <Plus />
                New resume
              </button>
            </div>
          )}
        </aside>
        <section className={'canvas ' + (tab !== 'Resume' ? 'mobileHide' : '')}>
          <Paper
            full={full}
            collapse={() => collapse(!full)}
            p={example ? demo : p}
            example={example}
            useSample={() => {
              if (
                !s.base ||
                confirm('Use the example as your master and keep a recovery checkpoint?')
              )
                inspect(sampleJob, true)
            }}
            selected={selected}
            highlight={g?.job.criteria.find((c) => c.id === cid)?.label || ''}
            onPick={show}
          />
          {has && !g && <div className="floatingExport">{exportButton}</div>}
        </section>
      </main>
      {modal === 'menu' && (
        <Modal title="Menu" close={close}>
          <div className="stack">{nav}</div>
        </Modal>
      )}
      {modal === 'master' && (
        <Modal title="Master profile" close={close}>
          <div className="stack">
            <div className="between">
              <button className="link" onClick={() => open('import')}>
                <Upload />
                Import resume
              </button>
              <div className="row">
                {historyButtons}
                <button
                  className="icon"
                  title="Master history"
                  onClick={() => open('masterHistory')}
                >
                  <History />
                </button>
              </div>
            </div>
            <Editor
              p={s.master}
              focus={focus}
              on={(v) =>
                update((x) => {
                  if (!x.previous.length || x.previous.at(-1)!.at < Date.now() - 90000)
                    saveMaster(x, v)
                  else {
                    x.master = v
                    x.base++
                  }
                })
              }
            />
            <div className="between stickyFoot">
              <small>{status}</small>
              <button className="primary" onClick={close}>
                <Check />
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === 'import' && (
        <Import
          close={close}
          save={(v) => {
            if (!has || confirm('Replace master and keep a recovery checkpoint?')) {
              update((x) => {
                saveMaster(x, v)
                x.current = ''
                x.index = 0
              }, 'Master saved')
              reset()
            }
          }}
        />
      )}
      {(modal === 'confirm' || modal === 'criteria') && (
        <Criteria
          profile={s.master}
          initial={modal === 'criteria' ? g!.job : s.brief}
          close={close}
          editing={modal === 'criteria'}
          submit={(job) => {
            if (modal === 'criteria') {
              update((x) => {
                current(x)!.job = job
                current(x)!.title = job.title || g!.title
              }, 'All versions rescored')
              reset()
            } else if (!has) {
              update((x) => (x.brief = job))
              master()
              say('Add your details, then review the job again.')
            } else create(job)
          }}
        />
      )}
      {modal === 'export' && (
        <Export
          p={p}
          cacheKey={pdfKey}
          compiled={compiled}
          onPdf={(data) => setResult({ key: pdfKey, data })}
          close={close}
          cut={(id) => {
            const v = structuredClone(p)
            v.entries.forEach((e) =>
              parts(e).forEach((a) => (a.bullets = a.bullets.filter((l) => l.id !== id))),
            )
            change(v)
          }}
        />
      )}
      {modal === 'library' && <Library {...{ s, update, reset, close, start }} />}
      {(modal === 'history' || modal === 'masterHistory') && (
        <Timeline {...{ s, update, close }} master={modal === 'masterHistory'} />
      )}
      {modal === 'compare' && <Compare {...{ s, update, close }} />}
      {modal === 'settings' && <Preferences {...{ s, update, close, account, status, sync }} />}
      <div role="status" aria-live="polite">
        {notice && (
          <div className="toast">
            {notice}
            {canUndo && <button onClick={() => travel(true)}>Undo</button>}
          </div>
        )}
      </div>
    </div>
  )
}
