export function monitorPanel(host, standalone = false, refresh, getContext, preferences) {
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>
  :host{color-scheme:inherit;font:14px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;color:light-dark(#202124,#f4f4f7)}
  :host-context(html[data-theme="light"]){color-scheme:light}
  :host-context(html[data-theme="dark"]){color-scheme:dark}
  *{box-sizing:border-box}main{padding:12px;background:light-dark(#fff,#09090b);border:1px solid light-dark(#dedee4,#303037);border-radius:17px;
    width:min(676px,96vw);max-height:${standalone ? "none" : "88vh"};overflow:auto;scrollbar-width:thin;-webkit-app-region:no-drag}
  section,header,nav{background:light-dark(#f5f5f7,#16161a);border-radius:13px;padding:14px;margin-bottom:10px}
  header,nav,.row,.grid{display:flex;align-items:center;gap:8px;justify-content:space-between}
  header,nav{padding:6px}nav{border-radius:24px}nav button{flex:1}
  button,select{font:inherit;background:light-dark(#e9eaef,#202026);color:light-dark(#363941,#c9c9d3);border:none;padding:6px 10px;border-radius:16px;cursor:pointer}
  nav button{background:transparent}button:hover,.active{background:light-dark(#e0ecff,#22304b);color:light-dark(#175dbb,#619eff)}
  .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
  .grid section{padding:12px}strong{font-size:24px;display:block;font-variant-numeric:tabular-nums}
  b{font-size:15px}small,label{color:light-dark(#575b66,#aaaab7);font-size:13px}.row{margin:6px 0;flex-wrap:wrap}
  .bar{display:flex;background:light-dark(#dddfe5,#29292f);height:7px;border-radius:5px;overflow:hidden;margin:8px 0 14px}
  .green{color:light-dark(#087448,#28c580)}.blue{color:light-dark(#175dbb,#579aff)}.orange{color:light-dark(#a74c00,#ff9c22)}
  svg{width:100%;height:142px;background:repeating-linear-gradient(light-dark(#e0e2e8,#25252c) 0 1px,transparent 1px 35px)}
  table{color:inherit;width:100%;font-size:13px;text-align:right;border-collapse:collapse}td,th{padding:7px 3px;border-bottom:1px solid light-dark(#dddfe5,#29292f)}
  select{max-width:72%}input{width:86px;background:light-dark(#e0e2e8,#25252c);color:light-dark(#202124,#f4f4f7);border:0;padding:6px}
  main{overflow-wrap:anywhere}.top{position:sticky;top:0;z-index:2;background:inherit;padding-bottom:10px}
  .top header{margin-bottom:7px;flex-wrap:nowrap}
  .top nav{margin:0}
  header span{white-space:nowrap}
  main{container-type:inline-size}
  main.embedded{border:1px solid light-dark(#dedfe4,#383840);border-radius:21px;overscroll-behavior:contain;max-height:min(88vh,var(--available-height,88vh))}
  section{border-radius:16px}
  .grid section{margin:0}
  .grid{margin-bottom:10px}
  .grid strong,.summary strong{letter-spacing:-.035em}
  .grid .unset,.summary .unset{font-size:1em;font-weight:500;color:var(--sub);letter-spacing:normal}
  .grid .unset{display:flex;align-items:center;min-height:2.625em}
  .top nav button{min-width:0;font-size:min(1em,2.38cqw)}
  .top nav button:nth-child(3){flex-grow:1.25}
  .top nav button.active{border-radius:19px}
  .count{font-size:.85em;font-variant-numeric:tabular-nums}
  .switches button.active{box-shadow:0 1px 3px #0001}
  .grid strong,.summary strong{font-size:min(1.75em,4cqw)}
  .top header span{font-size:.9em}
  .top header button[title]{font-size:17px;line-height:1.2}
  .grid section{display:flex;flex-direction:column;justify-content:space-between}
  .scan{display:flex;align-items:center;gap:10px;margin:0 5px 10px;color:var(--sub);font-size:13px}
  .scan:empty{display:none}
  .scan progress{flex:1;min-width:36px;height:6px;accent-color:var(--accent)}
  .scroll{overflow:auto;border-radius:11px;scrollbar-width:thin;margin:10px 0}
  th{background:light-dark(#e9eaef,#202026)}
  input:not([type=checkbox]),.config select{border:1px solid light-dark(#dedfe5,#393940);background:light-dark(#fff,#202026);padding:6px 9px}
  input:focus-visible{outline:2px solid var(--accent)}
  .grid,.summary{min-width:0}
  .search{display:flex;align-items:center;gap:5px;flex:1;min-width:min(100%,210px)}
  .search input{flex:1;min-width:0}
  .search button{white-space:nowrap}
  .months{overflow-x:auto;scrollbar-width:thin}
  section .months div{min-width:42px}
  .months div span{display:block;overflow:hidden;text-overflow:ellipsis}
  header select{flex:1;min-width:0}nav button{white-space:nowrap;padding:7px 3px}
  .legend{display:grid;grid-template-columns:1fr 1fr;column-gap:20px}
  .legend span{display:flex;align-items:center;gap:6px;color:light-dark(#525660,#bbbcc6)}
  .legend b{margin-left:auto;color:light-dark(#202124,#f4f4f7);font-variant-numeric:tabular-nums}
  .dot{display:inline-block;width:8px;height:8px;border-radius:2px}
  .group{border-top:1px solid light-dark(#dadce2,#303038);padding:10px 0}
  input[type=date]{width:135px}input[type=search]{width:200px}
  button:focus-visible,select:focus-visible{outline:2px solid light-dark(#175dbb,#579aff)}
  @media(max-width:510px){nav button{font-size:11px}.grid{grid-template-columns:1fr 1fr}.legend{grid-template-columns:1fr}main{padding:5px}section{padding:9px}header span{font-size:11px}}
  main{--accent:light-dark(color-mix(in srgb,var(--highlight) 65%,black),var(--highlight));--sub:light-dark(#606371,#a5a6b0);--soft:color-mix(in srgb,var(--accent) 17%,light-dark(#f5f5f7,#16161a));background:light-dark(#fff,#050507);border:0;padding:10px;overflow:visible;width:min(var(--width,676px),97vw);font-variant-numeric:tabular-nums}
  main.embedded{overflow:auto}header,nav,section{background:light-dark(#f5f5f7,#141418)}header{border-radius:11px;top:0}header select{border-radius:8px}header span{background:light-dark(#d9f4e7,#10291f);padding:4px 8px;border-radius:8px;font-weight:600}nav{gap:2px;padding:4px}
  nav button{display:flex;align-items:center;justify-content:center;gap:6px}nav svg{width:17px;height:17px;background:none}
  button:hover,button.active{color:var(--accent);background:var(--soft)}button.active{font-weight:600}
  label,small{color:var(--sub)}button,input,select{border-radius:8px;font:inherit}nav button{border-radius:22px}
  .switches{display:inline-flex;flex-wrap:wrap;background:light-dark(#e7e8ed,#202025);border-radius:9px;padding:3px;gap:1px;max-width:100%}
  .switches button,th button{padding:3px 8px;background:transparent;font-size:.94em;border-radius:7px}
  .switches button.active,.switches button:hover{background:light-dark(#fff,#303039);color:var(--accent)}
  .row{margin:0 0 9px}.row:last-child,.bar:last-child{margin-bottom:0}
  .summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:19px 10px;margin:16px 0 13px}
  .summary strong{display:inline}.summary small{margin-left:5px}.summary label{display:block;color:light-dark(#363941,#dddde6)}
  .blue{color:var(--accent)}.badge{padding:2px 6px;border-radius:7px;background:light-dark(#d9f4e7,#0e291d);color:light-dark(#087448,#24c580);font-size:.95em;font-weight:600}
  .trend{position:relative;margin:14px 0 9px}.trend svg{height:194px;display:block;background:none}.trend output{position:absolute;right:0;top:0;background:light-dark(#e4edfc,#192337);padding:3px 8px;border-radius:8px;pointer-events:none;font-weight:600;font-size:.9em}
  .axis{display:flex;justify-content:space-between;color:light-dark(#626676,#9696a1);font-size:.88em}
  .trend{margin:0 4px 7px 48px}
  .trend .scale{position:absolute;right:calc(100% + 9px);white-space:nowrap;transform:translateY(-50%);color:var(--sub);font-size:11px}
  .trend + .axis{margin-left:48px}
  .trend output{background:var(--soft);color:var(--accent);white-space:nowrap}
  .trend svg{overflow:visible}
  .rank{margin-top:13px}.rank .row{gap:9px;margin:0}.rank .bar{height:6px;margin:7px 0}.rank b:first-child{flex:1;min-width:90px}
  .legendInline{display:flex;flex-wrap:wrap;gap:5px 12px;font-size:.94em;color:light-dark(#525660,#b8b8c2)}.legendInline strong{display:inline;font-size:1em;color:inherit}.legendInline span:last-child{margin-left:auto}
  .radar{display:grid;grid-template-columns:minmax(88px,30%) 1fr 44px;gap:8px;align-items:center;margin-top:10px}
  .hours,.heat{display:grid;grid-template-columns:repeat(24,1fr);gap:3px}.hours i{height:18px;border-radius:3px}
  .months{display:flex;height:136px;align-items:end;gap:4px}.months div{flex:1;text-align:center;min-width:0;font-size:12px;color:light-dark(#565965,#bbbbc5)}.months i{display:block;background:var(--accent);border-radius:4px;margin:5px auto;width:65%}
  .months div{white-space:nowrap}.months div:last-child{text-align:right}.months div:first-child{text-align:left}
  .heat{grid-template-columns:repeat(26,1fr);margin-top:10px}.heat i{aspect-ratio:1;border-radius:3px;background:var(--accent)}
  .config{padding:10px 0;border-bottom:1px solid light-dark(#dddfe5,#24242b);display:flex;align-items:center;justify-content:space-between;gap:8px;color:inherit;flex-wrap:wrap}.config:last-child{border:0}.config input[type=checkbox]{width:17px;height:17px;accent-color:var(--accent)}.config button{padding:4px 9px}
  .config input[type=number]{width:95px}.config small{display:block}.controls{margin-bottom:10px}.controls button{flex:auto}.controls .switches{width:100%}
  .quiet{font-size:.85em;color:light-dark(#606371,#9999a5)}.empty{padding:24px;text-align:center;color:light-dark(#606371,#aaaab4)}
  table{white-space:nowrap}th button{font-size:1em;padding:4px;color:var(--sub)}td{padding:10px 6px}tbody tr:hover{background:light-dark(#e8eaf1,#212129)}td:first-child,th:first-child{text-align:left}button:disabled{opacity:.45;cursor:default}
  .grid section{padding:15px 12px}.grid strong{margin-top:5px}
  @media(max-width:540px){main{padding:6px}.summary{grid-template-columns:1fr 1fr}.switches button{padding:4px 6px}.radar{grid-template-columns:72px 1fr 34px;gap:5px}.hours{gap:1px}nav svg{display:none}.months div{font-size:10px}.trend svg{height:140px}header select{max-width:58%}.grid section{padding:10px}}
  @container (max-width:560px){
    .top nav svg{display:none}
    .top nav button:nth-child(3){flex-grow:1.5}
    .top nav button{gap:3px}
    .top nav button{font-size:clamp(11px,2.8cqw,14px);padding-inline:1px}
    .grid,.summary{grid-template-columns:repeat(2,minmax(0,1fr))}
    .grid strong,.summary strong{font-size:min(1.7em,5.3cqw)}
    .legend{grid-template-columns:1fr}
    .top header{gap:4px;font-size:min(1em,3.5cqw)}
    .top header select{max-width:none}
    .hours{gap:1px}
    .controls .switches{display:grid;grid-template-columns:repeat(3,1fr)}
  }
  header{border-radius:17px}
  .top header .taskRange{white-space:nowrap;font-size:.9em;padding:6px 9px;border-radius:10px;color:var(--accent);background:var(--soft)}
  header select{border-radius:12px;text-overflow:ellipsis}
  header select:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
  @supports (appearance:base-select) {
    select,select::picker(select){appearance:base-select}
    header select button{display:flex;min-width:0;padding:0;background:none;color:inherit}
    selectedcontent{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    select::picker(select){
      width:anchor-size(width);max-height:min(52vh,420px);overflow:auto;scrollbar-width:thin;
      margin-block:5px;padding:5px;border-radius:15px;border:1px solid light-dark(#dddfe5,#36363d);
      background:light-dark(#fff,#202026);color:inherit;box-shadow:0 8px 24px #0002;
    }
    option{padding:7px 10px;border-radius:10px;white-space:normal;overflow-wrap:anywhere}
    option:hover,option:focus-visible{background:light-dark(#f1f2f6,#303039);outline:none}
    option:checked{background:var(--soft);color:var(--accent);font-weight:600}
    select::picker-icon{color:var(--sub)}
  }
  </style><main><div class="top"><header><select aria-label="选择会话"></select><button class="taskRange" data-task-range></button><span class="green"></span><button title="刷新">↻</button></header>
  <nav></nav></div><div class="scan" role="status"></div><article></article></main>`;
  const select = shadow.querySelector("select");
  const selectedLabel = document.createElement("button");
  selectedLabel.append(document.createElement("selectedcontent"));
  const article = shadow.querySelector("article");
  const navigation = shadow.querySelector("nav");
  let data = { sessions: [] };
  const scan = shadow.querySelector(".scan");
  let tab = 0;
  let renderedStats;
  let days = 0;
  let rank = "model";
  let selection = "";
  let prices = [0, 0, 0];
  let quota;
  let detailPage = 0;
  let search = "";
  let sort = "total";
  let range = [];
  let context;
  let contextKey;
  let frozen = false;
  let more = false;
  let optionLabels = [];
  let recentOnly = true;
  const taskRange = shadow.querySelector("[data-task-range]");
  let loadingArchive = false;
  let loadingCompressed = false;
  let settingsTab = "general";
  let detailMode = "steps";
  let detailFilter = "all";
  let detailSort = "time";
  let descending = true;
  let sessionSearch = "";
  let notice = "";
  const fieldLabels = {time:"时间",model:"模型",fresh:"新输入",cached:"缓存",reasoning:"思考",other:"输出",total:"总量",speed:"正文 t/s",turnLatency:"轮首字",turnDuration:"轮耗时",fee:"估费"};
  const moduleNames = {cards:"核心指标",context:"上下文窗口",quota:"可用额度",activity:"任务动态",
    overview:"周期与用量",trend:"用量趋势",ranking:"排行",radar:"拥堵雷达",sources:"客户端来源",months:"月度统计",heat:"日历热力图"};
  const defaults = {
    appearance:"auto",accent:"#438aff",font:14,width:676,units:"short",rate:0,prices:[0,0,0],slow:5,warning:85,
    live:["cards","context","quota","activity"],stats:["overview","trend","ranking","radar","sources","months","heat"],
    fields:["time","model","fresh","cached","reasoning","other","total","fee"],hidden:[],interval:2500
  };
  function normalize(input) {
    const result = structuredClone(defaults);
    if (!input || typeof input !== "object") return result;
    for (const [key,min,max] of [["font",12,18],["width",440,1080],["slow",0.1,120],["warning",1,100],["rate",0,10000],["interval",1000,60000]]) {
      if (Number.isFinite(input[key]) && input[key]>=min && input[key]<=max) result[key] = input[key];
    }
    if (["auto", "light", "dark"].includes(input.appearance)) result.appearance = input.appearance;
    if (/^#[0-9a-f]{6}$/i.test(String(input.accent))) result.accent = String(input.accent);
    if (["short","exact","cn"].includes(input.units)) result.units = input.units;
    if (Array.isArray(input.prices) && input.prices.length===3 && input.prices.every(price=>Number.isFinite(price)&&price>=0)) result.prices = [...input.prices];
    for (const key of ["live","stats","hidden","fields"]) {
      if (!Array.isArray(input[key])) continue;
      const valid = key==="fields" ? Object.keys(fieldLabels) : key==="hidden" ? Object.keys(moduleNames) : defaults[key];
      const list = [...new Set(input[key].filter(item=>valid.includes(item)))];
      if (key==="fields" && list.length<2) continue;
      result[key] = key==="live" || key==="stats" ? [...new Set([...list,...valid])] : list;
    }
    return result;
  }
  let prefs = normalize(preferences?.initial);
  const main = shadow.querySelector("main");
  main.classList.toggle("embedded",!standalone);
  const switches = (action,values,current) => `<span class="switches">${values.map(([key,label])=>`<button data-${action}="${key}" aria-pressed="${current===key}" class="${current===key?"active":""}">${label}</button>`).join("")}</span>`;
  function arrange(group, blocks) {
    return prefs[group].filter(key=>!prefs.hidden.includes(key)).map(key=>blocks[key]).join("") || '<section>请在控制中心的结构页启用模块。</section>';
  }
  let codexTheme;
  function applyAppearance() {
    const mode = prefs.appearance === "auto" ? codexTheme : prefs.appearance;
    if (standalone) document.documentElement.style.colorScheme = mode || "light dark";
    else host.style.colorScheme = mode || "";
  }
  function configure() {
    applyAppearance();
    main.style.setProperty("--highlight",prefs.accent);
    main.style.setProperty("--width",prefs.width+"px");
    main.style.fontSize = prefs.font+"px";
    prices = prefs.prices;
    preferences?.setDelay?.(prefs.interval);
  }
  configure();
  const fee = row => ((row.input-row.cached)*prices[0]+row.cached*prices[1]+row.output*prices[2])/1e6;
  function average(rows) {
    let tokens=0, duration=0;
    for (const row of rows) {
      if (!row.message) continue;
      tokens+=row.message.tokens;
      duration+=row.message.duration;
    }
    return duration ? tokens*1000/duration : null;
  }
  const dateKey = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  const dayLabel = time => new Date(time).toLocaleDateString("zh-CN",{month:"long",day:"numeric"});
  function download(name,content,type) {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([content],{type}));
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  const title = entry => entry.title || "未命名任务 · " + entry.id.slice(-8);
  const number = value => Number.isFinite(value) ? value.toLocaleString() : "—";
  const seconds = value => Number.isFinite(value) ? (value / 1000).toFixed(2) + "s" : "—";
  const escape = value => String(value ?? "—").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const format = value => {
    if (!Number.isFinite(value)) return "—";
    if (prefs.units==="exact") return number(value);
    const units = prefs.units==="cn"?[[1e8,"亿"],[1e4,"万"]]:[[1e9,"B"],[1e6,"M"],[1000,"k"]];
    for (const [base,unit] of units) if(value>=base) return (value/base).toFixed(base===1000?1:2)+unit;
    return String(value);
  };
  const percent = (part, total) => total ? (100 * part / total).toFixed(1) + "%" : "—";
  const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);
  const cost = row => prices.some(Boolean) ? "$" + (((row.input - row.cached) * prices[0] + row.cached * prices[1] + row.output * prices[2]) / 1e6).toFixed(3) : "—";
  const colors = ["#ff7420", "#367cf2", "#26bc71", "#13acb7", "#ad74ed", "#f46b98"];
  const bar = (parts, total) => '<div class="bar">' + parts.map((part, index) =>
    `<i style="width:${Math.max(0, Math.min(100, 100 * part / total || 0))}%;background:${colors[index%colors.length]}"></i>`).join("") + "</div>";
  function tree() {
    const byId = new Map(data.sessions.map(entry => [entry.id,entry]));
    const families = new Map();
    for (const entry of data.sessions) {
      let root = entry;
      const seen = new Set();
      while (root.parent && byId.has(root.parent) && !seen.has(root.id)) {
        seen.add(root.id);
        root = byId.get(root.parent);
      }
      if (!families.has(root.id)) families.set(root.id, {root, entries:[]});
      families.get(root.id).entries.push(entry);
    }
    return [...families.values()].filter(({root}) =>
      !root.parent && root.kind !== "guardian_review" && root.kind !== "subagent")
      .map(group => ({
        ...group,
        modified: Math.max(...group.entries.map(entry => entry.modified))
      }))
      .sort((left, right) => Number(Boolean(right.root.running)) - Number(Boolean(left.root.running))
        || right.modified - left.modified);

  }

  function visibleTasks(families) {
    const cutoff = Date.now() - 7 * 86400000;
    return families.filter(({root, modified}) => !root.archived && (!recentOnly || modified >= cutoff));
  }

  function updateTaskList(families) {
    const visible = visibleTasks(families);
    taskRange.textContent = recentOnly ? "近7天" : "全部";
    taskRange.title = recentOnly ? "切换到全部未归档任务" : "只显示近 7 天活跃的未归档任务";
    taskRange.setAttribute("aria-pressed", String(recentOnly));
    if (selection !== "all" && !visible.some(group => group.root.id === selection)) {
      selection = standalone ? visible[0]?.root.id || "" : "";
      detailPage = 0;
    }
    const current = visible.find(group => group.entries.some(entry => entry.id === data.active));
    const options = standalone ? [] : [["", current ? "当前窗口 · " + title(current.root) : "当前窗口"]];
    if (standalone && !visible.length) {
      options.push(["", data.scanning ? "正在读取任务…" : recentOnly ? "近 7 天暂无活跃任务" : "暂无未归档任务"]);
    }
    options.push(["all","本机汇总 · 全部任务"]);
    for (const {root} of visible) {
      options.push([root.id,(root.running ? "执行中 · " : "")+title(root)]);
    }
    if (options.length !== optionLabels.length || options.some(([value,label],index) =>
        value !== optionLabels[index][0] || label !== optionLabels[index][1])) {
      select.replaceChildren(selectedLabel, ...options.map(([value,label])=>new Option(label,value,false,value===selection)));
      optionLabels = options;
    }
    select.value = selection;
  }

  function breakdown(session) {
    if (!session) return "";
    const key = session.id + ":" + session.contextTime;
    if (getContext && data.version != null && session.context && contextKey !== key) {
      contextKey = key;
      context = null;
      getContext(session.id).then(result => {
        if (contextKey !== key) return;
        context = result || {missing:true};
        if (tab === 0) render();
      }).catch(() => {
        if (contextKey !== key) return;
        context = {missing:true};
        if (tab === 0) render();
      });
    }
    const capacity = session.capacity;
    const total = contextKey === key ? context?.total ?? session.context : session.context;
    const labels = ["工具结果","模型回复","系统工具","系统提示词","Skill","用户消息","MCP 工具","子代理通知","压缩摘要","用户规则"];
    const palette = ["#35d6b4","#829bc6","#ff934b","#b3c2d9","#45b676","#ee7da7","#bc87ed","#f46474","#ffc644","#6177dc"];
    const weights = labels.map(label => contextKey === key ? context?.weights?.[label] || 0 : 0);
    const weight = weights.reduce((sum,value) => sum+value,0);
    const ready = total > 0 && weight > 0;
    const estimates = weights.map(value => Math.round(total * value / weight));
    if (ready) estimates[weights.indexOf(Math.max(...weights))] += total - estimates.reduce((sum,value) => sum+value,0);
    return `<section><div class="row"><b>◈　上下文窗口</b><span title="${number(total)} / ${number(capacity)}" class="${total >= capacity*prefs.warning/100?"orange":"blue"}">${total != null && capacity ? format(total)+" / "+format(capacity)+" ("+percent(total,capacity)+")":"暂无窗口数据"}</span></div>
      <div class="bar">${ready && capacity ? estimates.map((amount,index)=>`<i style="width:${100*amount/capacity}%;background:${palette[index]}"></i>`).join("") : ""}</div>
      ${ready ? `<div class="legend">${labels.map((label,index)=>`<span><i class="dot" style="background:${palette[index]}"></i>${label}<b title="${number(estimates[index])}">${weights[index] ? "≈"+format(estimates[index]) : "—"}</b></span>`).join("")}</div>
      <small>最近调用总量 · 分项按可见内容字节占比估算，未识别项显示 —。仅当前会话独立窗口。</small>` : `<small>${getContext && session.context && !context ? "正在分析来源…" : "暂无可核实的分项"}</small>`}</section>`;
  }
  function statsKey() {
    return [data.version, selection || data.active, Math.floor(Date.now() / 60000),
      data.scanned, data.total, data.scanning, data.failures, data.archive, data.compressed].join("|");
  }
  function render() {
    if (tab === 1) renderedStats = statsKey();
    const families = tree();
    const visible = visibleTasks(families);
    const family = visible.find(group => group.entries.some(entry => entry.id === (selection || data.active)));
    const all = selection === "all";
    const session = all ? null : family?.root;
    const selected = all ? families : family ? [family] : [];
    const sessions = selected.flatMap(group => group.entries);
    const showCalls = tab === 1 || tab === 2;
    const tasks = selected.map(({root, entries, modified}) => ({
      ...root,
      modified,
      calls: entries.flatMap(entry => !showCalls ? entry.calls : entry.calls.map(call => ({
        ...call, session: root.id, source: root.source, project: root.project,
        attributedModel: entry.kind === "guardian_review" ? root.model || root.calls.at(-1)?.model || "主任务" : call.model
      })))
    }));
    const calls = tasks.flatMap(task => task.calls);
    if (showCalls) calls.sort((left,right) => right.time-left.time);
    const choices = ["实时监控","用量统计","调用明细<span class=count>"+number(calls.length)+"</span>","控制中心"];
    const icons = ["M2 12h5l3-9 4 18 3-9h5","M4 20V9m6 11V4m6 16v-7m5 7H2","M3 4h18v16H3zM3 10h18M9 10v10","M3 6h18M3 12h18M3 18h18M7 3v6m10 0v6M9 15v6"];
    navigation.innerHTML = choices.map((name,index)=>`<button data-tab="${index}" class="${tab===index?"active":""}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="${icons[index]}"/></svg>${name}</button>`).join("");
    const busy = tasks.some(task => task.running);
    shadow.querySelector("header span").textContent = frozen ? "已暂停" : busy ? "◉ 处理中" : "● 监控中";
    const scope = data.version == null ? "" : `<div class="row"><small>${data.scanned} / ${data.total} 份记录 · ${families.length} 个主任务${data.archive ? " · 含归档" : ""}${data.compressed ? " · 含压缩记录" : ""}</small></div>`;
    const sample = session?.sample;
    const latest = all ? calls.reduce((last, call) => !last || call.time > last.time ? call : last, null) : session?.calls.at(-1);
    const mismatch = sessions.filter(entry => entry.expected != null && entry.expected !== entry.counted);
    const note = `<small>${data.version != null ? "按所选范围汇总" : "近期记录 · 正在补充历史"} · ${calls.filter(call=>call.estimated).length} 条旧版记录${mismatch.length ? " · "+mismatch.length+" 个会话与累计值不一致，仅列已识别调用" : ""}</small>`;
    if (tab===3) {
      const config = (label,field,hint="") => `<label class="config"><span>${label}<small>${hint}</small></span>${field}</label>`;
      const numeric = (key,min,max,step=1)=>`<input type="number" data-pref="${key}" value="${prefs[key]}" min="${min}" max="${max}" step="${step}">`;
      const choice = (key,items)=>`<select data-pref="${key}">${items.map(([value,label])=>`<option value="${value}" ${prefs[key]===value?"selected":""}>${label}</option>`).join("")}</select>`;
      function layout(key,label) {
        const list = prefs[key];
        const fields = key==="fields";
        const values = fields ? [...list,...Object.keys(fieldLabels).filter(field=>!list.includes(field))] : list;
        return `<section><b>${label}</b>${values.map((value,index)=>{
          const enabled = fields ? list.includes(value) : !prefs.hidden.includes(value);
          return `<div class="config"><label><input type="checkbox" data-layout="${key}" value="${value}" ${enabled?"checked":""}> ${(fields?fieldLabels:moduleNames)[value]}</label>
          <span>${index<list.length?`<button data-move="${key}" data-index="${index}" data-step="-1" ${index===0?"disabled":""} aria-label="上移">↑</button>
          <button data-move="${key}" data-index="${index}" data-step="1" ${index===list.length-1?"disabled":""} aria-label="下移">↓</button>`:""}</span></div>`;
        }).join("")}</section>`;
      }
      let content = "";
      if (settingsTab==="general") {
        content = `<section><b>界面与外观</b>
        ${config("外观模式",choice("appearance",[["auto","跟随 Codex"],["light","浅色模式"],["dark","深色模式"]]),standalone ? "无法读取 Codex 主题时跟随系统" : "")}
        ${config("主题色",choice("accent",[["#438aff","经典蓝"],["#27bf86","翡翠绿"],["#ffad35","琥珀橙"],["#af8cff","鸢尾紫"],["#35bfd3","青碧色"],["#f0719b","玫瑰红"]]))}
        ${config("Token 用量单位",choice("units",[["short","国际简写 · k / M / B"],["cn","中文单位 · 万 / 亿"],["exact","完整数字"]]))}
        ${config("字体大小",numeric("font",12,18),"12 – 18 px")}
        ${config("面板宽度",numeric("width",440,1080),"440 – 1080 px，随窗口收窄")}
        ${standalone?config("刷新间隔",numeric("interval",1000,60000,500),"毫秒"):""}</section>
        <section><b>费用估算</b><p class="quiet">统一单价 · 美元 / 百万 Token。全部为 0 时不估算。与订阅实际扣费无关。</p>
        ${["新输入","缓存读取","输出"].map((label,index)=>config(label,`<input type="number" min="0" step="any" data-price="${index}" value="${prices[index]}">`)).join("")}
        ${config("人民币参考汇率",numeric("rate",0,10000,"any"),"每美元折合人民币，0 表示关闭")}</section>`;
      } else if (settingsTab==="layout") {
        content = `<section><b>阶段颜色</b>${config("慢首字基准 · 秒",numeric("slow",0.1,120,0.1),"超过两倍标红")}
        ${config("上下文预警 · %",numeric("warning",1,100))}</section>`+layout("live","实时监控布局")+layout("stats","用量统计页面布局")+layout("fields","调用明细字段 · 至少 2 列");
      } else if (settingsTab==="sessions") {
        const matches = visible.filter(({root})=>[title(root),root.project,root.id].join(" ").toLowerCase().includes(sessionSearch.toLowerCase()));
        content = `<section><div class="row"><input type="search" placeholder="搜索任务名或项目"><button data-find>搜索</button><small>${matches.length} 个主任务</small></div>
        ${matches.slice(0,100).map(({root,entries,modified})=>`<div class="config"><span style="flex:1">${escape(title(root))}<small>${new Date(modified).toLocaleString()} · ${entries.reduce((count,entry)=>count+entry.calls.length,0)} 次调用</small></span>
          <button data-open="${escape(root.id)}">查看明细</button></div>`).join("")||'<div class="empty">没有匹配的任务</div>'}</section>`;
      } else if (settingsTab==="account") {
        const groups = Object.groupBy(data.sessions.filter(entry=>entry.group && entry.limitTime),entry=>entry.group);
        content = Object.entries(groups).map(([group,entries])=>{
          const last = entries.sort((left,right)=>right.limitTime-left.limitTime)[0];
          return `<section><div class="row"><b>本机账号 ${group} · ${escape(last.plan)}</b><small>${new Date(last.limitTime).toLocaleString()}</small></div>
          ${last.limits.filter(limit=>[300,10080].includes(limit.minutes)).map(limit=>`<div class="row">${limit.minutes===300?"5h":"周限"} · ${limit.reset>Date.now()?"剩余 "+limit.remaining+"%":"已过期"}<small>${new Date(limit.reset).toLocaleString()} 重置</small></div>`).join("")}</section>`;
        }).join("") || '<section>暂无可识别账号的本地额度快照。</section>';
      } else if (settingsTab==="diagnostics") {
        content=`<section><b>本地诊断</b>${config("数据来源",escape(data.metadata||"客户端"))}
        ${config("轮次状态",escape(data.turnSource || "按日志事件"))}
        ${config("主任务",families.length)}${config("已扫描",data.version != null ? data.scanned+"/"+data.total : "正在启动")}
        ${config("读取异常",data.failures||0)}${config("当前范围累计差异",mismatch.length)}
        <p>首字取轮次完成记录。正文速度按已完成消息的 Token 数和持续时间计算。调用缺少逐步计时的地方显示横线。</p>
        <p>关联的后台调用合并计入主任务。自动审核按主任务模型归属，按步明细保留实际模型。上下文仅取主任务，分项按可见内容字节占比估算。</p></section>`;
      } else {
        content=`<section><b>监控与数据</b>${config("自动刷新",`<button data-pause>${frozen?"继续更新":"暂停更新"}</button>`)}
        ${config("历史归档",`<button data-archive ${data.archive||loadingArchive?"disabled":""}>${data.archive && !data.scanning ? "已启用" : loadingArchive || data.archive ? "正在加载…" : "加载归档记录"}</button>`,"按需读取本机已归档的任务")}
        ${config("压缩历史",`<button data-compressed ${data.compressed||loadingCompressed?"disabled":""}>${data.compressed && !data.scanning ? "已启用" : loadingCompressed || data.compressed ? "正在加载…" : "加载压缩记录"}</button>`,"补读当前范围的 .zst 文件，数据量大时耗时较长")}</section>
        <section><b>配置管理</b><div class="config"><button data-backup>导出配置</button><label>导入配置 <input type="file" accept=".json" style="width:160px"></label><button data-reset>恢复默认</button></div></section>`;
      }
      article.innerHTML = `<div class="controls">${switches("settings",[["general","常规"],["layout","结构"],["sessions","会话"],["account","账号"],["other","其他"],["diagnostics","开发者"]],settingsTab)}</div>
        <div class="row"><small role="status">${escape(notice || (preferences?"修改即时预览，保存后下次启动生效":"修改在本次面板有效"))}</small>${preferences?'<button data-save>保存设置</button>':""}</div>` + content;
      if (settingsTab==="sessions") article.querySelector("input").value = sessionSearch;
      return;
    }
    if (tab === 0) {
      const account = session?.group;
      const source = account ? data.sessions.filter(entry=>entry.group===account && entry.limitTime).sort((left,right)=>right.limitTime-left.limitTime)[0] : session;
      const liveQuota = !standalone && !selection && quota?.length;
      const limits = liveQuota ? quota : source?.limits ?? [];
      const latency = session?.lastLatency ?? session?.latency;
      const firstVisibleDelay = session?.lastVisible ?? session?.firstVisible;
      const tokens = sum(tasks,"tokens"), duration = sum(tasks,"duration");
      const cards = [["输出速度",sample ? Math.round(sample.speed)+" t/s" : "—","green"],
        [Number.isFinite(latency)?"最近首字延迟":"首段等待 · 估",seconds(latency ?? firstVisibleDelay),""],
        ["平均速度",duration ? Math.round(tokens*1000/duration)+" t/s":"—","green"],
        ["本次估费",prices.some(Boolean) ? (latest ? cost(latest) : "—") : "未设单价","orange"]];
      const visibleIds = new Set(visible.map(group => group.root.id));
      const activityTasks = tasks.filter(task => visibleIds.has(task.id) &&
        (task.calls.length || task.running || task.started || task.status));
      const limit = Math.max(6, activityTasks.filter(task => task.running).length);
      const timeline = more ? activityTasks : activityTasks.slice(0, limit);
      article.innerHTML = arrange("live",{cards:`<div class="grid">${cards.map(([label,value,color]) => `<section><label>${label}</label><strong class="${value==="未设单价"?"unset":color}">${value}</strong></section>`).join("")}</div>
      `,context:prefs.hidden.includes("context") ? "" : breakdown(session),quota:`<section><div class="row"><b>ϟ　可用额度</b><small>${escape(source?.plan || "")} ${!liveQuota && source?.limitTime ? "记录于 "+new Date(source.limitTime).toLocaleString() : ""}</small></div>
      ${limits.filter(limit => [300,10080].includes(limit.minutes)).sort((left,right) => left.minutes-right.minutes).map(limit => {
        const minutes = Math.ceil((limit.reset-Date.now())/60000);
        const countdown = (minutes>=1440 ? Math.floor(minutes/1440)+"天 " : "") + (minutes>=60 ? Math.floor(minutes%1440/60)+"小时 " : "") + minutes%60+"分";
        return `<div class="row"><b>${limit.minutes===300?"5h":"周限"} · ${minutes>0?"剩余 "+limit.remaining+"%":"等待新快照"}</b>
        <small title="${new Date(limit.reset).toLocaleString()}">${minutes>0?countdown+"后重置 · 已用 "+(100-limit.remaining)+"%":"旧记录已过期"}</small></div>${minutes>0?bar([0,100-limit.remaining],100):""}`;
      }).join("") || "<small>请选择有额度快照的任务</small>"}</section>
      `,activity:`<section><div class="row"><b>任务动态</b><small>最近正文 · ${sample ? sample.tokens+" Token ÷ "+(sample.duration/1000).toFixed(3)+" 秒" : "无样本"}</small></div>
      ${timeline.map(entry=>`<div class="group"><div class="row"><b>${entry.parent?"↳ ":""}${escape(title(entry))}</b><small>${entry.running ? "执行中" : entry.status==="failed" ? "失败" : entry.status==="interrupted" ? "已中止" : "已结束"} · ${new Date(entry.modified).toLocaleString()}</small></div>
      <small>${escape(entry.model)} · ${entry.calls.length} 次调用 · ${number(sum(entry.calls,"total"))} Token · 首字 ${seconds(entry.latency)}</small></div>`).join("")}
      ${activityTasks.length>limit?'<button data-more>'+(more?"收起":"展开更多")+'</button>':""}</section>`})+scope;
    } else if (tab === 2) {
      const names = new Map(tasks.map(task=>[task.id,title(task)]));
      const filtered = calls.filter(row=>{
        if (detailFilter==="slow" && !(row.turnLatency>=prefs.slow*1000)) return false;
        if (detailFilter==="uncached" && row.cached!==0) return false;
        if (detailFilter==="timed" && !row.message) return false;
        return !search || [row.model,row.session,names.get(row.session),row.project,row.source].join(" ").toLowerCase().includes(search.toLowerCase());
      });
      const field = (row,key)=>{
        if (key==="fresh") return row.input-row.cached;
        if (key==="other") return row.output-row.reasoning;
        if (key==="speed") return row.message?.speed;
        if (key==="fee") return fee(row);
        return row[key];
      };
      const display = (row,key)=>{
        const value = field(row,key);
        if (key==="model") return escape(value);
        if (key==="time") return new Date(value).toLocaleString();
        if (key==="fee") return cost(row);
        if (key==="speed") return value?.toFixed(1) || "—";
        if (key.startsWith("turn")) return seconds(value);
        return prefs.units==="exact"?number(value):format(value);
      };
      filtered.sort((left,right)=>{
        const first=field(left,detailSort), second=field(right,detailSort);
        if (first==null || second==null) return Number(first==null)-Number(second==null);
        return (descending?-1:1)*(typeof first==="string"?first.localeCompare(second):first-second);
      });
      detailPage = Math.min(detailPage,Math.max(0,Math.ceil(filtered.length/50)-1));
      const page = filtered.slice(detailPage*50,detailPage*50+50);
      const table = `<div class="scroll"><table><thead><tr>${prefs.fields.map(key=>`<th><button data-column="${key}">${fieldLabels[key]}${detailSort===key?(descending?" ↓":" ↑"):""}</button></th>`).join("")}</tr></thead>
        <tbody>${page.map(call=>`<tr>${prefs.fields.map(key=>`<td title="${escape(names.get(call.session)).replaceAll('"',"&quot;")}" class="${key==="turnLatency"&&call.turnLatency>=prefs.slow*1000?"orange":""}">${display(call,key)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <div class="row"><button data-page="-1" ${detailPage?"":"disabled"}>上一页</button>${detailPage+1} / ${Math.max(1,Math.ceil(filtered.length/50))}<button data-page="1" ${filtered.length>(detailPage+1)*50?"":"disabled"}>下一页</button></div>`;
      const overview = Object.entries(Object.groupBy(filtered,row=>row.attributedModel||"未知")).map(([model,group])=>{
        const speed = average(group);
        const timed = group.filter(row=>Number.isFinite(row.turnLatency));
        return `<div class="group"><div class="row"><b>${escape(model)}</b>${group.length} 次 · ${format(sum(group,"total"))} Token</div>
        <small>正文均速 ${speed?speed.toFixed(1)+" t/s":"—"}　轮首字 ${seconds(sum(timed,"turnLatency")/timed.length)}　缓存命中率 ${percent(sum(group,"cached"),sum(group,"input"))}</small>
        ${bar([sum(group,"input")-sum(group,"cached"),sum(group,"cached"),sum(group,"reasoning"),sum(group,"output")-sum(group,"reasoning")],sum(group,"total"))}</div>`;
      }).join("");
      article.innerHTML=`<section><div class="row">${switches("mode",[["steps","按步查看 ("+filtered.length+")"],["models","总汇总"]],detailMode)}<button data-export>导出 CSV</button></div>
        <div class="row"><div class="search"><input type="search" placeholder="模型、项目、任务名" aria-label="搜索调用"><button data-search>筛选</button></div>
        ${switches("filter",[["all","全部"],["slow","慢首字"],["timed","有测速"],["uncached","无缓存"]],detailFilter)}</div>
        ${filtered.length?(detailMode==="steps"?table:overview):'<div class="empty">没有匹配的调用</div>'}
        <small>轮首字和轮耗时仅在对应轮次末次调用显示。</small></section>`+scope;
      article.querySelector("input").value = search;
      article.querySelector("[data-export]").onclick = () => {
        const values = filtered.map(row=>[new Date(row.time).toISOString(),row.session,row.model,row.input-row.cached,row.cached,row.reasoning,row.output-row.reasoning,row.total]);
        const quote = value => '"' + String(value??"").replace(/^[=+@-]/,"'$&").replaceAll('"','""') + '"';
        const csv = ["时间UTC,会话,模型,新输入,缓存,思考,其他输出,总量",...values.map(row=>row.map(quote).join(","))].join("\r\n");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv"}));
        link.download = "Codex-调用明细.csv";
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      };
    } else {
      const start = days === -2 ? new Date(range[0]+"T00:00:00").getTime() : days === 0 ? new Date().setHours(0,0,0,0) : days < 0 ? 0 : Date.now() - days * 86400000;
      const end = days === -2 ? new Date(range[1]+"T23:59:59.999").getTime() : Date.now();
      const rows = calls.filter(row => row.time >= start && row.time <= end);
      const total = sum(rows,"total"), input = sum(rows,"input"), cached = sum(rows,"cached"), output = sum(rows,"output");
      const period = days===0?"今天":days<0?(days===-1?"全部":"自定义"):days+"天";
      const begin = start || rows.at(-1)?.time || Date.now();
      const hourly = end-begin<=86400000;
      const first = new Date(begin);
      if (hourly) first.setMinutes(0,0,0);
      else first.setHours(0,0,0,0);
      const unit = hourly ? 3600000 : 86400000;
      const bucket = time => Math.floor((time-first.getTime())/unit);
      const bins = Array(bucket(end)+1).fill(0);
      for (const row of rows) bins[bucket(row.time)] += row.total;
      const peak = Math.max(...bins);
      const peakIndex = bins.indexOf(peak);
      const label = index => {
        const date = new Date(first.getTime()+index*unit);
        return hourly ? String(date.getHours()).padStart(2,"0")+":00" : (date.getMonth()+1)+"/"+date.getDate();
      };
      const width = 600;
      const step = width / Math.max(1,bins.length-1);
      const magnitude = 10 ** Math.floor(Math.log10(peak || 1));
      const ceiling = Math.ceil((peak || 1) / magnitude) * magnitude;
      const height = value => 166-128*value/ceiling;
      const tickLabel = new Intl.NumberFormat("en-US", { notation:"compact", maximumFractionDigits:1 });
      const ticks = [1, .75, .5, .25, 0].map(fraction => ({
        y: height(ceiling * fraction), label: tickLabel.format(ceiling * fraction)
      }));
      let path = "M0 "+height(bins[0]);
      for (let index=1;index<bins.length;index++) {
        const middle = (index-0.5)*step;
        path += ` C${middle} ${height(bins[index-1])} ${middle} ${height(bins[index])} ${index*step} ${height(bins[index])}`;
      }
      if (bins.length===1) path += " H600";
      const peakLabel = "峰值 "+label(peakIndex)+" · "+format(peak);
      const trend = rows.length ? `<section><div class="row"><b>用量趋势　${period}</b><small>每${hourly?"小时":"天"} Token · 悬停查看</small></div>
        <div class="trend">${ticks.map(tick=>`<span class="scale" style="top:${100*tick.y/170}%">${tick.label}</span>`).join("")}
        <svg viewBox="0 0 600 170" preserveAspectRatio="none" role="img" aria-label="${peakLabel}">
        <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".32"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".02"/></linearGradient></defs>
        ${ticks.map(({y})=>`<path d="M0 ${y}H600" stroke="light-dark(#d7dae2,#35353c)" stroke-dasharray="3 4"/>`).join("")}
        <path d="${path} V166 H0 Z" fill="url(#fade)"/><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
        <circle cx="${peakIndex*step}" cy="${height(peak)}" r="4" fill="var(--accent)" stroke="light-dark(white,#141418)" stroke-width="2"/>
        <line y1="20" y2="166" visibility="hidden" stroke="#9494aa" stroke-dasharray="3 3"/></svg><output>${peakLabel}</output></div>
        <div class="axis">${Array.from({length:Math.min(6,bins.length)},(_,index)=>`<span>${label(Math.round(index*(bins.length-1)/Math.max(1,Math.min(5,bins.length-1))))}</span>`).join("")}</div></section>`
        : '<section><b>用量趋势</b><div class="empty">所选周期暂无调用</div></section>';
      const timings = tasks.flatMap(entry => entry.timings).filter(item => item.time >= start && item.time <= end);
      const radar = Object.entries(Object.groupBy(timings, item => item.model || "未知")).map(([model, samples]) => {
        const hours = Object.groupBy(samples, item => new Date(item.time).getHours());
        const cells = Array.from({ length: 24 }, (_, hour) => {
          const group = hours[hour] || [];
          const latency = sum(group, "latency") / group.length / 1000;
          const color = !group.length ? "light-dark(#dddfe5,#29292f)" : latency < prefs.slow ? "#178557" : latency < prefs.slow*2 ? "#d88d22" : "#ca4749";
          const label = group.length ? latency.toFixed(2) + "s · " + group.length + " 次" : "无样本";
          return '<i style="height:17px;background:' + color + ';border-radius:3px" title="' + hour + '时 · ' + label + '"></i>';
        });
        return `<div class="radar"><span>${escape(model)}</span><div class="hours">${cells.join("")}</div><small>${prefs.slow.toFixed(1)}s</small></div>`;
      }).join("");
      const year = new Date(end).getFullYear();
      const yearly = calls.filter(call=>new Date(call.time).getFullYear()===year);
      const months = Object.groupBy(yearly,call=>new Date(call.time).getMonth());
      const monthValues = Array.from({length:12},(_,index)=>sum(months[index]||[],"total"));
      const maximum = Math.max(1,...monthValues);
      const monthly = monthValues.map((value,index)=>`<div title="${index+1}月 · ${number(value)} Token">${value?`<span>${format(value)}</span>`:""}<i style="height:${Math.max(2,86*value/maximum)}px"></i>${index+1}月</div>`).join("");
      const calendar = Object.groupBy(yearly,call=>dateKey(new Date(call.time)));
      const daily = Object.values(calendar).map(group=>sum(group,"total"));
      const dailyPeak = Math.max(...daily,1);
      const cells = [];
      for (const date = new Date(year,0,1);date.getFullYear()===year;date.setDate(date.getDate()+1)) {
        const key = dateKey(date);
        const amount = sum(calendar[key]||[],"total");
        cells.push(`<i title="${key} · ${number(amount)} Token" style="opacity:${amount?.24+.76*Math.sqrt(amount/dailyPeak):.07}"></i>`);
      }
      const names = new Map(tasks.map(entry=>[entry.id,title(entry)]));
      const totals = group => ({
        input:sum(group,"input"),cached:sum(group,"cached"),output:sum(group,"output"),
        reasoning:sum(group,"reasoning"),total:sum(group,"total"),speed:average(group),count:group.length
      });
      const groupKey = (row,key) => (key==="model" ? row.attributedModel : row[key]) || "未知";
      function ranking(key) {
        const groups = Object.entries(Object.groupBy(rows,row=>groupKey(row,key))).map(([name,group])=>({name,group,...totals(group)}));
        const score = row => key==="source" ? row.total : sort==="cost" ? fee(row) : row[sort]||0;
        return groups.sort((left,right)=>score(right)-score(left)).slice(0,more?100:10).map(item=>{
          const {name,group,total:size,cached,input,output,reasoning,count,speed} = item;
          const sources = Object.entries(Object.groupBy(group,row=>row.attributedModel||"未知"));
          const parts = key==="source" ? sources.map(([,list])=>sum(list,"total")) : [input-cached,cached,reasoning,output-reasoning];
          const labels = key==="source" ? sources.map(([model])=>escape(model)) : ["输入","缓存","思考","输出"];
          return `<div class="rank"><div class="row"><b>${escape(names.get(name)||name)}</b><span class="badge">${percent(size,total)}</span>
            <span title="${number(size)}">${format(size)}</span>${speed?`<small>${speed.toFixed(1)} t/s</small>`:""}<b>${cost(item)}</b></div>
            ${bar(parts,size)}<div class="legendInline">${parts.map((value,index)=>`<span><i class="dot" style="background:${colors[index%colors.length]}"></i> ${labels[index]} <strong>${key==="source"?percent(value,size):format(value)}</strong></span>`).join("")}<span>调用 <strong>${count}</strong></span></div></div>`;
        }).join("") || '<div class="empty">所选周期暂无调用</div>';
      }
      const groupCount = key=>new Set(rows.map(row=>groupKey(row,key))).size;
      const periods = [[0,"今天"],[1,"1天"],[7,"7天"],[14,"14天"],[30,"30天"],[-1,"全部"]];
      const converted = prefs.rate && prices.some(Boolean) ? "≈ ¥"+(fee({input,cached,output})*prefs.rate).toFixed(2) : "";
      const overview = `<section><div class="row"><span>${dayLabel(begin)}${dateKey(new Date(begin))!==dateKey(new Date(end))?" – "+dayLabel(end):""}</span>
        <div class="switches"><small style="padding:4px 6px">周期</small>${periods.map(([value,name])=>`<button class="${days===value?"active":""}" data-days="${value}">${name}</button>`).join("")}<button data-range class="${range.length?"active":""}">自定义</button></div></div>
        ${range.length?`<div class="row"><input type="date" value="${range[0]}">至<input type="date" value="${range[1]}"><button data-apply>应用</button></div>`:""}
        <div class="summary">${[["总 Token",format(total),rows.length+" 次",""],["预估费用",prices.some(Boolean)?cost({input,cached,output}):"未设单价",converted,"blue"],["缓存命中率",percent(cached,input),"命中 "+format(cached),"blue"],
        ["新输入",format(input-cached),percent(input-cached,total),""],["缓存读取",format(cached),percent(cached,total),""],["输出用量",format(output),percent(output,total),""]].map(([label,value,detail,color],index)=>
        `<div title="${number([total,null,cached,input-cached,cached,output][index])}"><label>${index>=3?`<i class="dot" style="border-radius:50%;background:${colors[[0,1,3][index-3]]}"></i> `:""}${label}</label><strong class="${value==="未设单价"?"unset":color}">${value}</strong><small>${detail}</small></div>`).join("")}</div>
        ${bar([input-cached,cached,0,output],total)}</section>`;
      const rankingBlock = `<section><div class="row">${switches("rank",[["model","模型排行 ("+groupCount("model")+")"],["session","会话排行 ("+groupCount("session")+")"],["project","项目"]],rank)}
        ${switches("sort",[["total","Token"],["cost","费用"],["speed","均速"],["count","调用"]],sort)}</div>${ranking(rank)}
        ${groupCount(rank)>10?'<button data-more>'+(more?"收起":"查看更多")+'</button>':""}</section>`;
      article.innerHTML = arrange("stats",{
        overview,trend,ranking:rankingBlock,
        radar:`<section><div class="row"><b>拥堵雷达 · ${period}</b><small><i class="dot" style="background:light-dark(#dddfe5,#29292f)"></i> 无样本　<i class="dot" style="background:#178557"></i> 流畅　<i class="dot" style="background:#d88d22"></i> 偏慢　<i class="dot" style="background:#ca4749"></i> 拥堵</small></div>
        <div class="radar quiet"><span>模型</span><div class="axis"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>基准</div>
        ${radar||'<div class="empty">暂无完整轮次样本</div>'}</section>`,
        sources:`<section><div class="row"><b>客户端来源</b><small>按归属模型分布</small></div>${ranking("source")}</section>`,
        months:`<section><b>月度统计　${year}</b><div class="months">${monthly}</div></section>`,
        heat:`<section><div class="row"><b>日历热力图　${year}</b><small>${daily.length} 个活跃日 · 悬停查看</small></div><div class="heat">${cells.join("")}</div></section>`
      })+scope;
      const chart = article.querySelector(".trend");
      if (chart) {
        const cursor = chart.querySelector("line");
        const marker = chart.querySelector("circle");
        let hoveredIndex;
        chart.onpointermove = event => {
          const rect = chart.getBoundingClientRect();
          const index = Math.max(0,Math.min(bins.length-1,Math.round((event.clientX-rect.left)/rect.width*(bins.length-1))));
          if (index === hoveredIndex) return;
          hoveredIndex = index;
          marker.setAttribute("cx",index*step);
          marker.setAttribute("cy",height(bins[index]));
          cursor.setAttribute("x1",index*step);
          cursor.setAttribute("x2",index*step);
          cursor.setAttribute("visibility","visible");
          chart.querySelector("output").textContent = label(index)+" · "+number(bins[index])+" Token";
        };
        chart.onpointerleave = () => {
          hoveredIndex = undefined;
          marker.setAttribute("cx",peakIndex*step);
          marker.setAttribute("cy",height(peak));
          cursor.setAttribute("visibility","hidden");
          chart.querySelector("output").textContent=peakLabel;
        };
      }
    }
    article.insertAdjacentHTML("beforeend",note);
  }

  shadow.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button || button === selectedLabel) return;
    const action = button.dataset;
    if ("export" in action) return;
    if ("taskRange" in action) {
      recentOnly = !recentOnly;
      updateTaskList(tree());
    }
    if (button.title==="刷新") { frozen=false; refresh?.(false); }
    if ("archive" in action || "compressed" in action) {
      loadingArchive ||= "archive" in action;
      loadingCompressed ||= "compressed" in action;
      frozen = false;
      refresh?.(loadingArchive, loadingCompressed);
    }
    if ("tab" in action) {
      more = false;
      tab = Number(action.tab);
      shadow.querySelector("main").scrollTop = 0;
      if (standalone) window.scrollTo(0,0);
    }
    if ("more" in action) more = !more;
    if ("pause" in action) frozen = !frozen;
    if ("search" in action) {
      search = article.querySelector("input").value;
      detailPage = 0;
    }
    if ("page" in action) detailPage += Number(action.page);
    if ("range" in action) { days = 0; range = ["",""]; }
    if ("apply" in action) {
      const dates = [...article.querySelectorAll("input")].map(input=>input.value);
      if (!dates[0] || !dates[1] || dates[0]>dates[1]) {
        button.textContent = "请检查日期";
        return;
      }
      range = dates;
      days = -2;
    }
    if ("days" in action) {
      range = [];
      days = Number(action.days);
    }
    if ("rank" in action) rank = action.rank;
    if ("sort" in action) sort = action.sort;
    if ("settings" in action) settingsTab=action.settings;
    if ("filter" in action) { detailFilter=action.filter; detailPage=0; }
    if ("mode" in action) detailMode=action.mode;
    if ("column" in action) {
      descending = detailSort===action.column ? !descending : true;
      detailSort = action.column;
      detailPage=0;
    }
    if ("find" in action) sessionSearch=article.querySelector("input").value;
    if ("open" in action) {
      shadow.querySelector("main").scrollTop=0;
      if (standalone) window.scrollTo(0,0);
      select.value=selection=action.open;
      tab=2;
      detailMode="steps";
      detailFilter="all";
      search="";
      detailPage=0;
    }
    if ("move" in action) {
      const list=prefs[action.move];
      const index=Number(action.index);
      const next=index+Number(action.step);
      [list[index],list[next]]=[list[next],list[index]];
      notice="布局已调整";
    }
    if ("save" in action) {
      try { await preferences.save(prefs); notice="设置已保存"; }
      catch { notice="保存失败，请检查配置目录权限"; }
    }
    if ("reset" in action) { prefs=normalize(); configure(); notice="已恢复默认预览"; }
    if ("backup" in action) download("Codex-监控设置.json",JSON.stringify(prefs,null,2),"application/json");
    render();
  });
  shadow.addEventListener("change",async event=>{
    const input=event.target;
    const action=input.dataset;
    if (input.type==="file" && input.files[0]) {
      try {
        const imported=JSON.parse(await input.files[0].text());
        if (!Array.isArray(imported.fields)) throw new Error("配置格式错误");
        prefs=normalize(imported);
        notice="已载入配置预览";
      } catch { notice="无法读取配置文件"; }
    } else if ("layout" in action) {
      const key=action.layout;
      const value=input.value;
      if (key==="fields") {
        if (!input.checked && prefs.fields.length<=2) { input.checked=true; return; }
        prefs.fields=input.checked?[...prefs.fields,value]:prefs.fields.filter(field=>field!==value);
      } else {
        prefs.hidden=input.checked?prefs.hidden.filter(item=>item!==value):[...prefs.hidden,value];
      }
      notice="已修改布局";
    } else if ("pref" in action || "price" in action) {
      if (!input.checkValidity() || input.value==="") { input.reportValidity(); return; }
      if ("price" in action) prices[action.price]=Number(input.value);
      else prefs[action.pref]=input.type==="number"?Number(input.value):input.value;
      configure();
      notice="正在预览设置";
      article.querySelector('[role=status]').textContent=notice;
      return;
    } else return;
    configure();
    render();
  });
  shadow.addEventListener("keydown",event=>{
    if(event.key==="Enter" && event.target.type==="search") article.querySelector("[data-search],[data-find]")?.click();
  });
  select.onchange = () => {
    selection = select.value;
    select.blur();
    detailPage = 0;
    render();
  };
  return (next, limits) => {
    if (standalone && codexTheme !== next.codexTheme) {
      codexTheme = next.codexTheme;
      applyAppearance();
    }
    if (frozen) return;
    data = next;
    quota = limits;
    const previousSelection = selection;
    const families = tree();
    if (select.matches(":open") && !data.sessions.some(entry => entry.archived && entry.id === selection)) return;
    updateTaskList(families);
    if (selection === previousSelection && shadow.activeElement?.matches("input,select")) return;
    if (data.version == null || data.scanning || data.scanned < data.total) {
      scan.innerHTML = data.total
        ? `正在补充历史 · ${data.scanned} / ${data.total}<progress max="${data.total}" value="${data.scanned}"></progress>暂计`
        : "正在读取本机任务…";
    } else {
      scan.textContent = data.failures ? "有 " + data.failures + " 项读取异常，统计可能不完整" : "";
    }
    if (tab === 3 && !["diagnostics","account","sessions","other"].includes(settingsTab)) return;
    if (tab === 1 && data.version != null && renderedStats === statsKey()) return;
    if (article.querySelector(".trend:hover") || (tab === 1 && range.includes(""))) return;
    const searchInput = article.querySelector("input[type=search]");
    if (searchInput && searchInput.value !== (tab === 3 ? sessionSearch : search)) return;
    const horizontal = article.querySelector(".scroll,.months")?.scrollLeft;
    render();
    const scroll = article.querySelector(".scroll,.months");
    if (scroll && horizontal) scroll.scrollLeft = horizontal;
  };
}
