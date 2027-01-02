import { definePage, defineSection, link, text, textarea } from '../schema';

/*
 * The words around the completed projects: the /projects page, one project's
 * page, and the labels their cards use everywhere. The projects themselves are
 * in Admin → Projects.
 */

export const PROJECTS_PAGE = definePage({
  label: 'Projects',
  path: '/projects',
  sections: {
    hero: defineSection({
      label: 'Top of the page',
      hideable: false,
      fields: {
        eyebrow: text('Eyebrow', 'Our work', { max: 60 }),
        heading: text('Headline', 'Websites and SEO projects we have completed', {
          max: 120,
          required: true,
        }),
        intro: textarea(
          'Intro text',
          'Real client websites we planned, built and optimised. Open a project to see what the client needed and what we did.',
          { markdown: 'inline', max: 500 },
        ),
        empty: text('Text while there are no projects', 'Our first projects will be here soon.', {
          max: 160,
        }),
      },
    }),
    labels: defineSection({
      label: 'Cards and headings',
      description: 'The words on every project card and the headings on a project’s own page.',
      hideable: false,
      fields: {
        tag_web: text('Tag for website work', 'Web development', { max: 40, required: true }),
        tag_seo: text('Tag for SEO work', 'SEO', { max: 40, required: true }),
        see: text('Card button', 'See the project', { max: 40, required: true }),
        visit: text('Link to the client’s website', 'Visit website', {
          max: 40,
          hint: 'Leave it blank to hide the link everywhere.',
        }),
        client: text('Heading: the client', 'The client', { max: 60 }),
        need: text('Heading: what they needed', 'What they needed', { max: 60 }),
        web: text('Heading: website work', 'What we built', { max: 60 }),
        seo: text('Heading: SEO work', 'What we did for SEO', { max: 60 }),
        results: text('Heading: results', 'Results', { max: 60 }),
        gallery: text('Heading: pictures', 'A look at the website', { max: 60 }),
        testimonial: text('Heading: the client’s words', 'What the client says', { max: 60 }),
        more: text('Heading: other projects', 'More projects', { max: 60 }),
      },
    }),
    cta: defineSection({
      label: 'Last part of the page',
      fields: {
        heading: text('Heading', 'Want a website like this?', { max: 120 }),
        body: text('Text', 'Tell us what you need and we will send a written price.', { max: 200 }),
        primary: link('Main button', {
          label: 'Start your project',
          href: '/contact?subject=web%20development',
        }),
        secondary: link('Second button', {
          label: 'See web development prices',
          href: '/web-development-services#prices',
        }),
      },
    }),
  },
});
