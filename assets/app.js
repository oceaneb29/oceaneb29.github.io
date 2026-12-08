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
  return {last:score, best:Math.max(score,prev?prev.best:0), box, due:today()+INTERVALS[box], n:(prev&&prev.n||0)+1, f:(prev&&prev.f||0)+(score<3?1:0)};
}
const isDue = s => !!s && (s.due===undefined ? s.last<3 : s.due<=today());
function recordScore(m,c,qid,score){ const s=store.get(m,c); s[qid]=nextScore(s[qid],score); store.set(m,c,s); logAnswer(); return s; }
function dueCount(m,c){ return Object.values(store.get(m,c)).filter(isDue).length; }
// Cartes mémoire : suivies à part pour ne pas fausser la maîtrise des questions
const cards = {
  get(m,c){try{return JSON.parse(localStorage.getItem(`biomed:cards:${m}/${c}`)||"{}");}catch{return {};}},
  set(m,c,v){try{localStorage.setItem(`biomed:cards:${m}/${c}`,JSON.stringify(v));}catch{}}
};
function recordCard(m,c,id,score){ const s=cards.get(m,c); s[id]=nextScore(s[id],score); cards.set(m,c,s); logAnswer(); return s; }
function dueCards(m,c){ return Object.values(cards.get(m,c)).filter(isDue).length; }

