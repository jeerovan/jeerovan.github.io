const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
const decimal = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2})

export function bytes(count) {
  let unit = 0
  let value = count
  // Promote values that would round to 1,000 in the smaller unit.
  while (value >= 999.995 && unit < units.length - 1) {
    value /= 1000
    unit++
  }
  return decimal.format(value) + ' ' + units[unit]
}

export const exactBytes = n => n.toLocaleString('en-US') + (n === 1 ? ' byte' : ' bytes')

export function picker(root, accept, load) {
  const input = root.querySelector('[type=file]')
  input.accept = accept
  input.onchange = () => {
    if (input.files.length) load(input.files[0])
    input.value = ''
  }
  root.querySelector('[data-pick]').onclick = () => input.click()
  root.ondragover = event => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  root.ondrop = event => {
    event.preventDefault()
    if (event.dataTransfer.files.length) load(event.dataTransfer.files[0])
  }
}

export function message(node, text, kind = '') {
  node.dataset.kind = kind
  node.textContent = text
}

export function download(draft, status) {
  const result = draft.result
  if (!result || result.revision !== draft.revision) return
  downloadFile(result,status)
}

export function downloadFile(result,status) {
  const a = document.createElement('a')
  try {
    a.download = result.name
    a.href = URL.createObjectURL(result.blob)
    document.body.append(a)
    a.click()
    message(status, 'Download started. If blocked, allow downloads and retry.', 'success')
  } catch {
    message(status, 'Could not start the download. Allow downloads and retry.', 'error')
  } finally {
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
}
