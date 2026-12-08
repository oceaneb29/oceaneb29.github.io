/* Site de révisions biomed : moteur commun aux pages.
   Les contenus sont dans data/matieres.js (liste des matières et chapitres)
   et data/<matiere>/<chapitre>.js (le contenu d'un chapitre). */
(function(){
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// Mise en forme légère : **gras**, *italique*, `terme`, retours à la ligne
const fmt = s => esc(s).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\*([^*]+)\*/g,"<em>$1</em>").replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\n/g,"<br>");
const shuffle = a => {a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const params = new URLSearchParams(location.search);
const LETTERS = "ABCDEFGH";

// ---------- Thème clair / sombre ----------
try{const t=localStorage.getItem("theme"); if(t) document.documentElement.dataset.theme=t;}catch{}
function themeButton(){
  const b=$("#themeBtn"); if(!b) return;
  const cur=()=>document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
  const paint=()=>{b.textContent=cur()==="dark"?"☀️":"🌙"; b.title=cur()==="dark"?"Mode clair":"Mode sombre";};
  b.onclick=()=>{const n=cur()==="dark"?"light":"dark"; document.documentElement.dataset.theme=n; try{localStorage.setItem("theme",n);}catch{} paint();};
  paint();
}

// ---------- Progression (gardée sur l'appareil) ----------
const key = (m,c) => `biomed:${m}/${c}`;
const store = {
  get(m,c){try{return JSON.parse(localStorage.getItem(key(m,c))||"{}");}catch{return {};}},
  set(m,c,v){try{localStorage.setItem(key(m,c),JSON.stringify(v));}catch{}}
};
// Maîtrise d'un chapitre : moyenne des dernières notes, questions non tentées = 0
function chapterMastery(m,c,nbQuestions){
  const s=store.get(m,c); const ids=Object.keys(s);
  if(!ids.length || !nbQuestions) return null;
  return Math.round(100*ids.reduce((a,id)=>a+s[id].last,0)/(nbQuestions*4));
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
    s.onload=()=>{loaded[k]=loaded.__last; loaded.__last=null; ok(loaded[k]);};
    s.onerror=()=>ko(new Error("Chapitre introuvable : "+k));
    document.head.append(s);
  });
}
const matieres = () => window.MATIERES || [];
const findMatiere = id => matieres().find(m=>m.id===id);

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
      ${m.demo?`<span><span class="tag">Exemple</span></span>`:""}
      <p>${esc(m.desc||"")}</p>
      <div class="meta"><span>${n} chapitre${n>1?"s":""}</span><span>${avg===null?"pas encore commencé":avg+" % maîtrisé"}</span></div>
      <div class="mini-track"><div style="width:${avg||0}%"></div></div>
    </a>`;
  }).join("");

  // Recherche dans tous les chapitres (chargés à la première frappe)
  const input=$("#search"), out=$("#results"); let all=null;
  input.addEventListener("input", async ()=>{
    const q=input.value.trim().toLowerCase();
    if(q.length<2){out.innerHTML="";return;}
    if(!all){
      all=[];
      for(const m of matieres()) for(const c of (m.chapitres||[])){
        try{ const d=await loadChapter(m.id,c.id);
          (d.terms||[]).forEach(t=>all.push({m,c,name:t.name,txt:(t.name+" "+(t.def||"")+" "+(t.list||[]).join(" ")).toLowerCase(),id:t.id}));
        }catch{}
      }
    }
    const hits=all.filter(x=>x.txt.includes(q)).slice(0,20);
    out.innerHTML=hits.length?hits.map(h=>`<a href="chapitre.html?m=${encodeURIComponent(h.m.id)}&c=${encodeURIComponent(h.c.id)}#${encodeURIComponent(h.id)}">${esc(h.name)}<small>${esc(h.m.name)} · ${esc(h.c.name)}</small></a>`).join(""):`<p class="note">Rien trouvé pour « ${esc(input.value)} ».</p>`;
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
  const THEMES=D.themes||[], TERMS=D.terms||[], QUESTIONS=D.questions||[], TABLES=D.tables||[];
  document.title=cMeta.name+" · "+m.name;
  const crumbM=$("#crumbM"); crumbM.textContent=m.name; crumbM.href="matiere.html?m="+encodeURIComponent(m.id);
  $("#cTitle").textContent=cMeta.name; $("#cEyebrow").textContent=m.name; $("#cIntro").innerHTML=fmt(D.intro||cMeta.desc||"");
  if(D.source) $("#cSource").innerHTML=`<span class="label">Source</span>${fmt(D.source)}`;
  const ISSUES="https://github.com/oceaneb29/oceaneb29.github.io/issues/new";
  const issueUrl=(title,body)=>ISSUES+"?title="+encodeURIComponent(title)+"&body="+encodeURIComponent(body);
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
  document.querySelectorAll("nav.tabs button").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
  function show(v){
    document.querySelectorAll("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===v)));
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
      TERMS.filter(x=>x.t===t.id).forEach(x=>{
        const c=document.createElement("article"); c.className="card"+(hide?" hidden-def":""); if(x.id) c.id=x.id;
        c.innerHTML=`<h3>${esc(x.name)}</h3>
          <button class="btn ghost reveal">Voir la réponse</button>
          ${x.def?`<p class="def">${fmt(x.def)}</p>`:""}
          ${x.list?`<ul>${x.list.map(l=>`<li>${fmt(l)}</li>`).join("")}</ul>`:""}
          ${x.img?`<img src="${esc(x.img)}" alt="${esc(x.imgAlt||x.name)}" loading="lazy">`:""}
          ${x.ex?`<p class="ex"><span class="label">Exemple</span>${fmt(x.ex)}</p>`:""}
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
  let qmode="exam", queue=[], qi=0, session=[];
  function renderModes(){
    const box=$("#qmodes"); box.innerHTML="";
    [{id:"exam",name:`Série (${Math.min(10,QUESTIONS.length)} questions)`},...(THEMES.length>1?THEMES.filter(t=>QUESTIONS.some(q=>q.t===t.id)).map(t=>({id:t.id,name:t.name})):[]),{id:"weak",name:"À revoir"}].forEach(o=>{
      const b=document.createElement("button"); b.className="chip"; b.textContent=o.name;
      b.setAttribute("aria-pressed",String(qmode===o.id));
      b.onclick=()=>{qmode=o.id;renderModes();startQueue();};
      box.append(b);
    });
  }
  function startQueue(){
    let pool;
    if(qmode==="exam") pool=shuffle(QUESTIONS).slice(0,10);
    else if(qmode==="weak") pool=shuffle(QUESTIONS.filter(q=>!scores[q.id]||scores[q.id].last<3));
    else pool=shuffle(QUESTIONS.filter(q=>q.t===qmode));
    queue=pool; qi=0; session=[]; renderQuestion();
  }
  function record(q,score){
    const prev=scores[q.id];
    scores[q.id]={last:score,best:Math.max(score,prev?prev.best:0)};
    store.set(m.id,cId,scores); session.push({q,score});
  }
  const stateClass=s=>s>=3?"s-good":s>=2?"s-mid":"s-low";
  function renderQuestion(){
    const box=$("#qbox");
    if(!QUESTIONS.length){box.innerHTML=`<p>Pas encore de questions pour ce chapitre.</p>`;return;}
    if(!queue.length){box.innerHTML=`<p>Rien à revoir : toutes les questions ont au moins 3/4. Lance une série pour vérifier.</p>`;return;}
    if(qi>=queue.length){renderSessionEnd();return;}
    const q=queue[qi];
    const head=`<div class="qmeta"><span>${esc(themeOf(q.t).name)}</span><span>Question ${qi+1} / ${queue.length} · <a class="report" target="_blank" rel="noopener" href="${issueUrl("Erreur question "+q.id+" · "+chapLabel, chapRef+"Question ("+q.id+") : "+String(q.q).replace(/<[^>]+>/g,"")+"\n\nCe qui ne va pas :\n\nLa bonne réponse :\n")}" title="Signaler une erreur dans cette question">⚠️ Signaler</a></span></div><p class="qtext">${fmt(q.q)}</p>`;
    if(q.choices) renderQcm(q,head); else renderOpen(q,head);
  }
  function nextBtn(){return `<div class="actions"><button class="btn" id="next">${qi+1<queue.length?"Question suivante":"Voir le résultat"}</button></div>`;}
  function bindNext(){ $("#next").onclick=()=>{qi++;renderQuestion();}; $("#next").focus(); }

  // QCM : une ou plusieurs bonnes réponses (answer = liste d'indices)
  function renderQcm(q,head){
    const answer=[].concat(q.answer); const multi=answer.length>1||q.multi;
    const order=q.keepOrder?q.choices.map((_,i)=>i):shuffle(q.choices.map((_,i)=>i));
    const picked=new Set();
    $("#qbox").innerHTML=head+`<p class="note">${multi?"Plusieurs réponses possibles.":"Une seule réponse."}</p>
      <div class="choices">${order.map((ci,k)=>`<button class="choice" data-i="${ci}" aria-pressed="false"><span class="k">${LETTERS[k]}</span><span>${fmt(q.choices[ci])}</span></button>`).join("")}</div>
      <div class="actions"><button class="btn" id="check" ${multi?"":"hidden"}>Valider</button></div><div id="result"></div>`;
    const btns=[...document.querySelectorAll(".choice")];
    btns.forEach(b=>b.onclick=()=>{
      const i=+b.dataset.i;
      if(multi){ picked.has(i)?picked.delete(i):picked.add(i); b.setAttribute("aria-pressed",String(picked.has(i))); }
      else { picked.clear(); picked.add(i); check(); }
    });
    $("#check").onclick=()=>{ if(picked.size) check(); };
    function check(){
      btns.forEach(b=>{const i=+b.dataset.i; b.disabled=true;
        if(answer.includes(i)) b.classList.add("right"); else if(picked.has(i)) b.classList.add("wrong");});
      $("#check").hidden=true;
      const exact=answer.length===picked.size&&answer.every(i=>picked.has(i));
      let score;
      if(exact) score=4;
      else if(multi){ const err=[...picked].filter(i=>!answer.includes(i)).length+answer.filter(i=>!picked.has(i)).length; score=err===1?2:0; }
      else score=0;
      record(q,score);
      $("#result").innerHTML=`<div class="result ${stateClass(score)}"><h4>${exact?"Juste":score?"Presque : une erreur":"Faux"}</h4>${q.expl?`<p>${fmt(q.expl)}</p>`:""}</div>`+nextBtn();
      bindNext();
    }
  }
  // Question ouverte : on rédige, puis on coche les points présents
  function renderOpen(q,head){
    $("#qbox").innerHTML=head+`<label for="answer" class="label">Ta réponse</label>
      <textarea id="answer" placeholder="Rédige ta réponse, ou dis-la à voix haute, puis compare."></textarea>
      <div class="actions"><button class="btn" id="compare">Comparer avec la correction</button></div><div id="result"></div>`;
    $("#compare").onclick=()=>{
      $("#compare").disabled=true;
      const pts=q.pts||[];
      $("#result").innerHTML=`<div class="model"><span class="label">Réponse modèle</span><p>${fmt(q.model||"")}</p></div>
        ${pts.length?`<div class="result"><h4>Coche ce que tu avais</h4><div class="selfcheck">${pts.map((p,i)=>`<label><input type="checkbox" id="pt${i}"> <span>${fmt(p)}</span></label>`).join("")}</div>
        <div class="actions"><button class="btn" id="validate">Valider</button></div></div>`:
        `<div class="actions"><button class="btn ghost" data-s="0">Je ne savais pas</button><button class="btn ghost" data-s="2">À moitié</button><button class="btn" data-s="4">Je savais</button></div>`}`;
      const done=score=>{
        record(q,score);
        $("#result").insertAdjacentHTML("beforeend",`<div class="result ${stateClass(score)}"><h4>${score} / 4</h4></div>`+nextBtn());
        document.querySelectorAll("#result .btn:not(#next), #result input").forEach(b=>b.disabled=true);
        bindNext();
      };
      if(pts.length) $("#validate").onclick=()=>done(Math.round(4*pts.filter((p,i)=>$("#pt"+i).checked).length/pts.length));
      else document.querySelectorAll("#result [data-s]").forEach(b=>b.onclick=()=>done(+b.dataset.s));
    };
  }
  function renderSessionEnd(){
    const total=session.reduce((s,x)=>s+x.score,0), max=session.length*4;
    const sur6=max?Math.round(6*total/max*4)/4:0;
    const weak=session.filter(x=>x.score<3);
    $("#qbox").innerHTML=`<p class="label">Résultat de la série</p>
      <div class="score-big">${Math.round(100*total/max)} %</div>
      <p class="note">Soit environ ${String(sur6).replace(".",",")} / 6.</p>
      ${weak.length?`<p><strong>À retravailler :</strong></p><ul>${weak.map(x=>`<li>${fmt(x.q.q)}</li>`).join("")}</ul>`:`<p>Tout est juste dans cette série. 🎉</p>`}
      <div class="actions"><button class="btn" id="again">Nouvelle série</button><button class="btn ghost" id="toWeak">Revoir mes erreurs</button></div>`;
    $("#again").onclick=startQueue;
    $("#toWeak").onclick=()=>{qmode="weak";renderModes();startQueue();};
  }

  // ----- Bilan -----
  function renderBilan(){
    const done=QUESTIONS.filter(q=>scores[q.id]); const box=$("#bilan");
    if(!done.length){box.innerHTML=`<p>Pas encore de réponses. Va dans « S'interroger » : ta maîtrise par thème s'affichera ici.</p>`;return;}
    const p=chapterMastery(m.id,cId,QUESTIONS.length);
    box.innerHTML=`<p class="label">Maîtrise du chapitre</p><div class="score-big">${p} %</div>
      <p class="note">${done.length} questions tentées sur ${QUESTIONS.length}. Les questions pas encore tentées comptent pour 0.</p>
      <div class="bars">${THEMES.filter(t=>QUESTIONS.some(q=>q.t===t.id)).map(t=>{const x=themeMastery(t.id);
        return `<div class="bar"><span class="name">${esc(t.name)}</span><div class="track"><div class="fill" style="width:${x??0}%"></div></div><span>${x===null?"–":x+" %"}</span></div>`;}).join("")}</div>
      <div class="actions"><button class="btn ghost" id="reset">Effacer ma progression</button></div>
      <p class="note" id="resetConfirm" hidden>Touche encore une fois pour confirmer.</p>`;
    let armed=false;
    $("#reset").onclick=()=>{if(!armed){armed=true;$("#resetConfirm").hidden=false;return;} scores={};store.set(m.id,cId,scores);renderBilan();renderCards();};
  }

  renderFilters(); renderCards(); renderModes(); startQueue();
  if(!TERMS.length) show("interro");
}

themeButton();
const page=document.body.dataset.page;
if(page==="accueil") pageAccueil();
else if(page==="matiere") pageMatiere();
else if(page==="chapitre") pageChapitre();
})();
