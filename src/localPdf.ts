import metrics from './metrics.json'
import { rows } from './render'
import type { Profile } from './model'
type Run = { t: string; f: number; url?: string }
type Line = { runs: Run[]; x: number }[]
const fonts = metrics as unknown as { name: string; chars: Record<string, [string, number]> }[]
const width = 481.89,
  margin = 56.69,
  height = 841.89
const num = (x: number) => x.toFixed(3)
const hex = (i: number, n = 2) => i.toString(16).padStart(n, '0')
const stream = (content: string, extra = '') =>
  '<< /Length ' + content.length + ' ' + extra + ' >>\nstream\n' + content + '\nendstream'
const run = (t: string, f = 0, url = ''): Run => ({
  t: t.normalize('NFC').replace(/μ/g, 'µ').replace(/\s/g, ' '),
  f,
  url,
})
const glyph = (f: number, c: string) => {
  const g = fonts[f].chars[c]
  if (!g)
    throw Error(
      'The PDF font does not include “' + c + '”. Use the LaTeX download or change that character.',
    )
  return g
}
const measure = (runs: Run[], size: number) =>
  runs.reduce(
    (w, r) => w + Array.from(r.t).reduce((v, c) => v + (glyph(r.f, c)[1] * size) / 1000, 0),
    0,
  )
