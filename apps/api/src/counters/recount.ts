import { COMMENT_WEIGHT, RANKING_EPOCH_SECONDS, RANKING_GRAVITY_SECONDS } from '@devlink/contracts';
import type { PrismaClient } from '../generated/prisma/client';

/**
 * Rebuilds every denormalised counter from the rows that are the actual source
 * of truth.
 *
 * Denormalised counters are the right call for a ranked feed — they turn ranking
 * into an indexed `ORDER BY` — but they are only safe if there is a way to prove
 * them. This is that way: `pnpm db:recount` recomputes everything, and the e2e
 * suite runs it after exercising the API to assert nothing drifted.
 *
 * The score and hotScore expressions here are the SQL twin of
 * `calculateScore` / `calculateHotScore` in @devlink/contracts.
 */
export async function recountAll(prisma: PrismaClient): Promise<void> {
  // 1. Post reaction and comment counts.
  await prisma.$executeRaw`
    UPDATE "posts" p SET
      "likeCount"    = (SELECT count(*) FROM "reactions" r WHERE r."postId" = p."id" AND r."type" = 'LIKE'),
      "dislikeCount" = (SELECT count(*) FROM "reactions" r WHERE r."postId" = p."id" AND r."type" = 'DISLIKE'),
      "commentCount" = (SELECT count(*) FROM "comments" c WHERE c."postId" = p."id" AND c."deletedAt" IS NULL)
  `;

  // 2. Derived ranking values.
  await prisma.$executeRaw`
    UPDATE "posts" p SET
      "score" = ("likeCount" - "dislikeCount") + "commentCount" * ${COMMENT_WEIGHT}::int
  `;
  await prisma.$executeRaw`
    UPDATE "posts" p SET
      "hotScore" = (
        sign("score") * log(greatest(abs("score"), 1)::numeric)
        + (extract(epoch from "createdAt") - ${RANKING_EPOCH_SECONDS}::numeric)
          / ${RANKING_GRAVITY_SECONDS}::numeric
      )::double precision
  `;

  // 3. Comment counters. A deleted comment keeps its replies but loses its votes.
  await prisma.$executeRaw`
    UPDATE "comments" c SET
      "likeCount"    = CASE WHEN c."deletedAt" IS NULL
                       THEN (SELECT count(*) FROM "reactions" r WHERE r."commentId" = c."id" AND r."type" = 'LIKE')
                       ELSE 0 END,
      "dislikeCount" = CASE WHEN c."deletedAt" IS NULL
                       THEN (SELECT count(*) FROM "reactions" r WHERE r."commentId" = c."id" AND r."type" = 'DISLIKE')
                       ELSE 0 END,
      "replyCount"   = (SELECT count(*) FROM "comments" child WHERE child."parentId" = c."id")
  `;
  await prisma.$executeRaw`UPDATE "comments" SET "score" = "likeCount" - "dislikeCount"`;

  // 4. Per-developer activity and reputation.
  await prisma.$executeRaw`
    UPDATE "users" u SET
      "postCount"    = (SELECT count(*) FROM "posts" p WHERE p."authorId" = u."id"),
      "commentCount" = (SELECT count(*) FROM "comments" c WHERE c."authorId" = u."id" AND c."deletedAt" IS NULL),
      "reputation"   = coalesce((SELECT sum(p."score") FROM "posts" p WHERE p."authorId" = u."id"), 0)
  `;

  // 5. Tag post counts.
  await prisma.$executeRaw`
    UPDATE "tags" t SET
      "postCount" = (SELECT count(*) FROM "post_tags" pt WHERE pt."tagId" = t."id")
  `;
}
