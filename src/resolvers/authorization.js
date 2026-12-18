import { ApolloError, ForbiddenError } from 'apollo-server-express';
import { combineResolvers, skip } from 'graphql-resolvers';
import { checkAiRateLimit } from '../utils/rateLimiter.js';

export const isAuthenticated = (parents, args, { me }) =>
  me ? skip : new ForbiddenError('Not authenticated as a user');

export const isAdmin = combineResolvers(
  isAuthenticated,
  (parent, args, { me: { role } }) =>
    role === 'ADMIN'
      ? skip
      : new ForbiddenError('Not authenticated as an administrator'),
);

export const isMessageOwner = async (
  parent,
  { id },
  { models, me },
) => {
  const messageId = parseInt(id, 10);
  const message = await models.Message.findByPk(messageId, {
    raw: true,
  });

  if (!message) {
    throw new ForbiddenError('Message not found');
  }

  if (message.userId !== me.id) {
    throw new ForbiddenError('Not authenticated as message owner');
  }

  return skip;
};

// Use after isAuthenticated on every AI resolver: one counted request per call.
export const aiRateLimited = async (parent, args, { me }) => {
  const result = await checkAiRateLimit(String(me.id));
  if (result.success) return skip;
  const minutes = Math.max(
    1,
    Math.ceil((result.reset - Date.now()) / 60000),
  );
  return new ApolloError(
    `AI usage limit reached (${result.limit} per ${result.window}). Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    'AI_RATE_LIMITED',
    { window: result.window, retryAfterMinutes: minutes },
  );
};