function wrap(runs: Run[], size: number, max: number) {
  const lines: Run[][] = [[]]
  let w = 0
  for (const r of runs)
    for (const t of r.t.split(/( +)/).filter(Boolean)) {
      const part = { ...r, t }
      const len = measure([part], size)
      if (w + len > max && w) {
        const last = lines[lines.length - 1]
        if (last.at(-1)?.t.trim() === '') last.pop()
        lines.push([])
        w = 0
      }
      if (!w && !t.trim()) continue
      if (len > max) {
        for (const c of t) {
          const a = { ...r, t: c },
            l = measure([a], size)
          if (w + l > max) {
            lines.push([])
            w = 0
          }
          lines.at(-1)!.push(a)
          w += l
        }
      } else {
        lines.at(-1)!.push(part)
        w += len
      }
    }
  return lines
}
export async function makePDF(p: Profile) {
  const objects = ['', ''],
    add = (s: string) => objects.push(s)
  const dicts = fonts.map(() => new Map<string, number>())
  const pages: { ops: string[]; ann: number[] }[] = []
  let y = 0
  function newPage() {
    pages.push({ ops: [], ann: [] })
    y = 39.69
  }
  newPage()
  function draw(runs: Run[], x: number, size: number) {
    const page = pages.at(-1)!
    let prev: Run | undefined
    const merged: Run[] = []
    for (const r of runs) {
      if (prev && prev.f === r.f && prev.url === r.url) prev.t += r.t
      else {
        prev = { ...r }
        merged.push(prev)
      }
    }
    for (const r of merged) {
      const map = dicts[r.f],
        s = Array.from(r.t, (c) => {
          if (!map.has(c)) map.set(c, map.size + 1)
          if (map.size > 255) throw Error('Too many distinct glyphs. Download LaTeX instead.')
          return hex(map.get(c)!)
        }).join('')
      const a = margin + x,
        b = height - y,
        w = measure([r], size)
      page.ops.push(
        'BT /F' + r.f + ' ' + size + ' Tf ' + num(a) + ' ' + num(b) + ' Td <' + s + '> Tj ET',
      )
      if (r.url && /^(https?:|tel:|mailto:)/i.test(r.url)) {
        const url = Array.from(
          new TextEncoder().encode(r.url.replace(/[^\x21-\x7e]/gu, (c) => encodeURIComponent(c))),
          (c) => hex(c),
        ).join('')
        page.ann.push(
          add(
            '<< /Type /Annot /Subtype /Link /Rect [' +
              [a, b - 2, a + w, b + size].map(num).join(' ') +
              '] /Border [0 0 0] /A << /S /URI /URI <' +
              url +
              '> >> >>',
          ),
        )
      }
      x += w
    }
  }
  const all = rows(p)
  for (const [i, r] of all.entries()) {
    const s = r.style,
      center = s === 'center' || s === 'name',
      section = s === 'section',
      bullet = s === 'bullet',
      skill = s === 'skill'
    const size = s === 'name' ? 24.79 : section ? 11.96 : 10.91
    const gap = s === 'name' ? 27 : 13.55
    const before = section
      ? all[i - 1]?.style === 'center'
        ? 18
        : 8
      : center
        ? 3
        : s === 'assignment' || (s === 'strong' && all[i - 1]?.style !== 'section')
          ? 4
          : bullet
            ? all[i - 1]?.style === 'bullet'
              ? 1
              : 2
            : 0
    const emphasis = r.bold || (r.left.startsWith('Role: ') ? r.left.slice(6) : '')
    const k = emphasis ? r.left.indexOf(emphasis) : -1
    const left =
      k >= 0
        ? [run(r.left.slice(0, k)), run(emphasis, 1), run(r.left.slice(k + emphasis.length))]
        : [
            run(
              r.left,
              section || s === 'name' ? 3 : skill || s === 'strong' ? 1 : s === 'note' ? 2 : 0,
            ),
          ]
    for (const [j, u] of (r.urls || []).entries()) {
      if (j || r.left) left.push(run(' | '))
      left.push(run(u.name, center && u.url.startsWith('http') ? 1 : 0, u.url))
    }
    const right = [run(r.right || '', s === 'assignment' || r.tech ? 2 : 0)]
    const lines: Line[] = []
    const indent = bullet ? 11 : 0
    if (skill) {
      const a = wrap(left, size, 107.7),
        b = wrap(right, size, width - 119.65)
      for (let j = 0; j < Math.max(a.length, b.length); j++)
        lines.push([
          { runs: a[j] || [], x: 0 },
          { runs: b[j] || [], x: 119.65 },
        ])
    } else {
      for (const runs of wrap(left, size, width - indent))
        lines.push([{ runs, x: center ? (width - measure(runs, size)) / 2 : indent }])
      if (bullet) lines[0].unshift({ runs: [run('•')], x: 0 })
      if (r.right)
        for (const runs of wrap(right, size, width)) {
          const x = width - measure(runs, size)
          if (measure(lines.at(-1)![0].runs, size) + 4 > x) lines.push([])
          lines.at(-1)!.push({ runs, x })
        }
    }
    if (
      y +
        before +
        gap * lines.length +
        (section ? 43 : s === 'strong' || s === 'assignment' ? 30 : 0) >
        height - 39.69 &&
      y > 40
    )
      newPage()
    else y += before
    for (const line of lines) {
      if (y + gap > height - 39.69) newPage()
      y += gap
      for (const part of line) draw(part.runs, part.x, size)
    }
    if (section) {
      y += 4
      pages
        .at(-1)!
        .ops.push('0.4 w 56.69 ' + num(height - y) + ' m 538.58 ' + num(height - y) + ' l S')
      y += 3
    }
    if (bullet && all[i + 1]?.style !== 'bullet') y += 2
  }
  const resources = await Promise.all(
    dicts.map(async (map, i) => {
      if (!map.size) return ''
      const response = await fetch('/fonts/' + i + '.cff')
      if (!response.ok) throw Error('Font unavailable. Reload and try again.')
      const bytes = new Uint8Array(await response.arrayBuffer())
      const bin = Array.from(bytes, (c) => String.fromCharCode(c)).join('')
      const file = add(stream(bin, '/Subtype /Type1C'))
      const name = fonts[i].name
      const desc = add(
        '<< /Type /FontDescriptor /FontName /' +
          name +
          ' /Flags 34 /FontBBox [-500 -350 1600 1200] /ItalicAngle ' +
          (i === 2 ? -12 : 0) +
          ' /Ascent 800 /Descent -250 /CapHeight 683 /StemV 80 /FontFile3 ' +
          file +
          ' 0 R >>',
      )
      const chars = Array.from(map.keys())
      const mapping = chars.map((c, j) => '<' + hex(j + 1) + '> <' + hex(c.charCodeAt(0), 4) + '>')
      const cmap = add(
        stream(
          '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Loom' +
            i +
            ' def\n/CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n' +
            [0, 100, 200]
              .map((n) => mapping.slice(n, n + 100))
              .filter((a) => a.length)
              .map((a) => a.length + ' beginbfchar\n' + a.join('\n') + '\nendbfchar\n')
              .join('') +
            'endcmap\nCMapName currentdict /CMap defineresource pop\nend end',
        ),
      )
      const id = add(
        '<< /Type /Font /Subtype /Type1 /BaseFont /' +
          name +
          ' /FirstChar 1 /LastChar ' +
          chars.length +
          ' /Widths [' +
          chars.map((c) => glyph(i, c)[1]).join(' ') +
          '] /Encoding << /Type /Encoding /Differences [1 ' +
          chars.map((c) => '/' + glyph(i, c)[0]).join(' ') +
          '] >> /FontDescriptor ' +
          desc +
          ' 0 R /ToUnicode ' +
          cmap +
          ' 0 R >>',
      )
      return '/F' + i + ' ' + id + ' 0 R'
    }),
  )
  const kids = pages.map((page) => {
    const content = add(stream(page.ops.join('\n')))
    return (
      add(
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << ' +
          resources.join(' ') +
          ' >> >> /Contents ' +
          content +
          ' 0 R /Annots [' +
          page.ann.map((a) => a + ' 0 R').join(' ') +
          '] >>',
      ) + ' 0 R'
    )
  })
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[1] = '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.join(' ') + '] >>'
  let pdf = '%PDF-1.6\n%âãÏÓ\n',
    xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
  objects.forEach((o, i) => {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += i + 1 + ' 0 obj\n' + o + '\nendobj\n'
  })
  pdf +=
    xref +
    'trailer\n<< /Size ' +
    (objects.length + 1) +
    ' /Root 1 0 R >>\nstartxref\n' +
    pdf.length +
    '\n%%EOF\n'
  return {
    blob: new Blob([Uint8Array.from(pdf, (c) => c.charCodeAt(0))], { type: 'application/pdf' }),
    pages: pages.length,
  }
}
