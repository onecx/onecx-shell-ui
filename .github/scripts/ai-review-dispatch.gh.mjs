import { spawnSync } from 'node:child_process'

const allowedPermissions = new Set(['write', 'maintain', 'admin'])

function runGh(args, env, token) {
  const ghEnv = { ...env, GH_TOKEN: token }
  delete ghEnv.AI_REVIEW_DISPATCH_REPOSITORY
  delete ghEnv.GH_READ_TOKEN
  return spawnSync('gh', args, {
    encoding: 'utf8',
    env: {
      ...ghEnv,
      GH_PROMPT_DISABLED: '1',
      GH_NO_UPDATE_NOTIFIER: '1'
    },
    maxBuffer: 1024 * 1024,
    timeout: 60000,
    windowsHide: true
  })
}

export function failed(result) {
  return !result || Boolean(result.error) || result.status !== 0 || result.signal !== null
}

export function safelyRunGh(args, env, token) {
  try {
    return runGh(args, env, token)
  } catch {
    return undefined
  }
}

export function assertWritePermission(repository, login, env) {
  const result = safelyRunGh(['api', `repos/${repository}/collaborators/${login}/permission`], env, env.GH_READ_TOKEN)
  if (failed(result) || !allowedPermissions.has(JSON.parse(result.stdout).permission)) {
    throw new Error('authorization')
  }
}
