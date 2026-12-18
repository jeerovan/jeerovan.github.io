import {makeLayer} from '../gif/art.js'
import {moods} from './scenes.js'

export const heavy='Anton, Impact, sans-serif'
export const palettes={
  Classic:{font:heavy,weight:400,color:'#ffffff',outline:true,outlineColor:'#191724',outlineWidth:6,shadow:false,upper:true,background:false},
  Clean:{font:'Arial, sans-serif',weight:700,color:'#1d1d25',outline:false,shadow:false,upper:false,background:false},
  Label:{font:'Arial, sans-serif',weight:700,color:'#ffffff',outline:false,shadow:false,upper:false,background:true,bg:'#1a1922',radius:12,padding:16,bgOpacity:95},
  Subtitle:{font:'Arial, sans-serif',weight:700,color:'#ffe867',outline:true,outlineColor:'#14121b',outlineWidth:4,shadow:true,upper:false,background:false},
  Bubble:{font:'Arial, sans-serif',weight:700,color:'#211d20',outline:false,shadow:false,upper:false,background:true,bg:'#ffffff',radius:48,padding:26,bgOpacity:100},
  Poster:{font:'Georgia, serif',weight:400,color:'#ffffff',outline:false,shadow:false,upper:false,background:false}
}
export function caption(text='',x=50,y=50,width=92,height=25,style='Classic') {
  return makeLayer('text',{...palettes[style],text,x,y,width,height,size:.13,leading:130,tracking:0,upper:palettes[style].upper,fit:true,bubble:style==='Bubble'})
}
export function panel(id) {
  return {id,fit:'Fit',zoom:100,x:0,y:0,rotate:0,flip:false,filter:'None',offset:0,start:0,end:0,speed:1,loop:true,direction:'Forward',transition:'Cut'}
}
const pair=(a,b)=>[caption(a,50,12,94,21),caption(b,50,88,94,21)]
const label=(s,x,y,w=43)=>caption(s,x,y,w,20,'Label')
function preset(name,tags,faces,layers,options={}) {
  const {example=[],...rest}=options
  return {name,tags:(name+' '+tags).toLowerCase(),example,scene:{
    layout:name,width:1200,height:900,columns:1,split:50,gap:0,margin:0,top:0,bottom:0,left:0,right:0,
    color:'#ffffff',transparent:false,panels:faces.map(panel),layers,animated:false,duration:3,fps:10,repeat:0,...rest}}
}
export const catalog=[
  preset('Classic','reaction cat laptop office shock work top bottom बिल्ली काम',['shock'],pair('JUST ONE MORE TAB','MY COMPUTER:')),
  preset('Expectation vs reality','before after comparison two panels उम्मीद असलियत',['smug','panic'],[label('Expectation',25,87),label('Reality',75,87)],{columns:2,gap:6,width:1440,height:720}),
  preset('Top caption','white band social screenshot when text ऊपर',['sleep'],[caption('Me five minutes into Monday',50,11,92,19,'Clean')],{top:22,height:1080}),
  preset('Two choices','yes no approve reject options versus do pasand पसंद',['glare','joy'],[caption('Get some sleep',75,25,43,38,'Clean'),caption('One more episode',75,75,43,38,'Clean')],{right:50,gap:5,height:1080}),
  preset('Before & after','stacked comparison two panels pehle baad पहले बाद',['joy','glare'],[label('Before the meeting',50,42,88),label('After the meeting',50,92,88)],{height:1350,width:1080,gap:6}),
  preset('Awkward reaction','uncomfortable surprised what funny cat tension',['panic'],pair('WHEN THEY SAY','“QUICK QUESTION”')),
  preset('Dialogue','speech bubbles conversation chat talking बात',['glare','shock'],[caption('Did you save it?',25,16,42,26,'Bubble'),caption('Save what?',75,16,42,26,'Bubble')],{columns:2,gap:7}),
  preset('Escalation','three panels brain progress levels increasing options',['sleep','shock','joy'],[0,1,2].map((n)=>caption(['One like','Ten likes','Mum shared it'][n],74,16.67+n*33.33,46,28,'Clean')),{height:1440,width:1080,right:51,gap:5}),
  preset('Four panels','comic strip grid 2 by 2 story चार',['smug','panic','glare','sleep'],['Plan','Start','Debug','Repeat'].map((s,i)=>label(s,25+i%2*50,41+Math.floor(i/2)*50)),{columns:2,gap:8,height:1200}),
  preset('Dark caption','black bar header night text photo',['smug'],[caption('When the fix works first try',50,11,93,18,'Poster')],{top:22,height:1080,color:'#16161e'}),
  preset('Who is who','objects labels tags multiple',['shock'],[label('Me',47,10,27),label('My deadline',46,80,45),label('Hope',83,58,25)]),
  preset('POV','point of view vertical story reels 9:16',['panic'],[caption('POV: the camera was on',50,22,88,24,'Subtitle')],{width:1080,height:1920}),
  preset('Demotivator','poster black frame quote motivation',['sleep'],[caption('PRODUCTIVITY',50,81,92,10,'Poster'),caption('Tomorrow looks promising.',50,92,90,7,'Poster')],{margin:5,bottom:23,color:'#101014',height:1100}),
  preset('Stacked screenshots','two photos chat conversation stack comparison',['smug','glare'],[],{height:1600,width:1080,gap:8}),
  preset('Text only','blank text joke words plain quote no photo',['blank'],[caption('Currently unavailable.\\nTry again after coffee.',50,50,86,80,'Clean')],{height:1200,color:'#fff1ce'}),
  preset('Breaking news','headline news banner latest खबर',['shock'],[caption('BREAKING NEWS',50,78,93,12),caption('The deadline was yesterday',50,92,94,11,'Poster')],{bottom:29,color:'#b22a32'}),
  preset('Social post','white tweet post screenshot caption text',['smug'],[caption('@yourname',50,7,90,9,'Clean'),caption('I call it working from bed.',50,19,90,13,'Clean')],{top:28,height:1200}),
  preset('Tier list','ranking score best worst rows',['joy','smug','glare','sleep'],['S','A','B','C'].map((s,i)=>caption(s,13,12.5+i*25,21,21)),{left:26,gap:6,color:'#20212b',width:1080,height:1350}),
  preset('Quote card','quotes saying proverb poster card',['blank'],[caption('“Some days, the best plan is a nap.”',50,42,80,52,'Poster'),caption('An exhausted cat',50,77,80,10,'Poster')],{height:1200,color:'#205448'}),
  preset('Blank canvas','blank empty start from scratch',['blank'],pair('','')),
  preset('Friday feeling','animated happy confetti party celebration gif',['joy'],[...pair('THAT FRIDAY','FEELING'),makeLayer('confetti',{size:.95})],{animated:true,duration:2}),
  preset('Double take','animated text surprise shocked reveal gif',['shock'],[Object.assign(caption('WAIT...',50,12,90,20),{last:10}),Object.assign(caption('WHAT?',50,87,88,20),{first:11,effect:'pop'})],{animated:true,duration:2})
]
export function fresh(preset=catalog[0]) {return structuredClone(preset.scene)}
export function grid(s) {
  const n=s.panels.length,cols=Math.min(n,s.columns),rows=Math.ceil(n/cols)
  const gap=s.gap/1000*Math.min(s.width,s.height)
  const w=s.width*(100-s.left-s.right-2*s.margin)/100-gap*(cols-1)
  const h=s.height*(100-s.top-s.bottom-2*s.margin)/100-gap*(rows-1)
  if(w<cols || h<rows) throw new Error('Reduce the margins or gap so each panel has room.')
  return s.panels.map((_,i)=>{
    const col=i%cols,row=Math.floor(i/cols)
    const split=s.split/100
    const dx=cols===2?col*split:col/cols,dy=rows===2?row*split:row/rows
    return {x:(s.left+s.margin)/100+(dx*w+gap*col)/s.width,
      y:(s.top+s.margin)/100+(dy*h+gap*row)/s.height,
      w:w*(cols===2?(col?1-split:split):1/cols)/s.width,
      h:h*(rows===2?(row?1-split:split):1/rows)/s.height}
  })
}
export const builtin=id=>id==='blank' || moods.includes(id)
export function matching(entry,query) {
  const words=entry.tags.split(/\s+/)
  return query.toLowerCase().trim().split(/\s+/).every(q=>entry.tags.includes(q) ||
    q.length>3 && words.some(w=>{
      let i=0,j=0,diff=0
      while(i<q.length && j<w.length) {
        if(q[i]===w[j]) {i++;j++}
        else {
          if(++diff>1) return false
          if(q.length>=w.length) i++
          if(w.length>=q.length) j++
        }
      }
      return diff+q.length-i+w.length-j<=1
    }))
}
