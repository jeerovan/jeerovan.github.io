// Shared by the static entry pages and in-tab navigation.
export const site = 'https://jeerovan.github.io/'
export const pages = {
  home: {
    path:'/', label:'Utilities', name:'Jeerovan',
    title:'Free Image, PDF, QR and Text Tools | Jeerovan',
    description:'Edit images and PDFs, record audio, create QR codes, compare gold and silver prices, convert currencies and check the weather with free browser tools.'
  },
  call: {
    path:'/private-video-call/',label:'Private Video Call',name:'Jeerovan Private Video Call',connected:true,
    title:'Private Video Call Online | Free One-to-One Video Chat | Jeerovan',
    summary:'Call, chat, share your screen and draw together over a direct connection.',
    description:'Make a free private video call in your browser. Chat, share a screen, draw together on a whiteboard or switch to voice only. No account needed.',
    online:'Cloudflare helps pair the browsers. Audio, video, screen, chat and drawings travel directly between you over an encrypted connection.',
    guide:['How to make a private video call',
      'Open Private Video Call in both paired tabs. To pair for the first time, create an invitation and share the link privately or scan the QR code. Compare the six digits before confirming.',
      'Choose your camera and mic settings independently. Select Start call on one device and Answer on the other. Each person controls their own permissions. Leave both off to watch and listen.',
      'Drag the smaller picture or focus it and use the arrow keys. Use Swap views to see the other person in the large picture. Where available, PiP opens their camera in a floating picture-in-picture window.',
      'Select Share screen and choose a tab, window or screen. The other person selects View screen before sharing starts. Both cameras and microphones stay under your control. System audio stays off.',
      'Select Whiteboard to draw on the same board as the Shared Whiteboard tool. After disconnecting, open Shared Whiteboard in this tab to save your drawing as a PNG. Open Chat for text messages. Messages clear when the call ends.',
      'Video quality adjusts automatically to leave room for speech when bandwidth drops. If a direct connection is unavailable, try a different network.',
      'Select End call or leave this tool to stop the call for both people. The devices stay paired until you disconnect or close the tab.']
  },
  camera: {
    path:'/remote-camera/',label:'Remote Camera',name:'Jeerovan Remote Camera',connected:true,
    title:'Remote Camera | View Your Phone Camera on Another Device | Jeerovan',
    summary:'Preview your camera, share live video and save snapshots on another device.',
    description:'View your phone camera on a computer or another phone. Pair with a QR code, preview the camera privately and share live video directly between browsers.',
    online:'Cloudflare helps pair the browsers. Video travels directly between them without microphone audio. Camera access requires your permission.',
    guide:['How to view your camera on another device',
      'Open Remote Camera on both devices. Create an invitation on one and scan the QR code on the other. Confirm the six digits on both screens. If you already paired, use the same tabs.',
      'On the device with the camera, select Preview camera and allow camera access. Check the picture and use Switch camera to try the other lens. Only this device can start sharing its camera.',
      'Select Share camera, then View camera on the other device. The viewer can watch in full screen or save the current frame as a PNG. Keep the camera page open and the screen awake.',
      'Pause to hide the video temporarily. Stop sharing or leave this tool on either device to turn off streaming. You can keep using your paired connection.']
  },
  screen: {
    path:'/screen-sharing/',label:'Screen Sharing',name:'Jeerovan Screen Sharing',connected:true,
    title:'Share Your Screen Online | Free Browser Screen Sharing | Jeerovan',
    summary:'Show a tab, window or screen on another device in real time.',
    description:'Share a browser tab, window or screen with one other device over a direct connection. Pair by QR code and watch in your browser without installing an app.',
    online:'Cloudflare helps pair the browsers. Video goes directly between devices. Screen Sharing does not request microphone or system audio.',
    guide:['How to share a screen between devices',
      'Open Screen Sharing on both devices. Create an invitation on one and scan the QR code on the other. Compare the six digits before confirming. If you already paired, stay in the same tabs.',
      'Select Share screen on the device you want to show. Choose a tab, a window or a screen in the browser picker. Choose a single tab to keep unrelated windows and notifications private.',
      'Select View screen on the other device. A browser that cannot capture a screen can still watch. The viewer cannot control your device.',
      'Pause to hide the picture temporarily. Stop sharing or leave this tool on either device to end the video. You can keep using the same connection for the other tools.']
  },
  whiteboard: {
    path:'/shared-whiteboard/',label:'Shared Whiteboard',name:'Jeerovan Shared Whiteboard',connected:true,
    title:'Shared Whiteboard | Draw Together Online for Free | Jeerovan',
    summary:'Draw together in real time and save your sketch as a PNG.',
    description:'Share a free online whiteboard between two devices. Pair with a QR code, draw together with pens and shapes, and save a PNG without an account.',
    online:'Cloudflare helps pair the browsers. Drawing updates travel directly between the two devices over an encrypted connection.',
    guide:['How to draw together on a shared whiteboard',
      'Create an invitation and scan the QR code on the other device. Pairing starts automatically. Compare the six digits before confirming on both devices. If you already paired in File Transfer or Shared Clipboard, open the board from Home in the same tab.',
      'Use a mouse, finger or stylus. Pick a color and thickness, then draw freehand or drag to make a line, arrow, rectangle or ellipse. Both people can draw at once.',
      'Undo and Redo affect your own marks. The eraser works on either person’s drawing. Clear removes the whole board for both people after you confirm.',
      'Drawing pauses while reconnecting. After a disconnect, your drawing stays visible and read-only in this tab. Use Save PNG to keep a copy before you pair again, reload or close the tab.']
  },
  clipboard: {
    connected:true,
    path:'/shared-clipboard/',label:'Shared Clipboard',name:'Jeerovan Shared Clipboard',
    title:'Shared Clipboard | Copy Text & Links Between Devices | Jeerovan',
    summary:'Paste text or a link on one device and copy it on another.',
    description:'Share text and links between your phone and computer. Pair with a QR code, then type or paste in one browser to see the same text in the other.',
    online:'Cloudflare helps pair your devices. Shared text travels directly between the two browsers over an encrypted connection.',
    guide:['How to share a clipboard between devices',
      'Create an invitation on one device. On the other, scan the QR code to start pairing automatically, or enter the invitation code and select Join. Check the six digits on both screens before confirming.',
      'Paste or type plain text or a link in the box. Changes appear automatically on both devices. For images or documents, open File Transfer from Home in the same tab.',
      'Select Copy on the other device. If the browser blocks clipboard access, use the Copy command on the selected text. Only the text in the box is shared.',
      'Clear empties the box on both devices. Editing, Copy and Clear pause while reconnecting. After a disconnect, text stays visible and read-only until you pair again, reload or close this tab. Anything already copied to your device stays there.']
  },
  transfer: {
    connected:true,
    path:'/file-transfer/',label:'File Transfer',name:'Jeerovan File Transfer',
    title:'Free File Transfer Between Devices | Send Files Directly | Jeerovan',
    summary:'Pair two devices and send files directly with a QR code or link.',
    description:'Transfer files directly between phones and computers. Pair with a QR code, link or one-time code and send files without an account or cloud storage.',
    online:'Cloudflare helps the browsers connect. File names and contents travel directly between the paired devices.',
    guide:['How to transfer files between two devices',
      'Create an invitation on one device. On the other, scan the QR code or choose a QR image to start pairing automatically. If you open the link or type the code, select Join. Invitations expire after five minutes.',
      'Check that the six digits match on both screens before confirming. Only connect with someone you trust. Each device can learn the other’s IP address.',
      'Choose files on either device. The other person reviews the names and sizes before accepting. You can switch to Shared Clipboard in the same tab while files transfer.',
      'Keep both tabs open and screens awake. Save received files before closing or reloading. Select Disconnect on either device to end sharing for both tools.',
      'Cloudflare handles pairing and network discovery. Files travel directly over encrypted WebRTC. Networks that block direct connections require a different network or shared Wi-Fi.']
  },
  podcasts: {
    path:'/world-podcasts/',label:'World Podcasts',name:'Jeerovan World Podcasts',
    title:'World Podcasts | Discover Free Podcasts and Play RSS Feeds | Jeerovan',
    summary:'Find free shows around the world, follow feeds and resume episodes.',
    description:'Discover podcasts by country, topic and language. Open public RSS feeds, follow shows, filter episodes by length and resume listening in your browser.',
    online:'Search uses Apple Podcasts. Feeds and audio load from publishers. Followed shows and listening progress stay in this browser. Use only public feeds.',
    guide:['How to discover and listen to podcasts',
      'Browse our international selection by language and category, search the Apple Podcasts catalog in a country or paste a public HTTPS RSS feed. Country selects a storefront, not necessarily the recording location.',
      'Select a show and filter by episode title or length. Adjust playback speed or skip ahead. Continue listening remembers unfinished episodes in this browser.',
      'Follow a show to save its feed and a recent episode list. Export your subscriptions as an OPML file to keep a portable copy. Some publishers block browser access or limit playback by region.',
      'The directory and saved episode lists can still be opened when a provider is unavailable. Streaming requires an accessible audio source.']
  },
  sounds: {
    path:'/sound-library/',label:'Sound Library',name:'Jeerovan Sound Library',
    title:'Free Sound Library & Ambient Mixer | Sleep and Focus | Jeerovan',
    summary:'Mix rain, waves and nature sounds or find free audio effects.',
    description:'Layer rain, ocean waves and background sounds, set a sleep timer, search free sound effects and download your own ambient mix as a WAV file.',
    online:'Built-in sounds and your recordings stay on this device. Online sound searches go to Openverse and selected previews come from Freesound.',
    guide:['How to mix ambient sounds',
      'Select a preset or add sounds individually. Play the mix and adjust the volume of each loop. Choose a sleep timer to stop playback automatically.',
      'Add your own audio files or search for effects marked CC0 by Openverse. Listen to a preview and check the licence on the source page before reuse. Freesound previews may differ in quality from the original files.',
      'Choose a length to export a stereo WAV or send the mix to Audio Cutter or Video Maker. Save your built-in mix for your next visit. Built-in loops are generated in this browser without any external service.']
  },
  wildlife: {
    path:'/wildlife-explorer/',label:'Wildlife Explorer',name:'Jeerovan Wildlife Explorer',
    title:'Wildlife Explorer | Species Map and Recent Sightings | Jeerovan',
    summary:'Explore wildlife sightings, seasonal patterns and your own species checklist.',
    description:'Explore wildlife sightings on a map. Find birds, animals, plants and fungi by country or near you, compare months and keep a personal checklist.',
    online:'Live searches go to GBIF and iNaturalist. Near me sends an approximate area to GBIF only after you choose it. Your checklist stays in this browser.',
    guide:['How to explore wildlife sightings',
      'Select a country on the map, use Near me or choose Worldwide. Filter by group and month, look up a species or choose the last 90 days. Older records can appear when reports arrive late.',
      'Select a pin to find its photograph. Open Species profile to compare months and countries worldwide. The charts count reports and reflect observer activity, not population size. Map pins are rounded to whole degrees.',
      'Mark species you have seen and revisit them in My checklist. The field guide includes eight photographs stored here for times when the online services are unavailable.']
  },
  books: {
    path:'/free-audiobooks/',label:'Free Audiobooks',name:'Jeerovan Free Audiobooks',
    title:'Free Audiobooks Online | Listen to LibriVox Books | Jeerovan',
    summary:'Listen to classic books, bookmark chapters and pick up where you left off.',
    description:'Find free LibriVox audiobooks by author, language or genre. Listen by chapter, change speed, set a sleep timer or open audio files from your device.',
    online:'Catalog searches and online audio go to the Internet Archive. Local files, bookmarks and listening progress stay in this browser.',
    guide:['How to listen to free audiobooks',
      'Choose a featured book or search the LibriVox collection by title and author. Filter by language or genre and choose a chapter to start listening.',
      'Use the player to change speed, skip 15 seconds or stop at the end of a chapter. Leave a bookmark to return to a passage. Your library and progress are stored in this browser.',
      'Download a chapter to keep a file you control. Use Open audio files to play saved chapters together in filename order. You can also play your own recordings.',
      'Featured chapter lists and the reading of Ozymandias are hosted here. Other streams require the Internet Archive. LibriVox recordings are in the public domain in the United States. Check the copyright status in your country before downloading.']
  },
  food: {
    path:'/food-scanner/',label:'Food Scanner',name:'Jeerovan Food Scanner',
    title:'Food Scanner | Check Barcodes and Compare Nutrition | Jeerovan',
    summary:'Scan food labels, compare nutrition and see sugar per serving.',
    description:'Scan a food barcode or search by name. Compare calories, sugar, salt and protein per serving, check listed allergens and read nutrition labels from a photo.',
    online:'Product searches go to Open Food Facts. Barcode photos and nutrition label images stay on this device.',
    guide:['How to scan a food label and compare products',
      'Choose Scan barcode and hold the bars inside the camera view, upload a clear photo, or enter the number under the barcode. You can also search for a product by name. Results come from the community-maintained Open Food Facts database.',
      'Choose a serving amount to see the nutrients in one portion. The sugar illustration uses about four grams per teaspoon and includes naturally occurring sugars. Add products to compare the same amount side by side.',
      'For a missing product, use Read nutrition label. Crop the photo to one column of values if you can. Review the recognized amounts, units and reference weight against the package before using them. You can also enter values manually.',
      'Product records can be incomplete or out of date. Always check the package for ingredients, allergens and warnings. Missing values do not mean zero.']
  },
  radio: {
    path:'/online-radio/',label:'World Radio',name:'Jeerovan World Radio',
    title:'World Radio | Listen to Online Radio Stations | Jeerovan',
    summary:'Explore radio stations by country, language or genre and listen live.',
    description:'Listen to live radio stations from around the world. Explore a map, find stations by country, region, language or genre, save favourites and set a sleep timer.',
    online:'The station directory comes from Radio Browser. Playing a station connects your browser to its broadcaster.',
    guide:['How to listen to online radio',
      'Pick a country on the map or from the list. Narrow the results by region, language or genre, or search by station name. The directory also includes stations without map coordinates.',
      'Choose a station to listen or try a random station. Each broadcaster supplies its own stream. Some streams are offline, region-restricted or incompatible with your browser. If playback fails, the player can try other stations.',
      'Save favourite stations and see recently played stations in this browser. Use the sleep timer to stop playback automatically while the page is active. Leaving World Radio stops the player.']
  },
  metals: {
    path:'/gold-silver-prices/',label:'Gold & Silver Prices',name:'Jeerovan Gold and Silver Prices',
    title:'Gold and Silver Prices per Gram | Charts and Calculator | Jeerovan',
    summary:'Check metal prices, explore charts and compare a jewellery quote.',
    description:'Check gold and silver prices per gram, 10 grams or troy ounce. Compare 24K, 22K and 18K gold, view historical charts and check a jewellery quote.',
    online:'Daily reference rates from Frankfurter. Your jewellery quote stays on your device.',
    guide:['How to read gold and silver prices',
      'Choose a currency and weight. Gold purity scales the fine gold value by the selected karat divided by 24. Fine silver uses the full silver value. A troy ounce weighs 31.1034768 grams.',
      'Pick a metal and a date range. Tap the chart or use the date slider for an exact value. The change compares the first and last available days. Reference prices are daily estimates, not live retail quotes.',
      'Use the net weight of the metal without stones. Enter the full quote and the charges already included for work, tax and stones. The calculator subtracts these charges before comparing the remaining amount with the metal value. Local premiums may still apply.']
  },
  currency: {
    path:'/currency-converter/',label:'Currency Converter',name:'Jeerovan Currency Converter',
    title:'Currency Converter and Exchange Rate Charts | Jeerovan',
    summary:'Convert currencies and compare what arrives after transfer fees.',
    description:'Convert currencies at daily reference rates, explore historical exchange rate charts and compare two money transfer offers including fees.',
    online:'Rates come from Frankfurter. Transfer amounts and quotes stay on your device.',
    guide:['How to compare exchange rates and transfer fees',
      'Enter your total budget and choose the currencies. The converter shows the reference amount before fees. Swap currencies to check the reverse direction. Save favourite pairs for quick access in this browser.',
      'Replace the examples with two providers’ rates and fixed fees. Enter each fee in the sending currency. The calculator subtracts it from the same budget before applying the offered rate. Separate fees charged to the recipient are excluded.',
      'Open the historical chart to check the rate on a past date. Reference rates can differ from bank and card rates. When offline, check the date on any saved rate before relying on it.']
  },
  weather: {
    path:'/weather-forecast/',label:'Weather Forecast',name:'Jeerovan Weather Forecast and Outdoor Planner',
    title:'Hourly Weather Forecast and 7-Day Outdoor Planner | Jeerovan',
    summary:'Compare commute hours and find a two-hour window for outdoor plans.',
    description:'Check the hourly weather forecast for the next seven days. Compare rain chances, temperature and wind for your commute or find time for an outdoor activity.',
    online:'Search for a city to request local forecasts from Open-Meteo.',
    guide:['How to plan a trip using the hourly forecast',
      'Search by city or postal code and choose a place. Dates and departure times follow the local time there. Compare the hours you leave and return on the selected day.',
      'Choose a maximum chance of precipitation and wind speed. The planner looks for two consecutive hours between 06:00 and 21:00 that meet both limits. These suggestions do not account for severe weather warnings.',
      'The percentage describes the chance of more than 0.1 mm of precipitation that hour. The amount is a separate forecast. The browser can reuse seven days of hourly data for one hour or until local midnight.']
  },
  image: {
    heading:'Image Editor',
    guide:['How to edit a photo for an application',
      'For a document photographed at an angle, choose Perspective correction and align all four corners. Then set the required width and height in pixels and adjust the crop.',
      'Choose Remove background and select a portrait or object model. Approve the download once per model. Your photo stays in the browser. Use Refine edges to erase or restore details, then choose transparency, a color, a gradient, a photo or a blurred background.',
      'Apply the background, then use Fit and verify to download a PNG with transparency. Large photos are scaled to fit the 16-megapixel editor. For a group of photos, use Process several images and select Remove backgrounds.',
      'For a maximum file size, open File size limit and enter the limit shown on the form. Choose Fit and verify, then check the dimensions and size before downloading.'],
    path:'/image-editor/', label:'Image', name:'Jeerovan Image Editor',
    title:'Remove Backgrounds, Resize and Compress Images | Jeerovan',
    summary:'Remove backgrounds, crop, resize or compress photos.',
    description:'Remove backgrounds with on-device AI. Resize, crop, compress, correct perspective and add text to HEIC, JPEG, PNG and WebP photos in your browser.'
  },
  pdf: {
    heading:'PDF Tools',
    guide:['How to split, merge and export PDFs',
      'To merge files, open them together and check the page order. For digitally signed PDFs, choose Open unsigned copy to work on a separate file. To split a PDF, select a page and choose Split before page.',
      'Use Perspective correction to straighten a scan. Only the corrected page becomes an image. Review the groups and choose Verify PDFs under Prepare files, then Download PDF for each group.'],
    path:'/pdf-editor/', label:'PDF', name:'Jeerovan PDF Tools',
    title:'Split and Merge PDFs or Convert Photos to PDF | Jeerovan',
    summary:'Split or merge PDFs and turn photos into a PDF.',
    description:'Split or merge PDFs and turn photos into a PDF. Rotate pages, correct perspective on scans, remove pages and review the result before saving.'
  },
  collage: {
    guide:['How to make a photo collage',
      'Choose Add photos and arrange the pictures in a grid or move them individually. Adjust the crop, spacing and background before adding text.',
      'Choose the image format and select Preview output to check the result. To include the collage in a document, select Use in PDF.'],
    path:'/collage-maker/', label:'Collage Maker', name:'Jeerovan Collage Maker',
    title:'Free Photo Collage Maker with Text and Filters | Jeerovan',
    summary:'Arrange photos in a grid and add text.',
    description:'Arrange photos in a grid or drag them into place. Add text with gradients, shadows and backgrounds, then save your collage as JPEG, PNG or WebP.'
  },
  favicon: {
    heading:'Favicon Generator',
    guide:['How to install your favicon',
      'Start with a square logo at least 512 pixels wide. Check the small browser tab preview and the icon for the Home Screen before downloading the ZIP.',
      'Extract the icons into your site, copy the link tags from the included instructions into the page head and adjust the paths if your site runs in a subfolder.'],
    path:'/favicon-generator/', label:'Favicon', name:'Jeerovan Favicon Generator',
    title:'Free Favicon Generator for Browsers, iOS and Android | Jeerovan',
    summary:'Turn a logo or photo into a set of site icons.',
    description:'Create favicons for browser tabs, Safari, iPhone and Android from one image. Download a ZIP with the icons, web manifest and installation instructions.'
  },
  qr: {
    heading:'QR Code Scanner',
    guide:['How to scan a QR code',
      'Select Scan and allow camera access. Keep the whole code in view. The scanner reads it automatically and turns off the camera. Camera access requires HTTPS or localhost.',
      'For a code on the same phone, save a screenshot with the entire code and its white border. Select Choose image to read it from your gallery. On a computer, you can also paste the screenshot.',
      'Check the destination before opening a link.'],
    path:'/qr-code-scanner/', label:'QR Scanner', name:'Jeerovan QR Scanner',
    title:'Scan a QR Code with Your Camera or from an Image | Jeerovan',
    summary:'Scan a QR code with your camera or from an image.',
    description:'Use your camera or choose an image to read a QR code. Check the link, copy the text or restyle the code without uploading your image.'
  },
  generator: {
    heading:'QR Code Generator',
    guide:['How to create and print QR codes',
      'Choose a link, Wi-Fi network, contact card or another content type. Add a logo or a grayscale photo and check the encoded text. A photo decorates the code. Scanning returns the content you entered.',
      'For labels, select Batch list or CSV and use one link per line. Download a ZIP or prepare an A4 PDF. Test a printed copy with a phone at the intended size.'],
    path:'/qr-code-generator/', label:'QR Generator', name:'Jeerovan QR Generator',
    title:'QR Code Generator for Wi-Fi, Contacts and Logos | Jeerovan',
    summary:'Design QR codes with logos and photos, or print labels in bulk.',
    description:'Create or restyle QR codes for links, Wi-Fi, contacts and more. Add a logo or photo, then save a PNG, SVG or printable PDF.'
  },
  words: {
    heading:'Word and Character Counter',
    guide:['How to check a word or character limit',
      'Paste a draft or open a TXT file, image or PDF. Choose the printed language before importing a scan. OCR reads images and PDF pages without selectable text. Check the recognized words before relying on the count.',
      'Enter a character limit. Spaces and line breaks count by default. Choose Exclude spaces if the form ignores whitespace. The remaining count updates as you edit.'],
    path:'/word-counter/', label:'Word Counter', name:'Jeerovan Word and Character Counter',
    title:'Word and Character Counter with Reading Time | Jeerovan',
    summary:'Count words and characters, check limits and clean up text.',
    description:'Count words and characters in text, images and PDFs. Read scanned pages with OCR, check character limits and estimate reading and speaking time.'
  },
  colors: {
    heading:'Color Picker',
    guide:['How to get a color palette from a photo',
      'Choose an image, paste a screenshot or take a photo. Drag to magnify a pixel. Use the arrow keys to move one pixel at a time. Transparent pixels are shown over white.',
      'Select a swatch to copy its values, or save colors from several images to build a palette. Your current colors are available in the Image, Collage and QR editors in this tab.'],
    path:'/color-picker/', label:'Color Picker', name:'Jeerovan Color Picker and Palette Generator',
    title:'Image Color Picker and Palette Generator | Jeerovan',
    summary:'Pick colors from photos, build palettes and check contrast.',
    description:'Pick a color from an image or screenshot, copy HEX, RGB, HSL and CMYK values, check contrast and download a palette as PNG, SVG, CSS or JSON.'
  },
  gif: {
    heading:'GIF Maker',
    guide:['How to make a GIF with timed layers',
      'Start with a template, open a GIF or choose photos or video. Add a message, image or shape and drag it into place. For a single photo, set an animation length in seconds.',
      'Drag the ends of a timeline bar or enter the first and last frames. Frame numbers follow the final playback order. Preview the motion, then choose Create GIF. Save a project to edit it again later.'],
    path:'/gif-maker/', label:'GIF Maker', name:'Jeerovan GIF Maker',
    title:'GIF Maker from Images or Video | Jeerovan',
    summary:'Animate photos or turn a video clip into a GIF.',
    description:'Make or edit GIFs from photos, video or animated templates. Add timed text, images and effects, then preview and download your GIF in the browser.'
  },
  signature: {
    heading:'Signature Maker',
    guide:['How to make a transparent signature',
      'Draw with a mouse, finger or pen, or type your name and choose a handwriting style. For a photo, use dark ink on plain paper, crop around the signature and adjust the paper removal slider.',
      'Choose transparent PNG for documents or white JPEG for forms. Drawn signatures can also be saved as scalable SVG files. Use Resize in Image for exact dimensions and file size limits. This tool creates a signature image and does not digitally sign a document.'],
    path:'/signature-maker/', label:'Signature Maker', name:'Jeerovan Signature Maker',
    title:'Free Signature Maker | Draw or Type Your Signature | Jeerovan',
    summary:'Draw, type or clean up a signature from a photo.',
    description:'Draw, type or import a signature from a photo. Download a transparent PNG or a white JPEG. Your signature stays on your device.'
  },
  invoice: {
    heading:'Invoice & Estimate Maker',
    guide:['How to make an invoice or estimate',
      'Choose the document type, enter your business and customer details, then add a quantity and unit price for each item. Choose the currency before entering prices. Changing currency does not convert amounts.',
      'Check the tax, discounts and payment details in Preview. Download a PDF to share, or choose Save file to keep an editable copy. Library saves records only in this browser. Use Back up before clearing site data.'],
    path:'/invoice-generator/',label:'Invoice & Estimate Maker',name:'Jeerovan Invoice and Estimate Maker',
    title:'Free Invoice Generator, Estimates and Receipts | Jeerovan',
    summary:'Create invoices, quotes and payment receipts as PDFs.',
    description:'Make an invoice, estimate or receipt with your logo, taxes and payment details. Preview and download a PDF without uploading your data.'
  },
  meme: {
    heading:'Meme Generator',
    guide:['How to make a meme without a watermark',
      'Choose a layout or paste a screenshot. Replace the words in the caption boxes, drag them on the picture and adjust the crop for each panel. Use a blank template to start without examples.',
      'Download an image to share the visible result. Save a project to edit the layers again. Projects can include original images, even under a cover or blur. For animation choose GIF or a supported video format.'],
    path:'/meme-generator/',label:'Meme Generator',name:'Jeerovan Meme Generator',
    title:'Free Meme Generator | No Watermark or Sign-up | Jeerovan',
    summary:'Caption pictures, combine panels and make animated memes.',
    description:'Pick a template, paste a screenshot or use your own photo. Make a meme in your browser without uploads or a watermark.'
  },
  barcode: {
    heading:'Barcode Generator & Label Printer',
    guide:['How to print barcode labels from a spreadsheet',
      'Paste rows or open a CSV. Match the barcode, product, variant, price, SKU and copies columns. Use Code 128 for internal stock numbers. For retail, enter your assigned EAN or UPC. A check digit verifies the number’s structure but cannot establish ownership or issue a new number.',
      'Choose A4, Letter or thermal labels and check the longest name in the preview. Print the calibration PDF at actual size, adjust the offsets and try scanning a printed label before printing the batch.'],
    path:'/barcode-generator/',label:'Barcode Generator & Label Printer',name:'Jeerovan Barcode Generator',
    title:'Free Barcode Generator & Label Printer | CSV to PDF | Jeerovan',
    summary:'Turn product codes or a spreadsheet into printable labels.',
    description:'Make Code 128, EAN and UPC labels from a single value or a CSV. Download PDF, PNG or SVG files. Your data stays in this tab.'
  },
  audio: {
    heading:'Audio Cutter & Splitter',
    guide:['How to trim a recording or save several clips',
      'Choose a recording, then drag over the waveform or type the start and end times. Play the selection to check it. Download just that section or remove it to join the audio on either side.',
      'Add tracks to layer music and speech. Select each track to trim it, set its start time and adjust the volume. Play the mix and download the unmuted tracks together as WAV or MP3. You can also split the selected track and save its clips in a ZIP.'],
    path:'/audio-cutter/',label:'Audio Cutter & Splitter',name:'Jeerovan Audio Cutter',
    title:'Free Audio Cutter & Splitter | Trim MP3 and WAV | Jeerovan',
    summary:'Trim recordings, mix tracks or save separate audio clips.',
    description:'Trim, split and mix audio tracks in your browser. Preview the mix and download WAV or MP3 files without uploading your recordings.'
  },
  recorder: {
    path:'/voice-recorder/',label:'Voice Recorder',name:'Jeerovan Voice Recorder',
    title:'Online Voice Recorder | Record and Save MP3 or WAV | Jeerovan',
    summary:'Record voice notes, mark moments and save MP3 or WAV.',
    description:'Record from your microphone, pause and add bookmarks. Reduce noise, shorten silent pauses and save MP3 or WAV on your device.',
    guide:['How to record and save your voice',
      'Select a microphone or use the system default. Press Record and allow microphone access. Keep this tab open and the screen awake. Pause to skip a break and add bookmarks to find important moments.',
      'Press Stop to listen. Tap a bookmark to jump to it. Try noise reduction or shorten long pauses, then save MP3 for a smaller file or WAV for editing. You can also open the audio in Audio Cutter or Transcription.',
      'Originals and bookmarks are saved in this browser when storage is available. If interrupted, reopen a recording from the list to recover saved audio. Download important recordings before clearing browser data.']
  },
  resume: {
    heading:'Résumé Builder',
    guide:['How to make a résumé for a job application',
      'Start blank or choose one of seven examples. In Content, apply a section order, add your work dates and choose whether to include a photo. Duplicate a version to tailor it for another role.',
      'Use Design to adjust the layout. In Review, check your experience, compare keywords with a job posting and test the PDF text order. Download a PDF, editable Word document or text file for applications. Save the project separately to keep all versions, photos and hidden entries.'],
    path:'/resume-builder/',label:'Résumé Builder',name:'Jeerovan Résumé Builder',
    title:'Free Resume Builder | Download PDF, DOCX or TXT | Jeerovan',
    summary:'Create a résumé and download it as PDF, Word or text.',
    description:'Build a résumé with single-column templates and a live preview. Download a free PDF or editable Word file without signing up or uploading your details.'
  },
  video: {
    heading:'Video Maker & Editor',
    guide:['How to turn photos and clips into a short video',
      'Choose Make a reel for a montage or Edit a video for a full clip. Add music and lock the shots you want to keep. In Text, type captions, import subtitles or download the optional speech model to transcribe on your device. Review the draft before sharing.',
      'Choose a shape and preview safe zones. For an upload limit, select Limit MP4 size and enter the maximum MB. The editor may reduce resolution and checks the finished file before downloading. Use a browser with WebCodecs over HTTPS or localhost and keep the tab open while exporting.'],
    path:'/video-maker/',label:'Video Maker & Editor',name:'Jeerovan Video Maker and Editor',
    title:'Free Video Maker & Editor | Make Reels & Trim MP4 | Jeerovan',
    summary:'Make reels from photos and clips, trim video or add music.',
    description:'Turn photos and clips into reels with music and automatic captions. Trim, merge or compress video to a file size limit without uploads or watermarks.'
  },
  compare: {
    heading:'Text Compare & Diff Checker',
    guide:['How to compare and merge two versions',
      'Paste a version on each side or open two files together. Choose the printed language before opening images or scanned PDFs. Check OCR results for errors and unexpected line breaks. Use the filters to ignore whitespace, blank lines, line endings or case.',
      'Select a highlight or use the arrows to move between changes. Accept uses the revision and Reject keeps the original. Copy to original or revised edits that source directly. Download the merged text, a full comparison or just the changed lines.'],
    path:'/text-compare/',label:'Text Compare',name:'Jeerovan Text Compare and Diff Checker',
    title:'Text Compare & Diff Checker | Compare and Merge Text | Jeerovan',
    summary:'Compare text or PDFs and merge the changes you choose.',
    description:'Compare pasted text, text files, images and scanned PDFs with OCR. Review differences by word, character or line and merge edits on your device.'
  },
  ocr: {
    heading:'OCR',
    guide:['How to extract text from photos and scanned PDFs',
      'Choose up to 25 pages of printed text. Check the crop and rotation. Under Printed language, search by name or code. Turn on Multiple languages for a mixed document, select the main language first, then choose Apply. Only selected models load when OCR runs.',
      'PDF pages with selectable text open directly. Use Reread this page to scan them again. Check the highlighted words, names and numbers. Download the corrected text or make a new searchable PDF. The visible page stays an image, so editing the text does not redact the original.'],
    path:'/ocr-text-extractor/',label:'OCR',name:'OCR',
    title:'OCR',
    summary:'Extract and edit printed text in over 100 languages.',
    description:'Extract text from images and scanned PDFs in over 100 languages with on-device OCR. Review uncertain words and download a searchable PDF.'
  },
  translator: {
    path:'/voice-and-text-translator/',label:'Translator',name:'Voice and Text Translator',connected:true,
    title:'Voice and Text Translator in 61 Languages | Jeerovan',
    summary:'Translate between 61 languages on one device or across a pair of devices.',
    description:'Translate text in 61 languages. Speak and listen in supported languages on one phone or pair two devices so each person can use their own language.',
    online:'Translation runs on your device. Optional pairing uses Cloudflare to connect you. The two devices exchange language choices and translated text directly.',
    guide:['How to translate a conversation on one or two devices',
      'For two devices, open Translator in both paired tabs. To start a new connection, select Pair devices and share the invitation privately. Compare the six digits on both screens before connecting.',
      'Each person chooses their own language. Type and select Translate and send, or use the microphone to translate and send after speaking. Only the translated text goes to your partner. If both languages match, your words go through unchanged.',
      'Use the speaker on a reply to hear it or enable Speak replies for automatic playback. Your drafts and microphone audio stay on your device. Select Use one device to pause sharing without disconnecting.',
      'Select a language for each person. Selecting the other person’s language swaps the panels. Use Face to face to turn the upper half toward the other person.',
      'Tap a microphone, speak one short phrase and pause. Tap Stop to finish early. You can also type or correct the words and tap the arrow to translate. Use review mode to check names and numbers before translating.',
      'Tap a speaker to hear that side. In Settings, preview a voice for each language. One Mithi download includes ten voices for Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Other languages offer Piper, basic or installed voices where available.',
      'All 61 languages support text. Microphone and playback options vary by language and device. Downloaded models translate through English when neither language is English. Check important translations, especially for experimental Assamese, Odia and Punjabi models.',
      'Change playback speed or remove saved language files in Settings. Downloads need a connection and may need to be repeated if the browser clears its storage.']
  },
  live: {
    path:'/live-speech-translator/',label:'Live Speech Translator',name:'Live Speech Translator',
    title:'Live Speech Translator | Auto-Detect Spoken Languages | Jeerovan',
    summary:'Detect the spoken language, translate after each pause and listen on demand.',
    description:'Translate microphone speech into 61 languages in your browser. Detect the spoken language automatically, see the original words and play translations aloud.',
    online:'Audio and translations stay on your device. The first use of a language or voice may require a model download.',
    guide:['How to translate live speech',
      'Choose the language you want to read. Leave Spoken language on Detect automatically, or select a language if you know what the speaker will use.',
      'Select Start listening, approve any needed model downloads and allow microphone access. Speak a few words at a time. A short pause ends each phrase. Translation speed depends on your device.',
      'Check the detected language and original words. Very short phrases, background noise and similar languages can cause mistakes. Stop listening, select the correct language and retry the last phrase if necessary.',
      'Select Speak to hear a translation. The microphone pauses during playback. Voice and recognition support varies by language. Select Stop listening to finish the current phrase.',
      'Only the latest phrase is kept as audio for retry. Clear the results or leave this tool to discard it and the conversation. No account or second device is required.']
  },
  transcription: {
    path:'/audio-video-transcription/',label:'Transcription',name:'Jeerovan Audio and Video Transcription',
    title:'Audio and Video to Text | Free Transcription | Jeerovan',
    summary:'Turn audio and video into editable text with timestamps.',
    description:'Transcribe audio and video on your device. Review speech by timestamp, label speakers and download text or SRT and WebVTT subtitles.',
    guide:['How to transcribe a recording',
      'Choose an audio or video file, or record with your microphone. Select the spoken language if you know it. Automatic detection works best with clear speech in one language.',
      'Approve the Whisper Tiny download on first use. Your browser can reuse the model from Video Maker and Translator. Recordings and transcripts stay on your device.',
      'Select a timestamp to listen, then correct the words and add speaker names if needed. Speech recognition can mishear names, accents and overlapping voices.',
      'Copy the transcript or download it before reloading this tab. Use TXT for notes and SRT or WebVTT for captions. Empty entries are skipped.']
  },
  subtitles: {
    path:'/subtitle-editor/',label:'Subtitle Editor & Translator',name:'Jeerovan Subtitle Editor and Translator',
    title:'Subtitle Editor and Translator for SRT and WebVTT | Jeerovan',
    summary:'Sync captions, translate subtitles and export both languages.',
    description:'Edit SRT and WebVTT subtitles, adjust timing against audio or video and translate captions on your device. Download one language or both.',
    guide:['How to edit and translate subtitles',
      'Open a UTF-8 SRT or WebVTT file or start with a blank subtitle. To generate captions, open Transcription, transcribe your recording and choose Edit subtitles. Text and timing are imported without styling or positioning.',
      'Attach local audio or video to check timing. Use Set to mark a start or end at the playback position. Split uses the text cursor and the playback position inside the subtitle, or the midpoint. Shift all timings to fix a constant delay.',
      'Choose the original language and the language you want. Approve any missing model downloads. Translation uses the same local files as Translator. Review the results, especially when translating through English.',
      'Choose the original, translation or both languages for preview and download. Save your work before reloading. SRT and WebVTT include timestamps. TXT contains only text.']
  },
  tts: {
    path:'/text-to-speech/',label:'Text-to-Speech Studio',name:'Jeerovan Text-to-Speech Studio',
    title:'Text to Speech Online – MP3 and WAV Voice Generator | Jeerovan',
    summary:'Turn a script into a voiceover with different voices and pauses.',
    description:'Turn text into speech on your device. Mix languages and voices, adjust speed and pauses, then download your narration as MP3 or WAV.',
    guide:['How to turn text into speech',
      'Type or paste your script, open a UTF-8 TXT file, or import the words from SRT or WebVTT subtitles. Subtitle timing is discarded. For images and PDFs, extract the text in Word Counter and choose Text to speech.',
      'Pick a language that matches your text and preview the voice. Approve any missing voice files. These downloads are shared with Translator and can be removed in its settings. Some languages only offer a basic robotic voice.',
      'Add a part for each change of voice, speed or language. Set the pause between parts. Save the script to keep the text and settings for another session.',
      'Choose Generate speech and listen to the result. Download MP3, WAV, timed SRT captions or separate MP3 parts. Open the narration in Audio Cutter to trim it or mix in music.']
  },
  dubbing: {
    path:'/video-translator-and-dubbing/',label:'Video Translator & Dubbing Studio',name:'Jeerovan Video Translator and Dubbing Studio',
    title:'Video Translator and Dubbing Studio with Subtitles | Jeerovan',
    summary:'Translate a video and give each speaker a voice in another language.',
    description:'Dub videos up to 90 minutes long on your device. Edit translated dialogue, choose voices and download the video, audio or bilingual subtitles.',
    guide:['How to translate and dub a video',
      'Choose a video up to 90 minutes long. H.264 MP4 is recommended. Choose the spoken language and the language you want to hear. Create dub runs all steps, asking before missing models download. Your video stays on this device.',
      'For more control, transcribe first or import SRT or WebVTT in the original language. Translate missing lines, correct the wording and adjust times. Use separate voices for different speakers. Shorten fast lines and preview them again.',
      'The default mix replaces the entire soundtrack. Raise the original volume for a blend or try Reduce original speech to keep more of the background. This experimental option shares models with Vocal Remover. Pause during processing and keep the tab open to reuse generated voices. Save the script to reopen the text and settings with the same video later.',
      'Preview the finished dub and download the video, audio or subtitles. Compatible video tracks are copied without re-encoding. Captions are separate files. Long exports need enough free space for a copy of the video.']
  },
  separator: {
    path:'/vocal-remover-and-audio-splitter/',label:'Vocal Remover & Audio Separator',name:'Jeerovan Vocal Remover and Audio Separator',
    title:'Vocal Remover and AI Stem Splitter for Music and Video | Jeerovan',
    summary:'Make a karaoke track or isolate vocals, drums, bass and other instruments.',
    description:'Remove vocals from a song or video on your device. Split music into two or four tracks, adjust their levels and save WAV or MP3 files.',
    guide:['How to remove vocals or split a song',
      'Choose an audio or video file. Select Vocals and instrumental for karaoke, or choose four tracks to separate vocals, drums, bass and other instruments.',
      'Choose a section with the words and instruments you want to test. Preview ten seconds first. Approve the one-time Spleeter download. The models run in this browser and your recording stays on your device.',
      'Listen to the instrumental on its own or mute vocals in the mix. Compare the result with the original. Reverb, backing singers and overlapping instruments can leave traces. Lead and backing vocals share a track.',
      'If flute or other music remains in the vocals, open Clean up vocals. Listen to suggested passages or set your own times. Move instrument-only sections to Instrumental or Other instruments. Moving a section also moves any singing in it. Undo restores it.',
      'Separate the full selection. Download individual tracks, a ZIP or your mix. Open the tracks in Audio Cutter for timing and fades. For long recordings, try a shorter range or choose MP3 to reduce memory use.']
  },
  noise: {
    path:'/audio-noise-remover/',
    label:'Noise Remover & Voice Enhancer',
    name:'Jeerovan Audio Noise Remover and Voice Enhancer',
    title:'Remove Background Noise from Audio and Video | Jeerovan',
    summary:'Clean up speech, balance volume and shorten pauses in recordings.',
    description:'Reduce background noise in audio, video or microphone recordings. Compare speech before and after, adjust levels and save the result on your device.',
    guide:['How to reduce noise in a recording',
      'Choose a file or record with your microphone. Check the model size before downloading RNNoise. Your media stays in this browser.',
      'Adjust the strength and choose Enhance voice. Compare the same words in Original and Enhanced. Lower the strength if speech sounds unnatural. Room tail reduction softens quiet reverberation and cannot undo strong echoes or separate overlapping speakers.',
      'Shorten long pauses for audio exports. Keep the full timing to save a compatible MP4 or WebM or to open it in Dubbing Studio. Audio is optimized for a single voice and exported in mono.']
  },
  upscale: {
    path:'/ai-image-upscaler/',
    label:'Image Upscaler & Photo Enhancer',
    name:'Jeerovan AI Image Upscaler and Photo Enhancer',
    title:'AI Image Upscaler and Photo Enhancer · 2× and 4× | Jeerovan',
    summary:'Enlarge images, restore detail and compare the result at actual size.',
    description:'Upscale images up to 4× or enhance a photo at its original size. Compare details, adjust the effect and save PNG, JPEG or WebP locally in your browser.',
    guide:['How to enlarge an image with AI',
      'Open a photo and choose 2× or 4× enlargement, or enhance without resizing. The exact output dimensions are shown before processing. Very large photos are fitted to the 16 megapixel canvas limit.',
      'Approve the Real-ESRGAN model download. Processing runs in overlapping tiles on your device. Large images may take several minutes.',
      'Drag the comparison slider and inspect at actual size. AI can invent texture and distort text or faces. Reduce the detail strength for a more natural result. Save a PNG or WebP to retain transparency.']
  },
  remover: {
    path:'/ai-object-remover/',
    label:'Object Remover',
    name:'Jeerovan AI Object Remover',
    title:'AI Object Remover for Photos in Your Browser | Jeerovan',
    summary:'Paint over unwanted objects and fill the area with nearby scenery.',
    description:'Remove distractions from photos with a brush or rectangle. Preview the AI fill, undo changes and export the image in your browser without uploading it.',
    guide:['How to remove an object from a photo',
      'Paint over the entire object, including its shadow. Zoom in and use Erase to protect nearby details. Choose Pan to move around the photo.',
      'Choose Remove object and approve the LaMa model download. The model uses the surrounding scene to estimate a fill. Processing runs locally and can take a moment.',
      'Compare the result with the original. Undo and adjust the selection if needed. Remove distant objects in separate passes to give each one more detail. Save as PNG for a lossless export.']
  },
  fill: {
    path:'/fill-and-sign-pdf/',
    label:'PDF Fill & Sign',name:'Jeerovan PDF Fill and Sign',
    title:'Fill and Sign PDF Forms Online for Free | Jeerovan',
    summary:'Complete forms, add text and sign documents on your device.',
    description:'Fill PDF forms, add dates and checkmarks, and draw, type or import your signature. Save a copy of your PDF without uploading your document.',
    guide:['How to fill and sign a PDF',
      'Choose an unsigned PDF. Fill the highlighted fields or add text to a blank area of a scanned form. Drag a mark to move it and use its corner to resize.',
      'Sign with your finger, type your name or choose a signature image. Use Repeat to place the same mark on other pages. This adds a visible signature without a digital certificate.',
      'Save with editable fields or flatten them for sharing. A local draft includes the original file and any signatures. Delete it when you finish on a shared device.']
  },
  scanner: {
    path:'/document-scanner/',
    label:'Smart Document Scanner',name:'Jeerovan Smart Document Scanner',
    title:'Scan Documents and ID Cards to PDF Online | Jeerovan',
    summary:'Scan paper with your camera, straighten pages and save a searchable PDF.',
    description:'Scan documents and ID cards from your camera or photos. Adjust corners, remove shadows, reorder pages and make a searchable PDF in your browser.',
    guide:['How to scan documents to PDF',
      'Photograph each page against a contrasting surface, with all four corners visible. Choose photos or use the camera. Review the detected edges and adjust corners if needed.',
      'Rotate and reorder pages. Use Clean paper for shadowed text or Original color to keep stamps and photos. For an ID card, add the front and back and choose the two-sided layout.',
      'Choose searchable text to recognize the printed language. Enter an optional file size limit, then download and check the result. Keep the original photos for your records.']
  },
  pdfword: {
    path:'/pdf-to-word/',
    label:'PDF to Word',name:'Jeerovan PDF to Word Converter',
    title:'Convert PDF to Editable Word Documents with OCR | Jeerovan',
    summary:'Turn PDFs and scans into editable Word documents with OCR.',
    description:'Convert selected pages of a PDF to editable DOCX. Extract text, recognize scanned pages, review tables and correct the result locally before downloading.',
    guide:['How to convert a PDF to Word',
      'Choose a PDF and enter the page numbers or ranges you need. Convert up to 25 pages at a time. Choose the language of any printed scans.',
      'Review the extracted paragraphs alongside the original. Edit the wording and headings, check table cells and remove unwanted pictures. Use OCR for pages with missing text.',
      'Download an editable DOCX. Word will reflow the content. Complex columns, graphics, handwriting and merged table cells may need manual corrections.']
  },
  csv: {
    path:'/csv-editor/',
    label:'CSV Editor & Table Converter',name:'Jeerovan CSV Editor and Table Converter',
    title:'Online CSV Editor | Paste HTML Tables & Export Excel, PDF or SQLite | Jeerovan',
    summary:'Paste web tables, clean rows and convert to Excel, PDF or SQLite.',
    description:'Paste a web table or edit CSV and TSV files. Extract tables from PDFs and screenshots, sort and clean rows, then export CSV, Excel, PDF or SQLite locally.',
    guide:['How to copy a table into a spreadsheet',
      'Select a table on a web page, copy it and paste it into the box. Merged values fill their rows. For PDF pages and screenshots, choose the printed language and check recognized cells.',
      'Check the column headings, edit cells and choose a column to filter, sort or remove duplicates. Clear the filter to see every row. Undo reverses changes.',
      'Download the visible rows as CSV, Excel, PDF or a SQLite database. Excel and SQLite keep text, including leading zeros, by default. Check the number of rows before saving.']
  },
  markdown: {
    path:'/markdown-editor/',label:'Markdown Editor',name:'Jeerovan Markdown Editor',
    title:'Markdown Editor with Live Preview, HTML and PDF Export | Jeerovan',
    summary:'Write Markdown, preview formatting and save as MD, HTML or PDF.',
    description:'Edit Markdown with a live preview, formatting shortcuts, tables, checklists and code blocks. Open an MD file, download HTML or print to PDF in your browser.',
    guide:['How to edit a Markdown document',
      'Type or paste your Markdown, open a text file or try the sample. Choose Split to see both panes, Write to focus on the source or Preview to read the result.',
      'Select text to format it. Use Ctrl or Command with B for bold, I for italics or K for a link. Raw HTML is shown as text. Remote images appear as descriptions to keep the document local.',
      'Download MD to edit later, save a formatted HTML page or choose Print / PDF and select Save as PDF in the print dialog. Save your work before reloading.']
  },
  mermaid: {
    path:'/mermaid-diagram-editor/',label:'Mermaid Diagram Editor',name:'Jeerovan Mermaid Diagram Editor',
    title:'Mermaid Diagram Editor | Drag and Drop Flowcharts Online | Jeerovan',
    summary:'Read Mermaid code, build flowcharts and export diagrams as SVG or PNG.',
    description:'Preview Mermaid diagrams from text or files. Drag and connect flowchart shapes, edit the source and export your diagram as Mermaid, SVG or PNG.',
    guide:['How to build a diagram with Mermaid',
      'Open a Mermaid file, paste code or choose an example. Use Preview for Mermaid’s automatic layout, including sequence, class and other diagram types.',
      'Use the board for simple flowcharts. Drag a shape onto the board or tap it to add it. Select a shape to rename it, move it or connect it to another. Select an arrow to edit its label.',
      'The board preserves positions in Mermaid comments. Other readers use their own layouts. Advanced syntax stays in the source editor to avoid changing your code.',
      'Download the source to keep editing. SVG and PNG save the current diagram view. External images, scripts and interactive links are disabled.']
  },
  charts: {
    path:'/chart-maker/',label:'Chart Maker',name:'Jeerovan Chart Maker',
    title:'Free Chart Maker | Visualize CSV, Excel Tables and JSON | Jeerovan',
    summary:'Turn tables into interactive charts and download SVG or PNG images.',
    description:'Create bar, line, area, pie, doughnut and scatter charts from CSV, TSV, JSON or pasted spreadsheet data. Compare series and export PNG or SVG locally.',
    guide:['How to visualize a table',
      'Paste a table with column headings from a spreadsheet or website, or open a CSV, TSV or JSON file. JSON can be a list of objects or a table of rows.',
      'Choose a column for the horizontal axis or categories and one or more numeric series. Choose a chart type, add a title and change the colors.',
      'Group repeated categories to compare sums or averages. Check missing values and the data table before saving. Scatter plots need numbers on both axes.',
      'Download an SVG for scaling, a PNG for a presentation or a CSV of the plotted values.']
  },
  compress: {
    path:'/pdf-compressor/',
    label:'PDF Compressor',name:'Jeerovan PDF Compressor',
    title:'Compress PDF to 200 KB, 500 KB or a Custom Size | Jeerovan',
    summary:'Reduce PDF size for uploads while keeping selectable text and links.',
    description:'Compress one PDF or a batch to a file size limit on your device. Compare quality, preserve selectable text and links, then save each PDF or a ZIP.',
    guide:['How to reduce PDF file size',
      'Choose one or more unsigned PDFs. Set the maximum size per file or leave it empty. Balanced reduces embedded photos. Lossless keeps all original image pixels.',
      'Compare both versions with the slider. Check small text in scans. Files containing mainly text or already compressed images may shrink very little.',
      'Download a PDF or a ZIP of successful results. Check any files above the requested limit before uploading. Keep the originals.']
  },
  wordpdf: {
    path:'/word-to-pdf/',
    label:'Word to PDF',name:'Jeerovan Word to PDF Converter',
    title:'Convert Word to PDF Online | DOCX to PDF | Jeerovan',
    summary:'Preview Word documents, adjust page layout and save PDFs on this device.',
    description:'Convert DOCX documents to PDF in your browser. Review pages, adjust margins and paper size, add page numbers and download individual files or a ZIP.',
    guide:['How to convert a Word file to PDF',
      'Choose a DOCX file or several documents. Legacy DOC files have limited formatting support. For more reliable results use DOCX.',
      'Keep the original paper size or choose A4 or Letter. Adjust the orientation and margins if required, then choose Convert to PDF.',
      'Check each preview before downloading. Substituted fonts can change page breaks. Complex drawings, fields and specialized scripts may look different.']
  }
}

