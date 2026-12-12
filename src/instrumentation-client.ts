import { initBotId } from 'botid/client/core';

if (process.env.NEXT_PUBLIC_BOTID_ENABLED === '1') {
  initBotId({
    protect: ['/api/auth/login', '/api/auth/register'].map(path => ({
      path,
      method: 'POST',
      advancedOptions: { checkLevel: 'basic' },
    })),
  });
}
