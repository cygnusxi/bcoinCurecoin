'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const DEFAULT_NAME = 'data';

/**
 * Find data directory candidates under repo root (data, data-cure3, …).
 * @param {string} repoRoot
 * @returns {string[]} folder names (not absolute paths)
 */
function discoverDataDirNames(repoRoot) {
  const names = new Set([DEFAULT_NAME]);

  try {
    for (const ent of fs.readdirSync(repoRoot, { withFileTypes: true })) {
      if (!ent.isDirectory())
        continue;
      if (ent.name === 'data' || ent.name.startsWith('data-'))
        names.add(ent.name);
    }
  } catch (e) {
    // ignore unreadable repo root
  }

  return [...names].sort((a, b) => {
    if (a === DEFAULT_NAME)
      return -1;
    if (b === DEFAULT_NAME)
      return 1;
    return a.localeCompare(b);
  });
}

/**
 * Parse curenode boot flags: --data-dir|-d, --pick-data, --help data.
 * @returns {{ dataDirArg: string|null, pickData: boolean, showHelp: boolean }}
 */
function parseBootArgs(argv) {
  let dataDirArg = null;
  let pickData = false;
  let showHelp = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--pick-data' || arg === '--pick-datadir')
      pickData = true;
    else if (arg === '--data-dir' || arg === '-d') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        dataDirArg = next;
        i += 1;
      }
    } else if (arg === '--help' || arg === '-h')
      showHelp = true;
    else if (arg.startsWith('--data-dir='))
      dataDirArg = arg.slice('--data-dir='.length);
  }

  return { dataDirArg, pickData, showHelp };
}

function printDataDirHelp() {
  console.log(`
Curecoin data directory (curenode.js)

  node curenode.js --data-dir data-cure4
  node curenode.js -d data-cure4
  node curenode.js --pick-data          Interactive menu (ignores CURE_DATA_PREFIX)
  $env:CURE_DATA_PREFIX='data-cure4'  Non-interactive default (see CURECOIN_RUN.md)

  Without --data-dir or CURE_DATA_PREFIX the node uses folder "data" (not data-cure4).
  Set CURE_DATA_NO_PICK=1 to skip interactive menu when no env/flag is set.
`);
}

/**
 * @param {string} repoRoot
 * @param {string[]} names
 * @returns {Promise<string>} chosen folder name
 */
function promptDataDir(repoRoot, names) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    console.log('\nSelect Curecoin data directory (chain + wallet under <dir>/curecoin/):\n');

    names.forEach((name, idx) => {
      const abs = path.resolve(repoRoot, name);
      const exists = fs.existsSync(abs);
      const chainDir = path.join(abs, 'curecoin');
      let hint = exists ? '(exists)' : '(new)';
      if (exists && fs.existsSync(path.join(chainDir, 'blocks')))
        hint = '(has chain DB)';
      console.log(`  [${idx + 1}] ${name}  ${hint}`);
      console.log(`      ${abs}`);
    });

    console.log(`  [0] Other — type a folder name under repo\n`);

    const defIndex = names.indexOf(DEFAULT_NAME);
    const defaultChoice = defIndex >= 0 ? defIndex + 1 : 1;

    rl.question(
      `Choice [${defaultChoice}=${names[defaultChoice - 1] || DEFAULT_NAME}]: `,
      (answer) => {
        const trimmed = (answer || '').trim();

        const finish = (name) => {
          rl.close();
          resolve(name);
        };

        if (!trimmed) {
          finish(names[defaultChoice - 1] || DEFAULT_NAME);
          return;
        }

        const num = parseInt(trimmed, 10);
        if (!Number.isNaN(num)) {
          if (num === 0) {
            rl.question('Folder name: ', (custom) => {
              finish((custom || '').trim() || DEFAULT_NAME);
            });
            return;
          }
          if (num >= 1 && num <= names.length) {
            finish(names[num - 1]);
            return;
          }
        }

        if (names.includes(trimmed)) {
          finish(trimmed);
          return;
        }

        finish(trimmed || DEFAULT_NAME);
      }
    );
  });
}

/**
 * Middle-truncate path for narrow terminal columns.
 * @param {string} abs
 * @param {number} max
 * @returns {string}
 */
function shortenPath(abs, max = 42) {
  const s = path.normalize(abs);
  if (s.length <= max)
    return s;
  const head = Math.ceil((max - 1) / 2);
  const tail = max - 1 - head;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

/**
 * Resolve data prefix before node construction.
 * @param {Object} options
 * @param {string} options.repoRoot - project root (__dirname of curenode.js)
 * @param {string[]} [options.argv] - default process.argv.slice(2)
 * @returns {Promise<{ dataPrefix: string, dataName: string, source: string }>}
 */
async function resolveDataPrefix(options) {
  const repoRoot = options.repoRoot;
  const argv = options.argv || process.argv.slice(2);
  const { dataDirArg, pickData, showHelp } = parseBootArgs(argv);

  if (showHelp) {
    printDataDirHelp();
    process.exit(0);
  }

  let name = null;
  let source = 'default';

  if (dataDirArg) {
    name = dataDirArg;
    source = 'cli';
  } else if (pickData) {
    const names = discoverDataDirNames(repoRoot);
    name = await promptDataDir(repoRoot, names);
    source = 'interactive';
  } else if (process.env.CURE_DATA_PREFIX) {
    name = process.env.CURE_DATA_PREFIX;
    source = 'env';
  } else {
    const noPick = process.env.CURE_DATA_NO_PICK === '1';
    const canPick = process.stdin.isTTY && !noPick;

    if (canPick) {
      const names = discoverDataDirNames(repoRoot);
      name = await promptDataDir(repoRoot, names);
      source = 'interactive';
    } else {
      name = DEFAULT_NAME;
      source = 'default';
    }
  }

  const dataPrefix = path.isAbsolute(name)
    ? path.resolve(name)
    : path.resolve(repoRoot, name);

  return {
    dataPrefix,
    dataName: path.basename(dataPrefix),
    source,
    shortenPath
  };
}

exports.DEFAULT_NAME = DEFAULT_NAME;
exports.discoverDataDirNames = discoverDataDirNames;
exports.parseBootArgs = parseBootArgs;
exports.printDataDirHelp = printDataDirHelp;
exports.resolveDataPrefix = resolveDataPrefix;
exports.shortenPath = shortenPath;