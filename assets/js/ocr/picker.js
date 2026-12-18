export function languagePicker(id,optional=true) {
  return `<div class="ocr-language row">
    <label for="${id}">${optional?'OCR language':'Printed language'}</label>
    <button type="button" id="${id}" value="eng" aria-haspopup="dialog" data-optional="${optional}">
      <span>English</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
    </button>
  </div>`
}

export function bindLanguagePicker(button,status) {
  button.onclick=async()=>{
    try {
      const {choose}=await import('./language-dialog.js')
      if(button.getClientRects().length && !button.closest('[inert]') && !document.querySelector('.ocr-chooser[open]')) choose(button)
    } catch {
      status.dataset.kind='error'
      status.textContent='Could not open the language list. Reload the page and try again.'
    }
  }
}
