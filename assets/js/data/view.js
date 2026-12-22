import {pages} from '../shared/pages.mjs'

export function panel(root,key,html) {
  root.classList.add('dashboard')
  root.innerHTML=`<link rel="stylesheet" href="/assets/css/data.css">
    <p>${pages[key].description}</p>${html}`
  return selector=>root.querySelector(selector)
}

export const number=(n,places=2)=>n.toLocaleString('en-US',{
  minimumFractionDigits:places,maximumFractionDigits:places
})
export const signed=(n,dp=2)=>(n>0?'+':n<0?'−':'')+number(Math.abs(n),dp)
export const percent=n=>signed(n*100)+'%'
const formats=[undefined,'numeric'].map(year=>new Intl.DateTimeFormat('en-GB',{
  day:'numeric',month:'short',year,timeZone:'UTC'
}))
export const date=(iso,short=false)=>formats[short?0:1].format(new Date(iso+'T00:00:00Z'))

export function status(el,message,kind='') {
  el.textContent=message
  el.dataset.kind=kind
}
