// A divider belongs to the original page following it, even if that page is excluded.
export function groupPages(pages) {
  const groups = [[]]
  const excluded = []
  const seen = new Set()
  for (const page of pages) {
    if (seen.has(page.id)) throw new Error('A page occurs twice.')
    seen.add(page.id)
    if (page.split) groups.push([])
    if (page.excluded) excluded.push(page)
    else groups.at(-1).push(page)
  }
  return {groups, excluded, valid:groups.every(group => group.length > 0)}
}
