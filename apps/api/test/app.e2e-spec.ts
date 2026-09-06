import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { COMMENT_WEIGHT, calculateHotScore } from '@devlink/contracts';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../src/common/constants';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { recountAll } from '../src/counters/recount';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Integration tests against a real PostgreSQL database.
 *
 * These exercise the parts unit tests deliberately cannot reach: the SQL that
 * maintains the ranking counters, the keyset queries, the full-text index, the
 * database constraints, and the response envelope as it actually goes over the
 * wire.
 */
describe('DevLink API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let http: () => request.Agent;

  const password = 'Correct-Horse-9';
  let ada: { token: string; id: string; username: string };
  let linh: { token: string; id: string; username: string };

  const registerUser = async (username: string) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: `${username} Tester`,
        username,
        email: `${username}@devlink.test`,
        password,
      })
      .expect(201);

    return {
      token: response.body.data.tokens.accessToken as string,
      refreshToken: response.body.data.tokens.refreshToken as string,
      id: response.body.data.user.id as string,
      username,
    };
  };

  const createPost = async (token: string, overrides: Record<string, unknown> = {}) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Keyset pagination for a moving feed',
        body: 'A body long enough to satisfy the minimum length rule for a post.',
        tags: ['postgresql'],
        ...overrides,
      })
      .expect(201);
    return response.body.data;
  };

  beforeAll(async () => {
    // Rate limits are raised (not disabled) in test/setup-env.ts, so the
    // throttler stays wired exactly as it ships.
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'health/ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    prisma = app.get(PrismaService);
    http = () => request(app.getHttpServer());

    await prisma.truncateAll();
    ada = await registerUser('ada');
    linh = await registerUser('linh');
  });

  afterAll(async () => {
    await prisma.truncateAll();
    await app.close();
  });

  describe('response envelope', () => {
    it('wraps success payloads and echoes the request id', async () => {
      const response = await http().get('/api/v1/posts').expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: expect.any(Array),
        meta: { requestId: expect.any(String), timestamp: expect.any(String) },
      });
      expect(response.headers['x-request-id']).toBe(response.body.meta.requestId);
    });

    it('adopts an upstream request id so one id spans the whole call chain', async () => {
      const response = await http()
        .get('/api/v1/posts')
        .set('x-request-id', 'upstream-id-123')
        .expect(200);

      expect(response.body.meta.requestId).toBe('upstream-id-123');
    });

    it('uses the documented error envelope for failures', async () => {
      const response = await http().get('/api/v1/posts/does-not-exist').expect(404);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 404,
        code: 'NOT_FOUND',
        errors: [],
        meta: { path: '/api/v1/posts/does-not-exist' },
      });
    });
  });

  describe('auth', () => {
    it('sets httpOnly cookies alongside the token payload', async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .send({ identifier: 'ada@devlink.test', password })
        .expect(200);

      const cookies = response.headers['set-cookie'] as unknown as string[];
      const access = cookies.find((c) => c.startsWith(ACCESS_TOKEN_COOKIE));
      const refresh = cookies.find((c) => c.startsWith(REFRESH_TOKEN_COOKIE));

      expect(access).toContain('HttpOnly');
      expect(refresh).toContain('HttpOnly');
      // The refresh cookie is never sent on ordinary API calls.
      expect(refresh).toContain('Path=/api/v1/auth');
    });

    it('authenticates from the cookie alone, with no Authorization header', async () => {
      const agent = request.agent(app.getHttpServer());
      await agent.post('/api/v1/auth/login').send({ identifier: 'ada', password }).expect(200);

      const me = await agent.get('/api/v1/auth/me').expect(200);
      expect(me.body.data.username).toBe('ada');
    });

    it('rejects a duplicate username with 409 and names the field', async () => {
      const response = await http()
        .post('/api/v1/auth/register')
        .send({ name: 'Someone Else', username: 'ada', email: 'other@devlink.test', password })
        .expect(409);

      expect(response.body.errors[0].field).toBe('username');
    });

    it('rotates refresh tokens: the presented token stops working', async () => {
      const fresh = await registerUser('rotator');

      const first = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: fresh.refreshToken })
        .expect(200);

      const rotated = first.body.data.tokens.refreshToken;
      expect(rotated).not.toBe(fresh.refreshToken);

      // Age the revocation past the race-tolerance window.
      await prisma.$executeRaw`
        UPDATE "refresh_tokens" SET "revokedAt" = now() - interval '10 minutes'
        WHERE "revokedAt" IS NOT NULL`;

      // Replaying the spent token is treated as theft…
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: fresh.refreshToken })
        .expect(401);
      // …and takes the whole family down with it.
      await http().post('/api/v1/auth/refresh').send({ refreshToken: rotated }).expect(401);
    });

    it('refreshes from the cookie alone, with no request body', async () => {
      // Regression: Express leaves `req.body` undefined for a bodyless POST, so
      // validation used to reject the browser's cookie-only refresh — which is
      // exactly how every real browser session renews itself.
      const fresh = await registerUser('cookierefresher');
      const agent = request.agent(app.getHttpServer());
      await agent
        .post('/api/v1/auth/login')
        .send({ identifier: fresh.username, password })
        .expect(200);

      const response = await agent.post('/api/v1/auth/refresh').expect(200);
      expect(response.body.data.tokens.accessToken).toEqual(expect.any(String));

      // Logout is bodyless too, and must stay idempotent.
      await agent.post('/api/v1/auth/logout').expect(200);
      await agent.post('/api/v1/auth/logout').expect(200);
    });

    it('protects every mutating route', async () => {
      await http().post('/api/v1/posts').send({ title: 'x', body: 'y' }).expect(401);
      await http().patch('/api/v1/developers/me').send({ name: 'x' }).expect(401);
    });
  });

  describe('posts, ranking and counters', () => {
    it('derives the slug, excerpt, reading time and normalised tags on create', async () => {
      const post = await createPost(ada.token, {
        title: 'Denormalised counters are fine, if you can prove them',
        body: '# Heading\n\n```sql\nSELECT 1;\n```\n\nThe readable sentence.',
        tags: ['PostgreSQL', 'Nest.js', 'architecture'],
      });

      expect(post.slug).toMatch(
        /^denormalised-counters-are-fine-if-you-can-prove-them-[a-z0-9]{6}$/,
      );
      expect(post.excerpt).toBe('Heading The readable sentence.');
      expect(post.tags.map((t: { slug: string }) => t.slug)).toEqual([
        'postgresql',
        'nest-js',
        'architecture',
      ]);
    });

    it('keeps score and hotScore in step with reactions and comments', async () => {
      const post = await createPost(ada.token);

      await http()
        .put(`/api/v1/posts/${post.id}/reaction`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ type: 'LIKE' })
        .expect(200);
      await http()
        .put(`/api/v1/posts/${post.id}/reaction`)
        .set('Authorization', `Bearer ${linh.token}`)
        .send({ type: 'DISLIKE' })
        .expect(200);
      await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${linh.token}`)
        .send({ body: 'Good post' })
        .expect(201);

      const stored = await prisma.post.findUniqueOrThrow({ where: { id: post.id } });

      expect(stored.likeCount).toBe(1);
      expect(stored.dislikeCount).toBe(1);
      expect(stored.commentCount).toBe(1);
      expect(stored.score).toBe(1 - 1 + 1 * COMMENT_WEIGHT);
      // The SQL in CountersService must agree with the TypeScript in @devlink/contracts.
      expect(stored.hotScore).toBeCloseTo(
        calculateHotScore({ likeCount: 1, dislikeCount: 1, commentCount: 1 }, stored.createdAt),
        5,
      );
    });

    it('survives a burst of concurrent reactions without losing a vote', async () => {
      const post = await createPost(ada.token);
      const voters = await Promise.all(
        Array.from({ length: 8 }, (_, i) => registerUser(`voter${i}`)),
      );

      await Promise.all(
        voters.map((voter) =>
          http()
            .put(`/api/v1/posts/${post.id}/reaction`)
            .set('Authorization', `Bearer ${voter.token}`)
            .send({ type: 'LIKE' }),
        ),
      );

      const stored = await prisma.post.findUniqueOrThrow({ where: { id: post.id } });
      expect(stored.likeCount).toBe(8);
    });

    it('leaves no counter drift — a full recount changes nothing', async () => {
      const before = await prisma.post.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, likeCount: true, dislikeCount: true, commentCount: true, score: true },
      });

      await recountAll(prisma);

      const after = await prisma.post.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, likeCount: true, dislikeCount: true, commentCount: true, score: true },
      });
      expect(after).toEqual(before);
    });

    it('paginates the feed by keyset without repeating or skipping a row', async () => {
      const seen: string[] = [];
      let cursor: string | null = null;

      for (let page = 0; page < 10; page += 1) {
        const query: Record<string, string> = { limit: '3', sort: 'hot' };
        if (cursor) query.cursor = cursor;

        const response = await http().get('/api/v1/posts').query(query).expect(200);
        seen.push(...response.body.data.map((post: { id: string }) => post.id));
        cursor = response.body.meta.pagination.nextCursor;
        if (!cursor) break;
      }

      const total = await prisma.post.count();
      expect(seen).toHaveLength(total);
      expect(new Set(seen).size).toBe(total);
    });

    it('rejects a cursor minted for a different sort order', async () => {
      const first = await http().get('/api/v1/posts').query({ limit: '1' }).expect(200);
      await http()
        .get('/api/v1/posts')
        .query({ sort: 'new', cursor: first.body.meta.pagination.nextCursor })
        .expect(400);
    });

    it('finds posts by full-text search, ranked by relevance', async () => {
      await createPost(ada.token, {
        title: 'A wholly unrelated piece about knitting patterns',
        body: 'Nothing here concerns databases at all, only wool and needles.',
        tags: ['offtopic'],
      });

      const response = await http()
        .get('/api/v1/posts')
        .query({ q: 'keyset pagination' })
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data[0].title).toMatch(/keyset/i);
      expect(response.body.data.some((p: { title: string }) => p.title.includes('knitting'))).toBe(
        false,
      );
    });

    it('does not 500 on search syntax a user might actually type', async () => {
      for (const q of ['"unbalanced quote', "it's & | !", '-only-negation']) {
        await http().get('/api/v1/posts').query({ q }).expect(200);
      }
    });

    it("refuses to edit another developer's post", async () => {
      const post = await createPost(ada.token);
      await http()
        .patch(`/api/v1/posts/${post.id}`)
        .set('Authorization', `Bearer ${linh.token}`)
        .send({ title: 'Hijacked by somebody else entirely' })
        .expect(403);
    });

    it('personalises viewerReaction only for the caller', async () => {
      const post = await createPost(ada.token);
      await http()
        .put(`/api/v1/posts/${post.id}/reaction`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ type: 'LIKE' })
        .expect(200);

      const asAda = await http()
        .get(`/api/v1/posts/${post.id}`)
        .set('Authorization', `Bearer ${ada.token}`)
        .expect(200);
      const asStranger = await http().get(`/api/v1/posts/${post.id}`).expect(200);

      expect(asAda.body.data.viewerReaction).toBe('LIKE');
      expect(asAda.body.data.isAuthor).toBe(true);
      expect(asStranger.body.data.viewerReaction).toBeNull();
      expect(asStranger.body.data.isAuthor).toBe(false);
    });
  });

  describe('comments', () => {
    it('nests replies and returns them with the parent', async () => {
      const post = await createPost(ada.token);

      const root = await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'The root comment' })
        .expect(201);

      await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${linh.token}`)
        .send({ body: 'A reply', parentId: root.body.data.id })
        .expect(201);

      const thread = await http().get(`/api/v1/posts/${post.slug}/comments`).expect(200);

      expect(thread.body.data).toHaveLength(1);
      expect(thread.body.data[0].replies).toHaveLength(1);
      expect(thread.body.data[0].replies[0].body).toBe('A reply');
      expect(thread.body.data[0].replyCount).toBe(1);
    });

    it('refuses a reply whose parent lives on another post', async () => {
      const [postA, postB] = [await createPost(ada.token), await createPost(ada.token)];
      const comment = await http()
        .post(`/api/v1/posts/${postA.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'On post A' })
        .expect(201);

      await http()
        .post(`/api/v1/posts/${postB.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'Wrong post', parentId: comment.body.data.id })
        .expect(422);
    });

    it('tombstones a comment with replies and hard-deletes a leaf', async () => {
      const post = await createPost(ada.token);
      const parent = await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'Parent that will be deleted' })
        .expect(201);
      const leaf = await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'A leaf that will be deleted' })
        .expect(201);
      await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${linh.token}`)
        .send({ body: 'A reply that must survive', parentId: parent.body.data.id })
        .expect(201);

      await http()
        .delete(`/api/v1/comments/${parent.body.data.id}`)
        .set('Authorization', `Bearer ${ada.token}`)
        .expect(200);
      await http()
        .delete(`/api/v1/comments/${leaf.body.data.id}`)
        .set('Authorization', `Bearer ${ada.token}`)
        .expect(200);

      const thread = await http().get(`/api/v1/posts/${post.id}/comments`).expect(200);
      const tombstone = thread.body.data.find((c: { id: string }) => c.id === parent.body.data.id);

      expect(tombstone.isDeleted).toBe(true);
      expect(tombstone.author).toBeNull();
      expect(tombstone.body).toBe('');
      expect(tombstone.replies).toHaveLength(1);
      expect(thread.body.data.some((c: { id: string }) => c.id === leaf.body.data.id)).toBe(false);
    });
  });

  describe('database constraints', () => {
    it('will not store a reaction that targets both a post and a comment', async () => {
      const post = await createPost(ada.token);
      const comment = await http()
        .post(`/api/v1/posts/${post.id}/comments`)
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ body: 'A comment to react to' })
        .expect(201);

      await expect(
        prisma.reaction.create({
          data: {
            userId: ada.id,
            type: 'LIKE',
            postId: post.id,
            commentId: comment.body.data.id,
          },
        }),
      ).rejects.toThrow();
    });

    it('will not store a second reaction from the same user on the same post', async () => {
      const post = await createPost(ada.token);
      await prisma.reaction.create({ data: { userId: ada.id, type: 'LIKE', postId: post.id } });

      await expect(
        prisma.reaction.create({ data: { userId: ada.id, type: 'DISLIKE', postId: post.id } }),
      ).rejects.toThrow();
    });

    it('will not let a counter go negative', async () => {
      const post = await createPost(ada.token);
      await expect(
        prisma.$executeRaw`UPDATE "posts" SET "likeCount" = -1 WHERE "id" = ${post.id}::uuid`,
      ).rejects.toThrow();
    });
  });

  describe('developer profiles', () => {
    it('exposes an email address only to its owner', async () => {
      const asOwner = await http()
        .get('/api/v1/developers/ada')
        .set('Authorization', `Bearer ${ada.token}`)
        .expect(200);
      const asStranger = await http().get('/api/v1/developers/ada').expect(200);

      expect(asOwner.body.data.email).toBe('ada@devlink.test');
      expect(asOwner.body.data.isSelf).toBe(true);
      expect(asStranger.body.data.email).toBeNull();
    });

    it('round-trips skills and work history', async () => {
      const skill = await http()
        .post('/api/v1/developers/me/skills')
        .set('Authorization', `Bearer ${ada.token}`)
        .send({ name: 'PostgreSQL', level: 'EXPERT', yearsOfExperience: 9 })
        .expect(201);

      await http()
        .post('/api/v1/developers/me/experiences')
        .set('Authorization', `Bearer ${ada.token}`)
        .send({
          title: 'Staff Backend Engineer',
          company: 'Paystack',
          employmentType: 'FULL_TIME',
          startDate: '2022-03-01',
          isCurrent: true,
          technologies: ['PostgreSQL'],
        })
        .expect(201);

      const profile = await http().get('/api/v1/developers/ada').expect(200);

      expect(profile.body.data.skills[0].name).toBe('PostgreSQL');
      expect(profile.body.data.experiences[0].company).toBe('Paystack');
      expect(profile.body.data.experiences[0].startDate).toBe('2022-03-01');
      expect(profile.body.data.experiences[0].endDate).toBeNull();

      await http()
        .delete(`/api/v1/developers/me/skills/${skill.body.data.id}`)
        .set('Authorization', `Bearer ${linh.token}`)
        .expect(403);
    });

    it('rejects an end date on a role marked as current', async () => {
      await http()
        .post('/api/v1/developers/me/experiences')
        .set('Authorization', `Bearer ${linh.token}`)
        .send({
          title: 'Engineer',
          company: 'Acme',
          employmentType: 'FULL_TIME',
          startDate: '2022-03-01',
          endDate: '2024-01-01',
          isCurrent: true,
          technologies: [],
        })
        .expect(400);
    });
  });

  describe('health', () => {
    it('reports readiness once the database answers', async () => {
      const response = await http().get('/health/ready').expect(200);
      expect(response.body.data.status).toBe('ok');
      expect(response.body.data.info.database.status).toBe('up');
    });
  });
});
