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
    process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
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

module.exports = { resolveTarget, EMULATOR_PROJECT };
