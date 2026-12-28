# When `node tools/helm-values.js` does not print `PASSED`

`helm/values.yaml` tells the platform how to load the shell. The command compares it with the code.

Two rules hold for everything below:

- **Never delete an entry that is on main** under `app.operator.slot.specs`, and never change its key or `name`. Apps in
  other repositories may use the slot.
  Only exception: the table row `a name that no other slot entry has` tells you to correct the `name` of an entry.
- Never change `tools/helm-values*` to get `PASSED`.

Do this, in order:

1. Run `git add` for every file you changed.
2. Look at the output and go to the first section below whose title is in the output. No title is in the output: stop and
   ask a person.
3. Do what the section says, then run `node tools/helm-values.js` again. It prints `PASSED`: done. Otherwise go back to
   step 2. After ten runs without `PASSED`: stop and ask a person.

## `Cannot find module`

Run `npm ci`. If the next run prints `Cannot find module` again: stop and ask a person.

## `is not valid YAML`

Run `git diff --merge-base origin/main -- helm/values.yaml`. The error is in a line you changed, at or just above the
line the message names. Correct the syntax of that line. Delete no entry that is on main. If the message contains
`Map keys must be unique`, remove only the entry you added.

## `the check could not read what it compares`

The line below contains a file path. If it contains none: stop and ask a person. Otherwise run `git diff --merge-base origin/main --name-only -- <that file>`.

- It prints nothing: stop and ask a person.
- It prints the file, and the line contains `Accepted:`: write your change in that file in the form that stands after
  `Accepted:`, with your own slot name in place of `slot`.
- It prints the file, and the line does not contain `Accepted:`: stop and ask a person.

## `does not match the code`

Each line has the form `<path>: found <value>, expected <value> (<source>)`. Take the **first** row of this table whose
text is in the output, do it for one line, and run the command again. Do not work on a second line before that.

| Text in the line                      | Do this                                                                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `rspack.config.ts shareScope`         | write the expected value as `shareScope` in `rspack.config.ts`                                                                     |
| `(shareScope of`                      | write the expected value at the path in `helm/values.yaml`                                                                         |
| `(manifest of`                        | write the expected value at the path in `helm/values.yaml`                                                                         |
| `(without it the chart`               | write `true` at the path in `helm/values.yaml`                                                                                     |
| `(library type`                       | write the expected value at the path in `helm/values.yaml`                                                                         |
| `(an exposed module calls`            | write the expected value at the path in `helm/values.yaml`                                                                         |
| `(the chart builds the address`       | delete the line at the path (`remoteEntry` or `remoteBaseUrl`) in `helm/values.yaml`                                               |
| `(nginx/locations.conf`               | write the path with a `/` at the start and at the end; `found nothing`: take the path from `git show origin/main:helm/values.yaml` |
| `a name that no other slot entry has` | the key is all text between `app.operator.slot.specs.` and `: found`: write it as the `name` of that entry                         |
| `used by a component of an installed` | add the slot, see "Add a slot"                                                                                                     |
| `(bootstrapRemoteComponent in`        | see "A tag or a module name"                                                                                                       |
| `.exposedModule: found`               | see "A tag or a module name"                                                                                                       |
| `a component with exposedModule`      | see "A module without an entry"                                                                                                    |
| `used by the shell's templates`       | see "A slot without an entry"                                                                                                      |
| `used by slotNamesMapping`            | see "A slot without an entry"                                                                                                      |
| `the name of a slot in use`           | stop and ask a person: the entry has no slot in the code, but older apps may need it                                               |

### Who wrote the value

Three sections below use this command. It ignores `helm/` and test code. Put the expected value into the first line,
without its quotes. For a slot, also leave out `.start`, `.center` or `.end` at its end. Example: `onecx-shell-header`.

