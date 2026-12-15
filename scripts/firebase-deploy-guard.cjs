// Explicit deployment target and scope; never infer the active Firebase CLI project.
function prepareDeployArgs(args, env, projects) {
  const requestedProjects = [];
  const requestedScopes = [];
  const passthrough = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--project' || arg === '-P' || arg === '--only') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error(`Missing value for ${arg}`);
      (arg === '--only' ? requestedScopes : requestedProjects).push(value);
    } else if (arg.startsWith('--project=')) {
      requestedProjects.push(arg.slice('--project='.length));
    } else if (arg.startsWith('--only=')) {
      requestedScopes.push(arg.slice('--only='.length));
    } else if (arg === '--non-interactive') {
      if (!passthrough.includes(arg)) passthrough.push(arg);
    } else {
      throw new Error(`Unsupported deploy argument: ${arg}`);
    }
  }
  if (requestedProjects.length > 1) throw new Error('Specify exactly one Firebase project');
  const configured = (env.OMP_DEPLOY_PROJECT || '').trim();
  const explicit = requestedProjects[0];
  if (explicit && configured && explicit !== configured) {
    throw new Error('The project argument disagrees with OMP_DEPLOY_PROJECT');
  }
  const project = explicit || configured;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || project.startsWith('demo-')) {
    throw new Error('Specify an explicit remote project ID via --project or OMP_DEPLOY_PROJECT');
  }
  if (Object.hasOwn(projects, project) && projects[project] !== project) {
    throw new Error('Use the Firebase project ID, not a project alias');
  }
  if (typeof projects.default !== 'string' || !projects.default) {
    throw new Error('The production project is not declared in .firebaserc');
  }
  if (project === projects.default && env.OMP_ALLOW_PRODUCTION_DEPLOY !== '1') {
    throw new Error('Production requires OMP_ALLOW_PRODUCTION_DEPLOY=1 after explicit approval');
  }
  if (requestedScopes.length !== 1) {
    throw new Error('Specify exactly one --only scope list');
  }
  const scopes = requestedScopes[0].split(',');
  if (scopes.some(scope => !/^(firestore:(rules|indexes)|functions(:[a-zA-Z0-9_.-]+)?)$/.test(scope))) {
    throw new Error('Only Firestore rules/indexes and Functions are supported by this script');
  }
  return ['--project', project, '--only', scopes.join(','), ...passthrough];
}

module.exports = { prepareDeployArgs };