export const tools = Object.keys(pages).filter(key => key !== 'home')

export const homeLinks = `<a class="brand" href="/">Jeerovan</a>
    <nav class="row" aria-label="External links">
      <a href="https://jeero.one" target="_blank" rel="noopener">jeero.one ↗</a>
      <a href="https://github.com/jeerovan" target="_blank" rel="noopener">GitHub ↗</a>
    </nav>`

export function pageHeading(key) {
  const page = pages[key]
  const back = key === 'home' ? '' :
    '<nav aria-label="Utilities"><a class="back" href="/" aria-label="Back to home">←</a></nav>'
  return `${back}<h1>${page.heading || page.label}</h1>`
}

export function guideContent(key) {
  const guide = pages[key].guide
  if (!guide) return ''
  const [question,...steps] = guide
  return `<details><summary>${question}</summary>${steps.map(step=>`<p>${step}</p>`).join('')}</details>`
}

export function metadata(key) {
  const {title,description,name,path} = pages[key]
  const url = new URL(path,site).href
  const image = new URL('assets/previews/'+key+'.png',site).href
  const social = {
    'og:type':'website', 'og:site_name':pages.home.name, 'og:title':title,
    'og:description':description, 'og:url':url, 'og:image':image,
    'og:image:width':'1200', 'og:image:height':'630', 'og:image:alt':name
  }
  const data = {
    '@context':'https://schema.org',
    '@type':key === 'home' ? 'WebSite' : 'WebApplication',
    name, url, description, image, inLanguage:'en'
  }
  if (key !== 'home') Object.assign(data,{
    applicationCategory:'UtilitiesApplication',
    operatingSystem:'Any',
    browserRequirements:'Requires JavaScript',
    isAccessibleForFree:true,
    offers:{'@type':'Offer',price:0},
    isPartOf:{'@type':'WebSite',name:pages.home.name,url:site}
  })
  return {title,description,url,data,social}
}