// ---------- Suivi global : objectif du jour, série, historique, favoris, notes, dates d'examen ----------
const gstore = {
  get(k,d){try{const v=localStorage.getItem("biomed:"+k);return v?JSON.parse(v):d;}catch{return d;}},
  set(k,v){try{localStorage.setItem("biomed:"+k,JSON.stringify(v));}catch{}}
};
function logAnswer(n){ const L=gstore.get("log",{}), d=today(); L[d]=(L[d]||0)+(n||1); gstore.set("log",L); }
const goal = () => gstore.get("goal",20);
const answeredToday = () => gstore.get("log",{})[today()]||0;
// Série : jours d'affilée où l'objectif a été atteint (aujourd'hui compte dès qu'il est atteint)
function streak(){ const L=gstore.get("log",{}), g=goal(); let d=today(), s=0; if((L[d]||0)<g) d--; while((L[d]||0)>=g){s++;d--;} return s; }
const dayDate = d => new Date(d*DAY);
const fmtDay = d => dayDate(d).toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
const dateToDay = iso => Math.floor(Date.parse(iso+"T00:00:00Z")/DAY);
function say(text,btn){
  if(!("speechSynthesis" in window)) return false;
  if(speechSynthesis.speaking){ speechSynthesis.cancel(); if(btn&&btn.dataset.on){delete btn.dataset.on;return true;} }
  $$("[data-on]").forEach(b=>delete b.dataset.on);
  const u=new SpeechSynthesisUtterance(plain(text).replace(/→/g,", donne, ").replace(/⁺/g," plus ").replace(/⁻/g," moins "));
  u.lang="fr-FR"; const v=speechSynthesis.getVoices().find(v=>/^fr/i.test(v.lang)); if(v) u.voice=v;
  if(btn){ btn.dataset.on="1"; u.onend=()=>delete btn.dataset.on; }
  speechSynthesis.speak(u); return true;
}
const canSay = "speechSynthesis" in window;
const norm = s => plain(s).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\([^)]*\)/g," ").replace(/[^a-z0-9α-ω]+/g," ").trim();
function lev(a,b){ const m=a.length,n=b.length; if(!m) return n; if(!n) return m; let p=[...Array(n+1).keys()];
  for(let i=1;i<=m;i++){ const c=[i]; for(let j=1;j<=n;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; } return p[n]; }
// Réponse tapée acceptée : sans accents ni majuscules, petites fautes de frappe tolérées
function closeEnough(typed,label){
  const a=norm(typed), b=norm(label), full=plain(label).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9α-ω]+/g," ").trim();
  if(!a) return false;
  for(const t of [b,full]){ if(a===t) return true; if(lev(a,t)<=Math.max(1,Math.floor(t.length/6))) return true;
    if(a.length>=5 && t.includes(a) && a.length>=0.6*t.length) return true; }
  return false;
}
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
  const terms=(D.terms||[]).map(t=>Object.assign({},t,D.clin&&D.clin[t.id]?{clin:D.clin[t.id]}:{},D.mnemo&&D.mnemo[t.id]?{mnemo:D.mnemo[t.id]}:{}));
  return Object.assign({},D,{questions:Q,terms});
}
// Lien « revoir la fiche » : le chapitre ouvert sur le bon thème, le bon schéma ou le bon cas
function ficheUrl(m,c,q){
  const base=`chapitre.html?m=${encodeURIComponent(m)}&c=${encodeURIComponent(c)}`;
  if(q.fig) return base+"#"+encodeURIComponent(q.fig.id);
  if(q.case) return base+"#cas-"+encodeURIComponent(q.case.id);
  if(q._term) return base+"#"+encodeURIComponent(q._term);
  return base+(q.t?"&t="+encodeURIComponent(q.t):"");
}
// Planning jusqu'à l'examen : les chapitres sous 75 % répartis sur les jours qui restent, la veille pour tout revoir
function planFor(m){
  const iso=gstore.get("dates",{})[m.id]; if(!iso) return null;
  const days=dateToDay(iso)-today(); if(days<0) return null;
  const V=gstore.get("visits",{});
  const todo=(m.chapitres||[]).map(c=>({c,p:chapterMastery(m.id,c.id,c.nbQuestions)||0,v:V[m.id+"/"+c.id]}))
    .filter(x=>x.p<75).sort((a,b)=>a.p-b.p);
  const work=Math.max(1,days-1);
  const perDay=todo.length?Math.ceil(todo.length/work):0;
  const order=todo.slice().sort((a,b)=>(a.v===today())-(b.v===today())||a.p-b.p);
  return {m,iso,days,todo,perDay,today:order.slice(0,perDay),
    calendar:Array.from({length:Math.min(days+1,60)},(_,i)=>({d:today()+i, last:i===days-1, exam:i===days,
      chaps:i<work&&i<days?todo.slice(i*perDay,(i+1)*perDay):[]}))};
}
function plansSoon(){ return matieres().map(planFor).filter(Boolean).sort((a,b)=>a.days-b.days); }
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
    if(mode==="memo"||mode==="blank"){ t.textContent=String(i+1); t.classList.add("num"); }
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
    const head=`<div class="qmeta"><span>${esc(opts.label(q))}</span><span>Question ${qi+1} / ${queue.length}${canSay?` · <button class="linkbtn" id="sayQ" title="Lire la question à voix haute">🔊</button>`:""}${opts.report?` · <a class="report" target="_blank" rel="noopener" href="${opts.report(q)}" title="Signaler une erreur dans cette question">⚠️ Signaler</a>`:""}</span></div>
      ${q.case?`<div class="case-text"><span class="label">🩺 Cas clinique ${q.case.inCours?"":'<span class="tag hc" title="Application qui peut dépasser le cours">pour aller plus loin</span>'}</span>${fmt(q.case.text)}</div>`:""}
      <p class="qtext">${fmt(q.q)}</p>${q.fig?figureHTML(q.fig,"quiz",q.pin):""}`;
    if(q.choices) renderQcm(q,head); else renderOpen(q,head);
    if(q.fig) bindFigure(box);
    const sq=box.querySelector("#sayQ"); if(sq) sq.onclick=()=>say((q.case?q.case.text+". ":"")+q.q+(q.choices?". "+q.choices.map((c,i)=>"Réponse "+LETTERS[i]+" : "+c).join(". "):""),sq);
    if(opts.onRender) opts.onRender(qi,queue.length);
  }
  const nextBtn=()=>`<div class="actions"><button class="btn" id="next">${qi+1<queue.length?"Question suivante":"Voir le résultat"}</button></div>`;
  function bindNext(){ const n=box.querySelector("#next"); n.onclick=()=>{qi++;render();}; n.focus({preventScroll:true}); }
  const ficheLink=(q,score)=>score<3&&opts.fiche?`<p class="fiche-link"><a href="${opts.fiche(q)}" target="_blank" rel="noopener">📖 Revoir la fiche</a></p>`:"";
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
      box.querySelector("#result").innerHTML=`<div class="result ${stateClass(score)}"><h4>${exact?"Juste":score?"Presque : une erreur":"Faux"}</h4>${q.expl?`<p>${fmt(q.expl)}</p>`:""}${ficheLink(q,score)}</div>`+nextBtn();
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
        res.insertAdjacentHTML("beforeend",`<div class="result ${stateClass(score)}"><h4>${score} / 4</h4>${ficheLink(q,score)}</div>`+nextBtn());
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

  // Aujourd'hui : révision espacée, objectif du jour, série, planning
  let due=0, dc=0; matieres().forEach(m=>(m.chapitres||[]).forEach(c=>{due+=dueCount(m.id,c.id); dc+=dueCards(m.id,c.id);}));
  const tot=due+dc, done=answeredToday(), g=goal(), st=streak();
  const what=[due?`${due} question${due>1?"s":""}`:"", dc?`${dc} carte${dc>1?"s":""}`:""].filter(Boolean).join(" et ");
  const plans=plansSoon().slice(0,2);
  $("#today").innerHTML=`<div class="today-card">
    <div class="today-top"><div><strong>${tot?`${what} à réviser aujourd'hui`:"Rien à réviser aujourd'hui"}</strong>
      <p class="note">${tot?"Les questions ratées reviennent tout de suite, les réussies de plus en plus tard (1, 3, 7, 16 puis 35 jours).":"Fais des séries et des cartes dans les chapitres : elles reviendront ici au bon moment."}</p></div>
      <div class="goal" title="Objectif du jour : ${g} réponses"><div class="ring" style="--p:${Math.min(100,Math.round(100*done/g))}"><span>${done}/${g}</span></div><small>${st?`🔥 ${st} jour${st>1?"s":""}`:"objectif du jour"}</small></div></div>
    ${plans.map(p=>`<p class="plan-line">📅 <strong>${esc(p.m.name)}</strong> ${p.days===0?"aujourd'hui":p.days===1?"demain":`dans ${p.days} jours`} · ${p.days<=1?"révision générale et examen blanc":p.today.length?`aujourd'hui : ${p.today.map(x=>`<a href="chapitre.html?m=${encodeURIComponent(p.m.id)}&c=${encodeURIComponent(x.c.id)}">${esc(x.c.name)}</a> <small>(${x.p} %)</small>`).join(", ")}`:"tout est au-dessus de 75 %, entretiens avec des examens blancs"}</p>`).join("")}
    <div class="actions">${tot?`<a class="btn" href="examen.html?due=1">Réviser</a>`:""}<a class="btn ghost" href="examen.html">🎯 Examen blanc</a><a class="btn ghost" href="suivi.html">📊 Mon suivi${plans.length?"":" et planning"}</a></div></div>`;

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
  { const V=gstore.get("visits",{}); V[m.id+"/"+cId]=today(); gstore.set("visits",V); }
  const favKey=id=>m.id+"/"+cId+"/"+id;
  const themeOf=id=>THEMES.find(t=>t.id===id)||{name:"Général"};
  function themeMastery(tid){
    const qs=QUESTIONS.filter(q=>q.t===tid); if(!qs.length) return null;
    const done=qs.filter(q=>scores[q.id]); if(!done.length) return null;
    return Math.round(100*done.reduce((s,q)=>s+scores[q.id].last,0)/(qs.length*4));
  }
  const badge=tid=>{const p=themeMastery(tid); return p===null?"":`<span class="mastery ${masteryClass(p)}">${p} % maîtrisé</span>`;};

  // Onglets
  const views=["apprendre","cartes","interro","exos","bilan"];
  $$("nav.tabs button").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
  function show(v){
    $$("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===v)));
    views.forEach(x=>{$("#view-"+x).hidden=x!==v;});
    if(v==="bilan") renderBilan(); if(v==="cartes") startCards(); if(v==="exos") renderExoModes();
  }

  // ----- Apprendre -----
  let filter=THEMES.some(t=>t.id===params.get("t"))?params.get("t"):"all";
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
        const fk=favKey(x.id), isFav=!!gstore.get("fav",{})[fk], note=(gstore.get("notes",{})[fk]||{}).text||"";
        c.innerHTML=`<div class="card-head"><h3>${esc(x.name)}</h3><span class="card-tools">
            ${canSay?`<button class="linkbtn say" title="Lire à voix haute">🔊</button>`:""}
            <button class="linkbtn notebtn" title="Ma note perso">📝</button>
            <button class="linkbtn fav" aria-pressed="${isFav}" title="${isFav?"Retirer des favoris":"Ajouter aux favoris"}">${isFav?"★":"☆"}</button></span></div>
          <button class="btn ghost reveal">Voir la réponse</button>
          ${x.def?`<p class="def">${fmt(x.def)}</p>`:""}
          ${x.list?`<ul>${x.list.map(l=>`<li>${fmt(l)}</li>`).join("")}</ul>`:""}
          ${x.img?`<img src="${esc(x.img)}" alt="${esc(x.imgAlt||x.name)}" loading="lazy">`:""}
          ${x.ex?`<p class="ex"><span class="label">Exemple</span>${fmt(x.ex)}</p>`:""}
          ${x.clin?`<p class="clin"><span class="label">En clinique <span class="tag hc" title="Application qui peut dépasser le cours">pour aller plus loin</span></span>${fmt(x.clin)}</p>`:""}
          ${x.trap?`<p class="trap"><span class="label">À retenir</span>${fmt(x.trap)}</p>`:""}
          ${x.mnemo?`<p class="mnemo"><span class="label">💡 Moyen mnémotechnique</span>${fmt(x.mnemo)}</p>`:""}
          <div class="mynote"${note?"":" hidden"}><span class="label">Ma note</span><textarea rows="2" placeholder="Ta note sur cette notion (gardée sur cet appareil)">${esc(note)}</textarea></div>`;
        c.querySelector(".reveal").onclick=()=>c.classList.remove("hidden-def");
        const sb=c.querySelector(".say"); if(sb) sb.onclick=()=>say(x.name+". "+(x.def||"")+" "+(x.list||[]).join(". "),sb);
        c.querySelector(".fav").onclick=e=>{ const F=gstore.get("fav",{}); if(F[fk]) delete F[fk]; else F[fk]={name:x.name,m:m.id,c:cId,id:x.id,ts:Date.now()}; gstore.set("fav",F);
          const b=e.currentTarget, on=!!F[fk]; b.textContent=on?"★":"☆"; b.setAttribute("aria-pressed",on); b.title=on?"Retirer des favoris":"Ajouter aux favoris"; };
        const nb=c.querySelector(".mynote"), ta=nb.querySelector("textarea");
        c.querySelector(".notebtn").onclick=()=>{ nb.hidden=false; ta.focus(); };
        ta.oninput=()=>{ const N=gstore.get("notes",{}); if(ta.value.trim()) N[fk]={text:ta.value,name:x.name,m:m.id,c:cId,id:x.id,ts:Date.now()}; else delete N[fk]; gstore.set("notes",N); };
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
        c.innerHTML=`<span class="label">🩺 Cas clinique ${x.inCours?"":'<span class="tag hc" title="Application qui peut dépasser le cours">pour aller plus loin</span>'}</span><h3>${esc(x.title)}</h3><p>${fmt(x.text)}</p><p><strong>${fmt(x.q)}</strong></p>
          <button class="btn ghost reveal">Voir la réponse</button><div class="def model"><span class="label">Réponse</span><p>${fmt(x.answer)}</p></div>`;
        c.querySelector(".reveal").onclick=()=>c.classList.remove("hidden-def");
        box.append(c);
      });
    });
    if(location.hash){const el=document.getElementById(decodeURIComponent(location.hash.slice(1))); if(el) el.scrollIntoView();}
  }
  $("#hideDefs").addEventListener("change",renderCards);

  // ----- Cartes (flashcards sur les notions, en répétition espacée) -----
  const CARDS=TERMS.filter(t=>t.def||t.list), cid=t=>t.id||t.name;
  let deck=[], di=0, flipped=false, cs={}, cstat={};
  function startCards(){
    cs=cards.get(m.id,cId);
    const due=CARDS.filter(t=>isDue(cs[cid(t)])), neu=CARDS.filter(t=>!cs[cid(t)]), rest=CARDS.filter(t=>cs[cid(t)]&&!isDue(cs[cid(t)]));
    cstat={due:due.length,neu:neu.length,ok:0,ko:0};
    deck=[...shuffle(due),...shuffle(neu),...shuffle(rest)]; di=0; flipped=false; renderFlash();
  }
  function renderFlash(){
    const box=$("#flashbox");
    if(!deck.length){box.innerHTML=`<p class="note">Pas de notion dans ce chapitre.</p>`;return;}
    if(di>=deck.length){box.innerHTML=`<div class="qbox"><p>Paquet terminé : ${cstat.ok} su${cstat.ok>1?"es":"e"}, ${cstat.ko} à revoir.</p><p class="note">Les cartes sues reviendront dans 1, 3, 7, 16 puis 35 jours, celles à revoir dès aujourd'hui dans « Réviser » sur l'accueil.</p><div class="actions"><button class="btn" id="fAgain">Remélanger</button></div></div>`; $("#fAgain").onclick=startCards; return;}
    const x=deck[di], st=cs[cid(x)], tag=!st?"nouvelle":isDue(st)?"à revoir":"en avance";
    box.innerHTML=`<div class="qmeta"><span>${esc(themeOf(x.t).name)} · <span class="tag tag-k">${tag}</span></span><span>Carte ${di+1} / ${deck.length}${cstat.due?` · ${cstat.due} à revoir aujourd'hui`:""}</span></div>
      <div class="flash" id="flash" role="button" tabindex="0" aria-label="Retourner la carte">
        <div class="front">${esc(x.name)}</div>
        ${flipped?`<div class="back">${x.def?`<p>${fmt(x.def)}</p>`:""}${x.list?`<ul style="text-align:left">${x.list.map(l=>`<li>${fmt(l)}</li>`).join("")}</ul>`:""}${x.mnemo?`<p class="note">💡 ${fmt(x.mnemo)}</p>`:""}</div>`:`<div class="hint">Dis la définition, puis touche la carte pour vérifier</div>`}
      </div>
      <div class="actions">${flipped?`<button class="btn ghost" id="fRedo">À revoir</button><button class="btn ghost" id="fMid">Presque</button><button class="btn" id="fOk">Je savais</button>`:`<button class="btn" id="fFlip">Retourner</button>`}${canSay?`<button class="btn ghost" id="fSay" title="Lire à voix haute">🔊</button>`:""}</div>`;
    const flip=()=>{flipped=true;renderFlash();};
    $("#flash").onclick=()=>{if(!flipped)flip();};
    $("#flash").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&!flipped){e.preventDefault();flip();}};
    if($("#fSay")) $("#fSay").onclick=()=>say(flipped?x.name+". "+(x.def||"")+" "+(x.list||[]).join(". "):x.name,$("#fSay"));
    if(!flipped) $("#fFlip").onclick=flip;
    else {
      const grade=sc=>{ cs=recordCard(m.id,cId,cid(x),sc); if(sc>=3) cstat.ok++; else { cstat.ko++; deck.push(x); } di++; flipped=false; renderFlash(); };
      $("#fOk").onclick=()=>grade(4); $("#fMid").onclick=()=>grade(2); $("#fRedo").onclick=()=>grade(0);
    }
  }

  // ----- Exercices -----
  const EX=exercisesFor(D), ectx={k:m.id+"/"+cId}; let xmode=null;
  const XMODES=[{id:"blank",name:"🖊️ Schéma vierge",ok:EX.blank.length,run:()=>blankEx($("#xbox"),EX.blank,ectx)},
    {id:"tf",name:"⚡ Vrai ou faux en 60 s",ok:EX.tf.length>=5,run:()=>tfEx($("#xbox"),EX.tf,ectx)},
    {id:"ord",name:"🔢 Remettre dans l'ordre",ok:EX.orders.length,run:()=>orderEx($("#xbox"),EX.orders,ectx)},
    {id:"pairs",name:"🔗 Associer les paires",ok:EX.pairs.length,run:()=>pairEx($("#xbox"),EX.pairs,ectx)}].filter(x=>x.ok);
  if(!XMODES.length) $$('nav.tabs button[data-view="exos"]').forEach(b=>b.hidden=true);
  function renderExoModes(){
    const box=$("#xmodes"); box.innerHTML="";
    if(!xmode && XMODES.length){ xmode=XMODES[0].id; XMODES[0].run(); }
    XMODES.forEach(o=>{ const b=document.createElement("button"); b.className="chip"; b.textContent=o.name; b.setAttribute("aria-pressed",String(xmode===o.id));
      b.onclick=()=>{ xmode=o.id; renderExoModes(); o.run(); }; box.append(b); });
  }

  // ----- S'interroger -----
  let qmode="exam";
  const quiz=Quiz($("#qbox"),{
    label:q=>themeOf(q.t).name,
    report:q=>issueUrl("Erreur question "+q.id+" · "+chapLabel, chapRef+"Question ("+q.id+") : "+plain(q.q)+"\n\nCe qui ne va pas :\n\nLa bonne réponse :\n"),
    record:(q,score)=>{ scores=recordScore(m.id,cId,q.id,score); },
    fiche:q=>ficheUrl(m.id,cId,q),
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

  // ----- Concentration : une notion à la fois, rien autour -----
  let fItems=[], fi=0;
  function focusShow(){ fItems.forEach((el,i)=>el.classList.toggle("f-cur",i===fi)); const cur=fItems[fi]; if(!cur) return;
    let h=cur.previousElementSibling; while(h&&!h.matches("h2.theme-title")) h=h.previousElementSibling;
    $("#fPos").textContent=`${h?plain(h.firstChild.textContent).trim()+" · ":""}${fi+1} / ${fItems.length}`; window.scrollTo(0,0); }
  function focusOn(){ fItems=[...$("#cards").children].filter(el=>!el.matches("h2,h3,p.theme-sub")); if(!fItems.length) return;
    fi=0; document.body.classList.add("focus"); $("#focusBar").hidden=false; focusShow(); }
  function focusOff(){ document.body.classList.remove("focus"); $("#focusBar").hidden=true; fItems.forEach(el=>el.classList.remove("f-cur")); }
  $("#focusBtn").onclick=focusOn; $("#fExit").onclick=focusOff;
  $("#fPrev").onclick=()=>{ if(fi>0){fi--;focusShow();} }; $("#fNext").onclick=()=>{ if(fi<fItems.length-1){fi++;focusShow();} };
  document.addEventListener("keydown",e=>{ if(!document.body.classList.contains("focus")||/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if(e.key==="Escape") focusOff(); if(e.key==="ArrowRight") $("#fNext").click(); if(e.key==="ArrowLeft") $("#fPrev").click(); });
  // ----- Fiche imprimable : tout le chapitre déplié -----
  $("#printBtn").onclick=()=>{ const h=$("#hideDefs"); const was=h.checked, wf=filter; h.checked=false; filter="all"; renderFilters(); renderCards();
    document.body.classList.add("printing"); $$("#cards .card").forEach(c=>c.classList.remove("hidden-def"));
    const restore=()=>{ document.body.classList.remove("printing"); if(was||wf!=="all"){h.checked=was; filter=wf; renderFilters(); renderCards();} };
    window.addEventListener("afterprint",restore,{once:true}); setTimeout(()=>window.print(),60); };

  renderFilters(); renderCards(); renderModes(); startQueue();
  if(!TERMS.length && !FIGURES.length) show("interro");
}

// ======================================================
// Exercices : schéma vierge, vrai ou faux en rafale, remettre dans l'ordre, associer les paires
// ======================================================
function exercisesFor(D){
  return {
    blank:(D.figures||[]).filter(f=>figLabels(f).length>=4),
    tf:(D.questions||[]).filter(q=>q.choices&&!q.fig&&!q.multi&&[].concat(q.answer).length===1),
    orders:D.orders||[],
    pairs:pairSets(D)
  };
}
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
function pairSets(D){
  const sets=(D.pairs||[]).slice();
  const T=(D.terms||[]).filter(t=>t.def).map(t=>{
    let d=plain(t.def).split(/(?<=[.;])\s/)[0];
    d=d.replace(new RegExp(escRe(plain(t.name).replace(/\s*\(.*\)$/,"")),"gi"),"…");
    if(d.length>130) d=d.slice(0,127).replace(/\s\S*$/,"")+"…";
    return [plain(t.name),d];
  }).filter(x=>x[1].length>8);
  if(T.length>=4) sets.push({id:"auto",title:"Notions et définitions",items:T});
  return sets;
}
function saveBest(k,v){ const B=gstore.get("exos",{}); if(B[k]===undefined||v>B[k]) B[k]=v; gstore.set("exos",B); return B[k]; }

function blankEx(box,figs,ctx){
  let fi=0;
  function render(){
    const f=figs[fi], L=figLabels(f);
    box.innerHTML=`<div class="qmeta"><span>🖊️ Schéma vierge</span><span>Schéma ${fi+1} / ${figs.length}</span></div>
      <p class="qtext">Écris ce que désigne chaque numéro. Les accents, les majuscules et les petites fautes de frappe ne comptent pas.</p>
      ${figureHTML(f,"blank")}
      <ol class="blank-list">${L.map((l,i)=>`<li><input type="text" data-i="${i}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Repère ${i+1}"><span class="fb"></span></li>`).join("")}</ol>
      <div class="actions"><button class="btn" id="bCheck">Vérifier</button><button class="btn ghost" id="bHint">Indice</button>${figs.length>1?`<button class="btn ghost" id="bNext">Schéma suivant</button>`:""}</div><div id="bRes"></div>`;
    bindFigure(box);
    const ins=[...box.querySelectorAll(".blank-list input")];
    ins.forEach((x,i)=>x.onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); (ins[i+1]||box.querySelector("#bCheck")).focus(); } });
    box.querySelector("#bHint").onclick=()=>ins.forEach(x=>{ if(!closeEnough(x.value,L[+x.dataset.i])){ const w=plain(L[+x.dataset.i]); x.placeholder=w.slice(0,Math.max(2,Math.ceil(w.length/4)))+"…"; } });
    box.querySelector("#bCheck").onclick=()=>{
      let ok=0;
      ins.forEach(x=>{ const i=+x.dataset.i, good=closeEnough(x.value,L[i]); ok+=good; const li=x.parentElement;
        li.className=good?"ok":"ko"; li.querySelector(".fb").innerHTML=good?(norm(x.value)===norm(L[i])?"✓":`✓ <small>${fmt(L[i])}</small>`):`✗ ${fmt(L[i])}`; });
      logAnswer(L.length);
      const pct=Math.round(100*ok/L.length), best=saveBest(ctx.k+"/blank/"+f.id,pct);
      box.querySelector("#bRes").innerHTML=`<div class="result ${pct>=75?"s-good":pct>=45?"s-mid":"s-low"}"><h4>${ok} / ${L.length} repères justes</h4><p class="note">Meilleur score sur ce schéma : ${best} %.</p></div>`;
    };
    const nx=box.querySelector("#bNext"); if(nx) nx.onclick=()=>{ fi=(fi+1)%figs.length; render(); };
  }
  render();
}

function tfEx(box,qs,ctx){
  const DUR=60;
  const intro=()=>{ const best=gstore.get("exos",{})[ctx.k+"/tf"];
    box.innerHTML=`<div class="qmeta"><span>⚡ Vrai ou faux en rafale</span><span>${DUR} secondes</span></div>
      <p class="qtext">Une question, une réponse proposée : est-ce la bonne ? Réponds le plus vite possible. Une erreur annule une bonne réponse.</p>
      <p class="note">Au clavier : ← juste, → faux.${best!==undefined?` Ton record : ${best} points.`:""}</p>
      <div class="actions"><button class="btn" id="tfGo">C'est parti</button></div>`;
    box.querySelector("#tfGo").onclick=run; };
  function run(){
    const items=shuffle(qs).map(q=>{ const a=[].concat(q.answer)[0], truth=Math.random()<0.5; let ci=a;
      if(!truth){ const w=q.choices.map((_,i)=>i).filter(i=>i!==a); ci=w[Math.floor(Math.random()*w.length)]; }
      return {q,ci,truth}; });
    let i=0, right=0, wrong=0, left=DUR, errs=[], lock=false;
    const t=setInterval(()=>{ left--; const el=box.querySelector("#tfT"); if(el) el.textContent=left+" s"; if(left<=0) end(); },1000);
    const key=e=>{ if(e.key==="ArrowLeft") answer(true); if(e.key==="ArrowRight") answer(false); };
    document.addEventListener("keydown",key);
    function show(){
      if(i>=items.length) return end();
      const it=items[i];
      box.innerHTML=`<div class="qmeta"><span>⚡ <span id="tfT">${left} s</span></span><span>✔ ${right} · ✘ ${wrong}</span></div>
        <p class="qtext">${fmt(it.q.q)}</p><div class="tf-prop">${fmt(it.q.choices[it.ci])}</div>
        <div class="tf-btns"><button class="btn ok" id="tfY">✔ Juste</button><button class="btn bad" id="tfN">✘ Faux</button></div>`;
      box.querySelector("#tfY").onclick=()=>answer(true); box.querySelector("#tfN").onclick=()=>answer(false);
    }
    function answer(v){
      if(lock||i>=items.length||left<=0) return; const it=items[i], good=v===it.truth; lock=true;
      if(good) right++; else { wrong++; errs.push(it); }
      const p=box.querySelector(".tf-prop"); if(p) p.classList.add(good?"good":"bad");
      setTimeout(()=>{ lock=false; i++; show(); },good?220:700);
    }
    function end(){
      if(left<-99) return; left=-100; clearInterval(t); document.removeEventListener("keydown",key);
      logAnswer(right+wrong);
      const pts=Math.max(0,right-wrong), best=saveBest(ctx.k+"/tf",pts);
      box.innerHTML=`<p class="label">Résultat</p><div class="score-big">${pts} pts</div>
        <p class="note">${right} juste${right>1?"s":""}, ${wrong} erreur${wrong>1?"s":""}. Record : ${best} points.</p>
        ${errs.length?`<p><strong>Tes erreurs :</strong></p><ul class="tf-errs">${errs.map(e=>`<li>${fmt(e.q.q)}<br><small>Proposé : ${fmt(e.q.choices[e.ci])} (${e.truth?"c'était juste":"c'était faux"}). Bonne réponse : <strong>${fmt(e.q.choices[[].concat(e.q.answer)[0]])}</strong></small></li>`).join("")}</ul>`:""}
        <div class="actions"><button class="btn" id="tfAgain">Rejouer</button></div>`;
      box.querySelector("#tfAgain").onclick=run;
    }
    show();
  }
  intro();
}

