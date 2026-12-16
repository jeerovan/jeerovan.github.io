export function byteLimit(value, unit, rule) {
  const digits = {B: 0, KB: 3, MB: 6}[unit]
  const [whole, fraction = ''] = value.split('.')
  const bytes = Number(whole + fraction.padEnd(digits, '0'))
  if (!Number.isInteger(digits) || !['under','atMost'].includes(rule) ||
      !/^\d+(\.\d+)?$/.test(value) || fraction.length > digits ||
      !Number.isSafeInteger(bytes) || bytes < 1) {
    throw new Error('Enter a positive limit in whole bytes.')
  }
  return rule === 'under' ? bytes - 1 : bytes
}

export function outputName(name, extension) {
  const stem = name.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').slice(0, 100)
  return (stem || 'image') + '-fit.' + extension
}

// One live task per draft. A canceled task cannot publish even if a codec finishes later.
export class Draft {
  revision = 0
  result = null
  #controller

  invalidate() {
    this.revision++
    this.#controller?.abort()
    this.#controller = null
    this.result = null
  }

  start() {
    this.invalidate()
    this.#controller = new AbortController()
    return this.#controller.signal
  }

  verify(signal, blob, name, checks) {
    signal.throwIfAborted()
    if (signal !== this.#controller?.signal || !blob.size || !Object.values(checks).every(Boolean)) {
      throw new Error('Verification failed. Check the output settings and retry.')
    }
    this.result = {blob, name, type:blob.type, bytes:blob.size, revision:this.revision, checks}
  }
}
