import { useRef, useState } from 'react'
import {
  ArrowRight,
  Upload,
  FilePlus2,
  Paperclip,
  BriefcaseBusiness,
  FileText,
  UserRound,
  ShieldCheck,
} from 'lucide-react'
import { type Store, hasProfile } from './model'
import { sampleJob } from './demo'
import { extractFile } from './Import'
import type { Update } from './useWork'
export function Start({
  s,
  update,
  master,
  open,
  inspect,
  general,
  disabled,
  say,
}: {
  s: Store
  update: Update
  master: () => void
  open: (v: string) => void
  inspect: () => void
  general: () => void
  disabled: boolean
  say: (v: string) => void
}) {
  const has = hasProfile(s.master),
    input = useRef<HTMLInputElement>(null),
    [busy, wait] = useState(false)
  return (
    <fieldset disabled={disabled || busy} className="start">
      <h1>
        Tailor your resume
        <br />
        to the <em>job</em>
      </h1>
      <p className="sub">One master profile. Three tailored resumes.</p>
      <div className="between">
        <h3>
          <UserRound />
          Your profile
        </h3>
        {has && (
          <button className="link" onClick={master}>
            Edit profile
          </button>
        )}
      </div>
      {has ? (
        <div className="profileRow between">
          <strong>{s.master.name || 'Master profile'}</strong>
          <button className="link" onClick={() => open("import")}>Re-import resume</button>
        </div>
      ) : (
        <div className="two">
          <button className="outline" onClick={() => open('import')}>
            <Upload />
            Import resume
          </button>
          <button className="outline" onClick={master}>
            <FilePlus2 />
            Start from scratch
          </button>
        </div>
      )}
      <div className="between jobLabel">
        <h3>
          <BriefcaseBusiness />
          Job description
        </h3>
        <button
          className="link"
          onClick={() =>
            update((x) => {
              x.brief.criteria = []
              x.brief.description = sampleJob
            })
          }
        >
          Use sample
        </button>
      </div>
      <div className="jobbox">
        <textarea
          maxLength={60000}
          aria-label="Job description"
          value={s.brief.description}
          onChange={(e) =>
            update((x) => {
              x.brief.criteria = []
              x.brief.description = e.target.value
            })
          }
          placeholder="Paste the job description here…"
        />
        <div className="between">
          <button className="link" onClick={() => input.current?.click()}>
            <Paperclip />
            Upload file
          </button>
          <small>{s.brief.description.length.toLocaleString()} / 60,000</small>
        </div>
      </div>
      <input
        hidden
        type="file"
        ref={input}
        accept=".pdf,.txt,.docx"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          wait(true)
          try {
            const value = await extractFile(f)
            update((x) => {
              x.brief.criteria = []
              x.brief.description = value
            })
          } catch (e) {
            say(String(e))
          } finally {
            wait(false)
            if (input.current) input.current.value = ''
          }
        }}
      />
      <button className="primary big" onClick={inspect}>
        {busy ? 'Reading…' : 'Review job'}
        <ArrowRight />
      </button>
      <button className="general link" onClick={general}>
        <FileText />
        Create a general resume
      </button>
      <p className="privacy">
        <ShieldCheck />
        Saved in this browser. Clearing site data removes your work. Back up in Settings.
      </p>
    </fieldset>
  )
}
