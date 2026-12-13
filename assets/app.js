(function(){
const {stages,demo}=window.LMU_DATA; const cfg=window.LMU_CONFIG;
const nav=[['home','Home'],['learning','Learning'],['milo','Milo'],['mastery','Mastery'],['classroom','Classroom'],['reports','Reports'],['messages','Messages'],['settings','Settings']];
const state={view:'home',stage:'discovery',role:'learner',language:'en',connected:false,mode:'demo',session:null,profile:null,learner:null,learners:[],selectedLearnerId:null,tasks:[],mastery:[],recommendations:[],teacherSubmissions:[],teacherSkills:[],teacherTopics:[],teacherIntelligenceOverviews:[],teacherIntelligenceSignals:[],teacherIntelligenceDashboard:[],pilotAnalytics:[],teacherIntelligenceViewedAt:null,teacherIntelligenceLoadErrors:0,reports:[],learnerNotifications:[],earlySummary:null,classrooms:[],messages:[],messageThreads:[],messageContacts:[],threadMessages:[],activeThreadId:null,chat:[],miloLearningItemId:null,miloHelpLevel:2,miloPending:false,miloSessionId:null,earlyActivityId:null,earlyNarrationEnabled:true,miloStudioId:null,miloFirstAttempt:'',miloTutorSkillId:null,miloTutorSkillName:'',miloTutorSubject:'',evidenceFeatures:null,tutorCatalog:[],tutorSearch:'',codingSource:'',voiceCapture:null,supabase:null,teacherDraft:{classroomId:'',title:'',subject:'',instructions:'',help:2,grade:'',topicId:''}};
const $=s=>document.querySelector(s); const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
function teacherDraftKey(){return 'lmu-teacher-draft-'+(state.session?.user?.id||'local')}
function loadTeacherDraft(){try{const raw=localStorage.getItem(teacherDraftKey());if(!raw)return;const d=JSON.parse(raw);if(d&&typeof d==='object')state.teacherDraft={classroomId:String(d.classroomId||''),skillId:String(d.skillId||''),title:String(d.title||''),subject:String(d.subject||''),instructions:String(d.instructions||''),help:Number.isFinite(Number(d.help))?Number(d.help):2,grade:String(d.grade||''),topicId:String(d.topicId||'')}}catch(e){console.warn('Teacher draft restore failed',e)}}
function persistTeacherDraft(){try{localStorage.setItem(teacherDraftKey(),JSON.stringify(state.teacherDraft))}catch(e){console.warn('Teacher draft save failed',e)}}
function clearTeacherDraft(){try{localStorage.removeItem(teacherDraftKey())}catch(e){console.warn('Teacher draft clear failed',e)}state.teacherDraft={classroomId:'',skillId:'',title:'',subject:'',instructions:'',help:2,grade:'',topicId:''}}

async function loadTeacherTopics(grade){
  state.teacherTopics=[];
  if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!grade)return;
  const {data,error}=await state.supabase.rpc('get_teacher_curriculum_topics',{p_grade_level:grade});
  if(error){console.error('Teacher curriculum topics load failed',error);return}
  state.teacherTopics=Array.isArray(data)?data:[];
}
async function loadTeacherSkills(classroomId){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!classroomId){state.teacherSkills=[];return}const {data,error}=await state.supabase.rpc('get_teacher_available_skills',{p_classroom_id:classroomId});if(error){console.error('Teacher skills load failed',error);state.teacherSkills=[];return}state.teacherSkills=data||[]}

async function loadTeacherIntelligence(){
  if(state.mode!=='live'||state.role!=='teacher'||!state.supabase){
    state.teacherIntelligenceOverviews=[];state.teacherIntelligenceSignals=[];state.teacherIntelligenceDashboard=[];state.pilotAnalytics=[];state.teacherIntelligenceViewedAt=null;state.teacherIntelligenceLoadErrors=0;return;
  }
  const classrooms=(state.classrooms||[]).filter(c=>String(c.classroom_type||'normal')==='normal').slice(0,20);
  const safeRpc=async(request)=>{try{return await request()}catch(error){return {data:null,error}}};
  const results=await Promise.all(classrooms.map(async classroom=>{
    const [overviewResult,signalResult,dashboardResult,pilotResult]=await Promise.all([
      safeRpc(()=>state.supabase.rpc('get_teacher_intelligence_overview',{p_classroom_id:classroom.id})),
      safeRpc(()=>state.supabase.rpc('get_teacher_intelligence_signals',{p_classroom_id:classroom.id})),
      safeRpc(()=>state.supabase.rpc('get_teacher_intelligence_dashboard',{p_classroom_id:classroom.id})),
      safeRpc(()=>state.supabase.rpc('get_teacher_pilot_analytics',{p_classroom_id:classroom.id,p_from:null,p_to:null}))
    ]);
    if(overviewResult.error)console.error('Teacher intelligence overview load failed',overviewResult.error);
    if(signalResult.error)console.error('Teacher intelligence signal load failed',signalResult.error);
    if(dashboardResult.error)console.error('Teacher intelligence dashboard load failed',dashboardResult.error);
    if(pilotResult.error)console.error('Pilot analytics load failed',pilotResult.error);
    const overview=overviewResult.error?null:{...((Array.isArray(overviewResult.data)?overviewResult.data[0]:overviewResult.data)||{}),classroom_name:classroom.name||'Classroom'};
    const signals=signalResult.error?[]:(signalResult.data||[]).map(row=>({...row,classroom_name:classroom.name||'Classroom'}));
    const dashboard=dashboardResult.error?[]:(dashboardResult.data||[]).map(row=>({...row,classroom_name:row.classroom_name||classroom.name||'Classroom'}));
    const pilot=pilotResult.error?null:{...((Array.isArray(pilotResult.data)?pilotResult.data[0]:pilotResult.data)||{}),classroom_id:classroom.id,classroom_name:classroom.name||'Classroom'};
    return {overview,signals,dashboard,pilot,loadErrors:[overviewResult,signalResult,dashboardResult,pilotResult].filter(result=>result.error).length};
  }));
  state.teacherIntelligenceLoadErrors=results.reduce((total,result)=>total+result.loadErrors,0);
  state.teacherIntelligenceOverviews=results.map(r=>r.overview).filter(Boolean);
  state.teacherIntelligenceSignals=results.flatMap(r=>r.signals);
  state.teacherIntelligenceDashboard=results.flatMap(r=>r.dashboard);
  state.pilotAnalytics=results.map(r=>r.pilot).filter(Boolean);
  state.teacherIntelligenceViewedAt=Date.now();
}
async function refreshTeacherIntelligence(){
  if(state.mode!=='live'||state.role!=='teacher'||!state.supabase)return toast('A live teacher account is required');
  const button=$('[data-action="refresh-teacher-intelligence"]');
  if(button?.disabled)return;
  if(button){button.disabled=true;button.textContent='Refreshing…'}
  try{
    const classrooms=(state.classrooms||[]).filter(c=>String(c.classroom_type||'normal')==='normal').slice(0,20);
    if(!classrooms.length)return toast('Create or join an active normal classroom first');
    for(const classroom of classrooms){
      const {error}=await state.supabase.rpc('refresh_teacher_intelligence_signals',{p_classroom_id:classroom.id});
      if(error)throw error;
    }
    await loadTeacherIntelligence();
    toast('Teacher intelligence refreshed from reviewed evidence');
    render();
  }catch(error){
    console.error('Teacher intelligence refresh failed',error);
    toast('Teacher intelligence could not be refreshed. Please try again.');
  }finally{
    if(button?.isConnected){button.disabled=false;button.textContent='Refresh intelligence'}
  }
}

function evidenceSummaryText(value){
  if(!value||typeof value!=='object')return 'No evidence summary recorded.';
  const entries=Object.entries(value).filter(([,v])=>v!==null&&v!==undefined&&typeof v!=='object').slice(0,8);
  return entries.length?entries.map(([k,v])=>String(k).replaceAll('_',' ')+': '+String(v)).join(' · '):'Evidence is recorded; open the learner evidence for detail.';
}
function teacherDecisionControls(row){
  const recId=row.recommendation_id?esc(row.recommendation_id):'';
  const recStatus=String(row.recommendation_status||'');
  if(!recId)return `<button class="primary" data-teacher-signal-propose="${esc(row.signal_id)}">Prepare teacher proposal</button>`;
  if(['proposed','deferred'].includes(recStatus))return `<div class="actions"><button class="ghost" data-teacher-rec-members="${recId}" data-classroom-id="${esc(row.classroom_id)}">Edit members</button><button class="primary" data-teacher-rec-decision="${recId}" data-decision="approve">Approve</button><button class="ghost" data-teacher-rec-decision="${recId}" data-decision="defer">Defer</button><button class="danger" data-teacher-rec-decision="${recId}" data-decision="reject">Reject</button></div>`;
  return `<span class="tag ${recStatus==='approved'||recStatus==='completed'?'ok':recStatus==='rejected'?'warn':''}">${esc(recStatus||'decided')}</span>`;
}
function teacherIntelligenceDashboard(){
  if(state.role!=='teacher')return '';
  if(state.mode!=='live')return `<div class="card"><div class="eyebrow">Teacher Intelligence</div><h2>Live evidence required</h2><p>Sign in with a verified teacher account to view Teacher Intelligence. Demo data is not used for classroom decisions.</p></div>`;
  const rows=state.teacherIntelligenceDashboard||[];
  const loadWarning=state.teacherIntelligenceLoadErrors?'<div class="card" role="alert"><h3>Some Teacher Intelligence data could not be loaded</h3><p>Displayed results may be incomplete. Refresh to retry. A loading failure does not mean there are no learner signals.</p></div>':'';
  const body=rows.map(row=>{
    const contradictions=Array.isArray(row.contradictory_evidence)&&row.contradictory_evidence.length?esc(JSON.stringify(row.contradictory_evidence)):'None recorded';
    const outcome=row.lifecycle_status
      ? `<p><b>Support group:</b> ${esc(row.group_name||'Temporary group')} · ${esc(row.lifecycle_status)}</p><p><b>Review:</b> ${row.review_at?esc(new Date(row.review_at).toLocaleDateString()):'Not scheduled'}</p><p><b>Verification:</b> ${Number(row.verified_cycles||0)} verified · ${Number(row.retention_pending_cycles||0)} retention pending · ${Number(row.needs_support_cycles||0)} needs more support</p><p><b>Outcome:</b> ${esc(row.outcome||'No final outcome recorded yet.')}</p>`
      : `<p>No active intervention outcome yet. A signal does not change learner placement until the teacher approves a proposal.</p>`;
    return `<article class="card" style="margin-top:14px"><div class="split"><div><div class="eyebrow">${esc(row.classroom_name||'Classroom')} · ${esc(row.signal_type||'signal')}</div><h3>${esc(row.need||'Teacher attention')}</h3></div><div class="actions"><span class="tag">${esc(row.evidence_sufficiency||'unknown')} evidence</span><span class="tag">confidence: ${esc(row.confidence||'low')}</span></div></div>
      <p><b>Need</b><br>${esc(row.need||'')}</p>
      <p><b>Why</b><br>${esc(row.why||'')}</p>
      <p><b>Evidence</b><br>${esc(evidenceSummaryText(row.evidence_summary))}<br><small class="muted">Learners: ${(row.learner_names||[]).length?esc((row.learner_names||[]).join(', ')):'None returned'} · Contradictory evidence: ${contradictions}</small></p>
      <div class="actions"><button class="ghost" data-pilot-signal-review="${esc(row.signal_id)}" data-usefulness="meaningful">Useful signal</button><button class="ghost" data-pilot-signal-review="${esc(row.signal_id)}" data-usefulness="uncertain">Unsure</button><button class="ghost" data-pilot-signal-review="${esc(row.signal_id)}" data-usefulness="not_meaningful" data-false-positive="true">Not useful / false alert</button></div>
      <p><b>Strength</b><br>${esc(row.strength_asset||'No strength or asset recorded for this signal yet.')}</p>
      <p><b>Next learning goal</b><br>${esc(row.next_learning_goal||'Teacher review required before setting the next goal.')}</p>
      <p><b>Recommended action</b><br>${esc(row.recommended_action||'Review the evidence and choose the next teaching action.')}</p>
      <div><b>Teacher decision</b><div style="margin-top:8px">${teacherDecisionControls(row)}</div>${row.decision_note?`<p class="muted">Decision note: ${esc(row.decision_note)}</p>`:''}</div>
      <div style="margin-top:10px"><b>Outcome</b>${outcome}</div>
    </article>`;
  }).join('');
  return `<div class="card" style="margin-top:14px"><div class="split"><div><div class="eyebrow">Phase 1F · Teacher Intelligence</div><h2>Need → Why → Evidence → Strength → Next goal → Recommended action → Teacher decision → Outcome</h2></div><button class="ghost" data-action="refresh-teacher-intelligence">Refresh intelligence</button></div><p>All rows come from live teacher-reviewed LMU evidence and governed intervention records.</p></div>${loadWarning}${body||(state.teacherIntelligenceLoadErrors?'':'<div class="card"><div class="empty">No live Teacher Intelligence signals are available yet. Review learner evidence, then refresh intelligence.</div></div>')}`;
}
function pilotAnalyticsPanel(){
  if(state.role!=='teacher'||state.mode!=='live')return '';
  const rows=state.pilotAnalytics||[];
  if(!rows.length)return '<div class="card"><div class="eyebrow">Pilot measurement</div><h2>Analytics waiting for live data</h2><p class="muted">LMU will calculate validation metrics from governed pilot events.</p></div>';
  return `<div class="card" style="margin-top:14px"><div class="eyebrow">Phase 1G · Pilot measurement</div><h2>Validation metrics</h2><div class="grid three">${rows.map(x=>`<div><h3>${esc(x.classroom_name)}</h3><p><b>Signals:</b> ${Number(x.signals_generated||0)} · reviewed ${Number(x.signals_reviewed||0)} · meaningful ${Number(x.meaningful_signals||0)}</p><p><b>Alert burden:</b> ${Number(x.alerts_per_week||0).toFixed(2)} / week · false positives ${x.false_positive_rate==null?'—':(Number(x.false_positive_rate)*100).toFixed(1)+'%'}</p><p><b>Teacher decisions:</b> ${Number(x.proposals_reviewed||0)} · approved ${Number(x.proposals_approved||0)}</p><p><b>Fidelity:</b> ${x.fidelity_rate==null?'—':(Number(x.fidelity_rate)*100).toFixed(1)+'%'} · verified cycles ${Number(x.verified_cycles||0)}</p><p><b>Teacher time:</b> ${Math.round(Number(x.teacher_workload_seconds||0)/60)} min across ${Number(x.teacher_workload_actions||0)} measured actions</p><p><b>Milo usage:</b> ${Number(x.ai_requests||0)} requests · ${Number(x.ai_total_tokens||0)} tokens · est. ${Number(x.ai_estimated_cost_usd||0).toFixed(4)}</p></div>`).join('')}</div><p class="muted">These are pilot measurements, not causal claims. Cost remains unavailable until provider rates are configured if the provider does not return monetary cost.</p></div>`;
}
async function recordPilotSignalReview(signalId,usefulness,falsePositive=false){
  const seconds=Math.max(0,Math.min(3600,Math.round((Date.now()-(state.teacherIntelligenceViewedAt||Date.now()))/1000)));
  const {error}=await state.supabase.rpc('record_pilot_signal_review',{p_signal_id:signalId,p_usefulness:usefulness,p_false_positive:falsePositive,p_review_seconds:seconds,p_note:null});
  if(error){console.error('Pilot signal review failed',error);return toast('Signal review could not be recorded.')}
  await loadTeacherIntelligence();toast('Signal usefulness recorded');render();
}
async function logTeacherWorkload(classroomId,eventType,durationSeconds,entityType=null,entityId=null,metadata={}){
  if(state.mode!=='live'||state.role!=='teacher'||!classroomId)return;
  const {error}=await state.supabase.rpc('log_pilot_teacher_workload',{p_classroom_id:classroomId,p_event_type:eventType,p_duration_seconds:Math.max(0,Math.min(7200,Math.round(durationSeconds||0))),p_entity_type:entityType,p_entity_id:entityId,p_metadata:metadata||{}});
  if(error)console.error('Teacher workload logging failed',error);
}
async function proposeTeacherSignal(signalId){
  if(state.mode!=='live'||state.role!=='teacher')return toast('A live teacher account is required');
  const {error}=await state.supabase.rpc('propose_signal_intervention',{p_signal_id:signalId});
  if(error){console.error('Teacher proposal creation failed',error);return toast('The proposal could not be prepared.')}
  await loadTeacherIntelligence();toast('Teacher proposal prepared for review');render();
}
function openTeacherDecisionDialog(recommendationId,decision){
  if(!['approve','defer','reject'].includes(decision))return;
  const startedAt=Date.now();const row=(state.teacherIntelligenceDashboard||[]).find(x=>String(x.recommendation_id)===String(recommendationId));
  const d=$('#authDialog');const label=decision[0].toUpperCase()+decision.slice(1);
  d.innerHTML=`<form class="modal-inner" id="teacherDecisionForm"><div class="eyebrow">Teacher authority</div><h2>${label} proposal</h2><p>This action is recorded in the decision audit trail. Milo cannot make it for you.</p><div class="field"><label for="teacherDecisionNote">Decision note (optional)</label><textarea id="teacherDecisionNote" class="textarea" maxlength="1200"></textarea></div><div class="actions"><button type="button" class="ghost" id="teacherDecisionCancel">Cancel</button><button class="${decision==='reject'?'danger':'primary'}" id="teacherDecisionSave">${label}</button></div></form>`;
  d.showModal();$('#teacherDecisionCancel').onclick=()=>d.close();
  $('#teacherDecisionForm').onsubmit=async e=>{e.preventDefault();const b=$('#teacherDecisionSave');b.disabled=true;b.textContent='Saving…';try{const {error}=await state.supabase.rpc('decide_signal_recommendation',{p_recommendation_id:recommendationId,p_decision:decision,p_learner_ids:null,p_note:$('#teacherDecisionNote')?.value.trim()||null});if(error)throw error;await logTeacherWorkload(row?.classroom_id,'proposal_decision',(Date.now()-startedAt)/1000,'milo_recommendation',recommendationId,{decision});d.close();await loadRoleData();toast('Teacher decision saved');render()}catch(error){console.error('Teacher decision failed',error);toast('The teacher decision could not be saved.')}finally{if(b?.isConnected){b.disabled=false;b.textContent=label}}};
}
async function openTeacherMemberEditor(recommendationId,classroomId){
  if(state.mode!=='live'||state.role!=='teacher')return toast('A live teacher account is required');
  const startedAt=Date.now();
  const row=(state.teacherIntelligenceDashboard||[]).find(x=>String(x.recommendation_id)===String(recommendationId));
  const {data,error}=await state.supabase.rpc('get_teacher_classroom_roster',{p_classroom_id:classroomId});
  if(error){console.error('Teacher roster load failed',error);return toast('Classroom roster could not be loaded.')}
  const selected=new Set((row?.selected_learner_ids||row?.learner_ids||[]).map(String));
  const roster=(data||[]).filter(x=>String(x.membership_status)==='active');
  const d=$('#authDialog');
  d.innerHTML=`<form class="modal-inner" id="teacherMembersForm"><div class="eyebrow">Teacher membership edit</div><h2>Edit proposed learners</h2><p>Only active learners in the parent classroom can be selected.</p><div>${roster.map(x=>`<label class="task"><div><b>${esc(x.display_name||'Learner')}</b></div><input type="checkbox" data-teacher-member="${esc(x.learner_id)}" ${selected.has(String(x.learner_id))?'checked':''}></label>`).join('')||'<div class="empty">No active learners.</div>'}</div><div class="field"><label for="teacherMemberNote">Membership note (optional)</label><textarea id="teacherMemberNote" class="textarea" maxlength="1200"></textarea></div><div class="actions"><button type="button" class="ghost" id="teacherMembersCancel">Cancel</button><button class="primary" id="teacherMembersSave">Save membership</button></div></form>`;
  d.showModal();$('#teacherMembersCancel').onclick=()=>d.close();
  $('#teacherMembersForm').onsubmit=async e=>{e.preventDefault();const ids=[...d.querySelectorAll('[data-teacher-member]:checked')].map(x=>x.dataset.teacherMember);if(!ids.length)return toast('Select at least one learner');const b=$('#teacherMembersSave');b.disabled=true;b.textContent='Saving…';try{const {error:saveError}=await state.supabase.rpc('decide_signal_recommendation',{p_recommendation_id:recommendationId,p_decision:'edit_members',p_learner_ids:ids,p_note:$('#teacherMemberNote')?.value.trim()||null});if(saveError)throw saveError;await logTeacherWorkload(classroomId,'membership_edit',(Date.now()-startedAt)/1000,'milo_recommendation',recommendationId,{selectedCount:ids.length});d.close();await loadTeacherIntelligence();toast('Proposed membership updated');render()}catch(saveError){console.error('Teacher membership update failed',saveError);toast('Membership could not be updated.')}finally{if(b?.isConnected){b.disabled=false;b.textContent='Save membership'}}};
}

