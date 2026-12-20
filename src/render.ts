import {
  type Profile,
  type Entry,
  links,
  validURL,
  visible,
  ordered,
  skill,
  dateText,
} from './model'
export type Row = {
  style:
    | 'name'
    | 'center'
    | 'section'
    | 'strong'
    | 'pair'
    | 'assignment'
    | 'skill'
    | 'bullet'
    | 'note'
    | 'plain'
  left: string
  tech?: boolean
  bold?: string
  right?: string
  urls?: { name: string; url: string }[]
  id?: string
  entry?: string
}
export function rows(p: Profile) {
  const result: Row[] = []
  function push(r: Row) {
    if (r.left || r.right || r.urls?.length) result.push(r)
  }
  push({ style: 'name', left: p.name })
  push({ style: 'center', left: p.headline })
  push({
    style: 'center',
    left: '',
    urls: [
      { name: p.email, url: p.email ? 'mailto:' + p.email : '' },
      { name: p.phone, url: p.phone ? 'tel:' + p.phone.replace(/[^\d+]/g, '') : '' },
      { name: p.location, url: '' },
    ].filter((x) => x.name),
  })
  push({ style: 'center', left: '', urls: links(p) })
  if (p.summary) {
    push({ style: 'section', left: 'Summary' })
    push({ style: 'plain', left: p.summary })
  }
  const entries = visible(p)
  function block(e: Entry) {
    const entry = e.id
    if (['Certifications', 'Honors & Awards'].includes(e.section)) {
      const period = dateText(e)
      push({
        style: 'bullet',
        left:
          [e.name, e.role].filter(Boolean).join(' – ') +
          (period ? ' (' + period + ')' : '') +
          (e.note ? ' ' + e.note : ''),
        bold: e.role,
        entry,
        urls: e.url ? [{ name: 'Link', url: e.url }] : [],
      })
    } else if (skill(e)) {
      push({
        style: 'skill',
        left: e.name ? e.name + ':' : '',
        right: [e.role, e.tools].filter(Boolean).join(', '),
        entry,
      })
    } else {
      push({
        style: 'strong',
        left: e.name,
        right: e.location || e.tools,
        tech: !e.location && !!e.tools,
        urls: e.url ? [{ name: 'Link', url: e.url }] : [],
        entry,
      })
      push({ style: 'pair', left: e.role, right: dateText(e), entry })
      if (e.tools && e.location) push({ style: 'note', left: e.tools, entry })
    }
    if(!['Certifications','Honors & Awards'].includes(e.section))push({ style: 'note', left: e.note, entry })
    for (const a of [e, ...e.assignments]) {
      if (a !== e)
        push({
          style: 'assignment',
          left: [a.role, a.name].filter(Boolean).join(' – '),
          right: a.tools,
          bold: a.role,
          entry,
        })
      for (const l of a.bullets) push({ style: 'bullet', left: l.text, id: l.id, entry })
    }
  }
  for (const section of ordered({ ...p, entries })) {
    push({ style: 'section', left: section })
    entries.filter((e) => e.section === section).forEach(block)
  }
  return result
}
const specials: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
  '|': '\\textbar{}',
  '–': '--',
  '—': '---',
  '−': '-',
  '€': '\\texteuro{}',
  '•': '\\textbullet{}',
  μ: '\\textmu{}',
  µ: '\\textmu{}',
  '…': '\\ldots{}',
}
export function escapeTex(value: string) {
  return value
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/[\\{}$&#_%^~<>|–—−€•…μµ]/g, (c) => specials[c] || '\\' + c)
}
function href({ name, url }: { name: string; url: string }) {
  if (!url) return escapeTex(name)
  const contact = /^(mailto:[^\s{}\\%?#]+@[^\s{}\\%?#]+|tel:\+?\d+)$/.test(url)
  if (!contact && !validURL(url))
    throw Error('Check email, phone and links. Use full https:// links.')
  const target = (contact ? encodeURI(url) : new URL(url).href)
    .replace(/[\^~]/g, (c) => (c === '~' ? '%7E' : '%5E'))
    .replace(/[%#&_ $]/g, (c) => '\\' + c)
  return '\\href{' + target + '}{' + escapeTex(name) + '}'
}
const preamble = String.raw`\documentclass[a4paper,11pt]{article}
\usepackage[a4paper, left=2cm, right=2cm, top=1.4cm, bottom=1.4cm]{geometry}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[hidelinks]{hyperref}
\usepackage{enumitem}

\pagestyle{empty}
\raggedright
\setlength{\parindent}{0pt}
\setlist[itemize]{itemsep=1pt, topsep=2pt, parsep=0pt, leftmargin=*}

\newcommand{\header}[1]{%
  \vspace{8pt}%
  {\large\textsc{#1}}\\[-5pt]
  \rule{\linewidth}{0.4pt}\par\vspace{3pt}}

\begin{document}`
export function tex(p: Profile) {
  const r = rows(p),
    out = [preamble]
  if (!r.length) throw Error('Add some content before exporting.')
  const bold = (v: string) => '\\textbf{' + v + '}'
  for (const [i, x] of r.entries()) {
    const prev = r[i - 1]?.style,
      next = r[i + 1]?.style
    const left = escapeTex(x.left),
      right = escapeTex(x.right || '')
    const link =
      x.urls
        ?.map((u) => (u.url.startsWith('http') && x.style === 'center' ? bold(href(u)) : href(u)))
        .join(' | ') || ''
    const end = right
      ? '\\hfill ' + (x.tech || x.style === 'assignment' ? '{\\sl ' + right + '}' : right)
      : ''
    const decorated = x.bold ? left.replace(escapeTex(x.bold), () => bold(escapeTex(x.bold!))) : left
    switch (x.style) {
      case 'name':
      case 'center':
        if (!i) out.push('\\begin{center}')
        out.push(
          (x.style === 'name' ? '{\\Huge \\scshape ' + left + '}' : left || link) +
            (next === 'center' ? '\\\\[3pt]' : ''),
        )
        if (next !== 'center') out.push('\\end{center}')
        break
      case 'section':
        out.push('\\header{' + left + '}')
        break
      case 'strong':
        if (prev !== 'section') out.push('\\vspace{4pt}')
        out.push(
          bold(left) + (link ? ' | ' + link : '') + end + (next === 'pair' ? '\\\\' : '\\par'),
        )
        break
      case 'pair':
        out.push(left + end + (next === 'note' ? '\\\\' : '\\par'))
        break
      case 'assignment':
        out.push('\\vspace{4pt}', decorated + end + '\\par')
        break
      case 'note':
        out.push('{\\sl ' + left + '}\\par')
        break
      case 'skill':
        if (prev !== 'skill') out.push('\\begin{tabular}{@{}p{3.8cm}p{12.7cm}@{}}')
        out.push(bold(left) + ' & ' + right + ' \\\\')
        if (next !== 'skill') out.push('\\end{tabular}\\par')
        break
      case 'bullet':
        if (prev !== 'bullet') out.push('\\begin{itemize}')
        out.push(
          '\\item ' +
            (left.startsWith('Role: ') ? 'Role: ' + bold(left.slice(6)) : decorated) +
            (link ? ' | ' + link : ''),
        )
        if (next !== 'bullet') out.push('\\end{itemize}')
        break
      default:
        out.push(left + '\\par')
    }
  }
  return out.join('\n') + '\n\\end{document}\n'
}
