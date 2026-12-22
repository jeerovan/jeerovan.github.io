import {language,languages,categories} from './catalog.mjs'

export const template=`
  <link rel="stylesheet" href="/assets/css/books.css">
  <div class="book-player" hidden>
    <small class="byline"></small>
    <h2></h2>
    <label>Chapter<select class="chapters"></select></label>
    <audio preload="none"></audio>
    <input type="range" min="0" max="1" step="1" value="0" class="seek" aria-label="Playback position">
    <div class="data-row time"><span>0:00</span><span></span></div>
    <div class="transport">
      <button class="previous" aria-label="Previous chapter">❘◀</button>
      <button class="rewind" aria-label="Back 15 seconds">−15</button>
      <button class="primary play">Play</button>
      <button class="forward" aria-label="Forward 15 seconds">+15</button>
      <button class="next" aria-label="Next chapter">▶❘</button>
    </div>
    <p role="status" class="player-state"></p>
    <div class="data-grid">
      <label>Speed<select class="speed">
        <option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option>
        <option value="1.5">1.5×</option><option value="1.75">1.75×</option><option value="2">2×</option>
      </select></label>
      <label>Sleep timer<select class="timer">
        <option value="0">Off</option><option value="end">Chapter end</option><option value="10">10 minutes</option>
        <option value="20">20 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option>
      </select></label>
    </div>
    <div class="book-tools row">
      <button class="book-save" aria-pressed="false">Favourite</button>
      <button class="bookmark">Bookmark</button>
      <button class="book-download">Download MP3</button>
    </div>
    <div class="book-marks"></div>
    <p role="status" class="file-state"></p>
    <small class="local-note" hidden>On this device only. Select the same files again to resume.</small>
    <a class="source-book" href="https://archive.org/details/librivoxaudio" rel="noreferrer" target="_blank">Book and downloads on Internet Archive ↗</a>
  </div>
  <form class="book-search">
    <div class="row"><input name="text" type="search" aria-label="Title or author" placeholder="Title or author" maxlength="100">
      <button class="primary">Search</button></div>
    <div class="book-filters">
      <select name="lang" class="book-lang" aria-label="Language"><option value="">All languages</option></select>
      <select name="genre" class="book-genre" aria-label="Genre"><option value="">All genres</option></select>
      <select name="sort" aria-label="Order"><option value="popular">Most popular</option><option value="recent">Recently added</option></select>
    </div>
  </form>
  <div class="book-nav row">
    <button data-list="featured" aria-pressed="true">Featured</button>
    <button data-list="library" aria-pressed="false">My library</button>
    <button class="open-files">Open audio files</button>
    <input hidden type="file" class="book-files" multiple accept="audio/*,.mp3,.m4a,.m4b,.ogg,.wav">
  </div>
  <div class="data-row"><h2 class="shelf-title">Featured books</h2><span class="shelf-count"></span></div>
  <button class="clear-books" hidden>Clear listening history</button>
  <p role="status" class="book-state"></p>
  <div class="book-grid"></div>
  <button class="more-books" hidden>Load more books</button>
  <p class="book-credit"><small>Read by <a href="https://librivox.org/" rel="noreferrer" target="_blank">LibriVox</a> volunteers.
    Audio hosted by the <a href="https://archive.org/details/librivoxaudio" rel="noreferrer" target="_blank">Internet Archive</a>.
    <a href="https://librivox.org/ozymandias-of-egypt-by-percy-bysshe-shelley/" rel="noreferrer" target="_blank">Ozymandias</a>
    is included here. <a href="https://librivox.org/pages/public-domain/" rel="noreferrer" target="_blank">Public domain in the US</a>.
    Check local copyright rules before downloading.</small></p>`

export function filters(get) {
  for(const code of languages) get('.book-lang').add(new Option(language(code),code))
  for(const name of categories) get('.book-genre').add(new Option(name,name))
}
export function clock(seconds) {
  const n=Math.floor(seconds)||0
  const minutes=Math.floor(n/60)
  return (minutes>=60?Math.floor(minutes/60)+':':'')+String(minutes%60).padStart(minutes>=60?2:1,'0')+':'+String(n%60).padStart(2,'0')
}

export function renderBooks(get,books,open,note=()=>null) {
  const list=document.createDocumentFragment()
  for(const item of books) {
    const b=document.createElement('button')
    const cover=document.createElement('span')
    cover.className='book-cover'
    const category=document.createElement('span'),title=document.createElement('strong'),author=document.createElement('span')
    category.textContent=item.genre||'LibriVox'
    title.textContent=item.title.replace(/, by .+$/i,'').replace(/\[([^\]]+)\]/g,'$1')
    if(title.textContent.length>22) title.className='long-title'
    b.title=item.title+' · '+item.author
    author.textContent=item.author
    cover.append(category,title,author)
    const caption=document.createElement('small')
    const total=item.tracks?.reduce((t,c)=>t+c.seconds,0)
    caption.textContent=note(item)||[language(item.lang),total?clock(total):'',item.included?'On site':''].filter(Boolean).join(' · ')
    b.append(cover,caption)
    b.onclick=()=>open(item)
    list.append(b)
  }
  get('.book-grid').replaceChildren(list)
}
