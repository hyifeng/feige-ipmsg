'use strict';

const platform = require('../platform');

platform.register();
const core = require('@feige/core');

module.exports = {
  ...core,
  lanAddresses: platform.lanAddresses,
  broadcastTargets: platform.broadcastTargets,
};
