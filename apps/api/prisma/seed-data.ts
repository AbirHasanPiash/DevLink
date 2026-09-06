import type { EmploymentType, SkillLevel } from '../src/generated/prisma/client';

/**
 * Hand-written seed content.
 *
 * Real prose and real code beat generated lorem ipsum here: the ranking,
 * excerpt, reading-time and full-text-search features are only visibly working
 * if the data they operate on is actually readable.
 */

export interface SeedSkill {
  name: string;
  level: SkillLevel;
  years?: number;
}

export interface SeedExperience {
  title: string;
  company: string;
  employmentType: EmploymentType;
  location?: string;
  startDate: string;
  endDate?: string;
  isCurrent?: boolean;
  description: string;
  technologies: string[];
}

export interface SeedDeveloper {
  username: string;
  name: string;
  email: string;
  headline: string;
  bio: string;
  location: string;
  availableForWork: boolean;
  githubUrl?: string;
  websiteUrl?: string;
  linkedinUrl?: string;
  skills: SeedSkill[];
  experiences: SeedExperience[];
}

export const DEVELOPERS: SeedDeveloper[] = [
  {
    username: 'ada',
    name: 'Ada Okonkwo',
    email: 'ada@devlink.dev',
    headline: 'Backend engineer — Postgres, Node, and boring reliable systems',
    bio: 'I like databases more than is healthy. Currently working on payment infrastructure and writing about the parts nobody documents.',
    location: 'Lagos, Nigeria',
    availableForWork: false,
    githubUrl: 'https://github.com/ada',
    websiteUrl: 'https://ada.dev',
    skills: [
      { name: 'PostgreSQL', level: 'EXPERT', years: 9 },
      { name: 'TypeScript', level: 'EXPERT', years: 8 },
      { name: 'NestJS', level: 'ADVANCED', years: 5 },
      { name: 'Kafka', level: 'ADVANCED', years: 4 },
      { name: 'Go', level: 'INTERMEDIATE', years: 3 },
    ],
    experiences: [
      {
        title: 'Staff Backend Engineer',
        company: 'Paystack',
        employmentType: 'FULL_TIME',
        location: 'Lagos, Nigeria',
        startDate: '2022-03-01',
        isCurrent: true,
        description:
          'Own the ledger service that settles every transaction on the platform. Cut p99 settlement latency from 1.8s to 210ms by replacing an ORM-driven aggregation with a materialised balance table and a single-statement update path.',
        technologies: ['PostgreSQL', 'TypeScript', 'NestJS', 'Kafka'],
      },
      {
        title: 'Senior Software Engineer',
        company: 'Andela',
        employmentType: 'FULL_TIME',
        location: 'Remote',
        startDate: '2019-01-15',
        endDate: '2022-02-28',
        description:
          'Built and ran the internal matching service pairing engineers with client teams. Led the migration from a single Rails monolith to four Node services without a maintenance window.',
        technologies: ['Node.js', 'Ruby', 'PostgreSQL', 'Redis'],
      },
    ],
  },
  {
    username: 'linh',
    name: 'Linh Tran',
    email: 'linh@devlink.dev',
    headline: 'Frontend architect · React, accessibility, design systems',
    bio: 'Ten years of turning Figma files into things that work with a keyboard and a screen reader. Currently obsessed with what React Server Components mean for design systems.',
    location: 'Berlin, Germany',
    availableForWork: true,
    githubUrl: 'https://github.com/linh',
    linkedinUrl: 'https://linkedin.com/in/linh',
    skills: [
      { name: 'React', level: 'EXPERT', years: 10 },
      { name: 'TypeScript', level: 'EXPERT', years: 8 },
      { name: 'Accessibility', level: 'EXPERT', years: 7 },
      { name: 'Next.js', level: 'ADVANCED', years: 5 },
      { name: 'CSS', level: 'EXPERT', years: 11 },
    ],
    experiences: [
      {
        title: 'Principal Frontend Engineer',
        company: 'Zalando',
        employmentType: 'FULL_TIME',
        location: 'Berlin, Germany',
        startDate: '2021-06-01',
        isCurrent: true,
        description:
          'Steward of the design system used by 40+ product teams. Took the component library from 62% to 100% WCAG 2.2 AA coverage and shipped an automated audit that blocks regressions in CI.',
        technologies: ['React', 'TypeScript', 'Storybook', 'Playwright'],
      },
      {
        title: 'Senior Frontend Engineer',
        company: 'SoundCloud',
        employmentType: 'FULL_TIME',
        location: 'Berlin, Germany',
        startDate: '2017-09-01',
        endDate: '2021-05-31',
        description:
          'Rebuilt the web player around a virtualised waveform renderer. Reduced main-thread work by 70% on low-end Android.',
        technologies: ['React', 'Canvas', 'Web Audio API'],
      },
    ],
  },
  {
    username: 'marco',
    name: 'Marco Ferreira',
    email: 'marco@devlink.dev',
    headline: 'Platform engineer. Kubernetes when it earns its keep.',
    bio: 'I spend my days making deploys boring. Strong opinions about observability, weakly held opinions about YAML.',
    location: 'Lisbon, Portugal',
    availableForWork: false,
    githubUrl: 'https://github.com/marco',
    skills: [
      { name: 'Kubernetes', level: 'EXPERT', years: 7 },
      { name: 'Terraform', level: 'ADVANCED', years: 6 },
      { name: 'Go', level: 'ADVANCED', years: 5 },
      { name: 'Observability', level: 'EXPERT', years: 6 },
      { name: 'AWS', level: 'ADVANCED', years: 8 },
    ],
    experiences: [
      {
        title: 'Staff Platform Engineer',
        company: 'Remote',
        employmentType: 'FULL_TIME',
        location: 'Lisbon, Portugal',
        startDate: '2023-01-09',
        isCurrent: true,
        description:
          'Run the internal developer platform: 300 services, 90 second median deploy. Replaced a bespoke Helm sprawl with a single golden-path template and cut onboarding for a new service from two days to twenty minutes.',
        technologies: ['Kubernetes', 'Go', 'Terraform', 'OpenTelemetry'],
      },
      {
        title: 'Site Reliability Engineer',
        company: 'Farfetch',
        employmentType: 'FULL_TIME',
        location: 'Porto, Portugal',
        startDate: '2019-04-01',
        endDate: '2022-12-16',
        description:
          'On-call for the checkout path through four Black Fridays. Built the load-shedding layer that kept the site up during the 2021 traffic spike.',
        technologies: ['Kubernetes', 'Prometheus', 'Python'],
      },
    ],
  },
  {
    username: 'priya',
    name: 'Priya Raman',
    email: 'priya@devlink.dev',
    headline: 'ML engineer turned product engineer',
    bio: 'Formerly training models, now shipping the products around them. Interested in the unglamorous plumbing that decides whether an ML feature actually works.',
    location: 'Bengaluru, India',
    availableForWork: true,
    githubUrl: 'https://github.com/priya',
    skills: [
      { name: 'Python', level: 'EXPERT', years: 9 },
      { name: 'PyTorch', level: 'ADVANCED', years: 5 },
      { name: 'TypeScript', level: 'INTERMEDIATE', years: 3 },
      { name: 'PostgreSQL', level: 'ADVANCED', years: 6 },
      { name: 'Airflow', level: 'ADVANCED', years: 4 },
    ],
    experiences: [
      {
        title: 'Senior Product Engineer',
        company: 'Razorpay',
        employmentType: 'FULL_TIME',
        location: 'Bengaluru, India',
        startDate: '2023-07-03',
        isCurrent: true,
        description:
          'Built the fraud-review console used by the risk team. The interesting problem was not the model — it was giving a human 800ms of context before they click approve.',
        technologies: ['Python', 'TypeScript', 'PostgreSQL'],
      },
      {
        title: 'Machine Learning Engineer',
        company: 'Flipkart',
        employmentType: 'FULL_TIME',
        location: 'Bengaluru, India',
        startDate: '2020-02-01',
        endDate: '2023-06-30',
        description:
          'Owned ranking for the search results page. Shipped the feature store that ended three years of training/serving skew bugs.',
        technologies: ['Python', 'PyTorch', 'Airflow', 'Redis'],
      },
    ],
  },
  {
    username: 'sam',
    name: 'Sam Whitfield',
    email: 'sam@devlink.dev',
    headline: 'Rust, systems, and compilers I do not fully understand yet',
    bio: 'Writing a toy database in public so that I finally understand B-trees. Ex-embedded, currently paid to make things fast.',
    location: 'Bristol, United Kingdom',
    availableForWork: false,
    githubUrl: 'https://github.com/sam',
    skills: [
      { name: 'Rust', level: 'EXPERT', years: 6 },
      { name: 'C', level: 'ADVANCED', years: 12 },
      { name: 'WebAssembly', level: 'ADVANCED', years: 4 },
      { name: 'Linux', level: 'EXPERT', years: 14 },
    ],
    experiences: [
      {
        title: 'Systems Engineer',
        company: 'Cloudflare',
        employmentType: 'FULL_TIME',
        location: 'London, United Kingdom',
        startDate: '2021-11-01',
        isCurrent: true,
        description:
          'Work on the edge runtime. Shaved 12% off cold-start time by restructuring how isolates share compiled module caches.',
        technologies: ['Rust', 'WebAssembly', 'V8'],
      },
      {
        title: 'Firmware Engineer',
        company: 'Dyson',
        employmentType: 'FULL_TIME',
        location: 'Malmesbury, United Kingdom',
        startDate: '2015-08-01',
        endDate: '2021-10-15',
        description: 'Motor control firmware. Learned that a 3ms deadline is a real deadline.',
        technologies: ['C', 'ARM', 'RTOS'],
      },
    ],
  },
  {
    username: 'yuki',
    name: 'Yuki Nakamura',
    email: 'yuki@devlink.dev',
    headline: 'Mobile engineer · React Native and the native bits underneath',
    bio: 'Ten years of apps. I care about startup time, battery, and the 200ms nobody notices until it is 900ms.',
    location: 'Tokyo, Japan',
    availableForWork: true,
    githubUrl: 'https://github.com/yuki',
    skills: [
      { name: 'React Native', level: 'EXPERT', years: 7 },
      { name: 'Swift', level: 'ADVANCED', years: 6 },
      { name: 'Kotlin', level: 'ADVANCED', years: 5 },
      { name: 'TypeScript', level: 'ADVANCED', years: 7 },
    ],
    experiences: [
      {
        title: 'Lead Mobile Engineer',
        company: 'Mercari',
        employmentType: 'FULL_TIME',
        location: 'Tokyo, Japan',
        startDate: '2022-04-01',
        isCurrent: true,
        description:
          'Own the buyer app. Cut time-to-interactive by 40% by moving the listing feed to a native list surface behind the same JS API.',
        technologies: ['React Native', 'Swift', 'Kotlin'],
      },
      {
        title: 'iOS Engineer',
        company: 'Cookpad',
        employmentType: 'FULL_TIME',
        location: 'Tokyo, Japan',
        startDate: '2018-04-01',
        endDate: '2022-03-31',
        description: 'Recipe search and the offline cache behind it.',
        technologies: ['Swift', 'CoreData'],
      },
    ],
  },
  {
    username: 'noor',
    name: 'Noor Haddad',
    email: 'noor@devlink.dev',
    headline: 'Security engineer — appsec, threat modelling, and saying no politely',
    bio: 'I review other people’s code for a living. Most bugs are boring; the boring ones are what get you.',
    location: 'Amman, Jordan',
    availableForWork: false,
    githubUrl: 'https://github.com/noor',
    skills: [
      { name: 'Application Security', level: 'EXPERT', years: 8 },
      { name: 'Threat Modelling', level: 'EXPERT', years: 6 },
      { name: 'Python', level: 'ADVANCED', years: 9 },
      { name: 'Cryptography', level: 'INTERMEDIATE', years: 5 },
    ],
    experiences: [
      {
        title: 'Senior Security Engineer',
        company: 'Snyk',
        employmentType: 'FULL_TIME',
        location: 'Remote',
        startDate: '2021-02-01',
        isCurrent: true,
        description:
          'Product security for the developer-facing platform. Built the threat-model template that every new service now ships with.',
        technologies: ['Python', 'Go', 'AWS'],
      },
      {
        title: 'Penetration Tester',
        company: 'Independent',
        employmentType: 'FREELANCE',
        location: 'Amman, Jordan',
        startDate: '2017-06-01',
        endDate: '2021-01-31',
        description: 'Web and mobile assessments for fintech clients across MENA.',
        technologies: ['Burp Suite', 'Python'],
      },
    ],
  },
  {
    username: 'tomas',
    name: 'Tomás Herrera',
    email: 'tomas@devlink.dev',
    headline: 'Full-stack, mostly TypeScript, occasionally dangerous with SQL',
    bio: 'Third startup, first one that is profitable. I write about the trade-offs nobody warns you about when you are the whole engineering team.',
    location: 'Mexico City, Mexico',
    availableForWork: true,
    githubUrl: 'https://github.com/tomas',
    websiteUrl: 'https://tomas.mx',
    skills: [
      { name: 'TypeScript', level: 'EXPERT', years: 7 },
      { name: 'Next.js', level: 'ADVANCED', years: 4 },
      { name: 'PostgreSQL', level: 'ADVANCED', years: 6 },
      { name: 'NestJS', level: 'INTERMEDIATE', years: 3 },
      { name: 'Stripe', level: 'ADVANCED', years: 4 },
    ],
    experiences: [
      {
        title: 'Founding Engineer',
        company: 'Cobalt',
        employmentType: 'FULL_TIME',
        location: 'Mexico City, Mexico',
        startDate: '2023-05-01',
        isCurrent: true,
        description:
          'Everything from the Terraform to the pricing page. Went from zero to 4 000 paying teams on a stack two people can hold in their heads.',
        technologies: ['TypeScript', 'Next.js', 'PostgreSQL', 'Stripe'],
      },
      {
        title: 'Software Engineer',
        company: 'Kavak',
        employmentType: 'FULL_TIME',
        location: 'Mexico City, Mexico',
        startDate: '2020-08-01',
        endDate: '2023-04-28',
        description: 'Inventory and pricing services for the used-car marketplace.',
        technologies: ['TypeScript', 'Node.js', 'PostgreSQL'],
      },
    ],
  },
  {
    username: 'grace',
    name: 'Grace Mbeki',
    email: 'grace@devlink.dev',
    headline: 'Data engineer — pipelines that do not wake me at 3am',
    bio: 'dbt, Airflow, and a healthy suspicion of any dashboard nobody can explain.',
    location: 'Cape Town, South Africa',
    availableForWork: true,
    githubUrl: 'https://github.com/grace',
    skills: [
      { name: 'SQL', level: 'EXPERT', years: 10 },
      { name: 'dbt', level: 'ADVANCED', years: 5 },
      { name: 'Airflow', level: 'ADVANCED', years: 6 },
      { name: 'Python', level: 'ADVANCED', years: 8 },
      { name: 'Snowflake', level: 'ADVANCED', years: 4 },
    ],
    experiences: [
      {
        title: 'Lead Data Engineer',
        company: 'Yoco',
        employmentType: 'FULL_TIME',
        location: 'Cape Town, South Africa',
        startDate: '2022-09-01',
        isCurrent: true,
        description:
          'Own the warehouse. Rewrote the nightly settlement model from 90 minutes to 6 by fixing one join and deleting 400 lines.',
        technologies: ['SQL', 'dbt', 'Snowflake', 'Airflow'],
      },
      {
        title: 'Analytics Engineer',
        company: 'Takealot',
        employmentType: 'FULL_TIME',
        location: 'Cape Town, South Africa',
        startDate: '2019-03-01',
        endDate: '2022-08-31',
        description: 'Built the first properly tested dbt project the company had.',
        technologies: ['SQL', 'dbt', 'Python'],
      },
    ],
  },
  {
    username: 'eli',
    name: 'Eli Rosenberg',
    email: 'eli@devlink.dev',
    headline: 'Developer experience · CI that finishes before you lose focus',
    bio: 'I optimise the gap between "I wrote it" and "it is live". Monorepos, caching, and deleting flaky tests.',
    location: 'Tel Aviv, Israel',
    availableForWork: false,
    githubUrl: 'https://github.com/eli',
    skills: [
      { name: 'CI/CD', level: 'EXPERT', years: 8 },
      { name: 'TypeScript', level: 'ADVANCED', years: 7 },
      { name: 'Bazel', level: 'INTERMEDIATE', years: 3 },
      { name: 'Docker', level: 'EXPERT', years: 9 },
    ],
    experiences: [
      {
        title: 'Developer Experience Lead',
        company: 'Wix',
        employmentType: 'FULL_TIME',
        location: 'Tel Aviv, Israel',
        startDate: '2022-01-02',
        isCurrent: true,
        description:
          'Took the monorepo CI from 34 minutes to 7 with remote caching and honest test sharding. The hard part was convincing people to delete tests.',
        technologies: ['TypeScript', 'Bazel', 'Docker'],
      },
      {
        title: 'Backend Engineer',
        company: 'Lemonade',
        employmentType: 'FULL_TIME',
        location: 'Tel Aviv, Israel',
        startDate: '2018-05-01',
        endDate: '2021-12-30',
        description: 'Claims automation services.',
        technologies: ['Python', 'PostgreSQL'],
      },
    ],
  },
];
