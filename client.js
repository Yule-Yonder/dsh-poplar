// 由 npm run build 生成。
window.__ModuleLoader__.load({
  id: "dsh-poplar",
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
Object.defineProperty(exports,Symbol.toStringTag,{value:`Module`});var e=Object.create,t=Object.defineProperty,n=Object.getOwnPropertyDescriptor,r=Object.getOwnPropertyNames,i=Object.getPrototypeOf,a=Object.prototype.hasOwnProperty,o=(e,i,o,s)=>{if(i&&typeof i==`object`||typeof i==`function`)for(let c of r(i))!a.call(e,c)&&c!==o&&(s=n(i,c),t(e,c,{get:s&&s.get&&!s.configurable?s.get:()=>i[c],enumerable:!s||s.enumerable}));return e},s=(n,r,s)=>(s=n==null?{}:e(i(n)),o(r||!n||!n.__esModule||!a.call(n,`default`)?t(s,`default`,{value:n,enumerable:!0}):s,n));let c=require("react"),l=require("react-dom"),u=require("react/jsx-runtime");c=s(c,1);function d(e,t,n){if(!e||!t||!n||e.width<1||t.width<1||t.left<e.left||t.right>e.right||n.top<=e.top||t.left-e.left-32<190||e.right-t.right-32-16<190)return null;let r=e.top+16,i=n.top-r-16;return i<200?null:{left:e.left+16,right:t.right+16,leftWidth:t.left-e.left-32,rightWidth:e.right-t.right-32-16,top:r,height:i}}function f({progress:e,onResume:t,pending:n}){let[r,i]=(0,c.useState)(``),a=[...(e.paused??[]).map(e=>({key:`paused:${e.mode}:${e.question}`,question:e.question,label:e.mode===`retest`?`暂存复测`:`暂存学习`,detail:e.mode===`retest`?`恢复后继续复测`:e.checkpoint?.next_point,original:e})),...(e.queue??[]).filter(t=>!(e.paused??[]).some(e=>e.mode===`retest`&&e.question===t.question)).map(e=>({key:`retest:${e.question}`,question:e.question,label:e.kind===`进行中`?`继续复测`:`待复测`,detail:e.why,command:`复测 ${e.question}`}))];async function o(e){try{await navigator.clipboard.writeText(e),i(`已复制，请粘贴到对话中发送。`)}catch{i(`请在对话中输入「${e}」。`)}}let s=e=>/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-next-task`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:e.question}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:e.label}),e.detail&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.detail})]}),e.original?/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:n||!t,onClick:()=>t(e.original),"aria-label":`恢复 ${e.question}`,children:`恢复 ↗`}):/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>o(e.command),"aria-label":`复制 ${e.question} 的复测指令`,children:`复制 ↗`})]},e.key);return/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-next-tasks`,"aria-label":`接下来要做`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-section-title`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`接下来要做`}),/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[a.length,` 项`]})]}),a.length?/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[a.slice(0,2).map(s),a.length>2&&/* @__PURE__ */ (0,u.jsxs)(`details`,{children:[/* @__PURE__ */ (0,u.jsxs)(`summary`,{children:[`查看其余 `,a.length-2,` 项`]}),a.slice(2).map(s)]})]}):/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-next-empty`,children:`暂无待复测或暂存任务`}),r&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-next-notice`,role:`status`,children:r})]})}function p(e,t){if(!Number.isFinite(e)||!Number.isFinite(t)||t<=0||e<=0)return 0;let n=Math.min(1,e/t);return n>=.75?4:n>=.5?3:n>=.25?2:1}function m(e,t){if(!Number.isFinite(e)||!Number.isFinite(t)||t<=0)return null;let n=p(e,t);if(n===4)return 0;let r=n===0?1:Math.ceil(t*[0,.25,.5,.75][n]);return Math.max(0,r-Math.max(0,e))}function h({sessionId:e,progress:t,projectInfo:n={},onResume:r,pending:i,tools:a,quickActions:o,onVisibilityChange:s}){let h=(0,c.useRef)(null),[g,_]=(0,c.useState)(null),[v,y]=(0,c.useState)(``),[b,x]=(0,c.useState)(``),[S,C]=(0,c.useState)(``);(0,c.useEffect)(()=>{let t=new AbortController,n=new URL(`study/api/version`,document.baseURI);return n.searchParams.set(`sessionId`,e),fetch(n,{credentials:`same-origin`,signal:AbortSignal.any([t.signal,AbortSignal.timeout(8e3)])}).then(e=>e.json()).then(e=>{e.ok&&x(e.data.version)}).catch(()=>{}),()=>t.abort()},[e]);async function w(){C(`检查中…`);try{let t=new URL(`study/api/update`,document.baseURI);t.searchParams.set(`sessionId`,e);let n=await fetch(t,{credentials:`same-origin`,cache:`no-store`,signal:AbortSignal.timeout(1e4)}).then(e=>e.json()),r=n.data;C(n.ok?r.status===`available`?`发现新版本 V${r.latest}`:r.status===`current`?`已是最新版本（V${r.latest}）`:r.message:`检查失败，请稍后重试`)}catch{C(`检查失败，请检查网络后重试`)}}(0,c.useEffect)(()=>(s?.(!!g),()=>s?.(!1)),[!!g,s]),(0,c.useEffect)(()=>{let t=h.current?.closest(`[data-conversation-content][data-conversation-session]`);if(!t||t.getAttribute(`data-conversation-session`)!==e)return;let n,r=0,i=()=>{cancelAnimationFrame(r),r=requestAnimationFrame(()=>{if(!t.isConnected||t.closest(`[hidden], [aria-hidden="true"]`)||!t.checkVisibility({checkVisibilityCSS:!0,checkOpacity:!0})){_(null);return}let e=t.querySelector(`[data-conversation-scroll]`),n=t.querySelector(`[data-chat-flow]`),r=t.querySelector(`[data-composer-seat]`);_(e&&n&&r?d(e.getBoundingClientRect(),n.getBoundingClientRect(),r.getBoundingClientRect()):null)})};n=new ResizeObserver(i),n.observe(t);for(let e of[`[data-conversation-scroll]`,`[data-chat-flow]`,`[data-composer-seat]`]){let r=t.querySelector(e);r&&n.observe(r)}let a=new MutationObserver(i);a.observe(t,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[`class`,`style`]});for(let e=t.parentElement;e;e=e.parentElement)a.observe(e,{attributes:!0,attributeFilter:[`class`,`style`,`hidden`,`aria-hidden`]});return window.addEventListener(`resize`,i),window.addEventListener(`scroll`,i,!0),i(),()=>{cancelAnimationFrame(r),n.disconnect(),a.disconnect(),window.removeEventListener(`resize`,i),window.removeEventListener(`scroll`,i,!0)}},[e]);let T=t.domains??[],E=t.active?.[0];(0,c.useEffect)(()=>{y(``)},[E?.question]);let D=[],O=/* @__PURE__ */ new Date(`${t.today}T12:00:00`);if(!Number.isNaN(O.getTime()))for(let e=6;e>=0;e--){let t=new Date(O);t.setDate(O.getDate()-e),D.push(`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)}`)}let k=t.completion.passed??0,A=t.completion.core??0,j=A?Math.round(k/A*100):0,M=p(k,A),N=m(k,A);async function P(){let e=`${E.relearning?`继续重学`:`继续学习`} ${E.question}`;try{await navigator.clipboard.writeText(e),y(`已复制，请粘贴到对话中发送。`)}catch{y(`请在对话中输入「${e}」。`)}}return/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`span`,{ref:h,hidden:!0}),g&&(0,l.createPortal)(/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-gutters`,children:[/* @__PURE__ */ (0,u.jsxs)(`aside`,{className:`poplar-gutter poplar-gutter-brand ${g.height<390?`poplar-gutter-compact`:``}`,style:{left:g.left,top:g.top,height:g.height,width:g.leftWidth},"aria-label":`白杨学习`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-brand-heading`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-brand-symbol`,children:`✳`}),/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[`POPLAR `,/* @__PURE__ */ (0,u.jsx)(`em`,{children:`STUDY`})]})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-brand-title`,children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:`一棵向上生长的树`}),/* @__PURE__ */ (0,u.jsxs)(`h2`,{children:[`白杨`,/* @__PURE__ */ (0,u.jsx)(`span`,{children:` / 学习引擎`})]}),/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[`让每一次思考`,/* @__PURE__ */ (0,u.jsx)(`br`,{}),`都成为向上的力量。`]})]}),/* @__PURE__ */ (0,u.jsxs)(`svg`,{className:`poplar-tree-art`,viewBox:`0 0 160 150`,role:`img`,"aria-label":`白杨成长阶段 ${M+1}，核心题复测通过 ${k} / ${A}`,children:[/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`80`,cy:`139`,rx:`42`,ry:`5`,fill:`currentColor`,opacity:`.09`}),/* @__PURE__ */ (0,u.jsxs)(`g`,{className:`poplar-tree-growth`,fill:`none`,stroke:`currentColor`,strokeLinecap:`round`,strokeWidth:`2`,children:[/* @__PURE__ */ (0,u.jsx)(`path`,{d:M===0?`M80 137V114`:`M80 137V44`}),/* @__PURE__ */ (0,u.jsx)(`path`,{d:M===0?`M80 125Q68 125 64 116 M80 121Q90 121 94 112`:`M80 119Q55 117 48 96 M80 105Q105 103 112 80`}),M>=2&&/* @__PURE__ */ (0,u.jsx)(`path`,{d:`M80 88Q60 85 56 68 M80 75Q99 72 104 55`}),M>=3&&/* @__PURE__ */ (0,u.jsx)(`path`,{d:`M80 59Q67 54 68 39 M80 52Q92 46 91 30`}),/* @__PURE__ */ (0,u.jsxs)(`g`,{fill:`currentColor`,stroke:`none`,opacity:`.45`,children:[/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:M===0?64:46,cy:M===0?114:92,rx:`10`,ry:`5`,transform:M===0?`rotate(30 64 114)`:`rotate(40 46 92)`}),/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:M===0?95:114,cy:M===0?110:77,rx:`10`,ry:`5`,transform:M===0?`rotate(-35 95 110)`:`rotate(-40 114 77)`}),M>=2&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`54`,cy:`64`,rx:`11`,ry:`6`,transform:`rotate(45 54 64)`}),/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`106`,cy:`52`,rx:`11`,ry:`6`,transform:`rotate(-45 106 52)`})]}),M>=3&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`66`,cy:`35`,rx:`11`,ry:`6`,transform:`rotate(55 66 35)`}),/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`93`,cy:`27`,rx:`11`,ry:`6`,transform:`rotate(-55 93 27)`})]}),M>=4&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`80`,cy:`27`,rx:`8`,ry:`15`}),/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`38`,cy:`75`,rx:`8`,ry:`5`}),/* @__PURE__ */ (0,u.jsx)(`ellipse`,{cx:`122`,cy:`61`,rx:`8`,ry:`5`})]})]})]},M)]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-growth-info`,children:[/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[`成长档案 · 第 `,M+1,` 阶段`]}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:N===null?`成长数据暂不可用`:N===0?`已达到当前最高阶段`:`再通过 ${N} 道核心题复测，进入下一阶段`})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-current`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-section-label`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{children:`正在学习`}),/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-live-dot`})]}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:E?`${E.question}${E.title?` · ${E.title}`:``}`:`准备好开始了吗？`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:E?`${E.since?`${E.since} 开始 · `:``}已记录 ${E.verdicts??0} 次判定`:`选择一个领域，开始今天的探索`}),E&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-continue`,onClick:P,children:`复制续学指令 ↗`}),v&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:v})]})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-brand-footer`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:`项目作者`}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:n.author||`待补充`})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:`项目仓库`}),n.github&&/^https:\/\/github\.com\//i.test(n.github)?/* @__PURE__ */ (0,u.jsx)(`a`,{href:n.github,target:`_blank`,rel:`noopener noreferrer`,children:`访问 GitHub ↗`}):/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`GitHub 地址待补充`})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-version`,children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:`当前版本`}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:b?`V${b}`:`版本读取中`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:S===`检查中…`,onClick:w,children:`检查更新`}),S&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:S})]}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`先扎根，后成林。`})]})]}),/* @__PURE__ */ (0,u.jsxs)(`aside`,{className:`poplar-gutter poplar-gutter-progress ${g.height<450?`poplar-gutter-compact`:``}`,style:{left:g.right,top:g.top,height:g.height,width:g.rightWidth},"aria-label":`学习进度`,children:[/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-toolbox`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-toolbox-title`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`学习工具箱`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`快捷入口`})]}),a]}),o,/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-progress-header`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:`YOUR JOURNEY`}),/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`学习足迹`})]}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`✳`})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-progress-card`,children:[/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-section-label`,children:`核心题 · 复测通过`}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-gutter-count`,children:[k,/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[` / `,A]}),/* @__PURE__ */ (0,u.jsxs)(`b`,{children:[j,`%`]})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-meter`,children:/* @__PURE__ */ (0,u.jsx)(`i`,{style:{width:`${j}%`}})})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-today`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-section-label`,children:[`今天的学习 `,/* @__PURE__ */ (0,u.jsx)(`span`,{children:t.today})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-today-grid`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`b`,{children:t.queue?.length??`—`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:`待复测`})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`b`,{children:t.paused?.length??`—`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:`已暂存`})]})]}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:E?`正在学习 ${E.question}`:t.paused?.length?`暂存 ${t.paused[0].question} · 可恢复`:t.queue?.length?`可在对话中开始复测`:t.canBegin?`选择领域，开始今天的学习`:`请先完成学习前置条件`})]}),/* @__PURE__ */ (0,u.jsx)(f,{progress:t,onResume:r,pending:i}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-section-title`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`最近 7 天`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`学 / 复`})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-gutter-days`,children:D.map(e=>{let n=(t.activity??[]).filter(t=>t.day===e);return/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:e.slice(8)}),/* @__PURE__ */ (0,u.jsx)(`i`,{title:`学习`,"data-on":n.some(e=>e.type===`question.begin`)}),/* @__PURE__ */ (0,u.jsx)(`i`,{title:`复习`,"data-on":n.some(e=>e.type===`question.retest`||e.type===`srs.grade`)})]},e)})}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-day-legend`,children:[/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[/* @__PURE__ */ (0,u.jsx)(`i`,{}),` 学习`]}),/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[/* @__PURE__ */ (0,u.jsx)(`i`,{}),` 复习`]})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-section-title poplar-domain-title`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`领域进度`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`已通过 / 核心`})]}),T.map((e,t)=>/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-gutter-domain`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{children:e.name??e.domain??e.id}),/* @__PURE__ */ (0,u.jsxs)(`b`,{children:[e.passed??0,/* @__PURE__ */ (0,u.jsxs)(`em`,{children:[` / `,e.core??0]})]})]},e.id??t)),/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-data-note`,children:t.activityIncomplete?`记录读取不完整`:`Obsidian 独立复习可能不显示`})]})]}),document.body)]})}function g(e){let t;try{t=JSON.parse(e)}catch{throw Error(`JSON 格式无效，请检查后重试。`)}if(!Array.isArray(t)||!t.length||t.length>100)throw Error(`请提供 1 到 100 道题组成的 JSON 数组。`);return t.map((e,t)=>{if(!e||typeof e!=`object`||Array.isArray(e))throw Error(`第 ${t+1} 题必须是对象。`);let{section_id:n,title:r,tier:i,type:a,followups:o=``,tags:s=``,reason:c=``,source:l=``}=e;if(typeof n!=`string`||!n.trim()||typeof r!=`string`||!r.trim())throw Error(`第 ${t+1} 题的专题编号和题干不能为空。`);if(![`核心`,`普通`,`自查`].includes(i)||![`基础`,`深挖`,`场景`].includes(a))throw Error(`第 ${t+1} 题的层级或类型无效。`);if([o,s,c,l].some(e=>typeof e!=`string`))throw Error(`第 ${t+1} 题的追问、标签、理由和来源必须是文字。`);if([r,o,s].some(e=>/[\r\n|]/.test(e)))throw Error(`第 ${t+1} 题的题干、追问和标签不能包含换行或竖线。`);return{section_id:n.trim(),title:r.trim(),tier:i,type:a,followups:o,tags:s,reason:c,source:l}})}const _=()=>({section_id:``,title:``,tier:`普通`,type:`深挖`,followups:``,tags:``});function v({sessionId:e,record:t,setRecord:n}){let[r,i]=(0,c.useState)(null),[a,o]=(0,c.useState)(``),[s,l]=(0,c.useState)(``),[d,f]=(0,c.useState)(!1),[p,m]=(0,c.useState)(``),h=t.candidates||[];function v(e){n({...t,candidates:e}),i(null),l(``)}async function y(t,n){f(!0),l(``);try{let r=new URL(`study/api/expansion`,document.baseURI);r.searchParams.set(`sessionId`,e);let a=await(await fetch(r,{method:`POST`,credentials:`same-origin`,headers:{"Content-Type":`application/json`},body:JSON.stringify({action:t,...n}),signal:AbortSignal.timeout(12e4)})).json();if(!a.ok)throw Error(a.error?.message||a.error||`操作失败`);t===`preview`?(i(a.data),l(`预览完成，请逐项检查。`)):l(`离线事务已准备。请关闭 dsh 和 Obsidian，再按下方步骤在终端执行；此时尚未入库。`)}catch(e){l(`操作未完成：${e.message}。请检查事务目录及状态，避免重复执行。`)}finally{f(!1)}}function b(e,t,n){v(h.map((r,i)=>i===e?{...r,[t]:n}:r))}function x(){try{let e=g(p);v([...h,...e]),m(``),l(`已导入 ${e.length} 道候选题，请检查并保存记录。`)}catch(e){l(e.message)}}return/* @__PURE__ */ (0,u.jsxs)(`section`,{children:[/* @__PURE__ */ (0,u.jsx)(`h4`,{children:`候选题整批审核`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`可增删和调整题目；此处选择已有专题；新增领域请使用下方入口。专题编号请参考学科地图。编辑后请保存探索记录。`}),/* @__PURE__ */ (0,u.jsxs)(`details`,{children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`粘贴 AI 生成的候选题 JSON`}),/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`候选题数组`,/* @__PURE__ */ (0,u.jsx)(`br`,{}),/* @__PURE__ */ (0,u.jsx)(`textarea`,{rows:6,value:p,onChange:e=>m(e.target.value)})]}),/* @__PURE__ */ (0,u.jsx)(`br`,{}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:x,children:`校验并追加候选题`})]}),h.map((e,t)=>/* @__PURE__ */ (0,u.jsxs)(`fieldset`,{children:[/* @__PURE__ */ (0,u.jsxs)(`legend`,{children:[`候选题 `,t+1]}),/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`专题编号 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.section_id,onChange:e=>b(t,`section_id`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`题干 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.title,onChange:e=>b(t,`title`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`层级 `,/* @__PURE__ */ (0,u.jsx)(`select`,{value:e.tier,onChange:e=>b(t,`tier`,e.target.value),children:[`核心`,`普通`,`自查`].map(e=>/* @__PURE__ */ (0,u.jsx)(`option`,{children:e},e))})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`类型 `,/* @__PURE__ */ (0,u.jsx)(`select`,{value:e.type,onChange:e=>b(t,`type`,e.target.value),children:[`基础`,`深挖`,`场景`].map(e=>/* @__PURE__ */ (0,u.jsx)(`option`,{children:e},e))})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`追问 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.followups,onChange:e=>b(t,`followups`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`标签 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.tags,onChange:e=>b(t,`tags`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`层级理由 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.reason||``,onChange:e=>b(t,`reason`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`来源与版本 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:e.source||``,onChange:e=>b(t,`source`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>v(h.filter((e,n)=>n!==t)),children:`移除`})]},t)),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>v([...h,_()]),children:`添加候选题`}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:d||!h.length,onClick:()=>y(`preview`,{candidates:h}),children:`预览入库影响`}),r&&/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[`核心题总数：`,r.core_before,` → `,r.core_after,`。请核对题干、归属、层级和重复项；预览只检查完全相同题干，还需人工判断相近题。`]}),/* @__PURE__ */ (0,u.jsx)(`ul`,{children:r.candidates.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[e.id,` · `,e.section_id,` · `,e.tier,` · `,e.title,e.exact_matches.length?`（已有相同题：${e.exact_matches.join(`、`)}）`:``]},e.id))}),/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`学习库外的全新事务目录 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:a,onChange:e=>o(e.target.value),placeholder:`填写绝对路径`})]}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:d||!a.trim()||r.candidates.some(e=>e.exact_matches.length),onClick:()=>{window.confirm(`确认以上候选题，准备离线事务？正式题库此时不会改变。`)&&y(`prepare`,{candidates:h,fingerprint:r.fingerprint,transaction_dir:a.trim()})},children:`确认并准备离线事务`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`准备成功后，关闭 dsh 和 Obsidian；在学习库根目录的 PowerShell 中设置 PYTHONPATH 为 _ai，运行以下命令。执行前请检查目录及命令；完成后重开应用核对题库。`}),/* @__PURE__ */ (0,u.jsx)(`pre`,{children:`$env:PYTHONPATH = (Resolve-Path .\\_ai).Path\n'${JSON.stringify({transaction_dir:a.trim()}).replaceAll(`'`,`''`)}' | .\\.venv\\Scripts\\python.exe -m tutor.expansion_cli apply`})]}),s&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:s})]})}function y({sessionId:e,record:t,setRecord:n,core:r}){let i=t.new_domain||{name:``,prefix:``,title:``,tier:`普通`,kind:`深挖`},[a,o]=(0,c.useState)(null),[s,l]=(0,c.useState)(``),[d,f]=(0,c.useState)(``),[p,m]=(0,c.useState)(!1);function h(e,r){n({...t,new_domain:{...i,[e]:r}}),o(null),f(``)}async function g(t){m(!0),f(``);try{let n=new URL(`study/api/expansion`,document.baseURI);n.searchParams.set(`sessionId`,e);let r={action:t,domain:i};t===`prepare-domain`&&Object.assign(r,{fingerprint:a.fingerprint,transaction_dir:s.trim()});let c=await fetch(n,{method:`POST`,credentials:`same-origin`,headers:{"Content-Type":`application/json`},body:JSON.stringify(r),signal:AbortSignal.timeout(12e4)}).then(e=>e.json());if(!c.ok)throw Error(c.error?.message||c.error||`操作失败`);t===`preview-domain`?(o(c.data),f(`预览已生成，请核对领域与首题。`)):f(`已准备离线事务，正式题库尚未改变。关闭 dsh、Obsidian 等写入程序后再执行以下命令。`)}catch(e){f(`操作未完成：${e.message}。请检查事务目录及状态，避免重复执行。`)}finally{m(!1)}}return/* @__PURE__ */ (0,u.jsxs)(`details`,{children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`提议建立新领域`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`新领域需要先指定一道首题。请先与 AI 比较放入已有领域和新建领域的利弊；此处仅准备离线事务。`}),/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`领域名称 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:i.name,onChange:e=>h(`name`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`题号前缀（至少两个大写字母） `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:i.prefix,onChange:e=>h(`prefix`,e.target.value)})]})]}),/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`首题题干 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:i.title,onChange:e=>h(`title`,e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`层级 `,/* @__PURE__ */ (0,u.jsx)(`select`,{value:i.tier,onChange:e=>h(`tier`,e.target.value),children:[`核心`,`普通`,`自查`].map(e=>/* @__PURE__ */ (0,u.jsx)(`option`,{children:e},e))})]}),` `,/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`类型 `,/* @__PURE__ */ (0,u.jsx)(`select`,{value:i.kind,onChange:e=>h(`kind`,e.target.value),children:[`基础`,`深挖`,`场景`].map(e=>/* @__PURE__ */ (0,u.jsx)(`option`,{children:e},e))})]})]}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:p,onClick:()=>g(`preview-domain`),children:`预览新领域`}),a&&/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[`领域：`,a.name,`；首题编号：`,a.question_id,`；题干：`,i.title,`；层级：`,i.tier,`。核心题总数预计：`,r,` → `,r+ +(i.tier===`核心`),`。`]}),/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`学习库外的全新事务目录 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:s,onChange:e=>l(e.target.value)})]}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:p||!s.trim(),onClick:()=>{window.confirm(`确认此领域与首题，准备离线事务？正式题库此时不会改变。`)&&g(`prepare-domain`)},children:`确认并准备离线事务`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`准备成功后关闭 dsh、Obsidian 等写入程序，在学习库根目录的 PowerShell 执行：`}),/* @__PURE__ */ (0,u.jsx)(`pre`,{children:`$env:PYTHONPATH = (Resolve-Path .\\_ai).Path\n'${JSON.stringify({transaction_dir:s.trim()}).replaceAll(`'`,`''`)}' | .\\.venv\\Scripts\\python.exe -m tutor.expansion_cli apply`})]}),d&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:d})]})}function b({sessionId:e,onClose:t,core:n}){let[r,i]=(0,c.useState)([]),[a,o]=(0,c.useState)(()=>{try{return JSON.parse(sessionStorage.getItem(`poplar-exploration-draft:${e}`)||`null`)}catch{return null}}),[s,l]=(0,c.useState)(``),[d,f]=(0,c.useState)(!1);(0,c.useEffect)(()=>{try{a?sessionStorage.setItem(`poplar-exploration-draft:${e}`,JSON.stringify(a)):sessionStorage.removeItem(`poplar-exploration-draft:${e}`)}catch{}},[e,a]);async function p(t,n={}){let r=new URL(`study/api/exploration`,document.baseURI);r.searchParams.set(`sessionId`,e);let i=await(await fetch(r,{method:`POST`,credentials:`same-origin`,headers:{"Content-Type":`application/json`},body:JSON.stringify({action:t,...n}),signal:AbortSignal.timeout(35e3)})).json();if(!i.ok)throw Error(typeof i.error==`string`?i.error:i.error?.message||`操作失败`);return i.result}async function m(){try{i(await p(`list`))}catch(e){l(e.message)}}(0,c.useEffect)(()=>{m()},[e]);async function h(){f(!0);try{await p(`save`,{record:a}),o(null),await m(),l(`已保存探索记录。`)}catch(e){l(e.message)}finally{f(!1)}}async function g(e){if(window.confirm(`确定删除探索记录“${e.title}”吗？`)){f(!0);try{await p(`delete`,{id:e.id,revision:e.revision}),a?.id===e.id&&o(null),await m(),l(`已删除探索记录。`)}catch(e){l(e.message)}finally{f(!1)}}}async function _(e=!1){let t=`请与我共同探索补充学习内容。先让我选择自行提出方向，或请你推荐现有学习路线的缺口或相关新领域。默认讨论式，按需直接讲解；对照现有题库，候选题入库前由我整批审核；探索结束时询问是否保存。请不要修改当前学习进度。\n当我要求整理候选题时，请输出纯 JSON 数组，每项包含 section_id（已有专题编号）、title（单行题干）、tier（核心/普通/自查）、type（基础/深挖/场景）、followups（单行文字）、tags（单行文字）、reason（层级理由）、source（来源和版本）；所有字段均为字符串。题干、追问和标签不含换行或竖线。请根据实际题库查证专题编号，不确定时先询问，不编造。若需新领域请说明归入已有领域与新建领域的利弊，并建议领域名称、未占用的大写英文前缀和一道首题，由我审核。${e&&a?`\n续接探索：${a.title}\n已有摘要：${a.summary||`暂无`}\n请先核对摘要，与我确认从哪里继续。`:``}`;try{await navigator.clipboard.writeText(t),l(`已复制，请在独立会话中粘贴并发送。`)}catch{l(`复制失败，请手动在独立会话中说明要探索补充学习内容。`)}}return/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-panel poplar-controls-graph`,"aria-label":`追加学习知识`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-dock-panel-header`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`追加学习知识`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`独立探索，整理后再审核入库`})]}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-dock-close`,"aria-label":`关闭追加学习知识`,onClick:t,children:`×`})]}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`请先手动新建工作目录为学习库的独立会话，再复制探索指令发送；当前学习会话不会被替换。编辑中的内容会临时保留在本浏览器，完成后请选择保存或放弃。`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>_(!1),children:`复制探索指令`}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:!!a,onClick:()=>{o({title:``,summary:``,status:`探索中`}),l(``)},children:`新建记录`}),a&&/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`p`,{children:/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`标题 `,/* @__PURE__ */ (0,u.jsx)(`input`,{value:a.title||``,maxLength:200,onChange:e=>o({...a,title:e.target.value})})]})}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`探索摘要与下次续接点`,/* @__PURE__ */ (0,u.jsx)(`br`,{}),/* @__PURE__ */ (0,u.jsx)(`textarea`,{rows:6,value:a.summary||``,onChange:e=>o({...a,summary:e.target.value})})]})}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>_(!0),children:`复制摘要续接指令`}),/* @__PURE__ */ (0,u.jsx)(v,{sessionId:e,record:a,setRecord:o}),/* @__PURE__ */ (0,u.jsx)(y,{sessionId:e,record:a,setRecord:o,core:n}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:d||!a.title.trim(),onClick:h,children:`保存记录`}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>o(null),children:`放弃未保存修改`})]}),/* @__PURE__ */ (0,u.jsx)(`h4`,{children:`已保存的探索`}),r.length===0?/* @__PURE__ */ (0,u.jsx)(`p`,{children:`暂无记录`}):r.map(e=>/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:e.title}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:!!a,onClick:()=>{o(e),l(``)},children:`继续整理`}),` `,/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,disabled:d||!!a,onClick:()=>g(e),children:`删除`})]},e.id)),s&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:s})]})}var x=`.poplar-dock-summary { margin: 0 0 6px; padding: 7px 10px; border: 1px solid var(--dock-border); border-radius: 10px; background: var(--dock-bg); color: var(--dock-muted); font-size: 12px; }\r
.poplar-dock-summary-line { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 14px; }\r
.poplar-dock-summary-label { display: inline-flex; align-items: center; gap: 5px; color: var(--dock-text); font-weight: 650; }\r
.poplar-dock-summary-label small { color: var(--dock-muted); font-weight: 500; }\r
.poplar-brand-tree { width: 18px; height: 18px; color: light-dark(#687f54, #b2c99f); flex: none; }\r
.poplar-dock-summary strong { color: var(--dock-text); font-variant-numeric: tabular-nums; }\r
.poplar-dock-summary button { margin-left: auto; border: 0; background: transparent; color: var(--dock-text); cursor: pointer; }\r
.poplar-dock-summary > small { display: block; margin-top: 5px; }\r
.poplar-dock-summary-detail { max-height: min(45vh, 420px); overflow: auto; padding-top: 8px; }\r
@media (max-width: 520px) { .poplar-dock-summary-line { gap: 5px 9px; } }\r
/* 侧栏与聊天正文保持独立，空间不足时由布局逻辑隐藏。 */\r
.poplar-gutter { position:fixed; z-index:20; width:190px; box-sizing:border-box; overflow:auto; border:1px solid #e3e9e0; border-radius:18px; background:#fff; color:#243c33; box-shadow:0 14px 36px rgba(39,65,49,.06); font:12px/1.5 system-ui,"Microsoft YaHei",sans-serif; scrollbar-width:thin; scrollbar-color:#cbd8cb transparent; }\r
.poplar-gutter-brand { background:linear-gradient(160deg,#f4f8ee 0%,#edf5ea 62%,#e3efdf 100%); padding:17px 16px 13px; overflow:hidden; }\r
.poplar-brand-heading { display:flex; align-items:center; gap:8px; font-size:10px; font-weight:800; letter-spacing:.13em; color:#405d4a; }\r
.poplar-brand-heading em { font-style:normal; font-weight:500; color:#8ca18b; }\r
.poplar-brand-symbol { display:grid; place-items:center; width:27px; height:27px; border-radius:9px; background:#315c46; color:#edf5e7; font-size:17px; }\r
.poplar-brand-title { margin-top:22px; }\r
.poplar-brand-title small,.poplar-progress-header small { font-size:9px; letter-spacing:.1em; color:#79907b; }\r
.poplar-brand-title h2 { margin:5px 0 7px; font-size:25px; letter-spacing:.08em; line-height:1.2; }\r
.poplar-brand-title h2 span { font-size:10px; letter-spacing:0; font-weight:500; color:#79907b; }\r
.poplar-brand-title p { margin:0; color:#68806d; font-size:11px; line-height:1.7; }\r
.poplar-tree-art { display:block; width:100%; height:96px; color:#659271; margin:4px 0 -1px; }\r
.poplar-current { padding:12px; border:1px solid rgba(125,157,124,.2); border-radius:12px; background:rgba(255,255,255,.68); }\r
.poplar-section-label { display:flex; justify-content:space-between; align-items:center; color:#78907b; font-size:10px; }\r
.poplar-live-dot { width:6px; height:6px; border-radius:50%; background:#8aaf80; }\r
.poplar-current strong { display:block; margin-top:6px; font-size:12px; }\r
.poplar-current p { margin:4px 0 0; font-size:10px; color:#849487; }\r
.poplar-brand-footer { display:flex; justify-content:space-between; margin-top:15px; font-size:8px; letter-spacing:.08em; color:#8da18d; }\r
.poplar-gutter-progress { padding:17px 15px 13px; }\r
.poplar-progress-header { display:flex; justify-content:space-between; align-items:center; }\r
.poplar-progress-header h3 { margin:2px 0 0; font-size:17px; letter-spacing:.02em; }\r
.poplar-progress-header > span { display:grid; place-items:center; width:30px; height:30px; border-radius:10px; background:#edf5eb; color:#709577; font-size:18px; }\r
.poplar-progress-card { margin-top:15px; padding:12px; border-radius:12px; background:#f3f7f1; }\r
.poplar-gutter-count { margin:3px 0 8px; font-size:27px; line-height:1.15; font-weight:700; font-variant-numeric:tabular-nums; }\r
.poplar-gutter-count span { font-size:12px; font-weight:400; color:#9baaa0; }\r
.poplar-gutter-count b { float:right; padding-top:10px; font-size:10px; color:#709479; }\r
.poplar-meter { height:5px; border-radius:9px; background:#dfe9dc; overflow:hidden; }\r
.poplar-meter i { display:block; height:100%; border-radius:inherit; background:#6a9a73; }\r
.poplar-section-title { display:flex; align-items:baseline; justify-content:space-between; margin-top:17px; }\r
.poplar-section-title strong { font-size:11px; }.poplar-section-title span { font-size:9px; color:#99a99c; }\r
.poplar-gutter-days { display:grid; grid-template-columns:repeat(7,1fr); gap:4px; margin-top:10px; }\r
.poplar-gutter-days div { display:grid; gap:4px; text-align:center; }.poplar-gutter-days small { color:#91a093; font-size:9px; }\r
.poplar-gutter-days i { height:9px; border-radius:3px; background:#edf1eb; }.poplar-gutter-days i[data-on="true"] { background:#6f9f79; }.poplar-gutter-days i:last-child[data-on="true"] { background:#c9a773; }\r
.poplar-day-legend { display:flex; gap:10px; margin-top:8px; font-size:9px; color:#95a397; }.poplar-day-legend i { display:inline-block; width:6px; height:6px; border-radius:2px; background:#6f9f79; }.poplar-day-legend span:last-child i { background:#c9a773; }\r
.poplar-domain-title { padding-top:12px; border-top:1px solid #eef1ec; }\r
.poplar-gutter-domain { display:flex; justify-content:space-between; gap:5px; padding-top:7px; font-size:10px; color:#607568; }.poplar-gutter-domain span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }.poplar-gutter-domain b { white-space:nowrap; color:#466b51; }.poplar-gutter-domain em { font-style:normal; font-weight:400; color:#a1aea1; }\r
.poplar-data-note { margin:12px 0 0; color:#9ca99b; font-size:9px; }\r
\r
.poplar-gutter-compact .poplar-tree-art { height:55px; }\r
.poplar-gutter-progress.poplar-gutter-compact .poplar-domain-title, .poplar-gutter-progress.poplar-gutter-compact .poplar-gutter-domain { display:none; }\r
\r
/* 两侧使用聊天正文之外的完整留白，窄窗口仍由测量逻辑回退。 */\r
.poplar-gutter { min-width:190px; }\r
.poplar-gutter-brand { display:flex; flex-direction:column; padding:22px; overflow:auto; }\r
.poplar-brand-title { margin-top:clamp(22px, 5vh, 64px); }\r
.poplar-tree-art { flex:1 1 120px; min-height:55px; max-height:240px; margin:14px 0; }\r
.poplar-current { padding:16px; }\r
.poplar-brand-footer { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:auto; padding-top:24px; }\r
.poplar-brand-footer div { border-top:1px solid #cbdccb; padding-top:10px; min-width:0; }\r
.poplar-brand-footer small,.poplar-brand-footer strong { display:block; font-size:10px; letter-spacing:0; }\r
.poplar-brand-footer strong { margin-top:5px; color:#56735e; overflow-wrap:anywhere; }\r
.poplar-brand-footer p { grid-column:1/-1; margin:12px 0 0; font-size:10px; color:#7f9683; }\r
.poplar-gutter-progress { padding:22px; }\r
.poplar-today { margin-top:18px; padding:15px; border-radius:12px; background:#f7f8f4; }\r
.poplar-today-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }\r
.poplar-today-grid div { display:flex; align-items:baseline; gap:7px; }\r
.poplar-today-grid b { font-size:21px; color:#385d45; font-variant-numeric:tabular-nums; }\r
.poplar-today-grid small,.poplar-today p { color:#819486; font-size:10px; }\r
.poplar-today p { margin:8px 0 0; }\r
.poplar-gutter-progress.poplar-gutter-compact .poplar-today { padding:9px; margin-top:10px; }\r
.poplar-gutter-brand.poplar-gutter-compact .poplar-brand-footer { padding-top:10px; gap:6px; }\r
\r
.poplar-brand-footer a { display:block; margin-top:5px; color:#315c46; font-size:10px; letter-spacing:0; text-decoration:underline; overflow-wrap:anywhere; }\r
.poplar-brand-footer .poplar-version { grid-column:1/-1; }\r
.poplar-version button { border:0; padding:0; margin-top:6px; background:none; color:#315c46; font-size:10px; cursor:pointer; text-decoration:underline; }\r
.poplar-version p { margin:5px 0 0; overflow-wrap:anywhere; }\r
\r
.poplar-toolbox { padding:14px; margin-bottom:20px; border:1px solid #e3ebe0; border-radius:14px; background:linear-gradient(135deg,#f4f8f1,#fff); }\r
.poplar-toolbox-title { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; }\r
.poplar-toolbox-title strong { font-size:12px; color:#294b38; }\r
.poplar-toolbox-title span { font-size:9px; color:#869b88; }\r
.poplar-toolbox .poplar-dock-tools { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }\r
.poplar-toolbox .poplar-dock-tool { display:flex; align-items:center; justify-content:center; gap:5px; min-width:0; padding:9px 5px; border:1px solid #dce8da; border-radius:9px; background:#fff; color:#385b43; font:600 11px/1.3 system-ui,"Microsoft YaHei",sans-serif; cursor:pointer; }\r
.poplar-toolbox .poplar-dock-tool:hover,.poplar-toolbox .poplar-dock-tool[aria-expanded="true"] { background:#e9f2e7; border-color:#b9d0b8; }\r
.poplar-toolbox .poplar-tool-icon { width:15px; height:15px; flex:none; }\r
\r
.poplar-next-tasks { margin-top:16px; padding-top:1px; border-top:1px solid #eef1ec; }\r
.poplar-next-task { display:flex; align-items:flex-start; justify-content:space-between; gap:8px; padding:10px 0; border-bottom:1px solid #edf1eb; }\r
.poplar-next-task > div { min-width:0; }\r
.poplar-next-task strong { color:#355943; font-size:11px; }\r
.poplar-next-task small { margin-left:7px; color:#84988a; font-size:10px; }\r
.poplar-next-task p,.poplar-next-empty,.poplar-next-notice { margin:5px 0 0; color:#718678; font-size:10px; overflow-wrap:anywhere; }\r
.poplar-next-task button { flex:none; border:0; border-radius:7px; padding:5px 7px; background:#edf5eb; color:#426d50; cursor:pointer; font-size:10px; }\r
.poplar-next-task button:disabled { opacity:.55; cursor:default; }\r
.poplar-next-tasks summary { padding:8px 0; color:#567b60; font-size:10px; cursor:pointer; }\r
\r
.poplar-growth-info { margin:0 0 12px; padding:0 3px; color:#69836e; font-size:10px; }\r
.poplar-growth-info span,.poplar-growth-info strong { display:block; }\r
.poplar-growth-info strong { margin-top:4px; font-weight:500; color:#456a50; }\r
.poplar-continue { margin-top:10px; padding:6px 9px; border:1px solid #c8dcc9; border-radius:8px; background:#f7fbf5; color:#315c46; font:inherit; cursor:pointer; }\r
.poplar-continue:hover { background:#e7f1e4; }\r
.poplar-continue:focus-visible { outline:2px solid #668e70; outline-offset:2px; }\r
\r
/* 阶段变化时轻柔生长一次，静止状态不持续晃动。 */\r
.poplar-tree-growth { transform-origin: 80px 137px; animation: poplar-sprout .75s ease-out both; }\r
@keyframes poplar-sprout { from { opacity: .3; transform: scale(.86); } to { opacity: 1; transform: scale(1); } }\r
@media (prefers-reduced-motion: reduce) { .poplar-tree-growth { animation: none; } }\r
`,S=`.poplar-quick-actions { padding: 14px; margin: 0 0 18px; border: 1px solid #e1eade; border-radius: 14px; background: #f8faf6; color: #294b38; }
.poplar-quick-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
.poplar-quick-heading strong { font-size: 12px; }
.poplar-quick-heading small { color: #819787; font-size: 9px; }
.poplar-quick-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; margin-top: 10px; }
.poplar-quick-grid button { border: 1px solid #dce8da; border-radius: 9px; padding: 9px 4px; background: #fff; color: #385b43; font: 600 11px/1.3 system-ui, 'Microsoft YaHei', sans-serif; cursor: pointer; }
.poplar-quick-grid button:hover { background: #e9f2e7; }
.poplar-quick-actions p { margin: 8px 0 0; font-size: 10px; color: #58725d; }
.poplar-quick-subtitle { margin-top: 13px; color: #819787; font-size: 10px; }
`;function C(e){let t=(e?.queue??[]).some(e=>e.kind===`进行中`),n=!!e?.active?.length&&!t;return{primary:[[`start`,n||t?`继续学习`:`开始学习`],[`module`,`选择学习模块`],[`review`,`只复习`],[`end`,`结束学习`]],learning:n?[[`hint`,`给我一点提示`],[`explain`,`直接讲解`],[`draw`,`帮我画图`]]:[]}}function w(e,t){let n=t?.active?.[0],r=n?`当前进行中的学习题是 ${n.question}。`:``,i=t?.queue?.length,a=Number.isInteger(i)?`当前待复测 ${i} 题。`:``;return{start:`请核对当前白杨学习状态并按学习协议开始今天的学习。${r}${a}如有进行中的任务先协助我继续，否则以文字列出领域及其专题供我选择，选择专题后通过 study_pick 的 section_id 选题。`,end:`请核对当前白杨学习状态并按协议结束本次会话。${r}处理进行中的题并记录收尾，不要假定已闭环。`,review:`请核对当前白杨学习状态，安排一次单独复习。${a}只进行复习，不开启新题；先核对到期复测和闪卡，由我选择，遵循闭卷复测规则并记录实际结果。`,module:`请核对当前白杨学习状态，结合学科地图以文字列出可选学习领域、专题及其核心题数，由我选择；选择专题后通过 study_pick 的 section_id 选题。${r}如有进行中任务先说明并按暂存规则处理，不要替我选择领域。`,hint:`请先核对当前学习状态和我是否已有真实尝试；如果还没有，先让我尝试。如果已有尝试，请按白杨提示层级给我一个提示，不直接透露答案。`,explain:`请先核对当前学习状态，对当前知识点直接讲解，结合原理和设计取舍，并遵循白杨学习与画布规则。`,draw:`请先核对当前学习状态，按白杨画布规范用图解释当前知识点及各部分关系，并配文字说明。`}[e]}function T({progress:e,inputActions:t,useInput:n}){let r=n(e=>e),[i,a]=(0,c.useState)(``);function o(n){r.phase!==`plain`||r.draft.trim()||r.attachmentIds.length||r.occurrences.length?a(`请先发送或清空当前输入内容，再使用快捷指令。`):t.insertText(w(n,e),t.captureInsertion())?a(`已填入输入框，请检查后自行发送。`):a(`输入框暂时不可用，请稍后重试。`)}let s=C(e),l=e=>e.map(([e,t])=>/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,onClick:()=>o(e),children:t},e));return/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-quick-actions`,"aria-label":`学习快捷指令`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-quick-heading`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`学习快捷指令`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:`生成指令 · 自行发送`})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-quick-grid`,children:l(s.primary)}),s.learning.length>0&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-quick-subtitle`,children:`学习中`}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-quick-grid`,children:l(s.learning)})]}),i&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:i})]})}function E(e,t,n,r){if(isNaN(t)||isNaN(n))return e;var i,a=e._root,o={data:r},s=e._x0,c=e._y0,l=e._x1,u=e._y1,d,f,p,m,h,g,_,v;if(!a)return e._root=o,e;for(;a.length;)if((h=t>=(d=(s+l)/2))?s=d:l=d,(g=n>=(f=(c+u)/2))?c=f:u=f,i=a,!(a=a[_=g<<1|h]))return i[_]=o,e;if(p=+e._x.call(null,a.data),m=+e._y.call(null,a.data),t===p&&n===m)return o.next=a,i?i[_]=o:e._root=o,e;do i=i?i[_]=[,,,,]:e._root=[,,,,],(h=t>=(d=(s+l)/2))?s=d:l=d,(g=n>=(f=(c+u)/2))?c=f:u=f;while((_=g<<1|h)==(v=(m>=f)<<1|p>=d));return i[v]=a,i[_]=o,e}function D(e,t,n,r,i){this.node=e,this.x0=t,this.y0=n,this.x1=r,this.y1=i}function O(e){return e[0]}function k(e){return e[1]}function A(e,t,n){var r=new j(t??O,n??k,NaN,NaN,NaN,NaN);return e==null?r:r.addAll(e)}function j(e,t,n,r,i,a){this._x=e,this._y=t,this._x0=n,this._y0=r,this._x1=i,this._y1=a,this._root=void 0}function M(e){for(var t={data:e.data},n=t;e=e.next;)n=n.next={data:e.data};return t}var N=A.prototype=j.prototype;N.copy=function(){var e=new j(this._x,this._y,this._x0,this._y0,this._x1,this._y1),t=this._root,n,r;if(!t)return e;if(!t.length)return e._root=M(t),e;for(n=[{source:t,target:e._root=[,,,,]}];t=n.pop();)for(var i=0;i<4;++i)(r=t.source[i])&&(r.length?n.push({source:r,target:t.target[i]=[,,,,]}):t.target[i]=M(r));return e},N.add=function(e){let t=+this._x.call(null,e),n=+this._y.call(null,e);return E(this.cover(t,n),t,n,e)},N.addAll=function(e){Array.isArray(e)||(e=Array.from(e));let t=e.length,n=new Float64Array(t),r=new Float64Array(t),i=1/0,a=i,o=-i,s=o;for(let c=0,l,u,d;c<t;++c)isNaN(u=+this._x.call(null,l=e[c]))||isNaN(d=+this._y.call(null,l))?n[c]=NaN:(n[c]=u,r[c]=d,u<i&&(i=u),u>o&&(o=u),d<a&&(a=d),d>s&&(s=d));if(i>o||a>s)return this;this.cover(i,a).cover(o,s);for(let i=0;i<t;++i)E(this,n[i],r[i],e[i]);return this},N.cover=function(e,t){if(isNaN(e=+e)||isNaN(t=+t))return this;var n=this._x0,r=this._y0,i=this._x1,a=this._y1;if(isNaN(n))i=(n=Math.floor(e))+1,a=(r=Math.floor(t))+1;else{for(var o=i-n||1,s=this._root,c,l;n>e||e>=i||r>t||t>=a;)switch(l=(t<r)<<1|e<n,c=[,,,,],c[l]=s,s=c,o*=2,l){case 0:i=n+o,a=r+o;break;case 1:n=i-o,a=r+o;break;case 2:i=n+o,r=a-o;break;case 3:n=i-o,r=a-o}this._root&&this._root.length&&(this._root=s)}return this._x0=n,this._y0=r,this._x1=i,this._y1=a,this},N.data=function(){var e=[];return this.visit(function(t){if(!t.length)do e.push(t.data);while(t=t.next)}),e},N.extent=function(e){return arguments.length?this.cover(+e[0][0],+e[0][1]).cover(+e[1][0],+e[1][1]):isNaN(this._x0)?void 0:[[this._x0,this._y0],[this._x1,this._y1]]},N.find=function(e,t,n){var r,i=this._x0,a=this._y0,o,s,c,l,u=this._x1,d=this._y1,f=[],p=this._root,m,h;for(p&&f.push(new D(p,i,a,u,d)),n==null?n=1/0:(i=e-n,a=t-n,u=e+n,d=t+n,n*=n);m=f.pop();)if(!(!(p=m.node)||(o=m.x0)>u||(s=m.y0)>d||(c=m.x1)<i||(l=m.y1)<a)){if(p.length){var g=(o+c)/2,_=(s+l)/2;f.push(new D(p[3],g,_,c,l),new D(p[2],o,_,g,l),new D(p[1],g,s,c,_),new D(p[0],o,s,g,_)),(h=(t>=_)<<1|e>=g)&&(m=f[f.length-1],f[f.length-1]=f[f.length-1-h],f[f.length-1-h]=m)}else{var v=e-+this._x.call(null,p.data),y=t-+this._y.call(null,p.data),b=v*v+y*y;if(b<n){var x=Math.sqrt(n=b);i=e-x,a=t-x,u=e+x,d=t+x,r=p.data}}}return r},N.remove=function(e){if(isNaN(u=+this._x.call(null,e))||isNaN(d=+this._y.call(null,e)))return this;var t,n=this._root,r,i,a,o=this._x0,s=this._y0,c=this._x1,l=this._y1,u,d,f,p,m,h,g,_;if(!n)return this;if(n.length)for(;;){if((m=u>=(f=(o+c)/2))?o=f:c=f,(h=d>=(p=(s+l)/2))?s=p:l=p,t=n,!(n=n[g=h<<1|m]))return this;if(!n.length)break;(t[g+1&3]||t[g+2&3]||t[g+3&3])&&(r=t,_=g)}for(;n.data!==e;)if(i=n,!(n=n.next))return this;return(a=n.next)&&delete n.next,i?(a?i.next=a:delete i.next,this):t?(a?t[g]=a:delete t[g],(n=t[0]||t[1]||t[2]||t[3])&&n===(t[3]||t[2]||t[1]||t[0])&&!n.length&&(r?r[_]=n:this._root=n),this):(this._root=a,this)},N.removeAll=function(e){for(var t=0,n=e.length;t<n;++t)this.remove(e[t]);return this},N.root=function(){return this._root},N.size=function(){var e=0;return this.visit(function(t){if(!t.length)do++e;while(t=t.next)}),e},N.visit=function(e){var t=[],n,r=this._root,i,a,o,s,c;for(r&&t.push(new D(r,this._x0,this._y0,this._x1,this._y1));n=t.pop();)if(!e(r=n.node,a=n.x0,o=n.y0,s=n.x1,c=n.y1)&&r.length){var l=(a+s)/2,u=(o+c)/2;(i=r[3])&&t.push(new D(i,l,u,s,c)),(i=r[2])&&t.push(new D(i,a,u,l,c)),(i=r[1])&&t.push(new D(i,l,o,s,u)),(i=r[0])&&t.push(new D(i,a,o,l,u))}return this},N.visitAfter=function(e){var t=[],n=[],r;for(this._root&&t.push(new D(this._root,this._x0,this._y0,this._x1,this._y1));r=t.pop();){var i=r.node;if(i.length){var a,o=r.x0,s=r.y0,c=r.x1,l=r.y1,u=(o+c)/2,d=(s+l)/2;(a=i[0])&&t.push(new D(a,o,s,u,d)),(a=i[1])&&t.push(new D(a,u,s,c,d)),(a=i[2])&&t.push(new D(a,o,d,u,l)),(a=i[3])&&t.push(new D(a,u,d,c,l))}n.push(r)}for(;r=n.pop();)e(r.node,r.x0,r.y0,r.x1,r.y1);return this},N.x=function(e){return arguments.length?(this._x=e,this):this._x},N.y=function(e){return arguments.length?(this._y=e,this):this._y};function P(e){return function(){return e}}function F(e){return(e()-.5)*1e-6}function I(e){return e.x+e.vx}function ee(e){return e.y+e.vy}function te(e){var t,n,r,i=1,a=1;typeof e!=`function`&&(e=P(e==null?1:+e));function o(){for(var e,o=t.length,c,l,u,d,f,p,m=0;m<a;++m)for(c=A(t,I,ee).visitAfter(s),e=0;e<o;++e)l=t[e],f=n[l.index],p=f*f,u=l.x+l.vx,d=l.y+l.vy,c.visit(h);function h(e,t,n,a,o){var s=e.data,c=e.r,m=f+c;if(s){if(s.index>l.index){var h=u-s.x-s.vx,g=d-s.y-s.vy,_=h*h+g*g;_<m*m&&(h===0&&(h=F(r),_+=h*h),g===0&&(g=F(r),_+=g*g),_=(m-(_=Math.sqrt(_)))/_*i,l.vx+=(h*=_)*(m=(c*=c)/(p+c)),l.vy+=(g*=_)*m,s.vx-=h*(m=1-m),s.vy-=g*m)}}else return t>u+m||a<u-m||n>d+m||o<d-m}}function s(e){if(e.data)return e.r=n[e.data.index];for(var t=e.r=0;t<4;++t)e[t]&&e[t].r>e.r&&(e.r=e[t].r)}function c(){if(t){var r,i=t.length,a;for(n=Array(i),r=0;r<i;++r)a=t[r],n[a.index]=+e(a,r,t)}}return o.initialize=function(e,n){t=e,r=n,c()},o.iterations=function(e){return arguments.length?(a=+e,o):a},o.strength=function(e){return arguments.length?(i=+e,o):i},o.radius=function(t){return arguments.length?(e=typeof t==`function`?t:P(+t),c(),o):e},o}function ne(e){return e.index}function re(e,t){var n=e.get(t);if(!n)throw Error(`node not found: `+t);return n}function ie(e){var t=ne,n=d,r,i=P(30),a,o,s,c,l,u=1;e??=[];function d(e){return 1/Math.min(s[e.source.index],s[e.target.index])}function f(t){for(var n=0,i=e.length;n<u;++n)for(var o=0,s,d,f,p,m,h,g;o<i;++o)s=e[o],d=s.source,f=s.target,p=f.x+f.vx-d.x-d.vx||F(l),m=f.y+f.vy-d.y-d.vy||F(l),h=Math.sqrt(p*p+m*m),h=(h-a[o])/h*t*r[o],p*=h,m*=h,f.vx-=p*(g=c[o]),f.vy-=m*g,d.vx+=p*(g=1-g),d.vy+=m*g}function p(){if(o){var n,i=o.length,l=e.length,u=new Map(o.map((e,n)=>[t(e,n,o),e])),d;for(n=0,s=Array(i);n<l;++n)d=e[n],d.index=n,typeof d.source!=`object`&&(d.source=re(u,d.source)),typeof d.target!=`object`&&(d.target=re(u,d.target)),s[d.source.index]=(s[d.source.index]||0)+1,s[d.target.index]=(s[d.target.index]||0)+1;for(n=0,c=Array(l);n<l;++n)d=e[n],c[n]=s[d.source.index]/(s[d.source.index]+s[d.target.index]);r=Array(l),m(),a=Array(l),h()}}function m(){if(o)for(var t=0,i=e.length;t<i;++t)r[t]=+n(e[t],t,e)}function h(){if(o)for(var t=0,n=e.length;t<n;++t)a[t]=+i(e[t],t,e)}return f.initialize=function(e,t){o=e,l=t,p()},f.links=function(t){return arguments.length?(e=t,p(),f):e},f.id=function(e){return arguments.length?(t=e,f):t},f.iterations=function(e){return arguments.length?(u=+e,f):u},f.strength=function(e){return arguments.length?(n=typeof e==`function`?e:P(+e),m(),f):n},f.distance=function(e){return arguments.length?(i=typeof e==`function`?e:P(+e),h(),f):i},f}var ae={value:()=>{}};function oe(){for(var e=0,t=arguments.length,n={},r;e<t;++e){if(!(r=arguments[e]+``)||r in n||/[\s.]/.test(r))throw Error(`illegal type: `+r);n[r]=[]}return new L(n)}function L(e){this._=e}function se(e,t){return e.trim().split(/^|\s+/).map(function(e){var n=``,r=e.indexOf(`.`);if(r>=0&&(n=e.slice(r+1),e=e.slice(0,r)),e&&!t.hasOwnProperty(e))throw Error(`unknown type: `+e);return{type:e,name:n}})}L.prototype=oe.prototype={constructor:L,on:function(e,t){var n=this._,r=se(e+``,n),i,a=-1,o=r.length;if(arguments.length<2){for(;++a<o;)if((i=(e=r[a]).type)&&(i=ce(n[i],e.name)))return i}else{if(t!=null&&typeof t!=`function`)throw Error(`invalid callback: `+t);for(;++a<o;)if(i=(e=r[a]).type)n[i]=le(n[i],e.name,t);else if(t==null)for(i in n)n[i]=le(n[i],e.name,null);return this}},copy:function(){var e={},t=this._;for(var n in t)e[n]=t[n].slice();return new L(e)},call:function(e,t){if((i=arguments.length-2)>0)for(var n=Array(i),r=0,i,a;r<i;++r)n[r]=arguments[r+2];if(!this._.hasOwnProperty(e))throw Error(`unknown type: `+e);for(a=this._[e],r=0,i=a.length;r<i;++r)a[r].value.apply(t,n)},apply:function(e,t,n){if(!this._.hasOwnProperty(e))throw Error(`unknown type: `+e);for(var r=this._[e],i=0,a=r.length;i<a;++i)r[i].value.apply(t,n)}};function ce(e,t){for(var n=0,r=e.length,i;n<r;++n)if((i=e[n]).name===t)return i.value}function le(e,t,n){for(var r=0,i=e.length;r<i;++r)if(e[r].name===t){e[r]=ae,e=e.slice(0,r).concat(e.slice(r+1));break}return n!=null&&e.push({name:t,value:n}),e}var R=0,z=0,B=0,ue=1e3,V,H,U=0,W=0,G=0,K=typeof performance==`object`&&performance.now?performance:Date,de=typeof window==`object`&&window.requestAnimationFrame?window.requestAnimationFrame.bind(window):function(e){setTimeout(e,17)};function fe(){return W||=(de(pe),K.now()+G)}function pe(){W=0}function me(){this._call=this._time=this._next=null}me.prototype=he.prototype={constructor:me,restart:function(e,t,n){if(typeof e!=`function`)throw TypeError(`callback is not a function`);n=(n==null?fe():+n)+(t==null?0:+t),!this._next&&H!==this&&(H?H._next=this:V=this,H=this),this._call=e,this._time=n,be()},stop:function(){this._call&&(this._call=null,this._time=1/0,be())}};function he(e,t,n){var r=new me;return r.restart(e,t,n),r}function ge(){fe(),++R;for(var e=V,t;e;)(t=W-e._time)>=0&&e._call.call(void 0,t),e=e._next;--R}function _e(){W=(U=K.now())+G,R=z=0;try{ge()}finally{R=0,ye(),W=0}}function ve(){var e=K.now(),t=e-U;t>ue&&(G-=t,U=e)}function ye(){for(var e,t=V,n,r=1/0;t;)t._call?(r>t._time&&(r=t._time),e=t,t=t._next):(n=t._next,t._next=null,t=e?e._next=n:V=n);H=e,be(r)}function be(e){R||(z&&=clearTimeout(z),e-W>24?(e<1/0&&(z=setTimeout(_e,Math.ceil(e-K.now()-G)+1)),B&&=clearInterval(B)):(B||=(U=K.now(),setInterval(ve,ue)),R=1,de(_e)))}const xe=4294967296;function Se(){let e=1;return()=>(e=(1664525*e+0x3c6ef35f)%xe)/xe}var Ce=10,we=Math.PI*(3-Math.sqrt(5));function Te(e){var t,n=1,r=.001,i=1-r**(1/300),a=0,o=.6,s=/* @__PURE__ */ new Map,c=he(d),l=oe(`tick`,`end`),u=Se();e??=[];function d(){f(),l.call(`tick`,t),n<r&&(c.stop(),l.call(`end`,t))}function f(r){var c,l=e.length,u;r===void 0&&(r=1);for(var d=0;d<r;++d)for(n+=(a-n)*i,s.forEach(function(e){e(n)}),c=0;c<l;++c)u=e[c],u.fx==null?u.x+=u.vx*=o:(u.x=u.fx,u.vx=0),u.fy==null?u.y+=u.vy*=o:(u.y=u.fy,u.vy=0);return t}function p(){for(var t=0,n=e.length,r;t<n;++t){if(r=e[t],r.index=t,r.fx!=null&&(r.x=r.fx),r.fy!=null&&(r.y=r.fy),isNaN(r.x)||isNaN(r.y)){var i=Ce*Math.sqrt(.5+t),a=t*we;r.x=i*Math.cos(a),r.y=i*Math.sin(a)}(isNaN(r.vx)||isNaN(r.vy))&&(r.vx=r.vy=0)}}function m(t){return t.initialize&&t.initialize(e,u),t}return p(),t={tick:f,restart:function(){return c.restart(d),t},stop:function(){return c.stop(),t},nodes:function(n){return arguments.length?(e=n,p(),s.forEach(m),t):e},alpha:function(e){return arguments.length?(n=+e,t):n},alphaMin:function(e){return arguments.length?(r=+e,t):r},alphaDecay:function(e){return arguments.length?(i=+e,t):+i},alphaTarget:function(e){return arguments.length?(a=+e,t):a},velocityDecay:function(e){return arguments.length?(o=1-e,t):1-o},randomSource:function(e){return arguments.length?(u=e,s.forEach(m),t):u},force:function(e,n){return arguments.length>1?(n==null?s.delete(e):s.set(e,m(n)),t):s.get(e)},find:function(t,n,r){var i=0,a=e.length,o,s,c,l,u;for(r==null?r=1/0:r*=r,i=0;i<a;++i)l=e[i],o=t-l.x,s=n-l.y,c=o*o+s*s,c<r&&(u=l,r=c);return u},on:function(e,n){return arguments.length>1?(l.on(e,n),t):l.on(e)}}}function Ee(e){var t=P(.1),n,r,i;typeof e!=`function`&&(e=P(e==null?0:+e));function a(e){for(var t=0,a=n.length,o;t<a;++t)o=n[t],o.vx+=(i[t]-o.x)*r[t]*e}function o(){if(n){var a,o=n.length;for(r=Array(o),i=Array(o),a=0;a<o;++a)r[a]=isNaN(i[a]=+e(n[a],a,n))?0:+t(n[a],a,n)}}return a.initialize=function(e){n=e,o()},a.strength=function(e){return arguments.length?(t=typeof e==`function`?e:P(+e),o(),a):t},a.x=function(t){return arguments.length?(e=typeof t==`function`?t:P(+t),o(),a):e},a}function De(e){var t=P(.1),n,r,i;typeof e!=`function`&&(e=P(e==null?0:+e));function a(e){for(var t=0,a=n.length,o;t<a;++t)o=n[t],o.vy+=(i[t]-o.y)*r[t]*e}function o(){if(n){var a,o=n.length;for(r=Array(o),i=Array(o),a=0;a<o;++a)r[a]=isNaN(i[a]=+e(n[a],a,n))?0:+t(n[a],a,n)}}return a.initialize=function(e){n=e,o()},a.strength=function(e){return arguments.length?(t=typeof e==`function`?e:P(+e),o(),a):t},a.y=function(t){return arguments.length?(e=typeof t==`function`?t:P(+t),o(),a):e},a}function Oe(e){let t=e.active[0];if(t){let{verdicts:e,since:n,relearning:r}=t,i=e>0?`已记录 ${e} 次判定`:`待记录首次判定`;return{...t,action:r?`继续重学`:`继续学习`,why:n?`${n} 开始 · ${i}`:i}}let n=e.queue[0];return n?{...n,action:n.kind===`进行中`?`继续复测`:`开始复测`}:null}function q(e,t){return t?e.nodes.filter(e=>e.questions.includes(t)).map(e=>e.id):[]}function ke({data:e,openGraph:t,returnToChat:n}){let{progress:r,graph:i,mapSummary:a}=e,o=Oe(r),[s,l]=(0,c.useState)(null),[d,f]=(0,c.useState)(null);(0,c.useEffect)(()=>{l(null),f(null)},[o?.question,o?.action]);async function p(){let e=o.action.includes(`复测`)?`复测 ${o.question}`:`${o.action} ${o.question}`;try{await navigator.clipboard.writeText(e),l(o.question),f(null)}catch{f(`请在对话里输入「${e}」。`)}}let m=/* @__PURE__ */ new Date(`${r.today}T12:00:00`),h=Number.isNaN(m.getTime())?[]:Array.from({length:7},(e,t)=>{let n=new Date(m);n.setDate(m.getDate()-6+t);let i=`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,`0`)}-${String(n.getDate()).padStart(2,`0`)}`,a=(r.activity??[]).filter(e=>e.day===i);return{day:i,learn:a.some(e=>e.type===`question.begin`),closed:a.filter(e=>e.type===`question.close`).length,review:a.some(e=>e.type===`question.retest`||e.type===`srs.grade`)}});return/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-progress`,children:[/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-progress-section poplar-activity`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`最近 7 天`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:`学习足迹`})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-activity-grid`,children:h.map(e=>/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-activity-day`,children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:e.day.slice(5)}),/* @__PURE__ */ (0,u.jsx)(`span`,{"data-active":e.learn,children:`学`}),/* @__PURE__ */ (0,u.jsx)(`span`,{"data-active":e.review,children:`复`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:e.closed?`闭环 ${e.closed}`:`—`})]},e.day))}),h.length===0&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:`学习日期不可用，请稍后重试。`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`学：开始题目；复：记录复测或白杨闪卡评分。闭环不等于复测通过。`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:r.activityIncomplete?`历史读取不完整，空白不代表没有学习。`:`空白表示未记录；Obsidian 独立复习可能不显示。`})]}),o?/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-next`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:o.action}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:r.today})]}),/* @__PURE__ */ (0,u.jsxs)(`strong`,{className:`poplar-question`,children:[o.question,o.title?` · ${o.title}`:``]}),o.why&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:o.why}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-actions`,children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,onClick:p,children:`复制续学指令`}),q(i,o.question).length>0&&/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:()=>t(o.question),children:`查看相关图谱`})]}),s===o.question&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:`已复制。回到对话后粘贴并发送。`}),d&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:d}),n&&/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-text-action`,onClick:n,children:`回到对话`})]}):/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-next`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`今日学习`}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:r.today})]}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:r.canBegin?`可以在对话里选择领域，开始下一题。`:a.complete?`补齐已学机制的图谱缺口后开放新题。`:`完成学科地图审定后开放新题。`})]}),/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`今日复测`}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[r.queue.length,` 道`]})]}),r.queue.length>0?/* @__PURE__ */ (0,u.jsx)(`ul`,{className:`poplar-retest`,children:r.queue.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{children:e.question}),/* @__PURE__ */ (0,u.jsx)(`small`,{"data-retest":e.kind,children:e.kind})]},e.question))}):/* @__PURE__ */ (0,u.jsx)(`p`,{children:`今天没有排定的复测。`})]}),r.paused?.length>0&&/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`暂存的任务`}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[r.paused.length,` 项`]})]}),/* @__PURE__ */ (0,u.jsx)(`ul`,{className:`poplar-retest`,children:r.paused.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:e.question}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:e.mode===`retest`?`复测`:`学习`})]}),/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[`继续位置：`,e.checkpoint.next_point]})]},`${e.question}:${e.mode}`))}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`在对话中说「恢复」并指定题号即可继续。`})]}),/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`核心题完成`}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[r.completion.passed,` / `,r.completion.core]})]}),/* @__PURE__ */ (0,u.jsx)(`progress`,{className:`poplar-completion`,"aria-label":`核心题完成度`,value:r.completion.passed,max:r.completion.core||1}),/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-domains`,children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`各领域进度`}),/* @__PURE__ */ (0,u.jsx)(`ul`,{children:r.domains.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{children:e.name}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[e.passed,` / `,e.core]})]},e.id))})]})]})]})}var Ae=`.poplar-chat-graph.poplar-panel {
  height: auto;
  min-width: 0;
  max-width: 100%;
  overflow: visible;
  padding: 9px 11px;
  border: 1px solid var(--poplar-border);
  border-radius: 9px;
}

