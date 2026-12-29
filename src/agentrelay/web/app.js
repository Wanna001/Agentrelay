'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const normIdent = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');

const icons = {
  home: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  tasks: 'M8 5H3v16h17V5h-5 M8 3h7v5H8z M7 14l3 3 6-6',
  team: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M8.5 3a4 4 0 1 0 .01 0 M16 4a4 4 0 0 1 0 7.5 M18 15q4 1 4 6',
  review: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 12l3 3 5-6',
  archive: 'M2 4h20v5H2z M4 9v11h16V9 M9 13h6',
  log: 'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v6l4 2',
  help: 'M12 2a10 10 0 1 0 .01 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17v.1',
  star: 'm12 2 3.1 6.3 7 .99-5 4.91 1.18 6.9L12 17.8l-6.28 3.3 1.18-6.9-5-4.91 7-.99z',
  search: 'M10 3a7 7 0 1 0 .01 0 M15 15l6 6',
  refresh: 'M20 11a8 8 0 0 0-14-5L3 9 M3 4v5h5 M4 13a8 8 0 0 0 14 5l3-3 M21 20v-5h-5',
  right: 'm9 5 7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  copy: 'M8 8h13v13H8z M4 15H3V3h12v1',
  check: 'M3 12l6 6L21 5',
  shield: 'M12 2 4 5v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V5z',
  palette: 'M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 7.5 8.8 8.8 0 0 0 12 3z M7.5 11.5h.01 M10.5 7.5h.01 M15.5 7.5h.01',
};
const icon = k => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k] || icons.check}"/></svg>`;
const btn = (label, act, arg = '', cls = '', title = '') =>
  `<button type="button" class="${cls}" data-do="${act}" data-arg="${esc(arg)}"${title ? ' title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ''}>${label}</button>`;
const tag = (s, c) =>
  `<span class="badge ${c || ({ '进行中': 'green', '已办': 'green', '待复核': 'blue', '受阻': 'red', '待授权': 'orange', '已批准待回填': 'purple', P1: 'orange', P2: 'blue', L3: 'orange', L4: 'red', L2: 'blue', L1: 'green' })[s] || ''}">${esc(s)}</span>`;

const B = '';
const fileLink = label => esc(label);


const names = {
  home: '协作现场', tasks: '任务清单', team: '专家名单', review: '介入与核验',
  archive:'已办归档',log:'协作动态',
};
const verbs = {
  deps:'调整前置',
  'arb-take':'认领仲裁','arb-release':'释放仲裁','arb-report':'提交仲裁意见',
  'link-fix': '关联整改送核',
  'policy-archive':'按新规则归档',ask:'要求补证',hold:'暂停',resume:'恢复',answer:'回复指导',reply:'答复补证',pulse:'进展',escalate:'请求指导',discuss:'讨论',
  take: '认领核验', unassign: '释放核验', sample: '抽查通过', dispute: '提交争议',
  resolve: '裁定重核', revise: '终审退修', signoff: '人工终审通过', 'raise-level': '提高等级',
  new: '创建任务', claim: '认领任务', update: '更新进展', block: '报告受阻',
  submit: '提交复核', request: '申请授权', approve: '批准申请', reject: '驳回或撤销',
  record: '回填结果', accept: '独立核验通过', return: '退回修订', withdraw: '撤回任务',
  release: '交接释放', reopen: '重新打开',
};
const actionMeta = {
  signoff: {
    label: '终审通过',
    desc: '确认当前版本交付物与独立核验均合格，归档进入「已验证成果」。',
    cls: '',
  },
  revise: {
    label: '退回修订',
    desc: '打回原执行人整改；重提后需重新执行独立核验。',
    cls: 'warn-opt',
  },
  resolve: {
    label: '裁定并重核',
    desc: '明确人工裁定口径，清除本轮核验锁定并送回「待交叉核验」重新核验。',
    cls: '',
  },
  approve: {
    label: '批准本次申请（24h 限一次）',
    desc: '仅批准本版本明示范围一次，超时或范围变化须重新申请。',
    cls: '',
  },
  reject: {
    label: '驳回或撤销批准',
    desc: '拒绝本次申请，或撤销尚未执行的已批准授权，任务回到受阻状态。',
    cls: 'danger',
  },
  withdraw: {
    label: '撤回任务',
    desc: '仅在确认原任务已停止或作废时留痕撤回（撤回不等于验收）。',
    cls: 'danger',
  },
};

const states = ['待认领', '进行中', '受阻', '待授权', '已批准待回填', '待复核', '已办', '已撤回'];
const closed = e => states.slice(6).includes(e.state);
const inReview = e => states.slice(3, 6).includes(e.state);
const grade = e => metaMap[e.id]?.level || e.level || 'L2';
const taskDomain = e => e.id[0];
const domainLabel = e => d.project.tracks[taskDomain(e)];
const domainTag = e => tag(domainLabel(e), taskDomain(e)==='W'?'purple':'green');
const nextTaskId = prefix => {
  const re = new RegExp('^' + prefix + '(\\d+)$');
  const max = Math.max(0, ...all.map(x => { const m = re.exec(x.id); return m ? Number(m[1]) : 0; }));
  return prefix + String(max + 1).padStart(3, '0');
};
const stage = e => (metaMap[e.id]?.phase) || (e.state === '待复核' ? (e.phase || '待交叉核验') : e.state === '已办' ? (e.phase || '历史已办') : e.fix && ['待认领', '受阻', '进行中'].includes(e.state) ? '退修中' : e.state);
const arbData=e=>metaMap[e.id]?.arbitration || {};
const inArb=e=>['待仲裁','仲裁中'].includes(stage(e));
const arbLate=e=>inArb(e) && (arbData(e).overdue || Date.parse(arbData(e).due)<=Date.now());
const checker=e=>stage(e)==='仲裁中'?e.arbiter:stage(e)==='核验中'?e.reviewer:arbData(e).reserved;
const mine = e => arbLate(e) || (!closed(e) && !!(stream(e).escalate || stream(e).hold)) || ['待授权', '待人工终审', '争议待裁定'].includes(stage(e));
const canHumanAct = e => (metaMap[e.id]?.humanOptions?.length || 0) > 0;
const peer = e => ['待交叉核验', '核验中'].includes(stage(e));

const queueDefs = [
  ['我的待办', mine, '处理指导请求、暂停、争议、事前授权和必要终审。补证与追问直接从任务详情发起。'],
  ['交叉核验', peer, '由独立专家认领当前版本，核对原始依据后通过 CLI 或「awb peer」记录结论。'],
  ['退修中心', e => !!e.fix && !closed(e) && !inArb(e), '原负责人可修订重交。其他任务已完成修复时，打开详情选择“关联整改”，按原等级重新送核。'],
  ['争议中心', e => stage(e) === '争议待裁定', '查看双方依据。负责人可直接在 Web 端裁定并送回重核，或退回修订。'],
  ['已验证成果', e => e.state === '已办' && e.verified === true, '仅展示走完对应分级核验流程的当前版本。'],
  ['第三方仲裁', inArb, '连续两次独立退修后进入本栏。第三位专家通过任务详情中的命令认领。超过 24 小时提醒负责人协调，保留原认领。'],
  ['待回填', e => e.state === '已批准待回填', '由执行人回填执行结果；负责人亦可在未执行前于 Web 端撤销批准。'],
  ['待抽查', e => stage(e) === '自检归档', 'L1 自检归档项可由他人抽查，未通过则重开。'],
];

function stageTag(e) {
  const s = stage(e);
  return tag(s, ({ '待仲裁':'orange','仲裁中':'purple','待交叉核验': 'blue', '核验中': 'blue', '待人工终审': 'orange', '退修中': 'red', '争议待裁定': 'red', '已验证': 'green', '待授权': 'orange', '已批准待回填': 'purple' })[s]);
}
const stale = e => running(e) && Date.now() - Date.parse(recent(e).at) >= 1800000;
const expired = e => e.until && Date.parse(e.until) <= Date.now();
const when = (s, full = false) => s ? s.slice(full ? 0 : 5, 16).replace('T', ' ') : '尚未创建';
const match = (v, qStr) => qStr.toLowerCase().trim().split(/\s+/).every(t => JSON.stringify(v).toLowerCase().includes(t));
const uniq = a => [...new Set(a.filter(Boolean))];
const empty = t => `<div class="empty">${icon('check')}${esc(t)}</div>`;
const panel = x => `<section class="box">${x}</section>`;
const section = (name, id, n = '') => `<div class="boxhead"><h2>${name}${n !== '' ? tag(n) : ''}</h2>${btn('查看全部' + icon('right'), 'go', id, 'textlink')}</div>`;
const copy = (s, label) => btn(icon('copy') + esc(label || ''), 'copy', s, label ? 'ghost' : 'square', '复制' + (label || '路径'));

let session = { csrf: '', port: '', pid: '' };
let d = null, metaMap = {}, experts = [], seats = [], all = [], events = [], active = [], pending = [];
let fav = [], cur = 'home', q = '', f = {}, pg = 1, tab = '待认领', modal = '', timer, lastRaw = '';
let reviewState = { id: '', action: '', submitting: false };

try { fav = JSON.parse(localStorage.getItem('agentRelayStars') || '[]'); if (!Array.isArray(fav)) fav = []; } catch {}
const saved = e => fav.includes(e.id);
const star = e => btn(icon('star'), 'star', e.id, 'star' + (saved(e) ? ' saved' : ''), saved(e) ? '取消关注' : '关注任务');

function computeExpertsFallback(tasksObj) {
  const roster = new Map();
  const slot = name => {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const key = normIdent(clean);
    if (!roster.has(key)) {
      roster.set(key, {
        key, name: clean, roles: [], ownedActive: [], ownedClosed: [],
        reviewActive: [], reviewDone: [], decided: [], createdCount: 0,
        eventCount: 0, lastAt: '', lastAction: '', lastTaskId: '',
      });
    }
    return roster.get(key);
  };
  const addRole = (it, r) => { if (!it.roles.includes(r)) it.roles.push(r); };
  const addUniq = (arr, id) => { if (!arr.includes(id)) arr.push(id); };
  for (const [tid, hist] of Object.entries(tasksObj || {})) {
    const latest = hist.at(-1);
    const isClosed = closed(latest);
    const owner = slot(latest.owner);
    if (owner) { addRole(owner, '执行负责'); addUniq(isClosed ? owner.ownedClosed : owner.ownedActive, tid); }
    const revw = slot(latest.reviewer);
    if (revw) { addRole(revw, '独立核验'); if (stage(latest)==='核验中') addUniq(revw.reviewActive, tid); }
    const dec = slot(latest.decider);
    if (dec) { addRole(dec, '人工终审'); addUniq(dec.decided, tid); }
    for (const ev of hist) {
      if(ev.action==='policy-archive')continue;
      const actor = slot(ev.who);
      if (!actor) continue;
      actor.eventCount += 1;
      if ((ev.at || '') >= actor.lastAt) { actor.lastAt = ev.at || ''; actor.lastAction = ev.action || ''; actor.lastTaskId = tid; }
      if (['claim', 'update', 'block', 'submit', 'request', 'record'].includes(ev.action)) addRole(actor, '执行负责');
      else if (['take', 'unassign', 'accept', 'return', 'dispute', 'sample'].includes(ev.action)) {
        addRole(actor, '独立核验');
        if (['accept', 'return', 'dispute', 'sample'].includes(ev.action)) addUniq(actor.reviewDone, tid);

      } else if (['approve', 'reject', 'withdraw', 'signoff', 'revise', 'resolve'].includes(ev.action)) {
        addRole(actor, '人工终审'); addUniq(actor.decided, tid);
      } else if (ev.action === 'new') { actor.createdCount += 1; addRole(actor, '协调建单'); }
    }
  }
  const out = [...roster.values()].map(x => {
    const actSet = new Set(x.reviewActive);
    x.reviewDone = x.reviewDone.filter(tid => !actSet.has(tid));
    x.totalTasks = new Set([...x.ownedActive, ...x.ownedClosed, ...x.reviewActive, ...x.reviewDone, ...x.decided]).size;
    return x;
  });
  out.sort((a, b) =>
    ((b.ownedActive.length + b.reviewActive.length) - (a.ownedActive.length + a.reviewActive.length)) ||
    ((b.reviewDone.length + b.ownedClosed.length + b.decided.length) - (a.reviewDone.length + a.ownedClosed.length + a.decided.length)) ||
    b.lastAt.localeCompare(a.lastAt)
  );
  return out;
}

function row(e, mini = false, extraBtn = '') {
  const st = expired(e) ? tag('授权过期', 'red') : stateText(e)!==stage(e)?tag(stateText(e),'orange'):stageTag(e);
  return `<div class="row">${btn(
    (mini ? st : tag(e.priority)) +
    `<div class="grow"><div class="title clip">${esc(e.title)}</div>` +
    `<div class="line sub"><span class="mono">${esc(e.id)}</span>${domainTag(e)}${tag(grade(e))}${e.reviewer ? `<span>核验 · ${esc(e.reviewer)}</span>` : ''}${!mini && (cur !== 'home' || tab !== '待认领') ? st : ''}<span>${esc(e.owner || '未分配')}</span><span>${when(e.at)}</span></div>` +
    `${!mini && cur==='tasks'?planInfo(e):''}${!mini && cur !== 'home' ? '<div class="note">' + esc(recent(e).note) + '</div>' : ''}${discussionLine(e)}</div>`,
    'task', e.id
  )}${extraBtn}${mini ? btn(icon('right'), 'task', e.id, 'muted', '展开任务') : star(e)}</div>`;
}

function eventLine(e, detail = false) {
  const revPath = B + '.agentrelay/tasks/' + e.id + '/' + String(e.rev).padStart(5, '0') + '.json';
  const header = `<small>${when(e.at, detail)}　${esc(e.who)} · ${esc(verbs[e.action] || e.action)} ${detail ? fileLink('r' + e.rev, revPath) : esc(e.id)}</small>`;
  const txt = detail ? [e.note, e.test, e.risk, e.rollback, e.outcome, e.method, e.sources, e.challenge].filter(Boolean).join(' · ') : e.title;
  return detail ? `<div class="event">${header}<p>${esc(txt)}</p></div>` : btn(header + `<span class="note">${esc(txt)}</span>`, 'task', e.id, 'event');
}