async function loadLearnerMiloCapabilities(){
  if(state.mode!=='live'||state.role!=='learner'||!state.supabase||!state.learner?.id){
    state.evidenceFeatures=null;state.tutorCatalog=[];return;
  }
  const [featureResult,catalogResult]=await Promise.all([
    state.supabase.rpc('get_learner_evidence_feature_status',{p_learner_id:state.learner.id}),
    state.supabase.rpc('get_learner_tutor_catalog',{p_learner_id:state.learner.id})
  ]);
  if(featureResult.error){console.warn('Learner evidence feature status unavailable',featureResult.error);state.evidenceFeatures=null}
  else state.evidenceFeatures=(Array.isArray(featureResult.data)?featureResult.data[0]:featureResult.data)||null;
  if(catalogResult.error){console.warn('Milo tutor catalogue unavailable',catalogResult.error);state.tutorCatalog=[]}
  else state.tutorCatalog=catalogResult.data||[];
}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),2400)}
function stageKey(code){return Object.keys(stages).find(k=>stages[k].code===code)||'discovery'}
function currentStage(){return stages[state.stage]}
function resolveLearnerWorkflowStatus(recipientStatus,submissionStatus){if(recipientStatus==='reviewed')return 'reviewed';if(submissionStatus==='submitted')return 'submitted';return recipientStatus||'assigned'}
function demoReset(){state.mode='demo';state.connected=false;state.profile={...demo.profile,role:state.role};state.learner={...demo.learner,stage_code:stages[state.stage].code};state.learners=[state.learner];state.selectedLearnerId=state.learner?.id||null;state.tasks=structuredClone(demo.tasks);state.mastery=structuredClone(demo.mastery);state.recommendations=structuredClone(demo.recommendations);state.teacherSubmissions=[];state.teacherSkills=[];state.teacherIntelligenceOverviews=[];state.teacherIntelligenceSignals=[];state.teacherIntelligenceDashboard=[];state.pilotAnalytics=[];state.teacherIntelligenceViewedAt=null;state.reports=structuredClone(demo.reports);state.learnerNotifications=[];state.earlySummary=null;state.classrooms=structuredClone(demo.classrooms);state.messages=structuredClone(demo.messages);state.messageThreads=[];state.messageContacts=[];state.threadMessages=[];state.activeThreadId=null;state.chat=[];state.miloLearningItemId=null;state.miloHelpLevel=2;state.miloPending=false;state.miloSessionId=null;state.earlyActivityId=null;state.miloStudioId=null;state.miloFirstAttempt='';state.miloTutorSkillId=null;state.miloTutorSkillName='';state.miloTutorSubject='';state.evidenceFeatures=null;state.tutorCatalog=[];state.tutorSearch='';state.codingSource='';state.voiceCapture=null}
async function initSupabase(){try{if(!window.supabase?.createClient)throw new Error('SDK unavailable');state.supabase=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});const {data:{session}}=await state.supabase.auth.getSession();state.session=session;state.connected=true;if(session)await loadLive();state.supabase.auth.onAuthStateChange(async(event,session)=>{state.session=session;if(session)await loadLive();else demoReset();render();if(event==='PASSWORD_RECOVERY')setTimeout(openPasswordRecovery,0)})}catch(e){console.warn('Supabase init',e);demoReset()}render();if(state.session&&new URLSearchParams(location.search).get('recovery')==='1')setTimeout(openPasswordRecovery,0)}
async function loadLive(){const uid=state.session?.user?.id;if(!uid)return demoReset();const sb=state.supabase;const {data:profile,error:pErr}=await sb.from('profiles').select('id,role,display_name,preferred_language,country_code').eq('id',uid).maybeSingle();if(pErr||!profile){toast('Account profile is not ready yet');return demoReset()}const enteringLive=state.mode!=='live'||state.profile?.id!==profile.id;state.mode='live';state.profile=profile;state.role=profile.role;state.language=profile.preferred_language||'en';state.tasks=[];state.mastery=[];state.recommendations=[];state.teacherSubmissions=[];state.teacherSkills=[];state.teacherIntelligenceOverviews=[];state.teacherIntelligenceSignals=[];state.teacherIntelligenceDashboard=[];state.pilotAnalytics=[];state.teacherIntelligenceViewedAt=null;state.reports=[];state.learnerNotifications=[];state.earlySummary=null;state.classrooms=[];state.messages=[];state.messageThreads=[];state.messageContacts=[];state.threadMessages=[];state.activeThreadId=null;state.learners=[];if(enteringLive){state.chat=[];state.miloLearningItemId=null;state.miloHelpLevel=2;state.miloPending=false;state.miloSessionId=null;state.earlyActivityId=null;state.miloStudioId=null;state.miloFirstAttempt='';state.miloTutorSkillId=null;state.miloTutorSkillName='';state.miloTutorSubject='';state.evidenceFeatures=null;state.tutorCatalog=[];state.tutorSearch='';state.codingSource='';state.voiceCapture=null}if(profile.role==='teacher')loadTeacherDraft();let learner=null;if(profile.role==='learner'){({data:learner}=await sb.from('learners').select('*').eq('user_id',uid).maybeSingle());state.learners=learner?[learner]:[];state.selectedLearnerId=learner?.id||null}else if(profile.role==='parent'){const {data:links}=await sb.from('guardian_learner_links').select('learner_id,learners(*)').eq('guardian_profile_id',uid).eq('verified',true).limit(20);state.learners=(links||[]).map(link=>link.learners).filter(Boolean);learner=state.learners.find(l=>String(l.id)===String(state.selectedLearnerId))||state.learners[0]||null;state.selectedLearnerId=learner?.id||null}else if(profile.role==='teacher'){const {data:cs}=await sb.from('classrooms').select('*').eq('teacher_profile_id',uid).eq('active',true).limit(20);state.classrooms=cs||[];const first=cs?.[0];if(first){const {data:members}=await sb.from('classroom_members').select('learner_id,learners(*)').eq('classroom_id',first.id).eq('status','active').limit(1);learner=members?.[0]?.learners||null}}state.learner=learner;if(learner)state.stage=stageKey(learner.stage_code);await loadRoleData();if(['parent','teacher'].includes(profile.role))await refreshMessaging();if(profile.role==='teacher'){const skillClassroom=state.teacherDraft?.classroomId||state.classrooms?.[0]?.id||'';await loadTeacherSkills(skillClassroom);await loadTeacherTopics(state.teacherDraft.grade||'')}}
async function loadRoleData(){
  if(state.mode!=='live'||!state.supabase)return;
  const sb=state.supabase;
  const learnerId=state.learner?.id;
  try{
    if(learnerId){
      const reportRequest=state.role==='learner'
        ? sb.rpc('get_my_learner_weekly_reports')
        : sb.from('weekly_reports').select('*').eq('learner_id',learnerId).eq('status','approved').order('week_start',{ascending:false}).limit(8);
      const classroomRequest=state.role==='learner'?sb.rpc('get_my_learner_classrooms'):Promise.resolve({data:state.classrooms,error:null});
      const notificationRequest=state.role==='learner'?sb.rpc('get_my_learner_notifications'):Promise.resolve({data:[],error:null});
      const [
        {data:recips,error:recipsError},
        {data:submissionStates,error:submissionStatesError},
        {data:mastery},
        {data:reports,error:reportsError},
        {data:earlySummary,error:earlySummaryError},
        {data:learnerClassrooms,error:learnerClassroomsError},
        {data:learnerNotifications,error:learnerNotificationsError}
      ]=await Promise.all([
        sb.from('learning_item_recipients').select('status,assigned_at,learning_items(*)').eq('learner_id',learnerId).order('assigned_at',{ascending:false}).limit(30),
        sb.from('learner_submissions').select('learning_item_id,status').eq('learner_id',learnerId).limit(100),
        sb.from('learner_skill_mastery').select('*,skills(name,subject,skill_code)').eq('learner_id',learnerId).limit(30),
        reportRequest,
        sb.rpc('get_early_learning_summary',{p_learner_id:learnerId}),
        classroomRequest,
        notificationRequest
      ]);
      if(recipsError)console.warn('Learner recipient workflow unavailable',recipsError);
      if(submissionStatesError)console.warn('Learner submission workflow reconciliation unavailable',submissionStatesError);
      const submissionStatusByItem=new Map((submissionStates||[]).map(row=>[String(row.learning_item_id),String(row.status||'')]));
      state.tasks=(recips||[]).map(r=>{
        if(!r.learning_items)return null;
        const submissionStatus=submissionStatusByItem.get(String(r.learning_items.id))||'';
        return {...r.learning_items,recipient_status:resolveLearnerWorkflowStatus(r.status,submissionStatus),assigned_at:r.assigned_at};
      }).filter(Boolean);
      state.mastery=(mastery||[]).map(m=>({
        name:m.skills?.name||'Skill',
        subject:m.skills?.subject||'',
        judgement:String(m.current_judgement||'not_yet'),
        confidence:String(m.confidence||'unknown'),
        trend:String(m.trend||'new'),
        evidence_count:Number(m.evidence_count||0),
        independent_count:Number(m.independent_evidence_count||0),
        assisted_count:Number(m.assisted_evidence_count||0),
        misconception_count:Number(m.misconception_count||0)
      }));
      state.reports=reportsError?[]:(reports||[]).map(r=>({...r,id:r.id||r.report_id}));
      if(reportsError)console.warn('Approved learner reports unavailable',reportsError);
      if(state.role==='learner'){
        state.classrooms=learnerClassroomsError?[]:(learnerClassrooms||[]).map(row=>({id:row.classroom_id,name:row.classroom_name,curriculum_code:row.curriculum_code,age_band:row.age_band,teacher_name:row.teacher_name,joined_at:row.joined_at}));
        state.learnerNotifications=learnerNotificationsError?[]:(learnerNotifications||[]);
        if(learnerClassroomsError)console.warn('Learner classroom context unavailable',learnerClassroomsError);
        if(learnerNotificationsError)console.warn('Learner notifications unavailable',learnerNotificationsError);
      }
      state.earlySummary=earlySummaryError?null:(Array.isArray(earlySummary)?earlySummary[0]:earlySummary)||null;
      if(earlySummaryError)console.warn('Early learning summary unavailable',earlySummaryError);
      if(state.role==='learner')await loadLearnerMiloCapabilities();
    }
    if(state.role==='teacher'){
      const [
        {data:recs},
        {data:teacherItems,error:teacherItemsError},
        {data:teacherSubmissions,error:teacherSubmissionsError}
      ]=await Promise.all([
        sb.from('milo_recommendations').select('*').eq('status','proposed').order('created_at',{ascending:false}).limit(30),
        sb.from('learning_items').select('*').eq('teacher_profile_id',state.profile.id).order('created_at',{ascending:false}).limit(30),
        sb.rpc('get_teacher_submission_inbox')
      ]);
      state.recommendations=recs||[];
      state.teacherSubmissions=teacherSubmissionsError?[]:(teacherSubmissions||[]);
      if(teacherSubmissionsError)console.error('Teacher submission inbox load failed',teacherSubmissionsError);
      if(teacherItemsError)console.error('Teacher learning items load failed',teacherItemsError);
      else state.tasks=teacherItems||[];
      await loadTeacherIntelligence();
    }
  }catch(e){
    console.warn('Live data load',e);
    toast('Some live data could not be loaded');
  }
}
function header(){return `<header class="topbar"><div class="brand">LittleMinds<span>Universe</span></div><div class="top-actions"><span class="pill"><i class="status-dot ${state.mode}"></i> ${state.mode==='live'?'Live':'Demo'}</span>${state.mode==='demo'?`<select class="pill" id="rolePicker" aria-label="Demo role">${['learner','teacher','parent','admin'].map(r=>`<option ${r===state.role?'selected':''}>${r}</option>`).join('')}</select>`:''}<button class="pill" data-action="auth">${state.session?'Account':'Sign in'}</button></div></header>`}
function sidebar(){return `<nav class="sidebar" aria-label="Primary navigation">${nav.map(([id,label])=>`<button class="navbtn ${state.view===id?'active':''}" data-view="${id}" aria-current="${state.view===id?'page':'false'}">${id==='messages'&&state.role==='learner'?'Notifications':label}</button>`).join('')}</nav>`}
function stagePicker(){const interactive=state.mode==='demo';const note=interactive?'':'<p class="muted">Your signed-in learner stage is set by the verified learner profile. Tap another stage to see why it cannot be switched from a learner account.</p>';return note+`<div class="grid six">${Object.entries(stages).map(([k,s])=>`<button type="button" class="stage ${state.stage===k?'selected':''}" ${interactive?`data-stage="${k}"`:`data-stage-info="${k}" aria-pressed="${state.stage===k?'true':'false'}"`}><span class="emoji">${s.emoji}</span><b>${s.name}</b><small>Ages ${s.ages}</small><em>${s.focus}</em></button>`).join('')}</div>`}
function weekly(){const labels=[['Mon','Teach'],['Tue','Teach'],['Wed','Teach'],['Thu','Teach'],['Fri','Revise'],['Sat','Rest'],['Sun','Assess']];const day=(new Date().getDay()+6)%7;return `<div class="weekstrip">${labels.map((d,i)=>`<div class="day ${i===day?'now':''} ${i===5?'rest':''}"><strong>${d[0]}</strong><small>${d[1]}</small></div>`).join('')}</div>`}
function masteryJudgementLabel(value){return {not_yet:'Not yet',developing:'Developing',secure:'Secure',strong:'Strong'}[String(value||'').toLowerCase()]||'Not yet'}
function masterySummary(){const rows=state.mastery||[];if(!rows.length)return{value:'—',detail:'reviewed evidence pending'};const secure=rows.filter(m=>['secure','strong'].includes(String(m.judgement||'').toLowerCase())).length;return{value:secure+'/'+rows.length,detail:'skills secure or strong'}}
function masteryTagClass(value){return ['secure','strong'].includes(String(value||'').toLowerCase())?'ok':String(value||'').toLowerCase()==='developing'?'warn':''}
function earlyProgressCard(){
  const s=state.earlySummary;
  if(!s||!state.learner)return '';
  const sessions=Number(s.session_count||0);
  const activities=Number(s.activity_count||0);
  const completed=Number(s.completed_sessions||0);
  if(!sessions&&!activities)return '';
  return `<div class="card early-progress-card"><div class="eyebrow">Milo Early Learning</div><h3>Exploration progress</h3><div class="grid three"><div><div class="kpi">${sessions}</div><small class="muted">sessions</small></div><div><div class="kpi">${activities}</div><small class="muted">learning actions</small></div><div><div class="kpi">${completed}</div><small class="muted">completed</small></div></div><p class="muted">This is activity history, not a grade. Academic mastery still comes from governed evidence and teacher review.</p></div>`;
}
function home(){const s=currentStage(),summary=masterySummary();return `<section class="hero"><div><div class="eyebrow">Teacher-led · mastery-first · ages 2–18</div><h1>${s.name}</h1><p>${s.focus}. Milo teaches differently for learners, teachers and parents while keeping teacher authority and assessment integrity at the centre.</p></div><div class="metric"><span>Mastery</span><strong>${esc(summary.value)}</strong><small>${esc(summary.detail)}</small></div></section><h2 class="section-title">${state.mode==='demo'?'Choose learning stage':'Learning stage'}</h2>${stagePicker()}<h2 class="section-title">Weekly rhythm</h2><div class="card">${weekly()}</div><h2 class="section-title">Today</h2>${roleHome()}`}
function roleHome(){
  if(state.role==='teacher'){const intel=state.teacherIntelligenceOverviews||[];const needs=intel.reduce((n,r)=>n+Number(r.learners_needing_attention||0),0);const waiting=intel.reduce((n,r)=>n+Number(r.submissions_waiting_review||0),0);const groups=intel.reduce((n,r)=>n+Number(r.active_intervention_groups||0)+Number(r.active_enrichment_groups||0),0);return `<div class="grid three"><div class="card"><div class="kpi">${needs}</div><b>Learners needing attention</b><p>Based on teacher-reviewed mastery evidence across your normal classrooms.</p></div><div class="card"><div class="kpi">${waiting}</div><b>Evidence waiting review</b><p>Submitted learner work still waiting for teacher academic judgement.</p></div><div class="card"><div class="kpi">${groups}</div><b>Active support groups</b><p>Teacher-approved intervention and enrichment classrooms linked to their parent classes.</p></div></div>${teacherIntelligenceDashboard()}${pilotAnalyticsPanel()}`};
  if(state.role==='admin')return `<div class="grid two"><div class="card"><h3>School administration</h3><p>Administrative access is separate from learner work. School verification, staff membership and organization controls must be established before operational data is shown here.</p><div class="notice">Admin accounts do not inherit learner or teacher permissions.</div></div><div class="card"><h3>Milo for administrators</h3><p>Use Milo for operational and curriculum-planning support. Academic actions still require teacher authority.</p><button class="ghost" data-view="milo">Open Milo</button></div></div>`;
  if(state.role==='parent'){
    if(!state.learner)return `<div class="card"><div class="eyebrow">Family onboarding</div><h3>Add your learner</h3><p>Your parent account is ready. Create the learner profile you manage; additional learners can be added later.</p><button class="primary" data-action="add-managed-learner">Add learner</button></div>`;
    const picker=state.learners.length?`<div class="field"><label for="parentLearnerPicker">Learner</label><select id="parentLearnerPicker" class="select">${state.learners.map(l=>`<option value="${esc(l.id)}" ${String(l.id)===String(state.learner?.id)?'selected':''}>${esc(l.display_name||'Learner')}</option>`).join('')}</select></div>`:'';
    return `${earlyProgressCard()}<div class="grid two"><div class="card"><h3>${esc(state.learner.display_name||'Learner')} progress</h3>${picker}<p>School grade: <b>${state.learner.grade_level?('Grade '+esc(state.learner.grade_level)):'Not recorded'}</b>. Developmental stage: ${esc(state.learner.stage_code||'Not set')}.</p><div class="actions"><button class="ghost" data-action="edit-learner-grade">Update school grade</button></div><p>Weekly progress is based on learning evidence, not quiz scores alone.</p><div class="notice"><b>${esc(masterySummary().value)}</b> ${esc(masterySummary().detail)}. Mastery is shown as teacher-reviewed judgements, not a synthetic percentage.</div><div class="actions"><button class="ghost" data-action="add-managed-learner">Add another learner</button><button class="ghost" data-view="settings">Parent authorization</button></div></div><div class="card"><h3>Home support</h3><p>Use short, teacher-aligned activities. Ask the learner to explain thinking rather than supplying answers.</p><button class="primary" data-view="reports">Open latest report</button></div></div>`;
  }
  return `<div class="grid two"><div class="card"><h3>Continue learning</h3><p>${state.tasks[0]?esc(state.tasks[0].title):'Your next teacher-approved activity will appear here.'}</p><button class="primary" data-view="learning">Open learning</button></div><div class="card"><h3>Milo tutor</h3><p>Show your attempt first. Milo can hint, explain and use a different example without doing the work for you.</p><button class="ghost" data-view="milo">Ask Milo</button></div></div>`;
}
function learnerAge(){
  const birth=state.learner?.birth_date;
  if(birth){
    const d=new Date(String(birth)+'T00:00:00Z');
    if(!Number.isNaN(d.getTime())){
      const now=new Date();
      let years=now.getUTCFullYear()-d.getUTCFullYear();
      const monthDelta=now.getUTCMonth()-d.getUTCMonth();
      if(monthDelta<0||(monthDelta===0&&now.getUTCDate()<d.getUTCDate()))years-=1;
      if(years>=2&&years<=18)return years;
    }
  }
  return stageAge();
}
function isEarlyWorldLearner(){
  if(state.role!=='learner')return false;
  const age=learnerAge();
  return state.stage==='early'||(Number.isFinite(age)&&age<=5);
}
function earlyActivities(){
  const source=window.LMU_EARLY;
  return source?.forAge?source.forAge(learnerAge()):[];
}
function speakEarly(text){
  if(!state.earlyNarrationEnabled||!('speechSynthesis' in window))return;
  try{
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(String(text||'').slice(0,320));
    utterance.lang=state.language==='af'?'af-ZA':state.language==='zu'?'zu-ZA':state.language==='xh'?'xh-ZA':'en-ZA';
    utterance.rate=.9;
    window.speechSynthesis.speak(utterance);
  }catch(error){console.warn('Early narration unavailable',error)}
}
function earlyLearningWorld(){
  const activities=earlyActivities();
  const teacherWork=state.tasks.length
    ? state.tasks.slice(0,4).map(t=>taskRow(t,true)).join('')
    : '<div class="empty">Your teacher activities will appear here.</div>';
  return `<section class="early-world" aria-labelledby="earlyWorldTitle">
    <div class="early-hero">
      <div>
        <div class="eyebrow">Milo Early Learning World · ages 2–5</div>
        <h1 id="earlyWorldTitle">Choose something to explore</h1>
        <p>Short, playful learning with counting, sounds, shapes, stories, movement and drawing. Milo asks the child to do, say, point or make something.</p>
      </div>
      <button class="early-listen" data-early-speak="Choose something to explore with Milo. Pick a big card to start." aria-label="Read this page aloud">🔊 Listen</button>
    </div>
    <div class="early-activity-grid">
      ${activities.map(a=>`<button class="early-activity" data-early-activity="${esc(a.id)}" aria-label="${esc(a.title)}. ${esc(a.goal)}">
        <span class="early-emoji" aria-hidden="true">${a.emoji}</span>
        <strong>${esc(a.title)}</strong>
        <span>${esc(a.goal)}</span>
      </button>`).join('')}
    </div>
    <div class="card early-teacher-work">
      <div class="split"><div><div class="eyebrow">My teacher activities</div><h2>Teacher-approved learning</h2></div><span class="tag">Same mastery record</span></div>
      ${teacherWork}
    </div>
    <div class="notice early-safety">Activities are short and age-aware. LittleMindsUniverse does not open the web for children, and Milo does not replace teacher judgement.</div>
  </section>`;
}
function startEarlyActivity(id){
  const activity=window.LMU_EARLY?.byId?.(id);
  if(!activity)return toast('That activity is not available.');
  state.earlyActivityId=activity.id;
  state.miloLearningItemId=null;
  state.miloSessionId=null;
  state.miloHelpLevel=2;
  state.chat=[];
  state.view='milo';
  render();
  if(state.earlyNarrationEnabled)speakEarly(activity.narration);
  setTimeout(()=>{
    const input=$('#miloInput');
    if(input){input.value=activity.prompt;sendMilo()}
  },0);
}
function learning(){if(isEarlyWorldLearner())return earlyLearningWorld();if(state.role==='teacher')return teacherLearning();if(state.role==='admin')return `<div class="card"><h2>Administrative learning view</h2><p>Admin accounts do not submit learner work or approve academic evidence. Academic authoring remains with verified teachers.</p></div>`;if(state.role==='parent')return `<div class="card"><h2>Teacher-approved learning</h2>${state.tasks.length?state.tasks.slice(0,8).map(t=>taskRow(t,false)).join(''):'<div class="empty">No approved learning items yet.</div>'}</div>`;return `<div class="card"><div class="split"><div><div class="eyebrow">Authentic learning evidence</div><h2>Learning journey</h2></div><span class="tag">No multiple-choice-first</span></div>${state.tasks.length?state.tasks.map(t=>taskRow(t,true)).join(''):'<div class="empty">No learning items assigned yet.</div>'}</div>`}
function taskRow(t,interactive){const help=t.content_json?.helpLevel??2,status=t.recipient_status||'assigned';const action=!interactive?'':status==='submitted'?'<span class="tag">Submitted for review</span>':status==='reviewed'?'<span class="tag">Teacher reviewed</span>':`<button class="primary" data-start-task="${esc(t.id)}">${status==='started'?'Continue':'Start'}</button>`;return `<div class="task"><div><span class="tag ${t.day_role==='revision'?'warn':''}">${esc(t.subject||'Learning')}</span><h3>${esc(t.title)}</h3><p>${esc(t.instructions||'')}</p><small class="muted">Help level ${help} · ${esc(t.day_role||'teaching')} · Week ${t.week_number||'—'}</small></div>${action}</div>`}
function teacherLearning(){const d=state.teacherDraft||{};const selectedClassroom=d.classroomId||state.classrooms[0]?.id||'';return `<div class="grid two"><div class="card"><div class="eyebrow">Teacher authoring</div><h2>Create authentic work</h2><div class="field"><label for="lessonClassroom">Classroom</label><select id="lessonClassroom" class="select">${state.classrooms.length?state.classrooms.map(c=>`<option value="${esc(c.id)}" ${String(c.id)===String(selectedClassroom)?'selected':''}>${esc(c.name)} · ${esc(c.curriculum_code||'CAPS')} · ${esc(c.age_band||'mixed ages')}</option>`).join(''):'<option value="">No active classroom</option>'}</select></div><div class="field"><label for="lessonSkill">Curriculum skill</label><select id="lessonSkill" class="select">${(state.teacherSkills||[]).length?`<option value="">Select the mastery skill</option>${state.teacherSkills.map(skill=>`<option value="${esc(skill.id)}" ${String(skill.id)===String(d.skillId||'')?'selected':''}>${esc(skill.subject||'General')} · ${esc(skill.name||skill.skill_code)}</option>`).join('')}`:'<option value="">No matching curriculum skill loaded</option>'}</select><small class="muted">Mastery evidence will be linked only to the selected curriculum skill.</small></div><div class="field"><label for="lessonGrade">School grade scope (optional)</label><select id="lessonGrade" class="select"><option value="">Not grade-specific</option><option value="R" ${d.grade==='R'?'selected':''}>Grade R</option>${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${String(d.grade||'')===String(i+1)?'selected':''}>Grade ${i+1}</option>`).join('')}</select><small class="muted">Only learners with this trusted school grade can start the published item. This does not replace the curriculum skill or learning stage.</small></div><div class="field"><label for="lessonTopic">CAPS curriculum topic (optional)</label><select id="lessonTopic" class="select"><option value="">No approved topic selected</option>${(state.teacherTopics||[]).map(topic=>`<option value="${esc(topic.topic_id)}" ${String(d.topicId||'')===String(topic.topic_id)?'selected':''}>${esc(topic.subject_code)} · ${esc(topic.topic_names?.en||topic.topic_id)}</option>`).join('')}</select><small class="muted">${d.grade?((state.teacherTopics||[]).length?'Only educator-approved topics for the selected grade are shown.':'No educator-approved CAPS topics are loaded for this grade yet. Skill mapping remains available; topic mapping is optional.'):'Select a school grade to browse approved CAPS topics.'}</small></div><div class="field"><label for="lessonTitle">Title</label><input id="lessonTitle" class="input" value="${esc(d.title||'')}" placeholder="e.g. Explain a water cycle model"></div><div class="field"><label for="lessonSubject">Subject</label><input id="lessonSubject" class="input" value="${esc(d.subject||'')}" placeholder="Science"></div><div class="field"><label for="lessonInstructions">Instructions</label><textarea id="lessonInstructions" class="textarea" placeholder="Ask for reasoning, writing, projects, code, oral or visual evidence.">${esc(d.instructions||'')}</textarea></div><div class="field"><label for="lessonHelp">Help level</label><select id="lessonHelp" class="select">${[0,1,2,3,4,5].map(n=>`<option value="${n}" ${Number(d.help??2)===n?'selected':''}>${n}</option>`).join('')}</select></div><div class="actions"><button class="primary" data-action="create-lesson">Save draft</button></div></div><div class="card"><div class="eyebrow">Milo recommendation queue</div><h2>Teacher approval</h2>${state.recommendations.length?state.recommendations.map(r=>`<div class="task"><div><span class="tag ${r.recommendation_type==='intervention'?'warn':'ok'}">${esc(r.recommendation_type)}</span><p><b>${esc(r.recommended_action)}</b></p><small class="muted">${esc(r.rationale)}</small></div>${r.status==='proposed'?`<button class="primary" data-approve-rec="${esc(r.id)}">Approve</button>`:`<span class="tag ok">${esc(r.status)}</span>`}</div>`).join(''):'<div class="empty">No recommendations waiting.</div>'}</div></div>${teacherSubmissionInbox()}${teacherSavedWork()}` }
function teacherSubmissionInbox(){if(state.role!=='teacher')return '';const rows=state.teacherSubmissions||[];return `<div class="card"><div class="split"><div><div class="eyebrow">Authentic evidence review</div><h2>Submitted learner work</h2></div><span class="tag">${rows.length} waiting</span></div><p class="muted">Review the learner's own evidence before approving academic judgement or mastery evidence.</p>${rows.length?rows.map(x=>`<div class="task"><div><span class="tag ${Number(x.assistance_level||0)>0?'warn':'ok'}">${Number(x.assistance_level||0)>0?`Help level ${esc(x.assistance_level)}`:'Independent'}</span><h3>${esc(x.title||'Learning evidence')}</h3><p><b>${esc(x.learner_name||'Learner')}</b> · ${esc(x.subject||'Learning')} · ${esc(x.classroom_name||'Classroom')}</p><small class="muted">${Number(x.mapped_skill_count||0)} mapped skill${Number(x.mapped_skill_count||0)===1?'':'s'} · ${x.submitted_at?new Date(x.submitted_at).toLocaleString():''}</small></div><button class="primary" data-review-submission="${esc(x.submission_id)}">Review</button></div>`).join(''):'<div class="empty">No learner evidence is waiting for review.</div>'}</div>`}

