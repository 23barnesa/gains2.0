// Machine IDs are immutable. Legacy catalogue names already served as IDs.
const byId = id => document.getElementById(id);
const machineIds = () => [...Object.keys(D.library), ...Object.keys(EXERCISES)];
const machineName = id => {
  const entry=D.library[id]; if(!entry)return id;
  const duplicate=Object.entries(D.library).some(([key,e])=>key!==id && e.name===entry.name)||Object.hasOwn(EXERCISES,entry.name);
  return entry.name+(duplicate?" · "+id.slice(-6):"");
};
const machineMeta = id => D.library[id] || EXERCISES[id];
const machineKey = exercise => exercise.machineId || exercise.name;
const machineHistory = id => D.workouts.flatMap(w => (w.exercises || [])
  .filter(e => machineKey(e) === id && e.sets?.length).map(e => ({exercise:e, workout:w})));
const primaryMuscle = id => Object.entries(machineMeta(id)?.muscles || {}).sort((a,b)=>b[1]-a[1])[0]?.[0];
const patternGroups = ["Incline press","Chest press","Chest fly","Overhead press","Lateral raise","Elbow extension","Overhead elbow extension","Vertical pull","Horizontal pull","Vertical pull","Rear delt fly","Elbow flexion","Elbow flexion","Knee-dominant press","Knee extension","Knee flexion","Knee flexion","Hip extension","Calf raise"];
const patterns = new Map();
Object.keys(OU_OPTION_GROUPS).forEach((base,i) => {
  patterns.set(base,patternGroups[i]);
  for (const option of EXERCISES[base].swaps) if (!patterns.has(option)) patterns.set(option,patternGroups[i]);
});
// Curated movement families supplement the original OU equipment list.
const additionalFamilies = [
  ["Incline press","Upper chest",["Front delts","Triceps"],90,["Smith low-incline press","Low-incline dumbbell squeeze press","Converging incline chest press"]],
  ["Chest press","Mid/lower chest",["Front delts","Triceps"],90,["Flat dumbbell bench press","Neutral-grip floor press","Single-arm plate-loaded chest press","Elevated push-up"]],
  ["Chest fly","Mid/lower chest",["Front delts"],75,["Seated cable fly","Incline bench cable fly","Unilateral pec deck"]],
  ["Horizontal pull","Upper/mid back",["Lats","Biceps","Rear delts"],90,["Seal row","Incline bench dumbbell row","Chest-supported T-bar row","Unilateral supported cable row","Wide-grip supported machine row"]],
  ["Vertical pull","Lats",["Biceps","Upper/mid back"],90,["Half-kneeling cable pulldown","Neutral MAG-grip pulldown","Independent-arm high pulldown","Supinated cable pulldown"]],
  ["Lateral raise","Side delts",[],60,["Cuff cable lateral raise","Seated dumbbell lateral raise","Side-lying dumbbell lateral raise"]],
  ["Rear delt fly","Rear delts",["Upper/mid back"],60,["Bent-arm reverse fly machine","Cross-cable rear delt fly","Incline bench reverse fly"]],
  ["Elbow flexion","Biceps",[],60,["Spider curl","High cable curl","Incline hammer curl","Concentration curl","Dual low-pulley cable curl"]],
  ["Elbow extension","Triceps",[],60,["Cross-body cuff pushdown","Dual rope pushdown","Single-arm reverse-grip pushdown"]],
  ["Overhead elbow extension","Triceps",[],75,["Incline cable triceps extension","Two-hand overhead rope extension"]],
  ["Knee-dominant press","Quads",["Glutes"],90,["Horizontal sled leg press","45-degree sled leg press","Selectorized seated leg press"]],
  ["Knee flexion","Hamstrings",[],75,["Prone single-leg machine curl","Ankle-strap standing leg curl","Slider leg curl"]],
  ["Hip extension","Glutes",["Hamstrings"],90,["Machine glute bridge","Dumbbell glute bridge","Bench-supported band hip thrust"]],
  ["Calf raise","Calves",[],60,["Smith standing calf raise","Horizontal leg press calf press","Single-leg seated calf raise"]],
  ["Hip abduction","Hip abductors",["Glutes"],60,["Seated hip abduction","Standing cable hip abduction","Side-lying hip abduction"]],
  ["Hip adduction","Adductors",[],60,["Seated hip adduction","Standing cable hip adduction"]],
  ["Trunk stabilization","Core",[],60,["Pallof press","Dead bug","Bird dog"]],
  ["External rotation","Rotator cuff",[],60,["Cable external rotation","Side-lying dumbbell external rotation"]]
];
for(const [pattern,primary,secondary,rest,names] of additionalFamilies){
  if(!MUSCLES.includes(primary))MUSCLES.push(primary);
  for(const name of names){
    patterns.set(name,pattern);
    EXERCISES[name]={rest,muscles:{...Object.fromEntries(secondary.map(m=>[m,.35])),[primary]:1},swaps:[]};
  }
}
const patternOf = id => D.library[id]?.pattern || patterns.get(id) || "";
function eligible(id) {
  const status = D.machineSettings[id]?.status;
  if(!status && /(?:squat|deadlift|preacher)/i.test(machineName(id)))return false;
  if (["Unavailable","Discomfort","Dislike"].includes(status)) return false;
  return !D.swaps.some(s => (s.fromId || s.from) === id && (
    (!status && ["Don't like it","Discomfort"].includes(s.reason)) ||
    (s.reason === "Equipment taken" && dateKey(s.date) === dateKey())));
}
function rankMachines(base, occupied = []) {
  const setsByMuscle = {};
  for (const w of D.workouts.filter(w=>workoutWithinDays(w,7))) {
    for (const e of w.exercises || []) for (const [m,share] of Object.entries(machineMeta(machineKey(e))?.muscles || {})) {
      setsByMuscle[m] = (setsByMuscle[m] || 0) + (e.sets?.length || 0)*share;
    }
  }
  return machineIds().filter(id => eligible(id) && !occupied.includes(id) &&
    (id === base || patternOf(id).toLowerCase() === patternOf(base).toLowerCase() || primaryMuscle(id) === primaryMuscle(base)))
    .map(id => {
      const history = machineHistory(id), picks = D.swaps.filter(s=>(s.toId||s.to)===id).length;
      const away = D.swaps.filter(s=>(s.fromId||s.from)===id && s.reason!=="Equipment taken").length;
      const best = h => Math.max(...h.exercise.sets.map(s => Number(s.weight)*(1+Number(s.reps)/30)));
      const progressing = history.length>1 && best(history[0])>best(history[1]);
      const age = history.length ? (Date.now()-workoutDate(history[0].workout))/86400000 : Infinity;
      const preference = D.machineSettings[id]?.status === "Favorite";
      const accessory=(machineMeta(base)?.rest||90)<90;
      const week=Math.floor(new Date(trainingWeekKey()+"T12:00:00").getTime()/604800000);
      let seed=week;
      for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
      const rotation=accessory && !preference && !progressing ? (seed%997)/997*2.5-(age<8?2:0) : 0;
      const score = rotation+(id===base?2:0) + (patternOf(id)===patternOf(base)?4:0) + (preference?9:0) +
        Math.min(4,history.length) + Math.min(6,picks*2) - Math.min(6,away*2) + (progressing?3:0) -
        (age<2?2:0) - Math.min(1,(setsByMuscle[primaryMuscle(id)]||0)/16);
      return {id,score};
    }).sort((a,b)=>b.score-a.score).map(x=>x.id);
}
function makeRow(id,template,slot) {
  const detail=D.library[id];
  return {machineId:id,name:machineName(id),base:template?.base||id,slot,
    sets:detail?.sets||template?.sets||3,range:detail?.range||template?.range||"8–12"};
}
function ensureDraft() {
  const fresh=!D.workoutDraft || D.workoutDraft.day!==day;
  if(fresh) D.workoutDraft={id:uid(),day,startedAt:isoNow(),sets:{},swaps:{},hasData:false};
  const draft=D.workoutDraft;
  if(Array.isArray(draft.rows)) return;
  draft.sets ||= {}; draft.swaps ||= {};
  const occupied=[];
  draft.rows=legacyProgram().map((entry,i)=>{
    const override=D.programOverrides[day]?.[i];
    const weekly=D.trainingWeek?.overrides?.[day]?.[i];
    const manual=weekly?.userSelected?weekly:override;
    const requested=manual?.machineId||manual?.name;
    const chosen=requested && eligible(requested)?requested:null;
    const ranked=fresh && !chosen ? rankMachines(entry.base,occupied) : [];
    const id=fresh ? chosen||ranked[0]||entry.base : draft.swaps[i]?.machineId||draft.swaps[i]?.name||entry.name;
    occupied.push(id);
    const row=makeRow(id,entry,i);
    if(!fresh) Object.assign(row,{sets:entry.sets,range:entry.range});
    if(fresh && !chosen && !ranked.length) row.sets=0;
    return row;
  });
  draft.hasData ||= Object.keys(draft.sets).length>0 || Object.keys(draft.swaps).length>0;
  save();
}
function currentProgram(){ensureDraft();return D.workoutDraft.rows;}
function protectedCount(index) {
  let count=0;
  for(const [key,set] of Object.entries(D.workoutDraft.sets)) {
    const [row,position]=key.split(":").map(Number);
    if(row===index && (set.logged || ["weight","reps","rir"].some(k=>set[k]!=null && set[k]!==""))) count=Math.max(count,position+1);
  }
  return count;
}
function markChanged(){D.workoutDraft.customized=true;D.workoutDraft.hasData=true;save();}
function changeMachine(index,id,scope,reason) {
  const rows=currentProgram();
  if(index===null){rows.push(makeRow(id,null,null));markChanged();return;}
  const old=rows[index];
  if(!old || old.machineId===id)return;
  const next=makeRow(id,old,old.slot);
  const keep=protectedCount(index);
  if(keep){
    const remaining=Math.max(1,old.sets-keep);
    old.sets=keep;old.slot=null;
    next.sets=Math.min(remaining,next.sets);
    rows.push(next);
  } else rows[index]=next;
  if(next.slot!=null && scope!=="today"){
    const target=scope==="week"?(ensureTrainingWeek().overrides||={}):D.programOverrides;
    (target[day]||={})[next.slot]={machineId:id,name:machineName(id),userSelected:true,reason};
    if(scope==="permanent" && D.trainingWeek?.overrides?.[day])delete D.trainingWeek.overrides[day][next.slot];
  }
  D.swaps.unshift({id:uid(),date:isoNow(),day,index,fromId:old.machineId,from:old.name,toId:id,to:machineName(id),reason,permanent:scope==="permanent"});
  markChanged();
}
function options(items, selected) {
  return items.map(([value,label])=>`<option value="${escapeHTML(value)}" ${value===selected?"selected":""}>${escapeHTML(label)}</option>`).join("");
}
function showSwap(index, selected, priorReason) {
  const row=index==null?null:currentProgram()[index];
  const ranked=row?rankMachines(row.base,currentProgram().map(r=>r.machineId)):[];
  const ids=[...new Set([...ranked,...machineIds()])].filter(id=>id!==row?.machineId);
  openModal(`<h2>${row?"Swap "+escapeHTML(row.name):"Add exercise"}</h2>
    <label>Machine<select id="machinePick">${options(ids.map(id=>[id,machineName(id)]),selected)}</select></label>
    <button id="customMachine">Enter a new machine</button>
    ${row?`<label>Reason<select id="swapReason">${options(["Prefer another","Equipment taken","Discomfort","Don't like it"].map(s=>[s,s]),priorReason)}</select></label>`:""}
    <div class="button-stack"><button id="todayPick" class="primary">${row?"Use today":"Add to workout"}</button>
    ${row?.slot!=null?'<button id="weekPick">Use this week</button><button id="alwaysPick">Make permanent</button>':""}
    <button onclick="closeModal()">Cancel</button></div>`);
  const reason=()=>byId("swapReason")?.value||"Added";
  byId("customMachine").onclick=()=>{const why=reason();openMachine(null,id=>showSwap(index,id,why));};
  for(const [button,scope] of [["todayPick","today"],["weekPick","week"],["alwaysPick","permanent"]]){
    if(byId(button))byId(button).onclick=()=>{changeMachine(index,byId("machinePick").value,scope,reason());closeModal();renderAll();};
  }
}
function renderLibrary(){
  const q=(byId("librarySearch")?.value||"").toLowerCase(), list=byId("machineList");
  const ids=machineIds().filter(id=>[machineName(id),patternOf(id),primaryMuscle(id)].join(" ").toLowerCase().includes(q));
  list.innerHTML=ids.map((id,i)=>`<button class="card wide" data-machine="${i}"><strong>${escapeHTML(machineName(id))}</strong>
    <small>${escapeHTML([primaryMuscle(id),patternOf(id),D.machineSettings[id]?.status].filter(Boolean).join(" · "))}</small></button>`).join("")||"<p>No matching exercises.</p>";
  list.onclick=e=>{const item=e.target.closest("[data-machine]");if(item)machineDetail(ids[Number(item.dataset.machine)]);};
}
function machineDetail(id){
  const data=machineMeta(id), history=machineHistory(id);
  const rests=D.restHistory.filter(r=>(r.machineId||r.exercise)===id);
  openModal(`<h2>${escapeHTML(machineName(id))}</h2><p>${escapeHTML(patternOf(id))} · ${escapeHTML(Object.keys(data.muscles).join(", "))}</p>
    ${data.range?`<p>${data.sets} sets · ${escapeHTML(data.range)} reps · ${data.rest}s rest</p>`:""}
    <label>Recommendation preference<select id="machineStatus">${options(["Neutral","Favorite","Dislike","Unavailable","Discomfort"].map(x=>[x,x]),D.machineSettings[id]?.status)}</select></label>
    ${D.library[id]?'<button id="editMachine">Edit classification</button>':""}<h3>Training history</h3>
    ${history.map(h=>`<p><b>${escapeHTML(workoutDate(h.workout).toLocaleDateString())}</b><br>${h.exercise.sets.map(s=>escapeHTML([s.weight+" lb × "+s.reps,s.rir+" RIR",s.actualRestSeconds!=null?s.actualRestSeconds+"s rest":""].filter(Boolean).join(" · "))).join("<br>")}</p>`).join("")||"<p>No completed sets yet.</p>"}
    <small>Recorded rests: ${rests.map(r=>Number(r.actualSeconds)+"s").join(", ")||"none"}</small><button onclick="closeModal()">Done</button>`);
  byId("machineStatus").onchange=e=>{D.machineSettings[id]={status:e.target.value};save();renderLibrary();};
  if(byId("editMachine"))byId("editMachine").onclick=()=>openMachine(id,()=>machineDetail(id));
}
async function trainingRequest(type,payload){
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),35000);
  try{
    const response=await fetch(COACH_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type,...payload}),signal:controller.signal});
    if(!response.ok)throw Error("Coach unavailable");
    return await response.json();
  }finally{clearTimeout(timer);}
}
function openMachine(id=null,onSaved=null){
  const existing=D.library[id]||{};
  openModal(`<h2>${id?"Edit machine":"New machine"}</h2><form id="machineForm">
    <label>Machine or exercise name<input name="name" required maxlength="100" placeholder="Hammer Strength incline · left station"></label>
    <label>Movement details<input name="description" maxlength="300" placeholder="Seat angle, handles and how you move"></label>
    <button type="button" id="recognize">Identify with AI</button><p id="recognitionStatus" role="status"></p>
    <label>Primary muscle<input required name="primary" list="muscleChoices"></label>
    <datalist id="muscleChoices">${options(MUSCLES.map(m=>[m,m]))}</datalist>
    <label>Secondary muscles (comma separated)<input name="secondary"></label>
    <label>Movement pattern<input required name="pattern" list="patternChoices"></label><datalist id="patternChoices">${options([...new Set(patternGroups)].map(p=>[p,p]))}</datalist>
    <div class="two-col"><label>Minimum reps<input name="min" required type="number" min="1" max="100"></label>
    <label>Maximum reps<input name="max" required type="number" min="1" max="100"></label>
    <label>Sets<input name="sets" required type="number" min="1" max="20"></label>
    <label>Rest (seconds)<input name="rest" required type="number" min="1" max="1800"></label></div>
    <button class="primary wide">Save machine</button><button type="button" onclick="closeModal()">Cancel</button></form>`);
  const form=byId("machineForm"), fields=form.elements, msg=byId("recognitionStatus");
  function fill(values){for(const [key,value] of Object.entries(values))if(fields.namedItem(key))fields.namedItem(key).value=value??"";}
  if(id)fill(existing);
  byId("recognize").onclick=async e=>{
    if(!fields.name.value.trim())return fields.name.reportValidity();
    const button=e.currentTarget, name=fields.name.value, description=fields.description.value;
    button.disabled=true;msg.textContent="Identifying movement…";
    try{
      const r=await trainingRequest("classify_machine",{name,description,muscles:MUSCLES,patterns:[...new Set(patterns.values())]});
      if(name!==fields.name.value||description!==fields.description.value)return;
      if(r.question || !validClass(r))msg.textContent=r.question||"Describe the motion and equipment, or enter the classification below.";
      else {fill({...r,secondary:r.secondary.join(", ")});msg.textContent="Review and correct the suggested details before saving.";}
    }catch{msg.textContent="AI unavailable. Enter the details yourself or retry.";}
    finally{button.disabled=false;}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const value=Object.fromEntries(new FormData(form));
    for(const key of ["min","max","sets","rest"])value[key]=Number(value[key]);
    const secondary=value.secondary.split(",").map(s=>s.trim()).filter(Boolean);
    if(!value.name.trim() || !validClass({...value,secondary})) {msg.textContent="Check the muscles, pattern and rep range.";return;}
    const key=id||"machine-"+uid();
    const muscles=Object.fromEntries(secondary.map(m=>[m,.35]));muscles[value.primary.trim()]=1;
    D.library[key]={...value,name:value.name.trim(),primary:value.primary.trim(),pattern:value.pattern.trim(),muscles,range:value.min+"–"+value.max};
    save();renderLibrary();if(onSaved)onSaved(key);else machineDetail(key);
  };
}
function validClass(r){
  return typeof r.primary==="string" && r.primary.trim() && typeof r.pattern==="string" && r.pattern.trim() &&
    Array.isArray(r.secondary) && r.secondary.every(s=>typeof s==="string") &&
    [r.min,r.max,r.rest,r.sets].every(Number.isInteger) && r.min>=1 && r.max>=r.min && r.max<=100 && r.sets>=1 && r.sets<=20 && r.rest>=1 && r.rest<=1800;
}