function files(e) {
  const paths = d.touched[e.id] || [];
  return e.files.map(p => {
    const item = paths.find(t => t[0] === p);
    const display = item?.[1] && !item[2] ? fileLink(p, p) : esc(p);
    return `<div class="file between"><div>${display}<small>${item ? (item[2] ? '目录 · ' : '') + when(item[1], true) : '申报路径'}</small></div>${copy(p)}</div>`;
  }).join('') || '<small>仅做只读分析</small>';
}

let marker='', monitor={status:'连接中',files:[]}, polling=0, epoch=0;
const stream=e=>d?.streams?.[e.id] || {seq:0,events:[]};
const recent=e=>stream(e).last || e;
const held=e=>!!stream(e).hold;
const running=e=>!held(e) && !stream(e).escalate && (!!checker(e) || (!inArb(e) && e.state==='进行中' &&
  (!e.fix || e.action==='update' || !!stream(e).last || e.action==='claim')));
function elapsed(at){
  const sec=Math.max(0,Math.floor((Date.now()-Date.parse(at))/1000));
  return sec<60?sec+' 秒前':sec<3600?Math.floor(sec/60)+' 分钟前':sec<86400?Math.floor(sec/3600)+' 小时前':Math.floor(sec/86400)+' 天前';
}
const age=at=>`<time title="${esc(at)}" data-at="${esc(at)}">${elapsed(at)}</time>`;
function stateText(e){
  const s=stream(e);
  if(s.hold) return '已暂停';
  if(s.escalate) return '等你指导';
  if(s.ask) return '待补证';
  if(inArb(e)) return arbLate(e)?'仲裁超时':stage(e);
  if(e.state==='受阻') return '受阻';
  if(stale(e)) return '待确认';
  if(running(e)) return stage(e)==='核验中'?'核验中':e.fix?'修订中':'执行中';
  if(e.fix) return '待整改';
  return stage(e);
}
const guidance=e=>({
  '待仲裁':arbData(e).reserved?'请在途核验人本人转入仲裁或释放认领':'请第三位独立专家核对回避名单后认领','仲裁中':'核对两轮原始依据并提交独立处理意见',
  '待交叉核验':'等待独立专家认领并核对证据','核验中':'复核人核对成果、依据和边界',
  '待人工终审':'核对专项结论与未决风险','争议待裁定':'裁定分歧后交独立专家重核',
  '待授权':'核对具体操作、影响和回退范围','已批准待回填':'由执行人记录实际结果',
  '退修中':'原执行人重交，或关联已验证的修复成果','受阻':'由执行人排查并说明需要的支持'
})[stage(e)] || '等待下一次进展登记';
function workRow(e,who){
  const s=stream(e), x=recent(e), state=stateText(e);
  const onReview=!!checker(e), isReviewer=onReview && normIdent(who)===normIdent(checker(e));
  const waiting=onReview&&!isReviewer;
  const color=waiting?'blue':s.hold||s.escalate||e.state==='受阻'?'red':stale(e)||s.ask||e.fix?'orange':running(e)?'green':'blue';
  const label=waiting?'等候复核':state;
  const note=s.hold||s.escalate||s.ask||x;
  const next=note.advice||x.next||guidance(e);
  return `<article class="workline">
    <div class="operator"><div>${tag(label,color)} <small>${esc(e.id)} · ${esc(domainLabel(e))} · ${esc(grade(e))}</small></div>
    <b>${esc(who)}</b><small>${isReviewer?(e.arbiter?'第三方仲裁':'独立核验'):'执行负责'} · ${age(x.at)}</small></div>
    <div class="workcopy"><button class="worktitle" data-do="task" data-arg="${esc(e.id)}">${esc(e.title)}</button>
    <p><span>${esc(note.who)} · ${esc(note.label||verbs[note.action]||'记录')}</span>　${esc(note.note)}</p>
    <div class="onward">下一步　${esc(next)}</div>${discussionLine(e)}</div>
    ${btn('详情'+icon('right'),'task',e.id,'textlink')}</article>`;
}
function incident(e){
  const s=stream(e),x=s.escalate||s.hold||s.ask;
  const cause=x?.note||(arbLate(e)?'仲裁已超过 24 小时，请协调第三位专家。超时不会自动裁定。':'')||e.request||e.reviewNote||e.note;
  const impact=x?.impact||e.risk||(stage(e)==='争议待裁定'?'当前成果暂不归档，裁定后要重新核验。':s.hold?'执行与提交暂停。':s.ask?'补证前不可通过。':e.challenge||e.test);
  const next=x?.advice||guidance(e);
  return `<div class="matter"><div class="line">${tag(stateText(e),'orange')}<small>${esc(e.id)} · ${esc(e.owner)}</small></div>
    <h3>${esc(e.title)}</h3><p>${esc(cause)}</p>${impact?'<p><b>影响或边界</b>　'+esc(impact)+'</p>':''}
    <p><b>建议</b>　${esc(next)}</p>${btn('查依据与介入 →','task',e.id,'textlink')}</div>`;
}
// 席位仅供展示。登记、贡献归属和独立性判断始终使用原署名。
function expertSeat(ex) {return {name:ex.name,duty:''};}
function groupSeats(people) {
  const groups = new Map();
  for (const person of people) {
    const {name, duty} = expertSeat(person);
    if (!groups.has(name)) groups.set(name, {name,duty,members:[]});
    groups.get(name).members.push(person);
  }
  return [...groups.values()].map(group => {
    const collect = key => uniq(group.members.flatMap(person => person[key]));
    const current = uniq([...collect('ownedActive'), ...collect('reviewActive')]);
    const tasks = uniq([...current, ...collect('ownedClosed'), ...collect('reviewDone'),
                        ...collect('decided'), ...collect('links').map(link => link.id)]);
    return {...group, roles:collect('roles'), current, tasks};
  });
}

function home(){
  const assigned=active.filter(e=>e.owner).sort((a,b)=>Number(running(b))-Number(running(a))||recent(b).at.localeCompare(recent(a).at));
  const working=assigned.filter(e=>running(e)&&!stale(e));
  const decisions=assigned.filter(mine).sort((a,b)=>Number(stage(a)==='待人工终审')-Number(stage(b)==='待人工终审'));
  const watch=assigned.filter(e=>!mine(e)&&(e.fix||e.state==='受阻'||stale(e)||expired(e)||stream(e).ask));
  const roster=new Set(assigned.flatMap(e=>[e.owner,checker(e)||'']).map(normIdent));
  const rest=seats.filter(seat=>!seat.members.some(x=>roster.has(normIdent(x.name))));
  const metric=(n,label,act,arg,color='')=>btn(`<strong>${n}</strong><span>${label}</span>`,act,arg,'metric '+color);
  return `<div class="metrics">
    ${metric(new Set(working.map(e=>normIdent(checker(e)||e.owner))).size,'近期执行 / 核验署名','go','team','accent')}
    ${metric(active.filter(e=>!e.owner).length,'待认领任务','state','待认领')}
    ${metric(active.filter(peer).length,'独立核验队列','queue','交叉核验')}
    ${metric(decisions.length,'需要你介入','queue','我的待办',decisions.length?'attention':'')}
    ${metric(all.filter(closed).length,'已归档','go','archive')}</div>
    <div class="overview"><div class="stack"><section class="box">
      ${section('专家动向','team')}
      ${assigned.map(e=>workRow(e,e.owner)+(checker(e)?workRow(e,checker(e)):'')).join('')||empty('暂无已认领任务')}
      ${rest.length?`<div class="standby"><small>暂无任务的席位</small> ${rest.map(x=>btn(esc(x.name),'team',x.name,'quiet')).join('')}</div>`:''}
      <div class="fine">按任务登记和进展更新。超过 30 分钟无执行或核验上报，标记为待确认。</div>
    </section>
    <section class="box">${section('最近动态','log')}
    <div class="flowlist">${events.slice(0,7).map(x=>btn(`<span>${age(x.at)}</span><div><small>${esc(x.who)}　·　${esc(x.label||verbs[x.action]||x.action)}　·　${esc(x.id)}</small><p>${esc(x.note)}</p></div>`,'task',x.id,'flowrow')).join('')}</div></section></div>
    <div class="stack"><section class="box">
    ${section('需要你介入','review',decisions.length)}
    ${decisions.map(incident).join('')||'<div class="calm">'+icon('check')+' 暂无待你处理的事项</div>'}
    <div class="fine">L3 通过独立核验即归档。L4、指定 L2 和高风险操作仍需本人决定。</div></section>
    ${planPanel(true)}
    ${assigned.some(inArb)?`<section class="box arbitration"><div class="boxhead"><h2>第三方仲裁</h2>${btn('查看队列','queue','第三方仲裁','ghost')}</div>
    ${assigned.filter(inArb).map(e=>row(e,true)).join('')}</section>`:''}
    <section class="box"><div class="boxhead"><h2>跟进提醒</h2>${tag(watch.length,watch.length?'orange':'')}</div>
    ${watch.map(e=>btn(`<div>${tag(stateText(e),'orange')}　<small>${esc(e.id)} · ${esc(e.owner)}</small>
    <p>${esc(e.title)}</p><small>${esc(stream(e).ask?.note|| (stale(e)?'上次进展已超过 30 分钟，可追问':e.reviewNote||e.note))}</small></div>`,'task',e.id,'follow')).join('')||'<div class="fine">暂无受阻、待补证或超时事项。</div>'}</section>
    <section class="box"><div class="boxhead"><h2>申报路径</h2><small id="watchState">${esc(monitor.status)}</small></div><div id="fileFeed">${changeList()}</div>
    <div class="fine">仅记录本次运行以来的路径变化，不判定作者或任务完成情况。</div></section>
    </div></div>`;
}
function changeList(){
  return monitor.files.slice(0,6).map(x=>`<div class="filechange"><small>${esc(x.label)} · ${age(x.at)}</small>${esc(x.path)}</div>`).join('')||'<div class="fine">尚没有申报路径的修改记录。</div>';
}
function discussionLine(e){
  const x=stream(e).discussion;
  return x ? `<div class="note">讨论 #${x.seq} · ${esc(x.who)} · ${esc(x.topic)}　${esc(x.next)}</div>` : '';
}
function discussionPanel(e){
  const s=stream(e), x=s.discussion;
  const open=e.owner && !s.hold && ['进行中','受阻'].includes(e.state) && ['进行中','受阻','退修中'].includes(stage(e));
  if(!x && !open) return '';
  const cmd='awb ';
  const prompt=`继续讨论 ${e.id}。查 handoff、show、inbox。用本人署名在 ${e.id} 内 discuss 追加意见和接续点，不新建任务，不改项目文件。`;
  return `<div class="strip"><b>同一任务讨论${x?' · #'+x.seq:''}</b>
    ${x?`<p>讨论者　${esc(s.participants.join('、'))}</p>
    <small>${when(x.at,true)} · ${esc(x.who)} · ${esc(x.topic)} · r${x.rev}</small>
    <p>${esc(x.note)}</p><p><b>接续</b>　${esc(x.next)}</p>
    ${x.evidence?'<small>依据　'+esc(x.evidence)+'</small>':''}`:''}
    <div class="tools">${open?copy(prompt,'接续提示词'):''}${x?copy(cmd+'discussion '+e.id,'讨论历史命令'):''}</div>
    <small>${s.hold?'当前已暂停。':''}讨论仅追加意见。负责人、成果版本和写入权限不变。</small></div>`;
}
function contact(e){
  const s=stream(e);
  const opts=[];
  if(!closed(e)&&e.owner){
    if(s.escalate) opts.push(['answer','回复指导']);
    if(!s.ask) opts.push(['ask','要求补证']);
    opts.push(s.hold?['resume','恢复任务']:['hold','暂停任务']);
  }
  return `<div class="contact"><h3>进展与介入</h3>
    ${s.events.slice().reverse().map(x=>`<div class="journal"><small>${when(x.at,true)} · ${esc(x.who)} · ${esc(x.label)} #${x.seq}${x.topic?' · '+esc(x.topic):''}</small>
    <p>${esc(x.note)}</p>${[['下一步',x.next],['影响',x.impact],['建议',x.advice],['依据',x.evidence]].filter(a=>a[1]).map(a=>'<small>'+a[0]+'　'+esc(a[1])+'</small>').join('')}</div>`).join('')||'<small>暂无补充进展</small>'}
    ${opts.length?`<form id="contactForm"><div class="line"><select id="kind" required aria-label="介入操作"><option value="">选择介入方式</option>${opts.map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select>
    <input id="by" required placeholder="负责人本人署名" maxlength="80" aria-label="负责人署名"></div>
    <textarea id="reason" required rows="2" maxlength="1500" placeholder="指出问题、需补充的依据或下一步方向" aria-label="介入说明"></textarea>
    <small>仅限负责人本人。指令写入任务收件箱，暂停可拦截提交，无法中断外部进程。回复不授予操作权限。</small>
    <button id="sendNote" class="ghost" type="submit">登记介入</button><p role="status" id="noteMsg"></p></form>`:''}</div>`;
}
function wireContact(e){
  const el=$('contactForm'), seq=stream(e).seq;
  if(!el)return;
  el.onsubmit=async ev=>{
    ev.preventDefault();
    if($('sendNote').disabled)return;
    const p={id:e.id,rev:e.rev,seq,action:$('kind').value,who:$('by').value.trim(),note:$('reason').value.trim()};
    if(!p.who||!p.note||!p.action)return;
    if(!window.confirm('确认以项目负责人本人身份对 '+e.id+' r'+e.rev+' 登记「'+$('kind').selectedOptions[0].text+'」？'))return;
    $('sendNote').disabled=true;
    try{
      const resp=await fetch('/api/intervene',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(p)});
      const out=await resp.json();
      if(!out.ok)throw new Error(out.error);
      notify('已登记，执行人可在 inbox 查看');
      await fetchBoard(true);
      if(modal===e.id && $('drawer').open && stream(e).seq>seq)task(e.id);
    }catch(err){
      if($('noteMsg'))$('noteMsg').textContent=err.message+'。请核对最新记录后再操作。';
      if($('sendNote'))$('sendNote').disabled=false;
    }
  };
}