function teacherSavedWork(){if(state.role!=='teacher')return '';const items=state.tasks||[];return `<div class="card"><div class="eyebrow">Teacher publishing</div><h2>Saved work</h2><p class="muted">Choose a saved draft to assign learners and publish.</p>${items.length?items.map(item=>{const classroom=state.classrooms.find(c=>String(c.id)===String(item.classroom_id));return `<div class="task"><div><span class="tag">${esc(item.status||'draft')}</span><p><b>${esc(item.title||'Untitled work')}</b></p><small class="muted">${esc(item.subject||'General')} · ${esc(classroom?.name||'Classroom')}</small></div><button class="primary" data-publish-item="${esc(item.id)}">${item.status==='published'?'View':'Assign & publish'}</button></div>`}).join(''):'<div class="empty">No saved teacher work yet.</div>'}</div>`}


function currentMiloStudio(){return state.miloStudioId?window.LMU_STUDIOS?.byId?.(state.miloStudioId):null}
function availableMiloStudios(){return window.LMU_STUDIOS?.forAge?.(learnerAge())||[]}
function voiceEvidenceAllowed(){return !!state.evidenceFeatures?.audio_evidence_enabled}
function tutorCatalogFiltered(){
  const q=String(state.tutorSearch||'').trim().toLowerCase();
  const rows=state.tutorCatalog||[];
  if(!q)return rows.slice(0,12);
  return rows.filter(s=>[s.subject,s.skill_name,s.skill_code,s.description].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,20);
}
function startMiloStudio(id){
  const studio=window.LMU_STUDIOS?.byId?.(id);
  if(!studio||!availableMiloStudios().some(s=>s.id===id))return toast('That Milo learning mode is not available for this learner stage.');
  if(id==='coding-ai')return openCodingStudio();
  state.miloStudioId=id;state.miloSessionId=null;state.miloFirstAttempt='';state.miloTutorSkillId=null;state.miloTutorSkillName='';state.miloTutorSubject='';state.chat=[];state.view='milo';render();
  const input=$('#miloInput');
  if(input)input.value=studio.starter;
  const selected=document.querySelector(`[data-milo-studio="${CSS.escape(String(id))}"]`);
  selected?.scrollIntoView?.({behavior:'smooth',block:'center'});
  if(studio.engine!=='reasoning_missions')setTimeout(()=>sendMilo(),0);
}
function continueCurriculumWithMilo(){
  const task=(state.tasks||[]).find(t=>!['submitted','reviewed'].includes(t.recipient_status||'assigned'));
  if(!task)return toast('There is no active teacher-assigned item to continue right now.');
  state.miloStudioId='brilliant-milo';state.miloLearningItemId=task.id;state.miloSessionId=null;state.miloFirstAttempt='';state.miloTutorSkillId=null;state.miloTutorSkillName=task.title||'Current lesson';state.miloTutorSubject=task.subject||'Current curriculum';state.chat=[];state.view='milo';render();
  const input=$('#miloInput');if(input)input.value='Help me continue "'+String(task.title||'this lesson')+'". Start by checking what I understand, then teach without doing the work for me.';
}
function startTutorSkill(skillId){
  const skill=(state.tutorCatalog||[]).find(s=>String(s.skill_id)===String(skillId));
  if(!skill)return toast('That curriculum skill is no longer available.');
  if(Number(learnerAge())<8)return toast('The live curriculum tutor opens from age 8. Younger learners use the age-specific Milo worlds.');
  state.miloStudioId='brilliant-milo';state.miloLearningItemId=null;state.miloSessionId=null;state.miloFirstAttempt='';state.miloTutorSkillId=skill.skill_id;state.miloTutorSkillName=skill.skill_name;state.miloTutorSubject=skill.subject;state.chat=[];state.view='milo';render();
  const input=$('#miloInput');if(input)input.value='Teach me '+String(skill.skill_name||'this skill')+' in '+String(skill.subject||'my curriculum')+'. First find out what I already understand, then guide me through a live lesson and a transfer check.';
}
function speakMiloReply(){
  if(!('speechSynthesis' in window))return toast('Read-aloud is not available on this device.');
  const last=[...state.chat].reverse().find(m=>m.who==='milo');if(!last?.text)return toast('Milo has not replied yet.');
  try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(last.text).slice(0,1800));u.lang=state.language==='af'?'af-ZA':state.language==='zu'?'zu-ZA':state.language==='xh'?'xh-ZA':'en-ZA';u.rate=.92;window.speechSynthesis.speak(u)}
  catch(error){console.warn('Milo read-aloud failed',error);toast('Read-aloud could not start.')}
}
function stopVoiceTracks(stream){try{stream?.getTracks?.().forEach(track=>track.stop())}catch(error){}}
async function toggleVoiceCapture(){
  if(state.role!=='learner'||state.mode!=='live')return toast('Sign in as a learner to record a voice sample.');
  if(!voiceEvidenceAllowed())return toast('Voice recording is locked until '+String(state.evidenceFeatures?.evidence_approver_label||'your guardian')+' enables audio evidence.');
  if(state.voiceCapture?.recorder&&state.voiceCapture.recorder.state==='recording'){state.voiceCapture.recorder.stop();return}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('Voice recording is not supported on this device/browser.');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    const preferred=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type=>MediaRecorder.isTypeSupported?.(type));
    const recorder=new MediaRecorder(stream,preferred?{mimeType:preferred}:undefined);const chunks=[];const startedAt=Date.now();
    recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
    recorder.onstop=()=>{stopVoiceTracks(stream);const duration=Math.max(.1,Math.min(20,(Date.now()-startedAt)/1000));const mimeType=recorder.mimeType||chunks[0]?.type||'audio/webm';const blob=new Blob(chunks,{type:mimeType});if(state.voiceCapture?.url)URL.revokeObjectURL(state.voiceCapture.url);state.voiceCapture={blob:blob,url:URL.createObjectURL(blob),duration:duration,mimeType:mimeType,recorder:null};render();toast('Voice sample kept on this device until you choose to attach it.')};
    state.voiceCapture={recorder:recorder,stream:stream,url:null,blob:null,duration:0,mimeType:preferred||'audio/webm'};recorder.start(250);render();setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},20000);
  }catch(error){console.error('Voice capture failed',error);toast('Microphone access could not be started.')}
}
async function attachVoiceEvidence(){
  const capture=state.voiceCapture,learningItemId=state.miloLearningItemId;
  if(!capture?.blob?.size)return toast('Record a voice sample first.');
  if(!learningItemId)return toast('Open voice coaching from a teacher-assigned learning item before attaching evidence.');
  if(!state.supabase||!state.learner?.id)return toast('A live learner account is required.');
  const learnerId=state.learner.id,ext=capture.mimeType.includes('mp4')?'m4a':'webm',path=learnerId+'/audio/'+String(learningItemId).replace(/[^a-zA-Z0-9_-]/g,'')+'/'+Date.now()+'.'+ext,bucket=state.supabase.storage.from('learner-evidence-private');
  const uploaded=await bucket.upload(path,capture.blob,{contentType:capture.mimeType,cacheControl:'3600',upsert:false});
  if(uploaded.error){console.error('Voice evidence upload failed',uploaded.error);return toast('Voice evidence could not be uploaded.')}
  try{
    const result=await state.supabase.rpc('create_learner_evidence_item',{p_learning_item_id:learningItemId,p_learner_id:learnerId,p_evidence_type:'audio',p_storage_path:path,p_mime_type:capture.mimeType,p_file_size_bytes:capture.blob.size,p_duration_seconds:capture.duration,p_transcript_text:null});
    if(result.error)throw result.error;if(!result.data)throw new Error('No evidence id returned');toast('Voice evidence saved privately and queued under guardian evidence rules.');
  }catch(error){console.error('Voice evidence registration failed',error);try{await bucket.remove([path])}catch(cleanupError){console.warn('Voice upload cleanup failed',cleanupError)}toast('Voice evidence was not registered. The uploaded copy was removed.')}
}
function openCodingStudio(){
  if(state.role!=='learner')return toast('Coding Studio is a learner workspace.');
  if(Number(learnerAge())<8)return toast('Coding & AI Builder opens from the Discovery Builders stage.');
  state.miloStudioId='coding-ai';state.miloSessionId=null;
  const d=$('#authDialog'),templates=window.LMU_CODING?.templates||{},initial=state.codingSource||templates.starter?.code||'console.log("Hello, Milo!");';
  const templateButtons=Object.entries(templates).map(([id,t])=>'<button type="button" class="ghost" data-code-template="'+esc(id)+'">'+esc(t.label)+'</button>').join('');
  d.innerHTML='<div class="modal-inner coding-studio"><div class="eyebrow">Milo Coding & AI Builder</div><h2>Safe JavaScript Studio</h2><p>Run small beginner programs in an isolated worker. Network calls, host files and unrestricted shell access are not part of this sandbox.</p><div class="actions">'+templateButtons+'</div><div class="field"><label for="codingSource">Your code</label><textarea id="codingSource" class="textarea code-editor" spellcheck="false">'+esc(initial)+'</textarea></div><div class="actions"><button type="button" class="primary" id="runCodeBtn">Run code</button><button type="button" class="ghost" id="askMiloCodeBtn">Ask Milo to debug with me</button>'+(state.miloLearningItemId?'<button type="button" class="ghost" id="attachCodeBtn">Attach to assignment</button>':'')+'<button type="button" class="ghost" id="codingClose">Close</button></div><pre id="codingOutput" class="code-output" aria-live="polite">Ready.</pre><div class="notice">Milo may explain and debug with you, but assessed projects must remain the learner&#39;s own work.</div></div>';
  d.showModal();const source=$('#codingSource');source.addEventListener('input',()=>{state.codingSource=source.value});
  document.querySelectorAll('[data-code-template]').forEach(b=>b.onclick=()=>{const t=templates[b.dataset.codeTemplate];if(!t)return;source.value=t.code;state.codingSource=t.code;$('#codingOutput').textContent='Template loaded. Run it when ready.'});
  $('#runCodeBtn').onclick=()=>{state.codingSource=source.value;const out=$('#codingOutput');out.textContent='Running…';window.LMU_CODING?.runJavaScript?.(source.value,{onResult:result=>{if(out?.isConnected)out.textContent=(result.ok?'Output:\\n':'Check this:\\n')+result.output}})};
  $('#askMiloCodeBtn').onclick=()=>{state.codingSource=source.value;d.close();state.view='milo';state.chat=[];state.miloSessionId=null;state.miloFirstAttempt=source.value.trim().slice(0,6000);render();const input=$('#miloInput');if(input)input.value='I wrote this code and want to debug it myself. Ask what I expected, then guide me without replacing my solution.\\n\\n'+source.value.slice(0,4000)};
  $('#attachCodeBtn')?.addEventListener('click',()=>attachCodingEvidence(source.value));$('#codingClose').onclick=()=>d.close();
}
async function attachCodingEvidence(source){
  const learningItemId=state.miloLearningItemId,code=String(source||'').trim();if(!learningItemId)return toast('Open Coding Studio from a teacher-assigned task before attaching code.');if(!code)return toast('Write code before attaching it.');if(!state.supabase||!state.learner?.id)return toast('A live learner account is required.');
  const learnerId=state.learner.id,blob=new Blob([code],{type:'text/javascript'});if(blob.size>26214400)return toast('This code file is too large.');
  const path=learnerId+'/document/'+String(learningItemId).replace(/[^a-zA-Z0-9_-]/g,'')+'/'+Date.now()+'.js',bucket=state.supabase.storage.from('learner-evidence-private'),uploaded=await bucket.upload(path,blob,{contentType:'text/javascript',cacheControl:'3600',upsert:false});
  if(uploaded.error){console.error('Code evidence upload failed',uploaded.error);return toast('Code evidence could not be uploaded.')}
  try{const result=await state.supabase.rpc('create_learner_evidence_item',{p_learning_item_id:learningItemId,p_learner_id:learnerId,p_evidence_type:'document',p_storage_path:path,p_mime_type:'text/javascript',p_file_size_bytes:blob.size,p_duration_seconds:null,p_transcript_text:null});if(result.error)throw result.error;if(!result.data)throw new Error('No evidence id returned');toast('Code evidence saved privately. Guardian approval may be required before teacher review.')}
  catch(error){console.error('Code evidence registration failed',error);try{await bucket.remove([path])}catch(cleanupError){console.warn('Code upload cleanup failed',cleanupError)}toast('Code evidence was not registered. The uploaded copy was removed.')}
}
async function finishMiloSession(){
  if(!state.miloSessionId||state.mode!=='live'||!state.supabase){state.miloSessionId=null;return toast('Milo session closed.')}
  const result=await state.supabase.rpc('record_milo_learning_event',{p_session_id:state.miloSessionId,p_activity_type:'session_completed',p_attempt_number:0,p_assistance_level:state.miloHelpLevel,p_independence:state.miloHelpLevel===0?'independent':'assisted',p_transfer_result:null,p_metadata:{source:'learner_finish'}});
  if(result.error){console.error('Milo session completion failed',result.error);return toast('Session could not be completed just now.')}state.miloSessionId=null;toast('Milo session completed.');render();
}
function miloStudioCards(){
  if(state.role!=='learner')return '';
  const studios=availableMiloStudios();
  return '<div class="milo-studio-grid">'+studios.map(s=>'<button type="button" class="milo-studio '+(state.miloStudioId===s.id?'selected':'')+'" data-milo-studio="'+esc(s.id)+'"><span aria-hidden="true">'+s.emoji+'</span><strong>'+esc(s.title)+'</strong><small>'+esc(s.description)+'</small></button>').join('')+'</div>';
}
function miloTutorBrowser(){
  if(state.role!=='learner'||Number(learnerAge())<8)return '';
  const rows=tutorCatalogFiltered();
  return '<div class="milo-curriculum-browser"><div class="split"><div><div class="eyebrow">Brilliant Milo Tutor</div><h3>Learn from your curriculum</h3></div><button type="button" class="ghost" data-action="milo-continue-curriculum">Continue my curriculum</button></div><div class="field"><label for="miloTutorSearch">Find a subject or skill</label><input id="miloTutorSearch" class="input" value="'+esc(state.tutorSearch)+'" placeholder="Search subject or skill"></div><div class="milo-skill-list">'+(rows.length?rows.map(s=>'<button type="button" class="milo-skill" data-tutor-skill="'+esc(s.skill_id)+'"><strong>'+esc(s.skill_name)+'</strong><span>'+esc(s.subject)+' · '+esc(s.curriculum_code)+'</span></button>').join(''):'<div class="empty">No matching curriculum skills are loaded yet. Teacher-assigned learning can still open Brilliant Milo with trusted lesson context.</div>')+'</div></div>';
}
function miloExtensionPanel(){
  if(state.role!=='learner')return '';
  const studio=currentMiloStudio();let extra=miloStudioCards()+miloTutorBrowser();
  if(state.miloTutorSkillName)extra+='<div class="notice ok">Current tutor topic: <b>'+esc(state.miloTutorSkillName)+'</b>'+(state.miloTutorSubject?' · '+esc(state.miloTutorSubject):'')+'</div>';
  if(studio)extra+='<div class="notice"><b>'+esc(studio.title)+'</b> · '+esc(studio.description)+'</div>';
  if(studio?.engine==='reasoning_missions')extra+='<div class="field"><label for="miloFirstAttempt">Try first</label><textarea id="miloFirstAttempt" class="textarea" placeholder="Write or describe your first attempt before Milo coaches you.">'+esc(state.miloFirstAttempt)+'</textarea><small class="muted">Milo records only attempt metadata in the learning-event audit.</small></div>';
  if(studio?.engine==='voice_language'){
    extra+='<div class="voice-coach-panel"><div class="actions"><button type="button" class="ghost" data-action="milo-read-reply">🔊 Read Milo aloud</button><button type="button" class="ghost" data-action="voice-record" '+(voiceEvidenceAllowed()?'':'disabled')+'>'+(state.voiceCapture?.recorder?.state==='recording'?'Stop recording':'Record voice sample')+'</button>'+(state.voiceCapture?.blob&&state.miloLearningItemId?'<button type="button" class="ghost" data-action="voice-attach">Attach voice evidence</button>':'')+'</div>'+(voiceEvidenceAllowed()?'':'<div class="notice">Audio recording is locked until '+esc(state.evidenceFeatures?.evidence_approver_label||'your guardian')+' enables audio evidence.</div>')+(state.voiceCapture?.url?'<audio controls src="'+esc(state.voiceCapture.url)+'"></audio><small class="muted">Local sample · '+Math.round(state.voiceCapture.duration||0)+' seconds</small>':'')+'</div>';
  }
  return extra;
}

