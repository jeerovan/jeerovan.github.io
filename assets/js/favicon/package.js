import {encode} from '../image/codec.js'
import {square,ico,pinnedTab} from './art.js'
import {zip} from './zip.js'

const instructions = `INSTALL YOUR FAVICONS

1. Extract favicons.zip. Keep this README for reference.
2. Copy the icon files, browserconfig.xml and site.webmanifest into the public
   folder served at the root of your website, next to index.html. Keep the
   filenames unchanged. On GitHub Pages use your publishing directory.
3. Replace old icon links in the <head> of every page or your shared layout
   with this block. Keep just one manifest link.

<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="mask-icon" href="/safari-pinned-tab.svg" color="#205448">
<link rel="manifest" href="/site.webmanifest">
<meta name="msapplication-config" content="/browserconfig.xml">

4. In site.webmanifest, check name and short_name before publishing. If your
   site already has a manifest, merge the icons into its icons list instead
   of replacing the manifest. The PNG paths are relative to that file.
5. Deploy and open /favicon.ico, /apple-touch-icon.png and /site.webmanifest
   on your domain. Check that each URL returns the file, not an HTML error.
   Use image/svg+xml for SVG files and application/manifest+json for the
   manifest. Try a private window if the old icon remains in your tabs.
   On iPhone or iPad remove and re-add the Home Screen shortcut to refresh it.

SITE IN A SUBFOLDER
If your site lives at https://example.com/project/, publish the files there
and prefix each path in the HTML above with /project instead of using the
domain root. For example, href="/project/favicon.ico". Update the tile path
in browserconfig.xml to /project/mstile-150x150.png as well. Leave manifest
icon paths relative when the icons are next to the manifest.

WHAT THE FILES DO
- favicon.ico contains 16, 32 and 48 px icons for desktop and older browsers.
- The PNGs are individual tab and search icons. favicon.svg wraps a raster
  copy of the artwork. It does not convert a photo to vector outlines.
- apple-touch-icon.png is for iPhone and iPad Home Screen shortcuts.
- safari-pinned-tab.svg is a generated one-color silhouette. Check it against
  your logo and change the mask-icon color above to suit your brand.
- site.webmanifest references the Android 192 and 512 px icons and a padded
  maskable icon. Keep all three PNGs. The padding protects rounded edges.
- browserconfig.xml and mstile-150x150.png support legacy Windows tiles.
`

export async function makePackage(source,{background,fill,name},signal) {
  const image = fill ? square(source,512,{background}) : source
  const mask = pinnedTab(source)
  const files = {}
  const small = []
  async function png(path,canvas) {
    signal.throwIfAborted()
    files[path] = new Uint8Array(await (await encode(canvas,'image/png')).arrayBuffer())
  }
  for (const n of [16,32,48,96]) {
    const icon = square(image,n)
    if (n<=48) small.push(icon)
    await png(`favicon-${n}x${n}.png`,icon)
  }
  files['favicon.ico'] = ico(small)
  const artwork = square(image,256).toDataURL('image/png')
  files['favicon.svg'] = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 256 256"><image width="256" height="256" xlink:href="${artwork}"/></svg>`
  files['safari-pinned-tab.svg'] = mask
  const apple = square(source,180,{background})
  await png('apple-touch-icon.png',apple)
  await png('mstile-150x150.png',square(source,150,{background}))
  files['browserconfig.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<browserconfig><msapplication><tile>
  <square150x150logo src="/mstile-150x150.png"/>
  <TileColor>${background}</TileColor>
</tile></msapplication></browserconfig>`

  const icons = []
  for (const n of [192,512]) {
    const src = `android-chrome-${n}x${n}.png`
    await png(src,square(image,n))
    icons.push({src,sizes:`${n}x${n}`,type:'image/png',purpose:'any'})
  }
  // A 56% square fits inside the circular maskable safe zone (80% diameter).
  const maskable = square(source,512,{background,scale:0.56})
  await png('maskable-icon-512x512.png',maskable)
  icons.push({src:'maskable-icon-512x512.png',sizes:'512x512',type:'image/png',purpose:'maskable'})
  files['site.webmanifest'] = JSON.stringify({
    name:name || 'My Site',short_name:Array.from(name || 'My Site').slice(0,12).join(''),
    background_color:background,icons
  },null,2)
  files['README.txt'] = instructions
  signal.throwIfAborted()
  return {blob:zip(files),small:small[0],apple,maskable,mask,count:Object.keys(files).length}
}
