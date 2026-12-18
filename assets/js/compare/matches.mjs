// Return ordered pairs of equal entries. Clip identical ends before building
// the edit graph. A shared work budget also covers comparisons inside lines.
export function matches(a,b,budget) {
  const pairs=[]
  function align(i,j,n,m,depth) {
    while(i<n && j<m && a[i]===b[j]) pairs.push([i++,j++])
    const end=n
    while(i<n && j<m && a[n-1]===b[m-1]) {n--;m--}
    if(i<n && j<m && budget.left>0) {
      const path=shortest(a,b,i,j,n,m,budget)
      if(path) {
        for(const pair of path) pairs.push(pair)
      } else if(depth<3) {
        // Large rewrites can have a very long edit path. Split them at
        // reliable common lines, leaving unmatched regions as replacements.
        const stops=anchors(a,b,i,j,n,m)
        for(const [x,y] of stops) {
          align(i,j,x,y,depth+1)
          pairs.push([x,y])
          i=x+1
          j=y+1
        }
        if(stops.length) align(i,j,n,m,depth+1)
        else budget.coarse=true
      } else budget.coarse=true
    } else if(i<n && j<m) budget.coarse=true
    while(n<end) pairs.push([n++,m++])
  }
  align(0,0,a.length,b.length,0)
  return pairs
}

// Myers' furthest-reaching paths. Store only the active diagonals for
// backtracking, and bound the trace independently of the input length.
function shortest(a,b,i,j,n,m,budget) {
  const width=n-i,height=m-j
  const limit=Math.min(320,width+height)
  if(Math.abs(width-height)>limit) return null
  const trace=[]
  for(let d=0;d<=limit;d++) {
    const row=new Int32Array(d+1),last=trace[d-1]
    for(let p=0;p<=d;p++) {
      if(--budget.left<0) return null
      const k=2*p-d
      let x=d===0?0:advance(last,p,d)?last[p-1]+1:last[p]
      let y=x-k
      while(x<width && y<height && a[i+x]===b[j+y]) {x++;y++}
      row[p]=x
      if(x>=width && y>=height) {
        const result=[]
        for(let step=d;step>0;step--) {
          const prev=trace[step-1]
          const right=advance(prev,p,step)
          if(right) p--
          const px=prev[p],py=px-(2*p-step+1)
          while(x>px && y>py) result.push([i+--x,j+--y])
          x=px
          y=py
        }
        return result.reverse()
      }
    }
    trace.push(row)
  }
  return null
}
const advance=(last,p,d)=>p>0 && (p===d || last[p-1]>=last[p])

function anchors(a,b,i,j,n,m) {
  const unique=new Map(),seen=new Set(),points=[]
  for(let x=i;x<n;x++) unique.set(a[x],unique.has(a[x])?-1:x)
  for(let y=j;y<m;y++) {
    const x=unique.get(b[y])
    if(!(x>=0)) continue
    if(seen.has(x)) unique.set(b[y],-1)
    else {points.push([x,y]);seen.add(x)}
  }
  // Longest increasing subsequence of the shared unique entries.
  const tails=[]
  for(const pair of points) {
    if(unique.get(a[pair[0]])===-1) continue
    let lo=0,hi=tails.length
    while(lo<hi) {
      const mid=(lo+hi)>>1
      if(tails[mid].pair[0]<pair[0]) lo=mid+1
      else hi=mid
    }
    tails[lo]={pair,previous:tails[lo-1]}
  }
  const result=[]
  for(let item=tails.at(-1);item;item=item.previous) result.push(item.pair)
  return result.reverse()
}
