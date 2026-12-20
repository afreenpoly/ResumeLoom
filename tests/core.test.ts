import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import R from '../src/rules.json'
import {
  blank,
  item,
  fresh,
  emptyJob,
  sections,
  variants,
  uid,
  schema,
  validDate,
  links,
  printable,
  type Profile,
} from '../src/model'
import { generate, score, pattern, measure, extract, quality } from '../src/engine'
import { nested, sample } from '../src/demo'
import { migrate, merge, checkpoint } from '../src/repo'
import { parseText } from '../src/importer'
import { tex } from '../src/render'
const prefs = fresh().prefs
const job = extract(
  'Frontend Engineer at Fieldwork\nRequired: React or Angular\nPreferred: TypeScript\nJava is not required.',
)
function group(p: Profile) {
  return {
    id: uid(),
    drafts: variants.map((_, i) => generate(p, job, prefs, 1, i)),
    job,
    rev: 1,
    at: 1,
    title: 'Test',
    status: 'Active' as const,
  }
}
describe('versioned rules', () => {
  it('validates every library', () => {
    const list = z.array(z.string().min(1)).min(1)
    z.strictObject({
      version: z.string().regex(/^\d+\.\d+\.\d+$/),
      aliases: z.record(z.string(), list),
      phrases: list,
      roles: list,
      responsibilities: list,
      verbs: list,
      weak: list,
      questions: z.record(z.string(), z.string()),
      templates: z.record(z.string(), z.string()),
      format: list,
      weights: z.array(z.number().positive()).length(7),
      mix: z.array(z.number().min(0).max(1)).length(3),
    }).parse(R)
    expect(R.weights.reduce((a, b) => a + b)).toBe(100)
  })
  it('keeps groups and provenance', () => {
    expect(job.criteria.map((c) => c.label)).toEqual(['React or Angular', 'TypeScript'])
    for (const c of job.criteria)
      expect(job.description.slice(c.offset)).toMatch(new RegExp('^' + c.quote))
    const p = nested(),
      a = score(p, p, job, prefs)
    expect(a.matches.map((c) => c.status)).toEqual(['Confirmed', 'Absent'])
    expect(a.match).toBeCloseTo((100 * 30) / 45)
    expect(
      score(p, p, { ...job, criteria: [{ ...job.criteria[0], label: 'Angular' }] }, prefs).match,
    ).toBe(0)
  })
  it.each([
    ['Java', 'JavaScript'],
    ['JavaScript', 'Java'],
    ['C', 'C++'],
    ['C', 'C#'],
    ['React', 'React Native'],
    ['React', 'React Native developer'],
  ])('distinguishes %s from %s', (label, text) => expect(pattern(label).test(text)).toBe(false))
  it('ignores learning plans and duplicates, keeps credentials strict', () => {
    const p = blank()
    p.entries = [item('Skills', 'Stack', 'Learning React')]
    expect(score(p, p, job, prefs).match).toBe(0)
    p.entries[0].role = 'React'
    const a = score(p, p, job, prefs)
    p.entries[0].role = 'React React React'
    expect(score(p, p, job, prefs).overall).toBe(a.overall)
    expect(score(blank(), p, job, prefs).matches[0].status).toBe('Master only')
    expect(score(p, p, { ...job, general: true }, prefs).match).toBeNull()
    expect(score(blank(), blank(), emptyJob(), prefs).overall).toBeNull()
    p.entries[0].role = 'PMP'
    expect(score(p, p, extract('Required: PMP'), prefs).match).toBe(0)
  })
  it('counts overlapping tool-specific dates once', () => {
    const p = blank()
    p.entries = ['A', 'B'].map((n) =>
      item(sections[0], n, 'Engineer', [], {
        start: '2021',
        end: '2022',
        tools: 'Java',
        fullPeriod: true,
      }),
    )
    expect(score(p, p, extract('Required: 3 years of Java'), prefs).match).toBe(50)
    expect(score(p, p, extract('Required: 3 years of React'), prefs).match).toBe(0)
    expect(validDate({ ...p.entries[0], start: '2025' })).toBe(false)
  })
  it('calculates changes and goals', () => {
    expect(measure(180, 10, 'minutes', 'minutes').text).toBe('decreased by 94.4%')
    expect(measure(3, 10, 'hours', 'minutes').text).toBe('decreased by 94.4%')
    expect(measure(20, 25, '%', '%').text).toBe('increased by 5 percentage points')
    expect(() => measure(0, 10, 'hours', 'hours')).toThrow()
    expect(quality('Tested variants to improve signups').outcome).toBe(false)
    expect(quality('Built a check that prevented failures across teams').points).toBe(1)
  })
  it('keeps modes deterministic and manual edits isolated', () => {
    const p = nested(),
      g = group(p),
      snap = structuredClone(g)
    const d = g.drafts[0]
    checkpoint(d, 'Before edit')
    const line = d.data.entries[0].assignments[0].bullets[0]
    line.locked = true
    line.text = 'Assisted with React.'
    expect(generate(p, job, prefs, 1, 0, d).data).toEqual(d.data)
    expect(g.drafts.slice(1)).toEqual(snap.drafts.slice(1))
    expect(p).toEqual(snap.drafts[0].data)
    expect(d.history[0].data).toEqual(p)
    expect(score(p, p, job, prefs)).toEqual(
      score(p, p, job, { ...prefs, useInstructions: true, instructions: 'extra' }),
    )
  })
  it('groups clients and keeps raw fragments', () => {
    const { p, unassigned } = parseText(
      'Sam\nLead\nSomething extra\nExperience\nOrg\nAnalyst | Mar 2020 - Present\nClient: A | Lead | React\n• Built UI.\nClient: B | Analyst | SQL\n• Reviewed costs.',
    )
    expect(p.entries).toHaveLength(1)
    expect(p.entries[0].assignments).toHaveLength(2)
    expect(unassigned).toContain('Something extra')
  })
  it('preserves conflicting saves and validates migration', () => {
    const local = fresh()
    local.groups = [group(sample())]
    const cloud = structuredClone(local)
    cloud.groups[0].title = 'Changed'
    cloud.master = sample()
    const result = merge(local, cloud)
    expect(result.groups).toHaveLength(2)
    expect(result.previous).toHaveLength(1)
    expect(migrate({ ...local, version: 1 }).version).toBe(2)
    expect(() => schema.parse({ ...local, key: 'fake' })).toThrow()
    expect(() => migrate({ version: 3 })).toThrow()
    expect(readFileSync('supabase/migrations/001_workspace.sql', 'utf8')).toContain(
      'with check ((select auth.uid()) = owner)',
    )
  })
  it('uses the identical trusted renderer with escaped text and URLs', () => {
    const p = sample()
    p.name = 'René & Co #1 $50% {ok} ~'
    p.entries[0].bullets[0].evidence = 'private'
    p.links = 'Portfolio | https://example.org/a_b?x=1&y=2#top'
    const actual = JSON.parse(
      execFileSync('node', ['api/render.cjs'], { input: JSON.stringify(printable(p)) }).toString(),
    )
    expect(actual.tex).toBe(tex(p))
    expect(actual.tex).toContain('René \\& Co')
    expect(actual.tex).not.toContain('private')
    expect(links(p)).toHaveLength(1)
    p.links = 'Other | data:text/plain,x'
    expect(() => tex(p)).toThrow()
  })
})

