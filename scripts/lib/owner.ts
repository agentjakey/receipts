// Fill content.owner from wrapped.config.ts where the YAML leaves it blank, so a new user
// only has to set their login and name in one place. Values in content/ always win.
import config from '../../wrapped.config.ts';

export function withOwner<T extends Record<string, any>>(content: T, demo: boolean): T {
  if (!content || typeof content !== 'object' || !('owner' in content)) return content;
  const u = demo ? { login: config.fixture.login, displayName: config.fixture.displayName, nickname: undefined } : config.user;
  const o = content.owner ?? {};
  const display = o.display_name || u.displayName || u.login;
  return {
    ...content,
    owner: {
      ...o,
      display_name: display,
      nickname: o.nickname || u.nickname || display.split(' ')[0],
      handle: o.handle || u.login,
      links: { github: `https://github.com/${u.login}`, ...(o.links ?? {}) },
    },
  };
}
