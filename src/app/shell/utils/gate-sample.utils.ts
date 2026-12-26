export function gateSum(values: number[]): number {
  let sum = 0
  for (const value of values) {
    sum += value
  }
  return sum
}

export function gateLargest(values: number[]): number {
  let largest = 0
  for (const value of values) {
    largest = Math.max(largest, value)
  }
  return largest
}

export function gateLabels(values: number[]): string[] {
  const labels: string[] = []
  for (const value of values) {
    labels.push(`value ${value}`)
  }
  return labels
}

export function gateSummary(values: number[]): string {
  const sum = gateSum(values)
  const largest = gateLargest(values)
  const labels = gateLabels(values).join(', ')
  const count = values.length
  const average = count === 0 ? 0 : sum / count
  const header = `count ${count}, sum ${sum}`
  const details = `largest ${largest}, average ${average}`
  return [header, details, labels].join('; ')
}
