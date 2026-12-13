import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync(new URL('./seed.json', import.meta.url)));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const normalize = (s) => String(s).normalize('NFC').toLocaleLowerCase('ru').replaceAll('ё','е');
const tokens = (s) => normalize(s).match(/[\p{L}\p{N}]+/gu) || [];
const parse = (s) => JSON.parse(s);
const restricted = record => record.facets.access?.includes('restricted');
const orders = {
  relevance: "COALESCE(json_extract(m.data,'$.demo'),0), m.year DESC NULLS LAST, m.title_sort, m.id",
  newest: 'm.year DESC NULLS LAST, m.title_sort, m.id',
  oldest: 'm.year ASC NULLS LAST, m.title_sort, m.id',
  title: 'm.title_sort, m.id', author: 'm.author_sort, m.title_sort, m.id',
  added: 'm.added DESC, m.id DESC'
};

export function openCatalog(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY,label TEXT NOT NULL,position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS terms (group_id TEXT REFERENCES groups(id),id TEXT,label TEXT NOT NULL,meta TEXT NOT NULL,PRIMARY KEY(group_id,id));
    CREATE TABLE IF NOT EXISTS materials (id TEXT PRIMARY KEY,title_sort TEXT NOT NULL,author_sort TEXT NOT NULL,
      search TEXT NOT NULL, year INTEGER, added TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS material_terms (material_id TEXT REFERENCES materials(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL, term_id TEXT NOT NULL, PRIMARY KEY(material_id,group_id,term_id),
      FOREIGN KEY(group_id,term_id) REFERENCES terms(group_id,id));
    CREATE TABLE IF NOT EXISTS files (material_id TEXT REFERENCES materials(id) ON DELETE CASCADE,
      id TEXT, name TEXT NOT NULL, mime TEXT NOT NULL, body BLOB NOT NULL, restricted INTEGER NOT NULL, downloadable INTEGER NOT NULL,
      PRIMARY KEY(material_id,id));
    CREATE INDEX IF NOT EXISTS material_public_year ON materials(status, year);
    CREATE INDEX IF NOT EXISTS material_public_title ON materials(status,title_sort);
    CREATE INDEX IF NOT EXISTS material_public_added ON materials(status,added);
    CREATE INDEX IF NOT EXISTS material_terms_lookup ON material_terms(group_id,term_id,material_id);
    CREATE VIRTUAL TABLE IF NOT EXISTS material_search USING fts5(id UNINDEXED, body, tokenize='trigram');
    CREATE TABLE IF NOT EXISTS file_text (material_id TEXT, file_id TEXT, body TEXT NOT NULL,
      PRIMARY KEY(material_id,file_id), FOREIGN KEY(material_id,file_id) REFERENCES files(material_id,id) ON DELETE CASCADE);
  `);

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function terms() {
    return db.prepare('SELECT group_id AS kind,id,label,meta FROM terms ORDER BY label').all().map(({ meta,...row }) => ({ ...parse(meta),...row }));
  }

  function indexMaterial(id) {
    const entry = db.prepare('SELECT search,data FROM materials WHERE id=?').get(id);
    const extracts = restricted(parse(entry.data)) ? [] : db.prepare(`SELECT t.body FROM file_text t JOIN files f
      ON f.material_id=t.material_id AND f.id=t.file_id WHERE t.material_id=? AND f.restricted=0`).all(id);
    db.prepare('DELETE FROM material_search WHERE id=?').run(id);
    db.prepare('INSERT INTO material_search(id,body) VALUES(?,?)').run(id,
      [entry.search, ...extracts.map(row => row.body)].join(' '));
  }

  function putTerm(kind,id,data) {
    if (!slug.test(id) || !db.prepare('SELECT 1 FROM groups WHERE id=?').get(kind) ||
        typeof data.label !== 'string' || !data.label.trim()) throw new Error('Укажите корректный идентификатор, справочник и название.');
    const {label,...meta}=data;
    if (kind==='region' && meta.parent) {
      const regions=terms().filter(t=>t.kind==='region');
      const visited=new Set([id]);
      let parent=meta.parent;
      while(parent){
        if (visited.has(parent)) throw new Error('Обнаружен цикл в иерархии регионов.');
        visited.add(parent);
        const region=regions.find(t=>t.id===parent);
        if(!region) throw new Error('Родительский регион отсутствует.');
        parent=region.parent;
      }
    }
    db.prepare(`INSERT INTO terms VALUES(?,?,?,?) ON CONFLICT(group_id,id)
      DO UPDATE SET label=excluded.label,meta=excluded.meta`).run(kind,id,label,JSON.stringify(meta));
  }

  function putMaterial(id,data) {
    if(!slug.test(id) || typeof data.title!=='string' || !data.title.trim()) throw new Error('Укажите корректный идентификатор и заголовок.');
    if (data.year != null && (!Number.isInteger(data.year) || data.year < 1 || data.year > 9999)) throw new Error('Укажите год числом.');
    const status=data.status || 'published';
    if(!['draft','published'].includes(status)) throw new Error('Допустимые статусы: draft, published.');
    const known=new Map(terms().map(t=>[`${t.kind}/${t.id}`,t]));
    const facets=data.facets || {};
    if (facets.type?.length !== 1) throw new Error('Запись должна иметь один тип материала.');
    const refs=[];
    for(const [group,values] of Object.entries(facets)){
      if(!Array.isArray(values)) throw new Error('Значения фильтра должны быть списком.');
      for(const value of new Set(values)){
        const term=known.get(`${group}/${value}`);
        if(!term) throw new Error(`Значение ${group}/${value} отсутствует в справочнике.`);
        refs.push(term);
      }
    }
    const author=refs.find(r=>r.kind==='author')?.label || '';
    const search=normalize([data.title,data.description,data.abstract,data.citation,data.expeditionName,data.publisher,data.journal,data.isbn,data.doi,data.issn,data.period,...refs.map(r=>r.label)].filter(Boolean).join(' '));
    const record={...data,id,status,facets};
    // Bundled assets are trusted seed data. Admin uploads use the files table.
    db.prepare(`INSERT INTO materials VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      title_sort=excluded.title_sort,author_sort=excluded.author_sort,search=excluded.search,
      year=excluded.year,status=excluded.status,data=excluded.data`).run(id,normalize(data.title),normalize(author || '\uFFFF'),search,data.year??null,new Date().toISOString(),status,JSON.stringify(record));
    db.prepare('DELETE FROM material_terms WHERE material_id=?').run(id);
    const link=db.prepare('INSERT INTO material_terms VALUES(?,?,?)');
    for(const ref of refs) link.run(id,ref.kind,ref.id);
    indexMaterial(id);
  }

  if(!db.prepare('SELECT 1 FROM groups LIMIT 1').get()){
    transaction(()=>{
      const group=db.prepare('INSERT INTO groups VALUES(?,?,?)');
      seed.groups.forEach((entry,index)=>{
        group.run(entry.id,entry.label,index);
        for(const [id,value] of Object.entries(entry.terms)) putTerm(entry.id,id,value);
      });
      seed.records.forEach(record=>putMaterial(record.id,record));
    });
  }
  if(!db.prepare('SELECT 1 FROM material_search LIMIT 1').get()) {
    transaction(()=>db.prepare('SELECT id FROM materials').all().forEach(({id})=>indexMaterial(id)));
  }

  const groups=()=>db.prepare('SELECT id,label FROM groups ORDER BY position').all();
  const material=(id,admin=false)=>{
    const row=db.prepare("SELECT data,added FROM materials WHERE id=? AND (?=1 OR status='published')").get(id,Number(admin));
    return row && {...parse(row.data),added:row.added};
  };
  function publicRecord(record) {
    if (!restricted(record)) return record;
    const { files, links, ...metadata } = record;
    return metadata;
  }

  function list(params) {
    const allGroups=groups();
    const allTerms=terms();
    const selected=new Map(allGroups.map(({id})=>[id,params.getAll(id).filter(v=>slug.test(v)).slice(0,40)]));
    const q=(params.get('q')||'').slice(0,240);
    const validYear=(s)=>/^\d{1,4}$/.test(s||'') ? Number(s) : null;
    const from=validYear(params.get('from'));
    const to=validYear(params.get('to'));
    const expandRegion=(values)=>{
      const included=new Set(values);
      for (const term of allTerms.filter(t=>t.kind==='region')) {
        let parent=term.parent;
        while(parent){
          if(values.includes(parent)){ included.add(term.id); break; }
          parent=allTerms.find(t=>t.kind==='region' && t.id===parent)?.parent;
        }
      }
      return [...included];
    };
    function conditions(excluded, forced) {
      const sql=["m.status='published'"];
      const args=[];
      const words=tokens(q).slice(0,15);
      const indexed=words.filter(word=>[...word].length>=3);
      if(indexed.length){
        sql.push('m.id IN (SELECT id FROM material_search WHERE body MATCH ?)');
        args.push(indexed.map(word=>`"${word}"`).join(' AND '));
      }
      for(const word of words.filter(word=>[...word].length<3)){ sql.push('instr(m.search,?)>0'); args.push(word); }
      if(from!==null){sql.push('m.year>=?');args.push(from);}
      if(to!==null){sql.push('m.year<=?');args.push(to);}
      for(const [kind,selectedValues] of selected) {
        const values=forced?.kind===kind ? [forced.id] : kind===excluded ? [] : selectedValues;
        if(!values.length) continue;
        const ids=kind==='region' ? expandRegion(values) : values;
        sql.push(`EXISTS (SELECT 1 FROM material_terms t WHERE t.material_id=m.id AND t.group_id=? AND t.term_id IN (${ids.map(()=>'?').join(',')}))`);
        args.push(kind,...ids);
      }
      return {where:sql.join(' AND '),args};
    }
    const {where,args}=conditions();
    const count=db.prepare(`SELECT count(*) AS n FROM materials m WHERE ${where}`).get(...args).n;
    const limit=[6,12,24,48].includes(Number(params.get('limit'))) ? Number(params.get('limit')) : 12;
    const pages=Math.max(1,Math.ceil(count/limit));
    const page=Math.min(pages,Math.max(1,parseInt(params.get('page'),10)||1));
    const sort=Object.hasOwn(orders,params.get('sort'))?params.get('sort'):'relevance';
    const relevance=sort==='relevance'&&q.trim() ? 'CASE WHEN instr(m.title_sort,?)>0 THEN 0 ELSE 1 END,' : '';
    const rows=db.prepare(`SELECT m.data,m.added FROM materials m WHERE ${where}
      ORDER BY ${relevance}${orders[sort]} LIMIT ? OFFSET ?`).all(...args,...(relevance?[normalize(q.trim())]:[]),limit,(page-1)*limit);
    const type=selected.get('type');
    const contextual={publisher:['book','anthology'],isbn:['book','anthology'],journal:['article'],doi:['article','conference'],leader:['expedition']};
    const facets=allGroups.filter(g=>!contextual[g.id] || type.some(t=>contextual[g.id].includes(t)) || selected.get(g.id).length)
      .map(g=>{
        const filtered=conditions(g.id);
        const stats=db.prepare(`SELECT t.term_id AS id,count(*) AS n FROM materials m JOIN material_terms t ON t.material_id=m.id
          WHERE ${filtered.where} AND t.group_id=? GROUP BY t.term_id`).all(...filtered.args,g.id);
        const counts=new Map(stats.map(s=>[s.id,s.n]));
        const values=allTerms.filter(t=>t.kind===g.id).map(term=>{
          let n=counts.get(term.id)||0;
          if(g.id==='region' && expandRegion([term.id]).length>1){
            const region=conditions(g.id,term);
            n=db.prepare(`SELECT count(*) AS n FROM materials m WHERE ${region.where}`).get(...region.args).n;
          }
          return {...term,count:n};
        });
        return {...g,values};
      });
    const mapRows=db.prepare(`SELECT t.term_id AS id,count(*) AS n FROM materials m JOIN material_terms t ON t.material_id=m.id
      WHERE ${where} AND t.group_id='location' GROUP BY t.term_id`).all(...args);
    const pointCounts=new Map(mapRows.map(r=>[r.id,r.n]));
    const points=allTerms.filter(t=>t.kind==='location'&&pointCounts.has(t.id)&&Number.isFinite(t.latitude)&&Number.isFinite(t.longitude))
      .map(t=>({...t,count:pointCounts.get(t.id)}));
    return {count,page,pages,limit,facets,points,results:rows.map(({ data,added })=>publicRecord({...parse(data),added})),terms:allTerms};
  }

  return {
    list,material,terms,groups,publicRecord,restricted,
    findRelated(id,record) {
      const pairs=Object.entries(record.facets).filter(([kind])=>['author','expedition','collection','subject'].includes(kind))
        .flatMap(([kind,ids])=>ids.map(value=>[kind,value]));
      if(!pairs.length)return [];
      return db.prepare(`SELECT m.data,count(*) AS score FROM materials m JOIN material_terms t ON t.material_id=m.id
        WHERE m.status='published' AND m.id<>? AND (${pairs.map(()=>'(t.group_id=? AND t.term_id=?)').join(' OR ')})
        GROUP BY m.id ORDER BY score DESC,m.year DESC,m.title_sort LIMIT 6`).all(id,...pairs.flat()).map(row=>publicRecord(parse(row.data)));
    },
    adminMaterials:()=>db.prepare('SELECT data FROM materials ORDER BY title_sort').all().map(row=>parse(row.data)),
    saveMaterial:(id,data)=>transaction(()=>putMaterial(id,data)),
    saveTerm:(kind,id,data)=>transaction(()=>{
      putTerm(kind,id,data);
      for(const {data} of db.prepare('SELECT data FROM materials').all()){
        const entry=parse(data);
        if(entry.facets[kind]?.includes(id)) putMaterial(entry.id,entry);
      }
    }),
    fileList:(id,admin)=>db.prepare('SELECT id,name,mime,downloadable,restricted FROM files WHERE material_id=? AND (?=1 OR restricted=0)').all(id,Number(admin)),
    file:(id,fileId,admin)=>db.prepare('SELECT * FROM files WHERE material_id=? AND id=? AND (?=1 OR restricted=0)').get(id,fileId,Number(admin)),
    saveFile(id,fileId,{name,mime,body,restricted,downloadable,extract}){
      if(!material(id,true)||!slug.test(fileId)||typeof name!=='string'||!name.trim()||!body.length) throw new Error('Укажите материал, имя и идентификатор файла.');
      transaction(()=>{
        db.prepare(`INSERT INTO files VALUES(?,?,?,?,?,?,?) ON CONFLICT(material_id,id) DO UPDATE SET
          name=excluded.name,mime=excluded.mime,body=excluded.body,restricted=excluded.restricted,downloadable=excluded.downloadable`)
          .run(id,fileId,name,mime,body,Number(Boolean(restricted)),Number(Boolean(downloadable)));
        db.prepare('INSERT OR REPLACE INTO file_text VALUES(?,?,?)').run(id,fileId,normalize(extract||''));
        indexMaterial(id);
      });
    },
    updateFile(id,fileId,{restricted,downloadable}){
      transaction(()=>{
        const result=db.prepare('UPDATE files SET restricted=?,downloadable=? WHERE material_id=? AND id=?')
          .run(Number(Boolean(restricted)),Number(Boolean(downloadable)),id,fileId);
        if(!result.changes)throw new Error('Файл не найден.');
        indexMaterial(id);
      });
    }
  };
}
