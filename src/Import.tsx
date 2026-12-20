import { useState } from 'react'
import { type Profile, type Job } from './model'
import { Modal } from './controls'
import { Editor } from './Editor'
function run<T>(data: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const timeout = setTimeout(() => {
      w.terminate()
      reject(Error('Timed out. Paste plain text.'))
    }, 30000)
    w.onmessage = (e) => {
      clearTimeout(timeout)
      w.terminate()
      if (e.data.error) reject(e.data.error)
      else resolve(e.data.value)
    }
    w.onerror = () => {
      clearTimeout(timeout)
      w.terminate()
      reject(Error('Unable to read. Paste plain text.'))
    }
    w.postMessage(data)
  })
}
export const analyze = (job: string) => run<Job>({ job })
export const extractFile = (file: File) =>
  file.name.toLowerCase().endsWith('.pdf')
    ? import('./importer').then((m) => m.readFile(file))
    : run<string>({ file })
export function Import({ close, save }: { close: () => void; save: (p: Profile) => void }) {
  const [text, set] = useState(''),
    [profile, edit] = useState<Profile>(),
    [unassigned, extra] = useState<string[]>([]),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  async function read(file?: File) {
    wait(true)
    fail('')
    edit(undefined)
    extra([])
    try {
      const value = file ? await extractFile(file) : text
      set(value)
      const r = await run<{ p: Profile; unassigned: string[] }>({ text: value })
      edit(r.p)
      extra(r.unassigned)
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title="Import resume" close={close} wide={!!profile}>
      <div className={profile ? 'split' : 'stack'}>
        <div className="stack">
          <p>
            Read locally. Tables, columns and line breaks can change order. Check all highlighted
            entries, links and dates before saving.
          </p>
          <label>
            PDF, DOCX or text · 6 MB
            <input
              type="file"
              disabled={busy}
              accept=".pdf,.docx,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) read(f)
              }}
            />
          </label>
          <label>
            Original text or manual paste
            <textarea
              maxLength={60000}
              value={text}
              onChange={(e) => {
                set(e.target.value)
                edit(undefined)
              }}
            />
          </label>
          <button
            className="outline"
            disabled={busy || !text.trim() || text.length > 60000}
            onClick={() => read()}
          >
            {busy ? 'Reading…' : 'Map text to fields'}
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {!!unassigned.length && (
            <div className="inset">
              Check unassigned text<pre>{unassigned.join('\n')}</pre>
            </div>
          )}
        </div>
        {profile && (
          <div>
            <Editor p={profile} on={edit} review />
            <div className="stickyFoot">
              <button className="primary" onClick={() => save(profile)}>
                Reviewed · save master
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
