/**
 * Seeds a realistic DevLink instance: 10 developers with real profiles, 20
 * hand-written posts, threaded discussions and a plausible spread of reactions.
 *
 *   pnpm db:seed
 *
 * The script is deterministic (fixed PRNG seed) and idempotent (it truncates
 * first), so `pnpm db:seed` twice in a row produces byte-identical data — which
 * matters when screenshots, demos and tests all read from it.
 */
import { hash } from '@node-rs/argon2';
import { buildExcerpt, estimateReadingMinutes } from '../src/common/utils/markdown';
import { buildPostSlug } from '../src/common/utils/slug';
import { recountAll } from '../src/counters/recount';
import type { PrismaClient, ReactionType } from '../src/generated/prisma/client';
import { createScriptClient } from './client';
import { COMMENT_THREADS, type SeedComment } from './seed-comments';
import { DEVELOPERS } from './seed-data';
import { POSTS } from './seed-posts';

/** Every seeded account shares this password — it is printed at the end. */
const SEED_PASSWORD = 'Passw0rd!Dev';

/**
 * Deterministic PRNG (mulberry32). `Math.random()` would make every seed run
 * produce a different feed, which makes screenshots and demos unreproducible.
 */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(20260211);
const chance = (probability: number): boolean => random() < probability;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function daysAgo(days: number, jitterHours = 0): Date {
  const jitter = jitterHours > 0 ? Math.floor(random() * jitterHours * HOUR) : 0;
  return new Date(Date.now() - days * DAY - jitter);
}

async function seedDevelopers(prisma: PrismaClient): Promise<Map<string, string>> {
  // One hash, reused: Argon2id is intentionally slow, and hashing the same
  // password ten times would add seconds to every seed run for no benefit.
  const passwordHash = await hash(SEED_PASSWORD, {
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
  });

  const ids = new Map<string, string>();

  for (const [index, developer] of DEVELOPERS.entries()) {
    const user = await prisma.user.create({
      data: {
        email: developer.email,
        username: developer.username,
        name: developer.name,
        passwordHash,
        headline: developer.headline,
        bio: developer.bio,
        location: developer.location,
        availableForWork: developer.availableForWork,
        githubUrl: developer.githubUrl ?? null,
        websiteUrl: developer.websiteUrl ?? null,
        linkedinUrl: developer.linkedinUrl ?? null,
        createdAt: daysAgo(400 - index * 21, 12),
        skills: {
          create: developer.skills.map((skill, position) => ({
            name: skill.name,
            level: skill.level,
            yearsOfExperience: skill.years ?? null,
            position,
          })),
        },
        experiences: {
          create: developer.experiences.map((experience) => ({
            title: experience.title,
            company: experience.company,
            employmentType: experience.employmentType,
            location: experience.location ?? null,
            startDate: new Date(`${experience.startDate}T00:00:00.000Z`),
            endDate: experience.endDate ? new Date(`${experience.endDate}T00:00:00.000Z`) : null,
            isCurrent: experience.isCurrent ?? false,
            description: experience.description,
            technologies: experience.technologies,
          })),
        },
      },
      select: { id: true, username: true },
    });

    ids.set(user.username, user.id);
  }

  return ids;
}

async function seedTags(prisma: PrismaClient): Promise<Map<string, string>> {
  const slugs = [...new Set(POSTS.flatMap((post) => post.tags))].sort();
  const ids = new Map<string, string>();

  for (const slug of slugs) {
    const tag = await prisma.tag.create({ data: { slug, name: slug }, select: { id: true } });
    ids.set(slug, tag.id);
  }

  return ids;
}

async function seedPosts(
  prisma: PrismaClient,
  userIds: Map<string, string>,
  tagIds: Map<string, string>,
): Promise<{ id: string; createdAt: Date; index: number }[]> {
  const created: { id: string; createdAt: Date; index: number }[] = [];

  for (const [index, post] of POSTS.entries()) {
    const authorId = userIds.get(post.author);
    if (!authorId) throw new Error(`Unknown seed author: ${post.author}`);

    const createdAt = daysAgo(post.daysAgo, 18);
    const row = await prisma.post.create({
      data: {
        authorId,
        title: post.title,
        slug: buildPostSlug(post.title),
        body: post.body,
        excerpt: buildExcerpt(post.body),
        readingMinutes: estimateReadingMinutes(post.body),
        createdAt,
        updatedAt: createdAt,
        tags: {
          create: post.tags.map((slug) => ({ tagId: tagIds.get(slug) as string })),
        },
      },
      select: { id: true, createdAt: true },
    });

    created.push({ id: row.id, createdAt: row.createdAt, index });
  }

  return created;
}

