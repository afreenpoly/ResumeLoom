import { useState, useMemo } from 'react'
import { Plus, X, Check, Lock, LockOpen } from 'lucide-react'
import {
  type Store,
  type Job,
  type Criterion,
  type Line,
  uid,
  lines,
  parts,
  type Profile,
} from './model'
import {
  destinations,
  addExample,
  assess,
  approaches,
  score,
  measure,
  writingIssues,
  pattern,
} from './engine'
import { active, current, checkpoint } from './repo'
import { type Update } from './useWork'
import { Field, Modal, Select } from './controls'
import { analyze } from './Import'
import R from './rules.json'
import { Enhanced } from './Enhanced'
const kinds = ['Required', 'Preferred', 'Responsibility', 'Context'] as const
const labels = {
  Required: 'Must-have skills',
  Preferred: 'Nice to have',
  Responsibility: 'Day-to-day work',
  Context: 'Background',
}
const ask = (c: Criterion) =>
  c.label === 'Adobe Analytics implementation'
    ? 'Which Adobe Analytics variables or events did you set up, if any?'
    : c.label === 'Adobe Target debugging'
      ? 'Have you debugged an Adobe Target activity? What did you check or fix?'
      : 'Have you used ' + c.label + '? What did you do and what changed?'
function Example({
  c,
  p,
  on,
  save,
  scope,
}: {
  c: Criterion
  p: Profile
  on: (v: Partial<Criterion>) => void
  save: (v: Criterion) => void
  scope: string
}) {
  const places = destinations(p)
  const words = c.label
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3)
  const affinity = (t: string) => words.filter((w) => t.toLowerCase().includes(w)).length
  places.sort((a, b) => affinity(b.text) - affinity(a.text))
  const destination = c.destination || places[0]?.id || 'separate'
  return (
    <div className="inset">
      <strong>{ask(c)}</strong>
      <label>
        Where did you do this?
        <select value={destination} onChange={(e) => on({ destination: e.target.value })}>
          {places.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
          <option value="separate">Separate project named {c.label}</option>
        </select>
      </label>
      <Field
        name="Resume bullet"
        area
        value={c.proof}
        hint="Describe your own contribution. Include the tool and the outcome, if known."
        on={(proof) => on({ proof })}
      />
      <small>Your wording will appear in {scope}. Only include work you actually did.</small>
      <button
        className="outline"
        disabled={!c.proof.trim()}
        onClick={() => save({ ...c, destination, answer: 'Confirmed example', review: false })}
      >
        <Check />
        Add this example
      </button>
    </div>
  )
}
export function Criteria({
  initial,
  submit,
  editing,
  close,
  profile,
}: {
  initial: Job
  submit: (j: Job) => void
  editing: boolean
  close: () => void
  profile: Profile
}) {
  const [job, set] = useState(initial)
  const [source, remember] = useState(initial.description)
  const [step, next] = useState(false)
  const [activeId, select] = useState('')
  const [notice, say] = useState('')
  const patch = (id: string, v: Partial<Criterion>) =>
    set({ ...job, criteria: job.criteria.map((c) => (c.id === id ? { ...c, ...v } : c)) })
  const usable = job.criteria.filter((c) => c.label.trim())
  const focus = usable.find((c) => c.id === activeId)
  const matches = useMemo(
    () => job.criteria.map((c) => assess(c, profile, profile)),
    [job.criteria, profile],
  )
  const gaps = matches
    .filter((m) => m.label.trim() && m.value < 1)
    .sort((a, b) => b.value - a.value)
  const confirmed = usable.filter((c) => c.answer === 'Confirmed example')
  const canAsk = !!(profile.name || profile.entries.length) && !editing
  function move(v: boolean) {
    next(v)
    say('')
    select(
      v
        ? gaps.find((m) => m.answer !== 'Confirmed example' && m.kind === 'Required')?.id || ''
        : '',
    )
    document.querySelector('.modal')?.scrollTo(0, 0)
  }
  const draft = usable.find((c) => c.answer === 'Writing' && c.proof.trim())
  return (
    <Modal title={step ? 'Add your experience' : editing ? 'Edit job' : 'Review job'} close={close}>
      <div className="stack jobReview">
        {!step ? (
          <>
            {canAsk && <small>Step 1 of 2 · Job details</small>}
            <div className="fields">
              <Field name="Job title" value={job.title} on={(title) => set({ ...job, title })} />
              <Field
                name="Company (optional)"
                hint="Leave blank if unknown"
                value={job.company}
                on={(company) => set({ ...job, company })}
              />
            </div>
            <details>
              <summary>View or edit job description</summary>
              <textarea
                aria-label="Job description"
                maxLength={60000}
                value={job.description}
                onChange={(e) => set({ ...job, description: e.target.value })}
              />
              <button
                className="link"
                onClick={async () => {
                  if (
                    !job.description.trim() ||
                    !confirm('Read the job again? This replaces the title, company and skill list.')
                  )
                    return
                  try {
                    const v = await analyze(job.description)
                    set(v)
                    remember(v.description)
                    select('')
                    say('')
                  } catch {
                    say('Could not read the job. Edit the list below.')
                  }
                }}
              >
                Read job again
              </button>
            </details>
            {source !== job.description && (
              <small className="warn">
                The text changed. Choose “Read job again” to refresh the list, or keep your current
                selection.
              </small>
            )}
            {notice && <p role="alert">{notice}</p>}
            <div>
              <h3>What should your resume emphasize?</h3>
              <p>
                We found these skills and tasks in the posting. Choose one to rename it, change its
                importance or remove it. You can continue without editing.
              </p>
            </div>
            {kinds.map((k) => {
              const group = job.criteria.filter((c) => c.kind === k)
              if (!group.length) return null
              return (
                <div key={k} className="jobGroup">
                  <strong>{labels[k]}</strong>
                  <div className="row wrap">
                    {group.map((c) => (
                      <button
                        key={c.id}
                        className="skillChip"
                        aria-pressed={focus?.id === c.id}
                        onClick={() => select(activeId === c.id ? '' : c.id)}
                      >
                        {c.label || 'New skill'}
                      </button>
                    ))}
                  </div>
                  {job.criteria
                    .filter((c) => c.id === activeId && c.kind === k)
                    .map((c) => (
                      <div className="inset" key={c.id}>
                        <label>
                          Skill or task
                          <input
                            autoFocus
                            maxLength={120}
                            value={c.label}
                            onChange={(e) => patch(c.id, { label: e.target.value, review: false })}
                          />
                        </label>
                        <Select
                          name="Importance for this job"
                          value={labels[c.kind]}
                          options={Object.values(labels)}
                          on={(v) =>
                            patch(c.id, { kind: kinds.find((k) => labels[k] === v), review: false })
                          }
                        />
                        <details>
                          <summary>Where this came from</summary>
                          <p>{c.quote}</p>
                        </details>
                        <div className="between">
                          <button
                            className="link"
                            onClick={() =>
                              set({ ...job, criteria: job.criteria.filter((t) => t.id !== c.id) })
                            }
                          >
                            <X />
                            Remove
                          </button>
                          <button className="outline" onClick={() => select('')}>
                            Done
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )
            })}
            {!usable.length && (
              <p className="warn">
                Add the important skills from the posting to tailor your resume.
              </p>
            )}
            <button
              className="link"
              onClick={() => {
                const id = uid()
                select(id)
                set({
                  ...job,
                  criteria: [
                    ...job.criteria,
                    {
                      id,
                      label: '',
                      kind: 'Required',
                      quote: 'Added by you',
                      offset: 0,
                      review: false,
                      answer: '',
                      proof: '',
                    },
                  ],
                })
              }}
            >
              <Plus />
              Add skill or task
            </button>
          </>
        ) : (
          <>
            <small>Step 2 of 2 · {job.title || 'Your application'}</small>
            <div>
              <h3>What else have you worked on?</h3>
              <p>
                These skills are missing or only partly covered in your master profile. Choose a
                skill to add a real example to all three drafts. Your master stays unchanged.
              </p>
            </div>
            {!gaps.length && (
              <p>All listed skills have a match. You can still add a stronger example below.</p>
            )}
            {confirmed.map((c) => (
              <div key={c.id} className="inset">
                <strong>{c.label}</strong>
                <p>{c.proof}</p>
                <button
                  className="link"
                  onClick={() => patch(c.id, { answer: '', proof: '', destination: undefined })}
                >
                  Remove example
                </button>
              </div>
            ))}
            <label>
              Choose a skill to add an example
              <select value={activeId} onChange={(e) => select(e.target.value)}>
                <option value="">Select any skill</option>
                {usable
                  .filter((c) => c.answer !== 'Confirmed example')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </label>
            {notice && <small role="alert">{notice}</small>}
            {focus && (
              <>
                <p>{matches.find((c) => c.id === focus.id)?.why}</p>
                <Example
                  c={focus}
                  p={profile}
                  scope="all three drafts"
                  on={(v) => patch(focus.id, { ...v, answer: 'Writing' })}
                  save={(v) => {
                    patch(v.id, v)
                    select('')
                    say('')
                  }}
                />
                <button
                  className="link"
                  onClick={() => {
                    patch(focus.id, { answer: '', proof: '' })
                    select('')
                    say('')
                  }}
                >
                  Skip this skill
                </button>
              </>
            )}
            {kinds.map((k) => {
              const group = gaps.filter((m) => m.kind === k && m.answer !== 'Confirmed example')
              if (!group.length) return null
              return (
                <div className="jobGroup" key={k}>
                  <strong>{labels[k]}</strong>
                  <div className="row wrap">
                    {group.map((c) => (
                      <button
                        className="skillChip"
                        key={c.id}
                        aria-pressed={activeId === c.id}
                        onClick={() => {
                          select(c.id)
                          document.querySelector('.modal')?.scrollTo(0, 0)
                        }}
                      >
                        {c.label}
                        {c.value > 0 ? ' · Partial' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
            <small>
              Leave anything else blank. We’ll use only your profile and examples you add.
            </small>
          </>
        )}
        <div className="stickyFoot between">
          {step && (
            <button className="link" onClick={() => move(false)}>
              Back
            </button>
          )}
          <button
            className="primary"
            disabled={!usable.length}
            onClick={() => {
              if (canAsk && !step) {
                move(true)
                return
              }
              if (draft?.proof.trim()) {
                select(draft.id)
                document.querySelector('.modal')?.scrollTo(0, 0)
                say('Add or skip this example first.')
                return
              }
              submit({
                ...job,
                criteria: usable.map((c) => ({
                  ...c,
                  label: c.label.trim(),
                  review: false,
                  answer: c.answer === 'Writing' ? '' : c.answer,
                })),
              })
            }}
          >
            {editing
              ? 'Save and rescore'
              : !canAsk
                ? 'Continue to profile'
                : step
                  ? 'Generate three resumes'
                  : 'Continue to experience'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
type Report = ReturnType<typeof score>
const fmt = (n: number | null) => (n === null ? 'Add details' : Math.round(n) + '/100')
export function Review({
  s,
  update,
  report,
  editing,
  selected,
  choose,
  cid,
  openJob,
  edit,
}: {
  s: Store
  update: Update
  report: Report
  editing: boolean
  selected: string
  choose: (id: string) => void
  cid: string
  openJob: () => void
  edit: () => void
}) {
  const g = current(s)!,
    d = active(s)!,
    j = g.job
  const gaps = report.matches
    .filter((m) => m.value < 1 || m.pending)
    .sort((a, b) => +(b.kind === 'Required') - +(a.kind === 'Required') || b.value - a.value)
  const c = report.matches.find((m) => m.id === cid)
  const [more, expand] = useState(false)
  const available = lines(d.data)
  const [chosen, set] = useState('')
  const chooseLine =
    available.find((l) => l.id === (chosen || selected)) ||
    available.find(
      (l) => writingIssues(l.text, s.prefs).length && !d.decisions.includes(l.id + l.text),
    ) ||
    available[0]
  const relevant = c ? [c, ...gaps.filter((m) => m !== c).slice(0, 2)] : gaps.slice(0, 2)
  function answer(patch: Partial<Criterion>) {
    update((x) =>
      Object.assign(
        current(x)!.job.criteria.find((a) => a.id === cid)!,
        patch,
      ),
    )
  }
  return (
    <>
      <div className="between">
        <h2>{editing ? 'Review draft' : j.general ? 'General resume' : 'Job fit'}</h2>
        {!j.general && (
          <button className="link" onClick={openJob}>
            Edit job
          </button>
        )}
      </div>
      {!j.general && <p>{approaches[s.index]}</p>}
      <div className="score">
        <div className="between">
          <strong aria-live="polite">{fmt(report.overall)}</strong>
          <span>Internal estimate {report.pending ? '· Provisional' : ''}</span>
        </div>
        <div className="between">
          {!j.general && (
            <span>
              Job match<b>{fmt(report.match)}</b>
            </span>
          )}
          <span>
            Resume quality<b>{fmt(report.quality)}</b>
          </span>
          <span>
            ATS format<b>{fmt(report.ats)}</b>
          </span>
        </div>
        <details>
          <summary>How your score is calculated</summary>
          {report.components
            .filter((a) => a.count)
            .map((a) => (
              <details key={a.name}>
                <summary>
                  {a.name} · {Math.round((100 * a.sum) / a.count)}% · weight {a.weight}
                </summary>
                {a.checks.map((x, i) => (
                  <p key={i}>
                    {x.value === 1 ? '✓' : x.value > 0 ? 'Partial' : 'Check'} · {x.why}
                  </p>
                ))}
              </details>
            ))}
          <small>
            Each category contributes according to its weight. We skip empty categories. A partial
            match earns half credit for a job skill.
          </small>
        </details>
      </div>
      <details>
        <summary>What does ATS format mean?</summary>
        <p>
          An applicant tracking system (ATS) reads resume text. ResumeLoom checks your contact
          information, section names, dates and text automatically. Fix any flagged items in Edit.
          This estimates readability for applicant tracking systems. Employers use different
          software and scoring rules.
        </p>
        {report.components[4].checks.map((x, i) => (
          <p key={i}>
            {x.value ? '✓' : 'Check'} {x.why}
          </p>
        ))}
      </details>
      {gaps.some((m) => m.kind === 'Required') && (
        <p className="warn">
          {gaps.filter((m) => m.kind === 'Required').length} must-have skills need more evidence.
          Select a skill below to see what’s missing or add an example.
        </p>
      )}
      {editing && (
        <>
          <h3>Refine a bullet</h3>
          {chooseLine ? (
            <>
              <label>
                Current bullet
                <select value={chooseLine.id} onChange={(e) => set(e.target.value)}>
                  {available.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.text.slice(0, 50)}
                    </option>
                  ))}
                </select>
              </label>
              <Suggestion
                key={chooseLine.id + chooseLine.text}
                {...{ s, update, report }}
                line={chooseLine}
              />
            </>
          ) : (
            <button className="outline" onClick={edit}>
              Add a bullet in Edit
            </button>
          )}
        </>
      )}
      {!j.general && (
        <>
          <details>
            <summary>Job description</summary>
            <pre>{j.description}</pre>
          </details>
          <div className="between">
            <h3>{more ? 'Checklist' : gaps.length ? 'Top gaps' : 'Requirements'}</h3>
            <button className="link" onClick={() => expand(!more)}>
              {more ? 'Show fewer' : 'Show all (' + report.matches.length + ')'}
            </button>
          </div>
          {(more || !gaps.length ? report.matches : relevant).map((m) => (
            <div key={m.id}>
              <button
                className="criterion between"
                aria-pressed={cid === m.id}
                onClick={() => choose(m.id)}
              >
                <span>
                  {m.label}
                  <small>{labels[m.kind]}</small>
                </span>
                <span className="tag">{m.status}</span>
              </button>
              {cid === m.id && (
                <div className="stack inset">
                  <details>
                    <summary>From the job posting</summary>
                    <p>{m.quote}</p>
                  </details>
                  <p>{m.why}</p>
                  <Example
                    key={d.id + m.id}
                    c={{ ...m, proof: m.answer === 'Confirmed example' ? '' : m.proof }}
                    p={d.data}
                    on={(v) => answer({ ...v, answer: 'Writing' })}
                    scope="this draft only"
                    save={(v) =>
                      update((x) => {
                        const draft = active(x)!
                        checkpoint(draft, 'Before adding an example')
                        addExample(draft.data, v)
                        const field = current(x)!.job.criteria.find((t) => t.id === v.id)!
                        field.proof = ''
                        field.answer = ''
                        field.review = false
                      }, 'Example added to this draft')
                    }
                  />
                  <button className="link" onClick={edit}>
                    Edit my facts
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </>
  )
}
function Suggestion({
  s,
  update,
  report,
  line,
}: {
  s: Store
  update: Update
  report: Report
  line: Line
}) {
  const d = active(s)!,
    job = current(s)!.job,
    src = line.text
  const [text, set] = useState(() =>
    src
      .trim()
      .replace(/\bteh\b/gi, 'the')
      .replace(/\brecieve\b/gi, 'receive')
      .replace(/\bmanagment\b/gi, 'management')
      .replace(/\bsuccesful\b/gi, 'successful')
      .replace(/\bacheived\b/gi, 'achieved')
      .replace(/\butili[sz]ed\b/gi, 'used')
      .replace(/\ba total of\s+/gi, '')
      .replace(/\bwas able to\b/gi, 'could')
      .replace(/\s+/g, ' ')
      .replace(/\b(in order to|so as to)\b/gi, 'to')
      .replace(/([^.!?])$/, '$1.'),
  )
  const [note, remember] = useState(line.evidence)
  const denied = d.decisions.includes(line.id + src),
    parent = d.data.entries.find((e) => parts(e).some((a) => a.bullets.includes(line)))
  const locked = line.locked || parent?.locked
  const issues = writingIssues(src, s.prefs)
  const copy = structuredClone(d.data)
  lines(copy).find((l) => l.id === line.id)!.text = text
  const next = score(copy, s.master, job, s.prefs)
  const delta =
    next.overall !== null && report.overall !== null ? Math.round(next.overall - report.overall) : 0
  function patch(f: (l: Line) => void, message: string) {
    update((x) => {
      const a = active(x)!
      checkpoint(a, 'Before ' + message)
      f(lines(a.data).find((l) => l.id === line.id)!)
    }, message)
  }
  return (
    <div className="stack inset">
      <div className="between">
        <strong>Original</strong>
        <button
          className="link"
          disabled={parent?.locked}
          onClick={() => patch((l) => (l.locked = !l.locked), locked ? 'Unlocked' : 'Locked')}
        >
          {locked ? <Lock /> : <LockOpen />}
          {locked ? 'Unlock' : 'Lock'}
        </button>
      </div>
      <p>{src}</p>
      <small>Evidence · {line.evidence || parent?.name || 'Your entry'}</small>
      <small>
        Matches ·{' '}
        {job.criteria
          .filter((c) => pattern(c.label).test(src))
          .map((c) => c.label)
          .join(', ') || 'No explicit requirement'}
      </small>
      {denied ? (
        <p>Dismissed for this revision.</p>
      ) : (
        !locked && (
          <>
            <p>{issues.join('. ') || 'Review scope, outcome and punctuation.'}</p>
            <Field name="Proposed edit" value={text} on={set} area />
            {text === src && (
              <small>
                No automatic wording change. Add a supported outcome or edit the line above.
              </small>
            )}
            {note && <Field name="Source for this edit" value={note} on={remember} area />}
            <details>
              <summary>Discover an achievement</summary>
              <Discovery
                src={src}
                insert={(v, n) => {
                  set(v)
                  remember(n)
                }}
              />
            </details>
            <Enhanced {...{ s, src }} propose={set} />
            <small>
              Estimated score · {fmt(report.overall)} → {fmt(next.overall)} ({delta > 0 ? '+' : ''}
              {delta}). Recheck the PDF after changes.
            </small>
            <div className="row">
              <button
                className="primary"
                disabled={!text.trim() || text === src}
                onClick={() => {
                  if (
                    /assisted|supported|helped/i.test(src) &&
                    /^led\b/i.test(text) &&
                    !confirm('Did you personally lead this work?')
                  )
                    return
                  patch(
                    (l) => Object.assign(l, { text, manual: true, evidence: note }),
                    'Edit accepted · ' + (delta > 0 ? '+' : '') + delta + ' points',
                  )
                }}
              >
                Accept edit
              </button>
              <button
                className="outline"
                onClick={() =>
                  update((x) => active(x)!.decisions.push(line.id + src), 'Suggestion rejected')
                }
              >
                Reject
              </button>
            </div>
          </>
        )
      )}
    </div>
  )
}
function Discovery({ src, insert }: { src: string; insert: (text: string, note: string) => void }) {
  const [method, guide] = useState('XYZ'),
    [action, act] = useState(''),
    [outcome, result] = useState(''),
    [mode, set] = useState('Qualitative'),
    [a, before] = useState(''),
    [b, after] = useState(''),
    [unit, u] = useState('minutes'),
    [unit2, v] = useState('minutes'),
    [qual, q] = useState(''),
    [step, advance] = useState(0)
  const prompt =
    Object.entries(R.questions).find(([k]) => src.toLowerCase().includes(k.toLowerCase()))?.[1] ||
    R.questions.default
  let calculation: ReturnType<typeof measure> | undefined,
    err = ''
  if (mode === 'Before / after' && a && b)
    try {
      calculation = measure(+a, +b, unit, unit2)
    } catch (e) {
      err = String(e)
    }
  const units = ['seconds', 'minutes', 'hours', '%', 'count', 'cost']
  const value = calculation ? outcome + ' ' + calculation.text : outcome
  const proposal = (mode === 'Goal only' ? R.templates.goal : R.templates.result)
    .replace('{action}', action)
    .replace(
      '{outcome}',
      [qual || (mode === 'Approximate' ? 'approximately' : ''), value].filter(Boolean).join(' '),
    )
  return (
    <div className="stack">
      <Select name="Interview guide" value={method} options={['XYZ', 'STAR']} on={guide} />
      {!step ? (
        <>
          <p>
            {method === 'STAR'
              ? 'What situation or task needed your help? What did you do?'
              : prompt}
          </p>
          <Field
            name={
              method === 'STAR'
                ? 'Situation, task and your action'
                : 'What did you accomplish and how?'
            }
            value={action}
            on={act}
          />
          <div className="row">
            <button className="link" onClick={() => advance(1)}>
              Next
            </button>
            <button
              className="link"
              onClick={() => {
                act(src.replace(/\.$/, ''))
                advance(1)
              }}
            >
              Skip
            </button>
          </div>
        </>
      ) : (
        <>
          <Select
            name="What changed?"
            value={mode}
            options={['Qualitative', 'Exact', 'Approximate', 'Before / after', 'Goal only']}
            on={set}
          />
          <p>How do you know? Keep goals, test results and live outcomes distinct.</p>
          <Field
            name={mode === 'Before / after' ? 'Metric name' : 'Outcome or goal'}
            value={outcome}
            on={result}
          />
          <Field name="Qualifier or source" hint="about, in test data…" value={qual} on={q} />
          {mode === 'Before / after' && (
            <>
              <div className="fields">
                <Field type="number" name="Before" value={a} on={before} />
                <Select name="Unit before" options={units} value={unit} on={u} />
                <Field type="number" name="After" value={b} on={after} />
                <Select name="Unit after" options={units} value={unit2} on={v} />
              </div>
              <small>{err || calculation?.formula}</small>
            </>
          )}
          <p>{proposal}</p>
          <button
            className="outline"
            disabled={!action || !outcome || (mode === 'Before / after' && !calculation)}
            onClick={() => {
              if (confirm('Confirm this statement and its source?'))
                insert(
                  proposal,
                  [
                    src,
                    ...(calculation ? [a, unit, '→', b, unit2, calculation.formula] : []),
                    qual,
                  ].join(' '),
                )
            }}
          >
            Confirm proposal
          </button>
          <button className="link" onClick={() => advance(0)}>
            I don't know · go back
          </button>
        </>
      )}
    </div>
  )
}
