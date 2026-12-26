import { readFile } from 'node:fs/promises'
import path from 'node:path'

const allowedActions = new Set(['opened', 'synchronize', 'ready_for_review'])
const allowedEventNames = new Set(['pull_request_target', 'issue_comment', 'workflow_dispatch'])
const maxGuidanceLength = 4000
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const loginPattern = /^[A-Za-z0-9-]+$/
const requiredVariables = [
  'GITHUB_EVENT_NAME',
  'GITHUB_EVENT_PATH',
  'GITHUB_ACTOR',
  'GITHUB_REPOSITORY',
  'GITHUB_WORKSPACE',
  'AI_REVIEW_DISPATCH_REPOSITORY',
  'GH_TOKEN',
  'GH_READ_TOKEN'
]
const numberByEventName = {
  pull_request_target: pullRequestEventNumber,
  issue_comment: commentEventNumber,
  workflow_dispatch: manualEventNumber
}

function validationError() {
  throw new Error('validation')
}

function sameIgnoringCase(value, expected) {
  return value?.toLowerCase() === expected.toLowerCase()
}

function isOpenUserPullRequest(pullRequest) {
  return (
    pullRequest?.state === 'open' &&
    pullRequest?.draft === false &&
    pullRequest?.user?.type === 'User' &&
    loginPattern.test(pullRequest?.user?.login ?? '')
  )
}

function belongsToRepository(pullRequest, sourceRepository, number) {
  return (
    sameIgnoringCase(pullRequest?.base?.repo?.full_name, sourceRepository) &&
    repositoryPattern.test(pullRequest?.head?.repo?.full_name ?? '') &&
    pullRequest?.number === number
  )
}

function hasExtraUrlParts(url) {
  return [url.username, url.password, url.search, url.hash].some((part) => part !== '')
}

function canonicalUrl(htmlUrl, sourceRepository, number) {
  const url = new URL(htmlUrl)
  if (
    url.origin !== 'https://github.com' ||
    hasExtraUrlParts(url) ||
    !sameIgnoringCase(url.pathname, `/${sourceRepository}/pull/${number}`)
  ) {
    validationError()
  }
  return url.href
}

export function validatePullRequest(pullRequest, sourceRepository, number) {
  if (!isOpenUserPullRequest(pullRequest) || !belongsToRepository(pullRequest, sourceRepository, number)) {
    validationError()
  }
  return canonicalUrl(pullRequest.html_url, sourceRepository, number)
}

function validateEnvironment(env) {
  if (requiredVariables.some((key) => !env[key])) validationError()
  if (!repositoryPattern.test(env.GITHUB_REPOSITORY)) validationError()
  if (!repositoryPattern.test(env.AI_REVIEW_DISPATCH_REPOSITORY)) validationError()
  if (!loginPattern.test(env.GITHUB_ACTOR) || env.GITHUB_ACTOR.endsWith('[bot]')) validationError()
}

function isTrustedEvent(event, env) {
  return (
    sameIgnoringCase(event?.repository?.full_name, env.GITHUB_REPOSITORY) &&
    event?.sender?.type === 'User' &&
    sameIgnoringCase(event?.sender?.login, env.GITHUB_ACTOR) &&
    allowedEventNames.has(env.GITHUB_EVENT_NAME)
  )
}

function pullRequestEventNumber(event, env) {
  if (!allowedActions.has(event.action)) validationError()
  const number = event.pull_request?.number
  validatePullRequest(event.pull_request, env.GITHUB_REPOSITORY, number)
  return number
}

function isReviewComment(comment, actor) {
  return (
    comment?.body === '@ai-review' && comment?.user?.type === 'User' && sameIgnoringCase(comment?.user?.login, actor)
  )
}

function commentEventNumber(event, env) {
  if (event.action !== 'created' || !event.issue?.pull_request || !isReviewComment(event.comment, env.GITHUB_ACTOR)) {
    validationError()
  }
  return event.issue.number
}

function isDefaultBranchRun(event, env) {
  const branch = event.repository.default_branch
  return typeof branch === 'string' && env.GITHUB_REF === `refs/heads/${branch}`
}

function manualEventNumber(event, env) {
  const input = event.inputs?.pr_number
  if (!isDefaultBranchRun(event, env) || typeof input !== 'string' || !/^[1-9][0-9]*$/.test(input)) {
    validationError()
  }
  return Number(input)
}

async function loadEventNumber(env) {
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'))
  if (!isTrustedEvent(event, env)) validationError()
  const number = numberByEventName[env.GITHUB_EVENT_NAME](event, env)
  if (!Number.isSafeInteger(number) || number < 1) validationError()
  return number
}

async function readGuidance(workspace) {
  try {
    return (await readFile(path.join(workspace, '.github', 'ai-review.md'), 'utf8')).trim()
  } catch (error) {
    if (error?.code !== 'ENOENT') validationError()
    return undefined
  }
}

async function loadGuidance(workspace) {
  const guidance = await readGuidance(workspace)
  if (!guidance) return undefined
  // Match the downstream JavaScript string.length limit (UTF-16 code units).
  if (guidance.length > maxGuidanceLength) validationError()
  return guidance
}

export async function loadRequest(env) {
  validateEnvironment(env)
  const number = await loadEventNumber(env)
  return {
    actor: env.GITHUB_ACTOR,
    sourceRepository: env.GITHUB_REPOSITORY,
    targetRepository: env.AI_REVIEW_DISPATCH_REPOSITORY,
    number,
    additionalContext: await loadGuidance(env.GITHUB_WORKSPACE)
  }
}