function proposalState(){
  return JSON.stringify([D.workoutDraft,D.trainingPlan,D.extraSessions,D.machineSettings]);
}
function openAdjustment(request=""){
  ensureDraft();
  openModal(`<h2>Adjust workout</h2><p>Tell Coach what changed. Entered sets stay with their machine.</p>
    <label>Request<textarea id="adjustRequest" maxlength="600" placeholder="I have 20 minutes left and my shoulders are sore. Keep my push workout."></textarea></label>
    <button id="askAdjustment" class="primary wide">Preview changes</button><p id="adjustStatus" role="status"></p>
    <button onclick="closeModal()">Cancel</button>`);
  const input=byId("adjustRequest"),status=byId("adjustStatus");
  input.value=request;
  byId("askAdjustment").onclick=async e=>{
    if(!input.value.trim()){input.focus();return;}
    const button=e.currentTarget,revision=proposalState();button.disabled=true;status.textContent="Reviewing your workout…";
    const rows=currentProgram(), ids=machineIds().filter(eligible);
    try{
      const proposal=await trainingRequest("adjust_workout",{request:input.value,split:D.trainingPlan.splitId,day,
        rows:rows.map((r,i)=>({row:i,name:r.name,muscles:Object.keys(machineMeta(r.machineId)?.muscles||{}),sets:r.sets,protected:protectedCount(i),logged:Object.entries(D.workoutDraft.sets).filter(([k,s])=>k.startsWith(i+":")&&s.logged).length})),
        catalog:ids.map((id,i)=>[i,machineName(id),primaryMuscle(id),D.machineSettings[id]?.status||""]),
        next:weekStatus().remaining, recent:D.workouts.slice(0,3).map(w=>({day:w.day,date:w.completedAt||w.date})), schedule:D.schedule.workoutRequests});
      if(!button.isConnected || byId("modal").classList.contains("hidden"))return;
      if(revision!==proposalState())throw Error("Workout changed. Request a fresh preview.");
      if(proposal.question){status.textContent=proposal.question;return;}
      previewAdjustment(proposal,ids,revision);
    }catch(error){status.textContent=error.message==="Workout changed. Request a fresh preview."?error.message:"Coach could not prepare a valid plan. Your workout is saved. Retry or use Add exercise or Swap.";}
    finally{button.disabled=false;}
  };
}
function checkedAdjustment(p,ids){
  const rows=currentProgram(),seen=new Set();
  if(!Array.isArray(p.changes)||!Array.isArray(p.add)||!Array.isArray(p.later)||typeof p.reason!=="string")throw Error();
  const split=p.split||"";
  if(split && !Object.hasOwn(TRAINING_PROGRAMS,split))throw Error();
  const changes=p.changes.map(({row,sets})=>{
    if(!Number.isInteger(row)||!rows[row]||seen.has(row)||!Number.isInteger(sets)||sets<0||sets>20)throw Error();
    seen.add(row);return {row,sets:Math.max(sets,protectedCount(row))};
  }).filter(c=>rows[c.row].sets!==c.sets);
  const additions=list=>list.map(({machine,sets})=>{
    if(!Number.isInteger(machine)||!ids[machine]||!eligible(ids[machine])||!Number.isInteger(sets)||sets<1||sets>20)throw Error();
    return {...makeRow(ids[machine],null,null),sets};
  });
  const add=additions(p.add), later=additions(p.later);
  if(changes.length+add.length+later.length===0 && (!split||split===D.trainingPlan.splitId))throw Error();
  return {changes,add,later,split,reason:p.reason};
}
function previewAdjustment(raw,ids,revision){
  const p=checkedAdjustment(raw,ids),rows=currentProgram();
  const lines=[...p.changes.map(c=>rows[c.row].name+" · "+rows[c.row].sets+" → "+c.sets+" sets"),
    ...p.add.map(r=>"Add today · "+r.name+" × "+r.sets),
    ...p.later.map(r=>"Follow-up workout · "+r.name+" × "+r.sets)];
  if(p.split)lines.push("After this workout · "+TRAINING_PROGRAMS[p.split].name);
  openModal(`<h2>Coach’s proposed changes</h2><p>${escapeHTML(p.reason)}</p><ul>${lines.map(l=>"<li>"+escapeHTML(l)+"</li>").join("")}</ul><button id="acceptAdjustment" class="primary wide">Apply to my plan</button><button onclick="closeModal()">Keep current plan</button>`);
  byId("acceptAdjustment").onclick=()=>{
    if(revision!==proposalState())return toast("Workout changed. Request a fresh preview.");
    for(const c of p.changes)rows[c.row].sets=c.sets;
    rows.push(...p.add);
    if(p.later.length)(D.extraSessions||=[]).push({id:uid(),name:"Follow-up to "+day,rows:p.later});
    if(p.split)D.workoutDraft.nextSplit=p.split;
    markChanged();closeModal();renderAll();toast("Workout updated");
  };
}
function renderExtraSessions(){
  let box=byId("extraSessions");
  if(!box){box=document.createElement("div");box.id="extraSessions";byId("dailyTraining").after(box);}
  box.replaceChildren();
  for(const session of D.extraSessions||[]){
    const button=document.createElement("button");button.className="card wide";button.textContent=session.name+" · "+session.rows.map(r=>r.name).join(", ");
    button.onclick=()=>{
      if(D.workoutDraft?.hasData && D.workoutDraft.extraId!==session.id)return toast("Finish your current workout before starting this one");
      day=session.name;D.workoutDraft={id:uid(),day,startedAt:isoNow(),sets:{},swaps:{},rows:session.rows.map(r=>({...r})),extraId:session.id,hasData:true};
      markChanged();renderAll();go("workout");
    };
    if(D.workoutDraft?.extraId!==session.id)box.append(button);
  }
}
renderAll();go("today");
