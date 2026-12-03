// The only settings the browser gets. vite.config.ts picks these fields out of
// wrapped.config.ts at build time, so file paths, the fixture setup and the rest of the
// config never reach the bundle.
export type ClientConfig = Pick<import('../../wrapped.config.ts').WrappedConfig, 'disabledSlides' | 'durationsMs' | 'defaultDurationMs' | 'bookLinks' | 'makeYourOwn'>;
const config: ClientConfig = __CLIENT_CONFIG__;
export default config;
