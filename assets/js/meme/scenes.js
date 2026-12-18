// Original vector scenes keep the same edges on a thumbnail and a full-size export.
export const moods=['shock','sleep','smug','joy','panic','glare']
const inks=['#ffb15b','#a5c9ec','#ffa575','#ffcd5d','#ece7de','#b5a4ee']
const skies=['#73c5ba','#7774b6','#f29485','#72c2de','#f7bd52','#9cbccc']
const pen='#292335',white='#fff7dc'
export function scene(c,id,x,y,w,h) {
  const i=Math.max(0,moods.indexOf(id)),fur=inks[i]
  const asleep=id==='sleep',smug=id==='smug',joy=id==='joy',panic=id==='panic',glare=id==='glare'
  c.save()
  c.fillStyle=skies[i]
  c.fillRect(x,y,w,h)
  c.translate(x+w/2,y+h/2)
  const k=Math.min(w/520,h/365)
  c.scale(k,k)
  c.lineJoin=c.lineCap='round'
  function path(d,fill,weight=6,color=pen) {
    const p=new Path2D(d)
    if (fill) {c.fillStyle=fill;c.fill(p)}
    if (weight) {c.strokeStyle=color;c.lineWidth=weight;c.stroke(p)}
  }
  function oval(x,y,a,b,fill,weight=0) {
    c.beginPath()
    c.ellipse(x,y,a,b,0,0,Math.PI*2)
    c.fillStyle=fill
    c.fill()
    if (weight) {c.lineWidth=weight;c.strokeStyle=pen;c.stroke()}
  }
  c.save()
  c.globalAlpha=.16
  for(let n=0;n<20;n++) {
    c.rotate(Math.PI/10)
    path('M0 0L-70 -1000H70Z','#ffffff',0)
  }
  c.restore()
  for(const [sx,sy,r] of [[-202,-62,.8],[190,-92,1.1],[-177,34,.5],[171,40,.7],[-155,-111,.35],[219,-39,.42]]) {
    c.save();c.translate(sx,sy);c.scale(r,r)
    path('M0-26Q2-3 19 0Q2 3 0 26Q-2 3-19 0Q-2-3 0-26Z',white,2.8)
    c.restore()
  }
  // Desk and a long curled tail
  path('M-107 112Q-152 117-168 77C-192 21-259 44-239 79C-228 94-210 74-201 95Q-178 149-85 148Z',fur)
  path('M-5000 100H5000V5000H-5000Z','#cb7351')
  path('M-5000 119H5000',null,4,'#f4ab76')
  oval(-5,126,242,19,'#9f513f')
  path('M-110 111Q-109-9 0-5Q101-8 115 111Z',fur)
  c.save()
  c.rotate(asleep?.16:smug?-.09:panic?.08:0)
  path('M-115-36Q-128-110-114-132Q-101-145-49-96Q-9-110 45-97Q96-141 111-133Q127-115 116-35C162 100-147 100-115-36Z',fur,7)
  path('M-103-70L-106-114L-68-89ZM104-69L104-114L68-88Z','#ef8578',3)
  path('M-29-99L-19-76M-4-101L-1-72M21-98L18-81',null,9,'#6a40386b')
  oval(-1,23,61,33,white)
  for(const s of [-1,1]) {
    c.save();c.scale(s,1)
    oval(83,16,18,8,'#f18078')
    path('M99 6l41-9M102 18l45 6M97 28l37 14',null,4)
    if(asleep || smug) path('M22-29Q52-7 79-33',null,8)
    else if(joy) path('M24-20Q49-59 78-22',null,8)
    else {
      oval(49,-26,36,34,'#fffefa',5)
      oval(glare?45:42,-22,panic?7:15,panic?11:23,pen)
      if(!panic) oval(38,-33,5,6,'white')
      if(glare) path('M4-17L86-45L79-67H9Z',fur,0)
      if(glare) path('M8-18L86-45',null,9)
      else path('M25-69Q42-82 64-75',null,5)
    }
    c.restore()
  }
  path('M-9-3Q0-7 9-3L1 5Z','#de766b',4)
  if(asleep || smug || glare) path('M0 6Q-4 21-18 12M0 6Q8 22 23 8',null,5)
  else {
    path(joy?'M-27 9Q0 19 27 9Q0 69-27 9Z':'M-14 31C-18-1 19-1 14 31Q1 41-14 31Z',pen,3)
    oval(0,29,10,5,'#ff8490')
  }
  if(panic) path('M100-77Q126-38 102-38Q78-40 100-77Z','#81deff',4)
  c.restore()
  oval(-102,97,35,22,fur,5)
  oval(106,97,35,22,fur,5)
  path('M-104 38Q-108 29-96 29H92Q105 29 101 42L87 120H-87Z','#51668b',6)
  path('M-99 39L94 39',null,4,'#94b1cd')
  path('M-107 115H107V122Q107 128 96 128H-96Q-107 128-107 122Z','#bdcfe2',5)
  oval(-1,80,10,8,white)
  for(const [dx,dy] of [[-12,70],[-4,65],[5,65],[12,71]]) oval(dx,dy,3.6,4.7,white)
  path('M192 79C242 69 240 111 191 109',null,15)
  path('M192 79C242 69 240 111 191 109',null,7,white)
  path('M144 70H204L197 114Q194 127 174 127Q151 126 150 113Z',white,5)
  path('M163 55C144 37 180 37 163 14M183 58C165 42 202 39 184 22',null,5,white)
  c.restore()
}
