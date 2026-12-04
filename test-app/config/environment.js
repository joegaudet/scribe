'use strict'

module.exports = function (environment) {
  const ENV = {
    modulePrefix: 'test-app',
    environment,
    rootURL: '/',
    locationType: 'history',
    EmberENV: {
      EXTEND_PROTOTYPES: false,
      FEATURES: {},
    },

    APP: {},
  }

  // The landing page demo (`pnpm build:demo`) has no routes, and it lives below /scribe/demo/.
  if (process.env.VITE_SCRIBE_DEMO === '1') {
    ENV.locationType = 'none'
    ENV.rootURL = '/scribe/demo/'
  }

  if (environment === 'test') {
    ENV.locationType = 'none'
    ENV.APP.LOG_ACTIVE_GENERATION = false
    ENV.APP.LOG_VIEW_LOOKUPS = false
    ENV.APP.rootElement = '#ember-testing'
    ENV.APP.autoboot = false
  }

  return ENV
}