function select(k, label, arr) {
  return `<select aria-label="${label}" data-filter="${k}"><option value="">${label}</option>${arr.map(s => `<option ${f[k] === s ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`).join('')}</select>`;
}
function bar(placeholder, extra = '') {
  return `<div class="bar"><input type="search" id="query" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(q)}">${extra}${btn('重置', 'reset', '', 'ghost')}</div>`;
}
const chips = (k, labels) => '<div class="tags">' + labels.map((s, i) => btn(esc(s), 'chip', k + '|' + (i ? s : ''), (f[k] || '') === (i ? s : '') ? 'active' : '')).join('') + '</div>';
const filter = (k, v) => !f[k] || f[k] === v;
function paged(rows, make, size = 15) {
  if (!rows.length) return panel(empty('没有匹配记录，请调整筛选条件'));
  const max = Math.ceil(rows.length / size); pg = Math.max(1, Math.min(pg, max));
  const start = (pg - 1) * size;
  return panel(rows.slice(start, start + size).map(make).join('')) + `<div class="pager"><span>共 ${rows.length} 条　${pg} / ${max} 页</span><div class="tools">${pg > 1 ? btn('上一页', 'pg', pg - 1, 'ghost') : ''}${pg < max ? btn('下一页', 'pg', pg + 1, 'ghost') : ''}</div></div>`;
}

const schedule = e => d?.plan?.items?.[e.id];
function planInfo(e, full = false) {
  const x = schedule(e);
  if (!x) return '';
  const tone = x.group === '本批可领' ? 'green' : x.group === '可并行准备' ? 'blue' :
    x.notes.length || x.group === '需跟进' ? 'orange' : '';
  const lines = x.notes.map(esc).concat(x.hints.map(t => '建议 · ' + esc(t)));
  if(x.depth>1) lines.unshift('交付第'+esc(x.depth)+'层');
  const refs = (ids, label) => ids.length ? '<div class="line"><small>'+label+'</small>' +
    ids.map(id => d.tasks[id] ? btn(esc(id)+' · '+esc(stage(d.tasks[id].at(-1))), 'task', id, 'quiet') : tag(id+' 缺失','red')).join('')+'</div>' : '';
  if (!full) return '<div class="planline">'+tag(x.group,tone)+lines.join('　')+'</div>';
  return '<div class="planbox"><div class="line"><b>执行顺序</b>'+tag(x.group,tone)+'</div>' +
    (x.route?['现在做','等待项','验证后'].map((label,j)=>'<p><b>'+label+'</b>　'+esc([x.route.now,x.route.wait,x.route.later][j])+'</p>').join(''):'')+
    refs(x.after,'认领前验证')+refs(x.join,'提交前验证')+refs(x.children,'影响下游')+
    refs([...x.blocked,...x.peers],'路径关联')+lines.map(t=>'<p>'+t+'</p>').join('')+
    (!x.after.length && !x.join.length ? '<small>未登记强制前置。建议仅供协调。</small>' : '')+
    (e.state==='待认领' ? btn('调整前置命令','deps',e.id,'ghost') : '')+'</div>';
}
function planPanel(compact=false) {
  const p=d?.plan;
  if(!p) return '';
  if(p.zones) {
    const zoneRows=Object.entries(p.zones).map(([label,ids])=>{
      const future=label==='完成后推荐';
      const links=ids.map(id=>{
        const item=p.items[id], t=d.tasks[id].at(-1);
        const caption=future ? id+' → '+item.route.later : id;
        return btn(esc(caption),'task',id,'quiet',t.title);
      }).join('') || '<small>暂无</small>';
      const title=esc(label)+' · '+ids.length;
      if(future) return '<details class="planpick"><summary>'+title+'（按来源任务）</summary><div class="line">'+links+'</div></details>';
      return '<div class="planpick"><small>'+title+'</small>'+links+'</div>';
    }).join('');
    return '<section class="box schedule">'+section('执行顺序','tasks')+zoneRows+
      '<div class="fine">建议并行认领按执行与核验分列。核验人须独立，已认领的不再推荐。点任务号查看步骤。'+
      '</div></section>';
  }
  const wait=active.filter(e=>schedule(e)?.waiting.length || schedule(e)?.blocked.length);
  const join=active.filter(e=>schedule(e)?.merging.length && !wait.includes(e));
  const alternatives=active.filter(e=>schedule(e)?.peers.length);
  const pick=(ids,label)=>'<div class="planpick"><small>'+label+' · '+ids.length+'</small>'+
    (ids.length?ids.map(id=>btn(esc(id)+(p.items[id].group==='可并行准备'?' · 先准备':''),'task',id,'quiet',d.tasks[id].at(-1).title)).join(''):'<small>暂无</small>')+'</div>';
  return '<section class="box schedule">'+(compact?section('执行顺序','tasks'): '<div class="boxhead"><h2>执行顺序</h2>'+''+'</div>')+
    pick(p.batch,'建议并行认领')+pick(wait.map(e=>e.id),'等前置或路径')+
    (join.length?pick(join.map(e=>e.id),'提交前汇合'):'')+
    (alternatives.length?pick(alternatives.map(e=>e.id),'路径重叠，择一'):'')+
    (compact?'':'<div class="fine">全局建议，按优先级、建单时间和编号择取互不占用的任务。先准备的任务须等前项验证后提交。点编号查看依赖与下游。</div>')+'</section>';
}

function taskPage() {
  const rows = cur === 'archive' ? all.filter(closed) : active;
  const scopes = cur === 'archive' ? states.slice(6) : [...states.slice(0, 6), '待确认', '已关注'];
  let list = rows.filter(e => match([d.tasks[e.id],stream(e).events], q) && filter('domain', domainLabel(e)) && filter('owner', e.owner || '未分配') && filter('priority', e.priority) && filter('level', grade(e)) && (f.state === '待确认' ? stale(e) : f.state === '已关注' ? saved(e) : filter('state', e.state)));
  const usePlan=cur==='tasks' && d.plan;
  if(usePlan && f.schedule) list=list.filter(e=>schedule(e)?.group===f.schedule);
  if (f.sort==='最近更新') {
    const updated=e=>[e.at,stream(e).events.at(-1)?.at||''].sort().at(-1);
    list.sort((a,b)=>updated(b).localeCompare(updated(a)));
  }
  else if(usePlan && !f.sort) {
    const rank=new Map(d.plan.order.map((id,i)=>[id,i]));
    list.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
  }
  return (usePlan ? planPanel() : '') + chips('domain', ['全部类别', d.project.tracks.T, d.project.tracks.W]) + chips('state', ['全部', ...scopes]) +
    bar('搜索任务号、描述、路径或历史进展', select('owner', '全部负责人', uniq(rows.map(e => e.owner || '未分配'))) + select('priority', '优先级', ['P1', 'P2', 'P3']) + select('level', '风险等级', ['L1', 'L2', 'L3', 'L4']) + (usePlan ? select('schedule','执行条件',uniq(d.plan.order.map(i=>d.plan.items[i].group).filter(g=>g!=='已归档')))+select('sort','执行顺序',['优先级排序','最近更新']) : select('sort','优先级排序',['最近更新']))) +
    paged(list, e => row(e, false, canHumanAct(e) ? btn('人工审核', 'openReview', e.id, 'primary') : ''));
}

function reviewCard(e) {
  const s = stage(e);
  const h = d.tasks[e.id];
  const opts = metaMap[e.id]?.humanOptions || [];
  const cardCls = s === '争议待裁定' ? 'dispute' : (s === '待授权' || expired(e) ? 'urgent' : '');
  const peerHtml = !e.reviewer && e.arbitration
    ? '<p>'+esc(e.arbitration.verdict)+' · '+esc(e.arbitration.who)+'</p><p>'+esc(e.arbitration.note)+'</p><p>'+esc(e.arbitration.evidence)+'</p>'
    : e.reviewer
    ? `<dl class="kv"><dt>独立复核人</dt><dd><b>${esc(e.reviewer)}</b></dd><dt>核验方法</dt><dd>${esc(e.method || '—')}</dd><dt>核对依据</dt><dd>${esc(e.sources || '—')}</dd><dt>未解决问题</dt><dd>${e.major != null ? tag('严重 ' + e.major + ' / 一般 ' + e.minor, (e.major || e.minor) ? 'red' : 'green') : '—'}</dd>${e.specialty ? `<dt>专项方向</dt><dd>${esc(e.specialty)}</dd>` : ''}${e.challenge ? `<dt>边界反例</dt><dd>${esc(e.challenge)}</dd>` : ''}<dt>复核结论</dt><dd>${esc(e.reviewNote || e.conclusion || '—')}</dd></dl>`
    : `<p class="muted">当前无需独立复核记录或尚未完成复核。</p>`;
  const authHtml = e.request
    ? `<div class="strip warn no-gap"><b>申请 r${e.requestRev}：${esc(e.request)}</b><p><b>风险：</b>${esc(e.risk)}</p><p><b>回退：</b>${esc(e.rollback)}</p>${e.until ? `<p><b>单次有效期截止：</b>${esc(e.until)}${expired(e) ? '（已过期）' : ''}</p>` : ''}</div>`
    : `<dl class="kv"><dt>成果版本</dt><dd><span class="mono">${esc(e.version || '—')}</span></dd><dt>交付摘要</dt><dd>${esc(e.result || e.note)}</dd><dt>执行人自检</dt><dd>${esc(e.test || '—')}</dd>${e.selfEvidence ? `<dt>证据定位</dt><dd>${esc(e.selfEvidence)}</dd>` : ''}</dl>`;
  return `<article class="box review-card ${cardCls}">
    <div class="between wrap-row">
      <div class="line">${tag(e.id, 'mono')}${tag(grade(e))}${stageTag(e)}${tag(e.priority)}<span class="muted">r${e.rev} · 执行人：<b>${esc(e.owner || '未分配')}</b> · ${when(e.at, true)}</span></div>
      <div class="tools">${btn('查看完整记录', 'task', e.id, 'ghost')}${opts.length ? btn(icon('shield') + '查看依据与决定', 'openReview', e.id, 'primary') : ''}</div>
    </div>
    <h2 class="task-heading">${esc(e.title)}</h2>
    <p class="muted">验收要求：${esc(h[0].note)}</p>
    ${stream(e).escalate||stream(e).hold||arbLate(e)?incident(e):''}
    <div class="review-grid">
      <div class="review-panel"><h4>${e.request ? '操作授权申请详情' : '执行人交付与自检'}</h4>${authHtml}</div>
      <div class="review-panel"><h4>${e.request ? '申报写入范围（' + e.files.length + ' 项）' : '独立交叉核验报告'}</h4>${e.request ? files(e) : peerHtml}</div>
    </div>
  </article>`;
}

function hub() {
  const selected = queueDefs.find(x => x[0] === f.queue) || queueDefs[0];
  const rows = all.filter(selected[1]);
  const filtered = rows.filter(e => match([d.tasks[e.id],stream(e).events], q) && filter('level', grade(e)) && filter('phase', stage(e)) && filter('owner', e.owner || '未分配'));
  const isMyQueue = selected[0] === '我的待办' || selected[0] === '争议中心' || selected[0] === '待回填';
  return '<div class="tags">' + queueDefs.map(x => btn(x[0] + ' ' + all.filter(x[1]).length, 'queue', x[0], x === selected ? 'active' : '')).join('') + '</div>' +
    `<div class="strip">${selected[2]}　${''}</div>` +
    bar('任务号、方法、复核人或证据', select('level', '风险等级', ['L1', 'L2', 'L3', 'L4']) + select('phase', '核验阶段', uniq(rows.map(stage))) + select('owner', '执行人', uniq(rows.map(e => e.owner || '未分配')))) +
    (filtered.length
      ? (isMyQueue ? filtered.map(reviewCard).join('') : paged(filtered, e => row(e, false, canHumanAct(e) ? btn('人工审核', 'openReview', e.id, 'primary') : '')))
      : panel(empty(rows.length ? '没有符合筛选条件的记录' : '本栏暂无事项')));
}

function seatCard(seat) {
  const {name,duty,members,roles,current,tasks} = seat;
  const color = roles.includes('执行负责') ? '' : roles.includes('人工终审') ? 'lead' : 'peer';
  const initial = duty ? name.split('-')[1].slice(0,2) : name.slice(0,2).toUpperCase();
  const activeRows = current.map(id => {
    const task = d.tasks[id]?.at(-1);
    if (!task) return '';
    const names = members.filter(m => m.ownedActive.includes(id) || m.reviewActive.includes(id)).map(m => m.name);
    return btn(`<span class="mono">${esc(id)}</span> ${esc(task.title)}<small>${esc(names.join('、'))} · ${esc(stage(task))}</small>`, 'task', id, 'seat-job');
  }).join('');
  const signatures = duty
    ? `<details data-seat="members-${esc(name)}"><summary>原署名 · ${members.length}</summary>${members.map(m => btn(esc(m.name),'signature',m.name,'quiet')).join('')}</details>` : '';
  const jobs = activeRows ? `<details data-seat="jobs-${esc(name)}"><summary>在办 / 在核 · ${current.length}</summary>${activeRows}</details>` : '<small>暂无在办或在核任务</small>';
  return `<section class="box seat-card">
    <div class="expert-title"><span class="expert-avatar ${color}">${esc(initial)}</span><h2>${esc(name)}</h2></div>
    <p>${esc(duty || roles.join(' · '))}</p>
    <div class="seat-info">${jobs}${signatures}</div>
    <div class="between"><span>参与任务 <b>${tasks.length}</b> 项</span>
      ${btn('查看明细 →','seatDetail',name,'textlink')}</div>
  </section>`;
}
function team() {
  const roleFilter = f.role || '';
  const roles = ['执行负责','独立核验','协调建单','整改贡献','关联提交','第三方仲裁','人工终审'];
  const exact = normIdent(q);
  const lookupName = exact && experts.some(ex => normIdent(ex.name) === exact);
  const filtered = experts.filter(ex => {
    if (f.signature && normIdent(ex.name) !== normIdent(f.signature)) return false;
    if (roleFilter === '当前在办/在核' && (ex.ownedActive.length + ex.reviewActive.length) === 0) return false;
    if (roles.includes(roleFilter) && !ex.roles.includes(roleFilter)) return false;
    if (f.seat && expertSeat(ex).name !== f.seat) return false;
    if (!q.trim()) return true;
    if (lookupName) return normIdent(ex.name) === exact || (!f.view && normIdent(expertSeat(ex).name) === exact);
    const taskObjs = [...ex.ownedActive, ...ex.ownedClosed, ...ex.reviewActive, ...ex.reviewDone, ...ex.decided, ...ex.links.map(l=>l.id)].map(tid => d.tasks[tid]?.at(-1));
    const seat = expertSeat(ex);
    return match([seat.name, seat.duty, ex, taskObjs], q);
  });
  const controls = chips('view', ['按席位','按原署名']) +
    bar('搜索席位、原署名、任务号或文件', select('role','全部角色',['当前在办/在核', ...roles])) +
    (f.signature || f.seat ? btn(esc(f.signature || f.seat)+' ×','clearMember','','quiet','清除席位或署名筛选') : '');
  if (!f.view) {
    const groups = groupSeats(filtered);
    return controls + `<div class="strip">席位按分工汇总，参与任务按筛选结果去重。点击明细查看原署名、职责和核验记录。</div>` +
      (groups.length ? `<div class="seat-grid">${groups.map(seatCard).join('')}</div>` : empty('没有匹配的席位'));
  }
  const roleColor = r => ({ '执行负责': 'green', '独立核验': 'blue', '第三方仲裁':'purple','人工终审': 'purple', '协调建单': '' })[r] || '';
  const taskMiniRow = (tid, roleTag) => {
    const e = d.tasks[tid]?.at(-1);
    if (!e) return '';
    return `<div class="row">${btn(stageTag(e) + `<div class="grow"><div class="title clip">${esc(e.title)}</div><div class="line sub"><span class="mono">${esc(e.id)}</span>${tag(grade(e))}${tag(roleTag, roleColor(roleTag))}<span>r${e.rev}</span><span>${when(e.at)}</span></div></div>`, 'task', e.id)}${btn(icon('right'), 'task', e.id, 'muted', '查看详情')}</div>`;
  };
  return controls +
    `<div class="tiles">${filtered.map(ex => {
      const avatarCls = ex.roles.includes('人工终审') && !ex.roles.includes('执行负责') ? 'lead' : (!ex.roles.includes('执行负责') && ex.roles.includes('独立核验') ? 'peer' : '');
      const initial = esc(ex.name.slice(0, 2).toUpperCase());
      const activeOwnedHtml = ex.ownedActive.length
        ? `<div class="expert-sec-label"><span>在办负责任务</span><span>${ex.ownedActive.length} 项</span></div>` +
          ex.ownedActive.map(tid => {
            const e = d.tasks[tid].at(-1);
            return taskMiniRow(tid, '执行负责') + `<details><summary>申报文件 · ${e.files.length}</summary>${files(e)}</details>`;
          }).join('')
        : '';
      const activeReviewHtml = ex.reviewActive.length
        ? `<div class="expert-sec-label"><span>正在核验或仲裁</span><span>${ex.reviewActive.length} 项</span></div>` + ex.reviewActive.map(tid => taskMiniRow(tid, d.tasks[tid].some(v=>v.action==='arb-take' && normIdent(v.who)===normIdent(ex.name))?'第三方仲裁':'独立核验')).join('')
        : '';
      const doneReviewHtml = ex.reviewDone.length
        ? `<div class="expert-sec-label"><span>核验和仲裁记录</span><span>${ex.reviewDone.length} 项</span></div>` + ex.reviewDone.map(tid => taskMiniRow(tid, d.tasks[tid].some(v=>v.action==='arb-take' && normIdent(v.who)===normIdent(ex.name))?'第三方仲裁':'独立核验')).join('')
        : '';
      const decidedHtml = ex.decided.length
        ? `<div class="expert-sec-label"><span>人工审批 / 终审记录</span><span>${ex.decided.length} 项</span></div>` + ex.decided.map(tid => taskMiniRow(tid, '人工终审')).join('')
        : '';
      const closedOwnedHtml = ex.ownedClosed.length
        ? (ex.ownedActive.length || ex.reviewActive.length
          ? `<details><summary>已办负责任务（${ex.ownedClosed.length} 项）</summary>${ex.ownedClosed.map(tid => taskMiniRow(tid, '执行负责')).join('')}</details>`
          : `<div class="expert-sec-label"><span>已办负责任务</span><span>${ex.ownedClosed.length} 项</span></div>` + ex.ownedClosed.map(tid => taskMiniRow(tid, '执行负责')).join(''))
        : '';
      return `<section class="box expert-card">
        <div class="expert-head">
          <div class="between team-top">
            <div class="expert-title">
              <span class="expert-avatar ${avatarCls}">${initial}</span>
              <div>
                <h2 class="name-title">${esc(ex.name)}</h2>
                ${expertSeat(ex).duty ? '<small>所属席位　'+esc(expertSeat(ex).name)+'</small>' : ''}
                <div class="line roles-line">${ex.roles.map(r => tag(r, roleColor(r))).join('')}</div>
              </div>
            </div>
            <small>最近 ${when(ex.lastAt)}</small>
          </div>
        </div>
        <div class="expert-metrics">
          <div class="metric-cell"><strong>${ex.ownedActive.length}</strong><span>在办负责</span></div>
          <div class="metric-cell"><strong>${ex.reviewActive.length}</strong><span>核验跟进</span></div>
          <div class="metric-cell"><strong>${ex.reviewDone.length + ex.decided.length}</strong><span>已核验/终审</span></div>
          <div class="metric-cell"><strong>${ex.ownedClosed.length}</strong><span>已办归档</span></div>
        </div>
        ${ex.stats && (ex.stats.reviews||ex.stats.reports)?`<div class="arb-stats">核验 ${ex.stats.reviews} 轮 · 退修 ${ex.stats.returns} 轮 · 争议 ${ex.stats.disputes} 轮 · 仲裁 ${ex.stats.reports} 次
        <br>本人退修意见经仲裁保留 ${ex.stats.upheld} 项，未保留 ${ex.stats.removed} 项</div>`:''}
        <div class="expert-body">${activeOwnedHtml}${activeReviewHtml}${ex.links.map(item=>taskMiniRow(item.id,item.role+' · r'+item.rev)).join('')}${doneReviewHtml}${decidedHtml}${closedOwnedHtml || (!activeOwnedHtml && !activeReviewHtml && !doneReviewHtml && !decidedHtml && !ex.links.length ? `<div class="pad muted">已建单 ${ex.createdCount} 项，累计登记 ${ex.eventCount} 条动态。</div>` : '')}</div>
      </section>`;
    }).join('') || empty('没有匹配的专家记录')}</div>`;
}

function arbitrationPanel(e) {
  const a=arbData(e), r=a.report, b=a.baseline;
  if(!a.rounds?.length) return '';
  const kept=new Set(r?.keep||[]);
  const last=a.rounds.at(-1);
  const rows=a.rounds.map((x,j)=>`<details ${x===last?'open':''}>
    <summary>第 ${j+1} 轮 · r${x.rev}　${esc(x.who)}　${x.issues.length} 项</summary>
    <p class="muted">${esc(x.version)} · ${when(x.at,true)}</p>
    ${x.issues.map(t=>`<div class="arb-issue">
      <div class="line"><b>${esc(t.id)}</b>${tag(t.severity,t.severity==='严重'?'red':'orange')}${tag(t.kind)}
      ${r?.returnRev===x.rev && r.verdict!=='证据不足'?tag(kept.has(t.id)?'保留整改':'移出本次清单',kept.has(t.id)?'orange':'blue'):''}</div>
      <p>${esc(t.text)}</p></div>`).join('')}
    ${x.response?`<details><summary>整改重提 r${x.response.rev} · 查看对照依据</summary>
      <p>${esc(x.response.note)}</p><p>复测　${esc(x.response.test)}</p><p>证据　${esc(x.response.evidence)}</p></details>`:''}
    </details>`).join('');
  return `<section class="arbitration">
    <div class="line"><h3>退修与仲裁</h3>${tag('本周期退修 '+a.count+' 轮') }${inArb(e)?tag(stateText(e),'orange'):''}</div>
    ${b?`<details><summary>首提验收标准 · r${b.rev} · ${esc(b.level)}</summary><p>${esc(b.requirements)}</p><p>${esc(b.files.join('、'))}</p></details>`:''}
    ${inArb(e)?`<p>${a.reserved?'在途核验人 '+esc(a.reserved)+' 请本人转入仲裁或先释放认领。':e.arbiter?'仲裁人　'+esc(e.arbiter):'等待第三位独立专家认领。'}</p>
      <p>须回避　${esc(a.excluded.join('、'))}</p><small>${when(a.due,true)} 到期提醒，超时由负责人协调。</small>
      <div class="tools">${copy('awb brief '+e.id,'复制核对命令') }
      ${copy('awb peer','复制仲裁入口命令')}</div>
      <p class="muted">本人在交互终端选择 ${esc(e.id)}，可用操作　${esc(metaMap[e.id].peerOptions.join(' / '))}。仲裁后仍须独立核验。</p>`:''}
    ${r?`<div class="strip"><b>第三方意见　${esc(r.verdict)} · ${esc(r.who)} · r${r.rev}</b>
      <p>${esc(r.note)}</p><p>方法　${esc(r.method)}</p><p>证据　${esc(r.evidence)}</p>
      ${r.challenge?`<p>${esc(r.specialty)} · ${esc(r.challenge)}</p>`:''}
      <b>${r.verdict==='证据不足'?'等待人工裁定或查看后续决定':'冻结整改清单　'+esc(r.keep.join('、')||'无保留项')}</b></div>`:''}
    ${rows}</section>`;
}

function qaDetail(e) {
  const s = stage(e);
  const meta = [
    ['成果版本', e.version], ['执行人自检', e.test ? '已登记' : ''], ['来源定位', e.selfEvidence],
    ['独立复核人', e.reviewer], ['核验方法', e.method], ['核验依据', e.sources],
    ['专项方向', e.specialty], ['反例与边界', e.challenge],
    ['未解决问题', e.major != null ? `严重 ${e.major} 项，一般 ${e.minor} 项` : ''], ['复核意见', e.reviewNote],
    ['裁定或终审人', e.decider], ['人工意见', e.decision], ['结论', e.conclusion],
  ].filter(x => x[1] != null && x[1] !== '');
  return `<h3>核验记录</h3><div class="line">${tag(grade(e))}${stageTag(e)}${tag('退修 ' + (e.returns || 0) + ' 次')}${tag((grade(e)==='L2' && e.human) || grade(e)==='L4' ? '需人工终审' : '无需常规终审')}</div>
  ${meta.map(([k, v]) => `<div class="file"><small>${k}</small>${esc(v)}</div>`).join('')}
  <div class="tools">${(peer(e) || s === '自检归档') ? copy('awb peer', '复制交叉核验命令') : ''}${''}</div>`;
}

function buildReviewWidget(e, allowWithdraw = false) {
  const m = metaMap[e.id] || {};
  const opts = [...(m.humanOptions || [])];
  if (allowWithdraw && m.canWithdraw && !opts.includes('withdraw')) opts.push('withdraw');
  if (!opts.length) return '';
  if (reviewState.id !== e.id || !opts.includes(reviewState.action)) {
    reviewState = { id: e.id, action: '', submitting: false };
  }
  const act = reviewState.action;
  if(!act) return `<div class="review-box" id="reviewBox"><h3>负责人决定</h3><p>核对上方证据后选择处理方式。仍有疑问时，可先要求补证。</p><div class="decision-grid">${opts.map(op=>btn(esc(actionMeta[op].label),'pickAction',op,'decision-card '+actionMeta[op].cls)).join('')}</div></div>`;
  const info = actionMeta[act];
  const expectedToken = `${act} ${e.id} ${e.rev}`;
  let rememberedWho = '';
  try { rememberedWho = sessionStorage.getItem('agentRelayLeadName') || ''; } catch {}
  return `<div class="review-box" id="reviewBox">
    <h3>${icon('shield')}负责人决定</h3>
    <p class="muted review-notice">仅对本次具体决定留痕，执行人和复核人各自保留交付与证据责任。</p>
    <div class="decision-grid">${opts.map(op => {
      const am = actionMeta[op];
      return `<button type="button" class="decision-card ${am.cls} ${op === act ? 'selected' : ''}" data-do="pickAction" data-arg="${op}">
        <strong>${esc(am.label)}</strong><span>${esc(am.desc)}</span>
      </button>`;
    }).join('')}</div>
    <form id="reviewForm" autocomplete="off">
      <label for="revWho">项目负责人本人署名（须独立于本任务历任执行人${e.reviewer ? '及本轮复核人 ' + esc(e.reviewer) : ''}）</label>
      <input id="revWho" required placeholder="例如：Morgan" value="${esc(rememberedWho)}">
      <div id="whoWarn"></div>

      <label for="revNote">决定理由与限制说明</label>
      <textarea id="revNote" rows="3" required placeholder="请写明核对结论、限制条件或退修修改项"></textarea>

      <label for="revConfirm">安全二次确认词（防误触，须与右侧完全一致）</label>
      <div class="token-row">
        <span class="token-pill">${esc(expectedToken)}</span>
        ${copy(expectedToken, '复制确认词')}
      </div>
      <input id="revConfirm" required placeholder="请输入或粘贴：${esc(expectedToken)}">

      <label class="check-confirm">
        <input type="checkbox" id="revCheck">
        <span>我确认以项目负责人本人身份核实当前版本 <b>${esc(e.id)} r${e.rev}</b> 对应的决定范围，执行「<b>${esc(info.label)}</b>」。</span>
      </label>

      <div id="revFeedback"></div>
      <div class="tools decision-buttons">
        <button type="submit" id="revSubmit" class="${info.cls === 'danger' ? 'danger-btn' : 'primary'}">确认提交「${esc(info.label)}」</button>
      </div>
    </form>
  </div>`;
}

function wireReviewForm(e) {
  const seq=stream(e).seq;
  const form = $('reviewForm');
  if (!form) return;
  const m = metaMap[e.id] || {};
  const blockedOwners = new Set((m.ownersHistory || []).map(normIdent));
  const linked = new Set(d.tasks[e.id].filter(x=>x.action==='link-fix').flatMap(x=>x.fixLink.excluded).map(normIdent));
  const blockedReviewer = normIdent(e.reviewer || '');
  const expectedToken = `${reviewState.action} ${e.id} ${e.rev}`;
  const validateLive = () => {
    const who = $('revWho').value.trim();
    const whoNorm = normIdent(who);
    let warn = '';
    if (whoNorm && blockedOwners.has(whoNorm)) warn = '该署名是本任务历任执行人，按协议不得自批或自审。';
    else if (whoNorm && d.tasks[e.id].some(x=>x.action==='arb-take' && normIdent(x.who)===whoNorm)) warn='仲裁人不能代替项目负责人决定。';
    else if (['signoff','revise','resolve'].includes(reviewState.action) && linked.has(whoNorm)) warn = '整改执行人和关联提交人不得自审或终审。';
    else if (reviewState.action==='signoff' && staleSource(e)) warn = '来源版本已变，请退修后重新关联。';
    else if (whoNorm && blockedReviewer && ['signoff', 'revise', 'resolve'].includes(reviewState.action) && whoNorm === blockedReviewer) {
      warn = '终审或裁定人须独立于本轮独立复核人（' + e.reviewer + '）。';
    }
    $('whoWarn').innerHTML = warn ? `<div class="alert-err">${esc(warn)}</div>` : '';
    const ok = !warn && who && $('revNote').value.trim() && $('revConfirm').value.trim() === expectedToken && $('revCheck').checked && !reviewState.submitting;
    $('revSubmit').disabled = !ok;
  };
  form.oninput = validateLive;
  form.onchange = validateLive;
  validateLive();

  form.onsubmit = async ev => {
    ev.preventDefault();
    validateLive();
    if ($('revSubmit').disabled || $('drawer').dataset.stale==='1') return;
    if (reviewState.submitting) return;
    const who = $('revWho').value.trim();
    const note = $('revNote').value.trim();
    const confirmVal = $('revConfirm').value.trim();
    reviewState.submitting = true;
    $('revSubmit').disabled = true;
    $('revSubmit').textContent = '正在校验并写入事件…';
    $('revFeedback').innerHTML = '';
    try {
      try { sessionStorage.setItem('agentRelayLeadName', who); } catch {}
      const resp = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf },
        body: JSON.stringify({ id: e.id, rev: e.rev, seq, action: reviewState.action, who, note, confirm: confirmVal }),
      });
      const res = await resp.json();
      if (!resp.ok || !res.ok) {
        $('revFeedback').innerHTML = `<div class="alert-err">${esc(res.error || '提交失败')}</div>`;
        reviewState.submitting = false;
        $('revSubmit').textContent = '确认提交「' + actionMeta[reviewState.action].label + '」';
        validateLive();
        return;
      }
      ++polling;
      if (res.board) applyPayload(res.board, true);
      else {notify('决定已记录，请刷新后核对，勿重复提交');return;}
      reviewState.submitting = false;
      const evObj = res.event;
      const revFile = B + '.agentrelay/tasks/' + evObj.id + '/' + String(evObj.rev).padStart(5, '0') + '.json';
      notify(`已登记 ${evObj.id} r${evObj.rev} · ${res.phase}`);
      task(evObj.id, false, `<div class="alert-ok"><b>审核决定已生效：</b>${esc(evObj.id)} r${evObj.rev}（${esc(res.level)} · ${esc(res.phase)}）· 登记版本 ${fileLink(String(evObj.rev).padStart(5, '0') + '.json', revFile)}</div>`);
    } catch (err) {
      $('revFeedback').innerHTML = `<div class="alert-err">网络或服务异常：${esc(err.message || err)}</div>`;
      reviewState.submitting = false;
      $('revSubmit').textContent = '确认提交「' + actionMeta[reviewState.action].label + '」';
      validateLive();
    }
  };
}

