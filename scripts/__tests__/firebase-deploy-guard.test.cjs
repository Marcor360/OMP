const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareDeployArgs } = require('../firebase-deploy-guard.cjs');

const projects = {
  "default": "ormeprassig-public",
  "staging": "omp-staging-test"
};
const cases = [
  {
    "args": [
      "--only",
      "functions"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "ormeprassig-public"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "ormeprassig-public"
    ],
    "env": {
      "OMP_ALLOW_PRODUCTION_DEPLOY": "1"
    },
    "expect": [
      "--project",
      "ormeprassig-public",
      "--only",
      "functions"
    ]
  },
  {
    "args": [
      "--only",
      "firestore:rules,firestore:indexes"
    ],
    "env": {
      "OMP_DEPLOY_PROJECT": "omp-staging-test"
    },
    "expect": [
      "--project",
      "omp-staging-test",
      "--only",
      "firestore:rules,firestore:indexes"
    ]
  },
  {
    "args": [
      "-P",
      "omp-staging-test",
      "--only=functions:createMeetingByManager",
      "--non-interactive"
    ],
    "env": {},
    "expect": [
      "--project",
      "omp-staging-test",
      "--only",
      "functions:createMeetingByManager",
      "--non-interactive"
    ]
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "staging"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "demo-omp"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "omp-staging-test",
      "--project=ormeprassig-public"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "omp-staging-test"
    ],
    "env": {
      "OMP_DEPLOY_PROJECT": "other-staging"
    },
    "err": true
  },
  {
    "args": [
      "--only",
      "hosting",
      "--project",
      "omp-staging-test"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--project",
      "omp-staging-test"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions",
      "--project",
      "omp-staging-test",
      "--force"
    ],
    "env": {},
    "err": true
  },
  {
    "args": [
      "--only",
      "functions;echo test",
      "--project",
      "omp-staging-test"
    ],
    "env": {},
    "err": true
  }
];

for (const [index, scenario] of cases.entries()) {
  test(`deployment guard case ${index + 1}: ${scenario.args.join(' ')}`, () => {
    const run = () => prepareDeployArgs(scenario.args, scenario.env, projects);
    if (scenario.err) assert.throws(run);
    else assert.deepEqual(run(), scenario.expect);
  });
}