.poplar-chat-graph > summary {
  font-weight: 650;
  cursor: pointer;
}

.poplar-chat-graph[open] > summary {
  margin-bottom: 10px;
}

.poplar-chat-graph p {
  margin: 6px 0;
}

.poplar-chat-canvas {
  max-height: min(54vh, 480px);
  overflow: auto;
}

.poplar-chat-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.poplar-chat-actions span,
.poplar-chat-candidates small,
.poplar-chat-notice {
  color: var(--dsw-alias-text-secondary, var(--poplar-muted, inherit));
}

.poplar-chat-graph button:disabled {
  opacity: 0.55;
  cursor: default;
}

.poplar-chat-candidates {
  margin-top: 8px;
}

.poplar-chat-candidates fieldset {
  min-width: 0;
  border: 1px solid var(--poplar-border);
  border-radius: 6px;
  padding: 6px 9px;
}

.poplar-chat-candidates label {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 3px 0;
}

.poplar-chat-candidates input {
  flex: 0 0 auto;
  accent-color: var(--poplar-accent);
}

.poplar-chat-candidates small {
  flex: 0 0 auto;
  margin-left: auto;
}

.poplar-chat-draft {
  padding: 5px 8px;
  background: var(--poplar-accent-soft);
  border-radius: 5px;
  overflow-wrap: anywhere;
  user-select: text;
}

