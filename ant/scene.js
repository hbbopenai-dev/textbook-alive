/* 正交投影。相机只在能同时看见两张选定面的范围内转动。 */
(function () {
  "use strict";
  const {frame,lerp} = AntGeometry;
  const tau = 2*Math.PI;
  const ink = "#233f42", coral = "#db4121", jade = "#086a63";
  const rad = deg => deg*Math.PI/180;
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  const add = (a,b,k=1) => a.map((v,i) => v+b[i]*k);
  const unit = ([x,y]) => [x/(Math.hypot(x,y)||1),y/(Math.hypot(x,y)||1)];
  const vec = (a,b) => add(b,a,-1);
  const smooth = t => t*t*(3-2*t);

  function project(world, route, w,h, open, yaw, pitch, margin) {
    const t = smooth(open), a=rad(yaw*(1-t)), e=rad(pitch*(1-t));
    // 宽屏上长边横放。只转相机，模型中的 EF 和 P 固定不动。
    const landscape = (w-2*margin)/(h-2*margin) > 1;
    const roll = (landscape === (route.p+route.q > route.r)) ? Math.PI/2*t : 0;
    function view([x,y,z]) {
      const u = x*Math.cos(a)+z*Math.sin(a);
      const v = (x*Math.sin(a)-z*Math.cos(a))*Math.sin(e)-y*Math.cos(e);
      return [u*Math.cos(roll)-v*Math.sin(roll),u*Math.sin(roll)+v*Math.cos(roll)];
    }
    const vertices = ['A','C','E','F','D','B'].map(k => view(world[k]));
    // 右侧底边随其余四面一同淡出。
    if (open<.2) vertices.push(view([route.r,0,route.q]));
    const bounds = [0,1].map(i => {
      const a = vertices.map(v => v[i]);
      return [Math.min(...a), Math.max(...a)];
    });
    const scale = Math.max(.1,Math.min(...bounds.map(([lo,hi],i) => ([w,h][i]-2*margin)/(hi-lo))));
    const offset = bounds.map(([lo,hi],i) => ([w,h][i]-(lo+hi)*scale)/2);
    return v => add(offset,view(v),scale);
  }

  function paperGrain() {
    const tile = document.createElement('canvas');
    tile.width=tile.height=160;
    const g=tile.getContext('2d'), data=g.createImageData(160,160);
    let seed=17;
    for (let i=0; i<data.data.length; i+=4) {
      seed=(seed*16807)%2147483647;
      data.data[i]=79; data.data[i+1]=52; data.data[i+2]=23;
      data.data[i+3]=seed%37;
    }
    g.putImageData(data,0,0);
    return tile;
  }

  function ant(c, [x,y], angle, size, gait) {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(size,size);
    c.lineCap="round"; c.lineJoin="round";
    const black="#282527";
    function oval(x,y,rx,ry,fill=black,a=0) {
      c.fillStyle=fill; c.beginPath(); c.ellipse(x,y,rx,ry,a,0,tau); c.fill();
    }
    c.shadowColor="#462c1944"; c.shadowOffsetY=2*size; c.shadowBlur=2.5*size;
    c.strokeStyle=black; c.lineWidth=2;
    for (let d of [-1,1]) {
      for (let j of [-1,0,1]) {
        const f = d*Math.cos(gait+j*Math.PI)*2;
        c.beginPath(); c.moveTo(j*4,0);
        c.lineTo(j*9+f,d*(9-Math.abs(j)));
        c.lineTo(j*12+f*2,d*(16-3*Math.abs(j)));
        c.lineTo(j*12+2+f*2,d*(16-3*Math.abs(j))); c.stroke();
      }
      c.beginPath(); c.moveTo(16,d*3); c.quadraticCurveTo(20,d*10,25,d*11); c.stroke();
      oval(25,d*11,1.9,1.9);
    }
    oval(-13,0,11,8.6); oval(-1,0,7.5,6.2); oval(12,0,9.6,9.4);
    c.shadowColor="transparent";
    oval(-15,-4,5,1.8,"#6e6454",-.22);
    oval(0,-2,2.8,1.5,"#685f54");
    for(let d of [-1,1]) {
      oval(15,3.9*d,3.2,2.4,"#fffdf2");
      oval(16.1,4*d,1.55,1.5);
    }
    c.restore();
  }

  class Scene {
    constructor(canvas) {
      this.canvas=canvas;
      this.c=canvas.getContext("2d");
      this.stock=this.c.createPattern(paperGrain(),"repeat");
    }
    paint({route,open=0,yaw=29,pitch=27,cover=false,path="surface",walk=0,showMath=false,showP=false,proof=false}) {
      const c=this.c, el=this.canvas, w=el.clientWidth,h=el.clientHeight;
      if (!w||!h) return;
      const dpr=clamp(window.devicePixelRatio,1,3);
      if (el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)) {
        el.width=Math.round(w*dpr); el.height=Math.round(h*dpr);
      }
      c.setTransform(dpr,0,0,dpr,0,0); c.clearRect(0,0,w,h);
      c.lineJoin="round"; c.lineCap="round";
      const k=clamp(Math.min(w/390,h/280),.72,1.12);
      const world=frame(route,open);
      const screen=project(world, route,w,h,open,yaw,pitch,(cover?39:proof?34:42)*k);
      const {p,q,r}=route;
      const [A,C,E,F,D,B,P]=["A","C","E","F","D","B","P"].map(key=>screen(world[key]));
      const G=screen([r,0,q]),H=screen([0,0,q]),J=screen([r,p,q]);
      const side=[C,G,J,F],front=[A,C,F,E],top=[E,F,B,D];
      const outline="#674525";
      function trace(arr,close=false) {
        c.beginPath();
        arr.forEach((v,i)=> i? c.lineTo(...v):c.moveTo(...v));
        if(close) c.closePath();
      }
      function line(arr,color,width=1.5,dash=[]) {
        trace(arr); c.lineWidth=width; c.strokeStyle=color; c.setLineDash(dash); c.stroke(); c.setLineDash([]);
      }
      function poly(arr,fill) { trace(arr,true); c.fillStyle=fill; c.fill(); }
      function dot(a,radius,color) { c.beginPath(); c.arc(...a,radius,0,tau); c.fillStyle=color; c.fill() }
      function text(a,content,{color=ink,size=19,serif=false,halo=5}={}) {
        c.save(); c.textBaseline="middle"; c.textAlign="center";
        c.font=(serif?"italic bold ":"bold ")+Math.round(size*Math.max(.8,k))+"px Georgia, 'Times New Roman', serif";
        c.strokeStyle="#fffef4"; c.lineWidth=halo; c.strokeText(content,...a);
        c.fillStyle=color; c.fillText(content,...a); c.restore();
      }
      const flat=open>.999, inside=path==="inside";
      const outer=clamp(1-open*5,0,1);
      if(outer>0) {
        c.save(); c.globalAlpha=outer;
        c.shadowColor="#593e2463"; c.shadowBlur=16*k*dpr; c.shadowOffsetY=8*k*dpr;
        poly([A,C,G,H],"#85623a39"); c.restore();
      }
      c.save(); if (inside) c.globalAlpha=.34;
      function paper(pts,c1,c2) {
        const grad=c.createLinearGradient(...pts[3], ...pts[1]);
        grad.addColorStop(0,c1); grad.addColorStop(1,c2);
        poly(pts,grad); poly(pts,this.stock);
        const center=lerp(pts[0],pts[2],.5);
        const inset=pts.map(pt=>lerp(pt,center,.031));
        line([...inset,inset[0]],"#fffbe577",1.2);
        line([...pts,pts[0]],outline,1.65*k);
      }
      if (outer>0) {
        c.save(); c.globalAlpha*=outer;
        paper.call(this,side,proof?"#f7c074":"#ca8746",proof?"#f5b970":"#b4763d");
        // 侧面的瓦楞纹路
        for(let i=.04;i<.99;i+=.035) line([lerp(C,G,i),lerp(F,J,i)],"#69390524",.9);
        c.restore();
      }
      if (open>0) {
        c.save(); c.shadowColor="#4d42335e"; c.shadowBlur=10*dpr*k; c.shadowOffsetY=4*dpr*k;
        poly([A,C,F,B,D,E],"#906b3e67"); c.restore();
      }
      paper.call(this,front,proof?"#bce2ed":"#f3ca85",proof?"#94cddd":"#dda357");
      paper.call(this,top,proof?"#ffdc9c":"#fff0b1",proof?"#f6b358":"#f6ce81");
      if (!proof) {
        // 封箱纸带跟随所在面做同一刚性变换。
        const at=(u,v) => lerp(lerp(E,F,u),lerp(D,B,u),v);
        const tape=[at(0,.385),at(1,.385),at(1,.585),at(0,.585)];
        poly(tape,"#fff6d489"); line([tape[0],tape[1]],"#b67d382e",1);
        line([at(0,.485),at(1,.485)],"#87592661",1.1);
        line([tape[2],tape[3]],"#fff9dfab",1);
        if(outer>0) {
          c.save(); c.globalAlpha*=outer;
          const band=(u,v)=>lerp(lerp(F,J,u),lerp(C,G,u),v);
          poly([band(.385,0), band(.585,0),band(.585,.24),band(.54,.21),band(.5,.25),band(.46,.21),band(.385,.25)],"#fce9b175");
          c.restore();
        }
        // 箱面印刷标记
        const x=vec(A,C),y=vec(A,E);
        if (Math.hypot(...x)>64 && Math.hypot(...y)>48 && Math.hypot(...x)<3.4*Math.hypot(...y)) {
          c.save(); c.transform(x[0],x[1],y[0],y[1],A[0],A[1]);
          c.fillStyle="#82451886";
          c.fillRect(.79,.113,.14,.018);
          for(let s of [.828,.89]) {
            c.fillRect(s-.009,.15,.018,.105);
            poly([[s-.026,.23],[s,.309],[s+.026,.23]],"#82451886");
          }
          c.restore();
        }
      }
      c.restore();
      if (inside || proof) {
        line([A,H,G],ink,1.3,[4,5]); line([H,D],ink,1.3,[4,5]);
      }
      if(showP || open>0 || proof) {
        line([E,F],"#fffced",4*k);
        line([E,F],jade,2.4*k,[6*k,4*k]);
      }
      if (proof) line([E,F,C],jade,3);
      if (flat && showMath) {
        line([A,C,F,B],jade,3.4*k);
        const x=unit(vec(C,A)), y=unit(vec(C,B));
        const a=add(C,x,12*k), b=add(C,y,12*k);
        line([a,add(a,y,12*k),b],jade,1.8*k);
      }
      // 标尺始终在所标的面外。打开时，第二段的标尺从底棱移到上面外沿。
      function measure(a,b,n,toward,offset=21) {
        const dir=unit(vec(a,b)), normal=[-dir[1],dir[0]];
        if(normal[0]*toward[0]+normal[1]*toward[1]<0) { normal[0]*=-1; normal[1]*=-1; }
        const u=add(a,normal,offset*k),v=add(b,normal,offset*k);
        line([u,v],"#485d59",1);
        for(const pt of [u,v]) line([add(pt,normal,-4*k),add(pt,normal,4*k)],"#485d59",1.2);
        const label=lerp(u,v,.5);
        text(label,n+(cover&&Math.hypot(...vec(a,b))>58?" cm":""),{size:cover?17:19,halo:6*k});
      }
      if(!proof) {
        measure(A,C,r,vec(E,A),24);
        measure(A,E,p,vec(C,A),24);
        if(open===0) measure(C,G,q,vec(F,C),24);
        else measure(E,D,q,vec(F,E),24);
      }
      function vertexLabel(pt,str,dir,color) {
        const x=add(pt,dir,k);
        text([clamp(x[0],13,w-13),clamp(x[1],13,h-13)],str,{color,size:22,serif:true});
      }
      if(cover) {
        c.save(); c.strokeStyle="#493829a6"; c.lineWidth=2*k; c.setLineDash([2*k,7*k]);
        c.beginPath(); c.moveTo(A[0]-120*k,A[1]+18*k);
        c.bezierCurveTo(A[0]-56*k,A[1]+59*k,A[0]-89*k,A[1]-29*k,A[0]-53*k,A[1]+6*k);
        c.bezierCurveTo(A[0]-36*k,A[1]+32*k,A[0]-98*k,A[1]+29*k,A[0]-20*k,A[1]+10*k);
        c.stroke(); c.restore();
      }
      let legs=[world.A,world.P,world.B], t=walk, walker=world.at;
      if(path==="edge") {
        legs=[world.A,world.C,world.F,world.B];
        const L=p+q+r;
        walker=t=> t*L<=r ? lerp(legs[0],legs[1],t*L/r)
          : t*L<=r+p ? lerp(legs[1],legs[2],(t*L-r)/p) : lerp(legs[2],legs[3],(t*L-r-p)/q);
      }
      if(path==="surface"||path==="edge"||inside) {
        const pts = inside ? [A,B] : legs.map(screen);
        line(pts,"#fffbe9e8",5.9*k);
        line(pts,coral,3.5*k,inside||cover||t<1?[7*k,6*k]:[]);
        if (inside) {
          const xy=lerp(A,B,.5);
          dot(xy,13*k,coral);
          for(const d of [-1,1]) line([add(xy,[-5,5*d],k),add(xy,[5,-5*d],k)],"#fff",2.8*k);
        } else if (t>0) {
          const progress=path==="edge"?[0,r/(p+q+r),(r+p)/(p+q+r),1]:[0,route.cross,1];
          line([...pts.filter((_,i)=>progress[i]<t),screen(walker(t))],coral,3.6*k);
        }
      }
      if(showP||proof) {
        dot(P,6*k,"#fffdf3"); dot(P,4*k,jade);
        const along=unit(vec(E,F)),normal=unit(vec(A,E));
        const side = -1;
        const distance=Math.abs(walk-route.cross)<.085?30:19;
        vertexLabel(P,"P",add(along.map(x=>x*side*distance*.82),normal,-side*distance),jade);
      }
      dot(A,5.7*k,"#fffdf3"); dot(A,4*k,ink);
      dot(B,5.7*k,"#fffdf3"); dot(B,4*k,coral);
      if (!proof) {
        c.save(); c.translate(...B); c.scale(k,k);
        line([[0,0],[0,-33]],ink,2.4); dot([0,-34],2.1,ink);
        poly([[1,-33],[24,-27],[1,-19]],"#e54423");
        line([[2,-32],[21,-27]],"#ff8967",1.5); c.restore();
      }
      const pos=screen(walker(t)), tangent=vec(screen(walker(Math.max(0,t-.012))),screen(walker(Math.min(1,t+.012))));
      if(!proof) ant(c,pos,Math.atan2(tangent[1],tangent[0]),k*(cover?1.12:.89),walk*27*Math.PI);
      // 较长的展开图转为横向时，左上角和右下角各留出一块空白。
      vertexLabel(A,"A",A[1]<C[1]-5*k&&A[1]<E[1]+10*k?[-29,-26]:[-30,28],ink);
      vertexLabel(B,"B",walk>.8?[31,21]:flat&&B[1]>A[1]?[24,14]:[23,5],coral);
    }
  }
  window.AntScene=Scene;
})();
