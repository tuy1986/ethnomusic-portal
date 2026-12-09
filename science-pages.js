// GitHub Pages serves the public seed without the Node API.
let seedRequest;
const ru = new Intl.Collator("ru");
const fold = value => String(value).normalize("NFC").toLocaleLowerCase("ru").replaceAll("ё", "е");

function seedData() {
  seedRequest ??= fetch(new URL("science/seed.json", location.href)).then(response => {
    if (!response.ok) throw new Error("Каталог временно недоступен.");
    return response.json();
  }).catch(error => {
    seedRequest = undefined;
    throw error;
  });
  return seedRequest;
}

export async function readPublicCatalog(path) {
  const seed = await seedData();
  const terms = seed.groups.flatMap(group => Object.entries(group.terms)
    .map(([id,value]) => ({ ...value, id, kind:group.id })));
  const records = seed.records.filter(record => !record.status || record.status === "published").map(record => {
    if (!record.facets.access?.includes("restricted")) return record;
    const { files, links, ...metadata } = record;
    return metadata;
  });
  const url = new URL(path, location.origin);
  const id = url.pathname.match(/^\/materials\/([a-z0-9-]+)$/)?.[1];
  if (id) {
    const record = records.find(entry => entry.id === id);
    if (!record) throw new Error("Материал не найден.");
    const keys = ["author","expedition","collection","subject"];
    const related = records.filter(entry => entry.id !== id).map(entry => ({
      entry, score:keys.reduce((total,key)=>total+(entry.facets[key] || []).filter(value=>record.facets[key]?.includes(value)).length,0)
    })).filter(entry=>entry.score).sort((a,b)=>b.score-a.score).slice(0,6).map(entry=>entry.entry);
    return {record,related,terms,uploads:[]};
  }
  if (url.pathname !== "/materials") throw new Error("Материал не найден.");
  const params = url.searchParams;
  const labels = new Map(terms.map(term => [`${term.kind}/${term.id}`,term.label]));
  const parents = new Map(terms.filter(term => term.kind === "region").map(term => [term.id,term.parent]));
  const regionMatches = (child, parent) => {
    for(let id=child;id;id=parents.get(id)) if (id===parent) return true;
    return false;
  };
  const keywords = fold(params.get("q") || "").match(/[\p{L}\p{N}]+/gu) || [];
  const matches = (entry, except) => {
    const from = params.get("from"), to = params.get("to");
    if (from && (!entry.year || entry.year < Number(from))) return false;
    if (to && (!entry.year || entry.year > Number(to))) return false;
    if (!seed.groups.every(({id}) => {
      const values = params.getAll(id);
      return id === except || !values.length || values.some(value=>(entry.facets[id] || [])
        .some(actual=>id==="region"?regionMatches(actual,value):actual===value));
    })) return false;
    const names = Object.entries(entry.facets).flatMap(([kind,ids])=>ids.map(id=>labels.get(`${kind}/${id}`)));
    const text = fold([entry.title, entry.abstract, entry.description, entry.citation, entry.period, ...names].filter(Boolean).join(" "));
    return keywords.every(word => text.includes(word));
  };
  const matching = records.filter(entry => matches(entry));
  const order = new Map(records.map((record,index)=>[record.id,index]));
  const year = (a,b) => (b.year || 0)-(a.year || 0);
  const title = (a,b) => ru.compare(a.title,b.title);
  const author = record => labels.get(`author/${record.facets.author?.[0]}`) || "\uFFFF";
  const comparisons = {
    relevance:(a,b)=>Number(Boolean(a.demo))-Number(Boolean(b.demo)) || year(a,b) || title(a,b),
    newest:(a,b)=>year(a,b)||title(a,b),
    oldest:(a,b)=>(a.year||Infinity)-(b.year||Infinity)||title(a,b),
    title, author:(a,b)=>ru.compare(author(a),author(b))||title(a,b),
    added:(a,b)=>order.get(b.id)-order.get(a.id)
  };
  const sort=params.get("sort");
  matching.sort(Object.hasOwn(comparisons,sort)?comparisons[sort]:comparisons.relevance);
  const allowedLimits=[6,12,24,48];
  const limit=allowedLimits.includes(Number(params.get("limit")))?Number(params.get("limit")):12;
  const pages=Math.max(1,Math.ceil(matching.length/limit));
  const page=Math.min(pages,Math.max(1,parseInt(params.get("page"),10)||1));
  const contextual={publisher:["book","anthology"],isbn:["book","anthology"],journal:["article"],doi:["article","conference"],leader:["expedition"]};
  const facets=seed.groups.filter(group=>!contextual[group.id] || params.has(group.id) ||
    params.getAll("type").some(type=>contextual[group.id].includes(type))).map(group=>({
    id:group.id,label:group.label,
    values:terms.filter(term=>term.kind===group.id).map(term=>({...term,count:records.filter(entry=>matches(entry,group.id)&&
      (entry.facets[group.id]||[]).some(value=>group.id==="region"?regionMatches(value,term.id):value===term.id)).length}))
  }));
  const points=terms.filter(term=>term.kind==="location"&&Number.isFinite(term.latitude)&&Number.isFinite(term.longitude))
    .map(term=>({...term,count:matching.filter(entry=>entry.facets.location?.includes(term.id)).length})).filter(term=>term.count);
  return {count:matching.length,page,pages,limit,facets,points,results:matching.slice((page-1)*limit,page*limit),terms};
}
