import { useState } from 'react'
import { z } from 'zod'
import type { Store } from './model'
import { active, current } from './repo'
import { parts, skill } from './model'
import { Field, Select } from './controls'
import { endpoint } from './repo'
let secret = ''
export function clearKey() {
  secret = ''
}
const providers = ['OpenAI', 'Gemini'].filter((v) =>
  import.meta.env.VITE_PROVIDERS?.split(',').includes(v),
)
export function redact(src: string, s: Store) {
  const p = active(s)!.data
  let value = src.replace(/https?:\/\/\S+|\S+@\S+|(?:\+?\d[\s().-]*){7,}/gi, '[private]')
  for (const word of [
    p.name,
    p.location,
    current(s)!.job.company,
    ...p.entries
      .filter((e) => !skill(e))
      .flatMap((e) => [e.location, ...parts(e).map((a) => a.name)]),
  ].filter(Boolean))
    value = value.replaceAll(
      new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
      '[private]',
    )
  return value
}
export function Enhanced({
  s,
  src,
  propose,
}: {
  s: Store
  src: string
  propose: (v: string) => void
}) {
  const [provider, pick] = useState(providers[0]),
    [mode, set] = useState('Rewrite'),
    [consent, agree] = useState(false),
    [answer, show] = useState(''),
    [error, fail] = useState(''),
    [reply, explain] = useState('')
  if (!provider) return <small>Standard mode · optional providers are disabled.</small>
  const content = redact(src, s),
    instructions = redact(s.prefs.useInstructions ? s.prefs.instructions : '', s)
  const payload = {
    provider,
    mode,
    source: 'line-1',
    content,
    instructions,
    reply: redact(reply, s),
  }
  const unsafe =
    /\[private\]|@|https?:|confidential|secret|password|api.key|client:|(?:\d[\s.-]*){7,}/i.test(
      JSON.stringify(payload),
    )
  const unsupported =
    answer
      .match(/[\p{L}\d%+#.-]+/gu)
      ?.filter((w) => !JSON.stringify(payload).toLowerCase().includes(w.toLowerCase())) || []
  async function send() {
    agree(false)
    fail('')
    show('')
    try {
      const res = await fetch(endpoint + '/enhance', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
        signal: AbortSignal.timeout(30000),
      })
      if (!res.ok)
        throw Error(
          res.status === 429
            ? 'Quota exhausted.'
            : res.status === 401
              ? 'Check your key.'
              : 'Provider unavailable or unsafe payload.',
        )
      const data = z
        .strictObject({ source: z.literal('line-1'), text: z.string().min(1).max(1400) })
        .parse(await res.json())
      if (secret && data.text.includes(secret)) throw Error('Invalid response.')
      show(data.text)
    } catch (e) {
      fail(
        e instanceof Error && e.message.length < 100
          ? e.message
          : 'Invalid response. Your draft is unchanged.',
      )
    }
  }
  return (
    <details>
      <summary>Enhanced mode</summary>
      <div className="stack">
        <Select
          name="Provider"
          value={provider}
          options={providers}
          on={(v) => {
            pick(v)
            clearKey()
            agree(false)
            show('')
          }}
        />
        <Select
          name="Action"
          value={mode}
          options={['Rewrite', 'Ask a question', 'Suggest summary', 'Suggest requirement']}
          on={(v) => {
            set(v)
            show('')
            agree(false)
          }}
        />
        <Field
          name="Context or reply"
          value={reply}
          on={(v) => {
            explain(v)
            agree(false)
            if (mode !== 'Ask a question') show('')
          }}
        />
        <label>
          Session key
          <input
            key={provider}
            autoComplete="off"
            type="password"
            defaultValue={secret}
            onChange={(e) => {
              secret = e.target.value
              agree(false)
            }}
          />
        </label>
        <p>
          Your key and this request go through {endpoint} to {provider}. Provider charges may apply.
          Gemini requires an eligible paid professional project.
        </p>
        <pre>{JSON.stringify(payload, null, 2)}</pre>
        {unsafe ? (
          <p className="error">Remove identifying or sensitive content before requesting.</p>
        ) : (
          <label>
            <input type="checkbox" checked={consent} onChange={(e) => agree(e.target.checked)} />I
            am eligible, reviewed this payload, authorize this request and confirm it contains no
            private or confidential information.
          </label>
        )}
        <button className="outline" disabled={!consent || unsafe} onClick={send}>
          Send once
        </button>
        {error && <p role="alert">{error}</p>}
        {answer && (
          <>
            <p>{answer}</p>
            {!!unsupported.length && (
              <p className="warn">
                Verify new claims, names, dates and terms · {unsupported.join(', ')}
              </p>
            )}
            {mode === 'Rewrite' && (
              <button
                className="link"
                disabled={unsupported.some((w) => /\d|led|managed|owned/i.test(w))}
                onClick={() => propose(answer)}
              >
                Review against original
              </button>
            )}
          </>
        )}
      </div>
    </details>
  )
}
