(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const canvas = $("#scene"), scene = new AntScene(canvas), pair = new AntScene($("#pair"));
  const original = [3,5,6], variant = [2,3,12];
  const titles = all(".steps li > button").map(b => b.lastChild.textContent);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x,min,max) => Math.max(min, Math.min(max,x));
  const ease = t => t*t*(3-2*t);
  const s = {step:0, dims:original, routes:[], id:0, path:"none", open:0, walk:0,
    yaw:29, pitch:27, quiz:false, chosen:null, solved:false};
  let snapshot, order=[], drag;
  const selected=()=>s.routes[s.id];
  const minSquare=()=>Math.min(...s.routes.map(r=>r.d2));
  const best=()=>s.routes.filter(r=>r.d2===minSquare());
  const controls=()=>!s.quiz && s.step>0;
  const setIcon=(id,icon,label)=>{
    $(id+" use").setAttribute("href","#"+icon);
    $(id+" span").textContent=label;
  };
  const resetView=()=>{s.yaw=29;s.pitch=27};
  function focusIfHidden() {
    if (document.activeElement===document.body && !s.quiz) $("#next").focus({preventScroll:true});
  }
  function render() {
    const {open,walk,path,yaw,pitch}=s;
    scene.paint({route:selected(), open,walk,path,yaw,pitch,
      showP:controls()||s.solved, showMath:(controls()&&s.step>=2)||s.solved});
    $("#open").value=Math.round(open*100);
    $("#open").setAttribute("aria-valuetext","已展开 "+Math.round(open*100)+"%");
    canvas.classList.toggle("flat",open===1);
    const onP=(controls()||s.solved)&&Math.abs(walk-selected().cross)<1e-7;
    const {p,q,r}=selected();
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const g=gcd(r*p,p+q);
    const ep=r*p/g+((p+q)/g===1?"":"/"+(p+q)/g);
    const hint = onP?"从靠 A 的棱端量到 P，长 "+ep+" 厘米":open===1?"两面已摊平，P 在公共棱上":open>0?"沿绿色虚线转动，两段路长不变":"拖动纸盒或用方向键旋转";
    if($("#rotateHint span").textContent!==hint) $("#rotateHint span").textContent=hint;
    $("#rotateHint .i").toggleAttribute("hidden",open>0||onP);
    $("#atP").hidden=!controls()&&!s.solved;
    $("#home").disabled=open===1;
  }
  new ResizeObserver(render).observe(canvas);

  // 各片段共用一个时钟。手动操作清空后续片段，保留当前开合角与蚂蚁位置。
  let queue=[], current=null, request=0, previous=0, autoplay=false, paused=false, ended=false;
  const busy=()=>Boolean(current||queue.length);
  function transport() {
    if (paused) setIcon("#auto","play",autoplay?"继续讲解":"继续动画");
    else if (busy()) setIcon("#auto","pause",autoplay?"暂停讲解":"暂停动画");
    else setIcon("#auto",ended?"reset":"play",ended?"重新讲解":"自动讲解");
    const walking=current?.key==="walk";
    setIcon("#run",walking&&!paused?"pause":s.walk===1?"reset":"play",
      walking&&!paused?"暂停蚂蚁":s.walk>0&&s.walk<1?"继续爬":s.walk===1?"再走一次":"蚂蚁出发");
  }
  function stop() {
    cancelAnimationFrame(request); request=0; previous=0;
    current=null; queue=[]; paused=false; autoplay=false; ended=false;
    transport();
  }
  function pause() {
    if(!busy()) return;
    paused=true; previous=0; cancelAnimationFrame(request); request=0; transport();
  }
  function resume() {
    if(!busy()) return;
    paused=false; previous=0; transport();
    if(!request) request=requestAnimationFrame(tick);
  }
  const wait=ms=>({ms});
  const turn=to=>({key:"open",to,ms:reduced.matches?0:1900});
  const crawl=(ms=3700)=>({key:"walk",to:1,ms:reduced.matches?0:ms});
  function tick(now) {
    request=0;
    if(paused) return;
    let delta=previous?Math.min(now-previous,96):0; previous=now;
    while(!current && queue.length) {
      const item=queue.shift();
      if(typeof item==="function") { item(); continue; }
      current={...item,elapsed:0};
      if(current.key) {
        current.from=s[current.key];
        current.ms*=Math.abs(current.to-current.from);
      }
      transport();
    }
    if(current) {
      current.elapsed+=delta;
      const u=current.ms?Math.min(current.elapsed/current.ms,1):1;
      if(current.key) {
        const {key,from,to}=current;
        s[key]=u===1?to:from+(to-from)*(key==="open"?ease(u):u);
        render();
      }
      if(u===1) {current=null; transport()}
    }
    if(busy()) request=requestAnimationFrame(tick);
    else {
      ended=autoplay||s.step===4; autoplay=false; previous=0; transport();
    }
  }
  function play(items,auto=false) {
    stop(); queue=items; autoplay=auto; resume();
  }

  function feedback() {
    const [a,b,c]=s.dims;
    if(s.path==="edge") return '沿棱走得通，至少要走 <b>'+a+' + '+b+' + '+c+' = '+(a+b+c)+' 厘米</b>。如果斜穿一个面，还能再短些。';
    if(s.path==="inside") return '这条直线穿过盒子内部，蚂蚁走不了。题目要求它始终贴着<b>表面</b>。';
    if(s.path==="surface") return '对，斜着爬能抄近路。红线在棱上拐了个弯，怎样才能看清它有多长？';
    return '只能沿<b>表面</b>走。试着选一条路，看看蚂蚁能不能从 A 走到 B。';
  }
  function board() {
    const {p,q,r,d2,length}=selected();
    const winners=best();
    const eq='('+p+' + '+q+')² + '+r+'²';
    const explanation=[
      feedback(),
      '摊平两个面。两点之间线段最短，线段 AB 与公共棱交于 <b>P</b>。<div>拼起 '+p+' 和 '+q+'，得到 <b>'+(p+q)+' × '+r+'</b> 的长方形。</div>',
      '直角边长为 <b>'+(p+q)+'</b> 和 <b>'+r+'</b> 厘米。设路长为 <i>d</i> 厘米。<div class="eq">d² = '+eq+'<br>　 = '+d2+'，d = '+length+'</div>',
      '换条公共棱，比较路长的平方。'+s.routes.map(o =>
        '<button class="comp'+(o.id===s.id?' focus':'')+'" data-line="'+o.id+'" aria-pressed="'+(o.id===s.id)+'"><span>'
        +(o.p+o.q)+'² + '+o.r+'² = '+o.d2+'</span><span>'+o.length+' cm</span>'+(o.d2===minSquare()?'<small>'+(winners.length>1?'并列最短':'最短')+'</small>':'')+'</button>'
        ).join(''),
      '两段红线在 <b>P</b> 接起来。折回去只改变方向，路长不变。<div class="eq">d² = '+d2+'，d = '+length+'</div>蚂蚁最少走 <b>'+length+' 厘米</b>。'+(winners.length>1?'有 '+winners.length+' 类路线并列最短。':'')
    ];
    const focus=document.activeElement?.dataset?.line;
    all(".steps li").forEach((li,i)=>{
      const on=i===s.step;
      li.className=on?"current":i<s.step?"done":"";
      const b=li.firstElementChild;
      b.setAttribute("aria-label","第 "+(i+1)+" 步，"+titles[i]);
      if(on)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
      const note=li.lastElementChild;
      note.dataset.title=titles[i];
      note.innerHTML=on?explanation[i]:"";
    });
    if(focus!==undefined) $('[data-line="'+focus+'"]')?.focus({preventScroll:true});
    $("#why").parentElement.hidden=s.step<3;
    $("#next span").textContent=["展开看看","算一算","比一比","折回验证","换题练习"][s.step];
    $("#prev").disabled=s.step===0;
    $("#announce").textContent=titles[s.step]+"。"+$(".current .note").textContent;
  }
  function routeButtons() {
    $("#routes").innerHTML=s.routes.map(({p,q,r,id})=>
      '<button data-route="'+id+'" aria-label="拼 '+p+' 和 '+q+'，公共棱长 '+r+'"><b>'+p+' + '+q+'</b><span>公共棱 '+r+'</span></button>'
    ).join("");
  }
  function refresh() {
    const [a,b,c]=s.dims;
    const question='<span class="long">封闭的长方体纸盒，三条棱长分别为</span><span class="short">纸盒的棱长为</span> <b>'+a+'、'+b+'、'+c+' 厘米</b>。蚂蚁从 A 沿<mark>表面</mark>爬到对角顶点 B，最少走多少厘米？';
    $("#question").innerHTML=question;
    $("#lecture").hidden=s.quiz; $("#quiz").hidden=!s.quiz;
    $("#resize").hidden=s.quiz;
    $("#guesses").hidden=s.quiz||s.step!==0;
    $("#hands").hidden=!controls()&&!s.solved;
    $("#testPick").hidden=!s.quiz||s.solved;
    setIcon("#change",s.quiz?"return":"pencil",s.quiz?"返回原题":"换题练习");
    all("[data-guess]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.guess===s.path));
    all("[data-route]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.route)===s.id));
    $("#routes").hidden=s.solved;
    const {p,q,r}=selected();
    canvas.setAttribute("aria-label","三维纸盒，水平棱长 "+r+"，竖棱长 "+p+"，进深 "+q+" 厘米。"+(s.path==="surface"?"路线从 A 经公共棱到 B。":""));
    if(!s.quiz) board();
    transport(); render();
  }
  function init(dims) {
    stop(); resetView();
    Object.assign(s,{dims,routes:AntGeometry.routes(dims),step:0,id:0,open:0,walk:0,path:"none",quiz:false,solved:false});
    routeButtons(); refresh();
  }
  function guess(type) {
    s.path=type; s.walk=0; refresh();
  }
  function step(index) {
    if(index===0) {s.open=0;s.id=0}
    if(index===4) {
      if(selected().d2!==minSquare()) s.id=best()[0].id;
      s.open=1;
    }
    if(index===1)s.open=0;
    if(index===2||index===3) s.open=1;
    s.step=index; s.path=index===0?"none":"surface"; s.walk=0;
    refresh();
  }
  function sequence(index) {
    if(index===1) return [turn(1)];
    if(index===4) return [wait(360),turn(0),wait(350),crawl()];
    return [];
  }
  function go(index) {
    stop(); step(index); const items=sequence(index);
    if(items.length)play(items);
  }
  function choose(id) {
    stop();
    if(s.step===4&&s.routes[id].d2!==minSquare()) s.step=3;
    s.id=id; s.walk=0; resetView(); refresh();
  }
  function lecture() {
    if(paused) return resume();
    if(busy()) return pause();
    const from=ended||s.step===4?0:s.step;
    const plan=[];
    for(let i=from;i<=4;i++) {
      plan.push(()=>step(i));
      if(i===0) {
        plan.push(()=>guess("edge"),crawl(2400),wait(1950),()=>guess("inside"),wait(3800),()=>guess("surface"),wait(3500));
      } else if(i===3) {
        for (const id of [0,1,2]) plan.push(()=>{s.id=id;refresh()},wait(id===0?3800:2800));
      } else {
        plan.push(...sequence(i),wait([0,5000,5900,0,1400][i]));
      }
    }
    resetView(); play(plan,true);
  }
  $("#auto").onclick=lecture;
  $("#guesses").onclick=e=>{
    const b=e.target.closest("[data-guess]"); if(!b)return;
    stop();guess(b.dataset.guess);
    if(s.path!=="inside") play([crawl(2800)]);
  };
  $("#routes").onclick=e=>{
    const b=e.target.closest("[data-route]"); if(b)choose(+b.dataset.route);
  };
  $("#prev").onclick=()=>go(Math.max(0,s.step-1));
  $("#next").onclick=()=>s.step===4?practice():go(s.step+1);
  $("#steps").onclick=e=>{
    const b=e.target.closest("button");
    if(!b)return;
    if(b.dataset.line!==undefined) choose(+b.dataset.line);
    else go(all(".steps li").indexOf(b.parentElement));
  };
  $("#open").oninput=e=>{stop(); s.open=e.target.valueAsNumber/100; render()};
  $("#fold").onclick=()=>play([turn(0)]);
  $("#unfold").onclick=()=>play([turn(1)]);
  $("#run").onclick=()=>{
    if(current?.key==="walk"&&!paused)return pause();
    if(current?.key==="walk"&&paused)return resume();
    if(s.walk>=1)s.walk=0;
    play([crawl()]);
  };
  $("#home").onclick=()=>{resetView();render()};
  $("#atP").onclick=()=>{stop(); s.walk=selected().cross; transport(); render()};
  $("#restart").onclick=()=>{if(s.quiz)practice();else init(s.dims)};
  $("#change").onclick=()=>s.quiz?restore():practice();
  $("#why").onclick=()=>{
    pause(); $("#proof").showModal();
    pair.paint({route:selected(),proof:true,path:"surface",showP:true});
  };
  all(".close").forEach(b=>b.onclick=()=>b.closest("dialog").close());
  $("#resize").onclick=()=>{
    pause(); all(".fields input").forEach((el,i)=>el.value=s.dims[i]); $("#sizes").showModal();
  };
  $("#sizesForm").onsubmit=e=>{
    e.preventDefault();
    const dims=all(".fields input").map(el=>el.valueAsNumber).sort((a,b)=>a-b);
    $("#sizes").close();init(dims);
  };
  $("#defaults").onclick=()=>{$("#sizes").close();init(original)};
  function rotate(x,y) {
    if(s.open===1)return;
    s.yaw=clamp(x,6,71); s.pitch=clamp(y,10,61); render();
  }
  canvas.onpointerdown=e=>{
    if(s.open===1||!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,a:s.yaw,b:s.pitch};
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    rotate(drag.a+(e.clientX-drag.x)*.43,drag.b-(e.clientY-drag.y)*.4);
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    const d={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,5],ArrowDown:[0,-5],Home:[29-s.yaw,27-s.pitch]}[e.key];
    if(!d||s.open===1)return;
    e.preventDefault(); rotate(s.yaw+d[0],s.pitch+d[1]);
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  document.addEventListener("keydown",e=>{
    if(e.code!=="Space"||e.repeat||s.quiz||$("dialog[open]")||e.target.closest("button,a,input"))return;
    e.preventDefault();lecture();
  });

  // 独立练习只显示展开图和输入框。提交正确后才把新题的实际路线放回模型。
  function miniNet({p,q,r}) {
    const scale=Math.min(68/(p+q),42/r), w=(p+q)*scale,h=r*scale,x=(74-w)/2,y=(48-h)/2;
    return '<svg viewBox="0 0 74 48" aria-hidden="true"><g transform="translate('+x+' '+y+')"><rect width="'+w+'" height="'+h+'" fill="#fce3a9"/><path d="M'+p*scale+' 0v'+h+'" stroke-dasharray="2 3"/><path d="M0 '+h+'L'+w+' 0" stroke="#ca4927" stroke-width="2.2"/></g></svg>';
  }
  function practice() {
    stop();
    if(!s.quiz) snapshot={...s};
    resetView();
    Object.assign(s,{quiz:true,chosen:null,solved:false,step:0,walk:0,open:0,id:0,dims:variant,routes:AntGeometry.routes(variant),path:"none"});
    // 首次打乱时把正确答案移出第一位；重做轮换排列。
    const choices=[[1,2,0],[1,0,2],[2,0,1],[2,1,0],[0,2,1],[0,1,2]];
    const next=choices.filter(o=>order.length?o[0]!==order[0]&&o.indexOf(0)!==order.indexOf(0):o[0]!==0);
    order=next[Math.floor(Math.random()*next.length)];
    $("#nets").innerHTML=order.map(id=>{
      const o=s.routes[id];
      return '<button type="button" data-pick="'+id+'" aria-pressed="false">'+miniNet(o)+'<span>'+(o.p+o.q)+' × '+o.r+'</span></button>';
    }).join("");
    $("#answer").value=""; $("#feedback").textContent="";
    $("#answering").hidden=false; $("#challenge").hidden=true;$("#reason").hidden=false;$("#algebra").hidden=true;
    refresh();
    if(matchMedia("(max-width:900px)").matches)window.scrollTo(0,0);
  }
  $("#nets").onclick=e=>{
    const b=e.target.closest("[data-pick]");if(!b)return;
    s.chosen=+b.dataset.pick;
    all("[data-pick]").forEach(btn=>btn.setAttribute("aria-pressed",btn===b));
    $("#feedback").textContent="";
  };
  function grade() {
    const val=$("#answer").value.trim().replace(/[０-９]/g,v=>v.normalize("NFKC")).replace(/\s*(厘米|cm)$/i,"");
    const n=Number(val),chosen=s.routes[s.chosen];
    if(!val && !chosen)return "先选一张展开图，再填上你算出的路长。";
    if(n===17)return "17 厘米是沿三条棱走的距离。蚂蚁还能在面上斜着走，试试展开图的对角线。";
    if(val==="√157"||Math.abs(n-Math.sqrt(157))<.05||n===12.5)return "这条直线穿过了盒子。先拼起两条棱，再在展开图上用勾股定理。";
    if(n===169||val==="13²"||val==="13^2")return "你算出的是路长的平方，还要开平方才能得到路长。";
    if(!chosen)return "还差一步，请选出与你的算法对应的展开图。";
    if(chosen.d2!==minSquare())return "这张图的对角线可以走。算算另两张图的长和宽的平方和，找出更小的一个。";
    if(!val)return "已选好图，填上这张图的对角线长吧。";
    if((!/^\d+(\.\d+)?$/.test(val)||n!==13)&&val!=="√169")return "展开图选对了。把长和宽分别平方后相加，再开平方。";
    return "";
  }
  $("#quiz").onsubmit=e=>{
    e.preventDefault(); if(s.solved)return;
    const message=grade();
    if(message) {$("#feedback").textContent=message;return}
    s.solved=true; s.id=s.chosen; s.path="surface";
    $("#feedback").innerHTML="答对了！拼起 2 和 3，留下 12。<p class='eq'>5² + 12² = 169 = 13²</p>最短路长 <b>13 厘米</b>。";
    $("#challenge").hidden=false; $("#answering").hidden=true;
    refresh();play([turn(1)]); $("#reason").focus({preventScroll:true});
  };
  function restore() {
    stop(); Object.assign(s,snapshot); routeButtons();refresh();
    if(matchMedia("(max-width:900px)").matches)window.scrollTo(0,0);
  }
  $("#reason").onclick=()=>{$("#algebra").hidden=false;$("#reason").hidden=true};
  $("#retry").onclick=practice;
  $("#toLesson").onclick=()=>{restore();go(2);focusIfHidden()};
  init(original);
})();