.poplar-chat-raw {
  margin-top: 9px;
  color: var(--poplar-muted);
}

.poplar-chat-raw summary {
  cursor: pointer;
}

.poplar-chat-raw pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 22rem;
  overflow: auto;
  user-select: text;
}\r

.poplar-chat-view {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--poplar-muted);
}\r

.poplar-chat-limits {
  margin: 7px 0 0;
  padding-inline-start: 19px;
  color: var(--poplar-muted);
}\r
`,je=`/* 图谱以画布为主，选择和缩放控件保持紧凑。 */
.poplar-chat-graph.poplar-panel {
  border-radius: 16px;
  padding: 14px;
  box-shadow: 0 8px 24px light-dark(#213c2b0d, #0002);
}
.poplar-chat-graph > summary { font-size: 13px; letter-spacing: .01em; }
.poplar-chat-view { margin: 0 0 8px; font-size: 11px; }
.poplar-chat-view small {
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--poplar-accent-soft);
  color: var(--poplar-accent);
  font-weight: 600;
}
.poplar-chat-view .poplar-action { padding: 5px 9px; font-size: 11px; }
.poplar-chat-canvas { border-radius: 13px; }
.poplar-chat-actions {
  justify-content: space-between;
  gap: 8px 12px;
  padding: 11px 12px;
  margin-top: 10px;
  border: 1px solid var(--poplar-border);
  border-radius: 11px;
  background: var(--poplar-canvas);
}
.poplar-map-selection { font-size: 12px; line-height: 1.4; }
.poplar-map-action-group { display: flex; gap: 6px; margin-left: auto; }
.poplar-map-action-group .poplar-action { min-width: 58px; padding: 7px 12px; font-weight: 600; }
.poplar-map-action-group .poplar-action:disabled { opacity: .5; cursor: default; }
.poplar-chat-candidates fieldset {
  padding: 10px 12px;
  border-radius: 11px;
  background: var(--poplar-paper);
}
.poplar-chat-candidates legend { padding: 0 5px; color: var(--poplar-muted); font-size: 11px; }
.poplar-chat-candidates label { padding: 8px 4px; border-radius: 6px; cursor: pointer; }
.poplar-chat-candidates label:hover { background: var(--poplar-accent-soft); }
.poplar-chat-candidates .poplar-action-primary { margin-top: 9px; }
.poplar-viewer-toolbar { gap: 3px; }
.poplar-viewer-toolbar .poplar-action { min-height: 30px; border-radius: 7px; }
.poplar-viewer .poplar-chart { background-color: var(--poplar-canvas); }
.poplar-viewer .poplar-node { transition: box-shadow .15s ease, border-color .15s ease; }
.poplar-viewer .poplar-node[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--node-line), 0 4px 12px light-dark(#254a3222, #0004); }
.poplar-curriculum { gap: 10px; }
.poplar-curriculum section { border-radius: 12px; }
.poplar-curriculum :is(summary, .poplar-map-section) { line-height: 1.5; }
@media (max-width: 480px) {
  .poplar-chat-actions { align-items: start; }
  .poplar-map-action-group { margin-left: 0; }
  .poplar-chat-candidates label { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { .poplar-viewer .poplar-node { transition: none; } }

/* 研习手记：以暖纸色衬托内容，保留领域与状态的辨识。 */
.poplar-viewer.poplar-panel, .poplar-chat-graph.poplar-panel, .poplar-controls-graph.poplar-panel {
  --poplar-text: light-dark(#302f26, #efece0);
  --poplar-muted: light-dark(#6a6959, #bdbba9);
  --poplar-paper: light-dark(#fffcf4, #272b24);
  --poplar-canvas: light-dark(#f4f0e5, #30362b);
  --poplar-border: light-dark(#e3ddcc, #505445);
  --poplar-accent: light-dark(#576b37, #c2d29a);
  --poplar-accent-soft: light-dark(#e9edda, #3a4630);
}
.poplar-chat-graph.poplar-panel, .poplar-controls-graph.poplar-panel {
  border-color: var(--poplar-border);
  box-shadow: 0 10px 30px light-dark(#51492c0c, #0003);
}
.poplar-viewer .poplar-chart {
  border-color: var(--poplar-border);
  background: radial-gradient(circle, light-dark(#d9d2be, #68705b) .8px, transparent 1px) 0 0 / 18px 18px, var(--poplar-canvas);
}
.poplar-viewer .poplar-node {
  border-radius: 9px;
  box-shadow: 0 2px 5px light-dark(#50442b12, #0003);
}
.poplar-viewer .poplar-node[data-domain='1'] { --node-fill: light-dark(#f1f1e8, #354139); }
.poplar-viewer .poplar-node[data-domain='2'] { --node-fill: light-dark(#edf1df, #34402d); }
.poplar-viewer .poplar-node[data-domain='3'] { --node-fill: light-dark(#f7efdb, #473e2c); }
.poplar-viewer .poplar-node[data-domain='4'] { --node-fill: light-dark(#f3ebe8, #473933); }
.poplar-viewer .poplar-node[data-domain='5'] { --node-fill: light-dark(#e9f0e8, #30423b); }
.poplar-viewer .poplar-node[aria-pressed='true'] {
  outline: 2px solid light-dark(#526a34, #c4d29c);
  outline-offset: 2px;
  box-shadow: 0 3px 10px light-dark(#4b5b3429, #0005);
}
.poplar-viewer-toolbar .poplar-action, .poplar-map-action-group .poplar-action {
  border-color: var(--poplar-border);
  color: var(--poplar-accent);
  background: var(--poplar-paper);
}
.poplar-chat-actions { background: var(--poplar-accent-soft); border-color: var(--poplar-border); }
.poplar-curriculum section, .poplar-viewer .poplar-detail {
  border-color: var(--poplar-border);
  background: var(--poplar-paper);
  box-shadow: 0 2px 8px light-dark(#54492b0a, #0002);
}
.poplar-curriculum h3 { color: var(--poplar-accent); }
`;const Me={},Ne=[],Pe={begin:`学习`,relearn:`重学`,retest:`复测`,recall:`回顾`};function Fe(e){if(!Array.isArray(e?.nodes)||!Array.isArray(e.edges)||!Array.isArray(e.failed)||!Array.isArray(e.gaps))return null;let t=e=>e==null||typeof e==`string`;return e.nodes.every(e=>typeof e?.id==`string`&&typeof e.name==`string`&&typeof e.status==`string`&&typeof e.domain==`string`&&t(e.summary))&&e.edges.every(e=>typeof e?.from==`string`&&typeof e.to==`string`&&typeof e.type==`string`&&t(e.note))&&e.failed.every(e=>typeof e==`string`)&&e.gaps.every(e=>typeof e?.node==`string`&&(e.missing==null||Array.isArray(e.missing)))?e:null}function Ie(e){let t=e?.content?.length===1&&e.content[0]?.type===`text`?e.content[0].text:``;if(e?.isError)return{raw:t,reason:`这次工具调用失败，未生成图谱。`};try{let e=JSON.parse(t),n=e?.ok===!0?Fe(e.data):null;if(n)return{raw:t,graph:n};if(e?.ok===!1&&typeof e.error?.message==`string`)return{raw:t,reason:e.error.message}}catch{}return{raw:t,reason:`此条结果没有可用的图谱快照。`}}function Le(e,t){let{question:n,action:r}=e,i=t.map(({id:e,name:t})=>e===t?e:t+`（`+e+`）`);return`请先核对当前学习状态，再按白杨流程`+Pe[r]+` `+n+`，聚焦图谱节点：`+i.join(`、`)+`。`}function Re({validation:e,selectedNodes:t,inputActions:n,useInput:r}){let i=(0,c.useId)(),[a,o]=(0,c.useState)(null),[s,l]=(0,c.useState)(``),d=r(e=>e),{action:f,candidates:p}=e,m=p.find(e=>e.question===a),h=m?.nodeIds?t.filter(e=>m.nodeIds.includes(e.id)):t,g=m?Le(m,h):``;function _(){d.phase!==`plain`||d.draft.trim()||d.attachmentIds.length||d.occurrences.length?l(`请先发送或清空当前输入内容，再切换题目。`):n.insertText(g,n.captureInsertion())?(n.submit(),l(`已向对话发送切换请求。`)):l(`输入框暂时不可用，请稍后重试。`)}return p.length===0?/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:`没有匹配的题目。`}):/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-chat-candidates`,children:[/* @__PURE__ */ (0,u.jsxs)(`fieldset`,{children:[/* @__PURE__ */ (0,u.jsxs)(`legend`,{children:[`选择`,f===`learn`?`学习`:`复习`,`题目`]}),p.map(e=>/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[/* @__PURE__ */ (0,u.jsx)(`input`,{type:`radio`,name:i,checked:a===e.question,onChange:()=>{o(e.question),l(``)}}),/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[e.question,e.title?` · `+e.title:``]}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[Pe[e.action],e.status&&` · `+e.status]})]},e.question))]}),m&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsxs)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,onClick:_,children:[`切换到 `,m.question]}),s&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:s})]})]})}function ze({blocked:e,unmappedNodeIds:t,selectedNodes:n}){if(e.length===0&&t.length===0)return null;let r=new Map(n.map(({id:e,name:t})=>[e,t]));return/* @__PURE__ */ (0,u.jsxs)(`ul`,{className:`poplar-chat-limits`,children:[e.map(({question:e,reason:t})=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[e,` · `,t]},e)),t.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[r.get(e)??e,` · 尚未关联题目`]},e))]})}function Be({graph:e,sessionId:t,callId:n,Graph:r,onStart:i,onOpenLive:a,onSelectNode:o,inputActions:s,useInput:l}){let[d,f]=(0,c.useState)(null),[p,m]=(0,c.useState)([]),[h,g]=(0,c.useState)(null),[_,v]=(0,c.useState)(``),y=d??e,b=y.nodes.filter(e=>p.includes(e.id));function x(e){!_&&y.nodes.some(t=>t.id===e)&&(m(t=>t.includes(e)?t.filter(t=>t!==e):[...t,e]),g(null),o?.(e,{sessionId:t,callId:n,graph:y}))}async function S(e){v(`校验题目`),g(null);try{let n=await i({sessionId:t,nodeIds:p,action:e});if(n?.ok!==!0){g({reason:n?.error?.message??`暂时无法校验这组选项。`});return}let r=n.data?.candidates;if(!Array.isArray(r)){g({reason:`未收到可用的题目候选。`});return}let{blocked:a,unmappedNodeIds:o}=n.data;g({action:e,candidates:r,blocked:Array.isArray(a)?a:[],unmappedNodeIds:Array.isArray(o)?o:[]})}catch{g({reason:`暂时无法校验这组选项，请重试。`})}finally{v(``)}}async function C(){if(g(null),d)f(null),m([]);else{v(`读取实时图谱`);try{let r=await a({sessionId:t,callId:n,graph:e}),i=r?.ok===!0?Fe(r.data?.graph):null;if(!i){g({reason:r?.error?.message??`暂时无法读取实时图谱。`});return}f(i),m([])}catch{g({reason:`暂时无法读取实时图谱，请重试。`})}finally{v(``)}}}let w=!!(i&&t&&y.nodes.length),T=/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[w&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-chat-actions`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-map-selection`,"aria-live":`polite`,children:p.length===0?`选择节点，开始学习`:`已选 `+p.length+` 个节点`}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-map-action-group`,role:`group`,"aria-label":`选择学习方式`,children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_||p.length===0,onClick:()=>S(`learn`),children:`学习`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_||p.length===0,onClick:()=>S(`review`),children:`复习`})]})]}),_&&/* @__PURE__ */ (0,u.jsxs)(`p`,{role:`status`,children:[`正在`,_,`…`]}),h?.reason&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:h.reason}),h?.candidates&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(Re,{validation:h,selectedNodes:b,inputActions:s,useInput:l}),/* @__PURE__ */ (0,u.jsx)(ze,{blocked:h.blocked,unmappedNodeIds:h.unmappedNodeIds,selectedNodes:b})]})]});return/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-chat-view`,children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:d?`最新图谱`:a?`当时快照`:`当前图谱`}),a&&t&&/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_,onClick:C,children:d?`恢复当时快照`:`查看实时图谱`})]}),y.nodes.length===0?/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-chat-notice`,children:`没有可显示的机制节点。`}):/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-chat-canvas`,children:/* @__PURE__ */ (0,u.jsx)(r,{viewer:!0,graph:y,domainNames:Me,primaryNodes:Ne,selectedNodeIds:p,onSelectNode:x,footer:T},d?`live`:`snapshot`)}),y.nodes.length===0&&T]})}function Ve(e,t){let n=e.locations.getTurn(t);for(let t=n.length-1;t>=0;t--){let r=e.nodes.get(n[t]);if(r?.kind!==`tool-call`)continue;let i=r.data.root;if(i?.kind===`tool-result`&&i.name===`study_graph_check`&&!i.isError)return i}return null}function He({block:e,sessionId:t,options:n}){let[r,i]=(0,c.useState)(!1),a=(0,c.useMemo)(()=>r?Ie(e):null,[e,r]);return/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-panel poplar-chat-graph`,onToggle:e=>i(e.currentTarget.open),children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`白杨 · 知识图谱`}),a?.graph&&/* @__PURE__ */ (0,u.jsx)(Be,{graph:a.graph,sessionId:t,callId:e.callId,...n}),a?.reason&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:a.reason}),a?.raw&&/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-chat-raw`,children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`查看工具结果`}),/* @__PURE__ */ (0,u.jsx)(`pre`,{children:a.raw})]})]})}function Ue({turn:e,sessionId:t,useChat:n,inputActions:r,useInput:i,options:a}){let o=n(t=>Ve(t,e.turn));return o?/* @__PURE__ */ (0,u.jsx)(He,{block:o,sessionId:t,options:{...a,inputActions:r,useInput:i}},o.callId):null}function We(e,t){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=Ae+`
`+je,document.head.append(e),()=>e.remove()},`白杨对话图谱样式`),e.effect(()=>e.slots.inject(`conversation.chat.turnTail`,()=>e.slots.register({name:`conversation.chat.turnTail`,id:`dsh-poplar.graph-card`},e=>/* @__PURE__ */ (0,u.jsx)(Ue,{...e,options:t}))),`白杨对话图谱卡片`)}const J=/* @__PURE__ */ new Set;async function Y(e,t,n={}){let r=new URL(`study/api/review${t}`,document.baseURI);r.searchParams.set(`sessionId`,e);for(let[e,t]of Object.entries(n.params??{}))r.searchParams.set(e,t);let i=await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:AbortSignal.timeout(35e3),...n.body?{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(n.body)}:{}}),a=await i.json();if(!i.ok||!a.ok){let e=Error(a.error?.message??`请求失败，请稍后重试。`);throw e.code=a.error?.code,e}return a.data}function Ge({sessionId:e,onClose:t}){let[n,r]=(0,c.useState)(null),[i,a]=(0,c.useState)(null),[o,s]=(0,c.useState)(!1),[l,d]=(0,c.useState)(``),[f,p]=(0,c.useState)(``),[m,h]=(0,c.useState)(!1),[g,_]=(0,c.useState)(()=>J.has(e)),[v]=(0,c.useState)(()=>({current:!0}));(0,c.useEffect)(()=>(v.current=!0,()=>{v.current=!1}),[v]);async function y(t=``,n=!1){if(!J.has(e)||n){s(!0),p(``),a(null);try{let i=await Y(e,``);v.current&&(n&&(J.delete(e),_(!1)),h(!1),r(i),d(t))}catch(e){v.current&&(r(null),h(e.code===`SRS_RECOVERY_PENDING`),p(`无法读取复习队列：${e.message}`),d(t))}finally{v.current&&s(!1)}}}(0,c.useEffect)(()=>{J.has(e)||y()},[e]);let b=n?.cards?.[0];async function x(){s(!0),p(``);try{await Y(e,`/recover`,{body:{}}),v.current&&(J.delete(e),_(!1),await y(`评分记录已核对。`,!0))}catch(e){v.current&&p(`恢复未完成：${e.message}。请核对卡片记录后再操作。`)}finally{v.current&&s(!1)}}async function S(){s(!0),p(``);try{let t=await Y(e,`/answer`,{params:{card_id:b.card_id,revision:b.revision}});v.current&&a(t.back)}catch(e){v.current&&p(`无法显示答案：${e.message}，请刷新队列。`)}finally{v.current&&s(!1)}}async function C(t){s(!0),p(``),d(``),J.add(e);try{await Y(e,`/grade`,{body:{card_id:b.card_id,revision:b.revision,rating:t}}),J.delete(e),v.current&&await y(`评分已保存。`)}catch(e){v.current&&(_(!0),r(null),a(null),p(`评分结果未确认：${e.message}。请先到 Obsidian 核对卡片记录，确认后再主动刷新。`),s(!1))}}return/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review`,"aria-label":`闪卡复习`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-header`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-heading`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-review-symbol`,"aria-hidden":`true`,children:`✦`}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`闪卡复习`}),n&&/* @__PURE__ */ (0,u.jsxs)(`span`,{className:`poplar-review-count`,children:[`待复习 `,n.cards.length,` 张`]})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-header-actions`,children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:()=>y(``,!0),children:g?`已核对，刷新队列`:`刷新`}),t&&/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:t,"aria-label":`关闭闪卡复习`,children:`关闭`})]})]}),g&&!f&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-alert`,role:`alert`,children:`上次评分结果未确认，请先到 Obsidian 核对卡片记录，确认后再主动刷新。`}),l&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-notice`,role:`status`,children:l}),f&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-alert`,role:`alert`,children:f}),m&&/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:x,children:`恢复评分记录`}),o&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-loading`,role:`status`,children:`正在处理…`}),n&&!b&&/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-review-empty`,children:`当前队列没有可复习的卡片。`}),b&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-card`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-face`,children:[/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-label`,children:`回想一下`}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-review-text`,children:b.front})]}),i===null?/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-review-reveal`,children:/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,disabled:o,onClick:S,children:`显示答案`})}):/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-face poplar-review-answer`,children:[/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-label`,children:`参考答案`}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-review-text`,children:i})]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-review-rating`,children:[/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-review-label`,children:`回忆得怎么样？`}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-actions poplar-review-ratings`,children:[`Again`,`较难`,`记得`,`简单`].map(e=>/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:()=>C(e),children:e===`Again`?`重来`:e},e))})]})]})]}),/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-review-help`,children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`卡片支持说明`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:`支持单行单向、双向问答卡，以及独立段落中的单个简单高亮填空；其他格式请以复习队列提示为准。`}),n&&/* @__PURE__ */ (0,u.jsxs)(`p`,{children:[n.unavailable?`${n.unavailable} 张暂不可用；`:``,`识别但暂不支持的卡片：`,n.unsupported??0,` 张；未知格式未计入。`]})]})]})}var Ke=`.poplar-verdict { margin: 8px 0; padding: 13px 15px; border: 1px solid light-dark(#e2dfcf, #505748); border-radius: 12px; background: light-dark(#fffdf7, #252e25); color: light-dark(#302f26, #eeeade); font-size: 13px; }
.poplar-verdict-header, .poplar-verdict-row > div { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.poplar-verdict-header { justify-content: space-between; margin-bottom: 7px; }
.poplar-verdict-header span, .poplar-verdict-row span { color: light-dark(#706e60, #c0beb0); font-size: 12px; }
.poplar-verdict-row { padding-top: 6px; }
.poplar-verdict-row strong { padding: 3px 7px; border-radius: 6px; background: light-dark(#eef0e1, #3a4630); }
.poplar-verdict-row strong[data-verdict='部分正确'] { background: light-dark(#faf1dc, #4b402b); }
.poplar-verdict-row strong[data-verdict='错误'] { background: light-dark(#f9e9e3, #51382f); }
.poplar-verdict-row p { margin: 6px 0 0; line-height: 1.55; white-space: pre-wrap; }
.poplar-task-progress { margin: 0 0 7px; padding: 8px 11px; border-left: 3px solid light-dark(#798757, #bacb9b); background: light-dark(#f7f4e9, #30372c); border-radius: 7px; color: light-dark(#383c2e, #e9ecdf); font-size: 12px; }
.poplar-task-progress strong { margin-right: 8px; }
`;function qe(e){if(e.isError||e.content?.length!==1||e.content[0]?.type!==`text`)return null;try{let t=JSON.parse(e.content[0].text);if(t?.ok!==!0||!t.data?.question)return null;let n=t.data.question,r=((e.name===`study_verdict`?n.attempt?.verdicts?.slice(-1):[n.retest?.main,...n.retest?.followups??[]].filter(Boolean))??[]).filter(e=>[`正确`,`部分正确`,`错误`].includes(e?.verdict));return r.length?{question:n.question,records:r,retest:e.name===`study_retest`}:null}catch{return null}}function Je(e){return e.map(e=>({block:e,result:qe(e)})).filter(({result:e})=>e)}function Ye({turn:e,useChat:t}){let n=t(e=>e),r=Je(n.locations.getTurn(e.turn).map(e=>n.nodes.get(e)).filter(e=>e?.kind===`tool-call`).map(e=>e.data.root).filter(e=>e?.kind===`tool-result`&&[`study_verdict`,`study_retest`].includes(e.name)&&!e.isError));return/* @__PURE__ */ (0,u.jsx)(u.Fragment,{children:r.map(({block:e,result:t})=>/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-verdict`,"aria-label":`学习判定`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-verdict-header`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:t.retest?`复测判定`:`学习判定`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:t.question})]}),t.records.map((e,t)=>/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-verdict-row`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{"data-verdict":e.verdict,children:e.verdict}),/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[e.kind,e.point&&e.point!==`主问`?` · ${e.point}`:``]})]}),e.reason&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.reason})]},t))]},e.callId))})}function Xe(e){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=Ke,document.head.append(e),()=>e.remove()},`白杨判定样式`),e.effect(()=>e.slots.inject(`conversation.chat.turnTail`,()=>e.slots.register({name:`conversation.chat.turnTail`,id:`dsh-poplar.verdict-card`},Ye)),`白杨判定卡片`)}const Ze=[[`unlearned`,`未学`],[`active`,`学习中`],[`pending`,`待复测`],[`passed`,`已通过`],[`relearn`,`需重学`]];function Qe({sessionId:e,revision:t,read:n}){let[r,i]=(0,c.useState)(null),[a,o]=(0,c.useState)(``),[s,l]=(0,c.useState)(``),[d,f]=(0,c.useState)(0),[p,m]=(0,c.useState)(!1);(0,c.useEffect)(()=>{if(!e)return;let t=new AbortController;return n(`version`,e,AbortSignal.any([t.signal,AbortSignal.timeout(35e3)])).then(e=>o(e.version)).catch(()=>{}),()=>t.abort()},[e]),(0,c.useEffect)(()=>{if(!e||!t)return;let r=new AbortController;return m(!0),n(`mastery`,e,AbortSignal.any([r.signal,AbortSignal.timeout(35e3)])).then(e=>{r.signal.aborted||(i(e),l(``))}).catch(e=>{r.signal.aborted||l(e.message||`掌握度暂时无法读取。`)}).finally(()=>{r.signal.aborted||m(!1)}),()=>r.abort()},[e,t,d]);let h=(0,c.useMemo)(()=>{let e=/* @__PURE__ */ new Map;for(let t of r?.history??[]){let n=t.question||`未知题目`;e.has(n)||e.set(n,[]),e.get(n).push(t)}return[...e.entries()]},[r]);return/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-mastery`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-mastery-intro`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-mastery-intro-row`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`学习状态`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action poplar-mastery-refresh`,disabled:p||!t,onClick:()=>f(e=>e+1),children:p?`正在刷新…`:`刷新`})]}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`按题库中的核心题统计`})]}),s&&/* @__PURE__ */ (0,u.jsxs)(`p`,{role:`status`,className:`poplar-notice`,children:[s,r?`，当前显示上次读取的数据。`:``]}),!r&&!s&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-notice`,children:`正在读取掌握度…`}),r&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[r.domains.length===0&&/* @__PURE__ */ (0,u.jsx)(`p`,{className:`poplar-notice`,children:`题库中还没有可统计的领域。`}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-mastery-domains`,children:r.domains.map(e=>/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-mastery-domain`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:e.name||e.id}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[`核心题 `,e.core,` 道`]})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-mastery-bar`,"aria-hidden":`true`,children:Ze.map(([t])=>/* @__PURE__ */ (0,u.jsx)(`span`,{"data-state":t,style:{flexGrow:e[t]||0}},t))}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-mastery-counts`,children:Ze.map(([t,n])=>/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[/* @__PURE__ */ (0,u.jsx)(`i`,{"data-state":t}),n,` `,e[t]??0]},t))})]},e.id))}),/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-mastery-section`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`需重学`}),r.relearn.length===0?/* @__PURE__ */ (0,u.jsx)(`p`,{children:`目前没有需要重学的题目。`}):r.relearn.map(e=>/* @__PURE__ */ (0,u.jsxs)(`article`,{className:`poplar-mastery-item`,children:[/* @__PURE__ */ (0,u.jsxs)(`strong`,{children:[e.question,` `,e.title]}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.attribution?.analysis||`尚未记录归因。`})]},e.question))]}),/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-mastery-section`,children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:`判定记录`}),r.historyError&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:r.historyError}),r.historyTruncated&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:`仅显示最近可读取的判定，较早记录未展示。`}),!r.historyError&&h.length===0&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:`还没有可显示的判定记录。`}),h.map(([e,t])=>/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-mastery-history`,children:[/* @__PURE__ */ (0,u.jsxs)(`summary`,{children:[e,/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[t.length,` 条`]})]}),/* @__PURE__ */ (0,u.jsx)(`ol`,{children:t.map((e,t)=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:e.verdict||`未记录判定`}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[e.day||`日期未知`,` · `,e.mode,e.kind?` · ${e.kind}`:``]})]}),e.point&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.point}),e.reason&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.reason})]},t))})]},e))]})]}),a&&/* @__PURE__ */ (0,u.jsxs)(`p`,{className:`poplar-mastery-version`,children:[`白杨 Poplar · `,a]})]})}var $e=`.poplar-panel {
  --poplar-text: light-dark(#302f26, #eeeade);
  --poplar-muted: light-dark(#706e60, #c0beb0);
  --poplar-paper: light-dark(#fbfaf5, #252b23);
  --poplar-canvas: light-dark(#f3f1e6, #30372c);
  --poplar-border: light-dark(#e1dfd0, #50574a);
  --poplar-accent: light-dark(#596b3d, #b9ce98);
  --poplar-accent-soft: light-dark(#eef0e1, #37412f);
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  overflow: auto;
  padding: 14px 12px 18px;
  color: var(--poplar-text);
  background: var(--poplar-paper);
  font-size: 13px;
}

.poplar-panel :where(button, summary) { font: inherit; }
.poplar-panel :where(button, summary):focus-visible { outline: 2px solid var(--poplar-accent); outline-offset: 2px; }
.poplar-header { display: flex; align-items: center; gap: 10px; margin: 1px 0 14px; }
.poplar-header h2 { margin: 0; font-size: 16px; font-weight: 650; }
.poplar-rings {
  display: block;
  width: 24px;
  height: 24px;
  flex: 0 0 auto;
  background: repeating-radial-gradient(ellipse at 49% 49%, var(--poplar-accent) 0 1px, transparent 1px 3.6px);
  border-radius: 61% 49% 53% 44%;
  transform: rotate(-13deg);
}

.poplar-switch {
  display: flex;
  gap: 4px;
  padding: 3px;
  margin-bottom: 10px;
  border: 1px solid var(--poplar-border);
  border-radius: 9px;
  background: var(--poplar-canvas);
}
.poplar-switch button {
  flex: 1;
  min-width: 0;
  padding: 6px 4px;
  border: 0;
  border-radius: 6px;
  color: var(--poplar-muted);
  background: transparent;
  cursor: pointer;
}
.poplar-switch button[aria-pressed='true'] {
  color: var(--poplar-accent);
  background: var(--poplar-paper);
  box-shadow: 0 1px 2px #0002;
  font-weight: 650;
}

.poplar-chart {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--poplar-border);
  border-radius: 12px;
  background: radial-gradient(circle, var(--poplar-border) 1px, transparent 1px) 0 0 / 16px 16px, var(--poplar-canvas);
}
.poplar-branches { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.poplar-node {
  --node-fill: var(--poplar-paper);
  --node-line: light-dark(#65746b, #9aa99e);
  position: absolute;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 4px;
  min-height: 49px;
  padding: 7px 8px;
  border: 1px solid var(--node-line);
  border-radius: 8px;
  transform: translate(-50%, -50%);
  background: var(--node-fill);
  color: var(--poplar-text);
  text-align: left;
  cursor: pointer;
}
.poplar-node[data-domain='1'] { --node-fill: light-dark(#f0f4fc, #26364b); }
.poplar-node[data-domain='2'] { --node-fill: light-dark(#f0f7e9, #283c2d); }
.poplar-node[data-domain='3'] { --node-fill: light-dark(#fff3df, #443924); }
.poplar-node[data-domain='4'] { --node-fill: light-dark(#f7effb, #3c2e49); }
.poplar-node[data-domain='5'] { --node-fill: light-dark(#eaf6f3, #213f3b); }
.poplar-node[data-state='waiting'] { border-style: dashed; }
.poplar-node[data-state='learned'] { --node-line: light-dark(#638660, #9abb8d); }
.poplar-node[data-state='mastered'] { --node-line: light-dark(#367657, #76bf91); box-shadow: inset 0 0 0 1px var(--node-line); }
.poplar-node[data-state='review'] { --node-line: light-dark(#946135, #e6aa79); }
.poplar-node:hover, .poplar-node[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--node-line); z-index: 1; }
.poplar-node span { font-size: 12px; line-height: 1.3; overflow-wrap: anywhere; font-weight: 650; }
.poplar-panel small, .poplar-node small { color: var(--poplar-muted); font-size: 11px; }

.poplar-legend { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; padding: 9px 2px; color: var(--poplar-muted); font-size: 11px; }
.poplar-key { display: inline-flex; align-items: center; gap: 4px; }
.poplar-key i { width: 10px; height: 2px; border-radius: 2px; }
.poplar-detail, .poplar-curriculum section {
  padding: 10px;
  margin-top: 5px;
  border: 1px solid var(--poplar-border);
  border-radius: 9px;
}
.poplar-row, .poplar-curriculum summary { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 8px; }
.poplar-detail p, .poplar-detail ul { margin: 7px 0 0; }
.poplar-detail p, .poplar-detail li, .poplar-curriculum li { color: var(--poplar-muted); line-height: 1.6; }
.poplar-relations { padding: 0; list-style: none; }
.poplar-relations li { padding: 6px 0; border-top: 1px solid var(--poplar-border); }
.poplar-relations p { margin: 2px 0 0; }
.poplar-link { margin-left: 6px; padding: 0; border: 0; color: var(--poplar-accent); background: transparent; cursor: pointer; text-decoration: underline; }
.poplar-curriculum section { margin-top: 9px; }
.poplar-curriculum section { padding: 13px; border-radius: 12px; background: var(--poplar-paper); box-shadow: 0 2px 8px #213c2b0a; }
.poplar-curriculum h3 { margin: 0 0 8px; color: var(--poplar-accent); font-size: 13px; }
.poplar-curriculum summary { cursor: pointer; }
.poplar-curriculum summary, .poplar-map-section { padding: 8px 0; border-top: 1px solid var(--poplar-border); }
.poplar-curriculum :is(summary, .poplar-map-section) small { padding: 2px 6px; border-radius: 6px; background: var(--poplar-canvas); }
.poplar-notice { margin: 9px 0; color: var(--poplar-muted); }
.poplar-empty { display: grid; justify-items: center; gap: 8px; padding: 26px 8px; text-align: center; color: var(--poplar-accent); }
.poplar-empty .poplar-rings { width: 45px; height: 45px; }
.poplar-empty p { margin: 0; color: var(--poplar-muted); }

.poplar-next {
  padding: 12px;
  border: 1px solid var(--poplar-border);
  border-radius: 12px;
  background: var(--poplar-accent-soft);
}
.poplar-progress h3 { margin: 0; font-size: 13px; font-weight: 650; }
.poplar-question { display: block; margin-top: 8px; font-size: 16px; overflow-wrap: anywhere; }
.poplar-progress p { margin: 6px 0 0; color: var(--poplar-muted); line-height: 1.5; }
.poplar-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.poplar-action {
  padding: 6px 8px;
  border: 1px solid var(--poplar-border);
  border-radius: 7px;
  background: var(--poplar-paper);
  color: var(--poplar-accent);
  cursor: pointer;
}
.poplar-action-primary { border-color: transparent; background: var(--poplar-accent); color: var(--poplar-paper); }
.poplar-action:hover { filter: brightness(0.94); }
.poplar-text-action { padding: 4px 0; border: 0; background: transparent; color: var(--poplar-accent); cursor: pointer; }
.poplar-text-action:hover { text-decoration: underline; }
.poplar-next > .poplar-text-action { margin-top: 6px; }
.poplar-progress-section { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--poplar-border); border-radius: 10px; }
.poplar-retest, .poplar-domains ul { list-style: none; margin: 6px 0 0; padding: 0; }
.poplar-retest li, .poplar-domains li { padding: 6px 0; border-top: 1px solid var(--poplar-border); }
.poplar-retest small { padding: 1px 5px; border-radius: 5px; background: var(--poplar-canvas); }
.poplar-retest small[data-retest='进行中'], .poplar-retest small[data-retest='必测'] { color: var(--poplar-accent); background: var(--poplar-accent-soft); }
.poplar-completion { display: block; height: 7px; width: 100%; margin-top: 9px; accent-color: var(--poplar-accent); }
.poplar-domains { margin-top: 9px; }
.poplar-domains summary { color: var(--poplar-accent); cursor: pointer; }
.poplar-topic { padding: 0 2px 7px; }
.poplar-back { margin-left: auto; font-size: 12px; }
.poplar-node[data-primary='true'] { border-width: 2px; }

.poplar-controls { --dock-text: light-dark(#263b30, #e0ece3); --dock-muted: light-dark(#687b6d, #a4b8a9); --dock-border: light-dark(#dce7dd, #405347); --dock-bg: light-dark(#fff, #202d26); --dock-soft: light-dark(#f1f6ef, #2b3c31); color: var(--dock-text); padding: 3px 2px 6px; }
.poplar-controls-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; min-height: 34px; }
.poplar-dock-tools, .poplar-dock-task { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.poplar-dock-tool-primary { flex-basis: 100%; justify-content: center; grid-column: 1 / -1; }
.poplar-dock-tool, .poplar-dock-task-action, .poplar-dock-close { font: inherit; cursor: pointer; }
.poplar-dock-tool { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 7px 11px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--dock-muted); font-size: 13px; font-weight: 600; }
.poplar-tool-icon { width: 17px; height: 17px; flex: none; color: light-dark(#4f8060, #a4d2b0); }
.poplar-dock-tool:hover, .poplar-dock-tool[aria-expanded='true'] { color: var(--dock-text); border-color: var(--dock-border); background: var(--dock-soft); }
.poplar-dock-task { margin-left: auto; font-size: 11px; color: var(--dock-muted); }
.poplar-dock-task-label { padding: 4px 7px; border-radius: 6px; background: var(--dock-soft); }
.poplar-dock-task-label strong { color: var(--dock-text); }
.poplar-dock-task-action { padding: 5px 7px; border: 0; border-radius: 6px; color: light-dark(#3f7152, #a4d2b0); background: transparent; }
.poplar-dock-task-action:hover { background: var(--dock-soft); }
.poplar-controls :where(button, input):focus-visible { outline: 2px solid light-dark(#4e8661, #a1d1ad); outline-offset: 2px; }
.poplar-dock-panel-header { display: flex; justify-content: space-between; align-items: start; gap: 12px; padding: 2px 0 12px; }
.poplar-dock-panel-header > div { display: grid; gap: 3px; }
.poplar-dock-panel-header strong { font-size: 14px; }
.poplar-dock-panel-header span { color: var(--poplar-muted); font-size: 11px; }
.poplar-dock-close { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: var(--dock-muted); font-size: 20px; line-height: 1; }
.poplar-dock-close:hover { background: var(--dock-soft); }
.poplar-controls .poplar-action { --poplar-border: var(--dsw-alias-border, #dbe4d8); --poplar-paper: var(--dsw-alias-background, #fafbf8); --poplar-accent: #35664b; }
.poplar-pause { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; margin-top: 8px; }
.poplar-pause label { display: grid; flex: 1; gap: 4px; min-width: 180px; font-size: 12px; }
.poplar-pause input { padding: 7px; color: inherit; border: 1px solid #a7b9aa; border-radius: 7px; background: transparent; }
.poplar-controls > p { margin: 5px 0; font-size: 12px; }
.poplar-controls-graph { height: auto; max-height: min(50vh, 460px); margin: 0 0 8px; padding: 14px; border: 1px solid var(--poplar-border); border-radius: 14px; box-shadow: 0 8px 28px #213c2b12; }
.poplar-review { box-sizing: border-box; max-height: min(52vh, 470px); overflow: auto; margin: 0 0 8px; padding: 16px; border: 1px solid var(--dock-border); border-radius: 14px; background: var(--dock-bg); box-shadow: 0 8px 28px #213c2b12; font-size: 13px; }
.poplar-review-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 12px; }
.poplar-review-heading, .poplar-review-header-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.poplar-review-heading strong { font-size: 14px; }
.poplar-review-count { padding: 3px 8px; border-radius: 20px; background: var(--dock-soft); color: var(--dock-muted); font-size: 11px; }
.poplar-review-header-actions .poplar-action { padding: 5px 9px; font-size: 12px; }
.poplar-review-card { overflow: hidden; border: 1px solid var(--dock-border); border-radius: 11px; background: var(--dock-bg); }
.poplar-review-face { padding: 14px 16px; }
.poplar-review-answer { border-top: 1px solid var(--dock-border); background: var(--dock-soft); }
.poplar-review p { margin: 0; }
.poplar-review-label { color: var(--dock-muted); font-size: 11px; font-weight: 600; letter-spacing: .03em; }
.poplar-review-text { white-space: pre-wrap; margin-top: 7px; color: var(--dock-text); font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.poplar-review-reveal { padding: 0 16px 14px; }
.poplar-review-reveal .poplar-action { min-width: 100px; padding: 8px 14px; }
.poplar-review-rating { padding: 12px 16px 14px; border-top: 1px solid var(--dock-border); }
.poplar-review-ratings { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; margin-top: 8px; }
.poplar-review-ratings .poplar-action { padding: 8px 4px; }
.poplar-review-ratings .poplar-action:nth-child(3) { background: var(--dock-soft); font-weight: 650; }
.poplar-review-empty { padding: 26px 12px; border-radius: 10px; background: var(--dock-soft); text-align: center; color: var(--dock-muted); }
.poplar-review-alert, .poplar-review-notice, .poplar-review-loading { margin: 0 0 10px !important; padding: 9px 11px; border-radius: 8px; background: var(--dock-soft); line-height: 1.5; }
.poplar-review-alert { color: light-dark(#8c542e, #f1c69a); background: light-dark(#fff4e6, #473526); }
.poplar-review-help { margin-top: 10px; color: var(--dock-muted); font-size: 11px; line-height: 1.6; }
.poplar-review-help summary { cursor: pointer; }
.poplar-review-help p { margin-top: 5px; }

.poplar-viewer { height: auto; overflow: visible; padding: 0; }
.poplar-viewer-toolbar { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 4px; align-items: center; margin-bottom: 8px; }
.poplar-viewer-toolbar .poplar-action { padding: 5px 8px; font-size: 12px; }
.poplar-viewer-toolbar .poplar-action:disabled { opacity: .45; cursor: default; }
.poplar-viewer-scroll { overflow: auto; min-width: 0; }
.poplar-viewer-content { min-width: 170px; }
.poplar-viewer .poplar-chart { border-radius: 12px; }
.poplar-viewer .poplar-detail { margin-top: 4px; padding: 13px; background: var(--poplar-paper); box-shadow: 0 2px 8px #213c2b0a; }
.poplar-viewer .poplar-node { border-radius: 10px; box-shadow: 0 2px 7px #203b2914; }
.poplar-viewer:fullscreen, .poplar-viewer-fallback {
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  max-height: none;
  padding: 20px;
  display: flex;
  flex-direction: column;
  background: var(--poplar-paper);
}
.poplar-viewer-fallback { position: fixed; inset: 0; z-index: 2147483647; }
.poplar-viewer:fullscreen .poplar-viewer-scroll, .poplar-viewer-fallback .poplar-viewer-scroll { flex: 1; min-height: 0; }
.poplar-viewer:fullscreen .poplar-viewer-footer, .poplar-viewer-fallback .poplar-viewer-footer { flex: 0 1 auto; min-height: 0; max-height: 45vh; overflow: auto; }
.poplar-viewer:fullscreen .poplar-curriculum, .poplar-viewer-fallback .poplar-curriculum { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px; align-items: start; }
@media (max-width: 480px) { .poplar-dock-task { margin-left: 0; } .poplar-controls-graph { padding: 10px; } }

.poplar-activity { background: var(--poplar-canvas); }
.poplar-activity-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; margin-top: 12px; }
.poplar-activity-day { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 5px; }
.poplar-activity-day small { font-size: 10px; color: var(--poplar-muted); white-space: nowrap; }
.poplar-activity-day span { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--poplar-paper); color: var(--poplar-muted); font-size: 11px; }
.poplar-activity-day span[data-active='true'] { background: var(--poplar-accent); color: var(--poplar-paper); font-weight: 700; }
.poplar-activity p { font-size: 11px; }
`,et=`.poplar-review {
  --review-ink: light-dark(#29352b, #edf0e6);
  --review-muted: light-dark(#657062, #b7c4b5);
  --review-line: light-dark(#e5dece, #4c584a);
  --review-soft: light-dark(#f7f3e8, #303b31);
  padding: 20px 22px 15px;
  border-color: var(--review-line);
  border-radius: 12px;
  background: light-dark(#fffdf7, #222c25);
  box-shadow: 0 5px 20px light-dark(#5b51350e, #0002);
  color: var(--review-ink);
}
.poplar-review .poplar-review-header { margin-bottom: 12px; }
.poplar-review .poplar-review-heading { gap: 9px; }
.poplar-review .poplar-review-heading strong { font-family: 'Microsoft YaHei', sans-serif; font-size: 15px; letter-spacing: .04em; }
.poplar-review .poplar-review-symbol { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 10px; background: var(--review-soft); color: light-dark(#386c4c, #a3d4b0); font-size: 16px; }
.poplar-review .poplar-review-count { background: transparent; padding: 0; color: var(--review-muted); font-size: 12px; }
.poplar-review .poplar-review-header-actions .poplar-action { border-color: transparent; background: transparent; color: var(--review-muted); padding: 7px 9px; }
.poplar-review .poplar-review-header-actions .poplar-action:hover { background: var(--review-soft); color: var(--review-ink); }
.poplar-review .poplar-review-card { border: 1px solid var(--review-line); border-radius: 10px; background: var(--review-soft); }
.poplar-review .poplar-review-face { padding: 22px 24px 16px; }
.poplar-review .poplar-review-label { color: var(--review-muted); font-size: 12px; letter-spacing: .04em; }
.poplar-review .poplar-review-text { margin-top: 10px; color: var(--review-ink); font-family: 'Microsoft YaHei', sans-serif; font-size: 18px; font-weight: 600; line-height: 1.75; }
.poplar-review .poplar-review-reveal { padding: 8px 24px 22px; }
.poplar-review .poplar-review-reveal .poplar-action { min-width: 128px; min-height: 40px; border-radius: 7px; background: light-dark(#526b42, #adc69f); color: light-dark(#fffdf7, #1d2a1c); font-weight: 650; }
.poplar-review .poplar-review-answer { margin: 0 24px; padding: 16px 0; border-top: 1px solid var(--review-line); background: transparent; }
.poplar-review .poplar-review-answer .poplar-review-text { font-size: 15px; font-weight: 400; }
.poplar-review .poplar-review-rating { padding: 4px 24px 22px; border: 0; }
.poplar-review .poplar-review-ratings { gap: 8px; margin-top: 10px; }
.poplar-review .poplar-review-ratings .poplar-action { min-height: 38px; border-color: var(--review-line); border-radius: 7px; background: light-dark(#fffdf7, #28352b); color: light-dark(#3e593d, #d4e2cc); font-size: 13px; font-weight: 400; }
.poplar-review .poplar-review-ratings .poplar-action:nth-child(3) { background: light-dark(#fffdf7, #28352b); color: light-dark(#3e593d, #d4e2cc); font-weight: 400; }
.poplar-review .poplar-review-help { margin-top: 11px; color: var(--review-muted); font-size: 12px; }
@media (max-width: 480px) {
  .poplar-review { padding: 14px; }
  .poplar-review .poplar-review-face { padding: 18px 16px 12px; }
  .poplar-review .poplar-review-reveal { padding: 6px 16px 18px; }
  .poplar-review .poplar-review-answer { margin: 0 16px; padding: 14px 0; }
  .poplar-review .poplar-review-rating { padding: 4px 16px 18px; }
  .poplar-review .poplar-review-ratings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`,tt=`/* 学习入口采用温润纸色，不更改宿主输入框样式。 */
.poplar-controls {
  width: min(100%, 1100px);
  box-sizing: border-box;
  margin-inline: auto;
  --dock-text: light-dark(#303b2e, #e8eee4);
  --dock-muted: light-dark(#667260, #bbc9b7);
  --dock-border: light-dark(#e5dece, #4c584a);
  --dock-bg: light-dark(#fffdf7, #222c25);
  --dock-soft: light-dark(#f3f0e5, #303b31);
}
.poplar-controls-bar { gap: 6px 14px; min-height: 0; margin: 6px 0 8px; }
.poplar-controls .poplar-dock-tools { gap: 8px; }
.poplar-controls .poplar-dock-tool { min-height: 32px; padding: 6px 12px; border-radius: 9px; font-size: 12px; font-weight: 600; color: var(--dock-text); border-color: var(--dock-border); background: var(--dock-bg); box-shadow: 0 1px 3px #253f2810; }
.poplar-dock-tool:hover, .poplar-dock-tool[aria-expanded='true'] { color: var(--dock-text); border-color: var(--dock-border); background: var(--dock-soft); }
.poplar-tool-icon { color: light-dark(#647c4e, #b2c99f); }
.poplar-dock-task-label { border: 1px solid var(--dock-border); background: var(--dock-soft); }
.poplar-dock-task-action { color: light-dark(#526b42, #b8d1a9); }
.poplar-dock-panel-header strong { letter-spacing: .04em; }
.poplar-pause { padding: 12px; border: 1px solid var(--dock-border); border-radius: 9px; background: var(--dock-bg); }
.poplar-pause input { border-color: var(--dock-border); background: light-dark(#fffdf9, #28352b); }
.poplar-controls :where(button, input):focus-visible { outline-color: light-dark(#607a4e, #c5ddb4); }

/* 详情浮层不挤压输入框和对话，底部摘要始终保留。 */
.poplar-controls .poplar-dock-summary { position: relative; padding: 7px 12px; border-radius: 10px; background: linear-gradient(110deg, light-dark(#f3f7ef, #27372b), var(--dock-bg) 65%); }
.poplar-controls .poplar-dock-summary-line { gap: 8px 20px; }
.poplar-controls .poplar-dock-summary-label { gap: 7px; font-size: 13px; letter-spacing: .04em; }
.poplar-controls .poplar-dock-summary-label small { font-size: 10px; letter-spacing: .03em; }
.poplar-controls .poplar-brand-tree { width: 22px; height: 22px; padding: 4px; box-sizing: content-box; border-radius: 9px; background: light-dark(#e4eee0, #354b38); }
.poplar-controls .poplar-dock-metric { display: flex; align-items: baseline; gap: 6px; color: var(--dock-muted); font-size: 11px; }
.poplar-controls .poplar-dock-metric strong { font-size: 12px; }
.poplar-controls .poplar-dock-metric i { color: var(--dock-muted); font-style: normal; font-weight: 400; }
.poplar-controls .poplar-dock-summary-line > button { padding: 6px 10px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: light-dark(#506b4d, #c1d8ba); font-size: 12px; font-weight: 600; }
.poplar-controls .poplar-dock-summary-line > button:hover, .poplar-controls .poplar-dock-summary-line > button[aria-expanded='true'] { border-color: var(--dock-border); background: var(--dock-soft); }
.poplar-controls .poplar-dock-summary-line > button span { margin-left: 3px; }
.poplar-controls .poplar-dock-summary-detail button { margin-left: 0; }
.poplar-controls .poplar-dock-summary-detail { position: fixed; z-index: 10000; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 32px)); max-height: min(75vh, 640px); box-sizing: border-box; overflow: auto; padding: 16px; border: 1px solid var(--dock-border); border-radius: 14px; background: var(--dock-bg); color: var(--dock-text); box-shadow: 0 14px 40px #20352440; }
.poplar-detail-heading { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.poplar-detail-heading button { border: 0; border-radius: 7px; padding: 6px 9px; background: var(--dock-soft); color: var(--dock-text); cursor: pointer; }
.poplar-controls .poplar-dock-summary-detail .poplar-progress-section { margin-top: 10px; }
.poplar-controls .poplar-dock-summary-detail .poplar-progress-section:first-child { margin-top: 0; }
.poplar-controls .poplar-dock-summary-detail :is(.poplar-progress-section, .poplar-next) { padding: 12px; border: 1px solid var(--dock-border); border-radius: 10px; }
.poplar-controls .poplar-dock-summary-detail .poplar-activity-grid { margin-top: 8px; }
@media (max-width: 560px) { .poplar-controls .poplar-dock-summary-line { gap: 6px 12px; } .poplar-controls .poplar-dock-summary-label small { display: none; } }

/* 画布占用侧栏时，将聊天区工具整理为紧凑的纵向布局。 */
.poplar-controls { container-type: inline-size; }
.poplar-controls .poplar-controls-bar { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 8px 12px; width: min(100%, 720px); margin: 8px auto; }
.poplar-controls-bar > .poplar-dock-tools { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); width: 100%; }
.poplar-controls-bar > .poplar-dock-tools .poplar-dock-tool-primary { grid-column: 1 / -1; }
.poplar-controls-bar > .poplar-dock-tools .poplar-dock-tool { justify-content: center; min-width: 0; }
.poplar-controls-bar > .poplar-dock-task { margin: 0; justify-content: flex-end; }
@container (max-width: 600px) { .poplar-controls-bar > .poplar-dock-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.poplar-learning-drawer > summary { display: flex; align-items: center; justify-content: space-between; padding: 7px 12px; border: 1px solid var(--dock-border); border-radius: 9px; background: var(--dock-bg); color: var(--dock-text); font-size: 12px; font-weight: 600; cursor: pointer; list-style: none; }
.poplar-learning-drawer > summary::-webkit-details-marker { display: none; }
.poplar-learning-drawer > summary::after { content: "展开 ▾"; color: var(--dock-muted); font-weight: 400; }
.poplar-learning-drawer[open] > summary::after { content: "收起 ▴"; }
.poplar-controls-bar > .poplar-quick-actions { box-sizing: border-box; width: min(100%, 380px); margin: 0; }
`,nt=`.poplar-mastery-intro { display: grid; gap: 4px; padding: 2px 1px 4px; margin-bottom: 12px; }
.poplar-mastery-intro strong { font-size: 16px; letter-spacing: .03em; }
.poplar-mastery-intro-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.poplar-mastery-refresh { padding: 5px 9px; font-size: 12px; }
.poplar-mastery-refresh:disabled { opacity: .55; cursor: default; }
.poplar-mastery-intro span, .poplar-mastery-version { color: var(--poplar-muted); font-size: 11px; }
.poplar-mastery-domains { display: grid; gap: 8px; }
.poplar-mastery-domain, .poplar-mastery-section { padding: 14px; border: 1px solid var(--poplar-border); border-radius: 12px; background: light-dark(#fffef9, #2b3229); }
.poplar-mastery-domain strong, .poplar-mastery-section h3 { font-size: 13px; }
.poplar-mastery-bar { display: flex; height: 7px; overflow: hidden; margin: 11px 0 9px; border-radius: 9px; background: var(--poplar-canvas); }
.poplar-mastery-bar span { flex-basis: 0; }
.poplar-mastery :is(span, i)[data-state='unlearned'] { background: light-dark(#d9d9cb, #687363); }
.poplar-mastery :is(span, i)[data-state='active'] { background: #79a8b7; }
.poplar-mastery :is(span, i)[data-state='pending'] { background: #d3a45d; }
.poplar-mastery :is(span, i)[data-state='passed'] { background: #65a77a; }
.poplar-mastery :is(span, i)[data-state='relearn'] { background: #bd806b; }
.poplar-mastery-counts { display: flex; flex-wrap: wrap; gap: 6px 10px; color: var(--poplar-muted); font-size: 11px; line-height: 1.5; }
.poplar-mastery-counts span { display: inline-flex; align-items: center; gap: 4px; }
.poplar-mastery-counts i { width: 7px; height: 7px; border-radius: 50%; }
.poplar-mastery-section { margin-top: 10px; }
.poplar-mastery-section h3 { margin: 0 0 7px; }
.poplar-mastery-section p { margin: 5px 0; color: var(--poplar-muted); line-height: 1.55; }
.poplar-mastery-item, .poplar-mastery-history { padding: 8px 0; border-top: 1px solid var(--poplar-border); }
.poplar-mastery-history summary { display: flex; justify-content: space-between; gap: 8px; cursor: pointer; font-weight: 600; }
.poplar-mastery-history ol { list-style: none; padding: 0; margin: 6px 0 0; }
.poplar-mastery-history li { padding: 8px 0; border-top: 1px solid var(--poplar-border); }
.poplar-mastery-history li > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 3px 8px; }
.poplar-mastery-version { margin-top: 14px; text-align: center; }
`;function X({type:e}){return/* @__PURE__ */ (0,u.jsx)(`svg`,{className:`poplar-tool-icon`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.7`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:e===`graph`?/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`circle`,{cx:`6`,cy:`6`,r:`2`}),/* @__PURE__ */ (0,u.jsx)(`circle`,{cx:`18`,cy:`7`,r:`2`}),/* @__PURE__ */ (0,u.jsx)(`circle`,{cx:`12`,cy:`18`,r:`2`}),/* @__PURE__ */ (0,u.jsx)(`path`,{d:`m8 6 8 1M7 8l4 8m6-7-4 7`})]}):/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsx)(`rect`,{x:`5`,y:`4`,width:`14`,height:`16`,rx:`2`}),/* @__PURE__ */ (0,u.jsx)(`path`,{d:`M8 8h8M8 12h8M8 16h5`})]})})}const rt=`dsh-poplar.progress`,it=`dsh-poplar.graph`,at={已通过:`mastered`,已学:`learned`,待学:`waiting`,需重学:`review`},ot={因果:{dash:[],color:`#5c9d74`},对比:{dash:[5,4],color:`#7794bd`},换条件:{dash:[2,5],color:`#b29650`},项目落点:{dash:[8,4,2,4],color:`#a184b7`},同一思想:{dash:[10,4],color:`#729b9d`}};async function Z(e,t,n){let r=new URL(`study/api/${e}`,document.baseURI);r.searchParams.set(`sessionId`,t);let i=await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:n}),a=await i.json();if(!i.ok||!a.ok){let e=Error(a.error?.message??`读取学习数据失败`);throw e.studySession=a.studySession===!0,e.code=a.error?.code,e}return a.data}function Q(e){let[t,n]=(0,c.useState)({sessionId:e});return(0,c.useEffect)(()=>{if(!e)return;let t=!0,r,i,a;async function o(){i=new AbortController;let s=setTimeout(()=>i.abort(),35e3);try{let r=await Z(`rev`,e,i.signal);if(a!==r.rev){let r=await Z(`state`,e,i.signal);a=r.rev,t&&n({sessionId:e,data:r})}else t&&n(e=>e.error?{...e,error:void 0}:e)}catch(r){if(t){let t=i.signal.aborted?`等待学习数据超时`:r.message;n(n=>({sessionId:e,data:n.sessionId===e&&r.code!==`STUDY_SESSION`?n.data:void 0,studySession:r.code!==`STUDY_SESSION`&&(r.studySession||n.sessionId===e&&!!n.data),error:t}))}}finally{clearTimeout(s),t&&(r=setTimeout(o,2e3))}}return o(),()=>{t=!1,clearTimeout(r),i?.abort()}},[e]),t.sessionId===e?t:{}}function $({message:e}){return/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-empty`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-rings`,"aria-hidden":`true`}),/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`先扎根，后成林`}),/* @__PURE__ */ (0,u.jsx)(`p`,{children:e})]})}function st(e){if(/^[1-5]$/.test(e))return e;if(e===`MySQL`)return`2`;let t=0;for(let n of e)t=(t*31+n.codePointAt(0))%5;return t+1}function ct(e,t){let n=Math.max(1,Math.floor(t/135)),r=e.nodes.length===1,i=r?112:Math.max(142,Math.ceil(e.nodes.length/n)*104+38),a=Math.min(144,t/n-22),o=e.nodes.map((a,o)=>{let s=Math.floor(o/n),c=Math.min(n,e.nodes.length-s*n);return{...a,x:t*(o%n+.5)/c,y:r?i/2:65+s*104}}),s=new Set(o.map(e=>e.id)),c=e.edges.filter(e=>s.has(e.from)&&s.has(e.to)).map(e=>({...e,source:e.from,target:e.to}));Te(o).force(`x`,Ee(e=>e.x).strength(.5)).force(`y`,De(e=>e.y).strength(.7)).force(`spacing`,te(Math.min(55,a/2)).iterations(2)).force(`links`,ie(c).id(e=>e.id).distance(126).strength(.13)).stop().tick(150);for(let e of o)e.x=Math.max(a/2+7,Math.min(t-a/2-7,e.x)),e.y=Math.max(30,Math.min(i-30,e.y));return{height:i,nodes:o,edges:c,nodeWidth:a}}function lt({graph:e,width:t,selected:n}){let r=(0,c.useRef)(null);return(0,c.useEffect)(()=>{let i=r.current.getContext(`2d`);if(!i)return;let a=window.devicePixelRatio||1;r.current.width=t*a,r.current.height=e.height*a,i.scale(a,a);for(let{source:t,target:r,type:a}of e.edges){let e=ot[a]??ot.因果,o=t.id===n||r.id===n;i.strokeStyle=e.color,i.lineWidth=o?2.5:1.6,i.globalAlpha=n&&!o?.34:.9,i.setLineDash(e.dash);let s=(t.y+r.y)/2;i.beginPath(),i.moveTo(t.x,t.y),i.bezierCurveTo(t.x,s,r.x,s,r.x,r.y),i.stroke()}},[e,t,n]),/* @__PURE__ */ (0,u.jsx)(`canvas`,{ref:r,className:`poplar-branches`,"aria-hidden":`true`})}function ut({children:e,footer:t}){let n=(0,c.useRef)(null),[r,i]=(0,c.useState)(!1),[a,o]=(0,c.useState)(!1),[s,l]=(0,c.useState)(100);(0,c.useEffect)(()=>{let e=()=>i(document.fullscreenElement===n.current);return document.addEventListener(`fullscreenchange`,e),()=>document.removeEventListener(`fullscreenchange`,e)},[]),(0,c.useEffect)(()=>{if(!a)return;let e=e=>{e.key===`Escape`&&o(!1)};return document.addEventListener(`keydown`,e),()=>document.removeEventListener(`keydown`,e)},[a]);let d=r||a;async function f(){if(a)o(!1);else if(r)await document.exitFullscreen();else try{await n.current.requestFullscreen()}catch{o(!0)}}return/* @__PURE__ */ (0,u.jsxs)(`div`,{ref:n,className:`poplar-viewer poplar-panel${a?` poplar-viewer-fallback`:``}`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-viewer-toolbar`,role:`group`,"aria-label":`图谱显示控制`,children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:f,children:d?`退出全屏`:`全屏展示`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`缩小`,disabled:s<=60,onClick:()=>l(e=>Math.max(60,e-20)),children:`−`}),/* @__PURE__ */ (0,u.jsxs)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`重置缩放`,onClick:()=>l(100),children:[s,`%`]}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`放大`,disabled:s>=200,onClick:()=>l(e=>Math.min(200,e+20)),children:`＋`})]}),/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-viewer-scroll`,children:/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-viewer-content`,style:{zoom:`${s}%`},children:e})}),t&&/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-viewer-footer`,children:t})]})}function dt({viewer:e,footer:t,...n}){return e?/* @__PURE__ */ (0,u.jsx)(ut,{footer:t,children:/* @__PURE__ */ (0,u.jsx)(ft,{...n})}):/* @__PURE__ */ (0,u.jsx)(ft,{...n})}function ft({graph:e,domainNames:t,primaryNodes:n,selectedNodeIds:r,onSelectNode:i}){let a=(0,c.useRef)(null),[o,s]=(0,c.useState)(280),[l,d]=(0,c.useState)(()=>n[0]??null);(0,c.useEffect)(()=>{let e=new ResizeObserver(([e])=>s(Math.max(170,Math.floor(e.contentRect.width))));return e.observe(a.current),()=>e.disconnect()},[]);let f=(0,c.useMemo)(()=>ct(e,o),[e,o]),p=(0,c.useMemo)(()=>new Map(e.nodes.map(e=>[e.id,e.name])),[e]),m=e.nodes.find(e=>e.id===l),h=e.gaps.filter(e=>e.node===l),g=e.edges.filter(e=>e.from===l||e.to===l);return/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-chart`,ref:a,style:{height:f.height},children:[/* @__PURE__ */ (0,u.jsx)(lt,{graph:f,width:o,selected:l}),f.nodes.map(t=>/* @__PURE__ */ (0,u.jsxs)(`button`,{type:`button`,className:`poplar-node`,"data-state":at[t.status],"data-domain":st(t.domain),"data-primary":n.includes(t.id)||void 0,"aria-pressed":r?r.includes(t.id):t.id===l,title:`${t.name} · ${t.status}`,onClick:()=>{d(t.id===l?null:t.id),i?.(t.id)},style:{left:t.x,top:t.y,width:f.nodeWidth},children:[/* @__PURE__ */ (0,u.jsx)(`span`,{children:t.name}),/* @__PURE__ */ (0,u.jsxs)(`small`,{children:[t.status,e.failed.includes(t.id)?` · 待补全`:``]})]},t.id))]}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-legend`,"aria-label":`图谱统计`,children:[e.nodes.length,` 个机制 `,/* @__PURE__ */ (0,u.jsx)(`span`,{"aria-hidden":`true`,children:`·`}),` `,e.edges.length,` 条关系`,Object.entries(ot).filter(([t])=>e.edges.some(e=>e.type===t)).map(([e,t])=>/* @__PURE__ */ (0,u.jsxs)(`span`,{className:`poplar-key`,children:[/* @__PURE__ */ (0,u.jsx)(`i`,{style:{background:t.color}}),e]},e))]}),m&&/* @__PURE__ */ (0,u.jsxs)(`article`,{className:`poplar-detail`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:m.name}),/* @__PURE__ */ (0,u.jsx)(`small`,{children:t[m.domain]??m.domain})]}),m.summary&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:m.summary}),h.length>0&&/* @__PURE__ */ (0,u.jsx)(`ul`,{className:`poplar-gaps`,children:h.map((e,t)=>/* @__PURE__ */ (0,u.jsx)(`li`,{children:e.missing?.join(`、`)},t))}),g.length>0&&/* @__PURE__ */ (0,u.jsx)(`ul`,{className:`poplar-relations`,children:g.map((e,t)=>{let n=e.from===m.id,r=n?e.to:e.from;return/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[n?`→`:`←`,` `,e.type]}),/* @__PURE__ */ (0,u.jsx)(`button`,{className:`poplar-link`,type:`button`,onClick:()=>d(r),children:p.get(r)??r}),e.note&&/* @__PURE__ */ (0,u.jsx)(`p`,{children:e.note})]},t)})})]})]})}function pt({map:e,summary:t}){let n=new Map(Object.values(e.sections).flatMap(e=>e.nodes.map(e=>[e.id,e.name])));return Object.keys(e.sections).length===0&&e.domains.length===0?/* @__PURE__ */ (0,u.jsx)($,{message:`学科地图还没有初始化。`}):/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-curriculum`,children:t.domains.map(t=>/* @__PURE__ */ (0,u.jsxs)(`section`,{children:[/* @__PURE__ */ (0,u.jsx)(`h3`,{children:t.name}),t.sections.map(t=>{let r=e.sections[t.id]?.dependencies??[],i=/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[t.name,/* @__PURE__ */ (0,u.jsx)(`small`,{children:t.status})]});return r.length>0?/* @__PURE__ */ (0,u.jsxs)(`details`,{children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:i}),/* @__PURE__ */ (0,u.jsx)(`ul`,{children:r.map(e=>/* @__PURE__ */ (0,u.jsxs)(`li`,{children:[n.get(e.prerequisite)??e.prerequisite,` → `,n.get(e.node)??e.node]},`${e.prerequisite}:${e.node}`))})]},t.id):/* @__PURE__ */ (0,u.jsx)(`div`,{className:`poplar-row poplar-map-section`,children:i},t.id)})]},t.id))})}function mt({title:e,sessionId:t,view:n,headerAction:r,children:i}){let{data:a,error:o}=n;return/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-panel`,"aria-label":`白杨${e}`,children:[/* @__PURE__ */ (0,u.jsxs)(`header`,{className:`poplar-header`,children:[/* @__PURE__ */ (0,u.jsx)(`span`,{className:`poplar-rings`,"aria-hidden":`true`}),/* @__PURE__ */ (0,u.jsxs)(`h2`,{children:[`白杨 · `,e]}),r]}),o&&/* @__PURE__ */ (0,u.jsxs)(`p`,{className:`poplar-notice`,role:`status`,children:[o,a?`，当前显示上次读取的数据。`:``]}),!t&&/* @__PURE__ */ (0,u.jsx)($,{message:`请从学习库会话打开${e}。`}),t&&!a&&!o&&/* @__PURE__ */ (0,u.jsxs)(`p`,{className:`poplar-notice`,role:`status`,children:[`正在读取`,e,`…`]}),a&&i]})}function ht({sessionId:e,useTabInfo:t,hideTab:n}){let{tab:r}=t(),i=Q(e);return/* @__PURE__ */ (0,u.jsx)(mt,{title:`进度`,sessionId:e,view:i,children:i.data&&/* @__PURE__ */ (0,u.jsx)(ke,{data:i.data,openGraph:e=>r.actions.openTab(it,{params:{poplarQuestion:e}}),returnToChat:()=>n(r.id)})})}function gt({sessionId:e}){let t=Q(e);return/* @__PURE__ */ (0,u.jsx)(mt,{title:`掌握度`,sessionId:e,view:t,children:t.data&&/* @__PURE__ */ (0,u.jsx)(Qe,{sessionId:e,revision:t.data.rev,read:Z},e)})}function _t({data:e,question:t,initialLayer:n=`knowledge`}){let[r,i]=(0,c.useState)(n),[a,o]=(0,c.useState)(!1),s=(0,c.useMemo)(()=>q(e.graph,t),[e.graph,t]),l=(0,c.useMemo)(()=>{if(a||s.length===0)return e.graph;let t=new Set(s);for(let{from:n,to:r}of e.graph.edges)s.includes(n)&&t.add(r),s.includes(r)&&t.add(n);return{...e.graph,nodes:e.graph.nodes.filter(e=>t.has(e.id)),edges:e.graph.edges.filter(e=>t.has(e.from)&&t.has(e.to))}},[e.graph,s,a]),d=Object.fromEntries(e.mapSummary.domains.map(e=>[e.id,e.name]));return/* @__PURE__ */ (0,u.jsxs)(ut,{children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-switch`,role:`group`,"aria-label":`图谱层`,children:[/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,"aria-pressed":r===`knowledge`,onClick:()=>i(`knowledge`),children:`知识图谱`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,"aria-pressed":r===`curriculum`,onClick:()=>i(`curriculum`),children:`学科地图`})]}),r===`knowledge`&&s.length>0&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-topic poplar-row`,children:[/* @__PURE__ */ (0,u.jsx)(`small`,{children:a?`全部机制`:`与 ${t} 相关`}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-text-action`,onClick:()=>o(!a),children:a?`当前题相关`:`查看全图`})]}),r===`knowledge`&&(l.nodes.length>0?/* @__PURE__ */ (0,u.jsx)(dt,{graph:l,domainNames:d,primaryNodes:a?[]:s},String(a)):/* @__PURE__ */ (0,u.jsx)($,{message:`记录机制节点后，知识图谱会在这里显示。`})),r===`curriculum`&&/* @__PURE__ */ (0,u.jsx)(pt,{map:e.map,summary:e.mapSummary})]})}function vt({sessionId:e,useTabInfo:t}){let{tab:n}=t(),r=Q(e),i=n.navigation?.params?.poplarQuestion??(r.data&&Oe(r.data.progress)?.question),a=/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-text-action poplar-back`,onClick:()=>n.actions.openTab(rt),children:`返回学习进度`});return/* @__PURE__ */ (0,u.jsx)(mt,{title:`图谱`,sessionId:e,view:r,headerAction:r.data&&a,children:r.data&&/* @__PURE__ */ (0,u.jsx)(_t,{data:r.data,question:i},`${i}:${n.navigation?.revision??0}`)})}async function yt({sessionId:e,nodeIds:t,action:n}){let r=new URL(`study/api/selection`,document.baseURI);r.searchParams.set(`sessionId`,e),r.searchParams.set(`action`,n);for(let e of t)r.searchParams.append(`node`,e);return(await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:AbortSignal.timeout(35e3)})).json()}function bt({sessionId:e,inputActions:t,useInput:n}){let{data:r,error:i,studySession:a}=Q(e),[o,s]=(0,c.useState)(!1),[l,d]=(0,c.useState)(`interactive`),[f,p]=(0,c.useState)(!1),[m,g]=(0,c.useState)(!1),[_,v]=(0,c.useState)(!1),[y,x]=(0,c.useState)(``),[S,C]=(0,c.useState)(!1),[w,E]=(0,c.useState)(``),[D,O]=(0,c.useState)(!1),[k,A]=(0,c.useState)(null);if((0,c.useEffect)(()=>{A(null),s(!1),p(!1),g(!1),v(!1),x(``),E(``)},[e]),(0,c.useEffect)(()=>{k&&r?.rev===k.rev&&A(null)},[r?.rev,k]),!e||!r&&!a)return null;let j=k?.progress??r?.progress,M=j?.active[0]?{question:j.active[0].question,mode:`learn`}:j?.queue.find(e=>e.kind===`进行中`)?{question:j.queue.find(e=>e.kind===`进行中`).question,mode:`retest`}:null,N=k?.graph??r?.graph;async function P(t,n,r){C(!0),E(``);try{let i=new URL(`study/api/checkpoint`,document.baseURI);i.searchParams.set(`sessionId`,e);let a=await(await fetch(i,{method:`POST`,credentials:`same-origin`,signal:AbortSignal.timeout(35e3),headers:{"Content-Type":`application/json`},body:JSON.stringify({action:t,question_id:n.question,mode:n.mode,next_point:r})})).json();E(a.ok?t===`pause`?`已暂存，可以选择其他题目。`:`已恢复，请按保存的位置继续。`:a.error?.message??`操作未完成。`),a.ok&&(v(!1),x(``))}catch{E(`操作结果暂未确认，正在重新读取学习状态。`)}finally{try{A(await Z(`state`,e,AbortSignal.timeout(35e3)))}catch{E(`暂时无法读取学习状态，请稍后检查。`)}C(!1)}}let F=/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-dock-tools`,"aria-label":`学习工具`,children:[/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-tool poplar-dock-tool-primary`,type:`button`,"aria-expanded":m,onClick:()=>{g(!m),s(!1),p(!1),v(!1)},children:[/* @__PURE__ */ (0,u.jsx)(X,{type:`review`}),`追加学习知识`]}),/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":o&&l===`interactive`,onClick:()=>{s(!(o&&l===`interactive`)),d(`interactive`),p(!1),g(!1),v(!1)},children:[/* @__PURE__ */ (0,u.jsx)(X,{type:`graph`}),`打开图谱`]}),/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":f,onClick:()=>{p(!f),s(!1),g(!1),v(!1)},children:[/* @__PURE__ */ (0,u.jsx)(X,{type:`review`}),f?`收起闪卡`:`复习闪卡`]}),/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":o&&l===`curriculum`,onClick:()=>{d(`curriculum`),s(!0),p(!1),g(!1),v(!1)},children:[/* @__PURE__ */ (0,u.jsx)(X,{type:`graph`}),`学科地图`]}),/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":o&&l===`question`,disabled:!M||M.mode!==`learn`||!N||q(N,M.question).length===0,title:M?.mode===`retest`?`复测期间暂不展示本题图谱`:M?N&&q(N,M.question).length===0?`本题暂无关联知识节点`:`查看当前题关联知识节点`:`开始学习后可查看本题图谱`,onClick:()=>{d(`question`),s(!0),p(!1),g(!1),v(!1)},children:[/* @__PURE__ */ (0,u.jsx)(X,{type:`graph`}),`本题图谱`]})]}),I=j&&/* @__PURE__ */ (0,u.jsx)(T,{progress:j,inputActions:t,useInput:n});return/* @__PURE__ */ (0,u.jsxs)(`section`,{className:`poplar-controls`,"aria-label":`白杨学习操作`,children:[j&&r&&/* @__PURE__ */ (0,u.jsx)(h,{sessionId:e,progress:j,projectInfo:{author:`yangyang`,github:`https://github.com/Yule-Yonder/dsh-poplar`},onResume:e=>P(`resume`,e),pending:S,tools:F,quickActions:I,onVisibilityChange:O},e),/* @__PURE__ */ (0,u.jsxs)(`details`,{className:`poplar-learning-drawer`,open:D?!0:void 0,children:[/* @__PURE__ */ (0,u.jsx)(`summary`,{children:`学习工具与进度`}),M&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-task-progress`,children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:M.question}),M.mode===`learn`?`学习中`:`复测中`,M.mode===`learn`&&/* @__PURE__ */ (0,u.jsxs)(`span`,{children:[` · `,j.active[0].latestVerdict?`最近判定：${j.active[0].latestVerdict.verdict}`:`待判定`]})]}),f&&/* @__PURE__ */ (0,u.jsx)(Ge,{sessionId:e,onClose:()=>p(!1)},e),/* @__PURE__ */ (0,u.jsx)(`div`,{hidden:!m,children:/* @__PURE__ */ (0,u.jsx)(b,{sessionId:e,core:j?.completion?.core??0,onClose:()=>g(!1)},e)}),o&&N&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-panel poplar-controls-graph`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-dock-panel-header`,children:[/* @__PURE__ */ (0,u.jsxs)(`div`,{children:[/* @__PURE__ */ (0,u.jsx)(`strong`,{children:`知识图谱`}),/* @__PURE__ */ (0,u.jsx)(`span`,{children:`选择知识节点，继续学习或复习`})]}),/* @__PURE__ */ (0,u.jsx)(`button`,{type:`button`,className:`poplar-dock-close`,"aria-label":`关闭图谱`,onClick:()=>s(!1),children:`×`})]}),l===`interactive`?/* @__PURE__ */ (0,u.jsx)(Be,{graph:N,sessionId:e,Graph:dt,onStart:yt,inputActions:t,useInput:n}):l===`curriculum`||M?.mode===`learn`&&q(N,M.question).length>0?/* @__PURE__ */ (0,u.jsx)(_t,{data:{...r,graph:N},question:l===`question`?M.question:null,initialLayer:l===`curriculum`?`curriculum`:`knowledge`},`${l}:${M?.question??``}`):/* @__PURE__ */ (0,u.jsx)($,{message:`当前没有可展示的学习题目图谱。`})]}),_&&M&&/* @__PURE__ */ (0,u.jsxs)(`form`,{className:`poplar-pause`,onSubmit:e=>{e.preventDefault(),P(`pause`,M,y.trim())},children:[/* @__PURE__ */ (0,u.jsxs)(`label`,{children:[`下次从哪里继续？`,/* @__PURE__ */ (0,u.jsx)(`input`,{value:y,onChange:e=>x(e.target.value),maxLength:300,required:!0})]}),/* @__PURE__ */ (0,u.jsx)(`button`,{className:`poplar-action poplar-action-primary`,type:`submit`,disabled:S||!y.trim(),children:`确认暂存`})]}),w&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:w}),i&&/* @__PURE__ */ (0,u.jsx)(`p`,{role:`status`,children:i}),/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-controls-bar`,children:[!D&&F,!D&&I,(M||j?.paused.length>0)&&/* @__PURE__ */ (0,u.jsxs)(`div`,{className:`poplar-dock-task`,children:[M&&/* @__PURE__ */ (0,u.jsxs)(u.Fragment,{children:[/* @__PURE__ */ (0,u.jsxs)(`span`,{className:`poplar-dock-task-label`,children:[M.mode===`learn`?`学习中`:`复测中`,` `,/* @__PURE__ */ (0,u.jsx)(`strong`,{children:M.question})]}),/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-task-action`,type:`button`,disabled:S,"aria-expanded":_,onClick:()=>{v(!_),s(!1),p(!1),g(!1)},children:[`暂存 `,M.question]})]}),j?.paused.map(e=>/* @__PURE__ */ (0,u.jsxs)(`button`,{className:`poplar-dock-task-action`,type:`button`,disabled:S,onClick:()=>P(`resume`,e),children:[`恢复 `,e.question]},`${e.question}:${e.mode}`))]})]})]})]})}const xt=[`slots`,`sidebarRightTabs`,`sidebarRight`];exports.apply=function(e){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=`${$e}\n${tt}\n${et}\n${nt}\n${x}\n${S}`,document.head.append(e),()=>e.remove()},`白杨图谱样式`),We(e,{Graph:dt,onOpenLive:async({sessionId:e})=>{try{return{ok:!0,data:await Z(`state`,e,AbortSignal.timeout(35e3))}}catch(e){return{ok:!1,error:{message:e.message}}}},onStart:yt}),Xe(e),e.effect(()=>e.slots.inject(`conversation.input.dock`,()=>e.slots.register({name:`conversation.input.dock`,id:`dsh-poplar.controls`,order:25},bt)),`白杨学习操作`);let t=[{id:rt,order:29,title:`进度`,render:t=>/* @__PURE__ */ (0,u.jsx)(ht,{...t,hideTab:t=>e.sidebarRight.hide(t)})},{id:it,order:30,title:`图谱`,render:vt},{id:`dsh-poplar.mastery`,order:31,title:`掌握度`,render:gt}];for(let{id:n,order:r,title:i,render:a}of t)e.effect(()=>e.sidebarRightTabs.register({id:n,kind:n,title:()=>i,guide:[{id:n,order:r,title:()=>i}]}),`白杨${i}入口`),e.effect(()=>e.slots.inject(`sidebar.right.pane.tab`,()=>e.slots.register({name:`sidebar.right.pane.tab`,key:n},a)),`白杨${i}面板`)},exports.inject=xt;
    return module.exports
  },
})
