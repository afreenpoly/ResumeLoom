import { useState, useRef, useEffect } from 'react'
import { Minus, Plus, Maximize2, ArrowUpRight, PanelLeft } from 'lucide-react'
import { type Profile } from './model'
import { rows } from './render'
import { pattern } from './engine'
export function Paper({
  full,
  collapse,
  p,
  highlight,
  onPick,
  example,
  useSample,
  selected,
}: {
  full: boolean
  collapse: () => void
  p: Profile
  highlight: string
  onPick: (entry: string, line: string) => void
  example: boolean
  useSample: () => void
  selected: string
}) {
  const [zoom, setZoom] = useState(100),
    ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('.chosen,mark')?.scrollIntoView({ block: 'nearest' })
  }, [highlight, selected])
  function mark(t: string) {
    if (!highlight) return t
    const re = pattern(highlight)
    return t
      .split(new RegExp('(' + re.source + ')', re.flags))
      .map((v, i) => (re.test(v) ? <mark key={i}>{v}</mark> : v))
  }
  return (
    <div className="paperPanel">
      <div className="paperBar between">
        <div className="row">
          <button
            className="icon fold"
            title={full ? 'Show sidebar' : 'Hide sidebar'}
            onClick={collapse}
          >
            <PanelLeft />
          </button>
          <strong>{example ? 'Sample resume' : 'Live preview'}</strong>
          <span className="tag">Approximate</span>
        </div>
        <div className="row compact">
          <button
            className="icon"
            title="Zoom out"
            disabled={zoom <= 70}
            onClick={() => setZoom(zoom - 10)}
          >
            <Minus />
          </button>
          <button className="zoom" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <button
            className="icon"
            title="Zoom in"
            disabled={zoom >= 180}
            onClick={() => setZoom(zoom + 10)}
          >
            <Plus />
          </button>
          <button title="Fit width" className="icon" onClick={() => setZoom(100)}>
            <Maximize2 />
          </button>
        </div>
      </div>
      <div className="surface" ref={ref}>
        <div className="page" style={{ width: zoom + '%', maxWidth: zoom * 7.25 }}>
          <article>
            {rows(p).map((r, i) => {
              const content = (
                <>
                  {r.style === 'bullet' && <span aria-hidden>•</span>}
                  <span>
                    {r.bold && r.left.includes(r.bold) ? (
                      <>
                        {mark(r.left.slice(0, r.left.indexOf(r.bold)))}
                        <b>{mark(r.bold)}</b>
                        {mark(r.left.slice(r.left.indexOf(r.bold) + r.bold.length))}
                      </>
                    ) : (
                      mark(r.left)
                    )}
                    {r.urls?.map((u, j) => (
                      <span key={j}>
                        {r.left || j ? '  |  ' : ''}
                        <span className={r.left ? 'underline' : ''}>{u.name}</span>
                      </span>
                    ))}
                  </span>
                  {r.right && (
                    <span style={r.tech ? { fontStyle: 'italic' } : undefined}>
                      {mark(r.right)}
                    </span>
                  )}
                </>
              )
              return r.entry && !example ? (
                <button
                  key={r.id || i}
                  className={
                    'sheetRow ' + r.style + (selected && r.id === selected ? ' chosen' : '')
                  }
                  onClick={() => onPick(r.entry!, r.id || '')}
                >
                  {content}
                </button>
              ) : (
                <div key={i} className={'sheetRow ' + r.style}>
                  {content}
                </div>
              )
            })}
          </article>
        </div>
      </div>
      {example && (
        <button className="sampleFloat" onClick={useSample}>
          Try this example <ArrowUpRight />
        </button>
      )}
    </div>
  )
}
