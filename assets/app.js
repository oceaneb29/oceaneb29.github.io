/* Site de révisions biomed : moteur commun aux pages.
   Les contenus sont dans data/matieres.js (liste des matières et chapitres)
   et data/<matiere>/<chapitre>.js (le contenu d'un chapitre). */
(function(){
"use strict";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// Mise en forme légère : **gras**, *italique*, `terme`, retours à la ligne
const fmt = s => esc(s).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\*([^*]+)\*/g,"<em>$1</em>").replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\n/g,"<br>");
const plain = s => String(s??"").replace(/\*\*|\*|`/g,"");
const shuffle = a => {a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const params = new URLSearchParams(location.search);
const LETTERS = "ABCDEFGH";
const ISSUES = "https://github.com/oceaneb29/oceaneb29.github.io/issues/new";
const issueUrl = (title,body) => ISSUES+"?title="+encodeURIComponent(title)+"&body="+encodeURIComponent(body);

// ---------- Thème clair / sombre ----------
try{const t=localStorage.getItem("theme"); if(t) document.documentElement.dataset.theme=t;}catch{}
function themeButton(){
  const b=$("#themeBtn"); if(!b) return;
  const cur=()=>document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
  const paint=()=>{b.textContent=cur()==="dark"?"☀️":"🌙"; b.title=cur()==="dark"?"Mode clair":"Mode sombre";};
  b.onclick=()=>{const n=cur()==="dark"?"light":"dark"; document.documentElement.dataset.theme=n; try{localStorage.setItem("theme",n);}catch{} paint();};
  paint();
}

// ---------- Progression (gardée sur l'appareil) + répétition espacée ----------
const key = (m,c) => `biomed:${m}/${c}`;
const store = {
  get(m,c){try{return JSON.parse(localStorage.getItem(key(m,c))||"{}");}catch{return {};}},
  set(m,c,v){try{localStorage.setItem(key(m,c),JSON.stringify(v));}catch{}}
};
const DAY = 86400000;
const today = () => Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/DAY);
// Boîtes de Leitner : une question réussie revient de plus en plus tard, une question ratée revient le jour même
const INTERVALS = [0,1,3,7,16,35];
function nextScore(prev,score){
  let box = prev && prev.box!==undefined ? prev.box : (prev && prev.last>=3 ? 1 : 0);
  box = score>=3 ? Math.min(box+1,INTERVALS.length-1) : 0;
  return {last:score, best:Math.max(score,prev?prev.best:0), box, due:today()+INTERVALS[box]};
}
const isDue = s => !!s && (s.due===undefined ? s.last<3 : s.due<=today());
function recordScore(m,c,qid,score){ const s=store.get(m,c); s[qid]=nextScore(s[qid],score); store.set(m,c,s); return s; }
function dueCount(m,c){ return Object.values(store.get(m,c)).filter(isDue).length; }
// Maîtrise d'un chapitre : moyenne des dernières notes, questions non tentées = 0
function chapterMastery(m,c,nbQuestions){
  const s=store.get(m,c); const ids=Object.keys(s);
  if(!ids.length || !nbQuestions) return null;
  return Math.min(100,Math.round(100*ids.reduce((a,id)=>a+s[id].last,0)/(nbQuestions*4)));
}
function masteryClass(p){return p>=75?"good":p>=45?"mid":"low";}

// ---------- Chargement des chapitres ----------
const loaded = {};
window.CHAPITRE = data => { loaded.__last = data; };
function loadChapter(m,c){
  const k=m+"/"+c; if(loaded[k]) return Promise.resolve(loaded[k]);
  return new Promise((ok,ko)=>{
    const s=document.createElement("script");
    s.src=`data/${encodeURIComponent(m)}/${encodeURIComponent(c)}.js`;
    s.onload=()=>{loaded[k]=expand(loaded.__last||{}); loaded.__last=null; ok(loaded[k]);};
    s.onerror=()=>ko(new Error("Chapitre introuvable : "+k));
    document.head.append(s);
  });
}
// Ajoute aux questions du chapitre : « légende le schéma » (figures à 4 repères ou plus) et les cas cliniques
function expand(D){
  const Q=(D.questions||[]).slice();
  (D.figures||[]).forEach(f=>{
    const L=figLabels(f); if(L.length<4 || f.noQuiz) return;
    L.forEach((l,i)=>{
      const others=shuffle(L.filter((x,j)=>j!==i && x!==l)).slice(0,3);
      Q.push({id:`fig-${f.id}-${i}`, t:f.t, fig:f, pin:i, q:`Schéma « ${f.title} » : que désigne le repère **?**`, choices:[l,...others], answer:0, gen:true});
    });
  });
  (D.cases||[]).forEach(c=>Q.push({id:`cas-${c.id}`, t:c.t, case:c, q:c.q, pts:c.pts, model:c.answer, gen:true}));
  const terms=(D.terms||[]).map(t=>Object.assign({},t,D.clin&&D.clin[t.id]?{clin:D.clin[t.id]}:{}));
  return Object.assign({},D,{questions:Q,terms});
}
const figLabels = f => (f.labels||[]).map(l=>typeof l==="string"?l:l.text);
const matieres = () => window.MATIERES || [];
const findMatiere = id => matieres().find(m=>m.id===id);

// ---------- Schémas et images ----------
// mode : "learn" (tout visible), "memo" (repères numérotés, légende cachée), "quiz" (un seul repère en « ? »)
let figUid = 0;
function figureHTML(f,mode,pin){
  const L=figLabels(f);
  const isSvg=!!f.svg;
  const uid = ++figUid;
  const stage = isSvg ? f.svg.replace(/(id="|url\(#)(ah[AB]?)/g,(m,a,b)=>a+b+"-"+uid) : `<img src="${esc(f.img)}" alt="${esc(f.alt||f.title)}" loading="lazy">`;
  let pins="";
  if(!isSvg && f.labels) pins=f.labels.map((l,i)=>{
    if(mode==="quiz" && i!==pin) return "";
    return `<span class="pin${mode==="quiz"?" hl":""}" style="left:${l.x}%;top:${l.y}%">${mode==="quiz"?"?":i+1}</span>`;
  }).join("");
  const legend = L.length && (mode==="memo" || (!isSvg && mode==="learn"))
    ? `<ol class="legend${mode==="memo"?" memo":""}">${L.map(l=>mode==="memo"?`<li><button class="btn ghost reveal-l">Voir</button><span hidden>${fmt(l)}</span></li>`:`<li>${fmt(l)}</li>`).join("")}</ol>` : "";
  return `<figure class="fig" data-mode="${mode}"${pin!==undefined?` data-pin="${pin}"`:""}>
    <div class="fig-stage${isSvg?" is-svg":""}">${stage}${pins}</div>
    ${mode==="quiz"?"":`<figcaption><strong>${esc(f.title)}</strong>${f.caption?` · ${fmt(f.caption)}`:""}${f.credit?`<span class="credit">${fmt(f.credit)}</span>`:""}</figcaption>`}
    ${mode==="quiz"?"":legend}
  </figure>`;
}
// Après insertion : dans un schéma SVG, les étiquettes <text data-l="i"> deviennent des numéros ou « ? »
function bindFigure(el){
  const fig=el.matches&&el.matches("figure.fig")?el:el.querySelector("figure.fig"); if(!fig) return;
  const mode=fig.dataset.mode, pin=fig.dataset.pin!==undefined?+fig.dataset.pin:undefined;
  fig.querySelectorAll("svg [data-l]").forEach(t=>{
    const i=+t.getAttribute("data-l");
    if(mode==="memo"){ t.textContent=String(i+1); t.classList.add("num"); }
    else if(mode==="quiz" && i===pin){ t.textContent="?"; t.classList.add("ask"); }
  });
  fig.querySelectorAll(".reveal-l").forEach(b=>b.onclick=()=>{b.nextElementSibling.hidden=false;b.remove();});
}

// ======================================================
// Moteur de quiz (chapitre et examen)
// ======================================================
// opts : label(q) → texte en haut à gauche ; report(q) → lien de signalement ; record(q,score) ; end(session)
function Quiz(box,opts){
  let queue=[], qi=0, session=[], stopped=false;
  const stateClass=s=>s>=3?"s-good":s>=2?"s-mid":"s-low";
  function start(q){ queue=q; qi=0; session=[]; stopped=false; render(); }
  function stop(){ if(stopped) return; stopped=true; opts.end(session, queue.length); }
  function render(){
    if(stopped) return;
    if(qi>=queue.length){ stop(); return; }
    const q=queue[qi];
    const head=`<div class="qmeta"><span>${esc(opts.label(q))}</span><span>Question ${qi+1} / ${queue.length}${opts.report?` · <a class="report" target="_blank" rel="noopener" href="${opts.report(q)}" title="Signaler une erreur dans cette question">⚠️ Signaler</a>`:""}</span></div>
      ${q.case?`<div class="case-text"><span class="label">🩺 Cas clinique</span>${fmt(q.case.text)}</div>`:""}
      <p class="qtext">${fmt(q.q)}</p>${q.fig?figureHTML(q.fig,"quiz",q.pin):""}`;
    if(q.choices) renderQcm(q,head); else renderOpen(q,head);
    if(q.fig) bindFigure(box);
    if(opts.onRender) opts.onRender(qi,queue.length);
  }
  const nextBtn=()=>`<div class="actions"><button class="btn" id="next">${qi+1<queue.length?"Question suivante":"Voir le résultat"}</button></div>`;
  function bindNext(){ const n=box.querySelector("#next"); n.onclick=()=>{qi++;render();}; n.focus({preventScroll:true}); }
  function done(q,score,extra){ opts.record(q,score); session.push(Object.assign({q,score},extra||{})); }

  // QCM : une ou plusieurs bonnes réponses (answer = liste d'indices)
  function renderQcm(q,head){
    const answer=[].concat(q.answer); const multi=answer.length>1||q.multi;
    const order=q.keepOrder?q.choices.map((_,i)=>i):shuffle(q.choices.map((_,i)=>i));
    const picked=new Set();
    box.innerHTML=head+`<p class="note">${multi?"Plusieurs réponses possibles.":"Une seule réponse."}</p>
      <div class="choices">${order.map((ci,k)=>`<button class="choice" data-i="${ci}" aria-pressed="false"><span class="k">${LETTERS[k]}</span><span>${fmt(q.choices[ci])}</span></button>`).join("")}</div>
      <div class="actions"><button class="btn" id="check" ${multi?"":"hidden"}>Valider</button></div><div id="result"></div>`;
    const btns=[...box.querySelectorAll(".choice")];
    btns.forEach(b=>b.onclick=()=>{
      const i=+b.dataset.i;
      if(multi){ picked.has(i)?picked.delete(i):picked.add(i); b.setAttribute("aria-pressed",String(picked.has(i))); }
      else { picked.clear(); picked.add(i); check(); }
    });
    box.querySelector("#check").onclick=()=>{ if(picked.size) check(); };
    function check(){
      btns.forEach(b=>{const i=+b.dataset.i; b.disabled=true;
        if(answer.includes(i)) b.classList.add("right"); else if(picked.has(i)) b.classList.add("wrong");});
      box.querySelector("#check").hidden=true;
      const exact=answer.length===picked.size&&answer.every(i=>picked.has(i));
      let score;
      if(exact) score=4;
      else if(multi){ const err=[...picked].filter(i=>!answer.includes(i)).length+answer.filter(i=>!picked.has(i)).length; score=err===1?2:0; }
      else score=0;
      done(q,score,{picked:[...picked]});
      if(opts.deferred){ btns.forEach(b=>b.classList.remove("right","wrong")); btns.forEach(b=>{if(picked.has(+b.dataset.i)) b.setAttribute("aria-pressed","true");});
        box.querySelector("#result").innerHTML=`<p class="note">Réponse enregistrée. La correction sera donnée à la fin.</p>`+nextBtn(); bindNext(); return; }
      box.querySelector("#result").innerHTML=`<div class="result ${stateClass(score)}"><h4>${exact?"Juste":score?"Presque : une erreur":"Faux"}</h4>${q.expl?`<p>${fmt(q.expl)}</p>`:""}</div>`+nextBtn();
      bindNext();
    }
  }
  // Question ouverte : on rédige, puis on coche les points présents
  function renderOpen(q,head){
    box.innerHTML=head+`<label for="answer" class="label">Ta réponse</label>
      <textarea id="answer" placeholder="Rédige ta réponse, ou dis-la à voix haute, puis compare."></textarea>
      <div class="actions"><button class="btn" id="compare">Comparer avec la correction</button></div><div id="result"></div>`;
    box.querySelector("#compare").onclick=()=>{
      box.querySelector("#compare").disabled=true;
      const pts=q.pts||[]; const res=box.querySelector("#result");
      res.innerHTML=`<div class="model"><span class="label">Réponse modèle</span><p>${fmt(q.model||"")}</p></div>
        ${pts.length?`<div class="result"><h4>Coche ce que tu avais</h4><div class="selfcheck">${pts.map((p,i)=>`<label><input type="checkbox" data-pt="${i}"> <span>${fmt(p)}</span></label>`).join("")}</div>
        <div class="actions"><button class="btn" id="validate">Valider</button></div></div>`:
        `<div class="actions"><button class="btn ghost" data-s="0">Je ne savais pas</button><button class="btn ghost" data-s="2">À moitié</button><button class="btn" data-s="4">Je savais</button></div>`}`;
      const fin=score=>{
        done(q,score);
        res.insertAdjacentHTML("beforeend",`<div class="result ${stateClass(score)}"><h4>${score} / 4</h4></div>`+nextBtn());
        res.querySelectorAll(".btn:not(#next), input").forEach(b=>b.disabled=true);
        bindNext();
      };
      if(pts.length) res.querySelector("#validate").onclick=()=>fin(Math.round(4*res.querySelectorAll("[data-pt]:checked").length/pts.length));
      else res.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>fin(+b.dataset.s));
    };
  }
  return {start,stop};
}
function sessionSummary(session){
  const total=session.reduce((s,x)=>s+x.score,0), max=session.length*4;
  const pct=max?Math.round(100*total/max):0, sur6=max?Math.round(6*total/max*4)/4:0;
  return {pct, sur6:String(sur6).replace(".",","), weak:session.filter(x=>x.score<3)};
}

// ======================================================
// Accueil
// ======================================================
function pageAccueil(){
  const box=$("#matieres");
  if(!matieres().length){ box.innerHTML=`<div class="empty">Aucune matière pour l'instant. Les cours arrivent bientôt.</div>`; return; }
  box.innerHTML = matieres().map(m=>{
    const n=(m.chapitres||[]).length;
    const ms=(m.chapitres||[]).map(c=>chapterMastery(m.id,c.id,c.nbQuestions)).filter(x=>x!==null);
    const avg=ms.length?Math.round(ms.reduce((a,b)=>a+b,0)/n):null;
    return `<a class="tile" href="matiere.html?m=${encodeURIComponent(m.id)}" style="--c:${esc(m.color||"")}">
      <span class="em">${esc(m.emoji||"📘")}</span>
      <h2>${esc(m.name)}</h2>
      <p>${esc(m.desc||"")}</p>
      <div class="meta"><span>${n} chapitre${n>1?"s":""}</span><span>${avg===null?"pas encore commencé":avg+" % maîtrisé"}</span></div>
      <div class="mini-track"><div style="width:${avg||0}%"></div></div>
    </a>`;
  }).join("");

  // À réviser aujourd'hui (répétition espacée)
  let due=0; matieres().forEach(m=>(m.chapitres||[]).forEach(c=>due+=dueCount(m.id,c.id)));
  $("#today").innerHTML=`<div class="today-card">
    <div><strong>${due?`${due} question${due>1?"s":""} à réviser aujourd'hui`:"Rien à réviser aujourd'hui"}</strong>
    <p class="note">${due?"Les questions ratées reviennent tout de suite, les réussies de plus en plus tard (1, 3, 7, 16 puis 35 jours).":"Fais des séries dans les chapitres : les questions reviendront ici au bon moment."}</p></div>
    <div class="actions">${due?`<a class="btn" href="examen.html?due=1">Réviser</a>`:""}<a class="btn ghost" href="examen.html">🎯 Examen blanc</a></div></div>`;

  // Recherche dans tous les chapitres (chargés à la première frappe)
  const input=$("#search"), out=$("#results"); let all=null;
  input.addEventListener("input", async ()=>{
    const q=input.value.trim().toLowerCase();
    if(q.length<2){out.innerHTML="";return;}
    if(!all){
      all=[]; out.innerHTML=`<p class="note">Recherche…</p>`;
      await Promise.all(matieres().flatMap(m=>(m.chapitres||[]).map(async c=>{
        try{ const d=await loadChapter(m.id,c.id);
          (d.terms||[]).forEach(t=>all.push({m,c,kind:"",name:t.name,txt:plain(t.name+" "+(t.def||"")+" "+(t.list||[]).join(" ")+" "+(t.ex||"")).toLowerCase(),id:t.id}));
          (d.figures||[]).forEach(f=>all.push({m,c,kind:"Schéma",name:f.title,txt:plain(f.title+" "+(f.caption||"")+" "+figLabels(f).join(" ")).toLowerCase(),id:f.id}));
          (d.cases||[]).forEach(x=>all.push({m,c,kind:"Cas clinique",name:x.title,txt:plain(x.title+" "+x.text).toLowerCase(),id:"cas-"+x.id}));
        }catch{}
      })));
    }
    const words=input.value.trim().toLowerCase().split(/\s+/);
    const hits=all.filter(x=>words.every(w=>x.txt.includes(w))).sort((a,b)=>(b.name.toLowerCase().includes(words[0]))-(a.name.toLowerCase().includes(words[0]))).slice(0,25);
    out.innerHTML=hits.length?hits.map(h=>`<a href="chapitre.html?m=${encodeURIComponent(h.m.id)}&c=${encodeURIComponent(h.c.id)}#${encodeURIComponent(h.id)}">${h.kind?`<span class="tag tag-k">${h.kind}</span> `:""}${esc(plain(h.name))}<small>${esc(h.m.name)} · ${esc(h.c.name)}</small></a>`).join(""):`<p class="note">Rien trouvé pour « ${esc(input.value)} ».</p>`;
  });
}

// ======================================================
// Page d'une matière
// ======================================================
function pageMatiere(){
  const m=findMatiere(params.get("m"));
  if(!m){ $("#main").innerHTML=`<div class="empty">Matière introuvable. <a href="index.html">Retour à l'accueil</a></div>`; return; }
  document.title=m.name+" · Révisions";
  $("#crumb").textContent=m.name;
  $("#mTitle").textContent=(m.emoji?m.emoji+" ":"")+m.name;
  $("#mDesc").textContent=m.desc||"";
  const due=(m.chapitres||[]).reduce((s,c)=>s+dueCount(m.id,c.id),0);
  $("#mActions").innerHTML=`<a class="btn" href="examen.html?m=${encodeURIComponent(m.id)}">🎯 Examen blanc sur la matière</a>${due?`<a class="btn ghost" href="examen.html?due=1&m=${encodeURIComponent(m.id)}">Réviser (${due} à revoir)</a>`:""}`;
  const ch=m.chapitres||[];
  $("#chapitres").innerHTML = ch.length ? ch.map((c,i)=>{
    const p=chapterMastery(m.id,c.id,c.nbQuestions);
    return `<a class="tile" style="--c:${esc(m.color||"")}" href="chapitre.html?m=${encodeURIComponent(m.id)}&c=${encodeURIComponent(c.id)}">
      <span class="eyebrow">Chapitre ${i+1}</span>
      <h3>${esc(c.name)}</h3>
      ${c.desc?`<p>${esc(c.desc)}</p>`:""}
      <div class="meta"><span>${c.nbQuestions||0} questions</span>${p===null?"<span>à commencer</span>":`<span class="mastery ${masteryClass(p)}">${p} %</span>`}</div>
      <div class="mini-track"><div style="width:${p||0}%"></div></div>
    </a>`;}).join("") : `<div class="empty">Pas encore de chapitre dans cette matière.</div>`;
}