function milo(){
  const locked=state.role==='learner'?'Milo teaches; the learner does the work.':'Milo drafts; human approval remains required.';
  const chat=state.chat.length?state.chat.map(m=>'<div class="bubble '+m.who+'">'+esc(m.text)+'</div>').join(''):'<div class="bubble milo">Hi. '+(state.role==='learner'?'Tell me what you want to learn. I will explain it simply, teach one useful step at a time, check your understanding, and adjust from your answers.':state.role==='teacher'?'Tell me what you want to teach and I will draft something for your review.':'I can explain teacher-approved progress and suggest safe home support.')+'</div>';
  const help=[0,1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(state.miloHelpLevel)===n?'selected':'')+'>Help '+n+'</option>').join('');
  const coachCommands=state.role==='learner'?'<div class="actions milo-coach-commands" aria-label="Milo learning commands"><button type="button" class="ghost" data-milo-command="Explain simply">Explain simply</button><button type="button" class="ghost" data-milo-command="Go deeper">Go deeper</button><button type="button" class="ghost" data-milo-command="Quiz me">Quiz me</button><button type="button" class="ghost" data-milo-command="Exam mode">Exam mode</button><button type="button" class="ghost" data-milo-command="Revise">Revise</button></div><small class="muted">Milo teaches in small steps, checks understanding, revisits weak concepts and keeps assessed work as your own.</small>':'';
  return '<div class="card"><div class="split"><div><div class="eyebrow">Milo Learning OS</div><h2>Milo · '+esc(state.role)+'</h2></div><span class="tag">'+esc(locked)+'</span></div>'+miloExtensionPanel()+coachCommands+'<div class="chat" id="chatBox" aria-live="polite" aria-busy="'+(state.miloPending?'true':'false')+'">'+chat+'</div><div class="field"><textarea id="miloInput" class="textarea" aria-label="Message to Milo" placeholder="Write your message..."></textarea></div><div class="actions"><select id="miloHelp" class="select" style="max-width:180px">'+help+'</select><button class="primary" data-action="milo-send" '+(state.miloPending?'disabled':'')+'>'+(state.miloPending?'Milo is thinking…':'Send to Milo')+'</button>'+(state.miloSessionId?'<button type="button" class="ghost" data-action="milo-finish">Finish session</button>':'')+'</div></div>';
}
function mastery(){return `<div class="grid two"><div class="card"><div class="eyebrow">Skill mastery</div><h2>Evidence over time</h2>${state.mastery.length?state.mastery.map(m=>`<div class="task"><div><span class="tag ${masteryTagClass(m.judgement)}">${esc(masteryJudgementLabel(m.judgement))}</span><h3>${esc(m.name)}</h3><p>${esc(m.subject)} · ${m.evidence_count||0} evidence item${Number(m.evidence_count||0)===1?'':'s'} · ${m.independent_count||0} independent · ${m.assisted_count||0} assisted</p><small class="muted">Confidence: ${esc(m.confidence)} · Trend: ${esc(m.trend)} · Misconceptions recorded: ${m.misconception_count||0}</small></div></div>`).join(''):'<div class="empty">Mastery updates appear after reviewed evidence.</div>'}</div><div class="card"><h2>How mastery works</h2><p>LMU uses teacher-reviewed categorical judgements with evidence count, confidence, independent-versus-assisted evidence, misconception tags, teacher notes and intervention history.</p><div class="notice">Scores are not the product. Mastery is built from authentic evidence over time.</div></div></div>`}
function classroom(){if(state.role==='admin')return `<div class="card"><h2>School administration</h2><p>Organization and school-verification controls are not exposed through learner classroom controls. Admin access will use verified organization membership.</p></div>`;if(state.role==='teacher')return `<div class="grid two"><div class="card"><h2>Classrooms</h2>${state.classrooms.length?state.classrooms.map(c=>`<div class="task"><div><b>${esc(c.name)}</b><p>${esc(c.curriculum_code||'CAPS')} · ${esc(c.age_band||'mixed ages')} · ${esc(c.classroom_type||'normal')}</p></div><button class="ghost" data-manage-class="${esc(c.id)}">Manage</button></div>`).join(''):'<div class="empty">No classroom yet.</div>'}<button class="primary" data-action="create-class">Create classroom</button></div><div class="card"><h2>Temporary groups</h2><p>Intervention and enrichment groups are specific, temporary and teacher-approved. They should dissolve when the target need changes.</p><div class="notice ok">Workflow: evidence → Milo proposal → teacher review → targeted activity → re-estimate mastery → continue, modify or dissolve.</div></div></div>`;if(state.role==='parent')return `<div class="grid two"><div class="card"><div class="eyebrow">Classroom enrolment</div><h2>Join a classroom</h2>${state.learner?`<p>Joining for <b>${esc(state.learner.display_name||'your learner')}</b>.</p><div class="field"><label for="classJoinCode">Teacher join code</label><input id="classJoinCode" class="input" maxlength="20" autocomplete="off" autocapitalize="characters" placeholder="LMU-XXXXXX"></div><div class="actions"><button class="primary" data-action="join-classroom">Join classroom</button></div><div class="notice">Only a verified guardian can enrol this learner. The teacher's classroom code must still be active.</div>`:`<div class="empty">No verified learner is linked to this parent account yet.</div>`}</div><div class="card"><h2>Classroom privacy</h2><p>Class membership is managed inside LittleMindsUniverse. Private teacher and family phone numbers are not exposed.</p><div class="notice">Classroom communication stays inside LittleMinds Connect.</div></div></div>`;return `<div class="card"><div class="eyebrow">Learner classroom</div><h2>My classroom${state.classrooms.length===1?'':'s'}</h2>${state.classrooms.length?state.classrooms.map(c=>`<div class="task"><div><h3>${esc(c.name||'Classroom')}</h3><p>${esc(c.curriculum_code||'Curriculum')} · Ages ${esc(c.age_band||'mixed')} ${c.teacher_name?'· Teacher '+esc(c.teacher_name):''}</p><small class="muted">${c.joined_at?'Joined '+esc(new Date(c.joined_at).toLocaleDateString()):'Active membership'}</small></div></div>`).join(''):'<div class="empty">No active classroom membership yet.</div>'}<div class="notice">Private teacher and family numbers are not exposed. Classroom communication stays inside LittleMinds Connect.</div></div>`}
function reports(){return `<div class="card"><div class="eyebrow">Weekly reports</div><h2>Teacher-approved progress</h2>${state.reports.length?state.reports.map(r=>`<div class="task"><div><span class="tag ok">${esc(r.status)}</span><h3>Week of ${esc(r.week_start)}</h3><p><b>Summary:</b> ${esc(r.summary)}</p><p><b>Strengths:</b> ${esc(r.strengths)}</p><p><b>Next steps:</b> ${esc(r.next_steps)}</p><p><b>Home support:</b> ${esc(r.home_support)}</p></div></div>`).join(''):'<div class="empty">No approved report available.</div>'}</div>`}
async function refreshMessaging(){
  if(state.mode!=='live'||!state.supabase||!['parent','teacher'].includes(state.role)){state.messageThreads=[];state.messageContacts=[];state.threadMessages=[];state.activeThreadId=null;return}
  const [{data:threads,error:threadError},{data:contacts,error:contactError}]=await Promise.all([
    state.supabase.rpc('get_my_message_threads'),
    state.supabase.rpc('get_message_contacts')
  ]);
  if(threadError){console.error('Message thread load failed',threadError);state.messageThreads=[]}else state.messageThreads=threads||[];
  if(contactError){console.error('Message contact load failed',contactError);state.messageContacts=[]}else state.messageContacts=contacts||[];
  if(state.activeThreadId&&!state.messageThreads.some(t=>String(t.thread_id)===String(state.activeThreadId))){state.activeThreadId=null;state.threadMessages=[]}
}
async function openMessageThread(threadId){
  if(state.mode!=='live'||!state.supabase||!['parent','teacher'].includes(state.role))return toast('Secure messaging requires a parent or teacher account');
  const thread=state.messageThreads.find(t=>String(t.thread_id)===String(threadId));
  if(!thread)return toast('That conversation is no longer available');
  const {data,error}=await state.supabase.rpc('get_thread_messages',{p_thread_id:thread.thread_id});
  if(error){console.error('Message load failed',error);return toast('Conversation could not be loaded. Please try again.')}
  state.activeThreadId=thread.thread_id;state.threadMessages=data||[];await refreshMessaging();render();setTimeout(()=>$('#messageInput')?.focus(),0)
}
async function startMessageContact(classroomId,learnerId,guardianId,button){
  if(state.mode!=='live'||!state.supabase||!['parent','teacher'].includes(state.role))return toast('Secure messaging requires a parent or teacher account');
  if(button?.disabled)return;if(button){button.disabled=true;button.textContent='Opening…'}
  try{
    const {data,error}=await state.supabase.rpc('get_or_create_message_thread',{p_classroom_id:classroomId,p_learner_id:learnerId,p_guardian_profile_id:guardianId||null});
    if(error)throw error;
    await refreshMessaging();
    await openMessageThread(data);
  }catch(error){console.error('Conversation open failed',error);toast('Conversation could not be opened. Check that classroom communication is still allowed.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Open'}}
}
function messages(){
  const demoRows=state.messages.length?state.messages.map(m=>`<div class="task"><div><p>${esc(m.body)}</p><small class="muted">${new Date(m.created_at).toLocaleString()}</small></div></div>`).join(''):'<div class="empty">No notifications or messages yet.</div>';
  if(state.role==='learner'){const rows=state.mode==='live'?(state.learnerNotifications||[]):state.messages;const notifications=rows.length?rows.map(n=>`<div class="task"><div><span class="tag">${esc(n.notification_type||'notice')}</span><h3>${esc(n.title||'Notification')}</h3><p>${esc(n.body||'')}</p><small class="muted">${n.occurred_at?esc(new Date(n.occurred_at).toLocaleString()):''}</small></div></div>`).join(''):'<div class="empty">No learner notifications yet.</div>';return `<div class="card"><div class="eyebrow">Learner notifications</div><h2>Notifications</h2>${notifications}<div class="notice">Learner accounts receive assignment, teacher-review and approved-report updates here. They do not have an in-app message composer.</div></div>`}
  if(state.role==='admin')return '<div class="card"><h2>Messaging</h2><div class="notice">Class messaging is available only to the verified teacher and guardian participants for a learner.</div></div>';
  if(state.mode!=='live')return `<div class="grid two"><div class="card"><h2>Demo communication</h2>${demoRows}<div class="field"><label for="messageInput">Demo message</label><textarea id="messageInput" class="textarea" maxlength="4000" placeholder="Write a demo message..."></textarea></div><div class="actions"><button class="primary" data-action="send-message">Add demo message</button></div></div><div class="card"><h2>In-app communication</h2><div class="notice">Demo mode never sends production messages. Live communication stays inside LittleMinds Connect.</div></div></div>`;
  const threadRows=state.messageThreads.length?state.messageThreads.map(t=>{const counterpart=state.role==='teacher'?t.guardian_name:t.teacher_name;const unread=Number(t.unread_count||0);return `<button class="task ghost" style="width:100%;text-align:left" data-message-thread="${esc(t.thread_id)}"><div><b>${esc(counterpart||'Conversation')}</b><p>${esc(t.learner_name||'Learner')} · ${esc(t.classroom_name||'Classroom')}</p><small class="muted">${t.last_message?esc(t.last_message):'No messages yet'}${unread?` · ${unread} unread`:''}</small></div></button>`}).join(''):'<div class="empty">No conversations yet.</div>';
  const contactRows=state.messageContacts.length?state.messageContacts.map(c=>{const counterpart=state.role==='teacher'?c.guardian_name:c.teacher_name;return `<div class="task"><div><b>${esc(counterpart||'Contact')}</b><p>${esc(c.learner_name||'Learner')} · ${esc(c.classroom_name||'Classroom')}</p></div><button class="ghost" data-start-message-contact data-classroom-id="${esc(c.classroom_id)}" data-learner-id="${esc(c.learner_id)}" data-guardian-id="${state.role==='teacher'?esc(c.guardian_profile_id||''):''}">Open</button></div>`}).join(''):'<div class="empty">No eligible classroom contacts are available.</div>';
  const active=state.messageThreads.find(t=>String(t.thread_id)===String(state.activeThreadId));
  const conversation=active?state.threadMessages.map(m=>`<div class="bubble ${m.sent_by_me?'user':'milo'}"><b>${esc(m.sent_by_me?'You':m.sender_name||'Participant')}</b><br>${esc(m.body)}<br><small class="muted">${new Date(m.created_at).toLocaleString()}</small></div>`).join(''):'';
  const activePane=active?`<div class="split"><div><div class="eyebrow">Secure class conversation</div><h2>${esc(state.role==='teacher'?active.guardian_name:active.teacher_name)}</h2><p class="muted">${esc(active.learner_name)} · ${esc(active.classroom_name)}</p></div></div><div class="chat" id="messageThread" aria-live="polite">${conversation||'<div class="empty">No messages yet.</div>'}</div><div class="field"><label for="messageInput">Message</label><textarea id="messageInput" class="textarea" maxlength="4000" placeholder="Write a class message..."></textarea><small class="muted">Visible only to the verified teacher and guardian participants for this learner.</small></div><div class="actions"><button class="primary" data-action="send-message">Send message</button></div>`:'<div class="empty">Choose a conversation or open an eligible classroom contact.</div>';
  return `<div class="grid two"><div><div class="card"><div class="eyebrow">Existing conversations</div><h2>Messages</h2>${threadRows}</div><div class="card" style="margin-top:14px"><div class="eyebrow">Eligible classroom contacts</div><h2>Start or reopen</h2>${contactRows}</div></div><div class="card">${activePane}<div class="notice" style="margin-top:14px">Private teacher and guardian phone numbers are never exposed. Authorized communication stays inside LittleMinds Connect.</div></div></div>`;
}
async function submitPilotFeedback(form,button){
  if(state.mode!=='live'||!state.session||!state.supabase)return toast('Sign in before sending pilot feedback');
  if(button?.disabled)return;
  const body=form.querySelector('#pilotFeedbackBody')?.value.trim()||'';
  const surface=form.querySelector('#pilotFeedbackSurface')?.value||'other';
  const category=form.querySelector('#pilotFeedbackCategory')?.value||'other';
  const severity=form.querySelector('#pilotFeedbackSeverity')?.value||'observation';
  if(body.length<3)return toast('Please add a little more detail');
  if(body.length>2000)return toast('Pilot feedback is limited to 2000 characters');
  const stageCode=state.learner?.stage_code||currentStage()?.code||null;
  if(button){button.disabled=true;button.textContent='Sending…'}
  try{
    const {error}=await state.supabase.rpc('submit_pilot_feedback',{
      p_stage_code:stageCode,
      p_surface:surface,
      p_category:category,
      p_severity:severity,
      p_body:body
    });
    if(error)throw error;
    form.reset();
    toast('Thank you. Pilot feedback recorded.');
  }catch(error){
    console.error('Pilot feedback failed',error);
    toast('Feedback could not be recorded just now.');
  }finally{
    if(button?.isConnected){button.disabled=false;button.textContent='Send pilot feedback'}
  }
}

function settings(){
  const accessCard=cfg.pilotMode
    ? `<div class="card"><div class="eyebrow">Controlled school pilot</div><h2>Live-test access is open</h2><p><b>Payment checkout is disabled during public testing.</b> Learners, families and schools can test the learning, mastery, Milo and Connect workflows without entering payment details.</p><p>Week 1 remains free permanently. The normal no-card trial, family/school entitlement and sponsored-access model remains the production design and will be re-gated before public commercial launch.</p><div class="notice ok">Pilot mode removes payment as a testing blocker; it does not weaken authentication, classroom authorization, child safety, teacher approval or assessment restrictions.</div></div>`
    : `<div class="card"><h2>Access model</h2><p><b>Week 1 remains free.</b> Premium weeks can use a no-card trial, paid family/school entitlement or scholarship/sponsored access.</p><p>Payments are delegated to payment providers; LMU does not store card details.</p><div class="notice">Pricing is centralised and configurable rather than hard-coded into lesson logic.</div></div>`;
  const feedbackCard=cfg.pilotMode
    ? `<div class="card"><div class="eyebrow">Pilot feedback</div><h2>Tell us what happened</h2><p class="muted">Report a bug, learning issue or usability problem. Do not include passwords, phone numbers, private learner conversations or unnecessary personal information.</p><form id="pilotFeedbackForm"><div class="grid two"><div class="field"><label for="pilotFeedbackSurface">Area</label><select class="select" id="pilotFeedbackSurface"><option value="learning">Learning</option><option value="milo">Milo</option><option value="connect">Connect</option><option value="classroom">Classroom</option><option value="reports">Reports</option><option value="accessibility">Accessibility</option><option value="android">Android</option><option value="other">Other</option></select></div><div class="field"><label for="pilotFeedbackCategory">Type</label><select class="select" id="pilotFeedbackCategory"><option value="bug">Bug</option><option value="usability">Usability</option><option value="learning">Learning</option><option value="safety">Safety</option><option value="accessibility">Accessibility</option><option value="performance">Performance</option><option value="other">Other</option></select></div></div><div class="field"><label for="pilotFeedbackSeverity">Impact</label><select class="select" id="pilotFeedbackSeverity"><option value="observation">Observation</option><option value="minor">Minor problem</option><option value="blocking">Blocked my test</option></select></div><div class="field"><label for="pilotFeedbackBody">What happened?</label><textarea class="textarea" id="pilotFeedbackBody" maxlength="2000" required placeholder="What were you trying to do, and what happened instead?"></textarea></div><div class="actions"><button class="primary" type="submit" id="pilotFeedbackSubmit">Send pilot feedback</button></div></form></div>`
    : '';
  return `<div class="grid two"><div class="card"><h2>Language & accessibility</h2><div class="field"><label for="languagePicker">Interface language</label><select id="languagePicker" class="select"><option value="en">English</option><option value="af">Afrikaans</option><option value="zu">isiZulu</option><option value="xh">isiXhosa</option><option value="st">Sesotho</option><option value="nso">Sepedi</option><option value="tn">Setswana</option><option value="ss">siSwati</option><option value="ve">Tshivenda</option><option value="ts">itsonga</option><option value="nr">isiNdebele</option><option value="sasL">South African Sign Language pack</option></select></div><p class="muted">Content packs can add text, audio, captions and sign-language media without changing mastery logic.</p></div>${accessCard}${feedbackCard}</div>`;
}
function main(){const map={home,learning,milo,mastery,classroom,reports,messages,settings};return map[state.view]?.()||home()}
const roleRefreshViews=new Set(['learning','mastery','classroom','reports','messages']);
function render(){document.getElementById('app').innerHTML=`<div class="app">${header()}<div class="layout">${sidebar()}<main class="content">${main()}<div class="footer">LittleMindsUniverse · safe, teacher-led learning · country curriculum first · platform achievements are not accredited qualifications unless explicitly stated.</div></main></div></div>`;wire();const chat=$('#chatBox');if(chat)chat.scrollTop=chat.scrollHeight}
function wire(){$('#pilotFeedbackForm')?.addEventListener('submit',event=>{event.preventDefault();submitPilotFeedback(event.currentTarget,$('#pilotFeedbackSubmit'))});document.querySelectorAll('[data-view]').forEach(b=>b.onclick=async()=>{const view=b.dataset.view;if(view==='milo'&&state.view!=='milo'){state.miloLearningItemId=null;state.miloSessionId=null;state.earlyActivityId=null;}state.view=view;render();if(state.mode==='live'&&roleRefreshViews.has(view)){await loadRoleData();if(state.view===view)render()}document.querySelector(`[data-view="${view}"]`)?.focus()});document.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>{const stage=b.dataset.stage;state.stage=stage;state.miloSessionId=null;state.earlyActivityId=null;if(state.mode==='demo')state.learner.stage_code=stages[state.stage].code;render();document.querySelector(`[data-stage="${stage}"]`)?.focus()});document.querySelectorAll('[data-stage-info]').forEach(b=>b.onclick=()=>{const stage=b.dataset.stageInfo;const label=stages[stage]?.name||'That stage';toast(label+' is available through a learner profile assigned to that age band. Your live learner stage cannot be changed from this account.')});$('#rolePicker')?.addEventListener('change',e=>{state.role=e.target.value;state.chat=[];state.miloLearningItemId=null;demoReset();render();$('#rolePicker')?.focus()});$('#parentLearnerPicker')?.addEventListener('change',e=>selectParentLearner(e.target.value));$('[data-action="add-managed-learner"]')?.addEventListener('click',openManagedLearnerDialog);$('[data-action="edit-learner-grade"]')?.addEventListener('click',openLearnerGradeDialog);$('[data-action="auth"]')?.addEventListener('click',openAuth);$('[data-action="milo-send"]')?.addEventListener('click',sendMilo);document.querySelectorAll('[data-milo-command]').forEach(b=>b.addEventListener('click',()=>{const input=$('#miloInput');if(!input)return;input.value=b.dataset.miloCommand||'';input.focus()}));document.querySelectorAll('[data-milo-studio]').forEach(b=>b.addEventListener('click',()=>startMiloStudio(b.dataset.miloStudio)));$('[data-action="milo-continue-curriculum"]')?.addEventListener('click',continueCurriculumWithMilo);document.querySelectorAll('[data-tutor-skill]').forEach(b=>b.addEventListener('click',()=>startTutorSkill(b.dataset.tutorSkill)));$('#miloTutorSearch')?.addEventListener('input',e=>{state.tutorSearch=e.target.value});$('#miloTutorSearch')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();state.tutorSearch=e.target.value;render();setTimeout(()=>$('#miloTutorSearch')?.focus(),0)}});$('#miloFirstAttempt')?.addEventListener('input',e=>{state.miloFirstAttempt=e.target.value.slice(0,6000)});$('[data-action="milo-read-reply"]')?.addEventListener('click',speakMiloReply);$('[data-action="voice-record"]')?.addEventListener('click',toggleVoiceCapture);$('[data-action="voice-attach"]')?.addEventListener('click',attachVoiceEvidence);$('[data-action="milo-finish"]')?.addEventListener('click',finishMiloSession);document.querySelectorAll('[data-early-activity]').forEach(b=>b.onclick=()=>startEarlyActivity(b.dataset.earlyActivity));document.querySelectorAll('[data-early-speak]').forEach(b=>b.onclick=()=>speakEarly(b.dataset.earlySpeak));$('#miloHelp')?.addEventListener('change',e=>{const level=Number(e.target.value);if(Number.isInteger(level)&&level>=0&&level<=5)state.miloHelpLevel=level});$('[data-action="create-lesson"]')?.addEventListener('click',createLesson);if(state.role==='teacher'){const saveTeacherDraft=()=>{state.teacherDraft={classroomId:$('#lessonClassroom')?.value||'',skillId:$('#lessonSkill')?.value||'',title:$('#lessonTitle')?.value||'',subject:$('#lessonSubject')?.value||'',instructions:$('#lessonInstructions')?.value||'',help:Number($('#lessonHelp')?.value??2),grade:$('#lessonGrade')?.value||'',topicId:$('#lessonTopic')?.value||''};persistTeacherDraft()};['lessonClassroom','lessonSkill','lessonGrade','lessonTopic','lessonTitle','lessonSubject','lessonInstructions','lessonHelp'].forEach(id=>{const el=$('#'+id);if(el){el.addEventListener('input',saveTeacherDraft);el.addEventListener('change',saveTeacherDraft)}});const classroomPicker=$('#lessonClassroom');if(classroomPicker){classroomPicker.addEventListener('change',async()=>{state.teacherDraft.skillId='';persistTeacherDraft();await loadTeacherSkills(classroomPicker.value);render()})}$('#lessonGrade')?.addEventListener('change',async e=>{state.teacherDraft.grade=e.target.value||'';state.teacherDraft.topicId='';await loadTeacherTopics(e.target.value);render()});$('#lessonTopic')?.addEventListener('change',e=>{state.teacherDraft.topicId=e.target.value||'';const topic=state.teacherTopics.find(t=>String(t.topic_id)===String(e.target.value));if(topic&&$('#lessonSubject'))$('#lessonSubject').value=topic.subject_code;persistTeacherDraft()});}$('[data-action="refresh-teacher-intelligence"]')?.addEventListener('click',refreshTeacherIntelligence);document.querySelectorAll('[data-pilot-signal-review]').forEach(b=>b.onclick=()=>recordPilotSignalReview(b.dataset.pilotSignalReview,b.dataset.usefulness,b.dataset.falsePositive==='true'));document.querySelectorAll('[data-teacher-signal-propose]').forEach(b=>b.onclick=()=>proposeTeacherSignal(b.dataset.teacherSignalPropose));document.querySelectorAll('[data-teacher-rec-decision]').forEach(b=>b.onclick=()=>openTeacherDecisionDialog(b.dataset.teacherRecDecision,b.dataset.decision));document.querySelectorAll('[data-teacher-rec-members]').forEach(b=>b.onclick=()=>openTeacherMemberEditor(b.dataset.teacherRecMembers,b.dataset.classroomId));$('[data-action="create-class"]')?.addEventListener('click',createClass);$('[data-action="join-classroom"]')?.addEventListener('click',joinClassroom);$('[data-action="send-message"]')?.addEventListener('click',sendMessage);document.querySelectorAll('[data-message-thread]').forEach(b=>b.onclick=()=>openMessageThread(b.dataset.messageThread));document.querySelectorAll('[data-start-message-contact]').forEach(b=>b.onclick=()=>startMessageContact(b.dataset.classroomId,b.dataset.learnerId,b.dataset.guardianId||null,b));document.querySelectorAll('[data-manage-class]').forEach(b=>b.onclick=()=>manageClassroom(b.dataset.manageClass));document.querySelectorAll('[data-start-task]').forEach(b=>b.onclick=()=>openTask(b.dataset.startTask));document.querySelectorAll('[data-approve-rec]').forEach(b=>b.onclick=()=>approveRecommendation(b.dataset.approveRec));document.querySelectorAll('[data-publish-item]').forEach(b=>b.onclick=()=>openPublishItem(b.dataset.publishItem));document.querySelectorAll('[data-review-submission]').forEach(b=>b.onclick=()=>openSubmissionReview(b.dataset.reviewSubmission));const languagePicker=$('#languagePicker');if(languagePicker){languagePicker.value=state.language;languagePicker.addEventListener('change',e=>{state.language=e.target.value;toast(state.mode==='live'?'Language changed for this session':'Demo language changed')})}}
function openAuth(){
  const d=$('#authDialog');
  if(state.session){
    d.innerHTML=`<div class="modal-inner"><h2>${esc(state.profile?.display_name||'Account')}</h2><p>${esc(state.profile?.role||'user')} · ${esc(state.profile?.country_code||'')}</p><div class="actions"><button class="ghost" id="accountClose">Close</button><button class="danger" id="signOutBtn">Sign out</button></div></div>`;
    d.showModal();
    $('#accountClose').onclick=()=>d.close();
    $('#signOutBtn').onclick=async()=>{const b=$('#signOutBtn');b.disabled=true;b.textContent='Signing out…';await state.supabase.auth.signOut();d.close();toast('Signed out')};
    return;
  }
  d.innerHTML=`<form class="modal-inner" id="authForm"><div class="eyebrow">Secure account</div><h2>Sign in to LittleMindsUniverse</h2><div class="field"><label for="authEmail">Email</label><input class="input" id="authEmail" type="email" required autocomplete="email"></div><div class="field"><label for="authPassword">Password</label><input class="input" id="authPassword" type="password" required minlength="6" autocomplete="current-password"><div class="actions"><button type="button" class="ghost" id="togglePasswordBtn" aria-pressed="false">Show password</button></div></div><div class="field"><label for="authLoginRole">Sign in as</label><select id="authLoginRole" class="select"><option value="parent">Parent / guardian</option><option value="teacher">Teacher / tutor</option><option value="learner">Learner</option><option value="admin">Administrator</option></select><small class="muted">This selector does not grant a role. Your verified server-side account profile decides access after sign-in.</small></div><div class="field"><label for="authDisplayName">Display name (for new parent accounts)</label><input class="input" id="authDisplayName" maxlength="80" autocomplete="name"></div><div class="field"><label for="authAccountType">New account type</label><select id="authAccountType" class="select"><option value="parent">Parent / guardian</option><option value="teacher">Teacher / tutor</option><option value="learner">Learner</option></select></div><div class="actions"><button type="button" class="ghost" id="forgotPasswordBtn">Forgot password</button><button type="button" class="ghost" id="signUpBtn">Create account</button><button class="primary" id="signInBtn">Sign in</button></div><div class="notice warn" id="authError" role="alert" aria-live="polite" hidden></div><p class="muted">New self-service accounts are parent/guardian accounts. Teacher/tutor roles require trusted verification; learner profiles are created or linked by a parent/guardian.</p></form>`;
  d.showModal();
  $('#togglePasswordBtn').onclick=()=>{const input=$('#authPassword');const button=$('#togglePasswordBtn');const showing=input.type==='text';input.type=showing?'password':'text';button.textContent=showing?'Show password':'Hide password';button.setAttribute('aria-pressed',String(!showing));input.focus()};
  $('#authForm').onsubmit=async e=>{e.preventDefault();const button=$('#signInBtn'),errorBox=$('#authError');if(button.disabled)return;if(errorBox){errorBox.hidden=true;errorBox.textContent=''}button.disabled=true;button.textContent='Signing in…';try{const {error}=await state.supabase.auth.signInWithPassword({email:$('#authEmail').value,password:$('#authPassword').value});if(error){const message=error.code==='email_provider_disabled'?'Email/password sign-in is currently disabled by the authentication service. Please try again after it is re-enabled.':(error.message||'Sign-in failed. Please check your details and try again.');if(errorBox){errorBox.textContent=message;errorBox.hidden=false;errorBox.scrollIntoView({block:'nearest'})}else toast(message)}else d.close()}catch(error){console.error('Sign in failed',error);const message='Sign-in could not reach the authentication service. Check your connection and try again.';if(errorBox){errorBox.textContent=message;errorBox.hidden=false}else toast(message)}finally{if(button?.isConnected){button.disabled=false;button.textContent='Sign in'}}};
  $('#signUpBtn').onclick=async()=>{const type=$('#authAccountType')?.value||'parent';if(type==='teacher')return toast('Teacher or tutor registration requires verification. No account was created.');if(type==='learner')return toast('A parent or guardian creates and manages the learner profile. No account was created.');const email=$('#authEmail').value.trim();const password=$('#authPassword').value;const displayName=$('#authDisplayName').value.trim();if(!email||!password)return toast('Enter an email and password first');if(password.length<8)return toast('Use at least 8 characters for a new password');if(!displayName)return toast('Add your display name for the parent account');const button=$('#signUpBtn');if(button.disabled)return;button.disabled=true;button.textContent='Creating…';try{const {error}=await state.supabase.auth.signUp({email,password,options:{data:{display_name:displayName,preferred_language:state.language}}});toast(error?error.message:'Check your email to complete parent/guardian sign-up')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Create account'}}};
  $('#forgotPasswordBtn').onclick=async()=>{const email=$('#authEmail').value.trim();if(!email)return toast('Enter your email first');const button=$('#forgotPasswordBtn');if(button.disabled)return;button.disabled=true;button.textContent='Sending…';try{const redirectTo=window.location.origin+'/?recovery=1';const {error}=await state.supabase.auth.resetPasswordForEmail(email,{redirectTo});toast(error?error.message:'If the account exists, check your email for a password-reset link')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Forgot password'}}};
}
function openPasswordRecovery(){const d=$('#authDialog');d.innerHTML=`<form class="modal-inner" id="recoveryForm"><div class="eyebrow">Password recovery</div><h2>Choose a new password</h2><div class="field"><label for="newPassword">New password</label><input class="input" id="newPassword" type="password" required minlength="8" autocomplete="new-password"></div><div class="field"><label for="confirmPassword">Confirm password</label><input class="input" id="confirmPassword" type="password" required minlength="8" autocomplete="new-password"></div><div class="actions"><button type="button" class="ghost" id="toggleRecoveryPasswordBtn" aria-pressed="false">Show passwords</button><button class="primary" id="savePasswordBtn">Save new password</button></div></form>`;if(!d.open)d.showModal();$('#toggleRecoveryPasswordBtn').onclick=()=>{const a=$('#newPassword'),b=$('#confirmPassword'),button=$('#toggleRecoveryPasswordBtn');const showing=a.type==='text';a.type=b.type=showing?'password':'text';button.textContent=showing?'Show passwords':'Hide passwords';button.setAttribute('aria-pressed',String(!showing));a.focus()};$('#recoveryForm').onsubmit=async e=>{e.preventDefault();const password=$('#newPassword').value;const confirmation=$('#confirmPassword').value;if(password!==confirmation)return toast('Passwords do not match');const button=$('#savePasswordBtn');button.disabled=true;button.textContent='Saving…';try{const {error}=await state.supabase.auth.updateUser({password});if(error)return toast(error.message);history.replaceState({},'',location.pathname);d.close();toast('Password updated')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Save new password'}}}}
async function selectParentLearner(id){if(state.role!=='parent')return;const learner=state.learners.find(l=>String(l.id)===String(id));if(!learner)return toast('That learner is no longer available');state.selectedLearnerId=learner.id;state.learner=learner;state.stage=stageKey(learner.stage_code);state.tasks=[];state.mastery=[];state.reports=[];await loadRoleData();render();$('#parentLearnerPicker')?.focus()}
function openManagedLearnerDialog(){if(state.mode!=='live'||state.role!=='parent'||!state.supabase)return toast('Sign in with a parent or guardian account first');const d=$('#authDialog');d.innerHTML=`<form class="modal-inner" id="managedLearnerForm"><div class="eyebrow">Family onboarding</div><h2>Add a learner</h2><p class="muted">Store only the information you choose to enter for this learner.</p><div class="field"><label for="managedLearnerName">Learner display name</label><input id="managedLearnerName" class="input" maxlength="80" required autocomplete="off"></div><div class="field"><label for="managedLearnerStage">Learning stage</label><select id="managedLearnerStage" class="select"><option value="EE24">Early Explorers · 2–4</option><option value="F57">Foundation · 5–7</option><option value="DB810">Discovery Builders · 8–10</option><option value="CA1113">Creator Academy · 11–13</option><option value="PA1415">Pathfinder Academy · 14–15</option><option value="EDGE1618">LittleMinds Edge · 16–18</option></select></div><div class="field"><label for="managedLearnerGrade">School grade (optional)</label><select id="managedLearnerGrade" class="select"><option value="">Not recorded</option><option value="R">Grade R</option>${Array.from({length:12},(_,i)=>`<option value="${i+1}">Grade ${i+1}</option>`).join('')}</select><small class="muted">Choose the learner's current school grade if known. This is separate from their LittleMinds learning stage.</small></div><div class="field"><label for="managedLearnerCurriculum">Curriculum</label><select id="managedLearnerCurriculum" class="select"><option value="CAPS">CAPS</option><option value="CAMBRIDGE">Cambridge</option><option value="GLOBAL">Global</option><option value="LITTLEMinds">LittleMinds</option></select></div><div class="field"><label for="managedLearnerCountry">Country code</label><input id="managedLearnerCountry" class="input" maxlength="2" value="${esc(cfg.defaultCountry||'ZA')}" required autocapitalize="characters"></div><div class="actions"><button type="button" class="ghost" id="managedLearnerCancel">Cancel</button><button class="primary" id="managedLearnerSave">Add learner</button></div></form>`;d.showModal();$('#managedLearnerCancel').onclick=()=>d.close();$('#managedLearnerForm').onsubmit=async e=>{e.preventDefault();const button=$('#managedLearnerSave');if(button.disabled)return;const name=$('#managedLearnerName').value.trim();const stage=$('#managedLearnerStage').value;const grade=$('#managedLearnerGrade').value||null;const curriculum=$('#managedLearnerCurriculum').value;const country=$('#managedLearnerCountry').value.trim().toUpperCase();if(!/^[A-Z]{2}$/.test(country))return toast('Use a two-letter country code');button.disabled=true;button.textContent='Adding…';try{const {data,error}=await state.supabase.rpc('create_managed_learner',{p_display_name:name,p_stage_code:stage,p_curriculum_code:curriculum,p_country_code:country,p_grade_level:grade});if(error){console.error('Managed learner creation failed',error);return toast('Learner profile could not be created. Please try again.')}state.selectedLearnerId=Array.isArray(data)?data[0]:data;d.close();await loadLive();render();toast('Learner added to your family account')}catch(error){console.error('Managed learner creation failed',error);toast('Learner profile could not be created. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Add learner'}}}}
function openLearnerGradeDialog(){
  if(state.mode!=='live'||state.role!=='parent'||!state.supabase||!state.learner?.id)return toast('A live parent account and selected learner are required');
  const d=$('#authDialog');
  const current=state.learner.grade_level||'';
  d.innerHTML=`<form class="modal-inner" id="learnerGradeForm"><div class="eyebrow">Learner profile</div><h2>Update school grade</h2><p class="muted">This updates the learner's trusted school grade. It does not change their LittleMinds developmental stage.</p><div class="field"><label for="learnerGradeValue">Current school grade</label><select id="learnerGradeValue" class="select"><option value="">Not recorded</option><option value="R" ${current==='R'?'selected':''}>Grade R</option>${Array.from({length:12},(_,i)=>{const v=String(i+1);return `<option value="${v}" ${current===v?'selected':''}>Grade ${v}</option>`}).join('')}</select></div><p class="muted">Only the verified primary guardian can make this change. Grade-specific assigned work may need to be completed or updated by the teacher first.</p><div class="actions"><button type="button" class="ghost" id="learnerGradeCancel">Cancel</button><button class="primary" id="learnerGradeSave">Save grade</button></div></form>`;
  d.showModal();
  $('#learnerGradeCancel').onclick=()=>d.close();
  $('#learnerGradeForm').onsubmit=async e=>{
    e.preventDefault();
    const button=$('#learnerGradeSave');
    if(button.disabled)return;
    button.disabled=true;button.textContent='Saving…';
    try{
      const grade=$('#learnerGradeValue').value||null;
      const {data,error}=await state.supabase.rpc('set_guardian_learner_grade',{p_learner_id:state.learner.id,p_grade_level:grade});
      if(error)throw error;
      if(data!==true && !(Array.isArray(data)&&data[0]===true))throw new Error('Grade update was not confirmed');
      d.close();await loadLive();render();toast('Learner school grade updated');
    }catch(error){
      console.error('Learner grade update failed',error);
      toast(error?.message?.includes('Complete or have the teacher')?'Complete or ask the teacher to update grade-specific assigned work first.':'School grade could not be updated. Check primary-guardian access and try again.');
    }finally{
      if(button?.isConnected){button.disabled=false;button.textContent='Save grade'}
    }
  };
}
async function joinClassroom(){if(state.mode!=='live'||state.role!=='parent'||!state.supabase||!state.learner?.id)return toast('A verified parent and learner account is required');const input=$('#classJoinCode');const button=$('[data-action="join-classroom"]');const code=(input?.value||'').trim().toUpperCase();if(!/^LMU-[A-Z0-9]{6}$/.test(code))return toast('Enter a valid LMU classroom code');if(button){button.disabled=true;button.textContent='Joining…'}try{const {data,error}=await state.supabase.rpc('join_classroom_by_code',{p_code:code,p_learner_id:state.learner.id});if(error){console.error('Join classroom failed',error);return toast('The classroom could not be joined. Check the code and try again.')}const joined=Array.isArray(data)?data[0]:data;if(input)input.value='';toast(joined?.classroom_name?`Joined ${joined.classroom_name}`:'Classroom joined');await loadLive();render()}catch(e){console.error('Join classroom failed',e);toast('The classroom could not be joined. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Join classroom'}}}
function newClassroomCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);return 'LMU-'+Array.from(bytes,b=>alphabet[b%alphabet.length]).join('')}
async function generateClassroomCode(classroomId){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!state.profile?.id)return toast('A live teacher account is required');const button=$('#classGenerateCode');if(button){button.disabled=true;button.textContent='Generating…'}try{for(let attempt=0;attempt<5;attempt++){const code=newClassroomCode();const {error}=await state.supabase.from('classroom_codes').insert({classroom_id:classroomId,code,created_by:state.profile.id,active:true});if(!error){toast('Join code generated');return manageClassroom(classroomId)}if(error.code!=='23505'){console.error('Generate classroom code failed',error);return toast('Join code could not be generated. Please try again.')}}console.error('Generate classroom code failed after collision retries');toast('Join code could not be generated. Please try again.')}catch(e){console.error('Generate classroom code failed',e);toast('Join code could not be generated. Please try again.')}finally{if(button){button.disabled=false;button.textContent='Generate join code'}}}
async function revokeClassroomCode(classroomId,codeId){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!state.profile?.id)return toast('A live teacher account is required');if(!confirm('Revoke this join code? Existing learners will remain in the classroom, but this code can no longer be used.'))return;const button=$('#classRevokeCode');if(button){button.disabled=true;button.textContent='Revoking…'}try{const {error}=await state.supabase.from('classroom_codes').update({active:false}).eq('id',codeId).eq('classroom_id',classroomId);if(error){console.error('Revoke classroom code failed',error);return toast('Join code could not be revoked. Please try again.')}toast('Join code revoked');return manageClassroom(classroomId)}catch(e){console.error('Revoke classroom code failed',e);toast('Join code could not be revoked. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Revoke code'}}}
async function removeClassroomLearner(classroomId,learnerId,learnerName){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!state.profile?.id)return toast('A live teacher account is required');if(!confirm(`Remove ${learnerName||'this learner'} from this classroom? Their previous classroom membership record will be preserved.`))return;const button=document.querySelector(`[data-remove-learner="${learnerId}"]`);if(button){button.disabled=true;button.textContent='Removing…'}try{const {error}=await state.supabase.from('classroom_members').update({status:'removed'}).eq('classroom_id',classroomId).eq('learner_id',learnerId).eq('status','active');if(error){console.error('Remove classroom learner failed',error);return toast('Learner could not be removed. Please try again.')}toast('Learner removed from classroom');return manageClassroom(classroomId)}catch(e){console.error('Remove classroom learner failed',e);toast('Learner could not be removed. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Remove'}}}
async function manageClassroom(id){const c=state.classrooms.find(x=>String(x.id)===String(id));if(!c)return toast('Classroom could not be found');const d=$('#authDialog');d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher classroom</div><h2>${esc(c.name)}</h2><p>${esc(c.curriculum_code||'CAPS')} · ${esc(c.age_band||'mixed ages')}</p><div class="notice">Loading classroom members and join code…</div></div>`;d.showModal();if(state.mode!=='live'||!state.supabase){d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher classroom</div><h2>${esc(c.name)}</h2><p>Classroom management uses the live teacher account.</p><div class="actions"><button class="ghost" id="classClose">Close</button></div></div>`;$('#classClose').onclick=()=>d.close();return}try{const [{data:members,error:mErr},{data:codes,error:cErr}]=await Promise.all([state.supabase.from('classroom_members').select('learner_id,status,joined_at').eq('classroom_id',c.id).eq('status','active').order('joined_at',{ascending:true}),state.supabase.from('classroom_codes').select('id,code,active,maximum_uses,current_uses,expires_at,created_at').eq('classroom_id',c.id).eq('active',true).order('created_at',{ascending:false}).limit(1)]);if(mErr||cErr){console.error('Classroom management load failed',mErr||cErr);throw new Error('classroom-load-failed')}const learnerIds=(members||[]).map(m=>m.learner_id).filter(Boolean);let learnerMap=new Map();if(learnerIds.length){const {data:learnerRows,error:lErr}=await state.supabase.from('learners').select('id,display_name,stage_code').in('id',learnerIds);if(lErr){console.error('Classroom learner details failed',lErr);throw new Error('classroom-learners-failed')}learnerMap=new Map((learnerRows||[]).map(l=>[l.id,l]))}const code=codes?.[0];const memberHtml=members?.length?members.map(m=>{const l=learnerMap.get(m.learner_id);return `<div class="task"><div><b>${esc(l?.display_name||'Learner')}</b><p>${esc(l?.stage_code||'Stage not set')} · ${l?.grade_level?'Grade '+esc(l.grade_level):'School grade not recorded'}</p><span class="tag">Active</span></div><button class="ghost" data-remove-learner="${esc(m.learner_id)}" data-remove-name="${esc(l?.display_name||'Learner')}">Remove</button></div>`}).join(''):'<div class="empty">No active learners in this classroom yet.</div>';const codeHtml=code?`<div class="notice ok"><b>Join code: ${esc(code.code)}</b><br><span>${code.maximum_uses==null?'No use limit':`${Number(code.current_uses||0)} of ${Number(code.maximum_uses)} uses`} · ${code.expires_at?`expires ${esc(new Date(code.expires_at).toLocaleDateString())}`:'no expiry set'}</span></div><div class="actions"><button class="ghost" id="classRevokeCode">Revoke code</button></div>`:`<div class="notice">No active join code for this classroom.</div><div class="actions"><button class="primary" id="classGenerateCode">Generate join code</button></div>`;d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher classroom</div><h2>${esc(c.name)}</h2><p>${esc(c.curriculum_code||'CAPS')} · ${esc(c.age_band||'mixed ages')} · ${members?.length||0} active learner${members?.length===1?'':'s'}</p><h3>Join / invite code</h3>${codeHtml}<h3>Learners</h3>${memberHtml}<div class="actions"><button class="ghost" id="classClose">Close</button></div></div>`;$('#classClose').onclick=()=>d.close();const generateButton=$('#classGenerateCode');if(generateButton)generateButton.onclick=()=>generateClassroomCode(c.id);const revokeButton=$('#classRevokeCode');if(revokeButton&&code)revokeButton.onclick=()=>revokeClassroomCode(c.id,code.id);document.querySelectorAll('[data-remove-learner]').forEach(b=>b.onclick=()=>removeClassroomLearner(c.id,b.dataset.removeLearner,b.dataset.removeName))}catch(e){console.error('Classroom management failed',e);d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher classroom</div><h2>${esc(c.name)}</h2><div class="notice">Classroom details could not be loaded just now. Please try again.</div><div class="actions"><button class="ghost" id="classClose">Close</button></div></div>`;$('#classClose').onclick=()=>d.close()}}
async function openTask(id){const t=state.tasks.find(x=>String(x.id)===String(id));if(!t)return;if(['submitted','reviewed'].includes(t.recipient_status))return toast(t.recipient_status==='reviewed'?'This work has been reviewed by your teacher.':'This evidence is already submitted for review.');if(state.mode==='live'&&state.learner?.id&&state.supabase){const {error:startError}=await state.supabase.from('learning_item_recipients').update({status:'started'}).eq('learning_item_id',t.id).eq('learner_id',state.learner.id).eq('status','assigned');if(startError)console.warn('Recipient start status update failed',startError);else if(t.recipient_status==='assigned'||!t.recipient_status)t.recipient_status='started'}const d=$('#authDialog');d.innerHTML=`<div class="modal-inner lmu-workspace"><span class="tag">${esc(t.subject||'Learning')}</span><h2>${esc(t.title)}</h2><p>${esc(t.instructions)}</p><div class="field"><label for="evidenceText">Your written attempt / explanation</label><textarea id="evidenceText" class="textarea" placeholder="Show your thinking, explanation, code, reflection, or describe what you drew."></textarea></div><div class="lmu-whiteboard-shell"><div class="split"><div><div class="eyebrow">Learner whiteboard</div><h3>Show your working</h3></div><span class="tag" id="wbStatus">Ready</span></div><div class="lmu-whiteboard-tools" role="toolbar" aria-label="Whiteboard tools"><button type="button" class="ghost wb-tool active" id="wbPen">Pen</button><button type="button" class="ghost wb-tool" id="wbEraser">Eraser</button><label class="wb-control">Colour <input id="wbColour" type="color" value="#172033" aria-label="Pen colour"></label><label class="wb-control">Size <input id="wbSize" type="range" min="2" max="18" value="4" aria-label="Pen thickness"></label><button type="button" class="ghost" id="wbUndo">Undo</button><button type="button" class="ghost" id="wbClear">Clear</button></div><div class="lmu-canvas-wrap"><canvas id="learnerWhiteboard" class="lmu-whiteboard" aria-label="Learner drawing whiteboard"></canvas></div><div class="split wb-meta"><small class="muted">Finger, stylus or mouse · automatically saved on this device</small><small class="muted" id="wbActivityCount">0 actions</small></div><details class="wb-history"><summary>Activity history</summary><div id="wbActivityLog" class="wb-log"><div class="empty">No whiteboard actions yet.</div></div></details></div><div class="actions"><button class="ghost" id="taskHint">Ask Milo for a hint</button><button class="ghost" id="taskVoice">Voice coach</button><button class="ghost" id="taskCode">Coding Studio</button><button class="primary" id="taskSubmit">Submit evidence</button></div></div>`;d.showModal();const board=initLearnerWhiteboard(t,d);$('#taskHint').onclick=()=>{const attempt=$('#evidenceText')?.value||'';d.close();state.miloLearningItemId=t.id;state.miloStudioId='brilliant-milo';state.miloSessionId=null;state.miloFirstAttempt=attempt.trim().slice(0,6000);state.view='milo';state.chat.push({who:'user',text:`I am working on ${t.title}. My first attempt is: ${attempt||'(not written yet)'}`});render()};$('#taskVoice').onclick=()=>{const attempt=$('#evidenceText')?.value||'';d.close();state.miloLearningItemId=t.id;state.miloStudioId='voice-language';state.miloSessionId=null;state.miloFirstAttempt=attempt.trim().slice(0,6000);state.chat=[];state.view='milo';render();const input=$('#miloInput');if(input)input.value='Help me explain this learning task aloud in my own words. Listen for clarity and vocabulary, but do not give me the answer.'};$('#taskCode').onclick=()=>{state.miloLearningItemId=t.id;state.miloStudioId='coding-ai';d.close();openCodingStudio()};$('#taskSubmit').onclick=()=>submitEvidence(t,$('#evidenceText').value,d,board)}


function whiteboardStorageKey(t){return `lmu-whiteboard-v1:${state.learner?.id||state.session?.user?.id||'local'}:${t.id}`}

function initLearnerWhiteboard(t,d){const canvas=$('#learnerWhiteboard');if(!canvas)return null;const ctx=canvas.getContext('2d',{alpha:false});const key=whiteboardStorageKey(t);const model={canvas,ctx,key,tool:'pen',colour:'#172033',size:4,drawing:false,moved:false,last:null,history:[],redo:[],activity:[],dirty:false,saveTimer:null};const status=$('#wbStatus');const count=$('#wbActivityCount');const log=$('#wbActivityLog');const pen=$('#wbPen');const eraser=$('#wbEraser');const colour=$('#wbColour');const size=$('#wbSize');const setStatus=text=>{if(status)status.textContent=text};const updateActivity=()=>{if(count)count.textContent=`${model.activity.length} action${model.activity.length===1?'':'s'}`;if(log)log.innerHTML=model.activity.length?model.activity.slice().reverse().map(a=>`<div class="wb-log-row"><b>${esc(a.action)}</b><small>${esc(new Date(a.at).toLocaleTimeString())}</small></div>`).join(''):'<div class="empty">No whiteboard actions yet.</div>'};const record=(action,detail='')=>{model.activity.push({action:detail?`${action}: ${detail}`:action,at:new Date().toISOString()});if(model.activity.length>80)model.activity=model.activity.slice(-80);updateActivity()};const fill=()=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()};const snapshot=()=>canvas.toDataURL('image/png');const pushHistory=()=>{const image=snapshot();if(model.history[model.history.length-1]!==image){model.history.push(image);if(model.history.length>30)model.history.shift()}model.redo=[]};const restoreImage=data=>new Promise(resolve=>{if(!data){fill();resolve();return}const img=new Image();img.onload=()=>{fill();ctx.drawImage(img,0,0,canvas.width,canvas.height);resolve()};img.onerror=()=>{fill();resolve()};img.src=data});const save=()=>{clearTimeout(model.saveTimer);model.saveTimer=setTimeout(()=>{try{localStorage.setItem(key,JSON.stringify({version:1,image:snapshot(),activity:model.activity,updatedAt:new Date().toISOString()}));model.dirty=false;setStatus('Saved')}catch(e){console.warn('Whiteboard local save failed',e);setStatus('Save unavailable')}},180)};const point=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*(canvas.width/r.width),y:(e.clientY-r.top)*(canvas.height/r.height)}};const resize=async()=>{const rect=canvas.getBoundingClientRect();const ratio=Math.max(1,Math.min(2,window.devicePixelRatio||1));const old=canvas.width&&canvas.height?snapshot():null;const w=Math.max(320,Math.round(rect.width*ratio));const h=Math.max(300,Math.round(Math.min(window.innerHeight*.48,520)*ratio));if(canvas.width===w&&canvas.height===h)return;canvas.width=w;canvas.height=h;ctx.lineCap='round';ctx.lineJoin='round';fill();if(old)await restoreImage(old)};const chooseTool=tool=>{model.tool=tool;pen?.classList.toggle('active',tool==='pen');eraser?.classList.toggle('active',tool==='eraser');setStatus(tool==='pen'?'Pen':'Eraser')};const start=e=>{if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();canvas.setPointerCapture?.(e.pointerId);pushHistory();model.drawing=true;model.moved=false;model.last=point(e);ctx.beginPath();ctx.moveTo(model.last.x,model.last.y)};const move=e=>{if(!model.drawing)return;e.preventDefault();const p=point(e);ctx.strokeStyle=model.tool==='eraser'?'#ffffff':model.colour;ctx.lineWidth=model.size*Math.max(1,Math.min(2,window.devicePixelRatio||1));ctx.lineTo(p.x,p.y);ctx.stroke();ctx.beginPath();ctx.moveTo(p.x,p.y);model.last=p;model.moved=true;model.dirty=true;setStatus('Drawing…')};const finish=e=>{if(!model.drawing)return;e?.preventDefault?.();model.drawing=false;ctx.closePath();if(model.moved){record(model.tool==='eraser'?'Erased':'Drew',model.tool==='pen'?`size ${model.size}`:'stroke');save()}else{model.history.pop()}setStatus('Saved locally')};canvas.addEventListener('pointerdown',start);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);canvas.addEventListener('contextmenu',e=>e.preventDefault());pen.onclick=()=>{chooseTool('pen');record('Selected pen')};eraser.onclick=()=>{chooseTool('eraser');record('Selected eraser')};colour.oninput=e=>{model.colour=e.target.value;chooseTool('pen');record('Changed colour',model.colour);save()};size.oninput=e=>{model.size=Number(e.target.value)||4;record('Changed pen size',String(model.size));save()};$('#wbUndo').onclick=async()=>{if(!model.history.length)return toast('Nothing to undo');model.redo.push(snapshot());const previous=model.history.pop();await restoreImage(previous);model.dirty=true;record('Undo');save()};$('#wbClear').onclick=async()=>{if(!confirm('Clear the whiteboard? You can still use Undo immediately afterwards.'))return;pushHistory();fill();model.dirty=true;record('Cleared whiteboard');save()};const load=async()=>{await resize();try{const raw=localStorage.getItem(key);if(raw){const saved=JSON.parse(raw);if(saved?.image)await restoreImage(saved.image);if(Array.isArray(saved?.activity))model.activity=saved.activity.slice(-80);record('Restored draft');setStatus('Draft restored')}else{fill();setStatus('Ready')}}catch(e){console.warn('Whiteboard restore failed',e);fill();setStatus('Ready')}updateActivity()};load();return{hasDrawing:()=>model.activity.some(a=>/Drew|Erased|Cleared|Undo/.test(a.action)),snapshot:()=>snapshot(),toBlob:()=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Whiteboard PNG could not be created')),'image/png')),activity:()=>model.activity.slice(),save:()=>save(),key}}


async function persistWhiteboardEvidence(t,board){if(!board?.hasDrawing?.()||state.mode!=='live'||!state.learner?.id||!state.supabase)return null;const blob=await board.toBlob();if(!blob?.size)throw new Error('Whiteboard PNG is empty');if(blob.size>26214400)throw new Error('Whiteboard PNG exceeds the 25 MB evidence limit');const learnerId=state.learner.id;const safeItem=String(t.id).replace(/[^a-zA-Z0-9_-]/g,'');const stamp=Date.now();const path=`${learnerId}/whiteboard/${safeItem}/${stamp}.png`;const bucket=state.supabase.storage.from('learner-evidence-private');const {error:uploadError}=await bucket.upload(path,blob,{contentType:'image/png',cacheControl:'3600',upsert:false});if(uploadError)throw uploadError;let evidenceId=null;try{const {data,error}=await state.supabase.rpc('create_learner_evidence_item',{p_learning_item_id:t.id,p_learner_id:learnerId,p_evidence_type:'whiteboard',p_storage_path:path,p_mime_type:'image/png',p_file_size_bytes:blob.size,p_duration_seconds:null,p_transcript_text:null});if(error)throw error;evidenceId=data;if(!evidenceId)throw new Error('Whiteboard evidence registration returned no evidence ID');return{evidenceId,path,mimeType:'image/png',size:blob.size,activity:board.activity()}}catch(e){try{await bucket.remove([path])}catch(cleanupError){console.warn('Whiteboard orphan cleanup failed',cleanupError)}throw e}}

async function submitEvidence(t,text,d,board=null){const clean=text.trim();const hasBoard=!!board?.hasDrawing?.();if(!clean&&!hasBoard)return toast('Add your own written attempt or whiteboard work first');const btn=$('#taskSubmit');if(btn?.disabled)return;if(btn){btn.disabled=true;btn.textContent=hasBoard?'Saving whiteboard…':'Submitting…'}let durableBoard=null;try{const responseText=clean||(hasBoard?'Learner submitted whiteboard working.':'');if(state.mode==='live'&&state.learner){if(hasBoard){durableBoard=await persistWhiteboardEvidence(t,board);if(btn?.isConnected)btn.textContent='Submitting evidence…'}const help=Number(t.content_json?.helpLevel??0);const evidenceJson={source:'web',kind:hasBoard?'whiteboard':(t.content_json?.authenticType||'written')};if(durableBoard)evidenceJson.whiteboard={kind:'whiteboard',version:2,evidence_id:durableBoard.evidenceId,storage_path:durableBoard.path,mime_type:durableBoard.mimeType,file_size_bytes:durableBoard.size,activity:durableBoard.activity};const {data:submitResult,error}=await state.supabase.rpc('save_learner_work',{p_learning_item_id:t.id,p_learner_id:state.learner.id,p_response_text:responseText,p_submit:true});if(error){console.error('Atomic learner submission failed after evidence persistence',error);toast(durableBoard?'Your whiteboard was saved safely, but final submission is not complete yet. Please try again.':'Your work could not be submitted just now. Please try again.');return}const finalRow=Array.isArray(submitResult)?submitResult[0]:submitResult;if(!finalRow||finalRow.submission_status!=='submitted'||finalRow.recipient_status!=='submitted'){console.error('Atomic learner submission returned an unexpected workflow state',submitResult);toast('Your evidence was saved, but submission confirmation was incomplete. Please try again.');return}t.recipient_status='submitted'}else{if(state.mastery[0]){state.mastery[0].estimate=Math.min(100,(state.mastery[0].estimate||0)+3);state.mastery[0].evidence_count=(state.mastery[0].evidence_count||0)+1}}if(hasBoard){try{board.save()}catch(e){console.warn('Final whiteboard local save failed',e)}}d.close();toast(hasBoard?'Whiteboard evidence submitted privately for teacher review':'Learning evidence submitted for teacher review');render()}catch(e){console.error('Evidence submission failed',e);toast(hasBoard?'Your whiteboard is still saved on this device. Private upload or submission failed; please try again.':'Your work could not be submitted just now. Please try again.')}finally{if(btn?.isConnected){btn.disabled=false;btn.textContent='Submit evidence'}}}
function miloApiUrl(){
  const configured=String(cfg.apiBase||'').replace(/\/$/,'');
  if(configured)return configured+'/api/milo';
  const origin=String(location.origin||'');
  if(origin==='https://localhost'||origin==='capacitor://localhost'){
    const publicBase=String(cfg.publicAppUrl||'').replace(/\/$/,'');
    if(publicBase)return publicBase+'/api/milo';
  }
  return '/api/milo';
}
async function sendMilo(){
  if(state.miloPending)return;
  const input=$('#miloInput'),message=input?.value.trim();if(!message)return toast('Write a message first');
  const requestedLevel=Number($('#miloHelp')?.value??state.miloHelpLevel??2);
  state.miloHelpLevel=Number.isInteger(requestedLevel)&&requestedLevel>=0&&requestedLevel<=5?requestedLevel:2;
  const learningItemId=state.miloLearningItemId||null,studio=currentMiloStudio(),attemptField=$('#miloFirstAttempt');
  if(attemptField)state.miloFirstAttempt=attemptField.value.trim().slice(0,6000);
  if(state.role==='learner'&&studio?.engine==='reasoning_missions'&&!state.miloFirstAttempt)return toast('Try the mission first, then let Milo coach your reasoning.');
  const recentTurns=state.role==='learner'?state.chat.slice(-8).map(turn=>({role:turn.who==='milo'?'assistant':'user',content:String(turn.text||'').slice(0,1200)})):[];
  state.chat.push({who:'user',text:message});state.miloPending=true;render();
  const token=state.session?.access_token;
  if(state.mode!=='live'||!token){state.chat.push({who:'milo',text:'Sign in to use live Milo. Demo mode does not send your message to the AI provider.'});state.miloPending=false;return render()}
  try{
    const earlyActivity=state.earlyActivityId?window.LMU_EARLY?.byId?.(state.earlyActivityId):null;
    const subject=state.miloTutorSubject||studio?.subject||earlyActivity?.subject||'current learning';
    const intent=[earlyActivity?.intent,studio?.intent,state.miloTutorSkillName].filter(Boolean).join(' ').slice(0,300);
    const sessionMode=studio?.engine==='coding_ai'?'project':earlyActivity||studio?.engine==='adaptive_practice'||studio?.engine==='reasoning_missions'||studio?.engine==='voice_language'?'practice':'learn';
    const res=await fetch(miloApiUrl(),{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({
      message:message,age:learnerAge(),helpLevel:state.miloHelpLevel,learningItemId:learningItemId,sessionId:state.miloSessionId,
      context:{curriculum:state.learner?.curriculum_code||cfg.defaultCurriculum,subject:subject,intent:intent,sessionMode:sessionMode,engine:studio?.engine||null,skillId:state.miloTutorSkillId||null,firstAttemptMade:!!state.miloFirstAttempt,firstAttemptChars:state.miloFirstAttempt.length,recentTurns:recentTurns}
    })});
    const raw=await res.text();let body=null;try{body=JSON.parse(raw)}catch(error){console.error('Milo API returned non-JSON content',raw.slice(0,160));throw new Error('Milo unavailable')}
    if(!res.ok)throw new Error(res.status>=500?'Milo unavailable':(body.error||'Milo unavailable'));
    state.miloSessionId=body.meta?.sessionId||state.miloSessionId;state.chat.push({who:'milo',text:body.reply});
  }catch(error){
    console.error('Milo request failed',error);const networkFailure=/failed to fetch|network request failed|networkerror|load failed/i.test(String(error?.message||''));state.chat.push({who:'milo',text:networkFailure?'Milo could not reach the learning service from this device. Check your connection and try again. Your message was not treated as an academic answer.':(error?.message&&error.message!=='Milo unavailable'?String(error.message):'Milo could not connect just now. Please try again in a moment. Your message was not treated as an academic answer.')});
  }finally{state.miloPending=false;render()}
}
function stageAge(){return {early:3,foundation:6,discovery:9,creator:12,pathfinder:15,edge:17}[state.stage]}
async function publishLearningItem(item,learners,dialog){
  if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!state.profile?.id)return toast('A live teacher account is required');
  if(!item?.id||!item?.classroom_id)return toast('Learning item is incomplete');
  const selected=[...document.querySelectorAll('[data-publish-learner]:checked')].map(el=>el.dataset.publishLearner).filter(Boolean);
  if(!selected.length)return toast('Select at least one learner');
  const allowed=new Set((learners||[]).map(l=>String(l.id)));
  if(selected.some(id=>!allowed.has(String(id))))return toast('Learner selection is no longer valid');
  const button=$('#publishSelectedLearners');
  if(button){button.disabled=true;button.textContent='Publishing…'}
  try{
    const {data,error}=await state.supabase.rpc('publish_teacher_learning_item',{
      p_learning_item_id:item.id,
      p_learner_ids:selected
    });
    if(error)throw error;
    const published=Array.isArray(data)?data[0]:data;
    if(!published?.id)throw new Error('Publish RPC returned no learning item');
    const index=state.tasks.findIndex(x=>String(x.id)===String(item.id));
    if(index>=0)state.tasks[index]=published;
    toast(`Published to ${selected.length} learner${selected.length===1?'':'s'}`);
    if(dialog?.open)dialog.close();
    render();
  }catch(e){
    console.error('Publish learning item failed',e);
    toast('Work could not be published. It remains available for teacher review.');
  }finally{
    if(button?.isConnected){button.disabled=false;button.textContent='Publish to selected learners'}
  }
}

