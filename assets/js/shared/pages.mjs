// Shared by the static entry pages and in-tab navigation.
export const site = 'https://jeerovan.github.io/'
export const pages = {
  home: {
    path:'/', label:'Utilities', name:'Jeerovan',
    title:'Free Image Editor, PDF Tools and Collage Maker | Jeerovan',
    description:'Resize photos, split and merge PDFs, or make a photo collage for free in your browser. Your files stay on your device.'
  },
  image: {
    path:'/image/', label:'Image', name:'Jeerovan Image Editor',
    title:'Resize, Crop and Compress Images Online | Jeerovan',
    summary:'Crop, resize or compress photos.',
    description:'Resize a photo to exact dimensions or compress it to a file size limit. Crop and convert HEIC, JPEG, PNG and WebP images in your browser.'
  },
  pdf: {
    path:'/pdf/', label:'PDF', name:'Jeerovan PDF Tools',
    title:'Split and Merge PDFs or Convert Photos to PDF | Jeerovan',
    summary:'Split or merge PDFs and turn photos into a PDF.',
    description:'Split a PDF into separate files, merge documents or turn photos into a PDF. Rotate pages, remove unwanted pages and review the result before saving.'
  },
  collage: {
    path:'/collage-maker/', label:'Collage Maker', name:'Jeerovan Collage Maker',
    title:'Free Photo Collage Maker with Text and Filters | Jeerovan',
    summary:'Arrange photos in a grid and add text.',
    description:'Arrange photos in a grid or drag them into place. Add text, adjust spacing and apply filters, then save your collage as a JPEG, PNG or WebP image.'
  }
}

export const tools = Object.keys(pages).filter(key => key !== 'home')

export function metadata(key) {
  const {title,description,name,path} = pages[key]
  const url = new URL(path,site).href
  const data = {
    '@context':'https://schema.org',
    '@type':key === 'home' ? 'WebSite' : 'WebApplication',
    name, url, description, inLanguage:'en'
  }
  if (key !== 'home') Object.assign(data,{
    applicationCategory:'UtilitiesApplication',
    operatingSystem:'Any',
    browserRequirements:'Requires JavaScript',
    isAccessibleForFree:true,
    isPartOf:{'@type':'WebSite',name:pages.home.name,url:site}
  })
  return {title,description,url,data}
}

export const icons = {
  collage: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="11" y="9" width="66" height="62" rx="3" fill="var(--surface)"/>
    <path d="M16 14h29v52H16zM50 14h22v22H50zM50 41h22v25H50z"/>
    <circle cx="36" cy="24" r="4" fill="var(--surface)"/>
    <path d="M16 47 26 33 45 56V66H16ZM50 63l9-12 5 6 8-9v18H50Z" fill="var(--action)"/>
  </svg>`,
  image: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="17" y="14" width="54" height="52" rx="2"/>
    <circle cx="54" cy="30" r="6" fill="var(--surface)"/>
    <path d="M17 54 35 32 51 51 58 43 71 57V66H17Z" fill="var(--action)"/>
    <path d="M8 14H80M8 66H80M17 5V75M71 5V75" fill="none"/>
  </svg>`,
  pdf: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <g transform="rotate(-9 34 34)"><rect x="12" y="8" width="42" height="55" rx="2"/>
      <path d="M20 26H44M20 32H44M20 38H42M20 44H31M22 18l3-2v6" fill="none"/></g>
    <g transform="rotate(7 55 45)"><rect x="34" y="17" width="42" height="55" rx="2" fill="var(--surface)"/>
      <path d="M42 36H67M42 42H67M42 48H67M42 54H60M42 26c0-5 8-3 4 1l-4 4h6" fill="none"/></g>
  </svg>`
}

export function homeContent() {
  const cards = tools.map(key => {
    const {path,label,summary} = pages[key]
    return `<a href="${path}" class="choice">${icons[key]}<span><strong>${label}</strong>${summary}</span></a>`
  })
  return `<h1>Utilities</h1>
      <div class="choices">
        ${cards.join('\n        ')}
      </div>
      <p>Free to use in your browser. Your files stay on your device.</p>`
}
