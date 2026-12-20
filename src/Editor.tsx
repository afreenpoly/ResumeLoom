import { useState } from 'react'
import { Eye, EyeOff, GripVertical, Plus } from 'lucide-react'
import {
  type Profile,
  type Entry,
  type Assignment,
  item,
  sections,
  task,
  bullet,
  skill,
  validDate,
  validURL,
  links,
  ordered,
  parts,
} from './model'
import { Field, Select, Move } from './controls'
export function Editor({
  p,
  on,
  focus = '',
  review = false,
}: {
  p: Profile
  on: (p: Profile) => void
  focus?: string
  review?: boolean
}) {
  const [opened, expand] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(p.entries.map((e) => [e.id, focus === e.id || !e.name])),
  )
  const [kind, setKind] = useState(sections[0]),
    [drag, setDrag] = useState(-1)
  const change = (f: (a: Profile) => void) => {
    const next = structuredClone(p)
    f(next)
    on(next)
  }
  const move = <T,>(a: T[], i: number, d: number) => a.splice(i + d, 0, ...a.splice(i, 1))
  const update = (i: number, fn: (e: Entry) => void) => change((x) => fn(x.entries[i]))
  function identity(
    k: keyof Omit<Profile, 'entries'>,
    name: string,
    hint = '',
    area = false,
    error = '',
  ) {
    return (
      <Field
        name={name}
        value={p[k]}
        hint={hint}
        area={area}
        on={(v) => change((x) => (x[k] = v))}
        error={error}
      />
    )
  }
  function assignment(a: Assignment, i: number, j: number) {
    const go = (f: (a: Assignment) => void) => update(i, (e) => f(parts(e)[j]))
    return (
      <div key={a.id} className={j ? 'inset' : 'stack'}>
        {j > 0 && (
          <>
            <div className="between">
              <strong>
                Assignment {j} · {a.role || 'New role'}
              </strong>
              <Move
                index={j - 1}
                length={p.entries[i].assignments.length}
                move={(d) => update(i, (e) => move(e.assignments, j - 1, d))}
                remove={() => {
                  if (a.bullets.some((l) => l.locked))
                    return alert('Unlock bullets before removing this assignment.')
                  update(i, (e) => e.assignments.splice(j - 1, 1))
                }}
              />
            </div>
            <Field name="Client description" value={a.name} on={(v) => go((x) => (x.name = v))} />
            <Field name="Assignment role" value={a.role} on={(v) => go((x) => (x.role = v))} />
            <Field name="Technology stack" value={a.tools} on={(v) => go((x) => (x.tools = v))} />
          </>
        )}
        {a.bullets.map((l, k) => (
          <div key={l.id}>
            <div className="between">
              <strong>Bullet {k + 1}</strong>
              <Move
                index={k}
                length={a.bullets.length}
                locked={l.locked}
                toggle={() => go((x) => (x.bullets[k].locked = !l.locked))}
                move={(d) => go((x) => move(x.bullets, k, d))}
                remove={() => go((x) => x.bullets.splice(k, 1))}
              />
            </div>
            <textarea
              maxLength={3000}
              aria-label={'Bullet ' + (k + 1)}
              placeholder="What did you do and what changed?"
              disabled={l.locked}
              value={l.text}
              onChange={(ev) =>
                go((x) => Object.assign(x.bullets[k], { text: ev.target.value, manual: true }))
              }
            />
            <Field
              name="Evidence (private note)"
              value={l.evidence}
              disabled={l.locked}
              on={(v) => go((x) => (x.bullets[k].evidence = v))}
            />
          </div>
        ))}
        <button className="link" onClick={() => go((x) => x.bullets.push(bullet()))}>
          <Plus />
          Add bullet
        </button>
      </div>
    )
  }
  return (
    <div className="stack editor">
      <details open={!focus}>
        <summary>Personal details</summary>
        <div className="stack">
          {identity('name', 'Full name', 'Maya Bennett')}
          {identity('headline', 'Headline', 'Product Designer')}
          <div className="fields">
            {identity(
              'email',
              'Email',
              'you@example.com',
              false,
              p.email && !/^\S+@\S+\.\S+$/.test(p.email) ? 'Check email' : '',
            )}
            {identity('phone', 'Phone', '+91 …')}
          </div>
          {identity('location', 'Location', 'City, Country')}
          {identity(
            'links',
            'Links · label | URL, one per line',
            'Portfolio | https://example.org',
            true,
            links(p).some((l) => !validURL(l.url)) ? 'Use a full https:// link' : '',
          )}
          {p.summary && identity('summary', 'Summary', 'A brief introduction', true)}
        </div>
      </details>
      {ordered(p).length > 1 && (
        <details>
          <summary>Arrange sections</summary>
          {ordered(p).map((s, i, all) => (
            <div className="between" key={s}>
              <span>{s}</span>
              <div className="row compact">
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    className="icon"
                    title={d < 0 ? 'Move section up' : 'Move section down'}
                    disabled={!all[i + d]}
                    onClick={() =>
                      change((x) => {
                        move(all, i, d)
                        x.entries.sort((a, b) => all.indexOf(a.section) - all.indexOf(b.section))
                      })
                    }
                  >
                    {d < 0 ? '↑' : '↓'}
                  </button>
                ))}
                <button
                  title="Toggle section"
                  className="icon"
                  onClick={() =>
                    change((x) => {
                      const hide = x.entries.some((e) => e.section === s && !e.hidden)
                      x.entries.forEach((e) => {
                        if (
                          e.section === s &&
                          !e.locked &&
                          !parts(e).some((a) => a.bullets.some((l) => l.locked))
                        )
                          e.hidden = hide
                      })
                    })
                  }
                >
                  <Eye />
                </button>
              </div>
            </div>
          ))}
        </details>
      )}
      {p.entries.map((e, i) => {
        const field = (
          k: 'name' | 'role' | 'location' | 'url' | 'note' | 'start' | 'end' | 'tools' | 'section',
          name: string,
          hint = '',
          error = '',
        ) => (
          <Field
            name={name}
            value={e[k]}
            on={(v) =>
              update(i, (x) => {
                x[k] = v
                if (['start', 'end', 'tools'].includes(k)) x.fullPeriod = false
              })
            }
            hint={hint}
            error={error}
          />
        )
        const project = e.section === sections[3],
          award = e.section === 'Honors & Awards',
          cert = e.section === 'Certifications'
        const work = e.section === sections[0],
          edu = e.section === 'Education',
          skills = skill(e),
          protectedLine = parts(e).some((a) => a.bullets.some((l) => l.locked))
        return (
          <details
            key={e.id}
            open={opened[e.id] ?? true}
            onToggle={(event) => {
              const flag = event.currentTarget.open
              expand((x) => ({ ...x, [e.id]: flag }))
            }}
            className={review ? 'uncertain' : ''}
            onDragOver={(ev) => ev.preventDefault()}
            onDrop={() => {
              if (drag >= 0 && !p.entries[drag].locked)
                change((x) => move(x.entries, drag, i - drag))
              setDrag(-1)
            }}
          >
            <summary>
              <span draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(-1)}>
                <GripVertical />
              </span>
              {e.name || 'New entry'}{' '}
              <small>
                {e.hidden ? 'Hidden · ' : ''}
                {e.section}
                {work && e.assignments.length > 0 && ' · ' + e.assignments.length + ' assignments'}
                {edu && e.note && ' · ' + e.note}
              </small>
            </summary>
            <div className="between">
              <button
                className="link"
                disabled={e.locked || protectedLine}
                onClick={() => update(i, (x) => (x.hidden = !x.hidden))}
              >
                {e.hidden ? <EyeOff /> : <Eye />}
                {e.hidden ? 'Show' : 'Hide'}
              </button>
              <Move
                index={i}
                length={p.entries.length}
                locked={e.locked}
                toggle={() => update(i, (x) => (x.locked = !x.locked))}
                move={(d) => change((x) => move(x.entries, i, d))}
                remove={() => {
                  if (protectedLine) return alert('Unlock protected bullets first.')
                  change((x) => x.entries.splice(i, 1))
                }}
              />
            </div>
            <fieldset className="stack" disabled={e.locked}>
              <Select
                name="Section"
                value={sections.includes(e.section) ? e.section : 'Custom'}
                options={sections}
                on={(v) => update(i, (x) => (x.section = v))}
              />
              {(!sections.includes(e.section) || e.section === 'Custom') &&
                field('section', 'Custom heading')}
              {field(
                'name',
                work ? 'Employer' : edu ? 'Institution' : skills ? 'Skill group' : 'Title',
                skills ? 'Tools' : '',
              )}
              {(!(award || project) || e.role) &&
                field(
                  'role',
                  work
                    ? 'Official position'
                    : edu
                      ? 'Qualification'
                      : skills
                        ? 'Skills'
                        : cert
                          ? 'Issuer'
                          : 'Role or issuer',
                  skills ? 'Excel, Tableau' : '',
                )}
              {!skills && (
                <>
                  {(!(award || project) || e.start || e.end) && (
                    <div className="fields">
                      {field('start', 'Start', 'Jan 2023')}
                      {field('end', 'End', 'Present')}
                    </div>
                  )}
                  {!validDate(e) && (
                    <small className="error">
                      Check date order. Use Jan 2023, 2023-01, 2023 or Present.
                    </small>
                  )}
                  {(work || edu || e.location || !(award || project || cert)) &&
                    field('location', 'Location')}
                  {(e.tools || !(work || edu || award || cert)) &&
                    field('tools', 'Technology stack')}
                  {(work || e.section === 'Internships') && e.tools && (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!e.fullPeriod}
                        onChange={(ev) => update(i, (x) => (x.fullPeriod = ev.target.checked))}
                      />
                      I used all these tools throughout these dates
                    </label>
                  )}
                  {(e.url || !(work || edu || award)) &&
                    field(
                      'url',
                      'Project or credential link',
                      'https://…',
                      e.url && !validURL(e.url) ? 'Check URL' : '',
                    )}
                  {(edu || e.note || !(work || award || project || cert)) &&
                    field('note', edu ? 'Grade · CGPA or percentage' : 'Additional detail')}
                </>
              )}
              {parts(e).map((a, j) =>
                j ||
                a.bullets.length ||
                !(edu || award || cert || skills || (work && e.assignments.length))
                  ? assignment(a, i, j)
                  : null,
              )}
              {work && (
                <button
                  className="outline"
                  onClick={() => update(i, (x) => x.assignments.push(task()))}
                >
                  Add client assignment
                </button>
              )}
              <div className="row wrap">
                <button
                  className="link"
                  disabled={protectedLine || !e.bullets.length}
                  onClick={() =>
                    change((x) => {
                      const a = x.entries[i]
                      x.entries.splice(
                        i + 1,
                        0,
                        item(e.section, '', '', [], {
                          bullets: a.bullets.splice(Math.floor(a.bullets.length / 2)),
                        }),
                      )
                    })
                  }
                >
                  Split entry
                </button>
                {i > 0 && (
                  <button
                    className="link"
                    disabled={protectedLine || p.entries[i - 1].locked}
                    onClick={() =>
                      change((x) => {
                        const a = x.entries[i - 1]
                        a.bullets.push(
                          bullet(
                            [e.name, e.role, e.location, e.start, e.end, e.tools, e.url, e.note]
                              .filter(Boolean)
                              .join(' · '),
                          ),
                          ...e.bullets,
                        )
                        a.assignments.push(...e.assignments)
                        x.entries.splice(i, 1)
                      })
                    }
                  >
                    Merge into previous
                  </button>
                )}
              </div>
            </fieldset>
          </details>
        )
      })}
      <div className="row add">
        <Select name="New section or entry" value={kind} options={sections} on={setKind} />
        <button
          className="outline"
          onClick={() => {
            change((x) => x.entries.push(item(kind)))
            setTimeout(
              () =>
                document
                  .querySelectorAll('.editor details')
                  [document.querySelectorAll('.editor details').length - 1]?.scrollIntoView({
                    block: 'center',
                  }),
              50,
            )
          }}
        >
          <Plus />
          Add entry
        </button>
      </div>
    </div>
  )
}
