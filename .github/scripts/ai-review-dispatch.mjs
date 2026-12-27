import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertWritePermission, failed, safelyRunGh } from './ai-review-dispatch.gh.mjs'
import { loadRequest, validatePullRequest } from './ai-review-dispatch.request.mjs'

const allowedAssociations = new Set(['OWNER', 'MEMBER', 'COLLABORATOR'])

class DispatchFailure extends Error {}

async function stage(diagnostic, action) {
  try {
    return await action()
  } catch {
    throw new DispatchFailure(diagnostic)
  }
}

function lookUpPullRequest(request, env) {
  const args = ['api', `repos/${request.sourceRepository}/pulls/${request.number}`]
  const lookup = safelyRunGh(args, env, env.GH_READ_TOKEN)
  if (failed(lookup)) throw new Error('lookup')
  return JSON.parse(lookup.stdout)
}

function needsAuthorCheck(pullRequest, actor) {
  return (
    !allowedAssociations.has(pullRequest.author_association) &&
    pullRequest.user.login.toLowerCase() !== actor.toLowerCase()
  )
}

async function authorizedPullRequestUrl(request, env) {
  const { sourceRepository, actor, number } = request
  await stage('Review dispatch authorization failed.', () => assertWritePermission(sourceRepository, actor, env))
  const pullRequest = await stage('Review dispatch pull request lookup failed.', () => lookUpPullRequest(request, env))
  const url = await stage('Review dispatch validation failed.', () =>
    validatePullRequest(pullRequest, sourceRepository, number)
  )
  if (needsAuthorCheck(pullRequest, actor)) {
    await stage('Review dispatch author authorization failed.', () =>
      assertWritePermission(sourceRepository, pullRequest.user.login, env)
    )
  }
  return url
}

function workflowArguments(request, pullRequestUrl, env) {
  const args = [
    'workflow',
    'run',
    'hybrid-agent-pipeline.yml',
    '--repo',
    request.targetRepository,
    '--ref',
    env.AI_REVIEW_DISPATCH_REF || 'main',
    '-f',
    `pr_url=${pullRequestUrl}`,
    '-f',
    'profile=review-gh-pr',
    '-f',
    'workflow_config={"version":1}',
    '-f',
    'post_comments=true'
  ]
  if (request.additionalContext !== undefined) {
    args.push('-f', `additional_context=${request.additionalContext}`)
  }
  return args
}

async function requestReview(env) {
  const request = await stage('Review dispatch validation failed.', () => loadRequest(env))
  const pullRequestUrl = await authorizedPullRequestUrl(request, env)
  const dispatched = safelyRunGh(workflowArguments(request, pullRequestUrl, env), env, env.GH_TOKEN)
  if (failed(dispatched)) throw new DispatchFailure('Review dispatch failed.')
}

export async function dispatchReview(env = process.env) {
  try {
    await requestReview(env)
  } catch (error) {
    if (!(error instanceof DispatchFailure)) throw error
    process.stderr.write(`${error.message}\n`)
    return 1
  }
  process.stdout.write('Review dispatch requested.\n')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  dispatchReview().then((status) => {
    process.exitCode = status
  })
}
