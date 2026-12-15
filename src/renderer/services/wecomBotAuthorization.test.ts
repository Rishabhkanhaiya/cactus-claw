import { expect, test } from 'vitest';

test('authorizeWecomBot rejects because WeCom channel was removed in CactusClaw', async () => {
  const { authorizeWecomBot } = await import('./wecomBotAuthorization');
  await expect(authorizeWecomBot()).rejects.toThrow('WeCom channel has been removed.');
});