it('selects a shortlist without displacing essential evidence', () => {
  const p = blank()
  p.entries = ['One', 'Two', 'Three', 'Four', 'Five'].map((name, i) =>
    item(sections[3], name, '', [
      i === 4 ? 'Built React components.' : 'Improved workflow by 40% across teams.',
    ]),
  )
  const g = group(p)
  expect(g.drafts[0].data.entries.filter((e) => !e.hidden)).toHaveLength(2)
  expect(g.drafts[1].data.entries.filter((e) => !e.hidden)).toHaveLength(3)
  for (const d of g.drafts) expect(d.data.entries[0].name).toBe('Five')
  expect(p.entries.some((e) => e.hidden)).toBe(false)
})

it('keeps client work and grades within template entries', () => {
  const { p } = parseText(`Jamie
Experience
Example Ltd | London
Engineer | Feb 2025 – Present
Web Developer – Insurance Client | Target, Analytics
• Tested pages for
improved retention.
• Reviewed activity
tracking.
• Validated
reporting.
Java Developer – Car Rental Client | Core Java, SQL
• Automated billing.
Education
Example College | London
CS | Aug 2020 – June 2024
CGPA: 8.58
Example School | London
Science | Aug 2018 – July 2019
Percentage: 89%`)
  expect(p.entries).toHaveLength(3)
  expect(p.entries[0].assignments.map((a) => a.bullets.length)).toEqual([3, 1])
  expect(p.entries[0].assignments[0].bullets[0].text).toBe('Tested pages for improved retention.')
  expect(p.entries.slice(1).map((e) => e.note)).toEqual(['CGPA: 8.58', 'Percentage: 89%'])
  expect(tex(p)).toContain('\\textbf{Java Developer} -- Car Rental Client')
})

