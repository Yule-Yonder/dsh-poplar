// 由 npm run build 生成。
window.__ModuleLoader__.load({
  id: "dsh-poplar",
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
Object.defineProperty(exports,Symbol.toStringTag,{value:`Module`});var e=Object.create,t=Object.defineProperty,n=Object.getOwnPropertyDescriptor,r=Object.getOwnPropertyNames,i=Object.getPrototypeOf,a=Object.prototype.hasOwnProperty,o=(e,i,o,s)=>{if(i&&typeof i==`object`||typeof i==`function`)for(let c of r(i))!a.call(e,c)&&c!==o&&(s=n(i,c),t(e,c,{get:s&&s.get&&!s.configurable?s.get:()=>i[c],enumerable:!s||s.enumerable}));return e},s=(n,r,s)=>(s=n==null?{}:e(i(n)),o(r||!n||!n.__esModule||!a.call(n,`default`)?t(s,`default`,{value:n,enumerable:!0}):s,n));let c=require("react"),l=require("react/jsx-runtime");c=s(c,1);function u(e,t,n,r){if(isNaN(t)||isNaN(n))return e;var i,a=e._root,o={data:r},s=e._x0,c=e._y0,l=e._x1,u=e._y1,d,f,p,m,h,g,_,v;if(!a)return e._root=o,e;for(;a.length;)if((h=t>=(d=(s+l)/2))?s=d:l=d,(g=n>=(f=(c+u)/2))?c=f:u=f,i=a,!(a=a[_=g<<1|h]))return i[_]=o,e;if(p=+e._x.call(null,a.data),m=+e._y.call(null,a.data),t===p&&n===m)return o.next=a,i?i[_]=o:e._root=o,e;do i=i?i[_]=[,,,,]:e._root=[,,,,],(h=t>=(d=(s+l)/2))?s=d:l=d,(g=n>=(f=(c+u)/2))?c=f:u=f;while((_=g<<1|h)==(v=(m>=f)<<1|p>=d));return i[v]=a,i[_]=o,e}function d(e,t,n,r,i){this.node=e,this.x0=t,this.y0=n,this.x1=r,this.y1=i}function f(e){return e[0]}function p(e){return e[1]}function m(e,t,n){var r=new h(t??f,n??p,NaN,NaN,NaN,NaN);return e==null?r:r.addAll(e)}function h(e,t,n,r,i,a){this._x=e,this._y=t,this._x0=n,this._y0=r,this._x1=i,this._y1=a,this._root=void 0}function g(e){for(var t={data:e.data},n=t;e=e.next;)n=n.next={data:e.data};return t}var _=m.prototype=h.prototype;_.copy=function(){var e=new h(this._x,this._y,this._x0,this._y0,this._x1,this._y1),t=this._root,n,r;if(!t)return e;if(!t.length)return e._root=g(t),e;for(n=[{source:t,target:e._root=[,,,,]}];t=n.pop();)for(var i=0;i<4;++i)(r=t.source[i])&&(r.length?n.push({source:r,target:t.target[i]=[,,,,]}):t.target[i]=g(r));return e},_.add=function(e){let t=+this._x.call(null,e),n=+this._y.call(null,e);return u(this.cover(t,n),t,n,e)},_.addAll=function(e){Array.isArray(e)||(e=Array.from(e));let t=e.length,n=new Float64Array(t),r=new Float64Array(t),i=1/0,a=i,o=-i,s=o;for(let c=0,l,u,d;c<t;++c)isNaN(u=+this._x.call(null,l=e[c]))||isNaN(d=+this._y.call(null,l))?n[c]=NaN:(n[c]=u,r[c]=d,u<i&&(i=u),u>o&&(o=u),d<a&&(a=d),d>s&&(s=d));if(i>o||a>s)return this;this.cover(i,a).cover(o,s);for(let i=0;i<t;++i)u(this,n[i],r[i],e[i]);return this},_.cover=function(e,t){if(isNaN(e=+e)||isNaN(t=+t))return this;var n=this._x0,r=this._y0,i=this._x1,a=this._y1;if(isNaN(n))i=(n=Math.floor(e))+1,a=(r=Math.floor(t))+1;else{for(var o=i-n||1,s=this._root,c,l;n>e||e>=i||r>t||t>=a;)switch(l=(t<r)<<1|e<n,c=[,,,,],c[l]=s,s=c,o*=2,l){case 0:i=n+o,a=r+o;break;case 1:n=i-o,a=r+o;break;case 2:i=n+o,r=a-o;break;case 3:n=i-o,r=a-o}this._root&&this._root.length&&(this._root=s)}return this._x0=n,this._y0=r,this._x1=i,this._y1=a,this},_.data=function(){var e=[];return this.visit(function(t){if(!t.length)do e.push(t.data);while(t=t.next)}),e},_.extent=function(e){return arguments.length?this.cover(+e[0][0],+e[0][1]).cover(+e[1][0],+e[1][1]):isNaN(this._x0)?void 0:[[this._x0,this._y0],[this._x1,this._y1]]},_.find=function(e,t,n){var r,i=this._x0,a=this._y0,o,s,c,l,u=this._x1,f=this._y1,p=[],m=this._root,h,g;for(m&&p.push(new d(m,i,a,u,f)),n==null?n=1/0:(i=e-n,a=t-n,u=e+n,f=t+n,n*=n);h=p.pop();)if(!(!(m=h.node)||(o=h.x0)>u||(s=h.y0)>f||(c=h.x1)<i||(l=h.y1)<a)){if(m.length){var _=(o+c)/2,v=(s+l)/2;p.push(new d(m[3],_,v,c,l),new d(m[2],o,v,_,l),new d(m[1],_,s,c,v),new d(m[0],o,s,_,v)),(g=(t>=v)<<1|e>=_)&&(h=p[p.length-1],p[p.length-1]=p[p.length-1-g],p[p.length-1-g]=h)}else{var y=e-+this._x.call(null,m.data),b=t-+this._y.call(null,m.data),x=y*y+b*b;if(x<n){var S=Math.sqrt(n=x);i=e-S,a=t-S,u=e+S,f=t+S,r=m.data}}}return r},_.remove=function(e){if(isNaN(u=+this._x.call(null,e))||isNaN(d=+this._y.call(null,e)))return this;var t,n=this._root,r,i,a,o=this._x0,s=this._y0,c=this._x1,l=this._y1,u,d,f,p,m,h,g,_;if(!n)return this;if(n.length)for(;;){if((m=u>=(f=(o+c)/2))?o=f:c=f,(h=d>=(p=(s+l)/2))?s=p:l=p,t=n,!(n=n[g=h<<1|m]))return this;if(!n.length)break;(t[g+1&3]||t[g+2&3]||t[g+3&3])&&(r=t,_=g)}for(;n.data!==e;)if(i=n,!(n=n.next))return this;return(a=n.next)&&delete n.next,i?(a?i.next=a:delete i.next,this):t?(a?t[g]=a:delete t[g],(n=t[0]||t[1]||t[2]||t[3])&&n===(t[3]||t[2]||t[1]||t[0])&&!n.length&&(r?r[_]=n:this._root=n),this):(this._root=a,this)},_.removeAll=function(e){for(var t=0,n=e.length;t<n;++t)this.remove(e[t]);return this},_.root=function(){return this._root},_.size=function(){var e=0;return this.visit(function(t){if(!t.length)do++e;while(t=t.next)}),e},_.visit=function(e){var t=[],n,r=this._root,i,a,o,s,c;for(r&&t.push(new d(r,this._x0,this._y0,this._x1,this._y1));n=t.pop();)if(!e(r=n.node,a=n.x0,o=n.y0,s=n.x1,c=n.y1)&&r.length){var l=(a+s)/2,u=(o+c)/2;(i=r[3])&&t.push(new d(i,l,u,s,c)),(i=r[2])&&t.push(new d(i,a,u,l,c)),(i=r[1])&&t.push(new d(i,l,o,s,u)),(i=r[0])&&t.push(new d(i,a,o,l,u))}return this},_.visitAfter=function(e){var t=[],n=[],r;for(this._root&&t.push(new d(this._root,this._x0,this._y0,this._x1,this._y1));r=t.pop();){var i=r.node;if(i.length){var a,o=r.x0,s=r.y0,c=r.x1,l=r.y1,u=(o+c)/2,f=(s+l)/2;(a=i[0])&&t.push(new d(a,o,s,u,f)),(a=i[1])&&t.push(new d(a,u,s,c,f)),(a=i[2])&&t.push(new d(a,o,f,u,l)),(a=i[3])&&t.push(new d(a,u,f,c,l))}n.push(r)}for(;r=n.pop();)e(r.node,r.x0,r.y0,r.x1,r.y1);return this},_.x=function(e){return arguments.length?(this._x=e,this):this._x},_.y=function(e){return arguments.length?(this._y=e,this):this._y};function v(e){return function(){return e}}function y(e){return(e()-.5)*1e-6}function b(e){return e.x+e.vx}function x(e){return e.y+e.vy}function S(e){var t,n,r,i=1,a=1;typeof e!=`function`&&(e=v(e==null?1:+e));function o(){for(var e,o=t.length,c,l,u,d,f,p,h=0;h<a;++h)for(c=m(t,b,x).visitAfter(s),e=0;e<o;++e)l=t[e],f=n[l.index],p=f*f,u=l.x+l.vx,d=l.y+l.vy,c.visit(g);function g(e,t,n,a,o){var s=e.data,c=e.r,m=f+c;if(s){if(s.index>l.index){var h=u-s.x-s.vx,g=d-s.y-s.vy,_=h*h+g*g;_<m*m&&(h===0&&(h=y(r),_+=h*h),g===0&&(g=y(r),_+=g*g),_=(m-(_=Math.sqrt(_)))/_*i,l.vx+=(h*=_)*(m=(c*=c)/(p+c)),l.vy+=(g*=_)*m,s.vx-=h*(m=1-m),s.vy-=g*m)}}else return t>u+m||a<u-m||n>d+m||o<d-m}}function s(e){if(e.data)return e.r=n[e.data.index];for(var t=e.r=0;t<4;++t)e[t]&&e[t].r>e.r&&(e.r=e[t].r)}function c(){if(t){var r,i=t.length,a;for(n=Array(i),r=0;r<i;++r)a=t[r],n[a.index]=+e(a,r,t)}}return o.initialize=function(e,n){t=e,r=n,c()},o.iterations=function(e){return arguments.length?(a=+e,o):a},o.strength=function(e){return arguments.length?(i=+e,o):i},o.radius=function(t){return arguments.length?(e=typeof t==`function`?t:v(+t),c(),o):e},o}function C(e){return e.index}function w(e,t){var n=e.get(t);if(!n)throw Error(`node not found: `+t);return n}function T(e){var t=C,n=d,r,i=v(30),a,o,s,c,l,u=1;e??=[];function d(e){return 1/Math.min(s[e.source.index],s[e.target.index])}function f(t){for(var n=0,i=e.length;n<u;++n)for(var o=0,s,d,f,p,m,h,g;o<i;++o)s=e[o],d=s.source,f=s.target,p=f.x+f.vx-d.x-d.vx||y(l),m=f.y+f.vy-d.y-d.vy||y(l),h=Math.sqrt(p*p+m*m),h=(h-a[o])/h*t*r[o],p*=h,m*=h,f.vx-=p*(g=c[o]),f.vy-=m*g,d.vx+=p*(g=1-g),d.vy+=m*g}function p(){if(o){var n,i=o.length,l=e.length,u=new Map(o.map((e,n)=>[t(e,n,o),e])),d;for(n=0,s=Array(i);n<l;++n)d=e[n],d.index=n,typeof d.source!=`object`&&(d.source=w(u,d.source)),typeof d.target!=`object`&&(d.target=w(u,d.target)),s[d.source.index]=(s[d.source.index]||0)+1,s[d.target.index]=(s[d.target.index]||0)+1;for(n=0,c=Array(l);n<l;++n)d=e[n],c[n]=s[d.source.index]/(s[d.source.index]+s[d.target.index]);r=Array(l),m(),a=Array(l),h()}}function m(){if(o)for(var t=0,i=e.length;t<i;++t)r[t]=+n(e[t],t,e)}function h(){if(o)for(var t=0,n=e.length;t<n;++t)a[t]=+i(e[t],t,e)}return f.initialize=function(e,t){o=e,l=t,p()},f.links=function(t){return arguments.length?(e=t,p(),f):e},f.id=function(e){return arguments.length?(t=e,f):t},f.iterations=function(e){return arguments.length?(u=+e,f):u},f.strength=function(e){return arguments.length?(n=typeof e==`function`?e:v(+e),m(),f):n},f.distance=function(e){return arguments.length?(i=typeof e==`function`?e:v(+e),h(),f):i},f}var ee={value:()=>{}};function te(){for(var e=0,t=arguments.length,n={},r;e<t;++e){if(!(r=arguments[e]+``)||r in n||/[\s.]/.test(r))throw Error(`illegal type: `+r);n[r]=[]}return new E(n)}function E(e){this._=e}function ne(e,t){return e.trim().split(/^|\s+/).map(function(e){var n=``,r=e.indexOf(`.`);if(r>=0&&(n=e.slice(r+1),e=e.slice(0,r)),e&&!t.hasOwnProperty(e))throw Error(`unknown type: `+e);return{type:e,name:n}})}E.prototype=te.prototype={constructor:E,on:function(e,t){var n=this._,r=ne(e+``,n),i,a=-1,o=r.length;if(arguments.length<2){for(;++a<o;)if((i=(e=r[a]).type)&&(i=re(n[i],e.name)))return i}else{if(t!=null&&typeof t!=`function`)throw Error(`invalid callback: `+t);for(;++a<o;)if(i=(e=r[a]).type)n[i]=D(n[i],e.name,t);else if(t==null)for(i in n)n[i]=D(n[i],e.name,null);return this}},copy:function(){var e={},t=this._;for(var n in t)e[n]=t[n].slice();return new E(e)},call:function(e,t){if((i=arguments.length-2)>0)for(var n=Array(i),r=0,i,a;r<i;++r)n[r]=arguments[r+2];if(!this._.hasOwnProperty(e))throw Error(`unknown type: `+e);for(a=this._[e],r=0,i=a.length;r<i;++r)a[r].value.apply(t,n)},apply:function(e,t,n){if(!this._.hasOwnProperty(e))throw Error(`unknown type: `+e);for(var r=this._[e],i=0,a=r.length;i<a;++i)r[i].value.apply(t,n)}};function re(e,t){for(var n=0,r=e.length,i;n<r;++n)if((i=e[n]).name===t)return i.value}function D(e,t,n){for(var r=0,i=e.length;r<i;++r)if(e[r].name===t){e[r]=ee,e=e.slice(0,r).concat(e.slice(r+1));break}return n!=null&&e.push({name:t,value:n}),e}var O=0,k=0,A=0,ie=1e3,j,M,N=0,P=0,F=0,I=typeof performance==`object`&&performance.now?performance:Date,ae=typeof window==`object`&&window.requestAnimationFrame?window.requestAnimationFrame.bind(window):function(e){setTimeout(e,17)};function oe(){return P||=(ae(se),I.now()+F)}function se(){P=0}function L(){this._call=this._time=this._next=null}L.prototype=ce.prototype={constructor:L,restart:function(e,t,n){if(typeof e!=`function`)throw TypeError(`callback is not a function`);n=(n==null?oe():+n)+(t==null?0:+t),!this._next&&M!==this&&(M?M._next=this:j=this,M=this),this._call=e,this._time=n,z()},stop:function(){this._call&&(this._call=null,this._time=1/0,z())}};function ce(e,t,n){var r=new L;return r.restart(e,t,n),r}function le(){oe(),++O;for(var e=j,t;e;)(t=P-e._time)>=0&&e._call.call(void 0,t),e=e._next;--O}function R(){P=(N=I.now())+F,O=k=0;try{le()}finally{O=0,de(),P=0}}function ue(){var e=I.now(),t=e-N;t>ie&&(F-=t,N=e)}function de(){for(var e,t=j,n,r=1/0;t;)t._call?(r>t._time&&(r=t._time),e=t,t=t._next):(n=t._next,t._next=null,t=e?e._next=n:j=n);M=e,z(r)}function z(e){O||(k&&=clearTimeout(k),e-P>24?(e<1/0&&(k=setTimeout(R,Math.ceil(e-I.now()-F)+1)),A&&=clearInterval(A)):(A||=(N=I.now(),setInterval(ue,ie)),O=1,ae(R)))}const B=4294967296;function fe(){let e=1;return()=>(e=(1664525*e+0x3c6ef35f)%B)/B}var pe=10,me=Math.PI*(3-Math.sqrt(5));function he(e){var t,n=1,r=.001,i=1-r**(1/300),a=0,o=.6,s=/* @__PURE__ */ new Map,c=ce(d),l=te(`tick`,`end`),u=fe();e??=[];function d(){f(),l.call(`tick`,t),n<r&&(c.stop(),l.call(`end`,t))}function f(r){var c,l=e.length,u;r===void 0&&(r=1);for(var d=0;d<r;++d)for(n+=(a-n)*i,s.forEach(function(e){e(n)}),c=0;c<l;++c)u=e[c],u.fx==null?u.x+=u.vx*=o:(u.x=u.fx,u.vx=0),u.fy==null?u.y+=u.vy*=o:(u.y=u.fy,u.vy=0);return t}function p(){for(var t=0,n=e.length,r;t<n;++t){if(r=e[t],r.index=t,r.fx!=null&&(r.x=r.fx),r.fy!=null&&(r.y=r.fy),isNaN(r.x)||isNaN(r.y)){var i=pe*Math.sqrt(.5+t),a=t*me;r.x=i*Math.cos(a),r.y=i*Math.sin(a)}(isNaN(r.vx)||isNaN(r.vy))&&(r.vx=r.vy=0)}}function m(t){return t.initialize&&t.initialize(e,u),t}return p(),t={tick:f,restart:function(){return c.restart(d),t},stop:function(){return c.stop(),t},nodes:function(n){return arguments.length?(e=n,p(),s.forEach(m),t):e},alpha:function(e){return arguments.length?(n=+e,t):n},alphaMin:function(e){return arguments.length?(r=+e,t):r},alphaDecay:function(e){return arguments.length?(i=+e,t):+i},alphaTarget:function(e){return arguments.length?(a=+e,t):a},velocityDecay:function(e){return arguments.length?(o=1-e,t):1-o},randomSource:function(e){return arguments.length?(u=e,s.forEach(m),t):u},force:function(e,n){return arguments.length>1?(n==null?s.delete(e):s.set(e,m(n)),t):s.get(e)},find:function(t,n,r){var i=0,a=e.length,o,s,c,l,u;for(r==null?r=1/0:r*=r,i=0;i<a;++i)l=e[i],o=t-l.x,s=n-l.y,c=o*o+s*s,c<r&&(u=l,r=c);return u},on:function(e,n){return arguments.length>1?(l.on(e,n),t):l.on(e)}}}function ge(e){var t=v(.1),n,r,i;typeof e!=`function`&&(e=v(e==null?0:+e));function a(e){for(var t=0,a=n.length,o;t<a;++t)o=n[t],o.vx+=(i[t]-o.x)*r[t]*e}function o(){if(n){var a,o=n.length;for(r=Array(o),i=Array(o),a=0;a<o;++a)r[a]=isNaN(i[a]=+e(n[a],a,n))?0:+t(n[a],a,n)}}return a.initialize=function(e){n=e,o()},a.strength=function(e){return arguments.length?(t=typeof e==`function`?e:v(+e),o(),a):t},a.x=function(t){return arguments.length?(e=typeof t==`function`?t:v(+t),o(),a):e},a}function _e(e){var t=v(.1),n,r,i;typeof e!=`function`&&(e=v(e==null?0:+e));function a(e){for(var t=0,a=n.length,o;t<a;++t)o=n[t],o.vy+=(i[t]-o.y)*r[t]*e}function o(){if(n){var a,o=n.length;for(r=Array(o),i=Array(o),a=0;a<o;++a)r[a]=isNaN(i[a]=+e(n[a],a,n))?0:+t(n[a],a,n)}}return a.initialize=function(e){n=e,o()},a.strength=function(e){return arguments.length?(t=typeof e==`function`?e:v(+e),o(),a):t},a.y=function(t){return arguments.length?(e=typeof t==`function`?t:v(+t),o(),a):e},a}function V(e){let t=e.active[0];if(t){let{verdicts:e,since:n,relearning:r}=t,i=e>0?`已记录 ${e} 次判定`:`待记录首次判定`;return{...t,action:r?`继续重学`:`继续学习`,why:n?`${n} 开始 · ${i}`:i}}let n=e.queue[0];return n?{...n,action:n.kind===`进行中`?`继续复测`:`开始复测`}:null}function H(e,t){return t?e.nodes.filter(e=>e.questions.includes(t)).map(e=>e.id):[]}function ve({data:e,openGraph:t,returnToChat:n}){let{progress:r,graph:i,mapSummary:a}=e,o=V(r),[s,u]=(0,c.useState)(null),[d,f]=(0,c.useState)(null);(0,c.useEffect)(()=>{u(null),f(null)},[o?.question,o?.action]);async function p(){let e=o.action.includes(`复测`)?`复测 ${o.question}`:`${o.action} ${o.question}`;try{await navigator.clipboard.writeText(e),u(o.question),f(null)}catch{f(`请在对话里输入「${e}」。`)}}return/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-progress`,children:[o?/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-next`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:o.action}),/* @__PURE__ */ (0,l.jsx)(`small`,{children:r.today})]}),/* @__PURE__ */ (0,l.jsxs)(`strong`,{className:`poplar-question`,children:[o.question,o.title?` · ${o.title}`:``]}),o.why&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:o.why}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-actions`,children:[/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,onClick:p,children:`复制续学指令`}),H(i,o.question).length>0&&/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:()=>t(o.question),children:`查看相关图谱`})]}),s===o.question&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:`已复制。回到对话后粘贴并发送。`}),d&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:d}),n&&/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-text-action`,onClick:n,children:`回到对话`})]}):/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-next`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`今日学习`}),/* @__PURE__ */ (0,l.jsx)(`small`,{children:r.today})]}),/* @__PURE__ */ (0,l.jsx)(`p`,{children:r.canBegin?`可以在对话里选择领域，开始下一题。`:a.complete?`补齐已学机制的图谱缺口后开放新题。`:`完成学科地图审定后开放新题。`})]}),/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`今日复测`}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[r.queue.length,` 道`]})]}),r.queue.length>0?/* @__PURE__ */ (0,l.jsx)(`ul`,{className:`poplar-retest`,children:r.queue.map(e=>/* @__PURE__ */ (0,l.jsxs)(`li`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{children:e.question}),/* @__PURE__ */ (0,l.jsx)(`small`,{"data-retest":e.kind,children:e.kind})]},e.question))}):/* @__PURE__ */ (0,l.jsx)(`p`,{children:`今天没有排定的复测。`})]}),r.paused?.length>0&&/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`暂存的任务`}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[r.paused.length,` 项`]})]}),/* @__PURE__ */ (0,l.jsx)(`ul`,{className:`poplar-retest`,children:r.paused.map(e=>/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:e.question}),/* @__PURE__ */ (0,l.jsx)(`small`,{children:e.mode===`retest`?`复测`:`学习`})]}),/* @__PURE__ */ (0,l.jsxs)(`p`,{children:[`继续位置：`,e.checkpoint.next_point]})]},`${e.question}:${e.mode}`))}),/* @__PURE__ */ (0,l.jsx)(`p`,{children:`在对话中说「恢复」并指定题号即可继续。`})]}),/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-progress-section`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`核心题完成`}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[r.completion.passed,` / `,r.completion.core]})]}),/* @__PURE__ */ (0,l.jsx)(`progress`,{className:`poplar-completion`,"aria-label":`核心题完成度`,value:r.completion.passed,max:r.completion.core||1}),/* @__PURE__ */ (0,l.jsxs)(`details`,{className:`poplar-domains`,children:[/* @__PURE__ */ (0,l.jsx)(`summary`,{children:`各领域进度`}),/* @__PURE__ */ (0,l.jsx)(`ul`,{children:r.domains.map(e=>/* @__PURE__ */ (0,l.jsxs)(`li`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{children:e.name}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[e.passed,` / `,e.core]})]},e.id))})]})]})]})}var ye=`.poplar-chat-graph.poplar-panel {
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
`,be=`/* 图谱以画布为主，选择和缩放控件保持紧凑。 */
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
`;const xe={},Se=[],U={begin:`学习`,relearn:`重学`,retest:`复测`,recall:`回顾`};function W(e){if(!Array.isArray(e?.nodes)||!Array.isArray(e.edges)||!Array.isArray(e.failed)||!Array.isArray(e.gaps))return null;let t=e=>e==null||typeof e==`string`;return e.nodes.every(e=>typeof e?.id==`string`&&typeof e.name==`string`&&typeof e.status==`string`&&typeof e.domain==`string`&&t(e.summary))&&e.edges.every(e=>typeof e?.from==`string`&&typeof e.to==`string`&&typeof e.type==`string`&&t(e.note))&&e.failed.every(e=>typeof e==`string`)&&e.gaps.every(e=>typeof e?.node==`string`&&(e.missing==null||Array.isArray(e.missing)))?e:null}function Ce(e){let t=e?.content?.length===1&&e.content[0]?.type===`text`?e.content[0].text:``;if(e?.isError)return{raw:t,reason:`这次工具调用失败，未生成图谱。`};try{let e=JSON.parse(t),n=e?.ok===!0?W(e.data):null;if(n)return{raw:t,graph:n};if(e?.ok===!1&&typeof e.error?.message==`string`)return{raw:t,reason:e.error.message}}catch{}return{raw:t,reason:`此条结果没有可用的图谱快照。`}}function we(e,t){let{question:n,action:r}=e,i=t.map(({id:e,name:t})=>e===t?e:t+`（`+e+`）`);return`请先核对当前学习状态，再按白杨流程`+U[r]+` `+n+`，聚焦图谱节点：`+i.join(`、`)+`。`}function Te({validation:e,selectedNodes:t,inputActions:n,useInput:r}){let i=(0,c.useId)(),[a,o]=(0,c.useState)(null),[s,u]=(0,c.useState)(``),d=r(e=>e),{action:f,candidates:p}=e,m=p.find(e=>e.question===a),h=m?.nodeIds?t.filter(e=>m.nodeIds.includes(e.id)):t,g=m?we(m,h):``;function _(){d.phase!==`plain`||d.draft.trim()||d.attachmentIds.length||d.occurrences.length?u(`请先发送或清空当前输入内容，再切换题目。`):n.insertText(g,n.captureInsertion())?(n.submit(),u(`已向对话发送切换请求。`)):u(`输入框暂时不可用，请稍后重试。`)}return p.length===0?/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:`没有匹配的题目。`}):/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-chat-candidates`,children:[/* @__PURE__ */ (0,l.jsxs)(`fieldset`,{children:[/* @__PURE__ */ (0,l.jsxs)(`legend`,{children:[`选择`,f===`learn`?`学习`:`复习`,`题目`]}),p.map(e=>/* @__PURE__ */ (0,l.jsxs)(`label`,{children:[/* @__PURE__ */ (0,l.jsx)(`input`,{type:`radio`,name:i,checked:a===e.question,onChange:()=>{o(e.question),u(``)}}),/* @__PURE__ */ (0,l.jsxs)(`span`,{children:[e.question,e.title?` · `+e.title:``]}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[U[e.action],e.status&&` · `+e.status]})]},e.question))]}),m&&/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsxs)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,onClick:_,children:[`切换到 `,m.question]}),s&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:s})]})]})}function Ee({blocked:e,unmappedNodeIds:t,selectedNodes:n}){if(e.length===0&&t.length===0)return null;let r=new Map(n.map(({id:e,name:t})=>[e,t]));return/* @__PURE__ */ (0,l.jsxs)(`ul`,{className:`poplar-chat-limits`,children:[e.map(({question:e,reason:t})=>/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[e,` · `,t]},e)),t.map(e=>/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[r.get(e)??e,` · 尚未关联题目`]},e))]})}function De({graph:e,sessionId:t,callId:n,Graph:r,onStart:i,onOpenLive:a,onSelectNode:o,inputActions:s,useInput:u}){let[d,f]=(0,c.useState)(null),[p,m]=(0,c.useState)([]),[h,g]=(0,c.useState)(null),[_,v]=(0,c.useState)(``),y=d??e,b=y.nodes.filter(e=>p.includes(e.id));function x(e){!_&&y.nodes.some(t=>t.id===e)&&(m(t=>t.includes(e)?t.filter(t=>t!==e):[...t,e]),g(null),o?.(e,{sessionId:t,callId:n,graph:y}))}async function S(e){v(`校验题目`),g(null);try{let n=await i({sessionId:t,nodeIds:p,action:e});if(n?.ok!==!0){g({reason:n?.error?.message??`暂时无法校验这组选项。`});return}let r=n.data?.candidates;if(!Array.isArray(r)){g({reason:`未收到可用的题目候选。`});return}let{blocked:a,unmappedNodeIds:o}=n.data;g({action:e,candidates:r,blocked:Array.isArray(a)?a:[],unmappedNodeIds:Array.isArray(o)?o:[]})}catch{g({reason:`暂时无法校验这组选项，请重试。`})}finally{v(``)}}async function C(){if(g(null),d)f(null),m([]);else{v(`读取实时图谱`);try{let r=await a({sessionId:t,callId:n,graph:e}),i=r?.ok===!0?W(r.data?.graph):null;if(!i){g({reason:r?.error?.message??`暂时无法读取实时图谱。`});return}f(i),m([])}catch{g({reason:`暂时无法读取实时图谱，请重试。`})}finally{v(``)}}}let w=!!(i&&t&&y.nodes.length),T=/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[w&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-chat-actions`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{className:`poplar-map-selection`,"aria-live":`polite`,children:p.length===0?`选择节点，开始学习`:`已选 `+p.length+` 个节点`}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-map-action-group`,role:`group`,"aria-label":`选择学习方式`,children:[/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_||p.length===0,onClick:()=>S(`learn`),children:`学习`}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_||p.length===0,onClick:()=>S(`review`),children:`复习`})]})]}),_&&/* @__PURE__ */ (0,l.jsxs)(`p`,{role:`status`,children:[`正在`,_,`…`]}),h?.reason&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:h.reason}),h?.candidates&&/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsx)(Te,{validation:h,selectedNodes:b,inputActions:s,useInput:u}),/* @__PURE__ */ (0,l.jsx)(Ee,{blocked:h.blocked,unmappedNodeIds:h.unmappedNodeIds,selectedNodes:b})]})]});return/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-chat-view`,children:[/* @__PURE__ */ (0,l.jsx)(`small`,{children:d?`最新图谱`:a?`当时快照`:`当前图谱`}),a&&t&&/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:!!_,onClick:C,children:d?`恢复当时快照`:`查看实时图谱`})]}),y.nodes.length===0?/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-chat-notice`,children:`没有可显示的机制节点。`}):/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-chat-canvas`,children:/* @__PURE__ */ (0,l.jsx)(r,{viewer:!0,graph:y,domainNames:xe,primaryNodes:Se,selectedNodeIds:p,onSelectNode:x,footer:T},d?`live`:`snapshot`)}),y.nodes.length===0&&T]})}function Oe(e,t){let n=e.locations.getTurn(t);for(let t=n.length-1;t>=0;t--){let r=e.nodes.get(n[t]);if(r?.kind!==`tool-call`)continue;let i=r.data.root;if(i?.kind===`tool-result`&&i.name===`study_graph_check`&&!i.isError)return i}return null}function ke({block:e,sessionId:t,options:n}){let[r,i]=(0,c.useState)(!1),a=(0,c.useMemo)(()=>r?Ce(e):null,[e,r]);return/* @__PURE__ */ (0,l.jsxs)(`details`,{className:`poplar-panel poplar-chat-graph`,onToggle:e=>i(e.currentTarget.open),children:[/* @__PURE__ */ (0,l.jsx)(`summary`,{children:`白杨 · 知识图谱`}),a?.graph&&/* @__PURE__ */ (0,l.jsx)(De,{graph:a.graph,sessionId:t,callId:e.callId,...n}),a?.reason&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:a.reason}),a?.raw&&/* @__PURE__ */ (0,l.jsxs)(`details`,{className:`poplar-chat-raw`,children:[/* @__PURE__ */ (0,l.jsx)(`summary`,{children:`查看工具结果`}),/* @__PURE__ */ (0,l.jsx)(`pre`,{children:a.raw})]})]})}function Ae({turn:e,sessionId:t,useChat:n,inputActions:r,useInput:i,options:a}){let o=n(t=>Oe(t,e.turn));return o?/* @__PURE__ */ (0,l.jsx)(ke,{block:o,sessionId:t,options:{...a,inputActions:r,useInput:i}},o.callId):null}function je(e,t){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=ye+`
`+be,document.head.append(e),()=>e.remove()},`白杨对话图谱样式`),e.effect(()=>e.slots.inject(`conversation.chat.turnTail`,()=>e.slots.register({name:`conversation.chat.turnTail`,id:`dsh-poplar.graph-card`},e=>/* @__PURE__ */ (0,l.jsx)(Ae,{...e,options:t}))),`白杨对话图谱卡片`)}const G=/* @__PURE__ */ new Set;async function K(e,t,n={}){let r=new URL(`study/api/review${t}`,document.baseURI);r.searchParams.set(`sessionId`,e);for(let[e,t]of Object.entries(n.params??{}))r.searchParams.set(e,t);let i=await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:AbortSignal.timeout(35e3),...n.body?{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(n.body)}:{}}),a=await i.json();if(!i.ok||!a.ok){let e=Error(a.error?.message??`请求失败，请稍后重试。`);throw e.code=a.error?.code,e}return a.data}function Me({sessionId:e,onClose:t}){let[n,r]=(0,c.useState)(null),[i,a]=(0,c.useState)(null),[o,s]=(0,c.useState)(!1),[u,d]=(0,c.useState)(``),[f,p]=(0,c.useState)(``),[m,h]=(0,c.useState)(!1),[g,_]=(0,c.useState)(()=>G.has(e)),[v]=(0,c.useState)(()=>({current:!0}));(0,c.useEffect)(()=>(v.current=!0,()=>{v.current=!1}),[v]);async function y(t=``,n=!1){if(!G.has(e)||n){s(!0),p(``),a(null);try{let i=await K(e,``);v.current&&(n&&(G.delete(e),_(!1)),h(!1),r(i),d(t))}catch(e){v.current&&(r(null),h(e.code===`SRS_RECOVERY_PENDING`),p(`无法读取复习队列：${e.message}`),d(t))}finally{v.current&&s(!1)}}}(0,c.useEffect)(()=>{G.has(e)||y()},[e]);let b=n?.cards?.[0];async function x(){s(!0),p(``);try{await K(e,`/recover`,{body:{}}),v.current&&(G.delete(e),_(!1),await y(`评分记录已核对。`,!0))}catch(e){v.current&&p(`恢复未完成：${e.message}。请核对卡片记录后再操作。`)}finally{v.current&&s(!1)}}async function S(){s(!0),p(``);try{let t=await K(e,`/answer`,{params:{card_id:b.card_id,revision:b.revision}});v.current&&a(t.back)}catch(e){v.current&&p(`无法显示答案：${e.message}，请刷新队列。`)}finally{v.current&&s(!1)}}async function C(t){s(!0),p(``),d(``),G.add(e);try{await K(e,`/grade`,{body:{card_id:b.card_id,revision:b.revision,rating:t}}),G.delete(e),v.current&&await y(`评分已保存。`)}catch(e){v.current&&(_(!0),r(null),a(null),p(`评分结果未确认：${e.message}。请先到 Obsidian 核对卡片记录，确认后再主动刷新。`),s(!1))}}return/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review`,"aria-label":`闪卡复习`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-header`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-heading`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{className:`poplar-review-symbol`,"aria-hidden":`true`,children:`✦`}),/* @__PURE__ */ (0,l.jsx)(`strong`,{children:`闪卡复习`}),n&&/* @__PURE__ */ (0,l.jsxs)(`span`,{className:`poplar-review-count`,children:[`待复习 `,n.cards.length,` 张`]})]}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-header-actions`,children:[/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:()=>y(``,!0),children:g?`已核对，刷新队列`:`刷新`}),t&&/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:t,"aria-label":`关闭闪卡复习`,children:`关闭`})]})]}),g&&!f&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-alert`,role:`alert`,children:`上次评分结果未确认，请先到 Obsidian 核对卡片记录，确认后再主动刷新。`}),u&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-notice`,role:`status`,children:u}),f&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-alert`,role:`alert`,children:f}),m&&/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:x,children:`恢复评分记录`}),o&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-loading`,role:`status`,children:`正在处理…`}),n&&!b&&/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-review-empty`,children:`当前队列没有可复习的卡片。`}),b&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-card`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-face`,children:[/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-label`,children:`回想一下`}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-review-text`,children:b.front})]}),i===null?/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-review-reveal`,children:/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action poplar-action-primary`,disabled:o,onClick:S,children:`显示答案`})}):/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-face poplar-review-answer`,children:[/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-label`,children:`参考答案`}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-review-text`,children:i})]}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-review-rating`,children:[/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-review-label`,children:`回忆得怎么样？`}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-actions poplar-review-ratings`,children:[`Again`,`较难`,`记得`,`简单`].map(e=>/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,disabled:o,onClick:()=>C(e),children:e===`Again`?`重来`:e},e))})]})]})]}),/* @__PURE__ */ (0,l.jsxs)(`details`,{className:`poplar-review-help`,children:[/* @__PURE__ */ (0,l.jsx)(`summary`,{children:`卡片支持说明`}),/* @__PURE__ */ (0,l.jsx)(`p`,{children:`支持单行单向、双向问答卡，以及独立段落中的单个简单高亮填空；其他格式请以复习队列提示为准。`}),n&&/* @__PURE__ */ (0,l.jsxs)(`p`,{children:[n.unavailable?`${n.unavailable} 张暂不可用；`:``,`识别但暂不支持的卡片：`,n.unsupported??0,` 张；未知格式未计入。`]})]})]})}var Ne=`.poplar-verdict { margin: 8px 0; padding: 13px 15px; border: 1px solid light-dark(#e2dfcf, #505748); border-radius: 12px; background: light-dark(#fffdf7, #252e25); color: light-dark(#302f26, #eeeade); font-size: 13px; }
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
`;function Pe(e){if(e.isError||e.content?.length!==1||e.content[0]?.type!==`text`)return null;try{let t=JSON.parse(e.content[0].text);if(t?.ok!==!0||!t.data?.question)return null;let n=t.data.question,r=((e.name===`study_verdict`?n.attempt?.verdicts?.slice(-1):[n.retest?.main,...n.retest?.followups??[]].filter(Boolean))??[]).filter(e=>[`正确`,`部分正确`,`错误`].includes(e?.verdict));return r.length?{question:n.question,records:r,retest:e.name===`study_retest`}:null}catch{return null}}function Fe(e){return e.map(e=>({block:e,result:Pe(e)})).filter(({result:e})=>e)}function Ie({turn:e,useChat:t}){let n=t(e=>e),r=Fe(n.locations.getTurn(e.turn).map(e=>n.nodes.get(e)).filter(e=>e?.kind===`tool-call`).map(e=>e.data.root).filter(e=>e?.kind===`tool-result`&&[`study_verdict`,`study_retest`].includes(e.name)&&!e.isError));return/* @__PURE__ */ (0,l.jsx)(l.Fragment,{children:r.map(({block:e,result:t})=>/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-verdict`,"aria-label":`学习判定`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-verdict-header`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:t.retest?`复测判定`:`学习判定`}),/* @__PURE__ */ (0,l.jsx)(`span`,{children:t.question})]}),t.records.map((e,t)=>/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-verdict-row`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{"data-verdict":e.verdict,children:e.verdict}),/* @__PURE__ */ (0,l.jsxs)(`span`,{children:[e.kind,e.point&&e.point!==`主问`?` · ${e.point}`:``]})]}),e.reason&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:e.reason})]},t))]},e.callId))})}function Le(e){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=Ne,document.head.append(e),()=>e.remove()},`白杨判定样式`),e.effect(()=>e.slots.inject(`conversation.chat.turnTail`,()=>e.slots.register({name:`conversation.chat.turnTail`,id:`dsh-poplar.verdict-card`},Ie)),`白杨判定卡片`)}const Re=[[`unlearned`,`未学`],[`active`,`学习中`],[`pending`,`待复测`],[`passed`,`已通过`],[`relearn`,`需重学`]];function ze({sessionId:e,revision:t,read:n}){let[r,i]=(0,c.useState)(null),[a,o]=(0,c.useState)(``),[s,u]=(0,c.useState)(``),[d,f]=(0,c.useState)(0),[p,m]=(0,c.useState)(!1);(0,c.useEffect)(()=>{if(!e)return;let t=new AbortController;return n(`version`,e,AbortSignal.any([t.signal,AbortSignal.timeout(35e3)])).then(e=>o(e.version)).catch(()=>{}),()=>t.abort()},[e]),(0,c.useEffect)(()=>{if(!e||!t)return;let r=new AbortController;return m(!0),n(`mastery`,e,AbortSignal.any([r.signal,AbortSignal.timeout(35e3)])).then(e=>{r.signal.aborted||(i(e),u(``))}).catch(e=>{r.signal.aborted||u(e.message||`掌握度暂时无法读取。`)}).finally(()=>{r.signal.aborted||m(!1)}),()=>r.abort()},[e,t,d]);let h=(0,c.useMemo)(()=>{let e=/* @__PURE__ */ new Map;for(let t of r?.history??[]){let n=t.question||`未知题目`;e.has(n)||e.set(n,[]),e.get(n).push(t)}return[...e.entries()]},[r]);return/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-mastery`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-mastery-intro`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-mastery-intro-row`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:`学习状态`}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action poplar-mastery-refresh`,disabled:p||!t,onClick:()=>f(e=>e+1),children:p?`正在刷新…`:`刷新`})]}),/* @__PURE__ */ (0,l.jsx)(`span`,{children:`按题库中的核心题统计`})]}),s&&/* @__PURE__ */ (0,l.jsxs)(`p`,{role:`status`,className:`poplar-notice`,children:[s,r?`，当前显示上次读取的数据。`:``]}),!r&&!s&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-notice`,children:`正在读取掌握度…`}),r&&/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[r.domains.length===0&&/* @__PURE__ */ (0,l.jsx)(`p`,{className:`poplar-notice`,children:`题库中还没有可统计的领域。`}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-mastery-domains`,children:r.domains.map(e=>/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-mastery-domain`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:e.name||e.id}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[`核心题 `,e.core,` 道`]})]}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-mastery-bar`,"aria-hidden":`true`,children:Re.map(([t])=>/* @__PURE__ */ (0,l.jsx)(`span`,{"data-state":t,style:{flexGrow:e[t]||0}},t))}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-mastery-counts`,children:Re.map(([t,n])=>/* @__PURE__ */ (0,l.jsxs)(`span`,{children:[/* @__PURE__ */ (0,l.jsx)(`i`,{"data-state":t}),n,` `,e[t]??0]},t))})]},e.id))}),/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-mastery-section`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`需重学`}),r.relearn.length===0?/* @__PURE__ */ (0,l.jsx)(`p`,{children:`目前没有需要重学的题目。`}):r.relearn.map(e=>/* @__PURE__ */ (0,l.jsxs)(`article`,{className:`poplar-mastery-item`,children:[/* @__PURE__ */ (0,l.jsxs)(`strong`,{children:[e.question,` `,e.title]}),/* @__PURE__ */ (0,l.jsx)(`p`,{children:e.attribution?.analysis||`尚未记录归因。`})]},e.question))]}),/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-mastery-section`,children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:`判定记录`}),r.historyError&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:r.historyError}),r.historyTruncated&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:`仅显示最近可读取的判定，较早记录未展示。`}),!r.historyError&&h.length===0&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:`还没有可显示的判定记录。`}),h.map(([e,t])=>/* @__PURE__ */ (0,l.jsxs)(`details`,{className:`poplar-mastery-history`,children:[/* @__PURE__ */ (0,l.jsxs)(`summary`,{children:[e,/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[t.length,` 条`]})]}),/* @__PURE__ */ (0,l.jsx)(`ol`,{children:t.map((e,t)=>/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:e.verdict||`未记录判定`}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[e.day||`日期未知`,` · `,e.mode,e.kind?` · ${e.kind}`:``]})]}),e.point&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:e.point}),e.reason&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:e.reason})]},t))})]},e))]})]}),a&&/* @__PURE__ */ (0,l.jsxs)(`p`,{className:`poplar-mastery-version`,children:[`白杨 Poplar · `,a]})]})}var Be=`.poplar-panel {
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
`,Ve=`.poplar-review {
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
`,He=`/* 学习入口采用温润纸色，不更改宿主输入框样式。 */
.poplar-controls {
  --dock-text: light-dark(#303b2e, #e8eee4);
  --dock-muted: light-dark(#667260, #bbc9b7);
  --dock-border: light-dark(#e5dece, #4c584a);
  --dock-bg: light-dark(#fffdf7, #222c25);
  --dock-soft: light-dark(#f3f0e5, #303b31);
}
.poplar-controls-bar { gap: 6px 14px; }
.poplar-dock-tool { border-radius: 7px; font-weight: 550; color: var(--dock-muted); }
.poplar-dock-tool:hover, .poplar-dock-tool[aria-expanded='true'] { color: var(--dock-text); border-color: var(--dock-border); background: var(--dock-soft); }
.poplar-tool-icon { color: light-dark(#647c4e, #b2c99f); }
.poplar-dock-task-label { border: 1px solid var(--dock-border); background: var(--dock-soft); }
.poplar-dock-task-action { color: light-dark(#526b42, #b8d1a9); }
.poplar-dock-panel-header strong { letter-spacing: .04em; }
.poplar-pause { padding: 12px; border: 1px solid var(--dock-border); border-radius: 9px; background: var(--dock-bg); }
.poplar-pause input { border-color: var(--dock-border); background: light-dark(#fffdf9, #28352b); }
.poplar-controls :where(button, input):focus-visible { outline-color: light-dark(#607a4e, #c5ddb4); }
`,Ue=`.poplar-mastery-intro { display: grid; gap: 4px; padding: 2px 1px 4px; margin-bottom: 12px; }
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
`;function We({type:e}){return/* @__PURE__ */ (0,l.jsx)(`svg`,{className:`poplar-tool-icon`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.7`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:e===`graph`?/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsx)(`circle`,{cx:`6`,cy:`6`,r:`2`}),/* @__PURE__ */ (0,l.jsx)(`circle`,{cx:`18`,cy:`7`,r:`2`}),/* @__PURE__ */ (0,l.jsx)(`circle`,{cx:`12`,cy:`18`,r:`2`}),/* @__PURE__ */ (0,l.jsx)(`path`,{d:`m8 6 8 1M7 8l4 8m6-7-4 7`})]}):/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsx)(`rect`,{x:`5`,y:`4`,width:`14`,height:`16`,rx:`2`}),/* @__PURE__ */ (0,l.jsx)(`path`,{d:`M8 8h8M8 12h8M8 16h5`})]})})}const Ge=`dsh-poplar.progress`,Ke=`dsh-poplar.graph`,qe={已通过:`mastered`,已学:`learned`,待学:`waiting`,需重学:`review`},q={因果:{dash:[],color:`#5c9d74`},对比:{dash:[5,4],color:`#7794bd`},换条件:{dash:[2,5],color:`#b29650`},项目落点:{dash:[8,4,2,4],color:`#a184b7`},同一思想:{dash:[10,4],color:`#729b9d`}};async function J(e,t,n){let r=new URL(`study/api/${e}`,document.baseURI);r.searchParams.set(`sessionId`,t);let i=await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:n}),a=await i.json();if(!i.ok||!a.ok)throw Error(a.error?.message??`读取学习数据失败`);return a.data}function Y(e){let[t,n]=(0,c.useState)({sessionId:e});return(0,c.useEffect)(()=>{if(!e)return;let t=!0,r,i,a;async function o(){i=new AbortController;let s=setTimeout(()=>i.abort(),35e3);try{let r=await J(`rev`,e,i.signal);if(a!==r.rev){let r=await J(`state`,e,i.signal);a=r.rev,t&&n({sessionId:e,data:r})}else t&&n(e=>e.error?{...e,error:void 0}:e)}catch(r){if(t){let t=i.signal.aborted?`等待学习数据超时`:r.message;n(n=>({sessionId:e,data:n.sessionId===e?n.data:void 0,error:t}))}}finally{clearTimeout(s),t&&(r=setTimeout(o,2e3))}}return o(),()=>{t=!1,clearTimeout(r),i?.abort()}},[e]),t.sessionId===e?t:{}}function X({message:e}){return/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-empty`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{className:`poplar-rings`,"aria-hidden":`true`}),/* @__PURE__ */ (0,l.jsx)(`strong`,{children:`先扎根，后成林`}),/* @__PURE__ */ (0,l.jsx)(`p`,{children:e})]})}function Je(e){if(/^[1-5]$/.test(e))return e;if(e===`MySQL`)return`2`;let t=0;for(let n of e)t=(t*31+n.codePointAt(0))%5;return t+1}function Ye(e,t){let n=Math.max(1,Math.floor(t/135)),r=e.nodes.length===1,i=r?112:Math.max(142,Math.ceil(e.nodes.length/n)*104+38),a=Math.min(144,t/n-22),o=e.nodes.map((a,o)=>{let s=Math.floor(o/n),c=Math.min(n,e.nodes.length-s*n);return{...a,x:t*(o%n+.5)/c,y:r?i/2:65+s*104}}),s=new Set(o.map(e=>e.id)),c=e.edges.filter(e=>s.has(e.from)&&s.has(e.to)).map(e=>({...e,source:e.from,target:e.to}));he(o).force(`x`,ge(e=>e.x).strength(.5)).force(`y`,_e(e=>e.y).strength(.7)).force(`spacing`,S(Math.min(55,a/2)).iterations(2)).force(`links`,T(c).id(e=>e.id).distance(126).strength(.13)).stop().tick(150);for(let e of o)e.x=Math.max(a/2+7,Math.min(t-a/2-7,e.x)),e.y=Math.max(30,Math.min(i-30,e.y));return{height:i,nodes:o,edges:c,nodeWidth:a}}function Xe({graph:e,width:t,selected:n}){let r=(0,c.useRef)(null);return(0,c.useEffect)(()=>{let i=r.current.getContext(`2d`);if(!i)return;let a=window.devicePixelRatio||1;r.current.width=t*a,r.current.height=e.height*a,i.scale(a,a);for(let{source:t,target:r,type:a}of e.edges){let e=q[a]??q.因果,o=t.id===n||r.id===n;i.strokeStyle=e.color,i.lineWidth=o?2.5:1.6,i.globalAlpha=n&&!o?.34:.9,i.setLineDash(e.dash);let s=(t.y+r.y)/2;i.beginPath(),i.moveTo(t.x,t.y),i.bezierCurveTo(t.x,s,r.x,s,r.x,r.y),i.stroke()}},[e,t,n]),/* @__PURE__ */ (0,l.jsx)(`canvas`,{ref:r,className:`poplar-branches`,"aria-hidden":`true`})}function Z({children:e,footer:t}){let n=(0,c.useRef)(null),[r,i]=(0,c.useState)(!1),[a,o]=(0,c.useState)(!1),[s,u]=(0,c.useState)(100);(0,c.useEffect)(()=>{let e=()=>i(document.fullscreenElement===n.current);return document.addEventListener(`fullscreenchange`,e),()=>document.removeEventListener(`fullscreenchange`,e)},[]),(0,c.useEffect)(()=>{if(!a)return;let e=e=>{e.key===`Escape`&&o(!1)};return document.addEventListener(`keydown`,e),()=>document.removeEventListener(`keydown`,e)},[a]);let d=r||a;async function f(){if(a)o(!1);else if(r)await document.exitFullscreen();else try{await n.current.requestFullscreen()}catch{o(!0)}}return/* @__PURE__ */ (0,l.jsxs)(`div`,{ref:n,className:`poplar-viewer poplar-panel${a?` poplar-viewer-fallback`:``}`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-viewer-toolbar`,role:`group`,"aria-label":`图谱显示控制`,children:[/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,onClick:f,children:d?`退出全屏`:`全屏展示`}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`缩小`,disabled:s<=60,onClick:()=>u(e=>Math.max(60,e-20)),children:`−`}),/* @__PURE__ */ (0,l.jsxs)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`重置缩放`,onClick:()=>u(100),children:[s,`%`]}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-action`,"aria-label":`放大`,disabled:s>=200,onClick:()=>u(e=>Math.min(200,e+20)),children:`＋`})]}),/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-viewer-scroll`,children:/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-viewer-content`,style:{zoom:`${s}%`},children:e})}),t&&/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-viewer-footer`,children:t})]})}function Q({viewer:e,footer:t,...n}){return e?/* @__PURE__ */ (0,l.jsx)(Z,{footer:t,children:/* @__PURE__ */ (0,l.jsx)(Ze,{...n})}):/* @__PURE__ */ (0,l.jsx)(Ze,{...n})}function Ze({graph:e,domainNames:t,primaryNodes:n,selectedNodeIds:r,onSelectNode:i}){let a=(0,c.useRef)(null),[o,s]=(0,c.useState)(280),[u,d]=(0,c.useState)(()=>n[0]??null);(0,c.useEffect)(()=>{let e=new ResizeObserver(([e])=>s(Math.max(170,Math.floor(e.contentRect.width))));return e.observe(a.current),()=>e.disconnect()},[]);let f=(0,c.useMemo)(()=>Ye(e,o),[e,o]),p=(0,c.useMemo)(()=>new Map(e.nodes.map(e=>[e.id,e.name])),[e]),m=e.nodes.find(e=>e.id===u),h=e.gaps.filter(e=>e.node===u),g=e.edges.filter(e=>e.from===u||e.to===u);return/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-chart`,ref:a,style:{height:f.height},children:[/* @__PURE__ */ (0,l.jsx)(Xe,{graph:f,width:o,selected:u}),f.nodes.map(t=>/* @__PURE__ */ (0,l.jsxs)(`button`,{type:`button`,className:`poplar-node`,"data-state":qe[t.status],"data-domain":Je(t.domain),"data-primary":n.includes(t.id)||void 0,"aria-pressed":r?r.includes(t.id):t.id===u,title:`${t.name} · ${t.status}`,onClick:()=>{d(t.id===u?null:t.id),i?.(t.id)},style:{left:t.x,top:t.y,width:f.nodeWidth},children:[/* @__PURE__ */ (0,l.jsx)(`span`,{children:t.name}),/* @__PURE__ */ (0,l.jsxs)(`small`,{children:[t.status,e.failed.includes(t.id)?` · 待补全`:``]})]},t.id))]}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-legend`,"aria-label":`图谱统计`,children:[e.nodes.length,` 个机制 `,/* @__PURE__ */ (0,l.jsx)(`span`,{"aria-hidden":`true`,children:`·`}),` `,e.edges.length,` 条关系`,Object.entries(q).filter(([t])=>e.edges.some(e=>e.type===t)).map(([e,t])=>/* @__PURE__ */ (0,l.jsxs)(`span`,{className:`poplar-key`,children:[/* @__PURE__ */ (0,l.jsx)(`i`,{style:{background:t.color}}),e]},e))]}),m&&/* @__PURE__ */ (0,l.jsxs)(`article`,{className:`poplar-detail`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:m.name}),/* @__PURE__ */ (0,l.jsx)(`small`,{children:t[m.domain]??m.domain})]}),m.summary&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:m.summary}),h.length>0&&/* @__PURE__ */ (0,l.jsx)(`ul`,{className:`poplar-gaps`,children:h.map((e,t)=>/* @__PURE__ */ (0,l.jsx)(`li`,{children:e.missing?.join(`、`)},t))}),g.length>0&&/* @__PURE__ */ (0,l.jsx)(`ul`,{className:`poplar-relations`,children:g.map((e,t)=>{let n=e.from===m.id,r=n?e.to:e.from;return/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[/* @__PURE__ */ (0,l.jsxs)(`span`,{children:[n?`→`:`←`,` `,e.type]}),/* @__PURE__ */ (0,l.jsx)(`button`,{className:`poplar-link`,type:`button`,onClick:()=>d(r),children:p.get(r)??r}),e.note&&/* @__PURE__ */ (0,l.jsx)(`p`,{children:e.note})]},t)})})]})]})}function Qe({map:e,summary:t}){let n=new Map(Object.values(e.sections).flatMap(e=>e.nodes.map(e=>[e.id,e.name])));return Object.keys(e.sections).length===0&&e.domains.length===0?/* @__PURE__ */ (0,l.jsx)(X,{message:`学科地图还没有初始化。`}):/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-curriculum`,children:t.domains.map(t=>/* @__PURE__ */ (0,l.jsxs)(`section`,{children:[/* @__PURE__ */ (0,l.jsx)(`h3`,{children:t.name}),t.sections.map(t=>{let r=e.sections[t.id]?.dependencies??[],i=/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[t.name,/* @__PURE__ */ (0,l.jsx)(`small`,{children:t.status})]});return r.length>0?/* @__PURE__ */ (0,l.jsxs)(`details`,{children:[/* @__PURE__ */ (0,l.jsx)(`summary`,{children:i}),/* @__PURE__ */ (0,l.jsx)(`ul`,{children:r.map(e=>/* @__PURE__ */ (0,l.jsxs)(`li`,{children:[n.get(e.prerequisite)??e.prerequisite,` → `,n.get(e.node)??e.node]},`${e.prerequisite}:${e.node}`))})]},t.id):/* @__PURE__ */ (0,l.jsx)(`div`,{className:`poplar-row poplar-map-section`,children:i},t.id)})]},t.id))})}function $({title:e,sessionId:t,view:n,headerAction:r,children:i}){let{data:a,error:o}=n;return/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-panel`,"aria-label":`白杨${e}`,children:[/* @__PURE__ */ (0,l.jsxs)(`header`,{className:`poplar-header`,children:[/* @__PURE__ */ (0,l.jsx)(`span`,{className:`poplar-rings`,"aria-hidden":`true`}),/* @__PURE__ */ (0,l.jsxs)(`h2`,{children:[`白杨 · `,e]}),r]}),o&&/* @__PURE__ */ (0,l.jsxs)(`p`,{className:`poplar-notice`,role:`status`,children:[o,a?`，当前显示上次读取的数据。`:``]}),!t&&/* @__PURE__ */ (0,l.jsx)(X,{message:`请从学习库会话打开${e}。`}),t&&!a&&!o&&/* @__PURE__ */ (0,l.jsxs)(`p`,{className:`poplar-notice`,role:`status`,children:[`正在读取`,e,`…`]}),a&&i]})}function $e({sessionId:e,useTabInfo:t,hideTab:n}){let{tab:r}=t(),i=Y(e);return/* @__PURE__ */ (0,l.jsx)($,{title:`进度`,sessionId:e,view:i,children:i.data&&/* @__PURE__ */ (0,l.jsx)(ve,{data:i.data,openGraph:e=>r.actions.openTab(Ke,{params:{poplarQuestion:e}}),returnToChat:()=>n(r.id)})})}function et({sessionId:e}){let t=Y(e);return/* @__PURE__ */ (0,l.jsx)($,{title:`掌握度`,sessionId:e,view:t,children:t.data&&/* @__PURE__ */ (0,l.jsx)(ze,{sessionId:e,revision:t.data.rev,read:J},e)})}function tt({data:e,question:t}){let[n,r]=(0,c.useState)(`knowledge`),[i,a]=(0,c.useState)(!1),o=(0,c.useMemo)(()=>H(e.graph,t),[e.graph,t]),s=(0,c.useMemo)(()=>{if(i||o.length===0)return e.graph;let t=new Set(o);for(let{from:n,to:r}of e.graph.edges)o.includes(n)&&t.add(r),o.includes(r)&&t.add(n);return{...e.graph,nodes:e.graph.nodes.filter(e=>t.has(e.id)),edges:e.graph.edges.filter(e=>t.has(e.from)&&t.has(e.to))}},[e.graph,o,i]),u=Object.fromEntries(e.mapSummary.domains.map(e=>[e.id,e.name]));return/* @__PURE__ */ (0,l.jsxs)(Z,{children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-switch`,role:`group`,"aria-label":`图谱层`,children:[/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,"aria-pressed":n===`knowledge`,onClick:()=>r(`knowledge`),children:`知识图谱`}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,"aria-pressed":n===`curriculum`,onClick:()=>r(`curriculum`),children:`学科地图`})]}),n===`knowledge`&&o.length>0&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-topic poplar-row`,children:[/* @__PURE__ */ (0,l.jsx)(`small`,{children:i?`全部机制`:`与 ${t} 相关`}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-text-action`,onClick:()=>a(!i),children:i?`当前题相关`:`查看全图`})]}),n===`knowledge`&&(s.nodes.length>0?/* @__PURE__ */ (0,l.jsx)(Q,{graph:s,domainNames:u,primaryNodes:i?[]:o},String(i)):/* @__PURE__ */ (0,l.jsx)(X,{message:`记录机制节点后，知识图谱会在这里显示。`})),n===`curriculum`&&/* @__PURE__ */ (0,l.jsx)(Qe,{map:e.map,summary:e.mapSummary})]})}function nt({sessionId:e,useTabInfo:t}){let{tab:n}=t(),r=Y(e),i=n.navigation?.params?.poplarQuestion??(r.data&&V(r.data.progress)?.question),a=/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-text-action poplar-back`,onClick:()=>n.actions.openTab(Ge),children:`返回学习进度`});return/* @__PURE__ */ (0,l.jsx)($,{title:`图谱`,sessionId:e,view:r,headerAction:r.data&&a,children:r.data&&/* @__PURE__ */ (0,l.jsx)(tt,{data:r.data,question:i},`${i}:${n.navigation?.revision??0}`)})}async function rt({sessionId:e,nodeIds:t,action:n}){let r=new URL(`study/api/selection`,document.baseURI);r.searchParams.set(`sessionId`,e),r.searchParams.set(`action`,n);for(let e of t)r.searchParams.append(`node`,e);return(await fetch(r,{credentials:`same-origin`,cache:`no-store`,signal:AbortSignal.timeout(35e3)})).json()}function it({sessionId:e,inputActions:t,useInput:n}){let{data:r,error:i}=Y(e),[a,o]=(0,c.useState)(!1),[s,u]=(0,c.useState)(!1),[d,f]=(0,c.useState)(!1),[p,m]=(0,c.useState)(``),[h,g]=(0,c.useState)(!1),[_,v]=(0,c.useState)(``),[y,b]=(0,c.useState)(null);if((0,c.useEffect)(()=>{b(null),o(!1),u(!1),f(!1),m(``),v(``)},[e]),(0,c.useEffect)(()=>{y&&r?.rev===y.rev&&b(null)},[r?.rev,y]),!e||!r&&!i)return null;let x=y?.progress??r?.progress,S=x?.active[0]?{question:x.active[0].question,mode:`learn`}:x?.queue.find(e=>e.kind===`进行中`)?{question:x.queue.find(e=>e.kind===`进行中`).question,mode:`retest`}:null,C=y?.graph??r?.graph;async function w(t,n,r){g(!0),v(``);try{let i=new URL(`study/api/checkpoint`,document.baseURI);i.searchParams.set(`sessionId`,e);let a=await(await fetch(i,{method:`POST`,credentials:`same-origin`,signal:AbortSignal.timeout(35e3),headers:{"Content-Type":`application/json`},body:JSON.stringify({action:t,question_id:n.question,mode:n.mode,next_point:r})})).json();v(a.ok?t===`pause`?`已暂存，可以选择其他题目。`:`已恢复，请按保存的位置继续。`:a.error?.message??`操作未完成。`),a.ok&&(f(!1),m(``))}catch{v(`操作结果暂未确认，正在重新读取学习状态。`)}finally{try{b(await J(`state`,e,AbortSignal.timeout(35e3)))}catch{v(`暂时无法读取学习状态，请稍后检查。`)}g(!1)}}return/* @__PURE__ */ (0,l.jsxs)(`section`,{className:`poplar-controls`,"aria-label":`白杨学习操作`,children:[S&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-task-progress`,children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:S.question}),S.mode===`learn`?`学习中`:`复测中`,S.mode===`learn`&&/* @__PURE__ */ (0,l.jsxs)(`span`,{children:[` · `,x.active[0].latestVerdict?`最近判定：${x.active[0].latestVerdict.verdict}`:`待判定`]})]}),s&&/* @__PURE__ */ (0,l.jsx)(Me,{sessionId:e,onClose:()=>u(!1)},e),a&&C&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-panel poplar-controls-graph`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-dock-panel-header`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{children:[/* @__PURE__ */ (0,l.jsx)(`strong`,{children:`知识图谱`}),/* @__PURE__ */ (0,l.jsx)(`span`,{children:`选择知识节点，继续学习或复习`})]}),/* @__PURE__ */ (0,l.jsx)(`button`,{type:`button`,className:`poplar-dock-close`,"aria-label":`关闭图谱`,onClick:()=>o(!1),children:`×`})]}),/* @__PURE__ */ (0,l.jsx)(De,{graph:C,sessionId:e,Graph:Q,onStart:rt,inputActions:t,useInput:n})]}),d&&S&&/* @__PURE__ */ (0,l.jsxs)(`form`,{className:`poplar-pause`,onSubmit:e=>{e.preventDefault(),w(`pause`,S,p.trim())},children:[/* @__PURE__ */ (0,l.jsxs)(`label`,{children:[`下次从哪里继续？`,/* @__PURE__ */ (0,l.jsx)(`input`,{value:p,onChange:e=>m(e.target.value),maxLength:300,required:!0})]}),/* @__PURE__ */ (0,l.jsx)(`button`,{className:`poplar-action poplar-action-primary`,type:`submit`,disabled:h||!p.trim(),children:`确认暂存`})]}),_&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:_}),i&&/* @__PURE__ */ (0,l.jsx)(`p`,{role:`status`,children:i}),/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-controls-bar`,children:[/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-dock-tools`,"aria-label":`学习工具`,children:[/* @__PURE__ */ (0,l.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":a,onClick:()=>{o(!a),u(!1),f(!1)},children:[/* @__PURE__ */ (0,l.jsx)(We,{type:`graph`}),a?`收起图谱`:`打开图谱`]}),/* @__PURE__ */ (0,l.jsxs)(`button`,{className:`poplar-dock-tool`,type:`button`,"aria-expanded":s,onClick:()=>{u(!s),o(!1),f(!1)},children:[/* @__PURE__ */ (0,l.jsx)(We,{type:`review`}),s?`收起闪卡`:`复习闪卡`]})]}),(S||x?.paused.length>0)&&/* @__PURE__ */ (0,l.jsxs)(`div`,{className:`poplar-dock-task`,children:[S&&/* @__PURE__ */ (0,l.jsxs)(l.Fragment,{children:[/* @__PURE__ */ (0,l.jsxs)(`span`,{className:`poplar-dock-task-label`,children:[S.mode===`learn`?`学习中`:`复测中`,` `,/* @__PURE__ */ (0,l.jsx)(`strong`,{children:S.question})]}),/* @__PURE__ */ (0,l.jsxs)(`button`,{className:`poplar-dock-task-action`,type:`button`,disabled:h,"aria-expanded":d,onClick:()=>{f(!d),o(!1),u(!1)},children:[`暂存 `,S.question]})]}),x?.paused.map(e=>/* @__PURE__ */ (0,l.jsxs)(`button`,{className:`poplar-dock-task-action`,type:`button`,disabled:h,onClick:()=>w(`resume`,e),children:[`恢复 `,e.question]},`${e.question}:${e.mode}`))]})]})]})}const at=[`slots`,`sidebarRightTabs`,`sidebarRight`];exports.apply=function(e){e.effect(()=>{let e=document.createElement(`style`);return e.textContent=`${Be}\n${He}\n${Ve}\n${Ue}`,document.head.append(e),()=>e.remove()},`白杨图谱样式`),je(e,{Graph:Q,onOpenLive:async({sessionId:e})=>{try{return{ok:!0,data:await J(`state`,e,AbortSignal.timeout(35e3))}}catch(e){return{ok:!1,error:{message:e.message}}}},onStart:rt}),Le(e),e.effect(()=>e.slots.inject(`conversation.input.dock`,()=>e.slots.register({name:`conversation.input.dock`,id:`dsh-poplar.controls`,order:25},it)),`白杨学习操作`);let t=[{id:Ge,order:29,title:`进度`,render:t=>/* @__PURE__ */ (0,l.jsx)($e,{...t,hideTab:t=>e.sidebarRight.hide(t)})},{id:Ke,order:30,title:`图谱`,render:nt},{id:`dsh-poplar.mastery`,order:31,title:`掌握度`,render:et}];for(let{id:n,order:r,title:i,render:a}of t)e.effect(()=>e.sidebarRightTabs.register({id:n,kind:n,title:()=>i,guide:[{id:n,order:r,title:()=>i}]}),`白杨${i}入口`),e.effect(()=>e.slots.inject(`sidebar.right.pane.tab`,()=>e.slots.register({name:`sidebar.right.pane.tab`,key:n},a)),`白杨${i}面板`)},exports.inject=at;
    return module.exports
  },
})
