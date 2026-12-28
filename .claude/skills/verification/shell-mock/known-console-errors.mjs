// Console errors that do not fail the smoke run. Every other console error does.
// Only a person adds an entry: only for an error seen in a real run, with the narrowest pattern and its reason.
// Remove it once the error is fixed.
const KNOWN = [
  {
    pattern: /^Failed to load resource: .* 404 \(Not Found\) \[http:\/\/localhost:\d+\/apps\/ng18\/styles\.css\]$/,
    reason: 'the released app has no styles.css, in production too'
  },
  {
    // Seen at some shell starts, when the shell's own chunk with this function arrives late.
    pattern:
      /^ERROR TypeError: this\.document\.createOnecxElement is not a function\n +at \S+ \(\S+\/pre_loaders\/onecx-angular-22-loader\//,
    reason: 'open bug onecx/internal-tasks#2019'
  },
  {
    pattern: /^VERIFY \S+ #\d+$/,
    reason: 'marker, see "Run your changed lines" in running-app.md'
  }
]

/** The text of a Playwright console message. For a failed request the text lacks the URL: it is added in brackets. */
export function consoleLine(message) {
  const text = message.text()
  return text.startsWith('Failed to load resource') ? `${text} [${message.location().url}]` : text
}

/** Why this console error is accepted; undefined for an unexpected one. */
export function knownReason(line) {
  return KNOWN.find(({ pattern }) => pattern.test(line))?.reason
}