```sh
v='onecx-shell-header'
changed() { git diff --merge-base origin/main -- . ':!helm' ':!*.spec.ts' ':!*.harness.ts' ':!*.fixtures.ts' ':!*.fake.ts' | grep "^$1" | grep -qE "[\"'\`]$v(\.start|\.center|\.end)?[\"'\`]"; }
if changed + && ! changed -; then echo MINE; else echo MAIN; fi
```

`MINE`: you wrote this value into the code. `MAIN`: the code on main has it already.

"Your task contains the value" means below: the text of your task contains exactly what you wrote into `v`, without `./`
at its start, and no letter, digit or `-` stands directly before or after it.

### Restore the old name

Two sections below send you here with an old name. Put it into the first line, without its quotes and without `.start`,
`.center` or `.end` at its end.

```sh
old='onecx-shell-header'
changed() { git diff --merge-base origin/main -- . ':!helm' ':!*.spec.ts' ':!*.harness.ts' ':!*.fixtures.ts' ':!*.fake.ts' | grep "^$1" | grep -qE "[\"'\`]$old(\.start|\.center|\.end)?[\"'\`]"; }
if changed - && ! changed +; then echo RESTORE; else echo ASK; fi
```

- It prints `RESTORE`: in the code, replace the value in `v` with the old name. Do not change `helm/values.yaml`. Write
  this line into the pull request under "Please look at": `Restored <old name>, was <value in v>`.
- It prints `ASK`: change nothing, stop and ask a person.

### A tag or a module name

1. The line offers two values with `or`: stop and ask a person.
2. Run the command of "Who wrote the value".
   - It prints `MAIN`: write the expected value at the path in `helm/values.yaml`.
   - It prints `MINE` and your task contains the value: write the expected value at the path in `helm/values.yaml`.
   - It prints `MINE`, your task does not contain the value, and your task asks for another name of a tag or a module:
     stop and ask a person.
   - It prints `MINE`, and none of the points above is true: the old name is the value after `found`. See "Restore the
     old name".

### A module without an entry

Run the command of "Who wrote the value".

- It prints `MAIN`: copy the entry with this `exposedModule` from `git show origin/main:helm/values.yaml`. That output has no such
  entry: stop and ask a person.
- It prints `MINE`: the module is new. Copy the entry `shell-toast` under `app.operator.microfrontend.specs`. In the copy,
  change four things: a new key; a new `description`; the expected value as `exposedModule`; as `tagName` the second
  argument of `bootstrapRemoteComponent` in the bootstrap file of the new module.

### A slot without an entry

1. Run the command of "Who wrote the value". It prints `MAIN`: add the slot, see "Add a slot".
2. It prints `MINE`: take the first point that is true.
   - Your task contains the value: add the slot, see "Add a slot".
   - Your task asks for another name of a slot: stop and ask a person.
   - Your task contains a name for a new slot: stop and ask a person.
   - None of the points above is true: do number 3.
3. Run `git diff --merge-base origin/main -- . ':!helm' ':!*.spec.ts' ':!*.harness.ts' ':!*.fixtures.ts' ':!*.fake.ts'` and find the `+` line with the value. The block is
   this line and all `-` and `+` lines directly above and below it, up to the next line without `-` or `+`. Take the
   first point that is true:
   - No `-` line in the whole output of this command contains a slot name: add the slot, see "Add a slot".
   - Exactly one `-` line and exactly one `+` line in the block contain a slot name: the old name is the name in the `-`
     line. See "Restore the old name".
   - Anything else: stop and ask a person.

### Add a slot

`<name>` is the full expected value without quotes, with `.start`, `.center` or `.end` if it has one. Look for the key
`<name>` under `app.operator.slot.specs` in `helm/values.yaml`.

- The key exists: change nothing, stop and ask a person.
- The key does not exist: add this at the end of `app.operator.slot.specs`, indented like the entries above it:

```yaml
<name>:
  name: <name>
  description: '<one sentence that says where the slot is>'
```
