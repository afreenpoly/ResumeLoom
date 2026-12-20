import { blank, item, task, sections } from './model'
export const sampleJob =
  'Product Designer at Fieldwork\nWe are looking for a product designer to build accessible experiences.\nRequired: Figma, prototyping and user research.\nPreferred: design systems and HTML.\nResponsibilities: Conduct usability testing and collaborate with engineers.'
export function sample() {
  return {
    ...blank(),
    name: 'Maya Bennett',
    headline: 'Product Designer',
    email: 'maya@example.com',
    phone: '+1 415 555 0142',
    location: 'San Francisco, CA',
    links: 'Portfolio | https://example.com\nLinkedIn | https://example.org',
    summary:
      'Product designer with five years of experience turning complex workflows into accessible, intuitive tools for growing teams.',
    entries: [
      item(
        sections[0],
        'Fieldstone Studio',
        'Senior Product Designer',
        [
          'Redesigned the onboarding flow for a collaboration platform, increasing activation by 24% across 12,000 new accounts.',
          'Built a shared Figma library of 80 accessible components with engineering, reducing design handoff time by 30%.',
          'Conducted usability testing with 18 customers to simplify team permissions.',
        ],
        { location: 'San Francisco, CA', start: 'Jun 2023', end: 'Present' },
      ),
      item(
        sections[0],
        'Northline Labs',
        'Product Designer',
        [
          'Led user research and prototyping for a mobile scheduling tool used by 40 clinics.',
          'Partnered with engineers to refine appointment reminders, reducing missed bookings by 16%.',
        ],
        { start: 'Aug 2020', end: 'May 2023', location: 'Portland, OR' },
      ),
      item('Education', 'Westbridge University', 'BFA in Interaction Design', [], {
        location: 'Portland, OR',
        start: 'Aug 2016',
        end: 'May 2020',
      }),
      item('Skills', 'Design', 'User research, prototyping, design systems, accessibility'),
      item('Skills', 'Tools', 'Figma, FigJam, Webflow, Adobe Illustrator'),
      item(
        'Projects / Open-Source',
        'Wayfinder',
        'Design Lead',
        ['Designed an accessible route planner with a team of three volunteers.'],
        { url: 'https://example.org/map', tools: 'Figma, Mapbox' },
      ),
      item('Honors & Awards', 'Emerging Designer Award', 'Westbridge Design Guild', [], {
        end: '2020',
      }),
    ],
  }
}
export function nested() {
  return {
    ...blank(),
    name: 'René Cole',
    entries: [
      item(sections[0], 'A & B', 'Consultant', [], {
        assignments: [
          task('Retail team', 'Developer', 'React', ['Built accessible screens.']),
          task('Bank', 'Analyst', 'SQL', ['Reviewed weekly reports.']),
        ],
      }),
    ],
  }
}
