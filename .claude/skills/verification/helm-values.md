# When `node tools/helm-values.js` does not print `PASSED`

`helm/values.yaml` tells the platform how to load the shell. The command compares it with the code.

Two rules hold for everything below:

- **Never delete or rename an entry** under `app.operator.slot.specs`. Apps in other repositories may use the slot.
- Never change `tools/helm-values*` to get `PASSED`.

Do this, in order:

1. Run `git add` for every file you changed.
2. Look at the output and go to the first section below whose title is in the output.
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
| `(the chart builds the address`       | delete the `remoteEntry` line of that component in `helm/values.yaml`                                                              |
| `(nginx/locations.conf`               | write the path with a `/` at the start and at the end; `found nothing`: take the path from `git show origin/main:helm/values.yaml` |
| `a name that no other slot entry has` | the key is all text between `app.operator.slot.specs.` and `: found`: write it as the `name` of that entry                         |
| `used by a component of an installed` | add the slot, see "Add a slot"                                                                                                     |
| `(bootstrapRemoteComponent in`        | see "Values or code"                                                                                                               |
| `.exposedModule: found`               | see "Values or code"                                                                                                               |
| `a component with exposedModule`      | see "Values or code"                                                                                                               |
| `used by the shell's templates`       | see "Values or code"                                                                                                               |
| `used by slotNamesMapping`            | see "Values or code"                                                                                                               |
| `the name of a slot in use`           | stop and ask a person: the entry has no slot in the code, but older apps may need it                                               |

### Values or code

1. Take the expected value of the line without quotes. For a slot, also leave out `.start`, `.center` or `.end` at its
   end. Example: `onecx-shell-header`.
2. Run `git diff --merge-base origin/main -- . ':!helm' | grep '^+' | grep -F -- '<value from 1>'`.
3. It prints nothing: the code on main has this value. Change `helm/values.yaml`, see 5. It prints a line: run the same
   command with `'^-'` in place of `'^+'`. That prints a line too: you did not change the value, so see 5 as well.
4. Only the command with `'^+'` prints a line: you wrote this value into the code. Search the text of your task for the
   value from 1, without `./` or `onecx-shell-` at its start. Ignore upper and lower case.
   - The task contains it: change `helm/values.yaml`, see 5.
   - The task does not contain it: put the value from main back into the code. Do not change `helm/values.yaml`.
5. Change `helm/values.yaml` like this:
   - Another entry under `app.operator.microfrontend.specs` already has the expected value: stop and ask a person.
   - The path ends with `.tagName` or `.exposedModule`: write the expected value there. If the line offers two values
     with `or`: stop and ask a person.
   - The line contains `a component with exposedModule`: copy the entry `shell-toast` under
     `app.operator.microfrontend.specs`, give the copy a new key and a new `description`. Write the expected value
     as its `exposedModule`, and the second argument of `bootstrapRemoteComponent` in the bootstrap file of that module
     as its `tagName`.
   - The line contains `a slot named`: add the slot, see "Add a slot".

### Add a slot

If the key `<name>` already exists there, add nothing: write `<name>` as the `name` of that entry.

Otherwise add this at the end of `app.operator.slot.specs` in `helm/values.yaml`. `<name>` is the full expected value without
quotes, with `.start`, `.center` or `.end` if it has one:

```yaml
<name>:
  name: <name>
  description: '<one sentence that says where the slot is>'
```

Indent it like the entries above it.
