/** The records a browser reports for the changes made to the target and its subtree. */
export function recordMutations(target: Node, change: () => void): MutationRecord[] {
  const observer = new MutationObserver(() => undefined)
  observer.observe(target, { attributes: true, childList: true, subtree: true })
  change()
  const records = observer.takeRecords()
  observer.disconnect()
  return records
}