async function loadTeacherSubmissionEvidence(x,d){
  if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!x?.submission_id)return;
  const host=d?.querySelector?.('#teacherEvidenceViewer');if(!host)return;
  host.innerHTML='<div class="notice">Loading private learner evidence…</div>';
  const objectUrls=[];
  const cleanup=()=>{for(const url of objectUrls)try{URL.revokeObjectURL(url)}catch(error){};objectUrls.length=0};
  d.addEventListener('close',cleanup,{once:true});

  try{
    const {data,error}=await state.supabase.from('learner_evidence_items')
      .select('id,evidence_type,status,storage_path,mime_type,file_size_bytes,duration_seconds,transcript_text,captured_at')
      .eq('submission_id',x.submission_id)
      .in('status',['parent_approved','processing','milo_analyzed','teacher_reviewed'])
      .order('captured_at',{ascending:true});
    if(error)throw error;
    const evidence=data||[];
    if(!evidence.length){
      host.innerHTML='<div class="notice">No guardian-approved private media or document evidence is available yet. Do not approve evidence you have not inspected.</div>';
      return;
    }

    const cards=[];
    for(const item of evidence){
      const type=String(item.evidence_type||'evidence');
      const mime=String(item.mime_type||'');
      let preview='';
      if(item.storage_path){
        const {data:blob,error:downloadError}=await state.supabase.storage.from('learner-evidence-private').download(item.storage_path);
        if(downloadError)throw downloadError;
        if(!blob)throw new Error('Private evidence download returned no data');

        if(type==='whiteboard'||type==='photo'||mime.startsWith('image/')){
          const url=URL.createObjectURL(blob);objectUrls.push(url);
          preview='<img src="'+esc(url)+'" alt="Learner '+esc(type)+' evidence" class="teacher-evidence-image">';
        }else if(type==='audio'||mime.startsWith('audio/')){
          const url=URL.createObjectURL(blob);objectUrls.push(url);
          preview='<audio controls preload="metadata" src="'+esc(url)+'" class="teacher-evidence-media"></audio>';
        }else if(type==='video'||mime.startsWith('video/')){
          const url=URL.createObjectURL(blob);objectUrls.push(url);
          preview='<video controls preload="metadata" src="'+esc(url)+'" class="teacher-evidence-media"></video>';
        }else if(type==='document'&&(mime.startsWith('text/')||mime==='application/javascript'||mime==='application/json')&&Number(blob.size||0)<=524288){
          const text=await blob.text();
          preview='<pre class="code-output teacher-document-preview">'+esc(text.slice(0,12000))+'</pre>'+(text.length>12000?'<small class="muted">Preview truncated to 12,000 characters.</small>':'');
        }else{
          preview='<div class="notice">Private file attached. This file type is not rendered inline in the current reviewer.</div>';
        }
      }else if(item.transcript_text){
        preview='<div class="notice"><b>Transcript</b><br>'+esc(item.transcript_text)+'</div>';
      }
      const meta=[mime||type,Number(item.file_size_bytes||0)>0?Number(item.file_size_bytes).toLocaleString()+' bytes':'',item.duration_seconds?Math.round(Number(item.duration_seconds))+' sec':''].filter(Boolean).join(' · ');
      cards.push('<section class="teacher-evidence-card"><div class="split"><div><span class="tag ok">'+esc(type)+'</span> <strong>Approved learner evidence</strong></div><small class="muted">'+esc(item.status)+'</small></div>'+preview+'<small class="muted">'+esc(meta)+'</small></section>');
    }
    host.innerHTML='<div class="notice ok"><b>'+evidence.length+' approved evidence item'+(evidence.length===1?'':'s')+'</b><br>Loaded through the teacher’s authorised private learner-evidence access.</div>'+cards.join('');
  }catch(error){
    cleanup();
    console.error('Teacher private evidence load failed',error);
    if(host?.isConnected)host.innerHTML='<div class="notice warn">Private evidence could not be loaded. Do not approve this submission until the required evidence can be inspected.</div>';
  }
}
function openSubmissionReview(submissionId){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase)return toast('A live teacher account is required');const x=(state.teacherSubmissions||[]).find(v=>String(v.submission_id)===String(submissionId));if(!x)return toast('Submission could not be found');const d=$('#authDialog');const mapped=Number(x.mapped_skill_count||0);d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher evidence review</div><h2>${esc(x.title||'Learning evidence')}</h2><p><b>${esc(x.learner_name||'Learner')}</b> · ${esc(x.classroom_name||'Classroom')}</p><div class="notice"><b>Learner evidence</b><br>${esc(x.response_text||'No written response was supplied.')}</div><div id="teacherEvidenceViewer"><div class="notice">Loading approved private evidence…</div></div><p class="muted">Assistance level ${esc(x.assistance_level??0)} · ${mapped} mapped skill${mapped===1?'':'s'}</p>${mapped===0?'<div class="notice">This learning item has no mapped curriculum skill. The review can be recorded, but it must not create artificial mastery evidence.</div>':''}<div class="field"><label>Mastery judgement</label><select id="reviewJudgement" class="select"><option value="not_yet">Not yet</option><option value="developing">Developing</option><option value="secure">Secure</option><option value="strong">Strong</option></select></div><div class="notice"><b>Observable learning evidence only</b><br>Choose a structured CAPS pilot pattern when it matches the work. Do not use medical, psychological or moral labels.</div><div class="field"><label>CAPS pilot misconception pattern</label><select id="reviewMisconceptionCode" class="select"><option value="">Loading mapped patterns…</option></select><small id="reviewMisconceptionHelp" class="muted">The teacher remains responsible for deciding whether a pattern is actually present.</small></div><div class="field"><label>Teacher observation</label><textarea id="reviewMisconceptionNote" class="textarea" placeholder="Optional evidence note or other observable learning difficulty"></textarea></div><div class="field"><label>Teacher feedback</label><textarea id="reviewFeedback" class="textarea" placeholder="Clear feedback for this learner"></textarea></div><div class="field"><label>Recommended next step</label><textarea id="reviewNextStep" class="textarea" placeholder="Practice, intervention, enrichment or next learning step"></textarea></div><div class="actions"><button class="primary" id="saveSubmissionReview">Approve review</button><button class="ghost" id="reviewClose">Close</button></div></div>`;d.showModal();loadTeacherSubmissionEvidence(x,d);loadPilotMisconceptionsForSubmission(x,d);$('#reviewClose').onclick=()=>d.close();$('#saveSubmissionReview').onclick=()=>submitTeacherReview(x,d)}

async function loadPilotMisconceptionsForSubmission(x,d){const select=$('#reviewMisconceptionCode');const help=$('#reviewMisconceptionHelp');if(!select||state.mode!=='live'||state.role!=='teacher'||!state.supabase)return;try{const {data,error}=await state.supabase.rpc('get_pilot_misconceptions_for_submission',{p_submission_id:x.submission_id});if(error)throw error;const rows=data||[];select.innerHTML='<option value="">No structured misconception selected</option>'+rows.map(row=>`<option value="${esc(row.code)}">${esc(row.short_label)}</option>`).join('');if(help)help.textContent=rows.length?`${rows.length} structured CAPS pilot pattern${rows.length===1?'':'s'} available for the mapped skill. Selection is optional and must be supported by the learner evidence.`:'No structured pilot pattern is mapped to this learning item. Use the observation field only for a specific, observable learning difficulty.'}catch(error){console.error('Pilot misconception taxonomy load failed',error);select.innerHTML='<option value="">No structured misconception selected</option>';if(help)help.textContent='The structured pilot taxonomy could not be loaded. You may still record a specific observable learning difficulty.'}}

async function submitTeacherReview(x,d){const judgement=$('#reviewJudgement')?.value||'developing';const misconceptionCode=$('#reviewMisconceptionCode')?.value||null;const misconceptionNote=$('#reviewMisconceptionNote')?.value.trim()||null;const feedback=$('#reviewFeedback')?.value.trim()||null;const nextStep=$('#reviewNextStep')?.value.trim()||null;const button=$('#saveSubmissionReview');if(button?.disabled)return;if(button){button.disabled=true;button.textContent='Saving review…'}try{const {error}=await state.supabase.rpc('review_learner_submission_v2',{p_submission_id:x.submission_id,p_mastery_judgement:judgement,p_misconception_code:misconceptionCode,p_misconception_note:misconceptionNote,p_teacher_feedback:feedback,p_recommended_next_step:nextStep});if(error)throw error;state.teacherSubmissions=state.teacherSubmissions.filter(v=>String(v.submission_id)!==String(x.submission_id));if(d?.open)d.close();toast(Number(x.mapped_skill_count||0)>0?'Review approved and mastery evidence updated':'Review approved. No mastery was changed because no skill is mapped.');render()}catch(e){console.error('Teacher submission review failed',e);toast('The review could not be approved. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Approve review'}}}

async function openPublishItem(itemId){if(state.mode!=='live'||state.role!=='teacher'||!state.supabase||!state.profile?.id)return toast('A live teacher account is required');const item=(state.tasks||[]).find(x=>String(x.id)===String(itemId));if(!item)return toast('Saved work could not be found');const classroom=state.classrooms.find(c=>String(c.id)===String(item.classroom_id));if(!classroom)return toast('This work is not linked to an active classroom');const d=$('#authDialog');d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Assign learners</div><h2>${esc(item.title||'Saved work')}</h2><p>${esc(classroom.name)} · ${esc(item.subject||'General')}</p><div class="notice">Loading active learners…</div></div>`;d.showModal();try{const {data:members,error:mErr}=await state.supabase.from('classroom_members').select('learner_id,status,joined_at').eq('classroom_id',classroom.id).eq('status','active').order('joined_at',{ascending:true});if(mErr)throw mErr;const ids=(members||[]).map(m=>m.learner_id).filter(Boolean);let learners=[];if(ids.length){const {data,error}=await state.supabase.from('learners').select('id,display_name,stage_code,grade_level').in('id',ids);if(error)throw error;learners=data||[]}const rows=learners.length?learners.map(l=>`<label class="task"><div><b>${esc(l.display_name||'Learner')}</b><p>${esc(l.stage_code||'Stage not set')} · ${l.grade_level?'Grade '+esc(l.grade_level):'School grade not recorded'}</p></div><input type="checkbox" data-publish-learner="${esc(l.id)}" checked></label>`).join(''):'<div class="empty">No active learners are currently available in this classroom.</div>';d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Assign learners</div><h2>${esc(item.title||'Saved work')}</h2><p>${esc(classroom.name)} · ${esc(item.subject||'General')}</p><div class="notice"><b>Status: ${esc(item.status||'draft')}</b><br>Select the learners who should receive this work.</div><div>${rows}</div><div class="actions">${learners.length&&item.status!=='published'?`<button class="primary" id="publishSelectedLearners">Publish to selected learners</button>`:''}<button class="ghost" id="publishClose">Close</button></div></div>`;$('#publishClose').onclick=()=>d.close();const publish=$('#publishSelectedLearners');if(publish)publish.onclick=()=>publishLearningItem(item,learners,d)}catch(e){console.error('Publish learner load failed',e);d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Assign learners</div><h2>${esc(item.title||'Saved work')}</h2><div class="notice">Learners could not be loaded just now. Please try again.</div><div class="actions"><button class="ghost" id="publishClose">Close</button></div></div>`;$('#publishClose').onclick=()=>d.close()}}

