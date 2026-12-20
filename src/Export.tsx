import { useEffect, useState, useRef } from 'react'
import { Download, FileCode2 } from 'lucide-react'
import { type Profile, lines, printable } from './model'
import { tex } from './render'
import { repo, type Compiled, download } from './repo'
import { quality } from './engine'
import { Modal } from './controls'
export function Export({
  p,
  cacheKey,
  compiled,
  onPdf,
  close,
  cut,
}: {
  p: Profile
  cacheKey: string
  compiled?: Compiled
  onPdf: (c: Compiled) => void
  close: () => void
  cut: (id: string) => void
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const clean = printable(p),
    name = (p.name || 'resume').replace(/[^\p{L}\d_-]/gu, '-')
  async function compile() {
    setBusy(true)
    setError('')
    try {
      const source = tex(clean)
      const { makePDF } = await import('./localPdf')
      const result = {
        source,
        ...(await makePDF(clean)),
        checks: { 'Contact text': !!(p.email || p.phone) },
      }
      onPdf(result)
      await repo
        .put(cacheKey, result)
        .catch(() => setError('PDF ready but local caching failed. Download now.'))
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  const started = useRef(false)
  useEffect(() => {
    if (!compiled && !started.current) {
      started.current = true
      void compile()
    }
  }, [])
  const cuts = p.entries
    .filter((e) => !e.locked)
    .flatMap((e) => lines({ ...p, entries: [e] }))
    .filter((l) => !l.locked)
    .sort((a, b) => quality(a.text).points - quality(b.text).points)
    .slice(0, 3)
  return (
    <Modal title="Export resume" close={close}>
      <div className="stack">
        <p>
          <b>{p.name || 'Current resume'}</b> · A4 · 11 pt
          <br />
          Both files use the visible resume fields. The PDF is generated on this device. Line breaks
          may vary slightly in LaTeX.
        </p>
        <div className="row wrap">
          <button
            className="outline"
            onClick={() => {
              try {
                download(name + '.tex', tex(clean))
              } catch (e) {
                setError(String(e))
              }
            }}
          >
            <FileCode2 />
            Download .tex
          </button>
          {compiled ? (
            <button className="primary" onClick={() => download(name + '.pdf', compiled.blob)}>
              <Download />
              Download PDF
            </button>
          ) : (
            <button className="primary" disabled={busy} onClick={compile}>
              {busy ? 'Preparing…' : error ? 'Retry PDF' : 'Create PDF'}
            </button>
          )}
        </div>
        {busy && <p role="status">Preparing your PDF…</p>}
        {error && (
          <div role="alert" className="error">
            {error}
            {/pages|margin|stranded/.test(error) &&
              cuts.map((l) => (
                <button
                  className="outline"
                  key={l.id}
                  onClick={() => {
                    if (confirm('Remove this bullet from this draft?')) {
                      cut(l.id)
                      close()
                    }
                  }}
                >
                  Remove “{l.text}”
                </button>
              ))}
          </div>
        )}
        <details>
          <summary>Compile locally</summary>Install TeX Live with latex-extra and Latin Modern. Run{' '}
          <code>pdflatex -no-shell-escape "{name}.tex"</code> in the download folder. Check layout
          and keep one or two pages.
        </details>
        {compiled && (
          <>
            <strong>
              PDF · {compiled.pages} {compiled.pages === 1 ? 'page' : 'pages'}
            </strong>
            {Object.entries(compiled.checks)
              .filter(([, ok]) => !ok)
              .map(([k]) => (
                <p className="error" key={k}>
                  Review {k.toLowerCase()} before sharing.
                </p>
              ))}
          </>
        )}
      </div>
    </Modal>
  )
}