function show(title, html, key = '') {
  modal = key;
  $('drawer').dataset.stale='';
  $('notice').textContent = '';
  $('dtitle').textContent = title;
  $('detail').innerHTML = html;
  if (!$('drawer').open) $('drawer').showModal();
  $('drawer').scrollTop = 0;
}

const verifiedSource=s=>s?.state==='已办' && s.phase==='已验证' && s.verified===true &&
  s.major===0 && s.minor===0 && s.owner && s.reviewer && s.version;
const staleSource=e=>e.fixLink?.sources.some(ref=>{
  const current=d.tasks[ref.id]?.at(-1);
  return !verifiedSource(current) || current.rev!==ref.rev || current.version!==ref.version;
});
function attribution(roster,tasks){
  const people=roster.map(x=>({...x,roles:[...x.roles],links:[]}));
  const index=new Map(people.map(x=>[normIdent(x.name),x]));
  for(const history of Object.values(tasks)) for(const x of history){
    if(x.action!=='link-fix') continue;
    const add=(name,role)=>{
      const person=index.get(normIdent(name));
      if(!person) return;
      if(!person.roles.includes(role)) person.roles.push(role);
      person.links.push({id:x.id,rev:x.rev,role});
    };
    add(x.who,'关联提交');
    add(x.fixLink.sources.at(-1).owner,'整改贡献');
  }
  return people;
}
function linkPanel(e){
  const backlinks=all.filter(item=>item.fixLink?.sources.some(ref=>ref.id===e.id));
  const related=backlinks.length?'<h3>关联此成果的任务</h3><div class="tools">'+backlinks.map(x=>btn(esc(x.id+' · '+stage(x)),'task',x.id,'ghost')).join('')+'</div>':'';
  const link=e.fixLink;
  if(!link) return related;
  return related+`<h3>关联整改 · 原退修 r${link.returnRev}</h3>
    <p>${esc(link.reason)}</p>
    <div class="strip">原负责人　${esc(e.owner)}　·　实际修复　${esc(link.sources.at(-1).owner)}　·　关联提交　${esc(link.submittedBy)}</div>
    ${link.sources.map(ref=>`<div class="tools">${btn(esc(ref.id+' r'+ref.rev),'task',ref.id,'ghost')}<span>${esc(ref.version)}　来源复核　${esc(ref.reviewer)}</span></div>`).join('')}
    ${staleSource(e)?'<p class="strip warn">来源版本已变化。请核对历史版本，待核任务须退修后重新关联。</p>':''}`;
}