function orderEx(box,orders,ctx){
  let oi=0;
  function render(){
    const o=orders[oi], n=o.steps.length; let pool;
    do{ pool=shuffle(o.steps.map((_,i)=>i)); }while(n>2 && pool.every((x,i)=>x===i));
    const picked=[];
    const paint=()=>{
      box.innerHTML=`<div class="qmeta"><span>🔢 Remettre dans l'ordre</span><span>${oi+1} / ${orders.length}</span></div>
        <p class="qtext">${fmt(o.title)}</p>${o.hint?`<p class="note">${fmt(o.hint)}</p>`:""}
        <ol class="ord-picked">${picked.map((x,k)=>`<li><button class="choice" data-k="${k}">${fmt(o.steps[x])}</button></li>`).join("")}${picked.length<n?`<li class="ord-slot">Touche l'étape ${picked.length+1}</li>`:""}</ol>
        <div class="ord-pool">${pool.filter(x=>!picked.includes(x)).map(x=>`<button class="choice" data-x="${x}">${fmt(o.steps[x])}</button>`).join("")}</div>
        <div class="actions"><button class="btn" id="oCheck" ${picked.length<n?"disabled":""}>Vérifier</button><button class="btn ghost" id="oReset">Recommencer</button>${orders.length>1?`<button class="btn ghost" id="oNext">Suivant</button>`:""}</div><div id="oRes"></div>`;
      box.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>{ picked.push(+b.dataset.x); paint(); });
      box.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{ picked.splice(+b.dataset.k,1); paint(); });
      box.querySelector("#oReset").onclick=()=>{ picked.length=0; paint(); };
      const nx=box.querySelector("#oNext"); if(nx) nx.onclick=()=>{ oi=(oi+1)%orders.length; render(); };
      box.querySelector("#oCheck").onclick=()=>{
        const ok=picked.filter((x,k)=>x===k).length;
        box.querySelectorAll("[data-k]").forEach(b=>{ const k=+b.dataset.k; b.classList.add(picked[k]===k?"right":"wrong"); b.disabled=true; });
        logAnswer(1);
        const pct=Math.round(100*ok/n), best=saveBest(ctx.k+"/ord/"+o.id,pct);
        box.querySelector("#oCheck").disabled=true;
        box.querySelector("#oRes").innerHTML=`<div class="result ${pct===100?"s-good":pct>=50?"s-mid":"s-low"}"><h4>${ok} / ${n} étapes à la bonne place</h4>
          ${pct<100?`<p><strong>Le bon ordre :</strong></p><ol>${o.steps.map(x=>`<li>${fmt(x)}</li>`).join("")}</ol>`:""}${o.expl?`<p>${fmt(o.expl)}</p>`:""}<p class="note">Meilleur score : ${best} %.</p></div>`;
      };
    };
    paint();
  }
  render();
}

function pairEx(box,sets,ctx){
  let si=0;
  function round(){
    const set=sets[si], items=shuffle(set.items).slice(0,5);
    const L=shuffle(items.map((_,i)=>i)), R=shuffle(items.map((_,i)=>i));
    let sel=null, found=0, errors=0;
    box.innerHTML=`<div class="qmeta"><span>🔗 Associer les paires</span><span>${sets.length>1?sets.map((x,i)=>`<button class="chip mini" data-s="${i}" aria-pressed="${i===si}">${esc(x.title)}</button>`).join(" "):esc(set.title)}</span></div>
      <p class="note">Touche un élément à gauche, puis ce qui va avec à droite.</p>
      <div class="pairs"><div class="pcol">${L.map(i=>`<button class="choice pl" data-i="${i}">${fmt(items[i][0])}</button>`).join("")}</div>
      <div class="pcol">${R.map(i=>`<button class="choice pr" data-i="${i}">${fmt(items[i][1])}</button>`).join("")}</div></div><div id="pRes"></div>`;
    box.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{ si=+b.dataset.s; round(); });
    box.querySelectorAll(".pl").forEach(b=>b.onclick=()=>{ box.querySelectorAll(".pl").forEach(x=>x.setAttribute("aria-pressed","false")); sel=b; b.setAttribute("aria-pressed","true"); });
    box.querySelectorAll(".pr").forEach(b=>b.onclick=()=>{
      if(!sel) return;
      if(sel.dataset.i===b.dataset.i){ [sel,b].forEach(x=>{x.classList.add("right");x.disabled=true;x.setAttribute("aria-pressed","false");}); sel=null; found++;
        if(found===items.length){ logAnswer(items.length); const pct=Math.round(100*items.length/(items.length+errors)), best=saveBest(ctx.k+"/pairs/"+set.id,pct);
          box.querySelector("#pRes").innerHTML=`<div class="result ${errors===0?"s-good":errors<3?"s-mid":"s-low"}"><h4>${errors?`Terminé avec ${errors} erreur${errors>1?"s":""}`:"Sans faute !"}</h4><p class="note">Meilleur score : ${best} %.</p></div><div class="actions"><button class="btn" id="pAgain">Autre manche</button></div>`;
          box.querySelector("#pAgain").onclick=round; }
      } else { errors++; b.classList.add("wrong"); setTimeout(()=>b.classList.remove("wrong"),600); }
    });
  }
  round();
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
// Carte mémoire posée comme une question ouverte (auto-évaluation), comptée à part
const cardQuestion=(t,m,c)=>({id:"card-"+(t.id||t.name), _card:t.id||t.name, _term:t.id, t:t.t, q:`Carte mémoire : **${plain(t.name)}**. Dis ce que tu sais, puis compare.`,
  model:(t.def||"")+(t.list?"\n• "+t.list.join("\n• "):""), _m:m, _c:c});
// Points faibles : les plus souvent ratées, puis les plus mal réussies la dernière fois
const weakTop=(all,n)=>all.filter(q=>q._s&&q._s.f>0).sort((a,b)=>(b._s.last<3)-(a._s.last<3)||b._s.f-a._s.f||a._s.last-b._s.last).slice(0,n);
// Répartit n questions entre les chapitres selon leur poids, sans dépasser ce que chaque chapitre contient
function allocate(groups,n){
  // Tirage pondéré question par question : chaque chapitre est tiré proportionnellement à son poids
  const res=new Map(groups.map(g=>[g,0]));
  for(let i=0;i<n;i++){
    const act=groups.filter(g=>g.w>0 && res.get(g)<g.pool.length); if(!act.length) break;
    let r=Math.random()*act.reduce((s,g)=>s+g.w,0), pick=act[act.length-1];
    for(const g of act){ r-=g.w; if(r<=0){pick=g;break;} }
    res.set(pick,res.get(pick)+1);
  }
  return res;
}
async function pageExamen(){
  const mFilter=params.get("m"), dueMode=params.get("due")==="1", weakMode=params.get("weak")==="1", favMode=params.get("fav")==="1";
  const subjects=mFilter?matieres().filter(m=>m.id===mFilter):matieres();
  if(!subjects.length){ $("#main").innerHTML=`<div class="empty">Matière introuvable. <a href="index.html">Retour à l'accueil</a></div>`; return; }
  if(mFilter) $("#crumbM").innerHTML=`<span>›</span><a href="matiere.html?m=${encodeURIComponent(mFilter)}">${esc(subjects[0].name)}</a>`;
  $("#eTitle").textContent=dueMode?"Réviser aujourd'hui":weakMode?"Mes 20 points faibles":"Examen blanc";
  $("#eIntro").textContent=dueMode?"Les questions ratées, les cartes et ce dont le délai de révision est arrivé, tous chapitres mélangés.":weakMode?"Les questions le plus souvent ratées, tous chapitres confondus.":"Règle ton examen comme tu veux : chapitres et leur poids, types de questions, chrono, correction immédiate ou à la fin. Tes réglages sont gardés pour la prochaine fois.";
  const setup=$("#setup"), qbox=$("#qbox"), timerEl=$("#timer"), prog=$("#eprog");
  let timer=null;

  async function chapterPool(m,c,cfg){
    try{ const d=await loadChapter(m.id,c.id); const sc=store.get(m.id,c.id);
      return (d.questions||[]).filter(q=>{
        if(dueMode) return isDue(sc[q.id]);
        if(cfg.select==="failed") return sc[q.id] && sc[q.id].f>0;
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
      record:(q,score)=>q._card?recordCard(q._m.id,q._c.id,q._card,score):recordScore(q._m.id,q._c.id,q.id,score),
      fiche:q=>ficheUrl(q._m.id,q._c.id,q),
      onRender:(i,n)=>{ prog.innerHTML=`<div style="width:${Math.round(100*i/n)}%"></div>`; },
      end:(session,n)=>{ clearInterval(timer); timerEl.hidden=true; prog.hidden=true; endExam(session,n,total>0&&left<=0,cfg,!!cfg.exam); }
    });
    if(total){
      timerEl.hidden=false;
      const paint=()=>{const mm=Math.floor(left/60), ss=left%60; timerEl.textContent=`⏱ ${mm}:${String(ss).padStart(2,"0")}`; timerEl.classList.toggle("low",left<=60);};
      paint(); timer=setInterval(()=>{left--; paint(); if(left<=0){clearInterval(timer); quiz.stop();}},1000);
    }
    $("#quit").hidden=false; $("#quit").onclick=()=>quiz.stop();
    quiz.start(questions);
  }
  function endExam(session,n,timeUp,cfg,isExam){
    $("#quit").hidden=true;
    const s=sessionSummary(session);
    if(isExam && session.length){ const H=gstore.get("history",[]); H.push({d:Date.now(),pct:s.pct,n:session.length,m:mFilter||null,chaps:new Set(session.map(x=>x.q._m.id+"/"+x.q._c.id)).size}); gstore.set("history",H.slice(-200)); }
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
      return `<details class="rev ${ok?"ok":"ko"}" ${cfg&&cfg.correction==="end"&&!ok?"open":""}><summary>${ok?"✅":x.score?"🟠":"❌"} <strong>${i+1}.</strong> ${fmt(plain(q.q)).slice(0,160)} <small class="note">· ${esc(q._c.name)}</small></summary>${q.case?`<p class="note">${fmt(q.case.text)}</p>`:""}${body}${ok?"":`<p class="fiche-link"><a href="${ficheUrl(q._m.id,q._c.id,q)}" target="_blank" rel="noopener">📖 Revoir la fiche</a></p>`}</details>`;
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

  if(favMode){
    $("#eTitle").textContent="Mes favoris en cartes"; $("#eIntro").textContent="Les notions marquées ★, en cartes mémoire.";
    const F=Object.values(gstore.get("fav",{}));
    const all=(await Promise.all(F.map(async x=>{ const m=findMatiere(x.m), c=m&&m.chapitres.find(y=>y.id===x.c); if(!c) return [];
      try{ const d=await loadChapter(m.id,c.id), t=(d.terms||[]).find(t=>t.id===x.id); return t?[cardQuestion(t,m,c)]:[]; }catch{ return []; } }))).flat();
    if(!all.length){ setup.innerHTML=`<div class="empty">Pas encore de favori. Touche ☆ sur une notion dans un chapitre.</div>`; return; }
    run(shuffle(all),{timer:"none",correction:"now"}); return;
  }
  if(weakMode){
    const all=(await Promise.all(subjects.flatMap(m=>(m.chapitres||[]).map(c=>chapterPool(m,c,{select:"failed",types:TYPES.map(t=>t.id)}))))).flat();
    if(!all.length){ setup.innerHTML=`<div class="empty">Aucune question ratée pour l'instant. 🎉</div>`; return; }
    run(weakTop(all,20),{timer:"none",correction:"now"}); return;
  }
  if(dueMode){
    const qs=(await Promise.all(subjects.flatMap(m=>(m.chapitres||[]).map(c=>chapterPool(m,c,{})))) ).flat();
    const cs=(await Promise.all(subjects.flatMap(m=>(m.chapitres||[]).map(async c=>{ const st=cards.get(m.id,c.id); if(!Object.values(st).some(isDue)) return [];
      const d=await loadChapter(m.id,c.id); return (d.terms||[]).filter(t=>isDue(st[t.id||t.name])).map(t=>cardQuestion(t,m,c)); })))).flat();
    const all=[...shuffle(qs).slice(0,40),...shuffle(cs).slice(0,30)];
    if(!all.length){ setup.innerHTML=`<div class="empty">Rien à réviser aujourd'hui. 🎉 Reviens demain, ou lance un <a href="examen.html${mFilter?"?m="+encodeURIComponent(mFilter):""}">examen blanc</a>.</div>`; return; }
    run(shuffle(all),{timer:"none",correction:"now"}); return;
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
    run(qs,Object.assign({exam:true},cfg));
  }
  renderSetup();
}

// ======================================================
// Transfert de la progression entre appareils (code à copier ou fichier)
// ======================================================
const PKEY = k => k.startsWith("biomed:") || k==="theme";
function exportData(){ const o={}; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(PKEY(k)) o[k]=localStorage.getItem(k); } return {app:"biomed",v:1,at:Date.now(),data:o}; }
async function packCode(obj){
  let bytes=new TextEncoder().encode(JSON.stringify(obj)), pre="B1.";
  if(window.CompressionStream){ try{ bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()); pre="G1."; }catch{} }
  let bin=""; for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode(...bytes.subarray(i,i+8192)); return pre+btoa(bin);
}
async function unpackCode(code){
  code=code.trim(); if(code.startsWith("{")) return JSON.parse(code);
  const pre=code.slice(0,3); let bytes=Uint8Array.from(atob(code.slice(3).replace(/\s/g,"")),c=>c.charCodeAt(0));
  if(pre==="G1.") bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(bytes));
}
// Fusion : pour chaque question on garde la version la plus travaillée, les journaux sont additionnés au maximum
function mergeData(obj){
  if(!obj||obj.app!=="biomed"||!obj.data) throw new Error("Ce code ne vient pas du site de révisions.");
  let n=0;
  for(const [k,v] of Object.entries(obj.data)){
    if(!PKEY(k)) continue; let out=v; const cur=localStorage.getItem(k);
    try{ if(cur && k!=="theme"){ const a=JSON.parse(cur), b=JSON.parse(v); let r;
      if(/^biomed:(cards:)?[^:/]+\/[^/]+$/.test(k)){ r={...a}; for(const [q,e] of Object.entries(b)){ const x=a[q]; if(!x||(e.n||0)>(x.n||0)||((e.n||0)===(x.n||0)&&(e.due||0)>(x.due||0))) r[q]=e; } }
      else if(k==="biomed:history"){ const seen=new Set(a.map(x=>x.d)); r=[...a,...b.filter(x=>!seen.has(x.d))].sort((x,y)=>x.d-y.d).slice(-200); }
      else if(["biomed:log","biomed:visits","biomed:exos"].includes(k)){ r={...a}; for(const [i,x] of Object.entries(b)) r[i]=Math.max(r[i]??-1e9,x); }
      else if(["biomed:fav","biomed:notes","biomed:dates"].includes(k)) r={...a,...b};
      if(r!==undefined) out=JSON.stringify(r); } }catch{}
    try{ localStorage.setItem(k,out); n++; }catch{}
  }
  return n;
}

// ======================================================
// Mon suivi : tableau de bord
// ======================================================
async function pageSuivi(){
  const box=$("#dash");
  const allCh=matieres().flatMap(m=>(m.chapitres||[]).map(c=>({m,c,p:chapterMastery(m.id,c.id,c.nbQuestions)})));
  const L=gstore.get("log",{}), g=goal(), st=streak(), done=answeredToday();
  const days=Array.from({length:14},(_,i)=>today()-13+i), mx=Math.max(g,...days.map(d=>L[d]||0));
  // Histogramme des 14 derniers jours (une seule série, ligne d'objectif en pointillé)
  const W=820,H=150,pl=8,pb=22,bw=(W-pl*2)/14;
  const bars=days.map((d,i)=>{ const v=L[d]||0, h=Math.round((H-pb-14)*v/mx), x=pl+i*bw+3, y=H-pb-h;
    return `<g><title>${fmtDay(d)} : ${v} réponse${v>1?"s":""}</title><rect x="${pl+i*bw}" y="0" width="${bw}" height="${H}" fill="transparent"/>${v?`<path class="${v>=g?"b14ok":"b14"}" d="M${x},${H-pb} V${y+4} q0,-4 4,-4 h${bw-14} q4,0 4,4 V${H-pb} z"/>`:""}
      <text x="${pl+i*bw+bw/2}" y="${H-6}" class="ax" text-anchor="middle">${dayDate(d).getUTCDate()}</text></g>`; }).join("");
  const gy=H-pb-Math.round((H-pb-14)*g/mx);
  const chart14=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Réponses par jour sur 14 jours">${bars}<line class="goal-line" x1="${pl}" x2="${W-pl}" y1="${gy}" y2="${gy}"/><text class="ax" x="${W-pl}" y="${gy-4}" text-anchor="end">objectif ${g}</text><line class="base" x1="${pl}" x2="${W-pl}" y1="${H-pb}" y2="${H-pb}"/></svg>`;

  // Historique des examens blancs
  const Hs=gstore.get("history",[]), last=Hs.slice(-30);
  let histChart="";
  if(last.length>=2){
    const w=820,h=190,l=34,r=12,t=14,b=14, X=i=>l+(w-l-r)*i/(last.length-1), Y=p=>t+(h-t-b)*(1-p/100);
    histChart=`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Score des derniers examens blancs">
      ${[0,50,75,100].map(p=>`<line class="grid" x1="${l}" x2="${w-r}" y1="${Y(p)}" y2="${Y(p)}"/><text class="ax" x="${l-6}" y="${Y(p)+4}" text-anchor="end">${p}</text>`).join("")}
      <polyline class="line" points="${last.map((x,i)=>X(i)+","+Y(x.pct)).join(" ")}"/>
      ${last.map((x,i)=>`<g><title>${new Date(x.d).toLocaleDateString("fr-FR")} : ${x.pct} % sur ${x.n} questions${x.m?" ("+esc((findMatiere(x.m)||{}).name||x.m)+")":""}</title><circle class="hit" cx="${X(i)}" cy="${Y(x.pct)}" r="12"/><circle class="dot" cx="${X(i)}" cy="${Y(x.pct)}" r="4.5"/></g>`).join("")}
      <text class="ax" x="${X(last.length-1)}" y="${Y(last[last.length-1].pct)-10}" text-anchor="end">${last[last.length-1].pct} %</text></svg>`;
  }
  const dates=gstore.get("dates",{});
  const plans=plansSoon();
  const V=gstore.get("visits",{});
  const stale=allCh.map(x=>({...x,v:V[x.m.id+"/"+x.c.id]})).filter(x=>x.v===undefined||today()-x.v>=7)
    .sort((a,b)=>(a.v??-1)-(b.v??-1)||(a.p??0)-(b.p??0)).slice(0,12);
  const F=Object.entries(gstore.get("fav",{})), N=Object.entries(gstore.get("notes",{}));
  const chLink=(mid,cid,hash)=>`chapitre.html?m=${encodeURIComponent(mid)}&c=${encodeURIComponent(cid)}${hash?"#"+encodeURIComponent(hash):""}`;
  const cname=(mid,cid)=>{ const m=findMatiere(mid), c=m&&m.chapitres.find(x=>x.id===cid); return c?`${m.emoji||""} ${c.name}`:cid; };

  box.innerHTML=`
  <section class="panel"><h2 class="theme-title">Aujourd'hui</h2>
    <div class="today-top"><div><p><strong>${done} réponse${done>1?"s":""}</strong> aujourd'hui sur un objectif de
      <select id="goalSel">${[10,20,30,50,80,120].map(v=>`<option ${v===g?"selected":""}>${v}</option>`).join("")}</select>.</p>
      <p class="note">${st?`🔥 Série : ${st} jour${st>1?"s":""} d'affilée avec l'objectif atteint.`:"Atteins l'objectif plusieurs jours de suite pour lancer une série 🔥."} Questions, cartes et exercices comptent.</p></div>
      <div class="goal"><div class="ring" style="--p:${Math.min(100,Math.round(100*done/g))}"><span>${done}/${g}</span></div></div></div>
    ${chart14}</section>

  <section class="panel" id="planning"><h2 class="theme-title">Dates d'examen et planning</h2>
    <p class="note">Indique la date de chaque examen : les chapitres sous 75 % sont répartis sur les jours qui restent, la veille est gardée pour tout revoir. La suggestion du jour s'affiche sur l'accueil.</p>
    <div class="dates">${matieres().filter(m=>m.id!=="transversal").map(m=>`<label class="wrow"><span>${esc(m.emoji||"")} ${esc(m.name)}</span><span><input type="date" data-date="${esc(m.id)}" value="${esc(dates[m.id]||"")}"> ${dates[m.id]?`<button class="linkbtn" data-clear="${esc(m.id)}" title="Effacer">✕</button>`:""}</span></label>`).join("")}</div>
    ${plans.map(p=>`<details class="plan" ${p===plans[0]?"open":""}><summary><strong>${esc(p.m.emoji||"")} ${esc(p.m.name)}</strong> · ${p.days===0?"aujourd'hui":`dans ${p.days} jour${p.days>1?"s":""}`} · ${p.todo.length} chapitre${p.todo.length>1?"s":""} sous 75 %${p.perDay?`, ${p.perDay} par jour`:""}</summary>
      <ol class="cal">${p.calendar.map(d=>`<li${d.d===today()?' class="now"':""}><span class="d">${d.d===today()?"Aujourd'hui":fmtDay(d.d)}</span><span>${d.exam?"🎓 <strong>Examen</strong>":d.last?"🔁 Révision générale + examen blanc"+(d.chaps.length?" · ":""):""}${d.chaps.map(x=>`<a href="${chLink(p.m.id,x.c.id)}">${esc(x.c.name)}</a> <small>(${x.p} %)</small>`).join(", ")}${!d.exam&&!d.last&&!d.chaps.length?'<span class="note">Révision espacée et examens blancs</span>':""}</span></li>`).join("")}</ol></details>`).join("")}
  </section>

  <section class="panel"><h2 class="theme-title">Maîtrise par matière</h2>
    <div class="bars">${matieres().map(m=>{ const xs=allCh.filter(x=>x.m===m), p=Math.round(xs.reduce((s,x)=>s+(x.p||0),0)/Math.max(1,xs.length));
      return `<div class="bar"><span class="name"><a href="matiere.html?m=${encodeURIComponent(m.id)}">${esc(m.emoji||"")} ${esc(m.name)}</a></span><div class="track"><div class="fill" style="width:${p}%"></div></div><span>${p} %</span></div>`; }).join("")}</div></section>

  <section class="panel"><h2 class="theme-title">Examens blancs</h2>
    ${Hs.length?`${histChart||""}<ul class="hist">${Hs.slice(-8).reverse().map(x=>`<li><span>${new Date(x.d).toLocaleDateString("fr-FR",{day:"numeric",month:"short"})} · ${x.n} questions${x.m?" · "+esc((findMatiere(x.m)||{}).name||""):" · "+x.chaps+" chapitre"+(x.chaps>1?"s":"")}</span><strong class="mastery ${masteryClass(x.pct)}">${x.pct} %</strong></li>`).join("")}</ul>`:`<p class="note">Pas encore d'examen blanc. <a href="examen.html">En lancer un</a></p>`}</section>

  <section class="panel"><h2 class="theme-title">Mes 20 points faibles</h2><div id="weak"><p class="note">Chargement…</p></div></section>

  <section class="panel"><h2 class="theme-title">À rouvrir</h2>
    <p class="note">Chapitres pas ouverts depuis une semaine ou plus.</p>
    ${stale.length?`<ul class="links">${stale.map(x=>`<li><a href="${chLink(x.m.id,x.c.id)}">${esc(x.m.emoji||"")} ${esc(x.c.name)}</a> <small class="note">${x.v===undefined?"jamais ouvert":`il y a ${today()-x.v} jours`}${x.p!==null?` · ${x.p} %`:""}</small></li>`).join("")}</ul>`:`<p>Tout a été ouvert cette semaine. 👏</p>`}</section>

  <section class="panel"><h2 class="theme-title">Favoris et notes</h2>
    ${F.length||N.length?"":`<p class="note">Touche ☆ ou 📝 sur une notion pour la retrouver ici.</p>`}
    ${F.length?`<p class="label">★ Favoris</p><ul class="links">${F.sort((a,b)=>b[1].ts-a[1].ts).map(([k,x])=>`<li><a href="${chLink(x.m,x.c,x.id)}">${esc(x.name)}</a> <small class="note">${esc(cname(x.m,x.c))}</small></li>`).join("")}</ul>`:""}
    ${N.length?`<p class="label">📝 Mes notes</p><ul class="links notes">${N.sort((a,b)=>b[1].ts-a[1].ts).map(([k,x])=>`<li><a href="${chLink(x.m,x.c,x.id)}">${esc(x.name)}</a> <small class="note">${esc(cname(x.m,x.c))}</small><br>${esc(x.text)}</li>`).join("")}</ul>`:""}
    ${F.length?`<div class="actions"><a class="btn ghost" href="#" id="favCards">Réviser mes favoris en cartes</a></div>`:""}</section>

  <section class="panel" id="transfert"><h2 class="theme-title">Transférer ma progression</h2>
    <p class="note">Pour passer du téléphone à l'ordinateur (ou l'inverse) : copie le code ici, colle-le sur l'autre appareil. Les deux progressions sont fusionnées, rien n'est perdu.</p>
    <div class="actions"><button class="btn" id="exCopy">Copier mon code</button><button class="btn ghost" id="exFile">Télécharger un fichier</button></div>
    <textarea id="exCode" rows="3" readonly hidden></textarea>
    <p class="label" style="margin-top:14px">Sur l'autre appareil</p>
    <textarea id="imCode" rows="3" placeholder="Colle le code ici"></textarea>
    <div class="actions"><button class="btn" id="imGo">Importer le code</button><label class="btn ghost">Importer un fichier<input type="file" id="imFile" accept=".json,.txt,application/json" hidden></label></div>
    <p class="note" id="imMsg"></p></section>`;

  $("#goalSel").onchange=e=>{ gstore.set("goal",+e.target.value); pageSuivi(); };
  box.querySelectorAll("[data-date]").forEach(x=>x.onchange=()=>{ const D=gstore.get("dates",{}); if(x.value) D[x.dataset.date]=x.value; else delete D[x.dataset.date]; gstore.set("dates",D); pageSuivi(); });
  box.querySelectorAll("[data-clear]").forEach(x=>x.onclick=()=>{ const D=gstore.get("dates",{}); delete D[x.dataset.clear]; gstore.set("dates",D); pageSuivi(); });
  const fc=$("#favCards"); if(fc) fc.onclick=e=>{ e.preventDefault(); location.href="examen.html?fav=1"; };

  // Transfert
  $("#exCopy").onclick=async()=>{ const code=await packCode(exportData()), ta=$("#exCode"); ta.hidden=false; ta.value=code; ta.select();
    try{ await navigator.clipboard.writeText(code); $("#imMsg").textContent="Code copié. Colle-le sur l'autre appareil, dans cette même section."; }catch{ $("#imMsg").textContent="Sélectionne le code ci-dessus et copie-le."; } };
  $("#exFile").onclick=()=>{ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify(exportData())],{type:"application/json"}));
    a.download=`revisions-progression-${new Date().toISOString().slice(0,10)}.json`; a.click(); };
  const doImport=async txt=>{ try{ const n=mergeData(await unpackCode(txt)); $("#imMsg").textContent=`Progression importée et fusionnée (${n} éléments). La page se recharge…`; setTimeout(()=>location.reload(),900); }
    catch(e){ $("#imMsg").textContent="Code illisible : vérifie qu'il est complet. "+(e.message||""); } };
  $("#imGo").onclick=()=>{ const v=$("#imCode").value; if(v.trim()) doImport(v); };
  $("#imFile").onchange=async e=>{ const f=e.target.files[0]; if(f) doImport(await f.text()); };
  if(location.hash){ const el=document.getElementById(location.hash.slice(1)); if(el) el.scrollIntoView(); }

  // Points faibles (il faut charger les chapitres pour avoir le texte des questions)
  const touched=allCh.filter(x=>Object.values(store.get(x.m.id,x.c.id)).some(e=>e.f>0));
  const pools=await Promise.all(touched.map(async x=>{ try{ const d=await loadChapter(x.m.id,x.c.id), sc=store.get(x.m.id,x.c.id);
    return (d.questions||[]).filter(q=>sc[q.id]).map(q=>Object.assign({},q,{_m:x.m,_c:x.c,_s:sc[q.id]})); }catch{ return []; } }));
  const top=weakTop(pools.flat(),20);
  $("#weak").innerHTML=top.length?`<ol class="weak">${top.map(q=>`<li><a href="${ficheUrl(q._m.id,q._c.id,q)}">${esc(plain(q.q).slice(0,140))}</a> <small class="note">${esc(q._c.name)} · ratée ${q._s.f} fois${q._s.last>=3?" · réussie la dernière fois":""}</small></li>`).join("")}</ol>
    <div class="actions"><a class="btn" href="examen.html?weak=1">S'entraîner sur ces ${top.length} questions</a></div>`:`<p class="note">Aucune question ratée pour l'instant.</p>`;
}

themeButton();
const page=document.body.dataset.page;
if(page==="accueil") pageAccueil();
else if(page==="matiere") pageMatiere();
else if(page==="chapitre") pageChapitre();
else if(page==="examen") pageExamen();
else if(page==="suivi") pageSuivi();
if("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