// ======================================================
// Page d'un chapitre : Apprendre / Cartes / S'interroger / Bilan
// ======================================================
async function pageChapitre(){
  const m=findMatiere(params.get("m")); const cId=params.get("c");
  const cMeta=m&&(m.chapitres||[]).find(c=>c.id===cId);
  if(!cMeta){ $("#main").innerHTML=`<div class="empty">Chapitre introuvable. <a href="index.html">Retour à l'accueil</a></div>`; return; }
  let D; try{ D=await loadChapter(m.id,cId); }catch(e){ $("#main").innerHTML=`<div class="empty">${esc(e.message)}</div>`; return; }
  const THEMES=D.themes||[], TERMS=D.terms||[], QUESTIONS=D.questions||[], TABLES=D.tables||[], FIGURES=D.figures||[], CASES=D.cases||[];
  document.title=cMeta.name+" · "+m.name;
  const crumbM=$("#crumbM"); crumbM.textContent=m.name; crumbM.href="matiere.html?m="+encodeURIComponent(m.id);
  $("#cTitle").textContent=cMeta.name; $("#cEyebrow").textContent=m.name; $("#cIntro").innerHTML=fmt(D.intro||cMeta.desc||"");
  if(D.source) $("#cSource").innerHTML=`<span class="label">Source</span>${fmt(D.source)}`;
  const chapLabel=`${m.name} › ${cMeta.name}`;
  const chapRef=`Matière : ${m.name}\nChapitre : ${cMeta.name} (${m.id}/${cId})\nPage : ${location.href}\n\n`;
  $("#cReport").innerHTML=`<a class="report" target="_blank" rel="noopener" href="${issueUrl("Erreur · "+chapLabel, chapRef+"Ce qui ne va pas :\n\nLa bonne réponse / correction :\n")}">⚠️ Signaler une erreur dans ce chapitre</a>`;

  let scores=store.get(m.id,cId);
  const themeOf=id=>THEMES.find(t=>t.id===id)||{name:"Général"};
  function themeMastery(tid){
    const qs=QUESTIONS.filter(q=>q.t===tid); if(!qs.length) return null;
    const done=qs.filter(q=>scores[q.id]); if(!done.length) return null;
    return Math.round(100*done.reduce((s,q)=>s+scores[q.id].last,0)/(qs.length*4));
  }
  const badge=tid=>{const p=themeMastery(tid); return p===null?"":`<span class="mastery ${masteryClass(p)}">${p} % maîtrisé</span>`;};

  // Onglets
  const views=["apprendre","cartes","interro","bilan"];
  $$("nav.tabs button").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
  function show(v){
    $$("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===v)));
    views.forEach(x=>{$("#view-"+x).hidden=x!==v;});
    if(v==="bilan") renderBilan(); if(v==="cartes") startCards();
  }

  // ----- Apprendre -----
  let filter="all";
  function renderFilters(){
    const f=$("#filters"); f.innerHTML="";
    if(THEMES.length<2) return;
    [{id:"all",name:"Tout"},...THEMES].forEach(t=>{
      const b=document.createElement("button"); b.className="chip"; b.textContent=t.name;
      b.setAttribute("aria-pressed",String(filter===t.id));
      b.onclick=()=>{filter=t.id;renderFilters();renderCards();};
      f.append(b);
    });
  }
  function renderCards(){
    const box=$("#cards"); box.innerHTML="";
    const hide=$("#hideDefs").checked;
    const groups=THEMES.length?THEMES:[{id:undefined,name:"",sub:""}];
    groups.filter(t=>filter==="all"||filter===t.id).forEach(t=>{
      if(t.name){
        const h=document.createElement("h2"); h.className="theme-title"; h.innerHTML=esc(t.name)+" "+badge(t.id); box.append(h);
        if(t.sub){const p=document.createElement("p"); p.className="theme-sub"; p.textContent=t.sub; box.append(p);}
      }
      FIGURES.filter(f=>f.t===t.id).forEach(f=>{
        const w=document.createElement("div"); w.id=f.id; w.innerHTML=figureHTML(f,hide?"memo":"learn"); bindFigure(w); box.append(w);
      });
      TERMS.filter(x=>x.t===t.id).forEach(x=>{
        const c=document.createElement("article"); c.className="card"+(hide?" hidden-def":""); if(x.id) c.id=x.id;
        c.innerHTML=`<h3>${esc(x.name)}</h3>
          <button class="btn ghost reveal">Voir la réponse</button>
          ${x.def?`<p class="def">${fmt(x.def)}</p>`:""}
          ${x.list?`<ul>${x.list.map(l=>`<li>${fmt(l)}</li>`).join("")}</ul>`:""}
          ${x.img?`<img src="${esc(x.img)}" alt="${esc(x.imgAlt||x.name)}" loading="lazy">`:""}
          ${x.ex?`<p class="ex"><span class="label">Exemple</span>${fmt(x.ex)}</p>`:""}
          ${x.clin?`<p class="clin"><span class="label">En clinique</span>${fmt(x.clin)}</p>`:""}
          ${x.trap?`<p class="trap"><span class="label">À retenir</span>${fmt(x.trap)}</p>`:""}`;
        c.querySelector(".reveal").onclick=()=>c.classList.remove("hidden-def");
        box.append(c);
      });
      TABLES.filter(tb=>tb.t===t.id).forEach(tb=>{
        if(tb.title){const h=document.createElement("h3"); h.className="theme-sub"; h.innerHTML=`<strong>${esc(tb.title)}</strong>`; box.append(h);}
        const w=document.createElement("div"); w.className="tablewrap";
        w.innerHTML=`<table><thead><tr>${tb.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${
          tb.rows.map(r=>`<tr>${r.map((cell,i)=>`<td>${i>0&&hide?'<button class="btn ghost reveal-cell">Voir</button><span hidden>':''}${fmt(cell)}${i>0&&hide?'</span>':''}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
        w.querySelectorAll(".reveal-cell").forEach(b=>b.onclick=()=>{b.nextElementSibling.hidden=false;b.remove();});
        box.append(w);
      });
      CASES.filter(x=>x.t===t.id).forEach(x=>{
        const c=document.createElement("article"); c.className="card case hidden-def"; c.id="cas-"+x.id;
        c.innerHTML=`<span class="label">🩺 Cas clinique</span><h3>${esc(x.title)}</h3><p>${fmt(x.text)}</p><p><strong>${fmt(x.q)}</strong></p>
          <button class="btn ghost reveal">Voir la réponse</button><div class="def model"><span class="label">Réponse</span><p>${fmt(x.answer)}</p></div>`;
        c.querySelector(".reveal").onclick=()=>c.classList.remove("hidden-def");
        box.append(c);
      });
    });
    if(location.hash){const el=document.getElementById(decodeURIComponent(location.hash.slice(1))); if(el) el.scrollIntoView();}
  }
  $("#hideDefs").addEventListener("change",renderCards);

  // ----- Cartes (flashcards sur les notions) -----
  let deck=[], di=0, flipped=false;
  function startCards(){ deck=shuffle(TERMS.filter(t=>t.def||t.list)); di=0; flipped=false; renderFlash(); }
  function renderFlash(){
    const box=$("#flashbox");
    if(!deck.length){box.innerHTML=`<p class="note">Pas de notion dans ce chapitre.</p>`;return;}
    if(di>=deck.length){box.innerHTML=`<div class="qbox"><p>Paquet terminé (${deck.length} cartes).</p><div class="actions"><button class="btn" id="fAgain">Remélanger</button></div></div>`; $("#fAgain").onclick=startCards; return;}
    const x=deck[di];
    box.innerHTML=`<div class="qmeta"><span>${esc(themeOf(x.t).name)}</span><span>Carte ${di+1} / ${deck.length}</span></div>
      <div class="flash" id="flash" role="button" tabindex="0" aria-label="Retourner la carte">
        <div class="front">${esc(x.name)}</div>
        ${flipped?`<div class="back">${x.def?`<p>${fmt(x.def)}</p>`:""}${x.list?`<ul style="text-align:left">${x.list.map(l=>`<li>${fmt(l)}</li>`).join("")}</ul>`:""}</div>`:`<div class="hint">Dis la définition, puis touche la carte pour vérifier</div>`}
      </div>
      <div class="actions">${flipped?`<button class="btn ghost" id="fRedo">À revoir</button><button class="btn" id="fOk">Je savais</button>`:`<button class="btn" id="fFlip">Retourner</button>`}</div>`;
    const flip=()=>{flipped=true;renderFlash();};
    $("#flash").onclick=()=>{if(!flipped)flip();};
    $("#flash").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&!flipped){e.preventDefault();flip();}};
    if(!flipped) $("#fFlip").onclick=flip;
    else {
      $("#fOk").onclick=()=>{di++;flipped=false;renderFlash();};
      $("#fRedo").onclick=()=>{deck.push(deck[di]);di++;flipped=false;renderFlash();};
    }
  }

  // ----- S'interroger -----
  let qmode="exam";
  const quiz=Quiz($("#qbox"),{
    label:q=>themeOf(q.t).name,
    report:q=>issueUrl("Erreur question "+q.id+" · "+chapLabel, chapRef+"Question ("+q.id+") : "+plain(q.q)+"\n\nCe qui ne va pas :\n\nLa bonne réponse :\n"),
    record:(q,score)=>{ scores=recordScore(m.id,cId,q.id,score); },
    end:renderSessionEnd
  });
  function renderModes(){
    const box=$("#qmodes"); box.innerHTML="";
    const due=QUESTIONS.filter(q=>isDue(scores[q.id])).length;
    [{id:"exam",name:`Série (${Math.min(10,QUESTIONS.length)} questions)`},...(THEMES.length>1?THEMES.filter(t=>QUESTIONS.some(q=>q.t===t.id)).map(t=>({id:t.id,name:t.name})):[]),{id:"weak",name:`À réviser${due?` (${due})`:""}`},{id:"new",name:"Jamais vues"}].forEach(o=>{
      const b=document.createElement("button"); b.className="chip"; b.textContent=o.name;
      b.setAttribute("aria-pressed",String(qmode===o.id));
      b.onclick=()=>{qmode=o.id;renderModes();startQueue();};
      box.append(b);
    });
  }
  function startQueue(){
    let pool;
    if(qmode==="exam") pool=shuffle(QUESTIONS).slice(0,10);
    else if(qmode==="weak") pool=shuffle(QUESTIONS.filter(q=>isDue(scores[q.id])));
    else if(qmode==="new") pool=shuffle(QUESTIONS.filter(q=>!scores[q.id]));
    else pool=shuffle(QUESTIONS.filter(q=>q.t===qmode));
    if(!QUESTIONS.length){$("#qbox").innerHTML=`<p>Pas encore de questions pour ce chapitre.</p>`;return;}
    if(!pool.length){$("#qbox").innerHTML=qmode==="new"?`<p>Tu as déjà vu toutes les questions de ce chapitre. 👏</p>`:`<p>Rien à réviser aujourd'hui dans ce chapitre. Les questions réussies reviendront dans quelques jours. Lance une série pour t'entraîner quand même.</p>`;return;}
    quiz.start(pool);
  }
  function renderSessionEnd(session){
    const s=sessionSummary(session);
    $("#qbox").innerHTML=`<p class="label">Résultat de la série</p>
      <div class="score-big">${s.pct} %</div>
      <p class="note">Soit environ ${s.sur6} / 6.</p>
      ${s.weak.length?`<p><strong>À retravailler :</strong></p><ul>${s.weak.map(x=>`<li>${fmt(x.q.q)}</li>`).join("")}</ul>`:`<p>Tout est juste dans cette série. 🎉</p>`}
      <div class="actions"><button class="btn" id="again">Nouvelle série</button><button class="btn ghost" id="toWeak">Revoir mes erreurs</button></div>`;
    $("#again").onclick=startQueue;
    $("#toWeak").onclick=()=>{qmode="weak";renderModes();startQueue();};
    renderModes();
  }

  // ----- Bilan -----
  function renderBilan(){
    const done=QUESTIONS.filter(q=>scores[q.id]); const box=$("#bilan");
    if(!done.length){box.innerHTML=`<p>Pas encore de réponses. Va dans « S'interroger » : ta maîtrise par thème s'affichera ici.</p>`;return;}
    const p=chapterMastery(m.id,cId,QUESTIONS.length);
    const due=QUESTIONS.filter(q=>isDue(scores[q.id])).length;
    box.innerHTML=`<p class="label">Maîtrise du chapitre</p><div class="score-big">${p} %</div>
      <p class="note">${done.length} questions tentées sur ${QUESTIONS.length}. Les questions pas encore tentées comptent pour 0. ${due?`${due} à réviser aujourd'hui.`:"Rien à réviser aujourd'hui."}</p>
      <div class="bars">${THEMES.filter(t=>QUESTIONS.some(q=>q.t===t.id)).map(t=>{const x=themeMastery(t.id);
        return `<div class="bar"><span class="name">${esc(t.name)}</span><div class="track"><div class="fill" style="width:${x??0}%"></div></div><span>${x===null?"–":x+" %"}</span></div>`;}).join("")}</div>
      <div class="actions"><button class="btn ghost" id="reset">Effacer ma progression</button></div>
      <p class="note" id="resetConfirm" hidden>Touche encore une fois pour confirmer.</p>`;
    let armed=false;
    $("#reset").onclick=()=>{if(!armed){armed=true;$("#resetConfirm").hidden=false;return;} scores={};store.set(m.id,cId,scores);renderBilan();renderCards();renderModes();};
  }

  renderFilters(); renderCards(); renderModes(); startQueue();
  if(!TERMS.length && !FIGURES.length) show("interro");
}

// ======================================================
// Examen blanc : réglages complets, questions de plusieurs chapitres, chrono
// ======================================================
const EXAM_KEY="biomed:examcfg";
const qType=q=>q.fig?"fig":q.case?"cas":q.choices?"qcm":"open";
const TYPES=[{id:"qcm",name:"QCM"},{id:"open",name:"Questions ouvertes"},{id:"fig",name:"Schémas à légender"},{id:"cas",name:"Cas cliniques"}];
const PRESETS={
  rapide:{name:"⚡ Rapide",desc:"10 QCM, 10 min",cfg:{n:10,types:["qcm","fig"],select:"all",timer:"perq",tval:1,correction:"now",order:"mix"}},
  partiel:{name:"📝 Conditions de partiel",desc:"40 questions, 1 min 30 chacune, correction à la fin",cfg:{n:40,types:["qcm","open","fig","cas"],select:"all",timer:"perq",tval:1.5,correction:"end",order:"mix"}},
  faibles:{name:"🎯 Mes points faibles",desc:"20 questions, les moins bien réussies d'abord",cfg:{n:20,types:["qcm","open","fig","cas"],select:"weak",timer:"none",tval:1,correction:"now",order:"mix"}},
  decouverte:{name:"🆕 Jamais vues",desc:"20 questions pas encore tentées",cfg:{n:20,types:["qcm","open","fig","cas"],select:"new",timer:"none",tval:1,correction:"now",order:"mix"}}
};
// Répartit n questions entre les chapitres selon leur poids, sans dépasser ce que chaque chapitre contient
function allocate(groups,n){
  const res=new Map(groups.map(g=>[g,0])); let left=n, active=groups.filter(g=>g.w>0&&g.pool.length);
  while(left>0 && active.length){
    const W=active.reduce((s,g)=>s+g.w,0); let given=0;
    active.forEach(g=>{ const want=Math.max(1,Math.round(left*g.w/W)); const k=Math.min(want,g.pool.length-res.get(g),left-given); res.set(g,res.get(g)+k); given+=k; });
    if(!given) break; left-=given; active=active.filter(g=>res.get(g)<g.pool.length);
  }
  return res;
}
async function pageExamen(){
  const mFilter=params.get("m"), dueMode=params.get("due")==="1";
  const subjects=mFilter?matieres().filter(m=>m.id===mFilter):matieres();
  if(!subjects.length){ $("#main").innerHTML=`<div class="empty">Matière introuvable. <a href="index.html">Retour à l'accueil</a></div>`; return; }
  if(mFilter) $("#crumbM").innerHTML=`<span>›</span><a href="matiere.html?m=${encodeURIComponent(mFilter)}">${esc(subjects[0].name)}</a>`;
  $("#eTitle").textContent=dueMode?"Réviser aujourd'hui":"Examen blanc";
  $("#eIntro").textContent=dueMode?"Les questions ratées et celles dont le délai de révision est arrivé, tous chapitres mélangés.":"Règle ton examen comme tu veux : chapitres et leur poids, types de questions, chrono, correction immédiate ou à la fin. Tes réglages sont gardés pour la prochaine fois.";
  const setup=$("#setup"), qbox=$("#qbox"), timerEl=$("#timer"), prog=$("#eprog");
  let timer=null;

  async function chapterPool(m,c,cfg){
    try{ const d=await loadChapter(m.id,c.id); const sc=store.get(m.id,c.id);
      return (d.questions||[]).filter(q=>{
        if(dueMode) return isDue(sc[q.id]);
        if(!cfg.types.includes(qType(q))) return false;
        const s=sc[q.id];
        if(cfg.select==="new") return !s;
        if(cfg.select==="wrong") return s && s.last<3;
        if(cfg.select==="due") return isDue(s);
        return true;
      }).map(q=>Object.assign({},q,{_m:m,_c:c,_s:sc[q.id]}));
    }catch{ return []; }
  }
  // Points faibles : jamais vues et ratées d'abord, un peu de hasard pour varier
  const weakSort=a=>a.map(q=>[q,(q._s?q._s.last:1.5)+Math.random()*0.9]).sort((x,y)=>x[1]-y[1]).map(x=>x[0]);

  function run(questions,cfg){
    setup.hidden=true; qbox.hidden=false; prog.hidden=false;
    const total = cfg.timer==="perq" ? Math.round(questions.length*cfg.tval*60) : cfg.timer==="total" ? Math.round(cfg.tval*60) : 0;
    let left=total;
    const quiz=Quiz(qbox,{
      deferred: cfg.correction==="end",
      label:q=>`${q._m.emoji||""} ${q._c.name}`,
      report:q=>issueUrl(`Erreur question ${q.id} · ${q._m.name} › ${q._c.name}`,`Matière : ${q._m.name}\nChapitre : ${q._c.name} (${q._m.id}/${q._c.id})\n\nQuestion (${q.id}) : ${plain(q.q)}\n\nCe qui ne va pas :\n\nLa bonne réponse :\n`),
      record:(q,score)=>recordScore(q._m.id,q._c.id,q.id,score),
      onRender:(i,n)=>{ prog.innerHTML=`<div style="width:${Math.round(100*i/n)}%"></div>`; },
      end:(session,n)=>{ clearInterval(timer); timerEl.hidden=true; prog.hidden=true; endExam(session,n,total>0&&left<=0,cfg); }
    });
    if(total){
      timerEl.hidden=false;
      const paint=()=>{const mm=Math.floor(left/60), ss=left%60; timerEl.textContent=`⏱ ${mm}:${String(ss).padStart(2,"0")}`; timerEl.classList.toggle("low",left<=60);};
      paint(); timer=setInterval(()=>{left--; paint(); if(left<=0){clearInterval(timer); quiz.stop();}},1000);
    }
    $("#quit").hidden=false; $("#quit").onclick=()=>quiz.stop();
    quiz.start(questions);
  }
  function endExam(session,n,timeUp,cfg){
    $("#quit").hidden=true;
    const s=sessionSummary(session);
    const byChap={}; session.forEach(x=>{const k=x.q._m.id+"/"+x.q._c.id; byChap[k]=byChap[k]||{m:x.q._m,c:x.q._c,t:0,n:0}; byChap[k].t+=x.score; byChap[k].n++;});
    const byType={}; session.forEach(x=>{const k=qType(x.q); byType[k]=byType[k]||{t:0,n:0}; byType[k].t+=x.score; byType[k].n++;});
    const bar=(name,t,nn)=>{const p=Math.round(100*t/(nn*4)); return `<div class="bar"><span class="name">${name}</span><div class="track"><div class="fill" style="width:${p}%"></div></div><span>${p} %</span></div>`;};
    // Correction détaillée (toujours affichée en mode « à la fin », repliée sinon)
    const review=session.map((x,i)=>{
      const q=x.q, ok=x.score>=3;
      let body="";
      if(q.choices){ const ans=[].concat(q.answer);
        body=`<ul class="rev-choices">${q.choices.map((c,ci)=>`<li class="${ans.includes(ci)?"right":(x.picked||[]).includes(ci)?"wrong":""}">${(x.picked||[]).includes(ci)?"☑":"☐"} ${fmt(c)}</li>`).join("")}</ul>${q.expl?`<p class="note">${fmt(q.expl)}</p>`:""}`; }
      else body=`<p class="note">${fmt(q.model||"")}</p>`;
      return `<details class="rev ${ok?"ok":"ko"}" ${cfg&&cfg.correction==="end"&&!ok?"open":""}><summary>${ok?"✅":x.score?"🟠":"❌"} <strong>${i+1}.</strong> ${fmt(plain(q.q)).slice(0,160)} <small class="note">· ${esc(q._c.name)}</small></summary>${q.case?`<p class="note">${fmt(q.case.text)}</p>`:""}${body}</details>`;
    }).join("");
    qbox.innerHTML=`<p class="label">${timeUp?"Temps écoulé · ":""}Résultat</p>
      <div class="score-big">${s.pct} %</div>
      <p class="note">Soit environ ${s.sur6} / 6, sur ${session.length} question${session.length>1?"s":""} répondue${session.length>1?"s":""}${session.length<n?` (${n-session.length} sans réponse, non comptées)`:""}.</p>
      ${Object.keys(byChap).length>1?`<h3 class="theme-sub"><strong>Par chapitre</strong> (du plus faible au plus fort)</h3><div class="bars">${Object.values(byChap).sort((a,b)=>a.t/a.n-b.t/b.n).map(x=>bar(`<a href="chapitre.html?m=${encodeURIComponent(x.m.id)}&c=${encodeURIComponent(x.c.id)}">${esc(x.c.name)}</a>`,x.t,x.n)).join("")}</div>`:""}
      ${Object.keys(byType).length>1?`<h3 class="theme-sub"><strong>Par type de question</strong></h3><div class="bars">${TYPES.filter(t=>byType[t.id]).map(t=>bar(t.name,byType[t.id].t,byType[t.id].n)).join("")}</div>`:""}
      <h3 class="theme-sub"><strong>Correction</strong></h3><div class="review">${review||'<p class="note">Aucune réponse.</p>'}</div>
      <div class="actions"><a class="btn" href="${esc(location.pathname+location.search)}">Nouvel examen</a>${s.weak.length?`<a class="btn ghost" href="examen.html?due=1${mFilter?"&m="+encodeURIComponent(mFilter):""}">Revoir mes erreurs</a>`:""}<a class="btn ghost" href="index.html">Accueil</a></div>`;
    window.scrollTo(0,0);
  }

  if(dueMode){
    const all=(await Promise.all(subjects.flatMap(m=>(m.chapitres||[]).map(c=>chapterPool(m,c,{})))) ).flat();
    if(!all.length){ setup.innerHTML=`<div class="empty">Rien à réviser aujourd'hui. 🎉 Reviens demain, ou lance un <a href="examen.html${mFilter?"?m="+encodeURIComponent(mFilter):""}">examen blanc</a>.</div>`; return; }
    run(shuffle(all).slice(0,40),{timer:"none",correction:"now"}); return;
  }

  // ----- Réglages -----
  let saved={}; try{ saved=JSON.parse(localStorage.getItem(EXAM_KEY)||"{}"); }catch{}
  const def={n:20,types:["qcm","open","fig","cas"],select:"all",timer:"perq",tval:1,correction:"now",order:"mix",weights:{}};
  let cfg=Object.assign({},def,saved); cfg.weights=Object.assign({},saved.weights||{});
  const wKey=(m,c)=>m+"/"+c;
  const getW=(m,c)=>{ const k=wKey(m,c); if(cfg.weights[k]!==undefined) return cfg.weights[k]; return mFilter? 2 : 0; };
  if(mFilter && !subjects[0].chapitres.some(c=>getW(mFilter,c.id)>0)) subjects[0].chapitres.forEach(c=>cfg.weights[wKey(mFilter,c.id)]=2);
  const WEIGHTS=[{v:0,n:"Exclu"},{v:1,n:"Peu"},{v:2,n:"Normal"},{v:3,n:"Beaucoup"}];

  function renderSetup(){
    setup.innerHTML=`
    <section class="panel"><h2 class="theme-title">Préréglages</h2>
      <div class="presets">${Object.entries(PRESETS).map(([k,p])=>`<button class="preset" data-p="${k}"><strong>${p.name}</strong><small>${p.desc}</small></button>`).join("")}</div>
      <p class="note">Un préréglage remplit les options ci-dessous, sans toucher aux chapitres choisis.</p></section>

    <section class="panel"><h2 class="theme-title">Chapitres et poids</h2>
      <p class="note">« Beaucoup » donne environ 3 fois plus de questions que « Peu ». « Exclu » retire le chapitre.</p>
      ${subjects.map(m=>`<fieldset class="chapset"><legend>${esc(m.emoji||"")} <strong>${esc(m.name)}</strong>
          <span class="allw">Tout : ${WEIGHTS.map(w=>`<button class="chip mini" data-allm="${esc(m.id)}" data-w="${w.v}">${w.n}</button>`).join("")}</span></legend>
        ${(m.chapitres||[]).map(c=>`<div class="wrow"><span>${esc(c.name)} <small class="note">(${c.nbQuestions||0} q.)</small></span>
          <span class="seg" role="radiogroup" aria-label="Poids de ${esc(c.name)}">${WEIGHTS.map(w=>`<button class="segb" role="radio" aria-checked="${getW(m.id,c.id)===w.v}" data-m="${esc(m.id)}" data-c="${esc(c.id)}" data-w="${w.v}">${w.n}</button>`).join("")}</span></div>`).join("")}
      </fieldset>`).join("")}
    </section>

    <section class="panel"><h2 class="theme-title">Questions</h2>
      <div class="exam-opts">
        <label>Nombre <input type="number" id="o-n" min="1" max="300" value="${cfg.n||""}" placeholder="toutes"> <label class="toggle"><input type="checkbox" id="o-all" ${cfg.n?"":"checked"}> toutes</label></label>
        <div><span class="label">Types</span>${TYPES.map(t=>`<label class="toggle"><input type="checkbox" data-type="${t.id}" ${cfg.types.includes(t.id)?"checked":""}> ${t.name}</label>`).join("")}</div>
        <label>Sélection <select id="o-select">
          <option value="all">Toutes les questions</option><option value="weak">Points faibles d'abord</option><option value="new">Jamais vues</option><option value="wrong">Déjà ratées</option><option value="due">À réviser aujourd'hui</option></select></label>
        <label>Ordre <select id="o-order"><option value="mix">Tout mélangé</option><option value="chap">Chapitre par chapitre</option></select></label>
      </div></section>

    <section class="panel"><h2 class="theme-title">Déroulement</h2>
      <div class="exam-opts">
        <label>Chrono <select id="o-timer"><option value="none">Sans chrono</option><option value="perq">Minutes par question</option><option value="total">Durée totale (minutes)</option></select>
          <input type="number" id="o-tval" min="0.25" step="0.25" value="${cfg.tval}"></label>
        <label>Correction <select id="o-corr"><option value="now">Après chaque question</option><option value="end">À la fin, comme à l'examen</option></select></label>
      </div></section>

    <div class="actions sticky-go"><button class="btn" id="go">Commencer</button><span class="note" id="setupMsg"></span></div>`;
    $("#o-select").value=cfg.select; $("#o-order").value=cfg.order; $("#o-timer").value=cfg.timer; $("#o-corr").value=cfg.correction;
    $("#o-tval").hidden=cfg.timer==="none";
    setup.querySelectorAll(".segb").forEach(b=>b.onclick=()=>{ cfg.weights[wKey(b.dataset.m,b.dataset.c)]=+b.dataset.w; save(); renderSetup(); });
    setup.querySelectorAll("[data-allm]").forEach(b=>b.onclick=()=>{ const m=findMatiere(b.dataset.allm); m.chapitres.forEach(c=>cfg.weights[wKey(m.id,c.id)]=+b.dataset.w); save(); renderSetup(); });
    setup.querySelectorAll(".preset").forEach(b=>b.onclick=()=>{ Object.assign(cfg,PRESETS[b.dataset.p].cfg); save(); renderSetup(); $("#setupMsg").textContent="Préréglage appliqué."; });
    setup.querySelectorAll("input,select").forEach(x=>x.addEventListener("change",()=>{ read(); save(); $("#o-tval").hidden=cfg.timer==="none"; if(x.id==="o-all"&&!x.checked&&!$("#o-n").value){$("#o-n").value=20;read();save();} }));
    $("#go").onclick=go;
    estimate();
  }
  function read(){
    cfg.n = $("#o-all").checked ? 0 : Math.max(1,Math.min(300,+$("#o-n").value||20));
    cfg.types=[...setup.querySelectorAll("[data-type]:checked")].map(x=>x.dataset.type);
    cfg.select=$("#o-select").value; cfg.order=$("#o-order").value; cfg.timer=$("#o-timer").value; cfg.tval=Math.max(0.25,+$("#o-tval").value||1); cfg.correction=$("#o-corr").value;
    estimate();
  }
  function save(){ try{ localStorage.setItem(EXAM_KEY,JSON.stringify(cfg)); }catch{} }
  function chosen(){ return subjects.flatMap(m=>(m.chapitres||[]).filter(c=>getW(m.id,c.id)>0).map(c=>({m,c,w:getW(m.id,c.id)}))); }
  function estimate(){
    const ch=chosen(), tot=ch.reduce((s,x)=>s+(x.c.nbQuestions||0),0);
    const n=cfg.n?Math.min(cfg.n,tot):tot;
    const dur=cfg.timer==="perq"?Math.round(n*cfg.tval):cfg.timer==="total"?cfg.tval:0;
    const msg=$("#setupMsg"); if(msg) msg.textContent=ch.length?`${ch.length} chapitre${ch.length>1?"s":""} · jusqu'à ${n} questions${dur?` · ${dur} min`:""}`:"Choisis au moins un chapitre.";
  }
  async function go(){
    read(); save();
    const ch=chosen();
    if(!ch.length){ $("#setupMsg").textContent="Choisis au moins un chapitre (poids différent de « Exclu »)."; return; }
    if(!cfg.types.length){ $("#setupMsg").textContent="Coche au moins un type de question."; return; }
    $("#setupMsg").textContent="Préparation…";
    const groups=await Promise.all(ch.map(async x=>({...x,pool:await chapterPool(x.m,x.c,cfg)})));
    groups.forEach(g=>g.pool=cfg.select==="weak"?weakSort(g.pool):shuffle(g.pool));
    const totalAvail=groups.reduce((s,g)=>s+g.pool.length,0);
    if(!totalAvail){ $("#setupMsg").textContent="Aucune question ne correspond à ces réglages. Essaie une autre sélection ou d'autres types."; return; }
    const n=cfg.n?Math.min(cfg.n,totalAvail):totalAvail;
    const alloc=allocate(groups,n);
    let qs=groups.flatMap(g=>g.pool.slice(0,alloc.get(g)));
    if(cfg.order==="mix") qs=shuffle(qs);
    run(qs,cfg);
  }
  renderSetup();
}

themeButton();
const page=document.body.dataset.page;
if(page==="accueil") pageAccueil();
else if(page==="matiere") pageMatiere();
else if(page==="chapitre") pageChapitre();
else if(page==="examen") pageExamen();
})();
