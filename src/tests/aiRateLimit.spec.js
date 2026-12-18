import { expect } from 'chai';
import { skip } from 'graphql-resolvers';

describe('per-user AI rate limit', () => {
  let checkAiRateLimit;
  let aiRateLimited;

  before(async () => {
    process.env.AI_USER_LIMIT_PER_HOUR = '3';
    process.env.AI_USER_LIMIT_PER_DAY = '5';
    ({ checkAiRateLimit } = await import('../utils/rateLimiter.js'));
    ({ aiRateLimited } = await import('../resolvers/authorization'));
  });

  it('allows requests up to the hourly limit, then refuses', async () => {
    const results = [];
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      results.push(await checkAiRateLimit('spec-user-a'));
    }
    expect(results.map((r) => r.success)).to.deep.equal([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(results[3].window).to.equal('hour');
  });

  it('counts each user separately', async () => {
    const result = await checkAiRateLimit('spec-user-b');
    expect(result.success).to.equal(true);
  });

  it('resolver guard skips when allowed and returns an error when over', async () => {
    const ctx = { me: { id: 'spec-user-c' } };
    expect(await aiRateLimited(null, {}, ctx)).to.equal(skip);
    await aiRateLimited(null, {}, ctx);
    await aiRateLimited(null, {}, ctx);
    const over = await aiRateLimited(null, {}, ctx);
    expect(over).to.be.an('error');
    expect(over.extensions.code).to.equal('AI_RATE_LIMITED');
    expect(over.message).to.match(
      /AI usage limit reached \(3 per hour\)/,
    );
  });
});
