import R from './rules.json'
import {
  type Criterion,
  bullet,
  item,
  type Profile,
  type Entry,
  type Job,
  type Prefs,
  type Draft,
  uid,
  month,
  parts,
  lines,
  validDate,
  validURL,
  links,
  visible,
  variants,
} from './model'
export const version = R.version
const aliases: Record<string, string[]> = R.aliases
const terms = [...Object.keys(aliases), ...R.phrases]
const canonical = new Map(
  terms.flatMap((t) => [t, ...(aliases[t] || [])].map((a) => [a.toLowerCase(), t] as const)),
)
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const choices = (s: string) =>
  s
    .replace(/^\d+\+?\s*years?(?:\s+of)?(?:\s+experience)?(?:\s+(?:with|in|using))?\s*/i, '')
    .split(/\s+or\s+/i)
    .filter(Boolean)
const patterns = new Map<string, RegExp>()
export function pattern(label: string) {
  const cached = patterns.get(label)
  if (cached) return cached
  const values = choices(label).flatMap((t) => {
    const k = canonical.get(t.toLowerCase())
    return (k ? [k, ...(aliases[k] || [])] : [t]).map(
      (x) => esc(x) + (k === 'React' ? '(?!\\s+native)' : ''),
    )
  })
  const re = new RegExp(
    '(?<![\\p{L}\\p{N}+#])(?:' + (values.join('|') || '(?!)') + ')(?![\\p{L}\\p{N}+#])',
    'iu',
  )
  if (patterns.size > 600) patterns.clear()
  patterns.set(label, re)
  return re
}
const neg = /\b(?:no|not|without|don't|needn't|isn't|unnecessary)\b/i
const preferred = /\b(nice to have|bonus|preferred|desirable|optional|plus|ideally)\b/i
const priority = { Required: 3, Responsibility: 2, Preferred: 1, Context: 0 }
const detectors = terms.map((label) => ({ label, re: pattern(label) }))
const cleanJob = (t: string) =>
  t
    .replace(/^#+\s*/, '')
    .replace(/[*_\x60\\]/g, '')
    .replace(/^\s*[-•–]\s*/, '')
    .trim()
export function extract(description: string): Job {
  const criteria: Criterion[] = []
  const raw = Array.from(description.matchAll(/[^\r\n]+/g))
  const lines = raw.map((m) => cleanJob(m[0]))
  const companyLine = lines.find((x) =>
    /^(?:company|employer|organisation|organization)(?: name)?\s*:/i.test(x),
  )
  const header =
    lines.find((x) => /^(?:job title|position|role)\s*:\s*\S/i.test(x)) ||
    lines.find(
      (x) =>
        x &&
        x.length < 140 &&
        !/^(?:company|employer|organization|organisation|job description|requirements|responsibilities|required skills|qualifications)\s*:?$/i.test(
          x,
        ) &&
        x !== companyLine &&
        R.roles.some((t) => pattern(t).test(x)) &&
        !/^(we |the |our |looking |you |required|preferred|must |responsibilities)/i.test(x),
    ) ||
    ''
  const [position, at] = header
    .replace(/^(job summary|job title|position|title|role|job description)\s*:\s*/i, '')
    .split(/\s+(?:at|@)\s+/i)
  const title = position.split(/\s+(?:[–—|-])\s+/)[0].trim()
  const company = companyLine?.replace(/^[^:]+:\s*/, '') || at?.split(/\s+[–—|]\s+/)[0].trim() || ''
  let section: Criterion['kind'] = 'Context'
  for (const [idx, m] of raw.entries()) {
    let line = lines[idx]
    if (!line || line === companyLine || line === header || /^job description:?$/i.test(line))
      continue
    const heading = line.match(
      /^(required skills|technical skills|skills|requirements|minimum qualifications|qualifications|must have|preferred(?: skills| qualifications)?|nice to have|(?:key )?responsibilities|duties|job summary|about us|benefits|required)\s*(?::|$)/i,
    )
    if (heading) {
      section = preferred.test(heading[1])
        ? 'Preferred'
        : /responsibilities|duties/i.test(heading[1])
          ? 'Responsibility'
          : /summary|about us|benefits/i.test(heading[1])
            ? 'Context'
            : 'Required'
      line = line.slice(heading[0].length).trim()
    }
    if (!line) continue
    const add = (label: string, kind: Criterion['kind']) => {
      const existing = criteria.find((c) => c.label.toLowerCase() === label.toLowerCase())
      if (existing && priority[existing.kind] >= priority[kind]) return
      const src = m[0].trim()
      const pos = Math.max(0, src.search(pattern(label)))
      const begin =
        src.length > 170 ? Math.max(0, src.lastIndexOf(' ', Math.max(0, pos - 58)) + 1) : 0
      const quote = src
        .slice(begin, begin + 170)
        .replace(/\s+\S*$/, (t) => (begin + 170 < src.length ? '' : t))
      const fields = { kind, quote, offset: m.index + m[0].indexOf(src) + begin }
      if (existing) Object.assign(existing, fields)
      else if (criteria.length < 80)
        criteria.push({ id: uid(), label, ...fields, review: false, answer: '', proof: '' })
    }
    for (const sentence of line.split(/[;]|\.\s+|\s+but\s+/i)) {
      if (!sentence.trim()) continue
      const kind = preferred.test(sentence)
        ? 'Preferred'
        : /\b(?:requires?|must|mandatory|essential)\b|^required\b/i.test(sentence)
          ? 'Required'
          : section
      if (kind === 'Context' && !/^(?:[\w.+#/-]+(?:,\s*|$)){1,12}$/.test(sentence)) continue
      const years = sentence.match(/(\d+)\+?\s*(?:years?|yrs?)\b/i)
      const prefix = years ? years[1] + ' years ' : ''
      for (const piece of sentence.split(/,\s*|\s+and\s+/i)) {
        if (neg.test(piece) && !/not (?:only|just)/i.test(piece)) continue
        const found = detectors.filter((x) => x.re.test(piece)).map((x) => x.label)
        if (found.includes('Adobe Launch') || found.includes('Tealium iQ')) {
          if (
            /launch|tealium/i.test(description) &&
            /launch[^.\n]*\bor\b[^.\n]*tealium/i.test(description)
          ) {
            add(prefix + 'Adobe Launch or Tealium iQ', kind)
            continue
          }
        }
        if (found.length) {
          if (/\bor\b/i.test(piece) && found.length === 2) add(prefix + found.join(' or '), kind)
          else found.forEach((t) => add(prefix + t, kind))
        } else if (years && piece.includes(years[0]) && !detectors.some((x) => x.re.test(sentence)))
          add(prefix + 'experience', kind)
        else if (kind !== 'Responsibility' && sentence === line) {
          const name = piece
            .replace(/^(?:experience (?:in|with)|knowledge of|strong|must have)\s+/i, '')
            .replace(/[.]$/, '')
            .trim()
          if (
            /^[A-Z][\w.+#/-]*(?:\s+[A-Z][\w.+#/-]*){0,2}$/.test(name) &&
            !/^([A-Z][a-z]*ing|Skills|Experience|Requirements|Knowledge|Strong|Good|Ability|Support|Design|Configure|Work|Implement|The|Team|You)\b/.test(
              name,
            )
          )
            add(name, kind)
        }
      }
      if (
        !neg.test(sentence) &&
        /adobe analytics/i.test(sentence) &&
        /\bimplement(?:ation)?\b/i.test(sentence) &&
        !/adobe target.*implement/i.test(sentence)
      )
        add('Adobe Analytics implementation', kind)
      if (
        !neg.test(sentence) &&
        /adobe target/i.test(sentence) &&
        /\bdebugging\b/i.test(sentence) &&
        /target implementation/i.test(sentence)
      )
        add('Adobe Target debugging', kind)
    }
  }
  // A stated preference in the skills list takes precedence over general introductory prose.
  for (const c of criteria) {
    if (
      c.label === 'Adobe Experience Platform Web SDK' &&
      /web sdk[^\n.]{0,32}preferred/i.test(description)
    )
      c.kind = 'Preferred'
  }
  if (criteria.some((c) => c.label === 'Adobe Analytics implementation')) {
    const i = criteria.findIndex((c) => c.label === 'Adobe Analytics')
    if (i >= 0) criteria.splice(i, 1)
  }
  const grouped = criteria.filter((c) => c.label.includes(' or ')).flatMap((c) => choices(c.label))
  return {
    title,
    company,
    description,
    general: false,
    criteria: criteria
      .filter((c) => !grouped.includes(c.label))
      .sort((a, b) => priority[b.kind] - priority[a.kind]),
  }
}
export const entryText = (e: Entry) =>
  [...parts(e).flatMap((a) => [a.name, a.role, a.tools, ...a.bullets.map((l) => l.text)]), e.note]
    .filter(Boolean)
    .join('\n')
function proof(c: Criterion, p: Profile) {
  const year = c.label.match(/^(\d+)\+?\s+years?/i),
    anyExperience = /years? (?:of )?experience$/i.test(c.label)
  const test = pattern(c.label)
  const present = (x: string) =>
    x
      .split(/\n|[.;]\s+/)
      .some(
        (part) =>
          test.test(part) &&
          !/\b(?:learning|studying|plan to|no experience|not familiar|unconfirmed)\b/i.test(part),
      )
  const list = visible(p).filter((e) =>
    anyExperience
      ? ['Professional Experience', 'Internships'].includes(e.section)
      : present(entryText(e)),
  )
  const evidence = list
    .flatMap((e) => entryText(e).split('\n'))
    .filter((x) => anyExperience || present(x))
  if (!year && present(p.summary)) evidence.push(p.summary)
  if (!year && present(p.headline)) evidence.push(p.headline)
  const credential = /degree|license|certifi|phd|\b(pmp|cpa|rn)\b/i.test(c.label)
  if (
    credential &&
    !list.some(
      (e) =>
        /education|certif|license/i.test(e.section) &&
        !/\b(expected|pursuing|in progress)\b/i.test(entryText(e)),
    )
  )
    return { value: 0, why: 'No completed credential in education or certifications.' }
  if (year) {
    const months = new Set<number>()
    for (const e of list.filter(
      (e) =>
        /Experience|Internships/.test(e.section) &&
        (anyExperience || (e.fullPeriod && present(e.tools))),
    )) {
      const start = month(e.start),
        end = month(e.end, true)
      if (!Number.isFinite(start) || !Number.isFinite(end)) continue
      for (let i = start; i <= end; i++) months.add(i)
    }
    return {
      value: months.size >= +year[1] * 12 ? 1 : months.size ? 0.5 : 0,
      why: months.size
        ? months.size + ' distinct months across dated roles. Verify continuous use.'
        : 'Confirm the dates and continuous tool use in Edit.',
    }
  }
  if (
    c.label === 'Adobe Analytics implementation' &&
    visible(p).some((e) =>
      parts(e).some((a) =>
        a.bullets.some(
          (l) =>
            /Adobe Analytics/i.test(l.text) &&
            /\b(implement(?:ed|ing)?|configur(?:ed?|ing)|set up|instrument(?:ed|ing)?)\b/i.test(
              l.text,
            ) &&
            !/\b(?:not|never|no|learning)\b/i.test(l.text),
        ),
      ),
    )
  )
    return { value: 1, why: 'Implementation described in a resume bullet.' }
  if (
    !evidence.length &&
    c.label === 'Adobe Analytics implementation' &&
    visible(p).some((e) =>
      parts(e).some((a) =>
        a.bullets.some(
          (l) => /Adobe Analytics/i.test(l.text) && /validat|verif|check/i.test(l.text),
        ),
      ),
    )
  )
    return {
      value: 0.5,
      why: 'Your resume shows Adobe Analytics validation. Did you also configure tracking or implement variables?',
    }
  if (
    !evidence.length &&
    c.label === 'Adobe Target debugging' &&
    visible(p).some((e) =>
      parts(e).some((a) =>
        a.bullets.some(
          (l) => /debug|troublesho|troubleshot/i.test(l.text) && /Adobe Target/i.test(l.text),
        ),
      ),
    )
  )
    return { value: 1, why: 'Debugging described in a resume bullet.' }
  if (!evidence.length) return { value: 0, why: 'No explicit evidence found.' }
  const example = list.some(
    (e) =>
      !/Skills|Languages/.test(e.section) &&
      parts(e).some((a) => a.bullets.some((l) => present(l.text))),
  )
  const partial =
    !credential &&
    ((c.kind === 'Responsibility' && !example) || /basic familiarity/i.test(c.answer))
  return { value: partial ? 0.5 : 1, why: (partial ? 'Partial evidence only. ' : '') + evidence[0] }
}
export function assess(c: Criterion, p: Profile, master: Profile) {
  const local = proof(c, p),
    full = p === master ? local : proof(c, master)
  const pending =
    c.review ||
    c.answer === 'Skip' ||
    (/^\d+\+?\s+years?/i.test(c.label) &&
      !local.value &&
      visible(p).some((e) => pattern(c.label).test(entryText(e))))
  const value = c.answer === 'Learning' || c.answer === 'No experience' ? 0 : local.value
  return {
    ...c,
    value,
    why: value
      ? local.why
      : full.value && !c.answer
        ? 'Master • ' + full.why
        : c.answer === 'Confirmed example'
          ? 'Example added. The skill wording was not found in this draft.'
          : local.why,
    pending,
    status: pending
      ? 'Unconfirmed'
      : value === 1
        ? 'Confirmed'
        : value
          ? 'Partial'
          : full.value && !c.answer
            ? 'Master only'
            : 'Absent',
  }
}
export function quality(t: string) {
  const words = t.trim().split(/\s+/)
  const action = R.verbs.concat(R.responsibilities, ['use']).some(
    (v) =>
      t
        .replace(/^To [^,]+, /, '')
        .split(/\s+/)[0]
        .toLowerCase() === v,
  )
  const outcome =
    /\b(reduc\w+|increas\w+|improv\w+|prevent\w+|eliminat\w+|saved|enabled|adopted|published|resulting|resolved|simplified|decreas\w+|cut|grew|accelerat\w+|used by)\b/i.test(
      t.replace(
        /\b(?:to|aimed to|goal of)\s+(?:improve|reduce|increase|prevent|save|enable)\b/gi,
        '',
      ),
    )
  const scope =
    /\b(using|with|for|across|via|through|by|from|into|to)\b/i.test(t) && words.length >= 5
  return {
    action,
    outcome,
    scope,
    points: (+action + +(action && words.length >= 3) + +scope + +outcome) / 4,
  }
}
export const writingIssues = (t: string, prefs: Prefs) => {
  const issues = []
  if (t.length > prefs.length) issues.push('Shorten this bullet')
  if (
    [
      ...R.weak,
      ...prefs.avoid
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    ].some((w) => pattern(w).test(t))
  )
    issues.push('Replace vague or avoided wording with your contribution')
  if (/\b(teh|recieve|managment|responsibile|succesful|develope|acheived)\b/i.test(t))
    issues.push('Check spelling')
  if (
    prefs.english.includes('UK')
      ? /\b(organized|analyzed)\b/i.test(t)
      : /\b(organised|analysed)\b/i.test(t)
  )
    issues.push('Check English variant')
  if (!quality(t).action) issues.push('Check opening verb and ownership')
  return issues
}
export type Checks = Record<string, boolean>
export function score(p: Profile, master: Profile, j: Job, prefs: Prefs, pdf?: Checks) {
  const matches = (j.general ? [] : j.criteria).map((c) => assess(c, p, master))
  const distinct = matches.filter(
    (x, i) =>
      matches.findIndex(
        (y) =>
          choices(x.label).sort().join('|').toLowerCase() ===
            choices(y.label).sort().join('|').toLowerCase() &&
          /^\d+/.exec(x.label)?.[0] === /^\d+/.exec(y.label)?.[0],
      ) === i,
  )
  const ls = lines(p).filter((l) => l.text.trim()),
    entries = visible(p)
  const past = entries
    .filter(
      (e) => e.end && e.end.toLowerCase() !== 'present' && e.section === 'Professional Experience',
    )
    .flatMap((e) => parts(e).flatMap((a) => a.bullets))
    .filter((l) => l.text)
  const work = entries
    .filter((e) => /Experience|Project|Internship|Research|Volunteering/i.test(e.section))
    .flatMap((e) => parts(e).flatMap((a) => a.bullets))
    .filter((l) => l.text)
  type Check = { value: number; why: string }
  const check = (ok: boolean, why: string) => ({ value: +ok, why })
  const groups: Check[][] = [['Required'], ['Responsibility'], ['Preferred', 'Context']].map((k) =>
    distinct.filter((m) => k.includes(m.kind) && !m.pending),
  )
  groups.push(
    work.map((l) => ({ value: quality(l.text).points, why: l.text })),
    entries.length || p.name
      ? [
          check(!!p.name.trim(), 'Full name in the header'),
          check(
            !!(p.email.match(/^\S+@\S+\.\S+$/) || p.phone.replace(/\D/g, '').length >= 7),
            'Readable email or phone number',
          ),
          check(
            entries.length > 0 && entries.every((e) => e.section.trim() && e.name.trim()),
            'Named sections and entries',
          ),
          check(
            entries.some((e) => /Experience|Project|Education|Internship/i.test(e.section)),
            'Experience, education or projects section',
          ),
          ...entries
            .filter((e) => /Experience|Education|Internship/i.test(e.section))
            .map((e) => check(!!e.start && !!e.end && validDate(e), 'Dates for ' + e.name)),
          check(
            ![p.name, p.headline, ...entries.map(entryText)].some((t) => /[\uFFFD\u0000]/.test(t)),
            'No missing character markers',
          ),
          ...(pdf
            ? R.format.filter((k) => k in pdf && k !== 'Contact text').map((k) => check(pdf[k], k))
            : []),
        ]
      : [],
    [
      ...past.map((l) =>
        check(
          !R.responsibilities.some((v) => l.text.toLowerCase().startsWith(v + ' ')),
          'Past tense • ' + l.text,
        ),
      ),
      ...ls.flatMap((l) => [
        check(
          !writingIssues(l.text, prefs).length,
          writingIssues(l.text, prefs).join(', ') || 'Clear opening',
        ),
        check(
          ls.filter((a) => a.text.toLowerCase() === l.text.toLowerCase()).length === 1,
          'Unique bullet',
        ),
      ]),
    ],
    [
      ...entries.map((e) => check(!!e.name && !!e.section, 'Label • ' + e.name)),
      ...entries
        .filter((e) => e.start || e.end)
        .map((e) => check(validDate(e), 'Dates • ' + e.name)),
      ...[...links(p).map((l) => l.url), ...entries.map((e) => e.url).filter(Boolean)].map((u) =>
        check(validURL(u), 'Link • ' + u),
      ),
      ...(ls.length > 1
        ? [
            check(
              ls.every((l) => l.text.endsWith('.') === ls[0].text.endsWith('.')),
              'Consistent punctuation',
            ),
          ]
        : []),
    ],
  )
  const components = groups.map((checks, i) => ({
    checks,
    weight: R.weights[i],
    name: [
      'Mandatory qualifications',
      'Relevant examples',
      'Skills & terminology',
      'Achievement evidence',
      'ATS format checks',
      'Writing',
      'Consistency',
    ][i],
    sum: checks.reduce((a, x) => a + x.value, 0),
    count: checks.length,
  }))
  function total(...keys: number[]) {
    const active = components.filter((c, i) => keys.includes(i) && c.count)
    const denominator = active.reduce((n, c) => n + c.weight, 0)
    const numerator = active.reduce((n, c) => n + (c.weight * c.sum) / c.count, 0)
    return denominator ? (100 * numerator) / denominator : null
  }
  return {
    matches,
    components,
    overall: total(0, 1, 2, 3, 4, 5, 6),
    match: j.general ? null : total(0, 1, 2),
    quality: total(3, 5, 6),
    ats: total(4),
    pending: matches.filter((m) => m.pending).length,
  }
}
export function destinations(p: Profile) {
  return visible(p)
    .filter(
      (e) => !e.locked && /Experience|Projects|Internships|Research|Volunteering/.test(e.section),
    )
    .flatMap((e) =>
      parts(e).map((a) => ({
        id: a.id,
        title: [e.name, a !== e ? a.role || a.name : '', a !== e ? a.name : '']
          .filter(Boolean)
          .join(' · '),
        text: [a.role, a.tools, ...a.bullets.map((b) => b.text)].join(' '),
      })),
    )
}
export function addExample(p: Profile, c: Criterion) {
  if (!c.proof.trim() || !c.destination) return
  const t = c.proof.trim()
  if (lines(p).some((b) => b.text.trim() === t)) return
  const dest = visible(p)
    .filter((e) => !e.locked)
    .flatMap(parts)
    .find((a) => a.id === c.destination)
  const point = { ...bullet(t), manual: true }
  if (dest) dest.bullets.unshift(point)
  else if (c.destination === 'separate')
    p.entries.push(item('Projects / Open-Source', c.label, '', [], { bullets: [point] }))
}
export const approaches = [
  'Prioritizes the skills and work examples that match this job. Keeps a short project list.',
  'Leads with results and measurable work. Keeps supporting projects that show how you applied your skills.',
  'Keeps your original headline and all visible projects, with relevant skills and examples first.',
]
function tailor(data: Profile, j: Job, index: number) {
  const criteria = j.criteria.filter(
    (c) => !c.review && c.answer !== 'No experience' && c.answer !== 'Learning',
  )
  const relevance = (t: string) =>
    criteria.reduce(
      (n, c) =>
        n +
        (pattern(c.label).test(t) ||
        (c.label === 'Adobe Analytics implementation' && /Adobe Analytics/i.test(t))
          ? c.kind === 'Required'
            ? 3
            : 1
          : 0),
      0,
    )
  const work = visible(data).filter((e) => /Experience|Internship/.test(e.section))
  const tools = visible(data)
    .flatMap((e) =>
      e.section === 'Skills' ? e.role.split(/[,•]/) : parts(e).flatMap((a) => a.tools.split(',')),
    )
    .map((s) => s.trim())
    .filter(Boolean)
  const matched = Array.from(
    new Set(tools.filter((t) => t.length <= 32 && relevance(t) && !/^analytics$/i.test(t))),
  )
  matched.sort(
    (a, b) =>
      Number(work.some((e) => pattern(b).test(entryText(e)))) -
        Number(work.some((e) => pattern(a).test(entryText(e)))) || relevance(b) - relevance(a),
  )
  const base = data.headline.split(/\s*[|•]\s*/)[0] || work[0]?.role
  if (
    index === 0 &&
    matched.length &&
    (data.headline || data.entries.some((e) => e.section === 'Skills'))
  )
    data.headline = [base, matched.slice(0, 3).join(' · ')].filter(Boolean).join(' | ')
  if (
    index === 1 &&
    base &&
    matched.length &&
    (data.headline || data.entries.some((e) => e.section === 'Skills'))
  ) {
    const applied = matched.filter((t) =>
      work.some((e) => parts(e).some((a) => a.bullets.some((l) => pattern(t).test(l.text)))),
    )
    if (applied.length) data.headline = [base, applied.slice(0, 2).join(' & ')].join(' | ')
  }
  for (const e of visible(data)) {
    if (e.locked) continue
    if (e.section === 'Skills' && index !== 1 && e.role.includes(','))
      e.role = e.role
        .split(',')
        .map((t) => t.trim())
        .sort((a, b) => relevance(b) - relevance(a))
        .join(', ')
    if (index === 2) continue
    for (const a of parts(e)) {
      const strength = (t: string) => {
        const q = quality(t)
        return index === 0
          ? relevance(t) * 4 + q.points
          : (q.outcome ? 5 : 0) +
              (/\b\d+(?:%|\s+(?:users|hours|teams|days|clients|customers))/.test(t) ? 5 : 0) +
              q.points +
              relevance(t) * 0.15
      }
      const free = a.bullets
        .filter((l) => !l.locked)
        .sort((x, y) => Number(y.manual) - Number(x.manual) || strength(y.text) - strength(x.text))
      a.bullets = a.bullets.map((l) => (l.locked ? l : free.shift()!))
      for (const l of a.bullets) {
        if (l.locked || l.manual || !relevance(l.text)) continue
        // Shift method or purpose to the front without claiming a goal was achieved.
        if (index === 0)
          l.text = l.text.replace(
            /^(Validate|Test|Build|Track|Analyze|Monitor|Configure|Verify) ([^.!?]+?) using ([\w+#.-]+)( to [^.!?]+)?\.$/i,
            (_, verb, what, tool, goal) =>
              'Use ' + tool + ' to ' + verb.toLowerCase() + ' ' + what + (goal || '') + '.',
          )
        if (index === 1)
          l.text = l.text.replace(
            /^((?:Design|Run|Validate|Build|Develop|Implement|Manage|Test|Configure|Monitor|Analyze|Track|Create|Maintain|Led|Built|Designed|Implemented|Developed|Tested|Managed|Created)\b[^.!?]+?) to (improve|reduce|increase|prevent|ensure) ([^.!?]+)\.$/i,
            (_, action, verb, goal) =>
              'To ' +
              verb.toLowerCase() +
              ' ' +
              goal +
              ', ' +
              action[0].toLowerCase() +
              action.slice(1) +
              '.',
          )
      }
    }
  }
}

export function generate(
  p: Profile,
  j: Job,
  prefs: Prefs,
  base: number,
  index: number,
  old?: Draft,
): Draft {
  const data = structuredClone(old?.data || p),
    mix = R.mix[index],
    reason: string[] = []
  if (!old && !j.general)
    for (const c of j.criteria) if (c.answer === 'Confirmed example') addExample(data, c)
  if (!old && prefs.omit) data.summary = ''
  const pinned = (s: string) =>
    prefs.pin
      .split(',')
      .map((w) => w.trim())
      .some((w) => w && pattern(w).test(s))
  const hitCache = new Map<string, Criterion[]>()
  const rank = (s: string, covered: Set<string>) => {
    const hits = hitCache.get(s) ?? j.criteria.filter((c) => !c.review && pattern(c.label).test(s))
    hitCache.set(s, hits)
    const relevant = hits.reduce(
      (v, c) => v + (covered.has(c.id) ? 0.1 : c.kind === 'Required' ? 1 : 0.65),
      0,
    )
    const essential = hits.some((c) => c.kind === 'Required' && !covered.has(c.id))
    const impact = Math.max(
      ...s.split('\n').map((t) => {
        const q = quality(t)
        return (
          q.points +
          (q.outcome && prefs.metrics && /\d+(?:%| hours| days| users| teams| minutes)/i.test(t)
            ? 0.04
            : 0)
        )
      }),
    )
    return {
      hits,
      points:
        (essential ? 2 : 0) +
        Math.min(1, relevant) * mix +
        (1 - mix) * impact * (hits.length || j.general ? 1 : 0.4) +
        (pinned(s) ? 3 : 0),
    }
  }
  function order<T>(items: T[], text: (a: T) => string, fixed: (a: T) => boolean) {
    const remaining = items.filter((a) => !fixed(a)),
      covered = new Set<string>()
    return items.map((a) => {
      const chosen = fixed(a)
        ? a
        : remaining.sort((x, y) => rank(text(y), covered).points - rank(text(x), covered).points)[0]
      if (!fixed(a)) remaining.splice(remaining.indexOf(chosen), 1)
      rank(text(chosen), covered).hits.forEach((c) => covered.add(c.id))
      return chosen
    })
  }
  for (const e of data.entries) {
    if (!e.locked)
      for (const a of parts(e))
        a.bullets = order(
          a.bullets,
          (l) => l.text,
          (l) => l.locked || (!!old && l.manual),
        )
    const hits = rank(entryText(e), new Set()).hits
    reason.push(
      e.name +
        ' — ' +
        (hits.length ? hits.map((c) => c.label).join(', ') : 'supporting background'),
    )
  }
  for (const section of new Set(data.entries.map((e) => e.section))) {
    const arr = data.entries.filter((e) => e.section === section)
    const sorted =
      section === 'Professional Experience'
        ? [...arr].sort((a, b) => month(b.end, true) - month(a.end, true))
        : order(arr, entryText, (e) => e.locked)
    if (!old && !j.general && section === 'Projects / Open-Source' && arr.length > 1) {
      // Keep essential matches and pinned content even beyond a version's initial shortlist.
      const covered = new Set<string>()
      let included = 0
      for (const e of sorted.filter((x) => !x.hidden)) {
        const r = rank(entryText(e), covered)
        if (
          included < [2, 3, arr.length][index] ||
          e.locked ||
          pinned(entryText(e)) ||
          parts(e).some((a) => a.bullets.some((l) => l.locked || l.manual)) ||
          r.hits.some((c) => c.kind === 'Required' && !covered.has(c.id))
        ) {
          included++
          r.hits.forEach((c) => covered.add(c.id))
        } else {
          e.hidden = true
          reason.push(e.name + ' · outside project shortlist. Show again in Edit.')
        }
      }
    }
    if (section !== 'Professional Experience' || (!arr.some((e) => e.locked) && !old))
      data.entries = data.entries.map((e) => (e.section === section ? sorted.shift()! : e))
  }
  if (!old && !j.general && j.criteria.length) {
    tailor(data, j, index)
    reason.unshift(approaches[index])
  }
  return {
    id: old?.id || uid(),
    name: variants[index],
    base: old?.base ?? base,
    rev: (old?.rev || 0) + 1,
    rules: version,
    data,
    history: old?.history || [],
    decisions: old?.decisions || [],
    reason,
  }
}
export function measure(a: number, b: number, unit: string, other: string) {
  const units: Record<string, number> = { seconds: 1, minutes: 60, hours: 3600 }
  if (!Number.isFinite(a + b) || a <= 0 || b < 0)
    throw Error('Use a positive baseline and a non-negative result.')
  if (unit !== other && (!units[unit] || !units[other])) throw Error('Choose comparable units.')
  if (unit === '%' && Math.max(a, b) > 100) throw Error('Enter rates from 0 to 100.')
  const end = (b * (units[other] || 1)) / (units[unit] || 1)
  const delta = end - a,
    rate = unit === '%'
  const result = +(Math.abs(delta) * (rate ? 1 : 100 / a)).toFixed(1)
  return {
    formula:
      '(' +
      +end.toFixed(5) +
      ' − ' +
      a +
      ')' +
      (rate ? '' : ' ÷ ' + a + ' × 100') +
      ' · rounded to 1 decimal',
    text:
      delta === 0
        ? 'no change'
        : (delta < 0 ? 'decreased by ' : 'increased by ') +
          result +
          (rate ? ' percentage points' : '%'),
  }
}