async function createLesson(){const button=$('[data-action="create-lesson"]');if(button?.disabled)return;const classroomId=$('#lessonClassroom')?.value||'',skillId=$('#lessonSkill')?.value||'',grade=$('#lessonGrade')?.value||null,topicId=$('#lessonTopic')?.value||'',title=$('#lessonTitle')?.value.trim(),subject=$('#lessonSubject')?.value.trim(),instructions=$('#lessonInstructions')?.value.trim(),help=Number($('#lessonHelp')?.value||2);if(!title||!instructions)return toast('Add a title and instructions');if(button){button.disabled=true;button.textContent='Saving…'}try{if(state.mode==='live'&&state.role==='teacher'){const classroom=state.classrooms.find(c=>String(c.id)===String(classroomId));if(!classroom)return toast('Choose an active classroom');if(!skillId)return toast('Select the curriculum skill this work will assess');const {data,error}=await state.supabase.rpc('create_teacher_draft_with_skill',{p_classroom_id:classroom.id,p_title:title,p_subject:subject||null,p_instructions:instructions,p_help_level:help,p_skill_id:skillId,p_curriculum_grade:grade});if(error){console.error('Create mapped lesson failed',error);return toast('Draft could not be saved. Please check the curriculum skill and try again.')}const item=Array.isArray(data)?data[0]:data;if(!item?.id){console.error('Mapped lesson returned no item',data);return toast('Draft could not be confirmed. Please try again.')}if(topicId){const {error:topicError}=await state.supabase.rpc('set_teacher_learning_item_topic',{p_learning_item_id:item.id,p_topic_id:topicId});if(topicError){console.error('Curriculum topic mapping failed',topicError);state.tasks.unshift(item);toast('Draft saved, but the curriculum topic could not be mapped. It remains an unmapped draft.');return render()}}state.tasks.unshift(item);clearTeacherDraft();state.teacherDraft.classroomId=classroom.id;state.teacherDraft.skillId=skillId;state.teacherDraft.grade=grade||'';state.teacherDraft.topicId=topicId;persistTeacherDraft();toast(`Draft saved and mapped to curriculum for ${classroom.name}`);return render()}state.tasks.unshift({id:'local-'+Date.now(),title,subject,instructions,content_json:{helpLevel:help},status:'draft',day_role:'teaching'});toast('Draft saved for teacher review');render()}finally{if(button?.isConnected){button.disabled=false;button.textContent='Save draft'}}}
async function approveRecommendation(id){const r=state.recommendations.find(x=>String(x.id)===String(id));if(!r)return;const button=document.querySelector(`[data-approve-rec="${CSS.escape(String(id))}"]`);if(button?.disabled)return;if(button){button.disabled=true;button.textContent='Approving…'}try{if(state.mode==='live'){const {error}=await state.supabase.rpc('approve_milo_recommendation',{p_recommendation_id:id});if(error){console.error('Approve Milo recommendation failed',error);return toast('Recommendation could not be approved. Please try again.')}await loadRoleData();toast('Recommendation approved by teacher');return render()}r.status='approved';toast('Recommendation approved by teacher');render()}finally{if(button?.isConnected){button.disabled=false;button.textContent='Approve'}}}
function createClass(){if(state.mode!=='live'){state.classrooms.push({id:'c'+Date.now(),name:`${currentStage().name} Class`,curriculum_code:'CAPS',age_band:currentStage().ages,classroom_type:'normal'});toast('Demo classroom created with invite workflow ready');return render()}if(state.role!=='teacher'||!state.profile?.id||!state.supabase)return toast('A live teacher account is required');const d=$('#authDialog');d.innerHTML=`<div class="modal-inner"><div class="eyebrow">Teacher classroom</div><h2>Create classroom</h2><div class="field"><label>Classroom name</label><input id="className" class="input" maxlength="80" placeholder="e.g. Discovery Builders A"></div><div class="field"><label>Curriculum</label><select id="classCurriculum" class="select"><option value="CAPS">CAPS</option><option value="Cambridge">Cambridge</option><option value="Global">Global</option><option value="LittleMinds">LittleMinds</option></select></div><div class="field"><label>Age band</label><select id="classAgeBand" class="select"><option value="2-4">2–4 · Early Explorers</option><option value="5-7">5–7 · Foundation</option><option value="8-10">8–10 · Discovery Builders</option><option value="11-13">11–13 · Creator Academy</option><option value="14-15">14–15 · Pathfinder Academy</option><option value="16-18">16–18 · LittleMinds Edge</option></select></div><div class="field"><label>Default language</label><select id="classLanguage" class="select"><option value="en">English</option><option value="af">Afrikaans</option><option value="zu">isiZulu</option><option value="xh">isiXhosa</option></select></div><div class="notice">This creates a normal teaching classroom. Intervention and enrichment groups use the separate teacher-approved support workflow.</div><div class="actions"><button class="ghost" id="classCreateCancel">Cancel</button><button class="primary" id="classCreateSave">Create classroom</button></div></div>`;d.showModal();$('#classCreateCancel').onclick=()=>d.close();$('#classCreateSave').onclick=async()=>{const button=$('#classCreateSave');const name=$('#className')?.value.trim();const curriculum=$('#classCurriculum')?.value||'CAPS';const ageBand=$('#classAgeBand')?.value||'8-10';const language=$('#classLanguage')?.value||'en';if(!name)return toast('Enter a classroom name');button.disabled=true;button.textContent='Creating…';try{const {data,error}=await state.supabase.from('classrooms').insert({teacher_profile_id:state.profile.id,classroom_type:'normal',name,age_band:ageBand,curriculum_code:curriculum,default_language:language,active:true}).select('*').single();if(error){console.error('Create classroom failed',error);return toast('Classroom could not be created. Please try again.')}state.classrooms.push(data);d.close();toast('Classroom created');render();setTimeout(()=>manageClassroom(data.id),0)}catch(e){console.error('Create classroom failed',e);toast('Classroom could not be created. Please try again.')}finally{button.disabled=false;button.textContent='Create classroom'}}}
async function sendMessage(){
  if(state.role==='learner')return toast('Learner accounts receive notifications but cannot send messages.');
  const input=$('#messageInput');const body=input?.value.trim();if(!body)return toast('Write a message first');if(body.length>4000)return toast('Messages may contain at most 4000 characters.');
  if(state.mode!=='live'){state.messages.push({id:'m'+Date.now(),body,created_at:new Date().toISOString()});toast('Demo message added on this device');return render()}
  if(!['parent','teacher'].includes(state.role)||!state.activeThreadId)return toast('Choose an authorized conversation first');
  const button=$('[data-action="send-message"]');if(button?.disabled)return;if(button){button.disabled=true;button.textContent='Sending…'}
  try{
    const {error}=await state.supabase.rpc('send_thread_message',{p_thread_id:state.activeThreadId,p_body:body});
    if(error)throw error;
    if(input)input.value='';
    await openMessageThread(state.activeThreadId);
    toast('Message sent securely');
  }catch(error){console.error('Secure message send failed',error);toast('Message was not sent. Please try again.')}finally{if(button?.isConnected){button.disabled=false;button.textContent='Send message'}}
}
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(error=>console.warn('Service worker registration failed',error)));demoReset();initSupabase();
})();
