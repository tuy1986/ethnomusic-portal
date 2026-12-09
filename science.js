(() => {
  const select = (id) => document.getElementById(id);
  const params = () => new URLSearchParams(location.search);
  const api = "/api/science";
  const terms = new Map();
  const modeLabels = { list: "Список", grid: "Плитка", map: "Карта" };
  const primaryTypes = ["article", "book", "expedition", "manuscript", "photo"];
  const typeOrder = new Map(primaryTypes.map((id, index) => [id, index]));
  const expandedFacets = new Set();
  const plural = new Intl.PluralRules("ru");
  const quantity = (n) => `${n} ${{ one: "материал", few: "материала", many: "материалов" }[plural.select(n)]}`;
  const lower = s => s.normalize("NFC").toLocaleLowerCase("ru").replaceAll("ё", "е");
  const term = (kind, id) => terms.get(`${kind}/${id}`);
  const labels = (record, kind) => (record.facets[kind] || []).map(id => term(kind,id)?.label || id);
  const results = select("science-results-list");
  const facets = select("science-facets");
  const status = select("science-status");
  const search = select("science-search");
  const years = select("science-years");
  const catalog = select("science-catalog");
  const detail = select("science-detail");
  let controller;
  let modelViewer;

  function node(tag, text, cls) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  }

  function link(href, label, cls) {
    const element = node("a", label, cls);
    element.href = href;
    return element;
  }

  function safeUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const url = new URL(value, location.href);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function route(values) {
    return `science.html?${new URLSearchParams(values)}`;
  }

  function recordLink(record) {
    return route({ record: record.id });
  }

  function change(update, resetPage = true) {
    const next = params();
    update(next);
    if (resetPage) next.delete("page");
    if (next.toString() !== params().toString()) history.pushState(null, "", next.size ? `?${next}` : location.pathname);
    load();
  }

  async function get(path, signal) {
    if (location.hostname.endsWith(".github.io")) {
      const { readPublicCatalog } = await import("./science-pages.js");
      return readPublicCatalog(path);
    }
    const response = await fetch(api + path, { signal });
    if (!response.ok) throw new Error(response.status === 404 ? "Материал не найден." : "Каталог временно недоступен.");
    return response.json();
  }

  function keepTerms(list) {
    terms.clear();
    list.forEach(item => terms.set(`${item.kind}/${item.id}`, item));
  }

  function media(record, fallback = true) {
    if (!safeUrl(record.image)) {
      if (!fallback) return null;
      const cover = node("div", "", "science-media science-media-fallback");
      cover.dataset.materialType = record.facets?.type?.[0] || "";
      cover.setAttribute("aria-hidden", "true");
      return cover;
    }
    const holder = node("div", "", "science-media");
    const image = node("img");
    image.src = safeUrl(record.image);
    image.alt = "";
    image.loading = "lazy";
    holder.append(image);
    return holder;
  }

  function item(record, showSummary = true) {
    const card = node("article", "", "science-item");
    card.append(media(record));
    const content = node("div");
    content.append(node("div", labels(record,"type").join(", "), "science-type"));
    if (record.demo) content.append(node("span", "Демонстрационная запись", "science-meta science-demo"));
    const title = node("h3");
    title.append(link(recordLink(record), record.title));
    content.append(title);
    const identity = [...labels(record,"author"),record.year,...labels(record,"journal"),...labels(record,"publisher")].filter(Boolean);
    if (identity.length) content.append(node("p",identity.join(" · "),"science-meta"));
    if (showSummary && (record.abstract || record.description)) content.append(node("p", record.abstract || record.description));
    const labelsLine = [...labels(record,"keyword"),...labels(record,"format"),...labels(record,"access")];
    if (labelsLine.length) content.append(node("p", labelsLine.join(" · "), "science-keywords"));
    card.append(content);
    return card;
  }

  function showFacets(groups, current) {
    const open = new Set([...facets.querySelectorAll("details[open]")].map(d => d.dataset.group));
    const queryFields = new Map([...facets.querySelectorAll("input[type=search]")].map(input => [input.name,input.value]));
    const focused = document.activeElement?.dataset.option;
    const first = !facets.childElementCount;
    facets.replaceChildren();
    for (const group of groups) {
      if (!group.values.length) continue;
      const details = node("details","","science-facet");
      details.dataset.group = group.id;
      details.open = open.has(group.id) || (first && ["type","author","region"].includes(group.id)) || current.has(group.id);
      details.append(node("summary",group.label));
      const options = node("div");
      const needsSearch = group.values.length > 7 || ["author","location","expedition","keyword"].includes(group.id);
      const query = needsSearch ? node("input") : null;
      if (query) {
        query.type = "search";
        query.name = group.id;
        query.value = queryFields.get(group.id) || "";
        query.placeholder = "Поиск по списку";
        query.setAttribute("aria-label", `${group.label}: поиск по списку`);
        details.append(query);
      }
      const more = node("button","Показать ещё","science-more");
      more.type = "button";
      more.setAttribute("aria-expanded",String(expandedFacets.has(group.id)));
      if(expandedFacets.has(group.id))more.textContent="Свернуть";
      const selected = new Set(current.getAll(group.id));
      const ordered = [];
      function addLevel(parent,depth) {
        for(const value of group.values.filter(t=>(t.parent || "")===parent)){
          ordered.push({value,depth});
          addLevel(value.id,depth+1);
        }
      }
      if(group.id==="region") addLevel("",0);
      else {
        const values=group.id==="type"
          ? [...group.values].sort((a,b)=>(typeOrder.get(a.id)??99)-(typeOrder.get(b.id)??99))
          : group.values;
        values.forEach(value => ordered.push({value,depth:0}));
      }
      function renderOptions() {
        const localQuery = lower(query?.value.trim() || "");
        const matches = ordered.filter(({value}) => !localQuery || lower(value.label).includes(localQuery));
        const shown=matches.filter(({value}, index) => expandedFacets.has(group.id) || localQuery || index<7 || selected.has(value.id));
        options.replaceChildren();
        for (const {value,depth} of shown) {
          const label = node("label");
          if(depth) label.dataset.child="";
          const input=node("input");
          input.type="checkbox";
          input.checked=selected.has(value.id);
          input.dataset.option=`${group.id}/${value.id}`;
          input.addEventListener("change",()=>change(next=>{
            if(input.checked) next.append(group.id,value.id);
            else next.delete(group.id,value.id);
          }));
          label.append(input,node("span",value.label),node("small",String(value.count)));
          options.append(label);
        }
        if(!shown.length)options.append(node("p","Совпадений нет.","science-meta"));
        more.hidden=Boolean(localQuery)||matches.length<=7;
      }
      more.addEventListener("click",()=>{
        const expanded=!expandedFacets.has(group.id);
        if(expanded)expandedFacets.add(group.id);else expandedFacets.delete(group.id);
        more.setAttribute("aria-expanded",String(expanded));
        more.textContent=expanded?"Свернуть":"Показать ещё";
        renderOptions();
      });
      query?.addEventListener("input",renderOptions);
      details.append(options,more);
      facets.append(details);
      renderOptions();
    }
    if (focused) [...facets.querySelectorAll("[data-option]")].find(node=>node.dataset.option===focused)?.focus({preventScroll:true});
  }

  function showChips(current,data) {
    const root=select("science-chips");
    root.replaceChildren();
    function chip(label, key, value) {
      const button=node("button",`${label} ×`);
      button.type="button";
      button.setAttribute("aria-label",`Убрать: ${label}`);
      button.addEventListener("click",()=>change(next=>next.delete(key,value)));
      root.append(button);
    }
    for(const group of data.facets) for(const id of current.getAll(group.id))chip(term(group.id,id)?.label || id,group.id,id);
    if(current.get("q"))chip(current.get("q"),"q",current.get("q"));
    if(current.get("from"))chip(`От ${current.get("from")}`,"from",current.get("from"));
    if(current.get("to"))chip(`До ${current.get("to")}`,"to",current.get("to"));
  }

  function showShortcuts(list,current){
    const root=select("science-shortcuts");
    const values=list.filter(t=>t.kind==="type");
    const items=[["","Все материалы"],...primaryTypes.flatMap(id=>{
      const t=values.find(x=>x.id===id);
      return t?[[id,t.label]]:[];
    })];
    root.replaceChildren(...items.map(([id,label])=>{
      const a=link(id?route({type:id}):"science.html",label);
      if(id?current.getAll("type").includes(id):!current.has("type"))a.setAttribute("aria-current","true");
      a.addEventListener("click",event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        event.preventDefault();
        change(next=>{next.delete("type");if(id)next.set("type",id);});
      });
      return a;
    }));
  }

  function mapView(points,onPoint,routeIds=[]){
    const wrapper=node("div");
    const picture=node("div","","science-map");
    picture.setAttribute("aria-label","Карта мест, связанных с материалами");
    const legend=node("div","","science-map-legend");
    const coords=point=>[(((point.longitude<0?point.longitude+360:point.longitude)-50)/150)*100,((80-point.latitude)/46)*100];
    const within=points.filter(p=>{const [x,y]=coords(p);return x>=0&&x<=100&&y>=0&&y<=100;});
    const route=routeIds.map(id=>within.find(p=>p.id===id)).filter(Boolean).map(coords);
    for(let i=1;i<route.length;i++){
      const [x,y]=route[i-1];
      const [ex,ey]=route[i];
      const dx=ex-x,dy=(ey-y)*560/1200;
      const line=node("span","","science-map-route");
      Object.assign(line.style,{left:`${x}%`,top:`${y}%`,width:`${Math.hypot(dx,dy)}%`,transform:`rotate(${Math.atan2(dy,dx)}rad)`});
      picture.append(line);
    }
    if(!within.length)return node("p","У найденных материалов нет точек на карте.","science-meta");
    for(const point of within){
      const [x,y]=coords(point);
      const marker=node("button",point.count?String(point.count):"•");
      marker.type="button";
      marker.style.left=`${x}%`;
      marker.style.top=`${y}%`;
      marker.setAttribute("aria-label",point.label);
      marker.title=point.label;
      marker.addEventListener("click",()=>onPoint(point));
      const label=node("button",point.label);
      label.type="button";
      label.addEventListener("click",()=>onPoint(point));
      picture.append(marker);
      legend.append(label);
    }
    wrapper.append(picture,legend,link("https://www.naturalearthdata.com/","Картографическая основа: Natural Earth","science-meta"));
    return wrapper;
  }

  function showPager(data){
    const pager=select("science-pagination");
    pager.replaceChildren();
    if(data.pages<=1)return;
    const pages=new Set([1,data.pages]);
    for(let p=Math.max(1,data.page-2);p<=Math.min(data.pages,data.page+2);p++)pages.add(p);
    let previous=0;
    for(const number of [...pages].sort((a,b)=>a-b)){
      if(number-previous>1)pager.append(node("span","…"));
      previous=number;
      const button=node("button",String(number));
      button.type="button";
      button.setAttribute("aria-label",`Страница ${number}`);
      if(number===data.page)button.setAttribute("aria-current","page");
      button.addEventListener("click",()=>change(next=>number===1?next.delete("page"):next.set("page",number),false));
      pager.append(button);
    }
  }

  async function load(){
    controller?.abort();
    const request=new AbortController();
    controller=request;
    const current=params();
    const view=Object.hasOwn(modeLabels,current.get("view"))?current.get("view"):"list";
    status.textContent="Загружаем каталог…";
    results.setAttribute("aria-busy","true");
    search.elements.q.value=current.get("q")||"";
    years.elements.from.value=current.get("from")||"";
    years.elements.to.value=current.get("to")||"";
    select("science-sort").value=current.get("sort")||"relevance";
    select("science-limit").value=current.get("limit")||"12";
    try{
      const data=await get(`/materials?${current}`,request.signal);
      if(request.signal.aborted)return;
      if(current.has("page") && String(data.page)!==current.get("page")){
        if(data.page===1)current.delete("page");else current.set("page",data.page);
        history.replaceState(null,"",current.size?`?${current}`:location.pathname);
      }
      try { sessionStorage.setItem("science-last-catalog",location.pathname+location.search); } catch {}
      keepTerms(data.terms);
      showFacets(data.facets,current);
      showShortcuts(data.terms,current);
      showChips(current,data);
      select("science-count").textContent=`Найдено: ${quantity(data.count)}`;
      status.textContent=data.count?"":"По этим параметрам ничего не найдено.";
      results.className=view==="grid"?"science-grid":"";
      results.replaceChildren();
      if(view==="map" && data.count) results.append(mapView(data.points,point=>change(next=>next.set("location",point.id))));
      results.append(...data.results.map(r=>item(r,view!=="grid")));
      showPager(data);
      select("science-views").replaceChildren(...Object.entries(modeLabels).map(([mode,label])=>{
        const button=node("button",label);
        button.type="button";
        button.setAttribute("aria-pressed",String(mode===view));
        button.addEventListener("click",()=>change(next=>mode==="list"?next.delete("view"):next.set("view",mode),false));
        return button;
      }));
    }catch(error){
      if(error.name==="AbortError")return;
      status.textContent=error.message;
      results.replaceChildren();
      const retry=node("button","Повторить","science-secondary");
      retry.addEventListener("click",load);
      results.append(retry);
    }finally{
      if(controller===request)results.removeAttribute("aria-busy");
    }
  }

  function section(title){
    const part=node("section","","science-detail-section");
    part.append(node("h2",title));
    detail.append(part);
    return part;
  }

  function renderFacts(record) {
    const table=node("dl","","science-facts");
    const omit=new Set(["type","access","keyword"]);
    function row(label,content){
      if(!content?.length)return;
      const pair=node("div");
      const value=node("dd");
      content.forEach((piece,index)=>value.append(index?", ":"",piece));
      pair.append(node("dt",label),value);
      table.append(pair);
    }
    for(const [kind,ids] of Object.entries(record.facets)){
      if(omit.has(kind))continue;
      const names={author:"Авторы",expedition:"Экспедиция",collection:"Коллекция",discipline:"Научное направление",subject:"Тематика",region:"Регион",location:"Населённый пункт",people:"Народ",language:"Язык",organization:"Организация",format:"Формат",publisher:"Издательство",journal:"Журнал",isbn:"ISBN",doi:"DOI",leader:"Руководитель"};
      const field=ids.map(id=>{
        const entry=term(kind,id);
        if(!entry)return id;
        if(kind==="author" || kind==="collection")return link(route({entity:kind,id}),entry.label);
        if(kind==="expedition" && entry.material && entry.material!==record.id)return link(route({record:entry.material}),entry.label);
        return link(route({[kind]:id}),entry.label);
      });
      row(names[kind]||kind,field);
    }
    for(const [key,title] of [["year","Год"],["period","Период"],["isbn","ISBN"],["issn","ISSN"],["doi","DOI"],["pages","Страницы"],["license","Права использования"]]){
      if(record[key]&&!record.facets[key]?.length)row(title,[String(record[key])]);
    }
    if(table.childElementCount)section("Сведения о материале").append(table);
  }

  function downloadText(name,body){
    const url=URL.createObjectURL(new Blob([body],{type:"text/plain;charset=utf-8"}));
    const a=link(url,"");
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  function citations(record){
    const authors=labels(record,"author");
    const types=labels(record,"type");
    const year=record.year?String(record.year):"";
    const journal=labels(record,"journal").join(", ");
    const publisher=labels(record,"publisher").join(", ");
    const bibType={article:"article",book:"book",anthology:"book",thesis:"phdthesis",conference:"inproceedings",report:"techreport"}[record.facets.type[0]]||"misc";
    const risType={article:"JOUR",book:"BOOK",anthology:"BOOK",thesis:"THES",conference:"CONF",report:"RPRT"}[record.facets.type[0]]||"GEN";
    const permalink=new URL(recordLink(record),location.href).href;
    const citation=record.citation||[authors.join("; "),record.title,journal||publisher,year].filter(Boolean).join(". ")+".";
    const cite=section("Библиографическая ссылка");
    cite.append(node("p",citation));
    const actions=node("div","","science-actions");
    const message=node("span");
    message.setAttribute("role","status");
    function action(text,fn){
      const button=node("button",text,"science-secondary");
      button.type="button";
      button.addEventListener("click",fn);
      actions.append(button);
    }
    action("Копировать ссылку",async()=>{
      try{await navigator.clipboard.writeText(`${citation} ${permalink}`);message.textContent="Ссылка скопирована.";}
      catch{message.textContent=permalink;}
    });
    const bibFields={title:record.title,author:authors.join(" and "),year,journal,publisher,doi:record.doi,isbn:record.isbn,url:permalink};
    const clean=value=>String(value).replaceAll(/[{}\\]/g," ").replaceAll(/[\r\n]/g," ");
    action("BibTeX",()=>downloadText(`${record.id}.bib`,`@${bibType}{${record.id},\n${Object.entries(bibFields).filter(([,value])=>value).map(([name,val])=>`  ${name} = {${clean(val)}}`).join(",\n")}\n}\n`));
    const ris=[["TY",risType],["TI",record.title],...authors.map(author=>["AU",author]),["PY",year],["JO",journal],["PB",publisher],["DO",record.doi],["UR",permalink],["M3",types.join("; ")]];
    action("RIS",()=>downloadText(`${record.id}.ris`,ris.filter(([,value])=>value).map(([name,val])=>`${name}  - ${clean(val)}`).join("\r\n")+"\r\nER  - \r\n"));
    cite.append(actions,message);
  }

  function showFiles(record,uploads){
    const list=(record.files||[]).map(file=>({...file,url:file.path})).concat(uploads.map(file=>({
      url:`${api}/files/${record.id}/${file.id}`, label:file.name, mime:file.mime, download:Boolean(file.downloadable), uploaded:true
    })));
    const links=(record.links||[]).filter(ref=>safeUrl(ref.url));
    const available=list.filter(file=>safeUrl(file.url));
    if(!available.length&&!links.length)return;
    const resources=section("Открыть материалы");
    for(const ref of links){
      const paragraph=node("p");
      paragraph.append(link(safeUrl(ref.url),ref.label));
      resources.append(paragraph);
    }
    for(const file of available){
      const wrap=node("div","","science-file");
      const url=safeUrl(file.url);
      const direct=link(url,file.label||"Открыть файл");
      direct.target="_blank"; direct.rel="noopener";
      wrap.append(direct);
      if(file.download){
        const download=link(file.uploaded?`${url}?download`:url,"Скачать","science-secondary");
        download.download="";
        wrap.append(" ",download);
      }
      const kind=file.mime?.split("/")[0] || (["jpeg","svg","png","webp"].includes(file.format)?"image":file.format==="pdf"?"application":"");
      const pdf=file.mime==="application/pdf" || file.format==="pdf";
      const model=kind==="model" || file.format==="glb";
      if(pdf||model||["audio","video","image"].includes(kind)){
        const expander=node("details");
        const summary=node("summary",pdf?"Просмотр PDF":model?"Открыть 3D-просмотр":kind==="image"?"Предпросмотр изображения":"Воспроизвести");
        expander.append(summary);
        expander.addEventListener("toggle",async()=>{
          if(!expander.open||expander.childElementCount>1)return;
          if(model){
            const message=node("p","Загружаем просмотрщик…","science-meta");
            expander.append(message);
            try{
              modelViewer ||= import("./public/museum/model-viewer.min.js?v=4.1.0-complete").catch(error=>{
                modelViewer=undefined;
                throw error;
              });
              await modelViewer;
              const viewer=node("model-viewer");
              viewer.setAttribute("src",url);
              viewer.setAttribute("alt",file.label||"Трёхмерная модель");
              viewer.setAttribute("camera-controls","");
              viewer.addEventListener("error",()=>message.textContent="Модель не загрузилась. Откройте исходный файл.",{once:true});
              message.textContent="";
              expander.append(viewer);
            }catch{
              message.textContent="Просмотрщик недоступен. Откройте исходный файл.";
            }
            return;
          }
          const player=node(pdf?"iframe":kind==="image"?"img":kind);
          if(pdf)player.title=file.label||"Документ PDF";
          if(kind==="image")player.alt=file.label||"Архивное изображение";
          if(["audio","video"].includes(kind)){player.controls=true;player.preload="metadata";}
          player.src=url;
          expander.append(player);
          if(kind==="image"&&document.fullscreenEnabled){
            const full=node("button","Во весь экран","science-secondary");
            full.type="button";
            full.addEventListener("click",async()=>{
              try{await player.requestFullscreen();}
              catch{direct.focus();}
            });
            expander.append(full);
          }
        });
        wrap.append(expander);
      }
      resources.append(wrap);
    }
  }

  function renderHeader(title,info){
    const header=node("section","","science-detail-head");
    const copy=node("div");
    if(info.type)copy.append(node("div",info.type,"science-type"));
    if(info.demo)copy.append(node("p","Демонстрационная запись","science-meta science-demo"));
    copy.append(node("h1",title));
    if(info.subtitle)copy.append(node("p",info.subtitle,"science-meta"));
    if(info.description)copy.append(node("p",info.description));
    header.append(copy);
    const graphic=media(info,false);
    if(graphic) header.append(graphic);
    else header.classList.add("science-detail-text");
    detail.append(header);
  }

  async function openDetail(current){
    catalog.hidden=true;
    detail.hidden=false;
    let previous="science.html";
    try {
      const stored=sessionStorage.getItem("science-last-catalog");
      if(stored && /^\/science\.html(?:\?|$)/.test(stored)) previous=stored;
    }catch{}
    const crumb=select("science-breadcrumb");
    crumb.replaceChildren(link("portal-prototype.html","Главная"),link(previous,"Исследования"));
    const loading=node("p","Загружаем материал…");
    loading.setAttribute("role","status");
    detail.replaceChildren(loading);
    try{
      const id=current.get("record");
      const entity=current.get("entity");
      if(id){
        const data=await get(`/materials/${encodeURIComponent(id)}`);
        keepTerms(data.terms);
        const {record}=data;
        crumb.append(node("span",record.title));
        document.title=`${record.title} — Научная деятельность`;
        detail.replaceChildren();
        renderHeader(record.title,{...record,type:labels(record,"type").join(", "),subtitle:[...labels(record,"author"),record.year].filter(Boolean).join(" · ")});
        if(record.abstract)section("Аннотация").append(node("p",record.abstract));
        renderFacts(record);
        if(labels(record,"keyword").length)section("Ключевые слова").append(node("p",labels(record,"keyword").join(" · ")));
        showFiles(record,data.uploads);
        const expedition=record.facets.type.includes("expedition");
        if(expedition){
          const points=(record.facets.location||[]).map(id=>term("location",id)).filter(p=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude));
          if(points.length)section("Места экспедиции").append(mapView(points,point=>{location.href=route({location:point.id,view:"map"});},record.route||[]));
          for(const [key,title] of [["goals","Цели исследования"],["results","Основные результаты"]]){
            if(record[key])section(title).append(node("p",record[key]));
          }
          const exp=record.facets.expedition?.[0];
          if(exp) section("Материалы экспедиции").append(link(route({expedition:exp}),"Открыть в каталоге и отфильтровать по типу"));
        } else citations(record);
        if(data.related.length)section("Связанные материалы").append(...data.related.map(r=>item(r,false)));
      }else if(["author","collection"].includes(entity)){
        const id=current.get("id");
        const data=await get(`/materials?${new URLSearchParams({[entity]:id||""})}`);
        keepTerms(data.terms);
        const profile=term(entity,id);
        if(!profile)throw new Error("Страница не найдена.");
        crumb.append(node("span",profile.label));
        document.title=`${profile.label} — Научная деятельность`;
        detail.replaceChildren();
        renderHeader(profile.label,{...profile,type:entity==="author"?"Исследователь":"Тематическая коллекция"});
        for(const [key,title] of [["organization","Организация"],["interests","Научные интересы"],["orcid","ORCID"]]){
          if(profile[key])section(title).append(node("p",profile[key]));
        }
        if(profile.links?.length){
          const part=section("Ссылки");
          for(const ref of profile.links)if(safeUrl(ref.url))part.append(link(safeUrl(ref.url),ref.label));
        }
        if(data.count){
          const part=section(entity==="author"?"Публикации и материалы":"Материалы коллекции");
          part.append(link(route({[entity]:id}),"Открыть полный каталог с фильтрацией и сортировкой"),...data.results.map(r=>item(r,false)));
        }
      }else throw new Error("Страница не найдена.");
    }catch(error){
      detail.replaceChildren(node("h1",error.message),link(previous,"Вернуться в каталог","science-secondary"));
    }
  }

  search.addEventListener("submit",event=>{
    event.preventDefault();
    change(next=>search.elements.q.value.trim()?next.set("q",search.elements.q.value.trim()):next.delete("q"));
  });
  years.addEventListener("submit",event=>{
    event.preventDefault();
    const {from,to}=years.elements;
    to.setCustomValidity(from.value&&to.value&&Number(from.value)>Number(to.value)?"Год окончания должен быть не раньше года начала.":"");
    if(!years.reportValidity())return;
    change(next=>[from,to].forEach(input=>input.value?next.set(input.name,input.value):next.delete(input.name)));
  });
  years.addEventListener("input",()=>years.elements.to.setCustomValidity(""));
  select("science-reset").addEventListener("click",()=>change(next=>{
    for(const key of [...next.keys()])if(!["sort","view","limit"].includes(key))next.delete(key);
    facets.querySelectorAll("input[type=search]").forEach(input=>input.value="");
  }));
  select("science-sort").addEventListener("change",event=>change(next=>next.set("sort",event.target.value)));
  select("science-limit").addEventListener("change",event=>change(next=>next.set("limit",event.target.value)));
  const dialog=select("science-filter-dialog");
  select("science-open-filters").addEventListener("click",()=>{
    select("science-mobile-filters").append(select("science-filters"));
    dialog.showModal();
  });
  dialog.addEventListener("close",()=>select("science-filter-slot").append(select("science-filters")));
  if(params().has("record")||params().has("entity"))openDetail(params());
  else {
    window.addEventListener("popstate",load);
    load();
  }
})();
