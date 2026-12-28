const EMULATOR_PROJECT = 'demo-wild-safari';

/**
 * Works out which project a script may touch. The emulator is the default;
 * a real project has to be named and confirmed on the command line.
 */
const resolveTarget = (argv = process.argv.slice(2)) => {
  const valueOf = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const project = valueOf('--project');
  if (!project) {
    process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8280';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9299';
    return { projectId: EMULATOR_PROJECT, live: false };
  }
  if (valueOf('--confirm') !== project) {
    console.error(`This would write to the live project "${project}".\nRe-run with: --project ${project} --confirm ${project}`);
    process.exit(1);
  }
  delete process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
  return { projectId: project, live: true };
};

/** Stops a script before it writes to an emulator that belongs to another project. */
const assertOwnEmulator = async () => {
  const hub = process.env.FIREBASE_EMULATOR_HUB || '127.0.0.1:4600';
  const running = await fetch(`http://${hub}/emulators`).then((r) => r.json()).catch(() => null);
  const port = Number(process.env.FIRESTORE_EMULATOR_HOST.split(':').pop());
  if (running?.firestore?.port !== port) {
    console.error('The Wild Safari emulators are not running. Start them with: npm run dev');
    process.exit(1);
  }
};

module.exports = { resolveTarget, assertOwnEmulator, EMULATOR_PROJECT };