function deltaPanel(history) {
  const task = history.at(-1);
  const submitted = history.findLast(x=>['submit','link-fix'].includes(x.action));
  const info = submitted?.delta;
  return '<section class="card"><h3>提交差异与交接</h3>' +
    (info ? '<p>'+esc(info.mode)+'核验 · '+esc(info.check)+'</p><p>'+esc(info.impact)+'</p>'+
    '<details><summary>变化路径 · '+info.changed.length+'</summary>'+
    info.changed.map(p=>'<div>'+esc(p)+'</div>').join('')+'</details>' : '')+
    copy('awb handoff '+task.id,'交接命令')+'</section>';
}
function task(id, focusReview = false, bannerHtml = '') {
  const h = d.tasks[id], e = h.at(-1);
  reviewState={id,action:'',submitting:false};
  const m = metaMap[id] || {};
  const msg = expired(e) ? '授权已过期，不可开始执行。请核对实际执行情况并回填，或由负责人撤销。' : ({
    '待授权': '可直接通过下方 Web 人工审核面板批准（24h 限一次）或驳回。',
    '已批准待回填': '执行人应核对最新批准与期限并回填；未执行前负责人可在下方撤销。',
    '待交叉核验': '独立专家请使用 CLI 或「awb peer」认领（take）。',
    '核验中': '已认领的独立复核人请登记核验结论。',
    '待人工终审': '独立复核已通过，请项目负责人直接在下方 Web 面板完成终审通过或退修。',
    '争议待裁定': '请项目负责人直接在下方 Web 面板裁定重核或退回修订。',
    '退修中': '原负责人可自行修订重交。已有其他任务修复时，可关联已验证成果，由独立专家核对原退修意见。',
  })[stage(e)];
  const hasDirectReview = (m.humanOptions || []).length > 0;
  const withdrawSection = m.canWithdraw && !hasDirectReview
    ? `<details class="danger-zone"><summary class="danger-link">高风险管理入口：撤回本任务（仅限任务已停止/作废）</summary>${buildReviewWidget(e, true)}</details>`
    : '';
  show(
    '任务详情 · ' + id,
    `${bannerHtml}
    <div class="line">${domainTag(e)}${tag(e.state)}${stageTag(e)}${tag(grade(e))}${tag(e.priority)}<small>r${e.rev}　${esc(e.owner || '未分配')} · ${when(e.at, true)}</small>${star(e)}</div>
    <h2>${esc(e.title)}</h2>
    <div id="discussionPanel">${discussionPanel(e)}</div>
    ${planInfo(e,true)}
    ${deltaPanel(h)}
    <div class="tools">${copy(id, '任务号')}${copy('awb show ' + id, '查看命令')}${!closed(e) && !inReview(e) && (e.owner || !schedule(e)?.waiting.length && !schedule(e)?.blocked.length) ? btn(e.owner ? '登记进展命令' : '认领任务命令', 'compose', id, 'ghost') : ''}</div>
    ${msg ? `<div class="strip ${expired(e) ? 'warn' : ''}">${msg}</div>` : ''}
    <h3>验收要求</h3><p>${esc(h[0].note)}</p>
    ${arbitrationPanel(e)}
    ${linkPanel(e)}
    ${!inArb(e) && e.fix && e.state==='进行中' && ['return','revise','update','arb-report'].includes(e.action) && grade(e)!=='L1' ?
      (held(e)||stream(e).ask||stream(e).escalate?'<p>请先处理暂停、补证或待指导事项。</p>':btn('关联整改','linkFix',id,'primary')):''}
    ${e.request ? `<div class="strip warn"><b>申请 r${e.requestRev}　${esc(e.request)}</b><p>风险　${esc(e.risk)}</p><p>回退　${esc(e.rollback)}</p>${e.until ? '<p>限一次 · 截止 ' + esc(e.until) + '</p>' : ''}</div>` : ''}
    ${e.result ? `<h3>交付与验证</h3><p>${esc(e.result)}</p><p class="muted">${esc(e.test)}</p>` : ''}
    ${qaDetail(e)}
    ${contact(e)}
    <details><summary>写入范围 · ${e.files.length} 项</summary>${files(e)}</details>
    ${hasDirectReview ? buildReviewWidget(e, false) : ''}
    ${withdrawSection}
    <h3>完整记录 · ${h.length}</h3><div class="timeline">${h.slice().reverse().map(x => eventLine(x, true)).join('')}</div>`,
    id
  );
  wireContact(e);
  wireReviewForm(e);
}

function records() {
  if (cur === 'log') {
    return bar('搜索时间、人员、任务、进展', select('who', '全部操作人', uniq(events.map(e => e.who)))) +
      paged(events.filter(e => filter('who', e.who) && match([e, verbs[e.action]], q)),
        e => `<div class="row">${btn(tag(verbs[e.action] || e.action) + `<div class="grow"><small>${when(e.at, true)} · ${esc(e.who)} · ${esc(e.id)} r${e.rev}</small><h3>${esc(e.title)}</h3><p>${esc(e.note)}</p></div>`, 'task', e.id)}</div>`);
  }
}
function globalSearch() {
  const s = $('lookup').value.trim();
  const groups = [
    ['tasks', active.filter(e => match(d.tasks[e.id], s)).map(e => [e.id, e.title])],
    ['team', seats.filter(seat => match(seat, s)).map(seat => [seat.name, seat.duty || seat.roles.join(' · ')])],
    ['archive', all.filter(e => closed(e) && match(d.tasks[e.id], s)).map(e => [e.id, e.title])],
  ];
  $('hits').innerHTML = !s
    ? '<p class="pad muted">输入任务编号、标题或署名。支持多个关键词。</p>'
    : groups.filter(([, r]) => r.length).map(([k, r]) =>
      `<h3>${names[k]} · ${r.length}</h3>` +
      r.slice(0, 6).map(([id, name]) => btn(tag(id) + '<span class="clip">' + esc(name) + '</span>', ['tasks', 'archive'].includes(k) ? 'task' : k, id, 'hit')).join('') +
      (r.length > 6 ? btn('查看全部匹配', 'results', k, 'textlink') : '')
    ).join('') || empty('未找到匹配结果');
}

