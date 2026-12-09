// Compare JSON data because each tab hydrates its own copy of the library.
const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const rows = (value: unknown): value is (Record<string, unknown> & { id: string })[] =>
  Array.isArray(value) && value.every(row => record(row) && typeof row.id === 'string')

/** Apply the local delta to a newer copy, keeping independent changes from both. */
export function mergeChanges<T>(base: T, local: T, remote: T) {
  let conflicted = false

  function merge(before: unknown, here: unknown, there: unknown): unknown {
    if (equal(here, before)) return there
    if (equal(there, before) || equal(here, there)) return here

    if (rows(before) && rows(here) && rows(there)) {
      const index = (list: typeof here) => new Map(list.map(row => [row.id, row]))
      const original = index(before)
      const localRows = index(here)
      const remoteRows = index(there)
      const ids = (list: typeof here) => list.map(row => row.id)
      const order = equal(ids(before), ids(here)) ? [...ids(there), ...ids(here)] : [...ids(here), ...ids(there)]
      return [...new Set(order)]
        .map(id => merge(original.get(id), localRows.get(id), remoteRows.get(id)))
        .filter(row => row !== undefined)
    }
    if ((before === undefined || record(before)) && record(here) && record(there)) {
      const original = before ?? {}
      const keys = new Set([...Object.keys(original), ...Object.keys(here), ...Object.keys(there)])
      return Object.fromEntries([...keys].flatMap(key => {
        const value = merge(Object.hasOwn(original, key) ? original[key] : undefined,
          Object.hasOwn(here, key) ? here[key] : undefined, Object.hasOwn(there, key) ? there[key] : undefined)
        return value === undefined ? [] : [[key, value]]
      }))
    }

    conflicted = true
    return here
  }

  const value = merge(base, local, remote) as T
  return { value, conflicted }
}

export function addMissing<T extends {id: string}>(current: T[], incoming: T[]): T[] {
  const existing = new Set(current.map(item => item.id))
  return [...incoming.filter(item => !existing.has(item.id)), ...current]
}
