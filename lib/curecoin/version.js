'use strict';

/**
 * Curecoin node release metadata (keep in sync with package.json "version").
 */

/** Public release label shown in HTTP APIs and UI. */
exports.RELEASE = 'alpha 0.1.0';

/** npm-compatible semver (package.json). */
exports.SEMVER = '0.1.0-alpha';

/** P2P user-agent subversion (no spaces). */
exports.AGENT_VERSION = '0.1.0-alpha';

/** Default P2P user agent for this fork. */
exports.USER_AGENT = `/bcoin-curecoin:${exports.AGENT_VERSION}/`;