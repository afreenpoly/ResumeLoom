import { z } from 'zod'
export const appName = 'ResumeLoom'
export const uid = () => crypto.randomUUID()
export const sections = [
  'Professional Experience',
  'Education',
  'Skills',
  'Projects / Open-Source',
  'Internships',
  'Certifications',
  'Honors & Awards',
  'Leadership',
  'Publications',
  'Research',
  'Volunteering',
  'Extracurricular Activities',
  'Languages',
  'Coursework',
  'Interests',
  'Soft Skills',
  'Custom',
]
const s = z.string().max(3000),
  id = z.string().min(1).max(100),
  n = z.number().int().nonnegative(),
  b = z.boolean()
const line = z.strictObject({ id, text: s, evidence: s, locked: b, manual: b })
const assignment = z.strictObject({
  id,
  name: s,
  role: s,
  tools: s,
  bullets: z.array(line).max(60),
})
const entry = assignment.extend({
  section: s,
  fullPeriod: b.optional(),
  location: s,
  start: s,
  end: s,
  url: s,
  note: s,
  hidden: b,
  locked: b,
  assignments: z.array(assignment).max(40),
})
const person = z.strictObject({
  name: s,
  headline: s,
  email: s,
  phone: s,
  location: s,
  links: s,
  summary: s,
})
export const profile = person.extend({ entries: z.array(entry).max(250) })
export type Profile = z.infer<typeof profile>
export type Entry = z.infer<typeof entry>
export type Assignment = z.infer<typeof assignment>
export type Line = z.infer<typeof line>
export const bullet = (text = ''): Line => ({
  id: uid(),
  text,
  evidence: '',
  locked: false,
  manual: false,
})
export const task = (name = '', role = '', tools = '', lines: string[] = []): Assignment => ({
  id: uid(),
  name,
  role,
  tools,
  bullets: lines.map(bullet),
})
export const item = (
  section: string,
  name = '',
  role = '',
  lines: string[] = [],
  extra: Partial<Entry> = {},
): Entry => ({
  ...task(name, role, '', lines),
  section,
  location: '',
  start: '',
  end: '',
  url: '',
  note: '',
  hidden: false,
  locked: false,
  assignments: [],
  ...extra,
})
export const blank = (): Profile => ({
  name: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  links: '',
  summary: '',
  entries: [],
})
export const criterion = z.strictObject({
  id,
  label: s,
  kind: z.enum(['Required', 'Preferred', 'Context', 'Responsibility']),
  quote: s,
  offset: n,
  review: b,
  answer: s,
  proof: s,
  destination: s.optional(),
})
export type Criterion = z.infer<typeof criterion>
const job = z.strictObject({
  company: s,
  title: s,
  description: z.string().max(60000),
  criteria: z.array(criterion).max(250),
  general: b,
})
export type Job = z.infer<typeof job>
export const emptyJob = (): Job => ({
  company: '',
  title: '',
  description: '',
  criteria: [],
  general: false,
})
const checkpoint = z.strictObject({ at: n, rev: n, data: profile, label: s })
const draft = z.strictObject({
  id,
  name: s,
  rev: n,
  base: n,
  rules: s,
  data: profile,
  history: z.array(checkpoint),
  decisions: z.array(z.string().max(3200)),
  reason: z.array(z.string().max(60000)),
})
export type Draft = z.infer<typeof draft>
export const variants = ['Role fit', 'Impact', 'Full profile']
const group = z.strictObject({
  id,
  title: s,
  job,
  drafts: z.array(draft).length(3),
  status: z.enum(['Active', 'Archived', 'Trash']),
  at: n,
  rev: n,
})
export type Group = z.infer<typeof group>
const prefs = z.strictObject({
  avoid: s,
  english: s,
  length: z.number().min(30).max(600),
  metrics: b,
  omit: b,
  pin: s,
  instructions: s,
  useInstructions: b,
  grid: b,
})
export type Prefs = z.infer<typeof prefs>
export const schema = z.strictObject({
  version: z.literal(2),
  id,
  rev: n,
  at: n,
  master: profile,
  base: n,
  groups: z.array(group),
  prefs,
  brief: job,
  current: s,
  index: n.max(2),
  previous: z.array(checkpoint),
})
export type Store = z.infer<typeof schema>
export const fresh = (): Store => ({
  version: 2,
  id: uid(),
  rev: 0,
  at: Date.now(),
  master: blank(),
  base: 0,
  groups: [],
  prefs: {
    avoid: '',
    english: 'English (UK)',
    length: 155,
    metrics: true,
    omit: false,
    pin: '',
    instructions: '',
    useInstructions: false,
    grid: false,
  },
  brief: emptyJob(),
  current: '',
  index: 0,
  previous: [],
})
export const ordered = (p: Profile) => Array.from(new Set(p.entries.map((e) => e.section)))
export const parts = (e: Entry) => [e, ...e.assignments]
export const lines = (p: Profile) =>
  p.entries.filter((e) => !e.hidden).flatMap((e) => parts(e).flatMap((a) => a.bullets))
export const hasProfile = (p: Profile) =>
  !!(p.name.trim() || p.entries.some((e) => e.name || e.bullets.some((l) => l.text)) || p.summary)
export const validURL = (s: string) => {
  try {
    const u = new URL(s)
    return (
      /^https?:\/\//i.test(s) && !!u.hostname && !u.username && !u.password && !/[\s\\{}]/.test(s)
    )
  } catch {
    return false
  }
}
export const links = (p: Profile) =>
  p.links
    .split('\n')
    .filter(Boolean)
    .map((x) => {
      const [name, url] = x.split('|').map((v) => v.trim())
      return { name: url ? name : 'Portfolio', url: url || name }
    })
export const dateText = (e: Entry) => [e.start, e.end].filter(Boolean).join(' – ')
export function month(s: string, end = false) {
  if (/^present$/i.test(s)) {
    const d = new Date()
    return d.getFullYear() * 12 + d.getMonth()
  }
  const match = s
    .trim()
    .match(
      /^(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+)?((?:19|20)\d\d)(?:-(0[1-9]|1[0-2]))?$/i,
    )
  if (!match) return NaN
  const [, m, y, num] = match
  return (
    +y * 12 +
    (num
      ? +num - 1
      : m
        ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m.toLowerCase()) / 3
        : end
          ? 11
          : 0)
  )
}
export const validDate = (e: Entry) =>
  (!e.start || (Number.isFinite(month(e.start)) && !/^present$/i.test(e.start))) &&
  (!e.end || Number.isFinite(month(e.end, true))) &&
  !(month(e.start) > month(e.end, true))
export const skill = (e: Entry) => ['Skills', 'Soft Skills'].includes(e.section)
export const visible = (p: Profile) =>
  p.entries.filter(
    (e) =>
      !e.hidden &&
      (e.name ||
        e.role ||
        e.tools ||
        e.note ||
        e.url ||
        e.bullets.some((l) => l.text) ||
        e.assignments.length),
  )
export function printable(p: Profile): Profile {
  return {
    ...p,
    entries: visible(p).map((e) => ({
      ...e,
      assignments: e.assignments.map(clean),
      bullets: clean(e).bullets,
    })),
  }
}
function clean(a: Assignment) {
  return {
    ...a,
    bullets: a.bullets
      .filter((l) => l.text.trim())
      .map((l) => ({ ...l, evidence: '', manual: false, locked: false })),
  }
}
