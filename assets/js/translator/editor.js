import {engines,installed} from './engines.js'
import {languages,mithi,names,modelIds,micPack,basicPack,international,required} from './languages.mjs'
import {greeting} from './previews.mjs'
import {library} from './library.js'
import {inventory,labels} from './packs.js'
import {localVoice,sound} from './sound.js'
import {icon,view,labelPanel,settingsVoice,voiceOptions} from './view.js'

export function translator(root) {
  const {find,panels}=view(root)
  const sides={}
  const other=lang=>Object.keys(sides).find(k=>k!==lang)
  const engine=engines(),audio=sound(),packs=library(find,engine,relevant)
  const pair=find('.tr-pair'),settings=find('.tr-settings'),prompt=find('.tr-download')
  const notice=find('[role=status]'),cancel=find('[data-action=cancel]')
  const autoplay=find('[name=speak]'),review=find('[name=review]'),speed=find('[name=speed]')
  const voiceNote=find('.tr-voice-note'),voices=find('.tr-voices')
  const choices={}
  function remember(key,value) {
    try {localStorage.setItem('jeerovan-'+key,value)} catch {}
  }
  function saved(key) {
    try {return localStorage.getItem('jeerovan-'+key)} catch {return null}
  }
  const preference=lang=>lang==='hi'?'hindi-voice':'voice-'+lang
  function selected(lang) {
    const requested=choices[lang] || saved(preference(lang))
    if(requested && voiceOptions(lang).some(([id])=>id===requested)) return requested
    if(mithi.includes(lang)) return 'charvi'
    return international(lang)[0] || (localVoice(lang)?'device':basicPack(lang)) || 'device'
  }
  function voiceFor(lang) {
    const id=selected(lang)
    if(id==='device') return {device:localVoice(lang)}
    if(id===basicPack(lang) || id.startsWith('piper-')) return {pack:id}
    return {pack:'neural',id}
  }
  function relevant() {
    return Object.keys(sides).flatMap(lang=>[
      ...modelIds(lang,other(lang)),micPack(lang),voiceFor(lang).pack,basicPack(lang)
    ].filter(Boolean))
  }
  function voiceDescription() {
    return Object.keys(sides).map(lang=>{
      const {device,pack}=voiceFor(lang)
      if(pack==='neural') return 'One Mithi download includes ten voices in eleven languages.'
      if(pack?.startsWith('piper-')) return 'Piper voices download individually and share pronunciation files.'
      if(pack) return 'Basic voices use computer-generated speech.'
      return device?.name || 'Install a local '+names[lang]+' voice for playback.'
    }).filter((msg,i,messages)=>messages.indexOf(msg)===i).join(' ')
  }
  const hint='Tap a mic or type on either side.'
  const failedNative=new Set()
  let turn,active=false

  function status(message=hint,kind='') {
    notice.textContent=message
    notice.dataset.kind=kind
    cancel.hidden=!turn
    if(settings.open) {
      voiceNote.textContent=kind || turn?message:voiceDescription()
      voiceNote.dataset.kind=kind
      for(const preview of voices.querySelectorAll('button')) {
        const lang=preview.closest('[data-lang]').dataset.lang
        const stop=turn?.preview===lang
        if(preview.dataset.stop===String(stop)) continue
        preview.dataset.stop=String(stop)
        preview.innerHTML=stop?icon('stop')+' Stop':icon('play')+' Preview'
        preview.setAttribute('aria-label',(stop?'Stop preview ':'Preview ')+names[lang])
      }
    }
  }

  function update() {
    for(const [lang,side] of Object.entries(sides)) {
      const recording=turn?.mic===lang,playing=turn?.playing===lang
      side.mic.classList.toggle('active',recording)
      side.mic.setAttribute('aria-label',(recording?'Stop recording ':'Speak ')+names[lang])
      side.mic.innerHTML=icon(recording?'stop':'mic')+'<span lang="'+lang+'">'+
        (lang==='hi'?(recording?'रोकें':'बोलें'):(recording?'Stop':'Speak'))+'</span>'
      side.play.classList.toggle('active',playing)
      side.play.setAttribute('aria-label',(playing?'Stop ':'Play ')+names[lang])
      side.play.innerHTML=icon(playing?'stop':'play')
      side.go.disabled=side.play.disabled=!side.field.value.trim()
    }
  }

  function reset() {
    const previous=turn
    turn=null
    previous?.controller.abort()
    if(previous) {
      if(!previous.playing) engine.close()
      audio.close()
    }
    update()
    status()
  }

  async function run(action,preview=false) {
    if(turn) reset()
    const task={controller:new AbortController(),preview}
    turn=task
    const {signal}=task.controller
    const report=text=>{if(turn===task) status(text)}
    try {
      report('Preparing…')
      const message=await action(task,signal,report)
      if(turn===task) {turn=null;status(message)}
    } catch(e) {
      if(turn!==task) return
      reset()
      if(e.name!=='AbortError') {
        const reason={NotAllowedError:'Allow microphone access in browser settings, or type instead.',
          NotFoundError:'No microphone was found. Try typing instead.',
          NotReadableError:'Microphone unavailable. Close other recording apps and retry.'}
        status(reason[e.name] || (e.name==='TypeError'?'Could not load language files. Check your connection and retry.':e.message),'error')
      }
    } finally {
      if(active) update()
      if(preview && settings.open) packs.refresh().catch(()=>{})
    }
  }

  const canUse=async(lang,kind)=>!failedNative.has(lang+kind) && await installed(lang,kind,other(lang))
  async function speak(task,signal,report,lang,automatic=false) {
    const voice=voiceFor(lang)
    if(!voice.pack && !voice.device)
      return 'No local '+names[lang]+' voice found. Check Settings for playback options.'
    if(voice.pack) {
      if(automatic) {
        const info=await inventory()
        if(required(voice.pack).some(key=>info[key].missing))
          return 'Tap the speaker to download '+names[lang]+' speech.'
      }
      await packs.ensure([voice.pack],signal,report)
    }
    signal.throwIfAborted()
    task.playing=lang
    update()
    const playing=()=>report('Playing '+names[lang]+'…')
    if(voice.pack) report('Preparing '+names[lang]+' speech…')
    else playing()
    const text=task.preview?greeting[lang]:sides[lang].field.value.trim()
    try {await audio.play(lang,text,Number(speed.value),signal,voice,playing)}
    catch(e) {
      if(signal.aborted || voice.pack==='voice') throw e
      if(voice.pack) throw Error('Could not generate '+names[lang]+' speech. Try a shorter phrase or another voice in Settings.')
      throw Error('Tap the speaker to retry, or change the voice in Settings.')
    }
  }

  async function translate(task,signal,report,from,native) {
    const to=other(from),phrase=sides[from].field.value.trim()
    if(!phrase) return hint
    report('Translating to '+names[to]+'…')
    let result
    try {result=await engine.translate(from,to,phrase,signal,native)}
    catch(e) {
      if(!native || signal.aborted) throw e
      failedNative.add(from+'translate')
      throw Error('Device translation failed. Tap the arrow again to use a language pack.')
    }
    signal.throwIfAborted()
    if(!result?.trim()) throw Error('No translation found. Check the text and try again.')
    sides[to].field.value=result.trim()
    sides[to].field.scrollTop=0
    update()
    if(autoplay.checked) return speak(task,signal,report,to,true)
    return 'Translated to '+names[to]+'.'
  }

  async function start(task,signal,report,lang,mic) {
    if(mic && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia))
      throw Error('The microphone requires HTTPS and a supported browser. You can also type.')
    const to=other(lang)
    const [native,speech]=await Promise.all([canUse(lang,'translate'),mic && canUse(lang,'mic')])
    signal.throwIfAborted()
    const needs=[]
    if(!native && (!mic || !review.checked)) needs.push(...modelIds(lang,to))
    if(mic && !speech) {
      if(!micPack(lang)) throw Error('No local microphone model for '+names[lang]+'. Type your phrase instead.')
      needs.push(micPack(lang))
    }
    const output=mic && !review.checked && autoplay.checked && voiceFor(to).pack
    if(needs.length || output) await packs.ensure(needs,signal,report,output)
    signal.throwIfAborted()
    if(!mic) return translate(task,signal,report,lang,native)

    report('Waiting for the microphone…')
    function ready(stop) {
      if(signal.aborted) return
      task.mic=lang
      task.stop=stop
      update()
      report('Listening in '+names[lang]+'…')
    }
    let phrase,samples
    if(speech) {
      try {phrase=await audio.browserMic(lang,signal,ready)}
      catch(e) {
        if(!signal.aborted) failedNative.add(lang+'mic')
        throw e
      }
    } else samples=await audio.capture(signal,ready)
    signal.throwIfAborted()
    task.mic=task.stop=null
    update()
    if(samples) {
      report('Recognizing '+names[lang]+'…')
      phrase=await engine.recognize(lang,samples,signal)
    }
    signal.throwIfAborted()
    if(!phrase) throw Error('No speech detected. Move closer and try again.')
    sides[lang].field.value=phrase
    sides[lang].field.scrollTop=0
    sides[to].field.value=''
    update()
    if(review.checked) return 'Check the words, then tap the arrow.'
    return translate(task,signal,report,lang,native)
  }

  function setPair([a,b]) {
    for(const key of Object.keys(sides)) delete sides[key]
    sides[a]=panels[0]
    sides[b]=panels[1]
    for(const [lang,side] of Object.entries(sides)) {
      labelPanel(side,lang,other(lang))
      side.field.oninput=()=>{
        reset()
        if(side.field.value.trim()) status('Tap the arrow to translate into '+names[other(lang)]+'.')
      }
      side.select.onchange=()=>{
        const next=side.select.value
        if(next===lang) return
        reset()
        engine.close()
        audio.close()
        failedNative.clear()
        if(next===other(lang)) {
          side.select.value=lang
          panels.reverse()
          pair.prepend(panels[0].panel)
          pair.append(panels[1].panel)
          sides[next].select.focus({preventScroll:true})
        } else {
          // Keep the unchanged side available for translating into another language.
          side.field.value=''
        }
        const chosen=panels.map(panel=>panel.select.value)
        remember('translator-pair',chosen.join(','))
        setPair(chosen)
        update()
        status()
      }
    }
  }
  const initial=saved('translator-pair')?.split(',')
  setPair(initial?.length===2 && initial[0]!==initial[1] && initial.every(l=>languages.includes(l))?initial:['hi','en'])

  settings.onclose=()=>{if(turn?.preview) reset()}
  voices.onchange=event=>{
    if(turn?.preview) reset()
    const lang=event.target.closest('[data-lang]').dataset.lang
    choices[lang]=event.target.value
    remember(preference(lang),choices[lang])
    packs.refresh().catch(()=>{})
    status()
  }
  speed.onchange=()=>{if(turn?.preview) reset()}

  root.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if(!button) return
    const {action,id}=button.dataset
    const lang=button.closest('[data-lang]')?.dataset.lang
    if(action==='download' || action==='decline') {
      if(action==='download') audio.unlock()
      prompt.close(action==='download'?'ok':'cancel')
      return
    }
    if(action==='close') return settings.close()
    if(action==='preview') {
      if(turn?.preview===lang) return reset()
      if(turn) reset()
      audio.unlock()
      run((...args)=>speak(...args,lang),lang)
      return
    }
    if(action==='flip') {
      button.setAttribute('aria-pressed',String(pair.classList.toggle('facing')))
      return
    }
    if(action==='clear' || action==='cancel') {
      if(action==='clear') for(const side of Object.values(sides)) side.field.value=''
      reset()
      return
    }
    if(action==='settings') {
      reset()
      const langs=Object.keys(sides)
      voices.innerHTML=langs.map(l=>settingsVoice(l,selected(l))).join('')
      const notes=[]
      if(!langs.includes('en')) notes.push('Language packs translate through English.')
      if(langs.some(l=>['as','or','pa'].includes(l))) notes.push('Indic Translate Mini is experimental. Check important translations.')
      if(langs.includes('ug')) notes.push('Uyghur input requires typing or installed on-device speech recognition.')
      find('.tr-route').textContent=notes.join(' ')
      packs.open()
      status()
      return
    }
    if(action==='remove') {
      if(turn?.preview) reset()
      audio.close()
      button.disabled=true
      packs.remove(id).catch(()=>{find('.tr-storage').textContent='Could not remove the files. Please retry.'})
      return
    }
    if(action==='get') {
      if(turn?.preview) reset()
      settings.close()
      run(async(task,signal,report)=>{
        await packs.ensure([id],signal,report)
        return labels[id]+' ready.'
      })
      return
    }
    if(action==='mic' && turn?.mic===lang) {
      turn.stop()
      turn.mic=null
      update()
      status('Finishing…')
      return
    }
    if(action==='play' && turn?.playing===lang) {reset();return}
    if(turn) reset()
    if(action!=='go' || autoplay.checked) audio.unlock()
    if(action==='play') run((...args)=>speak(...args,lang))
    else run((...args)=>start(...args,lang,action==='mic'))
  })

  function suspend() {
    if(!active) return
    reset()
    engine.close()
    audio.close()
  }
  window.addEventListener('pagehide',suspend)
  document.addEventListener('visibilitychange',()=>{if(document.hidden) suspend()})
  return {
    resume() {active=true;localVoice('en');reset()},
    cancel() {
      suspend()
      active=false
      if(settings.open) settings.close()
      if(prompt.open) prompt.close()
      for(const side of Object.values(sides)) side.field.value=''
    }
  }
}