describe('Job-specific resumes', () => {
  const ad = extract(
    '**Job Description:**\nJob Summary: Senior App Developer – Adobe Analytics & Adobe Target\nThe developer is responsible for designing, implementing, and optimizing analytics.\n### Key Responsibilities\n- Configure and validate eVars, props, events.\n### Required Skills\n- Adobe Analytics implementation experience.\n- Adobe Target implementation and debugging experience.\n- Adobe Launch / Adobe Data Collection or Tealium iQ experience.\n- Strong JavaScript, HTML, CSS, and browser debugging skills.\n- Knowledge of Adobe Experience Platform Web SDK is strongly preferred.',
  )
  it('separates the role, employer, skills, alternatives and preferences', () => {
    expect(ad.company).toBe('')
    expect(ad.title).toBe('Senior App Developer')
    expect(ad.criteria.map((c) => c.label)).toContain('Adobe Launch or Tealium iQ')
    expect(ad.criteria.find((c) => c.label.includes('SDK'))?.kind).toBe('Preferred')
    expect(
      ad.criteria.every((c) => !c.review && c.label.length < 60 && c.label !== 'implementing'),
    ).toBe(true)
    expect(extract('Job title: Data Analyst\nCompany: Example Ltd\nRequired: SQL').company).toBe(
      'Example Ltd',
    )
  })
  it('asks about analytics implementation and preserves job-only evidence across variants', () => {
    const p = nested()
    p.headline = 'Developer | Web'
    const a = p.entries[0].assignments[0]
    a.tools = 'Adobe Analytics, Adobe Target'
    a.bullets[0].text =
      'Validate tracking in Adobe Analytics using Omnibug to ensure accurate reporting.'
    const c = ad.criteria.find((c) => c.label === 'Adobe Analytics implementation')!
    const report = score(p, p, ad, prefs)
    expect(report.matches.find((x) => x.id === c.id)?.value).toBe(0.5)
    expect(report.ats).not.toBeNull()
    const before = structuredClone(p)
    c.proof = 'Configured eVars in Adobe Analytics for checkout reporting.'
    c.destination = a.id
    c.answer = 'Confirmed example'
    const drafts = variants.map((_, i) => generate(p, ad, prefs, 1, i).data)
    expect(new Set(drafts.map(tex)).size).toBe(3)
    for (const d of drafts) {
      expect(d.entries[0].assignments[0].bullets.some((b) => b.text === c.proof)).toBe(true)
      expect(score(d, p, ad, prefs).matches.find((x) => x.id === c.id)?.value).toBe(1)
    }
    expect(p).toEqual(before)
  })
})
