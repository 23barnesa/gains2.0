// Run with node --test tests/workout-browser.cjs. Set CHROME_BIN on other platforms.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
async function browserCases(){
  function check(value,label){if(!value)throw Error(label);}
  const previous=JSON.stringify(D.workouts),archived=JSON.stringify(D.foods);
  check(byId("wt") && !byId("food") && !byId("cals"),"nutrition navigation and weight");
  check(!document.body.innerText.includes("archived-entry"),"calendar privacy");
  check(!("nutrition" in buildCoachContext()),"training-only AI context");
  check(machineIds().length>150,"expanded catalogue");
  check(currentProgram()[0].machineId==="Hammer Strength Incline Press","legacy draft identity");
  check(D.workoutDraft.sets["0:0"].logged && D.workoutDraft.sets["0:1"].weight==="55","legacy draft contents");
  const original=currentProgram()[0].machineId;
  showSwap(0);byId("customMachine").click();
  const form=byId("machineForm"),f=form.elements;
  f.name.value="Station A";
  window.fetch=async()=>({ok:true,json:async()=>({question:"Which way do you press?"})});
  await byId("recognize").onclick({currentTarget:byId("recognize")});
  check(byId("recognitionStatus").textContent.includes("Which way") && !f.primary.value,"ambiguous recognition");
  window.fetch=async()=>({ok:true,json:async()=>({question:"",primary:"Upper chest",secondary:["Triceps"],pattern:"Incline press",min:8,max:12,sets:3,rest:90})});
  await byId("recognize").onclick({currentTarget:byId("recognize")});
  check(f.primary.value==="Upper chest","classification");
  f.rest.value=95;form.requestSubmit();
  const id=byId("machinePick").value;byId("alwaysPick").click();
  const added=currentProgram().at(-1),newIndex=currentProgram().length-1;
  check(added.machineId===id && D.programOverrides.PUSH[0].machineId===id,"permanent custom replacement");
  check(currentProgram()[0].machineId===original && currentProgram()[0].sets===2,"original set ownership");
  check(!D.workoutDraft.sets[newIndex+":0"] && recommendedRest(id)===95,"independent history");
  machineDetail(id);byId("editMachine").click();byId("machineForm").elements.pattern.value="Incline press";byId("machineForm").requestSubmit();
  check(Object.keys(D.library).length===1,"edit preserves ID");
  updateDraft(newIndex,0,"weight","75");updateDraft(newIndex,0,"reps","9");updateDraft(newIndex,0,"rir","1");logSet(newIndex,0);skipRest();
  check(D.restHistory[0].machineId===id,"rest owned by exact machine");
  check(collectWorkout().find(e=>e.machineId===id).sets[0].weight===75,"replacement log");
  changeMachine(null,"Calf Raise","today","Added");
  const count=currentProgram().length;
  openAdjustment("Only 20 minutes and my shoulder is sore. Move remaining pressing to later.");
  window.fetch=async(url,req)=>{const body=JSON.parse(req.body);
    const machine=body.catalog.find(c=>c[1]==="Cable Lateral Raise")[0];
    return {ok:true,json:async()=>({reason:"Shorter session",question:"",changes:[{row:0,sets:0}],add:[{machine,sets:2}],later:[{machine,sets:3}],split:"upper_lower"})};};
  await byId("askAdjustment").onclick({currentTarget:byId("askAdjustment")});
  check(byId("acceptAdjustment") && !D.extraSessions,"preview is read only");byId("acceptAdjustment").click();
  check(currentProgram()[0].sets===2 && currentProgram().length===count+1 && D.extraSessions.length===1,"coach preserves sets and inserts rows");
  D=loadData();day=D.workoutDraft.day;renderAll();
  check(D.workoutDraft.nextSplit==="upper_lower" && D.workoutDraft.rows.at(-1).sets===2,"reload draft and split");
  check(JSON.stringify(D.workouts)===previous && JSON.stringify(D.foods)===archived,"archive unchanged");
  D.machineSettings[id]={status:"Discomfort"};check(!rankMachines(original).includes(id),"equipment/discomfort filter");
  window.fetch=async()=>({ok:false});saveWorkout(collectWorkout(),null);closeModal();
  check(D.trainingPlan.splitId==="upper_lower" && D.workouts[0].exercises.find(e=>e.machineId===id).sets[0].rir===1,"save and activate future split");
  byId("extraSessions").querySelector("button").click();
  check(D.workoutDraft.extraId && currentProgram().length===1,"follow-up workout starts");
  check(!lastExercise("unknown-machine"),"no cross-machine progression");
  return {exercises:machineIds().length,passed:true};
}
test("legacy upgrade, library, swaps, coach adjustment, resume and follow-up", {timeout:55000},async()=>{
  const root=path.resolve(__dirname,"../docs");
  const fixture={foods:[{name:"archived-entry"}],weights:[{value:150,date:"2026-12-01"}],workouts:[{id:"history",day:"PULL",date:"2026-12-01",exercises:[]}],
    workoutDraft:{id:"active",day:"PUSH",hasData:true,sets:{"0:0":{weight:"50",reps:"8",rir:"2",logged:true},"0:1":{weight:"55"}},swaps:{}}};
  let page=fs.readFileSync(path.join(root,"index.html"),"utf8");
  for(const file of ["app","library"]){
    const code=fs.readFileSync(path.join(root,file+".js"),"utf8");
    page=page.replace(new RegExp('<script src="[^"]*'+file+'\\.js[^"]*"></script>'),()=>"<script>"+code+"</script>");
  }
  page=page.replace("<head>",()=>`<head><script>localStorage.setItem("gainlog",${JSON.stringify(JSON.stringify(fixture))});const report=x=>document.documentElement.setAttribute("data-test",encodeURIComponent(JSON.stringify(x)));window.onerror=m=>report({error:m});</script>`)
    .replace("</body>",()=>`<script>(${browserCases.toString()})().then(report,e=>report({error:e.stack}));</script></body>`);
  const executable=process.env.CHROME_BIN||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),"gainlog-test-"));
  const file=path.join(profile,"test.html");fs.writeFileSync(file,page);
  const {spawnSync}=require("node:child_process"),{pathToFileURL}=require("node:url");
  const run=spawnSync(executable,["--headless=new","--no-sandbox","--disable-gpu","--disable-background-networking","--dump-dom","--virtual-time-budget=1200","--user-data-dir="+profile,pathToFileURL(file).href],{encoding:"utf8",windowsHide:true,timeout:40000,maxBuffer:5e6});
  assert.equal(run.status,0,run.error?.message||run.stderr);
  const marker=run.stdout.match(/<html[^>]* data-test="([^"]+)"/);
  assert.ok(marker,"Page did not complete checks");
  const result=JSON.parse(decodeURIComponent(marker[1]));
  assert.equal(result.error,undefined,result.error);assert.ok(result.passed);
  console.log("Verified "+result.exercises+" built-in and test machines");
});