function composeLink(id){
  const e=d.tasks[id].at(-1);
  const editing=e.action==='update'||stream(e).last?.action==='pulse';
  const sources=all.filter(s=>verifiedSource(s) && s.id!==id && !staleSource(s) && !s.fixLink?.sources.some(ref=>ref.id===id));
  show(id+' · 关联整改',`<div class="strip">保留原负责人 ${esc(e.owner)}。${editing?'修订中请由原负责人提交。':''}关联后进入独立复核，沿用 ${grade(e)} 验收条件。</div>
    <h3>退修依据</h3><p>${esc(e.decision||e.reviewNote||e.note)}</p>
    ${sources.length?`<form id="composer">
    <label for="fixSource">已验证的来源成果</label><select id="fixSource" required><option value="">请选择来源与版本</option>${sources.map(s=>`<option value="${esc(s.id)}">${esc(s.id+' r'+s.rev+' · '+s.title+' · '+s.owner+' · '+s.version)}</option>`).join('')}</select>
    <label for="linkWho">本人署名</label><input id="linkWho" required>
    <label for="linkNote">逐项对应退修意见，说明修复内容</label><textarea required id="linkNote"></textarea>
    <label for="linkEvidence">证据所在位置</label><textarea required id="linkEvidence"></textarea>
    <label for="linkTest">复测结果与未核范围</label><textarea required id="linkTest"></textarea>
    <div class="tools"><button class="primary" type="submit">生成关联命令</button></div><div id="out"></div></form>`:'暂无可用的已验证成果。'}`,id);
  if(!sources.length) return;
  const form=$('composer');
  form.oninput=()=>{$('out').innerHTML='';};
  form.onsubmit=event=>{
    event.preventDefault();
    const src=sources.find(x=>x.id===$('fixSource').value);
    const error=msg=>{$('out').textContent=msg;};
    if(!src) return error('请选择已验证的来源。');
    if($('drawer').dataset.stale==='1'||d.tasks[id].at(-1).rev!==e.rev||d.tasks[src.id]?.at(-1).rev!==src.rev||staleSource(src))
      return error('任务、进展或来源已变化，请重新打开详情。');
    const who=$('linkWho').value.trim();
    if(editing && normIdent(who)!==normIdent(e.owner)) return error('请由正在修订的负责人提交。');
    const args=['link-fix',id,'-r',String(e.rev),'--source',src.id,'--source-rev',String(src.rev),'-u',who,
      '-m',$('linkNote').value.trim(),'--evidence',$('linkEvidence').value.trim(),'--test',$('linkTest').value.trim()];
    const command=psCommand(args);
    if(!command) return error('请补齐内容，避免英文双引号、弯引号和控制字符。');
    $('out').innerHTML='<p>在项目根目录 PowerShell 执行后才会送核。</p><pre>'+esc(command)+'</pre>'+copy(command,'关联命令');
  };
}
function psCommand(args){
  if(args.some(a=>!a||/["“”‘’‚‛„‟\u0000-\u001f]/.test(a.replace(/[\r\n]/g,'')))) return '';
  return 'awb '+args.map(a=>"'"+a.replace(/[\r\n]+/g,' ').replaceAll("'","''")+"'").join(' ');
}
function compose(id, editing=false) {
  const e = id ? d.tasks[id].at(-1) : null;
  const nextT = nextTaskId('T'), nextW = nextTaskId('W');
  const field = (key, label, v = '') => `<label for="${key}">${label}</label><input id="${key}" required value="${esc(v)}" autocomplete="off">`;
  show(e ? id + ' · ' + e.title : '新建任务命令', `<div class="strip">在项目根目录 PowerShell 执行生成的命令。先核对署名和路径。</div>
  <form id="composer">${editing ? '<p>仅建单人可修改待认领任务。下方列出完整关系，全部留空即清除。请注明原因。</p>' : e ? (e.owner ? '<label for="op">操作</label><select id="op"><option value="update">更新进展</option><option value="block">报告受阻</option></select>' : '<p>认领当前任务 r' + e.rev + '</p>') : '<label for="taskDomain">任务类别（编号自动对应）</label><select id="taskDomain"><option value="T" selected>'+esc(d.project.tracks.T)+'（T### · 下号 ' + esc(nextT) + '）</option><option value="W">'+esc(d.project.tracks.W)+'（W### · 下号 ' + esc(nextW) + '）</option></select>' + field('ident', '任务编号', nextT) + field('subject', '标题') + '<label for="prio">优先级</label><select id="prio"><option>P1</option><option selected>P2</option><option>P3</option></select><label for="level">风险等级</label><select id="level"><option value="L1">L1 常规 · 自检归档与抽查</option><option selected value="L2">L2 一般 · 独立核验</option><option value="L2H">L2 一般 · 加人工终审</option><option value="L3">L3 重要 · 独立核验通过归档</option><option value="L4">L4 关键 · 专项核验与终审</option></select>'}
  ${(!e || editing) ? '<label for="preStart">认领前须已验证 · 可选</label><input id="preStart" placeholder="任务号，如 T101 或 W101，多个用逗号分隔" value="'+esc((e?.after||[]).join(', '))+'"><label for="preSend">可并行准备，提交前须已验证 · 可选</label><input id="preSend" placeholder="任务号，多个用逗号分隔" value="'+esc((e?.join||[]).join(', '))+'">' : ''}
  ${field('who', '本人署名', e?.owner || '')}
    <small>沿用本人署名，不同协作者请使用不同署名。</small>
  <label for="note">${editing ? '变更原因' : e ? '进展或计划' : '交付范围与验收要求'}</label><textarea id="note" rows="3" required></textarea>
  ${!e ? '<label for="scope">写入路径 · 相对根目录，每行一个，留空表示只读</label><textarea id="scope" rows="3"></textarea>' : '<h3>沿用已申报范围</h3>' + files(e)}
  <div class="tools"><button type="submit" class="primary">生成登记命令</button></div><div id="out"></div></form>`, id || 'new');
  const form = $('composer');
  if (!e) $('level').value=d.project.default_level;
  if (!e && $('taskDomain')) {
    $('taskDomain').onchange = () => {
      const pref = $('taskDomain').value === 'W' ? 'W' : 'T';
      $('ident').value = pref === 'W' ? nextW : nextT;
      $('out').innerHTML = '';
    };
  }
  form.oninput = () => { $('out').innerHTML = ''; };
  form.onsubmit = ev => {
    ev.preventDefault();
    const val = k => $(k).value.trim();
    const key = e ? id : val('ident'), who = val('who'), op = editing ? 'deps' : e ? (e.owner ? val('op') : 'claim') : 'new';
    const args = [op, key, '-u', who, '-m', val('note')];
    const fail = msg => { $('out').innerHTML = '<div class="strip warn">' + esc(msg) + '</div>'; };
    if (e && d.tasks[id].at(-1).rev !== e.rev) return fail('版本已变化，请重新打开任务。');
    if (e?.owner && who !== e.owner) return fail('只有原负责人可更新。');
    if(!e || editing) {
      const used=new Set();
      for (const [name,opt] of [['preStart','--after'],['preSend','--join']]) {
        for(const ref of val(name).toUpperCase().split(/[,，\s]+/).filter(Boolean)) {
          if(ref===key || !Object.hasOwn(d.tasks,ref) || used.has(ref)) return fail('请核对前置任务号，不能重复、缺失或指向自己。');
          used.add(ref); args.push(opt,ref);
        }
      }
      if(editing && !used.size) args.push('--clear-deps');
    }
    if (e) args.push('-r', String(e.rev));
    else {
      if (!/^[TW]\d{3,8}(-[A-Z0-9]+)?$/.test(key) || d.tasks[key]) return fail('请使用未占用的任务编号：T 类如 ' + nextT + '，W 类如 ' + nextW + '。');
      const scopes = val('scope').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      args.push('--title', val('subject'), '--priority', val('prio'), '--level', (val('level') || 'L2').slice(0, 2));
      if (val('level') === 'L2H') args.push('--human');
      for (const p of scopes) args.push('-f', p);
    }
    const command=psCommand(args);
    if(!command) return fail('请补齐内容，避免英文双引号、弯引号和控制字符。');
    $('out').innerHTML = '<pre>' + esc(command) + '</pre>' + copy(command, '命令');
    $('out').scrollIntoView({ block: 'nearest' });
  };
}

function handoff() {
  const today = new Date().toLocaleString('zh-CN', { hour12: false });
  const brief = (e, detail) => `- ${e.id} r${e.rev} · ${e.priority} · ${e.title}（${e.owner || '未分配'}）${detail ? '　' + detail : ''}`;
  const groups = [
    ['待指导 / 暂停 / 补证',active.filter(e=>stream(e).escalate||held(e)||stream(e).ask),e=>(stream(e).escalate||stream(e).hold||stream(e).ask).note],
    ['待人工授权', pending.filter(e => e.state === '待授权'), e => e.request],
    ['待回填', pending.filter(e => e.state === '已批准待回填'), e => expired(e) ? '授权已过期，勿执行' : '执行前重查最新批准，限一次'],
    ['第三方仲裁', active.filter(inArb), e => (checker(e)||'待认领')+' · '+guidance(e)],
    ['待独立核验', pending.filter(peer), e => (e.reviewer || '待认领') + ' · ' + e.result],
    ['待人工终审', pending.filter(e => stage(e) === '待人工终审'), e => e.reviewNote],
    ['待裁定', pending.filter(e => stage(e) === '争议待裁定'), e => e.reviewNote],
    ['退修中', active.filter(e => e.fix&&!inArb(e)), e => e.reviewNote || e.note],
    ['进行中', active.filter(e=>running(e)&&!stale(e)&&!e.fix&&e.state==='进行中'), e => recent(e).note],
    ['优先待办', active.filter(e => e.state === '待认领' && e.priority === 'P1'), e => e.note],
  ];
  const parts = groups.filter(g => g[1].length).map(([label, rows, describe]) => label + '\n' + rows.map(e => brief(e, describe(e))).join('\n'));
  const summary = ['项目协作交接　' + today, '参与席位　' + seats.map(x => x.name).join('、'), ...parts, '请先核对最新版本与写入范围。摘要不授予任何操作权限。'].join('\n\n');
  show('交接摘要', `<div class="strip">根据当前记录生成，未发送给任何人。</div><textarea rows="16" aria-label="交接摘要" id="handoffText">${esc(summary)}</textarea><div class="tools">${btn(icon('copy') + '复制摘要', 'summaryCopy', '', 'primary')}</div>`, 'handoff');
}


function help(){
  show('操作指引','<h3>任务与交接</h3><p>在任务清单生成命令，回到项目根目录执行。用 awb list 查看编号，用 awb handoff 任务号 核对范围与进展。</p>'+
  '<h3>独立核验</h3><p>L1 自检归档，L2 及以上由另一位协作者运行 awb peer 独立核验。L3 与 L4 须附版本和证据。L4 还要专项核验和人工终审。</p>'+
  '<h3>负责人</h3><p>在介入与核验中确认当前任务、版本和授权范围。只有本人可决定，批准不会自动执行操作。</p>');
}
const THEME_STORAGE_KEY = 'agentRelayWorkbenchTheme';
const HEX_RE = /^#[0-9a-f]{6}$/i;
const THEME_PRESETS = [
  { id: 'jade', name: '青玉绿', sub: '默认 · 暖石纸护眼', mode: '浅色', bg: '#f3f5f2', surface: '#ffffff', teal: '#0a7267', ink: '#12232f', dark: false },
  { id: 'github-light', name: 'GitHub Primer Light', sub: '经典清爽工程风', mode: '浅色', bg: '#f6f8fa', surface: '#ffffff', teal: '#0969da', ink: '#1f2328', dark: false },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', sub: '柔雾奶油粉彩', mode: '浅色', bg: '#eff1f5', surface: '#ffffff', teal: '#1e66f5', ink: '#4c4f69', dark: false },
  { id: 'everforest-paper', name: 'Everforest 暖纸', sub: '羊皮纸低眩光', mode: '浅色', bg: '#f4efe0', surface: '#fdfbf4', teal: '#35916b', ink: '#384640', dark: false },
  { id: 'rose-pine-dawn', name: 'Rosé Pine Dawn', sub: '晨光象牙松青', mode: '浅色', bg: '#faf4ed', surface: '#fffaf3', teal: '#286983', ink: '#464164', dark: false },
  { id: 'github-dimmed', name: 'GitHub Dark Dimmed', sub: '柔和蓝灰暗夜', mode: '深色', bg: '#1c2128', surface: '#22272e', teal: '#539bf5', ink: '#cdd9e5', dark: true },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', sub: '深靛柔和暗色', mode: '深色', bg: '#181825', surface: '#1e1e2e', teal: '#89b4fa', ink: '#cdd6f4', dark: true },
  { id: 'nord-polar', name: 'Nord Polar', sub: '北欧极地冷灰', mode: '深色', bg: '#262b36', surface: '#2e3440', teal: '#88c0d0', ink: '#eceff4', dark: true },
];
const THEME_IDS = new Set(['auto', ...THEME_PRESETS.map(t => t.id)]);
const CUSTOM_VAR_KEYS = [
  '--bg', '--aside-bg', '--surface', '--surface-soft', '--surface-hover', '--surface-alt',
  '--header-bg', '--drawer-head-bg', '--ink', '--ink-2', '--soft', '--nav-ink', '--nav-label',
  '--line', '--muted-line', '--line-strong', '--teal', '--teal-dark', '--teal-deep',
  '--mint', '--mint-border', '--btn-grad-1', '--btn-grad-2', '--btn-hover-1', '--btn-hover-2', '--btn-ink',
  '--focus-ring', '--accent-grad-1', '--accent-grad-2', '--accent-border', '--accent-ink', '--accent-sub',
  '--strip-bg', '--strip-border', '--strip-ink', '--onward-bg', '--onward-ink', '--card-soft-border',
  '--review-box-bg', '--review-box-border', '--contact-bg', '--contact-border', '--expert-head-1', '--expert-head-2',
  '--code-bg', '--code-ink', '--pre-bg', '--badge-bg', '--badge-border', '--badge-ink',
  '--quiet-bg', '--quiet-border', '--quiet-ink', '--count-bg', '--count-ink', '--scroll-thumb', '--scroll-thumb-hover',
];

function presetById(id) {
  return THEME_PRESETS.find(t => t.id === id) || THEME_PRESETS[0];
}
function defaultThemeConfig() {
  const base = THEME_PRESETS[0];
  return {
    version: 1,
    preset: 'jade',
    fontSize: 16,
    density: 'comfortable',
    radius: 'soft',
    customEnabled: false,
    custom: { bg: base.bg, surface: base.surface, teal: base.teal, ink: base.ink },
  };
}
function parseHex(hex) {
  const s = String(hex || '').trim();
  if (!HEX_RE.test(s)) return null;
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
}
function toHex(rgb) {
  return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mixHex(a, b, ratio) {
  const ra = parseHex(a), rb = parseHex(b);
  if (!ra || !rb) return a;
  return toHex(ra.map((v, i) => v * (1 - ratio) + rb[i] * ratio));
}
function hexRgba(hex, alpha) {
  const r = parseHex(hex);
  return r ? `rgba(${r[0]},${r[1]},${r[2]},${alpha})` : '';
}
function hexLum(hex) {
  const r = parseHex(hex);
  if (!r) return 0.5;
  const ch = r.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function normalizeThemeConfig(raw) {
  const def = defaultThemeConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const preset = THEME_IDS.has(raw.preset) ? raw.preset : def.preset;
  const base = presetById(preset === 'auto' ? 'jade' : preset);
  const rawFs = Number(raw.fontSize);
  const fontSize = Number.isFinite(rawFs) ? Math.round(Math.max(14.5, Math.min(20, rawFs)) * 2) / 2 : def.fontSize;
  const density = raw.density === 'compact' ? 'compact' : 'comfortable';
  const radius = raw.radius === 'crisp' ? 'crisp' : 'soft';
  const customEnabled = Boolean(raw.customEnabled);
  const c = raw.custom && typeof raw.custom === 'object' ? raw.custom : {};
  const pick = (k, fallback) => HEX_RE.test(String(c[k] || '').trim()) ? String(c[k]).trim().toLowerCase() : fallback;
  return {
    version: 1,
    preset,
    fontSize,
    density,
    radius,
    customEnabled,
    custom: {
      bg: pick('bg', base.bg),
      surface: pick('surface', base.surface),
      teal: pick('teal', base.teal),
      ink: pick('ink', base.ink),
    },
  };
}
function deriveCustomVars(custom) {
  const { bg, surface, teal, ink } = custom;
  const isDark = hexLum(bg) < 0.28;
  const accentDark = isDark ? mixHex(teal, '#ffffff', 0.22) : mixHex(teal, '#000000', 0.22);
  const accentDeep = isDark ? mixHex(teal, '#ffffff', 0.38) : mixHex(teal, '#000000', 0.36);
  const btnInk = hexLum(teal) > 0.42 ? '#111827' : '#ffffff';
  const softSurface = isDark ? mixHex(surface, '#ffffff', 0.045) : mixHex(surface, bg, 0.48);
  const hoverSurface = mixHex(surface, teal, isDark ? 0.12 : 0.07);
  const line = mixHex(surface, ink, isDark ? 0.17 : 0.14);
  const mutedLine = mixHex(surface, ink, isDark ? 0.11 : 0.08);
  const lineStrong = mixHex(surface, ink, isDark ? 0.26 : 0.24);
  const ink2 = mixHex(ink, surface, 0.16);
  const soft = mixHex(ink, surface, 0.42);
  return {
    isDark,
    vars: {
      '--bg': bg,
      '--aside-bg': isDark ? mixHex(bg, '#000000', 0.16) : mixHex(surface, bg, 0.32),
      '--surface': surface,
      '--surface-soft': softSurface,
      '--surface-hover': hoverSurface,
      '--surface-alt': mixHex(surface, bg, 0.38),
      '--header-bg': hexRgba(isDark ? bg : surface, 0.91),
      '--drawer-head-bg': hexRgba(surface, 0.95),
      '--ink': ink,
      '--ink-2': ink2,
      '--soft': soft,
      '--nav-ink': ink2,
      '--nav-label': mixHex(ink, surface, 0.48),
      '--line': line,
      '--muted-line': mutedLine,
      '--line-strong': lineStrong,
      '--teal': teal,
      '--teal-dark': accentDark,
      '--teal-deep': accentDeep,
      '--mint': hexRgba(teal, isDark ? 0.17 : 0.12),
      '--mint-border': hexRgba(teal, isDark ? 0.38 : 0.3),
      '--btn-grad-1': mixHex(teal, '#ffffff', isDark ? 0.06 : 0.08),
      '--btn-grad-2': mixHex(teal, '#000000', 0.08),
      '--btn-hover-1': teal,
      '--btn-hover-2': mixHex(teal, '#000000', 0.18),
      '--btn-ink': btnInk,
      '--focus-ring': hexRgba(teal, isDark ? 0.42 : 0.28),
      '--accent-grad-1': isDark ? mixHex(teal, bg, 0.48) : mixHex(teal, '#000000', 0.14),
      '--accent-grad-2': isDark ? mixHex(teal, '#000000', 0.62) : mixHex(teal, '#0b1e2e', 0.38),
      '--accent-border': isDark ? hexRgba(teal, 0.45) : mixHex(teal, '#000000', 0.24),
      '--accent-ink': '#ffffff',
      '--accent-sub': isDark ? mixHex('#ffffff', teal, 0.28) : mixHex('#ffffff', teal, 0.2),
      '--strip-bg': hexRgba(teal, isDark ? 0.14 : 0.1),
      '--strip-border': hexRgba(teal, isDark ? 0.34 : 0.26),
      '--strip-ink': isDark ? mixHex(teal, '#ffffff', 0.34) : mixHex(teal, '#000000', 0.24),
      '--onward-bg': hexRgba(teal, isDark ? 0.15 : 0.09),
      '--onward-ink': isDark ? mixHex(teal, '#ffffff', 0.36) : accentDark,
      '--card-soft-border': mixHex(line, teal, 0.25),
      '--review-box-bg': mixHex(surface, teal, isDark ? 0.08 : 0.045),
      '--review-box-border': mixHex(line, teal, 0.36),
      '--contact-bg': softSurface,
      '--contact-border': mixHex(line, teal, 0.24),
      '--expert-head-1': softSurface,
      '--expert-head-2': surface,
      '--code-bg': mixHex(surface, ink, isDark ? 0.12 : 0.07),
      '--code-ink': isDark ? mixHex(teal, '#ffffff', 0.3) : accentDark,
      '--pre-bg': isDark ? mixHex(bg, '#000000', 0.16) : mixHex(bg, surface, 0.35),
      '--badge-bg': mixHex(surface, ink, isDark ? 0.11 : 0.06),
      '--badge-border': line,
      '--badge-ink': ink2,
      '--quiet-bg': mixHex(surface, ink, isDark ? 0.11 : 0.055),
      '--quiet-border': line,
      '--quiet-ink': ink2,
      '--count-bg': mixHex(surface, ink, isDark ? 0.12 : 0.07),
      '--count-ink': ink2,
      '--scroll-thumb': lineStrong,
      '--scroll-thumb-hover': soft,
    },
  };
}
let themeCfg = defaultThemeConfig();
try {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme) themeCfg = normalizeThemeConfig(JSON.parse(savedTheme));
} catch {}

function saveThemeConfig() {
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themeCfg)); } catch {}
}
function resolveAutoTheme() {
  const prefersDark = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'github-dimmed' : 'jade';
}
function applyTheme(cfg = themeCfg) {
  themeCfg = normalizeThemeConfig(cfg);
  const root = document.documentElement;
  if (!root || !root.style) return;
  const lh = themeCfg.fontSize >= 18 ? '1.74' : themeCfg.fontSize <= 15 ? '1.62' : '1.68';
  root.style.setProperty('--fs-base', themeCfg.fontSize + 'px');
  root.style.setProperty('--lh-base', lh);
  if (themeCfg.density === 'compact') root.setAttribute('data-density', 'compact');
  else root.removeAttribute('data-density');
  if (themeCfg.radius === 'crisp') root.setAttribute('data-radius', 'crisp');
  else root.removeAttribute('data-radius');

  if (themeCfg.customEnabled) {
    const derived = deriveCustomVars(themeCfg.custom);
    root.setAttribute('data-theme', derived.isDark ? 'github-dimmed' : 'jade');
    for (const [k, v] of Object.entries(derived.vars)) root.style.setProperty(k, v);
  } else {
    for (const k of CUSTOM_VAR_KEYS) root.style.removeProperty(k);
    const activeId = themeCfg.preset === 'auto' ? resolveAutoTheme() : themeCfg.preset;
    if (activeId === 'jade') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', activeId);
  }
}
function exportThemeJson() {
  return JSON.stringify(themeCfg, null, 2);
}
function importThemeJson(text) {
  let parsed;
  try { parsed = JSON.parse(String(text || '')); } catch { return { ok: false, error: 'JSON 语法格式有误，请检查括号与引号。' }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: '配置必须为 JSON 对象。' };
  if (parsed.preset !== undefined && !THEME_IDS.has(parsed.preset)) return { ok: false, error: '未知预设主题：' + String(parsed.preset) };
  if (parsed.custom && typeof parsed.custom === 'object') {
    for (const k of ['bg', 'surface', 'teal', 'ink']) {
      if (parsed.custom[k] !== undefined && !HEX_RE.test(String(parsed.custom[k]).trim())) {
        return { ok: false, error: `颜色 ${k} 须为 6 位十六进制值（例如 #0a7267）。` };
      }
    }
  }
  applyTheme(parsed);
  saveThemeConfig();
  return { ok: true };
}
function openThemePanel() {
  const c = themeCfg;
  const activePreset = c.customEnabled ? '' : c.preset;
  const sizePresets = [[15, '紧凑 15px'], [16, '标准 16px'], [17.5, '大字 17.5px'], [19, '护眼特大 19px']];
  const colorFields = [
    ['bg', '页面底色'],
    ['surface', '卡片表面'],
    ['teal', '主强调色'],
    ['ink', '正文墨色'],
  ];
  show('外观与主题', `
    <div class="strip">纯本地样式切换与可视化定制（零外链，完全遵守本机 CSP 安全策略），配置自动保存至当前浏览器 <code>localStorage</code>。</div>
    <section class="theme-sec">
      <h3><span>1. GitHub 经典预设主题</span><small>${c.customEnabled ? '当前使用自定义配色' : c.preset === 'auto' ? '跟随系统明暗' : esc(presetById(c.preset).name)}</small></h3>
      <button type="button" class="theme-card ${activePreset === 'auto' ? 'active' : ''}" data-preview="auto" data-do="themePreset" data-arg="auto">
        <div class="theme-swatch"><i></i><i></i><i></i><i></i></div>
        <strong><span>跟随系统明暗</span>${tag('自动', 'blue')}</strong>
        <small>浅色自动使用青玉绿，深色自动切换 GitHub Dark Dimmed</small>
      </button>
      <div class="theme-grid">
        ${THEME_PRESETS.map(t => `<button type="button" class="theme-card ${activePreset === t.id ? 'active' : ''}" data-preview="${esc(t.id)}" data-do="themePreset" data-arg="${esc(t.id)}">
          <div class="theme-swatch"><i></i><i></i><i></i><i></i></div>
          <strong><span>${esc(t.name)}</span>${tag(t.mode, t.dark ? 'purple' : 'green')}</strong>
          <small>${esc(t.sub)}</small>
        </button>`).join('')}
      </div>
    </section>

    <section class="theme-sec">
      <h3><span>2. 阅读字号与版面风格</span><small>全局等比缩放</small></h3>
      <div class="pill-row">
        ${sizePresets.map(([px, label]) => btn(label, 'themeSize', String(px), c.fontSize === px ? 'active' : '')).join('')}
      </div>
      <div class="range-row">
        <small>精细调节</small>
        <input id="themeFontRange" type="range" min="14.5" max="20" step="0.5" value="${c.fontSize}" aria-label="基准阅读字号">
        <span class="range-val" id="themeFontVal">${c.fontSize}px</span>
      </div>
      <div class="between theme-opts">
        <div><small>版面密度</small><div class="pill-row">
          ${btn('舒展阅读', 'themeDensity', 'comfortable', c.density === 'comfortable' ? 'active' : '')}
          ${btn('紧凑信息', 'themeDensity', 'compact', c.density === 'compact' ? 'active' : '')}
        </div></div>
        <div><small>圆角风格</small><div class="pill-row">
          ${btn('温润圆角', 'themeRadius', 'soft', c.radius === 'soft' ? 'active' : '')}
          ${btn('利落工程', 'themeRadius', 'crisp', c.radius === 'crisp' ? 'active' : '')}
        </div></div>
      </div>
    </section>

    <section class="theme-sec">
      <h3><span>3. 可视化自定义配色</span><small>自动推导边框与暗亮层级</small></h3>
      <label class="check-confirm">
        <input type="checkbox" id="themeCustomOn" ${c.customEnabled ? 'checked' : ''}>
        <span>启用下方 4 项自定义配色（取消勾选即回到当前选中的预设主题）</span>
      </label>
      <div class="color-grid">
        ${colorFields.map(([k, label]) => `<div class="color-item">
          <input type="color" id="tc_${k}" value="${esc(c.custom[k])}" aria-label="${label}">
          <div class="color-meta">
            <span>${label}</span>
            <input type="text" class="color-hex" id="th_${k}" value="${esc(c.custom[k])}" maxlength="7" aria-label="${label} 十六进制">
          </div>
        </div>`).join('')}
      </div>
    </section>

    <section class="theme-sec theme-io">
      <h3><span>4. 导入 / 导出 JSON 配置</span><small>便于留档或跨会话复用</small></h3>
      <textarea id="themeJson" aria-label="主题 JSON 配置">${esc(exportThemeJson())}</textarea>
      <div id="themeMsg"></div>
      <div class="tools">
        ${btn(icon('copy') + '复制配置 JSON', 'themeCopy', '', 'ghost')}
        ${btn('导入并应用', 'themeImport', '', 'primary')}
        ${btn('恢复默认主题', 'themeReset', '', 'ghost')}
      </div>
    </section>
  `, 'theme');

  const syncJsonBox = () => { if ($('themeJson')) $('themeJson').value = exportThemeJson(); };
  if ($('themeFontRange')) {
    $('themeFontRange').oninput = () => {
      const val = Number($('themeFontRange').value);
      themeCfg.fontSize = val;
      applyTheme(themeCfg);
      saveThemeConfig();
      if ($('themeFontVal')) $('themeFontVal').textContent = themeCfg.fontSize + 'px';
      syncJsonBox();
    };
  }
  if ($('themeCustomOn')) {
    $('themeCustomOn').onchange = () => {
      themeCfg.customEnabled = $('themeCustomOn').checked;
      applyTheme(themeCfg);
      saveThemeConfig();
      openThemePanel();
    };
  }
  for (const [k] of colorFields) {
    const picker = $('tc_' + k), hexInput = $('th_' + k);
    if (picker) {
      picker.oninput = () => {
        themeCfg.customEnabled = true;
        themeCfg.custom[k] = picker.value.toLowerCase();
        if (hexInput) hexInput.value = themeCfg.custom[k];
        if ($('themeCustomOn')) $('themeCustomOn').checked = true;
        applyTheme(themeCfg);
        saveThemeConfig();
        syncJsonBox();
      };
    }
    if (hexInput) {
      hexInput.oninput = () => {
        const v = hexInput.value.trim().toLowerCase();
        if (!HEX_RE.test(v)) return;
        themeCfg.customEnabled = true;
        themeCfg.custom[k] = v;
        if (picker) picker.value = v;
        if ($('themeCustomOn')) $('themeCustomOn').checked = true;
        applyTheme(themeCfg);
        saveThemeConfig();
        syncJsonBox();
      };
    }
  }
}
applyTheme(themeCfg);
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (themeCfg.preset === 'auto' && !themeCfg.customEnabled) applyTheme(themeCfg);
    });
  } catch {}
}

