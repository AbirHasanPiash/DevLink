import type {
  AuthSession,
  AuthUser,
  Availability,
  Comment,
  CommentQuery,
  CreateCommentInput,
  CreateExperienceInput,
  CreatePostInput,
  CreateSkillInput,
  CursorPageMeta,
  DeveloperListItem,
  DeveloperProfile,
  DeveloperQuery,
  Experience,
  LoginInput,
  OffsetPageMeta,
  PostDetail,
  PostQuery,
  PostSummary,
  ReactionState,
  ReactionType,
  RegisterInput,
  ReorderSkillsInput,
  Skill,
  Tag,
  UpdateCommentInput,
  UpdateExperienceInput,
  UpdatePostInput,
  UpdateProfileInput,
  UpdateSkillInput,
} from '@devlink/contracts';
import { api } from './client';
import type { Query } from './core';

type Cursor = { pagination: CursorPageMeta };
type Offset = { pagination: OffsetPageMeta };

/**
 * Every route the browser calls, in one typed surface.
 *
 * Request and response types come from `@devlink/contracts` — the same schemas
 * the API validates against — so a contract change that breaks the client is a
 * compile error here rather than a runtime surprise in production.
 */
export const endpoints = {
  auth: {
    register: (input: RegisterInput) => api.post<AuthSession>('/auth/register', input),
    login: (input: LoginInput) => api.post<AuthSession>('/auth/login', input),
    logout: () => api.post<null>('/auth/logout'),
    me: () => api.get<AuthUser>('/auth/me'),
    availability: (field: 'username' | 'email', value: string) =>
      api.get<Availability>('/auth/availability', { query: { [field]: value } }),
  },

  posts: {
    list: (query: Partial<PostQuery> = {}) =>
      api.get<PostSummary[], Cursor>('/posts', { query: query as Query }),
    get: (idOrSlug: string) => api.get<PostDetail>(`/posts/${encodeURIComponent(idOrSlug)}`),
    create: (input: CreatePostInput) => api.post<PostDetail>('/posts', input),
    update: (id: string, input: UpdatePostInput) => api.patch<PostDetail>(`/posts/${id}`, input),
    remove: (id: string) => api.delete<null>(`/posts/${id}`),
    setReaction: (id: string, type: ReactionType) =>
      api.put<ReactionState>(`/posts/${id}/reaction`, { type }),
    clearReaction: (id: string) => api.delete<ReactionState>(`/posts/${id}/reaction`),
  },

  comments: {
    list: (postIdOrSlug: string, query: Partial<CommentQuery> = {}) =>
      api.get<Comment[], Cursor>(`/posts/${encodeURIComponent(postIdOrSlug)}/comments`, {
        query: query as Query,
      }),
    create: (postIdOrSlug: string, input: CreateCommentInput) =>
      api.post<Comment>(`/posts/${encodeURIComponent(postIdOrSlug)}/comments`, input),
    update: (id: string, input: UpdateCommentInput) => api.patch<Comment>(`/comments/${id}`, input),
    remove: (id: string) => api.delete<null>(`/comments/${id}`),
    replies: (id: string, query: { cursor?: string; limit?: number } = {}) =>
      api.get<Comment[], Cursor>(`/comments/${id}/replies`, { query }),
    setReaction: (id: string, type: ReactionType) =>
      api.put<ReactionState>(`/comments/${id}/reaction`, { type }),
    clearReaction: (id: string) => api.delete<ReactionState>(`/comments/${id}/reaction`),
  },

  developers: {
    list: (query: Partial<DeveloperQuery> = {}) =>
      api.get<DeveloperListItem[], Offset>('/developers', { query: query as Query }),
    get: (username: string) =>
      api.get<DeveloperProfile>(`/developers/${encodeURIComponent(username)}`),
    me: () => api.get<DeveloperProfile>('/developers/me'),
    updateProfile: (input: UpdateProfileInput) =>
      api.patch<DeveloperProfile>('/developers/me', input),
    posts: (username: string, query: { cursor?: string; limit?: number; sort?: string } = {}) =>
      api.get<PostSummary[], Cursor>(`/developers/${encodeURIComponent(username)}/posts`, {
        query,
      }),

    skills: {
      list: () => api.get<Skill[]>('/developers/me/skills'),
      create: (input: CreateSkillInput) => api.post<Skill>('/developers/me/skills', input),
      update: (id: string, input: UpdateSkillInput) =>
        api.patch<Skill>(`/developers/me/skills/${id}`, input),
      remove: (id: string) => api.delete<null>(`/developers/me/skills/${id}`),
      reorder: (input: ReorderSkillsInput) =>
        api.put<Skill[]>('/developers/me/skills/order', input),
    },

    experiences: {
      list: () => api.get<Experience[]>('/developers/me/experiences'),
      create: (input: CreateExperienceInput) =>
        api.post<Experience>('/developers/me/experiences', input),
      update: (id: string, input: UpdateExperienceInput) =>
        api.patch<Experience>(`/developers/me/experiences/${id}`, input),
      remove: (id: string) => api.delete<null>(`/developers/me/experiences/${id}`),
    },
  },

  tags: {
    list: (query: { q?: string; limit?: number } = {}) => api.get<Tag[]>('/tags', { query }),
    get: (slug: string) => api.get<Tag>(`/tags/${encodeURIComponent(slug)}`),
  },
};