export const icons = {
  call: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="5" y="11" width="61" height="46" rx="9" fill="var(--surface)"/>
    <path d="M66 27l16-9v32l-16-9Z" fill="#ebca83"/>
    <circle cx="35" cy="28" r="8"/>
    <path d="M20 49c2-14 28-14 30 0Z"/>
    <circle cx="61" cy="57" r="17" fill="#ebca83"/>
    <path d="M52 52q11-8 18 7l-4 3-4-4 1-2-5-2-1 3-5-1Z" fill="var(--surface)" transform="rotate(-20 61 57)"/>
  </svg>`,
  camera: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="5" y="11" width="64" height="46" rx="6" fill="var(--surface)"/>
    <path d="M33 57v10M21 67h24M6 48h43"/>
    <path d="M16 24h6l3-4h10l3 4h5v18H16Z"/>
    <circle cx="30" cy="32" r="6" fill="#ebca83"/>
    <rect x="53" y="23" width="29" height="51" rx="6"/>
    <circle cx="68" cy="45" r="8" fill="var(--surface)"/>
    <circle cx="68" cy="45" r="4" fill="#ebca83"/>
    <path d="M65 29h6m-6 39h6"/>
  </svg>`,
  screen: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="5" y="11" width="68" height="46" rx="5" fill="var(--surface)"/>
    <path d="M6 47h66M30 57l-3 10h24l-3-10M20 67h37"/>
    <path d="M18 37c6-13 12-15 24-15v-6l13 10-13 10v-6q-14-1-24 7Z" fill="#ebca83"/>
    <rect x="56" y="30" width="26" height="43" rx="5"/>
    <path d="M66 35h6M66 68h6"/>
  </svg>`,
  whiteboard: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <path d="M44 8v64m-6-12L24 74m26-14 14 14" fill="none" stroke-width="3"/>
    <rect x="6" y="12" width="76" height="47" rx="5" fill="var(--surface)"/>
    <path d="M17 45q12-32 20-11t23-3" fill="none" stroke-width="3"/>
    <path d="M51 31l10-3-1 10" fill="none" stroke-width="3"/>
    <path d="M59 52l2-9 15-16a4 4 0 016 6L67 49Z" fill="#ebca83"/>
    <path d="M61 43l6 6M73 30l6 6M20 59h49"/>
  </svg>`,
  clipboard: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="9" y="11" width="46" height="60" rx="6"/><rect x="20" y="5" width="24" height="13" rx="5" fill="#ebca83"/>
    <path d="M19 30h25M19 39h12M19 48h9" stroke-width="3"/>
    <rect x="38" y="33" width="40" height="42" rx="5" fill="var(--surface)"/>
    <path d="M47 44h22M47 54h22M47 64h13" stroke-width="3"/>
  </svg>`,
  transfer: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="4" y="10" width="49" height="39" rx="5"/><path d="M28 49v10m-13 0h26" fill="none" stroke-width="3"/>
    <rect x="57" y="24" width="27" height="48" rx="5" fill="#ebca83"/>
    <rect x="21" y="21" width="48" height="32" rx="7" fill="var(--surface)"/>
    <path d="M31 31h26l-6-6m8 18H33l6 6m29 17h5" fill="none" stroke-width="3"/>
  </svg>`,
  podcasts: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round"><rect x="32" y="5" width="24" height="44" rx="12" fill="#ebca83"/><path d="M24 33a20 20 0 0 0 40 0M44 53v17M30 71h28M19 15q-12 15 0 30m50-30q12 15 0 30M10 8Q-6 30 10 52M78 8q16 22 0 44M33 18h8m6 0h8m-22 8h8m6 0h8" fill="none" stroke-width="3"/></svg>`,
  sounds: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round"><circle cx="44" cy="40" r="35"/><path d="M16 40h6m4-12v24m9-34v44m9-32v20m9-26v32m9-23v14m4-7h6" fill="none" stroke-width="4"/></svg>`,
  wildlife: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round"><path d="M41 33Q13 2 6 15q-5 20 17 29C2 63 23 80 40 54m7-21Q75 2 82 15q5 20-17 29c21 19 0 36-17 10" fill="#ebca83"/><path d="M42 27q0-9-7-13m11 13q0-9 7-13M17 26l20 15m34-15L51 41M26 58l11-9m25 9-11-9" fill="none"/><ellipse cx="44" cy="43" rx="5" ry="20" fill="var(--action)"/></svg>`,
  books: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <path d="M9 49V39a35 35 0 0 1 70 0v10" stroke-width="4" fill="none"/>
    <rect x="3" y="38" width="11" height="23" rx="5" fill="#e9c478"/><rect x="74" y="38" width="11" height="23" rx="5" fill="#e9c478"/>
    <path d="M19 29q15-2 25 6 10-8 25-6v36q-14-2-25 6-11-8-25-6Z"/>
    <path d="M44 35v36M26 40l11 3m-11 6 11 3m14-9 11-3m-11 12 11-3" fill="none"/>
  </svg>`,
  food: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <path d="M7 25V9h16m42 0h16v16M7 55v16h16m42 0h16V55" fill="none" stroke-width="3"/>
    <path d="M44 26C20 14 11 37 26 59c6 9 12 3 18 3s12 6 18-3c15-22 6-45-18-33Z"/>
    <path d="M44 26q0-17 14-19-1 14-14 15" fill="#92ac7b"/>
    <path d="M29 36v16m5-16v16m9-16v16m10-16v16m6-16v16M39 36v16" fill="none"/>
    <path d="M48 36v16" stroke-width="4"/>
  </svg>`,
  radio: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <path d="M15 26 63 5" fill="none" stroke-width="3"/>
    <rect x="6" y="24" width="76" height="48" rx="8"/>
    <circle cx="31" cy="48" r="17" fill="var(--surface)"/>
    <path d="M14 48h34M31 31c-11 9-11 25 0 34 11-9 11-25 0-34Z M17 39q14 6 28 0M17 57q14-6 28 0M56 38h18" fill="none"/>
    <path d="M62 35v6" stroke-width="3"/><circle cx="65" cy="55" r="8" fill="#e9c478"/><path d="m65 55 4-5"/>
  </svg>`,
  metals: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M6 36 25 16l13 9L61 7m-12 0h12v12" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M7 60 24 41h32l-2 22-11 9H5Z" fill="#dce1df"/><path d="M7 60h34l15-19M43 72l-2-12" fill="none"/>
    <path d="M35 44 51 25h26l6 22-14 12H31Z" fill="#e9c478"/><path d="M35 44h29l13-19M64 44l5 15" fill="none"/>
  </svg>`,
  currency: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <circle cx="27" cy="28" r="21"/><circle cx="61" cy="52" r="21" fill="#e9c478"/>
    <path d="M34 20c-16-6-19 7-7 8s10 14-8 7m8-21v28m26 2h16m-16 6h16m-15-6c12 0 13 12 0 12l11 9M54 9q15 1 21 14l2-9m-2 9-10-2M33 71Q17 69 12 57l-2 9m2-9 10 2" fill="none" stroke-width="2.7" stroke-linecap="round"/>
  </svg>`,
  weather: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <circle cx="32" cy="28" r="16" fill="#e9c478"/><path d="M32 2v5m-18 3 4 4M5 28h6m3 18 4-4M50 10l-4 4M32 49v5m21-26h6" stroke-width="3" stroke-linecap="round"/>
    <path d="M28 61a12 12 0 0 1 0-24 20 20 0 0 1 39 0 12 12 0 1 1 3 24Z"/>
    <path d="m34 68-3 6m16-6-3 6m16-6-3 6" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
  wordpdf: `<svg viewBox="0 0 88 80" aria-hidden="true"><path d="M14 4h37l16 16v56H14zM51 4v18h16"/><path d="m24 24 6 21 6-15 6 15 6-21M24 55h32M24 63h24" fill="none" stroke-width="3"/><path d="M71 33v22m-9-9 9 9 9-9" fill="none" stroke-width="4"/></svg>`,
  compress: `<svg viewBox="0 0 88 80" aria-hidden="true"><path d="M20 6h34l14 14v54H20zM54 7v15h14"/><path d="M4 42h29m-9-9 9 9-9 9M84 42H55m9-9-9 9 9 9M33 62h22" fill="none" stroke-width="4"/></svg>`,
  csv: `<svg viewBox="0 0 88 80" aria-hidden="true"><rect x="5" y="11" width="78" height="58" rx="6"/><path d="M5 27h78M5 41h78M5 55h78M32 27v42M57 27v42M14 19h9M34 19h8M59 19h10" stroke-width="2.5"/></svg>`,
  pdfword: `<svg viewBox="0 0 88 80" aria-hidden="true"><path d="M8 7h34l10 10v55H8z"/><path d="M18 23h22M18 32h16M18 41h14" stroke-width="3"/><rect x="36" y="22" width="46" height="44" rx="6"/><path d="m45 34 7 21 7-17 7 17 7-21" fill="none" stroke-width="4"/></svg>`,
  scanner: `<svg viewBox="0 0 88 80" aria-hidden="true"><path d="M7 25V8h17m40 0h17v17M7 55v17h17m40 0h17V55" fill="none" stroke-width="4"/><path d="M24 14h40v52H24z"/><path d="M32 24h24M32 30h19M32 51h24M32 57h15M5 40h78" stroke-width="3"/></svg>`,
  fill: `<svg viewBox="0 0 88 80" aria-hidden="true"><path d="M13 6h41l12 12v56H13z"/><path d="M24 22h22M24 32h30M23 62q7-23 10-13t11 5M51 6v16h15" fill="none"/><path d="m47 61 3-11 25-25 8 8-25 25z" stroke-width="3"/></svg>`,
  remover: `<svg viewBox="0 0 88 80" aria-hidden="true"><rect x="5" y="10" width="78" height="61" rx="9"/><path d="m7 59 18-18 11 9 14-15 31 27" stroke-width="3"/><path d="M31 24h26v34H31z" stroke-dasharray="4 4" fill="var(--surface)"/><path d="m65 6 4 10 11 4-11 4-4 10-4-10-11-4 11-4z" fill="var(--warning)"/></svg>`,
  upscale: `<svg viewBox="0 0 88 80" aria-hidden="true"><rect x="6" y="9" width="75" height="61" rx="9"/><circle cx="29" cy="29" r="8"/><path d="m8 62 20-17 12 9 16-20 23 25v4H8Z" fill="var(--action)"/><path d="m64 5 4 10 11 4-11 4-4 10-4-10-11-4 11-4z" fill="var(--warning)"/></svg>`,
  noise: `<svg viewBox="0 0 88 80" aria-hidden="true"><rect x="4" y="9" width="80" height="62" rx="12"/><path d="M14 35v10m8-19v28m9-37v46m9-33v20m9-25v30m9-18v6" stroke-width="4" stroke-linecap="round"/><path d="m68 15 3 9 8 3-8 3-3 9-3-9-8-3 8-3z" fill="var(--warning)"/></svg>`,
  separator: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="5" y="7" width="78" height="66" rx="8"/>
    <path d="M14 24h60M14 40h60M14 56h60" stroke-width="3" stroke-linecap="round"/>
    <path d="M25 16v16m35 0v16M37 48v16" stroke-width="9" stroke-linecap="round" stroke="var(--surface)"/>
    <path d="M25 17v14m35 2v14M37 49v14" stroke-width="5" stroke-linecap="round" stroke="var(--warning)"/></svg>`,
  dubbing: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="4" y="9" width="65" height="47" rx="7"/>
    <path d="M20 21v22l17-11Z" fill="var(--action)"/>
    <path d="M44 33h35a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5H64L52 75V65h-8a5 5 0 0 1-5-5V38a5 5 0 0 1 5-5Z" fill="var(--surface)"/>
    <path d="M48 48v3m7-9v15m7-19v23m7-18v13m7-9v5" stroke="var(--warning)" stroke-linecap="round" stroke-width="3"/></svg>`,
  tts: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M10 10h54a6 6 0 0 1 6 6v32a6 6 0 0 1-6 6H34L18 68V54h-8a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6Z"/>
    <path d="M16 26v-5h24v5m-12-5v22m-6 0h12" fill="none" stroke-width="3" stroke-linecap="round"/>
    <path d="M47 31v4m7-11v18m7-25v32m7-26v20m7-16v12m7-8v4" stroke="var(--warning)" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  subtitles: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="5" y="10" width="78" height="59" rx="8"/>
    <path d="M37 20v21l17-10.5Z" fill="var(--action)"/>
    <path d="M15 49h17m7 0h34M21 59h28m7 0h11" fill="none" stroke="var(--warning)" stroke-width="3" stroke-linecap="round"/></svg>`,
  markdown: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linejoin="round">
    <rect x="13" y="5" width="61" height="70" rx="6"/><path d="M24 17h37m-37 9h27" fill="none" stroke-linecap="round" stroke-width="3"/>
    <rect x="6" y="36" width="76" height="29" rx="4" fill="var(--surface)"/>
    <path d="M18 57V44l10 11 10-11v13M61 43v14l-7-7m7 7 7-7" fill="none" stroke-linecap="round" stroke-width="4"/></svg>`,
  mermaid: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M44 20v39M29 37H20v21m39-21h9v21" fill="none"/><rect x="26" y="4" width="36" height="16" rx="8"/>
    <path d="M44 24 61 37 44 50 27 37Z" fill="#ebca83"/><rect x="4" y="58" width="31" height="17" rx="3"/><rect x="53" y="58" width="31" height="17" rx="3"/></svg>`,
  charts: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M6 71h76M12 34l19-14 19 6L74 7" fill="none" stroke-width="3" stroke-linecap="round"/>
    <rect x="9" y="46" width="13" height="25" rx="2"/><rect x="28" y="33" width="13" height="38" rx="2" fill="#ebca83"/>
    <rect x="47" y="42" width="13" height="29" rx="2"/><rect x="66" y="22" width="13" height="49" rx="2" fill="var(--surface)"/></svg>`,
  transcription: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M18 5h37l15 15v50a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z"/>
    <path d="M55 5v15h15M24 53h34M24 63h23" fill="none" stroke-width="3" stroke-linecap="round"/>
    <path d="M24 31v4m7-10v16m7-22v28m7-23v18m7-13v8m7-6v4" stroke="var(--warning)" stroke-linecap="round" stroke-width="3"/></svg>`,
  live: `<svg viewBox="0 0 88 80" aria-hidden="true" stroke-linecap="round">
    <rect x="14" y="7" width="26" height="42" rx="13" fill="var(--surface)"/>
    <path d="M6 33v3a21 21 0 0 0 42 0v-3M27 57v12m-11 0h22" fill="none"/>
    <path d="M19 26v4m5-9v14m6-17v20m5-13v7"/>
    <path d="M48 32h27a7 7 0 0 1 7 7v20a7 7 0 0 1-7 7h-6L57 75v-9h-9a7 7 0 0 1-7-7V39a7 7 0 0 1 7-7Z" fill="#ebca83"/>
    <path d="M52 48v3m6-9v15m7-18v21m6-15v9"/>
  </svg>`,
  translator: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M10 6h40a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H28L15 52V42h-5a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z"/>
    <path d="m19 34 9-20h3l9 20m-17-7h13" fill="none" stroke-width="2.6"/>
    <path d="M42 33h35a6 6 0 0 1 6 6v21a6 6 0 0 1-6 6h-6v9l-12-9H42a6 6 0 0 1-6-6V39a6 6 0 0 1 6-6Z" fill="var(--surface)"/>
    <path d="M47 49v3m6-7v10m6-15v20m6-15v10m6-6v3" stroke="var(--warning)" stroke-width="3" stroke-linecap="round"/></svg>`,
  ocr: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M20 9h38l10 10v52H20z"/><path d="M58 9v11h10M30 26h18M30 36h28M30 46h24M30 56h18" fill="none"/>
    <path d="M10 25V14h10M68 14h10v11M10 55v11h10M68 66h10V55" fill="none" stroke-width="3"/>
    <path d="M8 40h72" stroke="var(--warning)" stroke-width="3"/></svg>`,
  compare: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="4" y="10" width="35" height="60" rx="4"/>
    <rect x="49" y="10" width="35" height="60" rx="4"/>
    <path d="M12 21h19m-19 7h13m-13 25h19m-19 7h11M57 21h19m-19 7h13m-13 25h19m-19 7h11"/>
    <path d="M14 40h15m30 0h15m-7.5-7.5v15" stroke-width="4"/>
  </svg>`,
  video: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="6" y="12" width="76" height="56" rx="5"/>
    <path d="M7 22h74M7 58h74M18 12v10m13-10v10m13-10v10m13-10v10m13-10v10M18 58v10m13-10v10m13-10v10m13-10v10m13-10v10"/>
    <path d="M36 29v22l19-11z" fill="var(--action)"/>
  </svg>`,
  resume: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="17" y="5" width="54" height="70" rx="4"/>
    <circle cx="33" cy="21" r="5"/>
    <path d="M24 34c1-9 17-9 18 0M48 19h15m-15 7h10M26 43h36M26 51h29M26 59h36M26 67h21" fill="none" stroke-linecap="round"/>
  </svg>`,
  recorder: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="32" y="6" width="24" height="42" rx="12"/>
    <path d="M25 33v3a19 19 0 0 0 38 0v-3M44 55v13m-12 0h24M6 31v9m6-16v23m6-18v13m52-13v13m6-18v23m6-16v9" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="44" cy="18" r="5" fill="var(--error)" stroke="none"/>
  </svg>`,
  audio: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="19" y="10" width="50" height="60" rx="4"/>
    <path d="M6 36v8m6-16v24m14-21v18m6-28v38m6-44v50m6-37v24m6-30v36m6-40v44m6-34v24m14-28v32m6-20v8" stroke-width="3" stroke-linecap="round" fill="none"/>
  </svg>`,
  barcode: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="6" y="12" width="76" height="56" rx="5"/>
    <path d="M16 22v36m10-36v28m9-28v28m10-28v28m12-28v28m9-28v28m6-28v36M22 57h9m4 0h6m5 0h9m4 0h7"/>
    <path d="M21 22v28m19-28v28m11-28v28m11-28v28" stroke-width="4"/>
  </svg>`,
  meme: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M10 10h68v60H10zM10 24h68M10 56h68M24 17h40M20 63h48"/>
    <path d="M25 42V29l11 5q8-2 16 0l11-5v13c4 17-42 17-38 0Z"/>
    <path d="M33 40h5m12 0h5m-16 5q5 7 10 0" fill="none" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
  invoice: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M19 6h38l13 13v54H19zM57 6v14h13"/>
    <path d="M28 18h16M28 25h10M28 36h32M28 43h17m6 0h9M28 50h17m6 0h9M39 61h21" fill="none" stroke-linecap="round"/>
  </svg>`,
  signature: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M10 68h68M11 58c28-14 32-52 22-46S8 67 28 54s10-22 5-13 1 24 14 7c-4 13 9-4 12 3s10 3 16-1" fill="none" stroke-linecap="round" stroke-width="3"/>
    <path d="m49 32 4-12L69 4l10 10-16 16-14 2ZM53 20l10 10M65 8l10 10M49 32l8-8"/>
  </svg>`,
  gif: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="9" y="9" width="58" height="47" rx="5"/>
    <rect x="16" y="16" width="58" height="47" rx="5" fill="var(--surface)"/>
    <rect x="23" y="23" width="58" height="47" rx="5"/>
    <path d="M23 31h58M23 62h58M34 23v8m12-8v8m12-8v8m12-8v8M34 62v8m12-8v8m12-8v8m12-8v8"/>
    <path d="M46 38l15 9-15 9z" fill="var(--action)"/>
  </svg>`,
  colors: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <g transform="rotate(60 24 62)"><rect x="12" y="6" width="24" height="68" rx="5" fill="var(--surface)"/>
    <path stroke="none" fill="#de8c56" d="M15 10h18v17H15z"/><path stroke="none" fill="#edbc67" d="M15 29h18v17H15z"/></g>
    <g transform="rotate(30 24 62)"><rect x="12" y="6" width="24" height="68" rx="5" fill="var(--surface)"/>
    <path stroke="none" fill="#b85453" d="M15 10h18v17H15z"/><path stroke="none" fill="#da8880" d="M15 29h18v17H15z"/></g>
    <rect x="12" y="6" width="24" height="68" rx="5" fill="var(--surface)"/>
    <path stroke="none" fill="#256458" d="M15 10h18v17H15z"/><path stroke="none" fill="#6faa93" d="M15 29h18v17H15z"/>
    <circle cx="24" cy="62" r="3"/>
  </svg>`,
  generator: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="13" y="9" width="62" height="62" rx="5" fill="var(--surface)"/>
    <path d="M21 17h18v18H21zM49 17h18v18H49zM21 45h18v18H21z"/>
    <g fill="var(--action)" stroke="none"><circle cx="30" cy="26" r="5"/><circle cx="58" cy="26" r="5"/>
    <circle cx="30" cy="54" r="5"/><path d="M48 44h12l-6 10zM55 63l6-10 6 10z"/>
    <circle cx="65" cy="46" r="3"/><circle cx="49" cy="60" r="3"/></g>
  </svg>`,
  words: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="17" y="7" width="54" height="66" rx="3" fill="var(--surface)"/>
    <path d="M26 29V18h24v11M38 18v22m-7 0h14M26 50h36M26 59h26" fill="none" stroke-width="3"/>
    <path d="M57 18h4v23h-4z" stroke="none"/>
  </svg>`,
  qr: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <path d="M10 26V8h18M60 8h18v18M78 54v18H60M28 72H10V54" fill="none"/>
    <path d="M20 16h19v19H20zM49 16h19v19H49zM20 45h19v19H20z"/>
    <path fill="var(--action)" stroke="none" d="M26 22h7v7h-7zM55 22h7v7h-7zM26 51h7v7h-7zM48 44h8v8h-8zM61 44h8v13H56v8h-8v-8h8v-5h5zM62 60h7v5h-7z"/>
  </svg>`,
  favicon: `<svg viewBox="0 0 88 80" aria-hidden="true">
    <rect x="7" y="10" width="74" height="60" rx="5" fill="var(--surface)"/>
    <path d="M7 27h74M14 27V16h28v11"/>
    <path d="M44 34v29M29.5 48.5h29M34 38.5l20 20M34 58.5l20-20" stroke-width="5"/>
    <circle cx="21" cy="21.5" r="2" fill="var(--action)"/>
  </svg>`,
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
  return `<div class="choices">
        ${cards.join('\n        ')}
      </div>
      <p>Free to use in your browser. Files stay on your device unless you choose to share them.</p>`
}