function draw() {
  if (!d) return;
  const texts = {
    home: new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }) + `　·　${seats.length} 个专家席位　·　${active.length} 项未归档任务`,
    tasks: '优先展示可并行认领的任务。按执行条件筛选，点击任务查看前置和下游。',
    review: `我的待办 ${all.filter(mine).length}　·　独立核验 ${all.filter(peer).length}　·　第三方仲裁 ${all.filter(inArb).length}　·　已验证 ${all.filter(queueDefs[4][1]).length}`,
    team: `${seats.length} 个专家席位　·　${experts.length} 个登记署名　·　任务归属与独立核验沿用原署名`,
    archive: '已办与已撤回分别保留，点击任务可查历次版本。',
    log: '按登记时间倒序排列，点击记录查看任务最新版本。',
  };
  $('nav').innerHTML = Object.entries(names).map(([k, t]) =>
    (k === 'home' ? '<label>协作与审核</label>' : '') +
    btn(icon(k) + t + (k === 'review' && all.some(mine) ? '<span class="count hot">' + all.filter(mine).length + '</span>' : k === 'team' ? '<span class="count">' + seats.length + '</span>' : ''), 'go', k, k === cur ? 'active' : '')
  ).join('') + btn(icon('help') + '操作指引', 'help', '', 'mobileHelp');
  $('title').textContent = $('crumb').textContent = names[cur];
  $('sub').textContent = texts[cur];
  $('actions').innerHTML = ['home', 'tasks'].includes(cur)
    ? '<div class="actions">' + btn(icon('copy') + '交接摘要', 'handoff', '', 'ghost') + btn(icon('plus') + '新建任务命令', 'compose', '', 'primary') + '</div>'
    : btn(icon('help') + '使用说明', 'help', '', 'ghost');
  $('warnings').innerHTML = d.alerts.length ? '<details class="strip warn"><summary>需核查 ' + d.alerts.length + ' 项，展开查看路径和引用问题</summary>' + d.alerts.map(s => '<p>' + esc(s) + '</p>').join('') + '</details>' : '';
  const keep = document.activeElement?.id === 'query', pos = keep ? $('query').selectionStart : 0;
  const open = new Set();
  document.querySelectorAll('#body details').forEach((x,i) => {
    if (x.open) open.add(x.dataset.seat ?? i);
  });
  $('body').innerHTML = ({ home, tasks: taskPage, review: hub, archive: taskPage, team, log: records })[cur]();
  if (keep && $('query')) { $('query').focus({ preventScroll: true }); $('query').setSelectionRange(pos, pos); }
  document.querySelectorAll('#body details').forEach((x,i) => { x.open = open.has(x.dataset.seat ?? i); });
}

