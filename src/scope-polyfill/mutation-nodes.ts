/**
 * Maps mutationRecord list to unique nodes that were changed
 */
export function mutationListToUniqueNodes(mutationList: MutationRecord[]) {
  const set = new Set<Element>()
  for (const mutation of mutationList) {
    const nodes = mutation.type === 'attributes' ? attributeMutationToNodes(mutation) : childMutationToNodes(mutation)

    nodes.forEach((node) => set.add(node))
  }
  return Array.from(set)
}

/**
 * Map mutation type 'attribute' to elements
 */
function attributeMutationToNodes(mutation: MutationRecord): Element[] {
  return takeTargetNodeParentIfExistElseTargetNode(mutation)
}

/**
 * Map mutation type 'children' to elements
 */
function childMutationToNodes(mutation: MutationRecord) {
  if (mutation.target === document.body) {
    return bodyMutationToNodes(mutation)
  }

  const removedNodes = mutationWithRemovedNodesToNodes(mutation)
  // A removal moves the later siblings, so like an addition it concerns everything around the target
  const isChanged = mutation.addedNodes.length > 0 || removedNodes.length > 0
  const surroundingNodes = isChanged ? takeTargetNodeParentIfExistElseTargetNode(mutation) : []
  return [...surroundingNodes, ...removedNodes]
}

/**
 * Map mutation made to body element to elements
 */
export function bodyMutationToNodes(mutation: MutationRecord) {
  return [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)].filter(
    (node): node is Element => node.nodeType === Node.ELEMENT_NODE
  )
}

/**
 * Map mutation with removed nodes to elements
 */
function mutationWithRemovedNodesToNodes(mutation: MutationRecord) {
  return Array.from(mutation.removedNodes).filter((n): n is Element => n.nodeType === Node.ELEMENT_NODE)
}

/**
 * Returns mutation's target node parent or target node
 */
function takeTargetNodeParentIfExistElseTargetNode(mutation: MutationRecord) {
  const node = mutation.target.parentElement ?? mutation.target
  return node.nodeType === Node.ELEMENT_NODE ? [node as Element] : []
}
