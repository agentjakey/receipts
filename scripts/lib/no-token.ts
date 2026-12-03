// The build (Vite, its plugins, Playwright and every dependency they load) must never be
// able to read a GitHub token. Only collect gets one. In CI this throws if a token is
// present in the environment; locally it's skipped (gh keeps its token in the keyring,
// not the environment), unless WRAPPED_STRICT_TOKENS=1.
export const TOKEN_VARS = ['GH_TOKEN', 'GITHUB_TOKEN', 'WRAPPED_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'ACTIONS_RUNTIME_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'];

export function tokensVisible(env: NodeJS.ProcessEnv = process.env): string[] {
  return TOKEN_VARS.filter((k) => !!env[k]);
}

export function assertNoToken(where: string, env: NodeJS.ProcessEnv = process.env) {
  if (!env.CI && env.WRAPPED_STRICT_TOKENS !== '1') return;
  const seen = tokensVisible(env);
  if (seen.length) throw new Error(`${where}: a GitHub token is visible to the build (${seen.join(', ')}). Only the collect step may have one.`);
}
