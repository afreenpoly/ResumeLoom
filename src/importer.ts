import { blank, item, sections, bullet, task, type Entry, type Assignment } from './model'
export function parseText(text: string) {
  const p = blank(),
    unassigned: string[] = [],
    original = text
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.trim())
  p.name = original.shift()?.trim() || ''
  let section = '',
    entry: Entry | undefined,
    a: Assignment | undefined
  const known: Record<string, string> = {
    experience: sections[0],
    'work experience': sections[0],
    employment: sections[0],
    projects: sections[3],
    'technical skills': 'Skills',
    'professional summary': 'Summary',
    profile: 'Summary',
  }
  const datePattern =
    /((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d\d)\s*(?:-|–|—|to)+\s*((?:[a-z]{3,9}\s+)?(?:19|20)\d\d|Present)/i
  for (const [idx, raw] of original.entries()) {
    const line = raw.trim(),
      key = line.toLowerCase().replace(/:$/, '')
    const heading =
      sections.find((s) => s.toLowerCase() === key) ||
      known[key] ||
      (key === 'summary' ? 'Summary' : '')
    if (heading) {
      section = heading
      entry = undefined
      a = undefined
      continue
    }
    if (!section) {
      const mail = line.match(/[^\s|]+@[^\s|]+/),
        phone = line.match(/\+?\d[\d() -]{7,}\d/),
        urls = line.match(/https?:\/\/[^\s|]+/g)
      if (mail) p.email = mail[0]
      if (phone) p.phone = phone[0]
      if (urls) {
        for (const url of urls) {
          const label =
            line.split(url)[0].split('|').at(-1)?.trim() || url.split('/')[2].split('.')[0]
          p.links = [p.links, label + ' | ' + url].filter(Boolean).join('\n')
        }
      }
      if (mail || phone) {
        const loc = line
          .split('|')
          .map((x) => x.trim())
          .filter((x) => x && !x.includes('@') && !x.includes('://') && x !== phone?.[0])
        if (loc.length) p.location = loc.join(', ')
        continue
      }
      if (urls) continue
      if (!mail && !phone && !urls && !p.headline) {
        p.headline = line
        continue
      }
      unassigned.push(line)
      continue
    }
    if (section === 'Summary') {
      p.summary = [p.summary, line].filter(Boolean).join(' ')
      continue
    }
    const point = line.match(/^[•●▪*-]\s*(.*)$/)
    if (section === 'Certifications' || section === 'Honors & Awards') {
      if (!point && entry) {
        entry.name += ' ' + line
        continue
      }
      const body = point?.[1] || line
      const duration = section === 'Certifications' ? body.match(datePattern) : null
      const content = duration
        ? body
            .replace(duration[0], '')
            .replace(/\(\s*\)$/, '')
            .trim()
        : body
      const [title, ...issuer] =
        section === 'Certifications' ? content.split(/\s[–—-]\s/) : [content]
      entry = item(section, title, issuer.join(' – '), [], {
        start: duration?.[1] || '',
        end: duration?.[2] || '',
      })
      p.entries.push(entry)
      continue
    }
    if (point && a) {
      a.bullets.push(bullet(point[1]))
      continue
    }
    if (
      section === 'Education' &&
      entry &&
      /^(?:c?gpa|sgpa|percentage|grade|score|marks)\b/i.test(line)
    ) {
      entry.note = [entry.note, line].filter(Boolean).join(' ')
      continue
    }
    if (section === 'Skills' || section === 'Soft Skills') {
      if (!line.includes(':') && original[idx + 1]?.trim().endsWith(':')) {
        const [first,second]=line.split(/\s*\|\s*/)
        const hasValues=!!second&&(/,/.test(second)||original[idx+2]?.includes(':'))
        original[idx+1]=(hasValues?first:line.replace(/\s*\|\s*/g,' '))+' '+original[idx+1].trim()+(hasValues?' '+second:'')
        continue
      }
      if (!line.includes(':') && entry) {
        entry.role = [entry.role, line].filter(Boolean).join(' ')
        continue
      }
      const [label, ...values] = line.split(':')
      entry = item(section, label, values.join(':').replace(/^\s*\|?\s*/, ''))
      p.entries.push(entry)
      continue
    }
    const dates = line.match(datePattern)
    const value = (dates ? line.replace(dates[0], '') : line).trim().replace(/\|$/, '').trim()
    const [name, role, tools] = value.split(/\s*(?:\||\t| {2,})\s*/)
    if (
      entry &&
      section === sections[0] &&
      (/^(?:assignment|client)\s*[:–-]/i.test(line) || (/\s[–—-]\s/.test(line) && !dates))
    ) {
      const [title, customer] = name
        .replace(/^(assignment|client)\s*[:–-]\s*/i, '')
        .split(/\s[–—-]\s/)
      a = task(customer || title, customer ? title : role, customer ? role : tools)
      entry.assignments.push(a)
      continue
    }
    if (
      dates &&
      entry &&
      !entry.start &&
      !entry.role &&
      !entry.bullets.length &&
      !entry.assignments.length
    ) {
      entry.start = dates[1]
      entry.end = dates[2]
      entry.role = value
      continue
    }
    if (
      a?.bullets.length &&
      !dates &&
      !/[|\t]| {2,}/.test(line) &&
      !datePattern.test(original[idx + 1] || '')
    ) {
      const last = a.bullets[a.bullets.length - 1]
      last.text += ' ' + line
      continue
    }
    const url = line.match(/https?:\/\/[^\s|]+/)?.[0] || ''
    entry = item(section, name, role || ' ', [], {
      start: dates?.[1] || '',
      end: dates?.[2] || '',
      url,
      tools: tools || '',
    })
    entry.role = entry.role.trim()
    if (!dates && [sections[0], 'Education'].includes(section)) {
      entry.location = entry.role
      entry.role = ''
    }
    if (section === sections[3]) {
      entry.tools = [role, tools].filter(Boolean).map(v=>v.replace(/^Link\b\s*/i,'').replace(/https?:\/\/\S+/g,'').trim()).filter(Boolean).join(', ')
      entry.role = ''
    }
    p.entries.push(entry)
    a = entry
  }
  return { p, unassigned }
}
export async function readFile(file: File) {
  if (!file.size || file.size > 6 * 1024 * 1024) throw Error('Use a non-empty file up to 6 MB.')
  const data = new Uint8Array(await file.arrayBuffer()),
    head = String.fromCharCode(...data.slice(0, 5))
  let text = ''
  if (/\.pdf$/i.test(file.name) && head === '%PDF-') {
    const { pdfjs } = await import('./pdf'),
      pdf = await pdfjs()
    try {
      const doc = await pdf.getDocument({
        data,
        stopAtErrors: true,
        useSystemFonts: true,
        maxImageSize: 1,
      }).promise
      try {
        if (doc.numPages > 12) throw Error('Use at most 12 pages.')
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i),
            items = await page.getTextContent(),
            links = await page.getAnnotations()
          const used = new Set()
          let prevY = -1,
            prevX = 0
          for (const item of items.items) {
            if (!('str' in item) || !item.str.trim()) continue
            const [, , , , x, y] = item.transform
            text += (Math.abs(y - prevY) > 3 ? '\n' : x - prevX > 12 ? ' | ' : ' ') + item.str
            if (text.length > 60000) throw Error('Document too large.')
            const annotation = links.find(
              (l) =>
                l.url?.match(/^https?:/) &&
                !used.has(l) &&
                y >= l.rect[1] - 2 &&
                y <= l.rect[3] + 2 &&
                x + item.width >= l.rect[0] + 1 &&
                x < l.rect[2],
            )
            if (annotation) {
              used.add(annotation)
              if (!item.str.includes(annotation.url)) text += ' ' + annotation.url
            }
            prevX = x + item.width
            prevY = y
          }
          for (const link of links)
            if (
              !used.has(link) &&
              link.url &&
              /^https?:/.test(link.url) &&
              !text.includes(link.url)
            )
              text += '\n' + link.url
          text += '\n'
        }
      } finally {
        await doc.destroy()
      }
    } catch (e) {
      throw Error(
        /password/i.test(String(e))
          ? 'Encrypted PDF. Unlock it or paste text.'
          : /12 pages/.test(String(e))
            ? 'Use at most 12 pages.'
            : 'Cannot read PDF. Paste the original text.',
      )
    }
  } else if (/\.docx$/i.test(file.name) && head.startsWith('PK\x03\x04')) {
    const { Unzip, UnzipInflate, strFromU8 } = await import('fflate')
    const files: Record<string, string> = {}
    let total = 0,
      count = 0
    const unzip = new Unzip((f) => {
      if (++count > 1500 || (f.originalSize || 0) > 12e6) throw Error('Document too large.')
      if (
        !['word/document.xml', 'docProps/app.xml', 'word/_rels/document.xml.rels'].includes(f.name)
      )
        return
      const decode = new TextDecoder()
      files[f.name] = ''
      f.ondata = (e, chunk, final) => {
        if (e) throw e
        total += chunk.length
        if (total > 12e6) throw Error('Expanded document too large.')
        files[f.name] += decode.decode(chunk, { stream: !final })
      }
      f.start()
    })
    unzip.register(UnzipInflate)
    for (let i = 0; i < data.length; i += 1024)
      unzip.push(data.subarray(i, i + 1024), i + 1024 >= data.length)
    if (!strFromU8(data.slice(-65557), true).includes('PK\x05\x06')) throw Error('Incomplete DOCX.')
    const xml = files['word/document.xml']
    if (!xml || /<!DOCTYPE|<!ENTITY/i.test(xml) || !xml.includes('</w:document>'))
      throw Error('Malformed DOCX. Paste text instead.')
    if (
      Number(files['docProps/app.xml']?.match(/<Pages>(\d+)/)?.[1]) > 12 ||
      (xml.match(/w:type="page"/g) || []).length >= 12
    )
      throw Error('Use at most 12 pages.')
    const { XMLValidator } = await import('fast-xml-parser')
    if (XMLValidator.validate(xml) !== true) throw Error('Malformed DOCX.')
    const decode = (s: string) =>
      s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
    for (const m of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
      text +=
        (m[1].includes('<w:numPr') ? '• ' : '') +
        Array.from(
          m[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g),
          (x) => decode(x[1] ?? (x[2] === 'tab' ? ' | ' : '\n')),
        ).join('') +
        '\n'
    }
    for (const m of (files['word/_rels/document.xml.rels'] || '').matchAll(
      /Target="(https?:\/\/[^"]+)"/g,
    ))
      text += '\n' + decode(m[1])
  } else if (/\.txt$/i.test(file.name) && !data.includes(0)) {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } else throw Error('File contents do not match PDF, DOCX or text. Paste text instead.')
  if (text.trim().length < 4)
    throw Error('No readable text. For scans, run OCR locally or paste text.')
  if (text.length > 60000) throw Error('Use at most 60,000 characters.')
  return text.trim()
}