async function seedComments(
  prisma: PrismaClient,
  userIds: Map<string, string>,
  posts: { id: string; createdAt: Date; index: number }[],
): Promise<string[]> {
  const commentIds: string[] = [];

  const insert = async (
    postId: string,
    postCreatedAt: Date,
    comment: SeedComment,
    parentId: string | null,
    depth: number,
  ): Promise<void> => {
    const authorId = userIds.get(comment.author);
    if (!authorId) throw new Error(`Unknown seed commenter: ${comment.author}`);

    const createdAt = new Date(postCreatedAt.getTime() + comment.hoursAfter * HOUR);
    const row = await prisma.comment.create({
      data: {
        postId,
        authorId,
        parentId,
        depth,
        body: comment.body,
        createdAt,
        updatedAt: createdAt,
      },
      select: { id: true },
    });

    commentIds.push(row.id);

    for (const reply of comment.replies ?? []) {
      await insert(postId, postCreatedAt, reply, row.id, depth + 1);
    }
  };

  for (const post of posts) {
    for (const thread of COMMENT_THREADS[post.index] ?? []) {
      await insert(post.id, post.createdAt, thread, null, 0);
    }
  }

  return commentIds;
}

/**
 * Reactions are weighted so the feed has a believable shape: a couple of
 * standout posts, a long tail of modest ones, and a realistic ~9:1 like ratio.
 */
async function seedReactions(
  prisma: PrismaClient,
  userIds: Map<string, string>,
  posts: { id: string; index: number }[],
  commentIds: string[],
): Promise<number> {
  const everyone = [...userIds.values()];
  const rows: { userId: string; postId?: string; commentId?: string; type: ReactionType }[] = [];

  for (const post of posts) {
    // A few posts are hits, most are ordinary — that is what makes ranking visible.
    const popularity = post.index % 7 === 0 ? 0.95 : post.index % 3 === 0 ? 0.7 : 0.45;
    for (const userId of everyone) {
      if (!chance(popularity)) continue;
      rows.push({ userId, postId: post.id, type: chance(0.9) ? 'LIKE' : 'DISLIKE' });
    }
  }

  for (const commentId of commentIds) {
    for (const userId of everyone) {
      if (!chance(0.3)) continue;
      rows.push({ userId, commentId, type: chance(0.92) ? 'LIKE' : 'DISLIKE' });
    }
  }

  // createMany in one round-trip; the (userId, target) unique indexes guarantee
  // the generator above never produced a duplicate.
  await prisma.reaction.createMany({ data: rows });
  return rows.length;
}

async function main(): Promise<void> {
  const prisma = createScriptClient();
  const started = Date.now();

  try {
    process.stdout.write('Clearing existing data…\n');
    await prisma.$executeRaw`TRUNCATE TABLE
      "reactions", "post_tags", "comments", "posts", "tags",
      "skills", "experiences", "refresh_tokens", "users"
      RESTART IDENTITY CASCADE`;

    const userIds = await seedDevelopers(prisma);
    process.stdout.write(`  ${userIds.size} developers\n`);

    const tagIds = await seedTags(prisma);
    process.stdout.write(`  ${tagIds.size} tags\n`);

    const posts = await seedPosts(prisma, userIds, tagIds);
    process.stdout.write(`  ${posts.length} posts\n`);

    const commentIds = await seedComments(prisma, userIds, posts);
    process.stdout.write(`  ${commentIds.length} comments and replies\n`);

    const reactionCount = await seedReactions(prisma, userIds, posts, commentIds);
    process.stdout.write(`  ${reactionCount} reactions\n`);

    // Counters were bypassed above (rows were inserted directly), so derive them
    // all from the source rows — the same routine `pnpm db:recount` runs.
    await recountAll(prisma);
    process.stdout.write('  counters and ranking rebuilt\n');

    const top = await prisma.post.findMany({
      orderBy: { hotScore: 'desc' },
      take: 3,
      select: { title: true, score: true, hotScore: true },
    });

    process.stdout.write(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s\n\n`);
    process.stdout.write('Top of the Hot feed:\n');
    for (const post of top) {
      process.stdout.write(
        `  ${post.score.toString().padStart(3)} pts  ${post.title.slice(0, 62)}\n`,
      );
    }
    process.stdout.write(`\nSign in with any of these:\n`);
    for (const developer of DEVELOPERS.slice(0, 3)) {
      process.stdout.write(`  ${developer.email.padEnd(22)} ${SEED_PASSWORD}\n`);
    }
    process.stdout.write(`  …and ${DEVELOPERS.length - 3} more (same password)\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`\nSeed failed: ${String(error)}\n`);
  process.exit(1);
});
