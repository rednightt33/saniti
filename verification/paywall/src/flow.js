/* EDGE Money Flow (the name the user gave on 2027-01-02 to what the Terminal now calls Trapped Buyers and Trade Flow): one made-up
   stock for every drawing of options 11 to 20. Bars: how much of the last 50 days' buying is at a loss, counted from the made-up
   prices; line: the size of a buy order over that of a sell order, drawn. */
const MF=(()=>{const r=rnd('money flow 7'),N=200,C=[],O=[],H=[],L=[],W=[];
 const key=[[0,96],[.1,100],[.25,99],[.34,113],[.4,110],[.46,101],[.5,104],[.57,86],[.6,89],[.645,78],[.69,80],[.73,79],[.79,91],[.82,89],[.89,106],[.91,104],[.95,115],[.975,111],[1,108]];
 const at=t=>{let i=1;while(key[i][0]<t)i++;const[a,b]=[key[i-1],key[i]],u=(t-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*(u*u*(3-2*u))};
 for(let i=0;i<N;i++){const c=at(i/(N-1))+(r()-.5)*1.7,o=i?C[i-1]+(r()-.5)*.5:c-.4;C.push(c);O.push(o);H.push(Math.max(c,o)+r()*1.1);L.push(Math.min(c,o)-r()*1.1);W.push(.5+r())}
 const trap=C.map((c,i)=>{let a=0,b=0;for(let j=Math.max(0,i-49);j<=i;j++){const k=W[j]*(.35+.65*(j-i+49)/49);b+=k;if((C[j]+O[j])/2>c)a+=k}return 100*a/b});
 const bump=(i,m,s,h)=>h*Math.exp(-((i-m)**2)/(2*s*s));let n=0;const size=C.map((_,i)=>{n=n*.72+(r()-.5)*.13;return 1.1+n+bump(i,104,3,.3)+bump(i,137,3.2,.52)+bump(i,189,2.6,.42)});
 return{N,C,O,H,L,trap,size,F:56}})();
/* a stack of panes sharing one time axis. parts: price, trap, size; from/to: which days; on: days drawn in full, the others faint; marks: [day, text] */
function mf({w=420,h=260,parts=['price','trap'],from=MF.F,to=MF.N-1,on,marks=[],gap=14,axis=1,label=1,ratio={price:1.75,trap:1,size:.85}}={}){
 const ax=axis?34:0,iw=w-ax,n=to-from+1,X=i=>(i-from+.5)*iw/n,bw=Math.max(1.2,iw/n*.68),tot=parts.reduce((s,p)=>s+ratio[p],0),lab=label?15:0;let y=0,s='';const box={};
 const free=h-gap*(parts.length-1)-lab*(parts.length-(parts[0]==='price'?1:0));
 const days=Array.from({length:n},(_,k)=>from+k),dim=i=>on&&!(i>=on[0]&&i<=on[1])?' opacity=".22"':'';
 for(const p of parts){const ph=free*ratio[p]/tot,top=y+(p==='price'?0:lab);
  if(label&&p!=='price')s+=`<text x="0" y="${top-5}" class="l">${p==='trap'?'Buyers at a loss':w<400?'Order size':'Size of buy orders against sell orders'}</text>`;
  if(p==='price'){const a=Math.min(...days.map(i=>MF.L[i]))-1,b=Math.max(...days.map(i=>MF.H[i]))+1,Y=v=>top+(b-v)/(b-a)*ph;box.price=Y;
   if(axis)for(const v of [80,90,100,110])if(v>a&&v<b)s+=`<path d="M0 ${Y(v).toFixed(1)}H${iw}" class="g"/><text x="${w}" y="${(Y(v)+3.5).toFixed(1)}" text-anchor="end">${(v*30).toLocaleString('en-US')}</text>`;
   for(const i of days){const u=MF.C[i]>=MF.O[i],c=`var(--${u?'up':'down'})`;s+=`<g${dim(i)}><path d="M${X(i).toFixed(1)} ${Y(MF.H[i]).toFixed(1)}V${Y(MF.L[i]).toFixed(1)}" stroke="${c}"/><rect x="${(X(i)-bw/2).toFixed(1)}" y="${Y(Math.max(MF.O[i],MF.C[i])).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,Math.abs(Y(MF.O[i])-Y(MF.C[i]))).toFixed(1)}" fill="${c}"/></g>`}}
  if(p==='trap'){const Y=v=>top+(100-v)/100*ph;box.trap=Y;for(const i of days){const v=MF.trap[i],a=Y(Math.max(v,50)),b=Y(Math.min(v,50));s+=`<rect x="${(X(i)-bw/2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(.8,b-a).toFixed(1)}" class="${v>=90?'r2':v>=50?'r1':v>10?'g1':'g2'}"${dim(i)}/>`}
   s+=`<path d="M0 ${Y(50).toFixed(1)}H${iw}" class="m"/>`;if(axis)for(const v of [90,50,10])s+=`<text x="${w}" y="${(Y(v)+3.5).toFixed(1)}" text-anchor="end">${v}%</text>`}
  if(p==='size'){const Y=v=>top+(1.75-v)/.9*ph,P=days.map((i,k)=>(k?'L':'M')+X(i).toFixed(1)+' '+Y(MF.size[i]).toFixed(1)).join('');box.size=Y;s+=`<path d="${P}L${X(to).toFixed(1)} ${Y(1).toFixed(1)}L${X(from).toFixed(1)} ${Y(1).toFixed(1)}Z" class="sa"/><path d="M0 ${Y(1).toFixed(1)}H${iw}" class="m"/><path d="${P}" class="sl"/>`;if(axis)for(const v of [1.5,1])s+=`<text x="${w}" y="${(Y(v)+3.5).toFixed(1)}" text-anchor="end">${v.toFixed(1)}\u00d7</text>`}
  y=top+ph+gap}
 for(const[i,t]of marks){const a=box.price?box.price(MF.L[i])+5:0,b=box.size?box.size(MF.size[i])-4:h;s+=`<path d="M${X(i).toFixed(1)} ${a.toFixed(1)}V${b.toFixed(1)}" class="mk"/><circle cx="${X(i).toFixed(1)}" cy="${(a+13).toFixed(1)}" r="9" class="mc"/><text x="${X(i).toFixed(1)}" y="${(a+17).toFixed(1)}" text-anchor="middle" class="mt">${t}</text>`}
 return `<svg class="mf" viewBox="0 0 ${w} ${h}" role="img" aria-label="Sample chart of EDGE Money Flow">${s}</svg>`}
