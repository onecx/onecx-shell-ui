const assert = require('node:assert/strict')
const { test } = require('node:test')
const { findProblems } = require('./helm-values.js')
const {
  createShell,
  VALUES,
  BUILD,
  FEDERATION,
  VIEWPORT,
  MAPPER,
  LIBRARY,
  BOOTSTRAP,
  MICROFRONTEND
} = require('./helm-values.fixture.cjs')

const SCOPE_SOURCE = `(shareScope of ModuleFederationPlugin in ${BUILD})`

// one edit, and the problems it has to cause
const MISMATCHES = [
  ...['microfrontend', 'slot'].flatMap((part) =>
    [
      ['enabled: false', 'false'],
      ['other: 1', 'nothing']
    ].map(([line, found]) => ({
      name: `${part} with ${line} for enabled: true`,
      edit: [VALUES, `${part}:\n      enabled: true`, `${part}:\n      ${line}`],
      problems: [`app.operator.${part}.enabled: found ${found}, expected true (without it the chart registers nothing)`]
    }))
  ),
  {
    name: 'an exposed module that no component declares',
    edit: [FEDERATION, 'exposes: {', "exposes: { './Menu': 'src/toast.main.ts',"],
    problems: [
      `${MICROFRONTEND}.specs: found nothing, expected a component with exposedModule "./Menu" (exposes in ${FEDERATION})`
    ]
  },
  {
    name: 'a wrong share scope next to a wrong module',
    edit: [
      VALUES,
      "exposedModule: './Toast'\n          shareScope: 'angular_22'",
      "exposedModule: './Other'\n          shareScope: 'angular_21'"
    ],
    problems: [
      `${MICROFRONTEND}.specs.toast.shareScope: found "angular_21", expected "angular_22" ${SCOPE_SOURCE}`,
      `${MICROFRONTEND}.specs.toast.exposedModule: found "./Other", expected "./Toast" (exposes in ${FEDERATION})`,
      `${MICROFRONTEND}.specs: found nothing, expected a component with exposedModule "./Toast" (exposes in ${FEDERATION})`
    ]
  },
  {
    name: 'the technology of a script',
    edit: [VALUES, 'WEBCOMPONENTMODULE', 'WEBCOMPONENTSCRIPT'],
    problems: [
      `${MICROFRONTEND}.specs.toast.technology: found "WEBCOMPONENTSCRIPT", expected "WEBCOMPONENTMODULE" (library type module in ${BUILD})`
    ]
  },
  {
    name: 'an own address of the remote entry',
    edit: [VALUES, 'tagName: ocx-toast', 'tagName: ocx-toast\n          remoteEntry: /x/remoteEntry.js'],
    problems: [
      `${MICROFRONTEND}.specs.toast.remoteEntry: found "/x/remoteEntry.js", expected nothing (the chart builds the address from routing.path and entrySuffix)`
    ]
  },
  {
    name: 'an own base address',
    edit: [VALUES, 'tagName: ocx-toast', 'tagName: ocx-toast\n          remoteBaseUrl: /x/'],
    problems: [
      `${MICROFRONTEND}.specs.toast.remoteBaseUrl: found "/x/", expected nothing (the chart builds the address from routing.path and entrySuffix)`
    ]
  },
  ...[
    ['type: MODULE', '"MODULE"'],
    ['other: 1', 'nothing']
  ].map(([line, found]) => ({
    name: `a component with ${line} for type: COMPONENT`,
    edit: [VALUES, 'type: COMPONENT', line],
    problems: [
      `${MICROFRONTEND}.specs.toast.type: found ${found}, expected "COMPONENT" (an exposed module calls bootstrapRemoteComponent)`
    ]
  })),
  ...[
    ['enabled: false', 'false'],
    ['other: 1', 'nothing']
  ].map(([line, found]) => ({
    name: `routing with ${line} for enabled: true`,
    edit: [VALUES, 'routing:\n    enabled: true', `routing:\n    ${line}`],
    problems: [
      `app.routing.enabled: found ${found}, expected true (without it the chart creates no route and does not pass the path on)`
    ]
  })),
  ...['/shell', 'shell/'].map((value) => ({
    name: `the path ${value}`,
    edit: [VALUES, '/shell/', value],
    problems: [
      `app.routing.path: found "${value}", expected a path that starts and ends with "/" (nginx/locations.conf appends to it)`
    ]
  })),
  {
    name: 'routing that is off and has a wrong path',
    edit: [VALUES, 'enabled: true\n    path: /shell/', 'enabled: false\n    path: /shell'],
    problems: [
      'app.routing.enabled: found false, expected true (without it the chart creates no route and does not pass the path on)',
      'app.routing.path: found "/shell", expected a path that starts and ends with "/" (nginx/locations.conf appends to it)'
    ]
  },
  ...['mock', 'stories'].map((kind) => ({
    name: `a new slot in a ${kind} file, which is no test support here`,
    edit: [`src/app/a.${kind}.ts`, null, `const template = '<ocx-slot name="other"/>'`],
    problems: [
      `app.operator.slot.specs: found nothing, expected a slot named "other" (used by the shell's templates in src/)`
    ]
  })),
  {
    name: 'two entries for one slot',
    edit: [VALUES, '        search:\n', '        copy:\n          name: search\n        search:\n'],
    problems: [
      'app.operator.slot.specs.copy: found "search", expected a name that no other slot entry has (each slot is declared once)'
    ]
  },
  {
    name: 'a slot group in an inline template',
    edit: [
      'src/app/inline.component.ts',
      null,
      'class A { t = { template: \'<ocx-shell-slot-group name="side"/>\' } }'
    ],
    problems: ['side.start', 'side.end'].map(
      (name) =>
        `app.operator.slot.specs: found nothing, expected a slot named "${name}" (used by the shell's templates in src/)`
    )
  },
  {
    name: 'the share scope of the previous Angular version',
    edit: [VALUES, 'angular_22', 'angular_21'],
    problems: [
      `${MICROFRONTEND}.spec.shareScope: found "angular_21", expected "angular_22" ${SCOPE_SOURCE}`,
      `${MICROFRONTEND}.specs.toast.shareScope: found "angular_21", expected "angular_22" ${SCOPE_SOURCE}`
    ]
  },
  {
    name: 'a missing default share scope',
    edit: [VALUES, "      spec:\n        shareScope: 'angular_22'\n", ''],
    problems: [`${MICROFRONTEND}.spec.shareScope: found nothing, expected "angular_22" ${SCOPE_SOURCE}`]
  },
  {
    name: 'a missing entry suffix',
    edit: [VALUES, "entrySuffix: 'mf-manifest.json'", 'other: true'],
    problems: [
      `${MICROFRONTEND}.entrySuffix: found nothing, expected "mf-manifest.json" (manifest of rspack.config.ts)`
    ]
  },
  {
    name: 'a renamed manifest',
    edit: [BUILD, 'shared,', "shared, manifest: { fileName: 'shell' },"],
    problems: [
      `${MICROFRONTEND}.entrySuffix: found "mf-manifest.json", expected "shell.json" (manifest of rspack.config.ts)`
    ]
  },
  {
    name: 'a module that is not exposed',
    edit: [VALUES, './Toast', './Other'],
    problems: [
      `${MICROFRONTEND}.specs.toast.exposedModule: found "./Other", expected "./Toast" (exposes in ${FEDERATION})`,
      `${MICROFRONTEND}.specs: found nothing, expected a component with exposedModule "./Toast" (exposes in ${FEDERATION})`
    ]
  },
  {
    name: 'a renamed custom element',
    edit: [BOOTSTRAP, 'ocx-toast', 'ocx-message'],
    problems: [
      `${MICROFRONTEND}.specs.toast.tagName: found "ocx-toast", expected "ocx-message" (bootstrapRemoteComponent in ${BOOTSTRAP})`
    ]
  },
  {
    name: 'no component',
    edit: [VALUES, '      specs:\n        toast:', '      other:\n        toast:'],
    problems: [
      `${MICROFRONTEND}.specs: found nothing, expected a component with exposedModule "./Toast" (exposes in ${FEDERATION})`
    ]
  },
  {
    name: 'an Angular update that keeps the share scope',
    edit: ['package-lock.json', '22.0.1', '23.0.0'],
    problems: [`${BUILD} shareScope: found "angular_22", expected "angular_23" (@angular/core in package-lock.json)`]
  },
  {
    name: 'a slot that nothing renders',
    edit: [VALUES, '        extensions:\n', '        gone:\n          name: gone.start\n        extensions:\n'],
    problems: [
      'app.operator.slot.specs.gone: found "gone.start", expected the name of a slot in use (no template of the shell or its libraries has it)'
    ]
  },
  {
    name: 'a new slot in the shell',
    edit: [VIEWPORT, '<ocx-slot name', '<ocx-slot name="new"></ocx-slot><ocx-slot name'],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "new" (used by the shell\'s templates in src/)'
    ]
  },
  {
    name: 'a missing region of a slot group',
    edit: [VALUES, '        head.end:\n          name: head.end\n', ''],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "head.end" (used by the shell\'s templates in src/)'
    ]
  },
  {
    name: 'a renamed slot group that an old slot name is mapped to',
    edit: [VIEWPORT, 'name="head"', 'name="haed"'],
    problems: [
      ...['haed.start', 'haed.end'].map(
        (name) =>
          `app.operator.slot.specs: found nothing, expected a slot named "${name}" (used by the shell's templates in src/)`
      ),
      ...['head.start', 'head.end'].map(
        (name) =>
          `app.operator.slot.specs.${name}: found "${name}", expected the name of a slot in use (no template of the shell or its libraries has it)`
      )
    ]
  },
  {
    name: 'an old slot name mapped to an undeclared slot',
    edit: [MAPPER, "'head.start'", "'head.top'"],
    problems: [
      `app.operator.slot.specs: found nothing, expected a slot named "head.top" (used by slotNamesMapping in ${MAPPER})`
    ]
  },
  {
    name: 'a renamed library slot',
    edit: [LIBRARY, '"columns"', '"cols"'],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "cols" (used by a component of an installed @onecx library)',
      'app.operator.slot.specs.columns: found "columns", expected the name of a slot in use (no template of the shell or its libraries has it)'
    ]
  }
]

for (const { name, edit, problems } of MISMATCHES) {
  test(`given ${name}, when checking, then the path, both values and the source are named`, async (t) => {
    assert.deepEqual(await findProblems(createShell(t, edit)), problems)
  })
}