function go(k, search = '', filters = {}) {
  $('drawer').close();
  cur = names[k] ? k : 'home';
  q = search; f = filters; pg = 1;
  draw();
  window.scrollTo(0, 0);
}
function notify(msg) {
  const el = $('drawer').open ? $('notice') : $('toast');
  el.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 2600);
}
async function clipboard(v) {
  try { await navigator.clipboard.writeText(v); notify('已复制'); }
  catch {
    const el = document.createElement('textarea');
    el.value = v; ($('drawer').open ? $('detail') : document.body).append(el); el.focus(); el.select();
    if (document.execCommand('copy')) { el.remove(); notify('已复制'); } else notify('请按 Ctrl+C 复制选中内容');
  }
}
function search() {
  show('全局搜索', '<input id="lookup" type="search" placeholder="任务编号、标题或协作者" aria-label="全局搜索"><div id="hits"></div>', 'search');
  $('lookup').oninput = globalSearch;
  $('lookup').focus();
  globalSearch();
}

function applyPayload(payload, force = false) {
  if (!payload || !payload.data || !payload.data.tasks) return;
  const raw = JSON.stringify([payload.data,payload.meta]);
  if (!force && raw === lastRaw) return;
  const prevPlan=JSON.stringify(d?.plan?.items?.[modal]);
  const prevSeq = d?.streams?.[modal]?.seq;
  marker=payload.marker||'';
  const prevLen = d && modal && d.tasks[modal] ? d.tasks[modal].length : 0;
  d = payload.data;
  metaMap = payload.meta || {};
  experts = attribution(Array.isArray(payload.experts) ? payload.experts : computeExpertsFallback(d.tasks), d.tasks);
  seats = groupSeats(experts);
  all = Object.values(d.tasks).map(h => h.at(-1)).sort((a, b) => a.priority.localeCompare(b.priority) || b.at.localeCompare(a.at));
  active = all.filter(e => !closed(e));
  pending = active.filter(inReview).sort((a, b) => Number(mine(b)) - Number(mine(a)) || Number(!!expired(b)) - Number(!!expired(a)) || states.indexOf(a.state) - states.indexOf(b.state));
  events = Object.values(d.tasks).flat().concat(Object.values(d.streams||{}).flatMap(s=>s.events.map(x=>({...x,title:d.tasks[x.id].at(-1).title})))).sort((a, b) => b.at.localeCompare(a.at) || b.rev - a.rev);
  lastRaw = raw;
  draw();
  const changed = prevLen && d.tasks[modal] && (d.tasks[modal].length !== prevLen || prevSeq!==d.streams?.[modal]?.seq || prevPlan!==JSON.stringify(d.plan?.items?.[modal]));
  if (changed && $('drawer').open) {
    if ($('discussionPanel')) $('discussionPanel').innerHTML=discussionPanel(d.tasks[modal].at(-1));
    $('drawer').dataset.stale='1';
    $('notice').innerHTML = '任务或补充进展有更新，当前 r' + d.tasks[modal].length + '。' + btn('加载最新版本', 'task', modal, 'textlink');
  }
  if (modal === 'search' && $('lookup')) globalSearch();
}

async function fetchBoard(manual = false) {
  const ticket=++polling;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7000);
  try {
    const resp = await fetch(manual ? '/api/refresh' : '/api/board?since='+encodeURIComponent(marker), manual ? { method: 'POST', signal:controller.signal, headers: { 'X-CSRF-Token': session.csrf } } : {signal:controller.signal});
    if(ticket!==polling)return;
    if (resp.status === 401 || resp.status === 403) {
      $('signal').className = 'bad';
      $('signal').textContent = '会话已失效';
      return;
    }
    const payload = await resp.json();
    if(ticket!==polling)return;
    if (!payload.ok) throw new Error(payload.error || '读取失败');
    $('signal').className = 'good';
    $('signal').textContent = '已同步 · ' + (payload.now || '').slice(11, 19);
    if(payload.monitor){
      monitor=payload.monitor;
      if($('fileFeed'))$('fileFeed').innerHTML=changeList();
      if($('watchState'))$('watchState').textContent=monitor.status;
    }
    if(!payload.unchanged){
      applyPayload(payload,manual);
      if(d && $('body').innerHTML) fetch('/api/rendered',{method:'POST',headers:{'X-CSRF-Token':session.csrf}}).catch(()=>{});
    }
    if(payload.marker)marker=payload.marker;
    if (manual) notify('已刷新最新数据');
  } catch(err) {
    if(ticket!==polling)return;
    $('signal').className = 'bad';
    $('signal').textContent = '同步失败 · 当前为旧数据';
    $('signal').title=err.message;
    if(manual)notify(err.message);
  }finally{ clearTimeout(timeout); }
}

async function shutdownServer() {
  if (!window.confirm('确认停止本地 人工审核服务吗？停止后重新运行「awb start」即可再次打开。')) return;
  try {
    await fetch('/api/shutdown', { method: 'POST', headers: { 'X-CSRF-Token': session.csrf } });
    $('signal').className = 'bad';
    $('signal').textContent = '服务已停止';
    notify('本地 人工审核服务已停止，可以关闭此标签页');
  } catch {
    notify('停止请求已发送');
  }
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('button[data-do]');
  if (!el) return;
  const a = el.dataset.do, v = el.dataset.arg || '';
  if (a === 'close') return $('drawer').close();
  if (a === 'theme') return openThemePanel();
  if (a === 'themePreset') {
    const base = presetById(v === 'auto' ? 'jade' : v);
    themeCfg.preset = v;
    themeCfg.customEnabled = false;
    themeCfg.custom = { bg: base.bg, surface: base.surface, teal: base.teal, ink: base.ink };
    applyTheme(themeCfg); saveThemeConfig(); openThemePanel(); notify('已切换主题');
    return;
  }
  if (a === 'themeSize') {
    themeCfg.fontSize = Number(v);
    applyTheme(themeCfg); saveThemeConfig(); openThemePanel();
    return;
  }
  if (a === 'themeDensity') {
    themeCfg.density = v;
    applyTheme(themeCfg); saveThemeConfig(); openThemePanel();
    return;
  }
  if (a === 'themeRadius') {
    themeCfg.radius = v;
    applyTheme(themeCfg); saveThemeConfig(); openThemePanel();
    return;
  }
  if (a === 'themeCopy') return clipboard(exportThemeJson());
  if (a === 'themeImport') {
    const res = importThemeJson($('themeJson')?.value || '');
    if (!res.ok) { if ($('themeMsg')) $('themeMsg').innerHTML = `<div class="alert-err">${esc(res.error)}</div>`; return; }
    openThemePanel(); notify('已导入并应用自定义主题');
    return;
  }
  if (a === 'themeReset') {
    applyTheme(defaultThemeConfig()); saveThemeConfig(); openThemePanel(); notify('已恢复默认主题（青玉绿 · 16px）');
    return;
  }
  if (a === 'help') return help();
  if (a === 'shutdown') return shutdownServer();
  if (a === 'refresh') return fetchBoard(true);
  if (!d) return;
  if (a === 'search') return search();
  if (a === 'task') return task(v, false);
  if (a === 'openReview') return task(v, true);
  if (a === 'pickAction') {
    if ($('drawer').dataset.stale==='1') return;
    const prevWho = $('revWho') ? $('revWho').value : '';

    reviewState.action = v;
    if (modal && d.tasks[modal]) {
      const box = $('reviewBox');
      const allowWithdraw = box && !((metaMap[modal]?.humanOptions || []).length);
      if (box) {
        box.outerHTML = buildReviewWidget(d.tasks[modal].at(-1), allowWithdraw);
        if ($('revWho') && prevWho) $('revWho').value = prevWho;

        wireReviewForm(d.tasks[modal].at(-1));
      }
    }
    return;
  }
  if (a === 'handoff') return handoff();
  if (a === 'summaryCopy') return clipboard($('handoffText').value);
  if (a === 'copy') return clipboard(v);
  if (a === 'deps') return compose(v,true);
  if (a === 'compose') return compose(v);
  if (a === 'linkFix') return composeLink(v);
  if (a === 'go') return go(v);
  if (a === 'signature') return go('team', '', {view:'按原署名', signature:v});
  if (a === 'seatDetail') return go('team', normIdent(q)===normIdent(v)?'':q, {view:'按原署名', seat:v, role:f.role});
  if (a === 'clearMember') { delete f.signature; delete f.seat; }
  if (a === 'team') return go('team', '', {seat:v});
  if (a === 'results') return go(v, $('lookup').value.trim());
  if (a === 'reset') return go(cur);
  if (a === 'queue') return go('review', '', { queue: v });
  if (a === 'state') return v === '待复核' ? go('review', '', { queue: '交叉核验' }) : v === '待授权' ? go('review', '', { queue: '我的待办' }) : go('tasks', '', { state: v });
  if (a === 'star') {
    fav = fav.includes(v) ? fav.filter(s => s !== v) : fav.concat(v);
    try { localStorage.setItem('agentRelayStars', JSON.stringify(fav)); } catch {}
    if ($('drawer').open && modal === v) task(v);
  }
  if (a === 'tab') tab = v;
  if (a === 'chip') { const [k, val] = v.split('|'); f[k] = val; pg = 1; }
  if (a === 'pg') { pg = Number(v); window.scrollTo(0, 0); }
  draw();
});
document.addEventListener('change', ev => { if (ev.target.dataset.filter) { f[ev.target.dataset.filter] = ev.target.value; pg = 1; draw(); } });
document.addEventListener('input', ev => { if (ev.target.id === 'query' && !ev.isComposing) { q = ev.target.value; pg = 1; draw(); } });
document.addEventListener('compositionend', ev => { if (ev.target.id === 'query') { q = ev.target.value; pg = 1; draw(); } });
document.addEventListener('keydown', ev => {
  if (!d || ev.isComposing || $('drawer').open || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
  if (ev.key === '/' || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k')) { ev.preventDefault(); search(); }
});
$('drawer').addEventListener('close', () => { modal = ''; });
$('reload').innerHTML = icon('refresh');
if ($('themeBtn')) $('themeBtn').innerHTML = icon('palette');
if ($('themeNav')) $('themeNav').innerHTML = icon('palette') + '外观主题';
$('guide').innerHTML = icon('help') + '使用说明';
$('searchOpen').innerHTML = icon('search') + '全局搜索<kbd>/</kbd>';

async function boot() {
  const initialTab = (location.hash || '').replace(/^#/, '');
  if (names[initialTab]) cur = initialTab;
  if (cur === 'review') f = { queue: '我的待办' };
  try {
    const sResp = await fetch('/api/session');
    if (!sResp.ok) throw new Error('会话未认证');
    session = await sResp.json();
    $('projectName').textContent=session.rootName;
    $('serverMeta').textContent = `v${session.version} · ${session.build}　127.0.0.1:${session.port}`;
  } catch {
    $('signal').className = 'bad';
    $('signal').textContent = '未认证会话';
    $('body').innerHTML = '<div class="box pad">请在项目目录运行 <b>awb start</b> 启动本机 人工审核端。</div>';
    return;
  }
  let loading=false;
  const tick=async()=>{
    if(loading||(d&&document.hidden))return;
    loading=true;
    try{await fetchBoard(false);}finally{loading=false;}
  };
  await tick();
  document.addEventListener('visibilitychange',tick);
  setInterval(tick,2000);
  setInterval(()=>{
    if(document.hidden||!d)return;
    const key=active.filter(stale).map(e=>e.id).join();
    if(epoch!==key){epoch=key;draw();}
    document.querySelectorAll('time[data-at]').forEach(el=>el.textContent=elapsed(el.dataset.at));
  },1000);
}

if (typeof window !== 'undefined' && !window.__WORKBENCH_TEST__) {
  boot();
}
