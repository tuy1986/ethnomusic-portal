(() => {
  const byId=id=>document.getElementById(id);
  const login=byId("science-login");
  const material=byId("science-material-form");
  const term=byId("science-term-form");
  const file=byId("science-file-form");
  const status=byId("science-admin-status");
  let key="";
  let data;
  let attachments=[];
  const pretty=value=>JSON.stringify(value,null,2);

  async function request(path,body){
    const headers={Authorization:`Bearer ${key}`};
    if(body)headers["Content-Type"]="application/json";
    const response=await fetch(`/api/science/admin/${path}`,{
      headers,method:body?"PUT":"GET",body:body?JSON.stringify(body):undefined
    });
    const result=await response.json();
    if(!response.ok)throw new Error(result.error);
    return result;
  }

  function options(select,entries,placeholder){
    const old=select.value;
    select.replaceChildren(...(placeholder?[new Option(placeholder,"")]:[]),...entries.map(({id,label})=>new Option(label,id)));
    if([...select.options].some(option=>option.value===old))select.value=old;
  }

  function fillMaterial(){
    const f=material.elements;
    const record=data.materials.find(r=>r.id===f.existing.value);
    const {id="",title="",description="",year="",status="draft",facets={},files, ...extra}=record||{};
    f.id.value=id;f.title.value=title;f.description.value=description;f.year.value=year??"";f.status.value=status;
    const {type,...links}=facets;
    if(type?.length)f.type.value=type[0];
    f.facets.value=pretty(links);f.extra.value=pretty(extra);
  }

  function fillTerm(){
    const f=term.elements;
    const record=data.terms.find(r=>r.kind===f.kind.value&&r.id===f.existing.value);
    const {id="",label="",kind,...extra}=record||{};
    f.id.value=id;f.label.value=label;f.extra.value=pretty(extra);
  }

  function termsForSelectedGroup(){
    const f=term.elements;
    options(f.existing,data.terms.filter(t=>t.kind===f.kind.value),"Новое значение");
    fillTerm();
  }

  function fillFile(){
    const f=file.elements;
    const selected=attachments.find(item=>item.id===f.existing.value);
    f.id.value=selected?.id||"";
    f.restricted.checked=selected?Boolean(selected.restricted):true;
    f.downloadable.checked=Boolean(selected?.downloadable);
    f.file.value="";
  }

  async function loadAttachments(){
    const f=file.elements;
    const id=f.material.value;
    attachments=id?await request(`files/${id}`):[];
    if(f.material.value!==id)return;
    options(f.existing,attachments.map(item=>({...item,label:item.name})),"Новый файл");
    fillFile();
  }

  async function refresh(){
    data=await request("data");
    const entries=data.materials.map(r=>({id:r.id,label:r.title}));
    options(material.elements.existing,entries,"Новый материал");
    options(material.elements.type,data.terms.filter(t=>t.kind==="type"));
    options(term.elements.kind,data.groups);
    options(file.elements.material,entries,"Выберите материал");
    byId("science-admin-reference").textContent=data.groups.map(group=>`${group.id} · ${group.label}\n${data.terms.filter(t=>t.kind===group.id).map(t=>`  ${t.id} = ${t.label}`).join("\n")}`).join("\n\n");
    fillMaterial();
    termsForSelectedGroup();
    await loadAttachments();
  }

  function submit(form,callback){
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const button=event.submitter;
      button.disabled=true;
      try{await callback(form.elements);status.textContent="Готово.";}
      catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    });
  }

  submit(login,async f=>{
    key=f.key.value;
    try{await refresh();}catch(error){key="";throw error;}
    f.key.value="";
    byId("science-editor").hidden=false;
  });
  material.elements.existing.addEventListener("change",fillMaterial);
  term.elements.kind.addEventListener("change",termsForSelectedGroup);
  term.elements.existing.addEventListener("change",fillTerm);
  file.elements.material.addEventListener("change",()=>loadAttachments().catch(error=>{status.textContent=error.message;}));
  file.elements.existing.addEventListener("change",fillFile);

  submit(material,async f=>{
    const id=f.id.value;
    await request(`materials/${id}`,{
      ...JSON.parse(f.extra.value||"{}"),title:f.title.value,description:f.description.value,
      year:f.year.value?Number(f.year.value):null,status:f.status.value,
      facets:{...JSON.parse(f.facets.value||"{}"),type:[f.type.value]}
    });
    await refresh();
    f.existing.value=id;
    fillMaterial();
  });
  submit(term,async f=>{
    const id=f.id.value;
    await request(`terms/${f.kind.value}/${id}`,{...JSON.parse(f.extra.value||"{}"),label:f.label.value});
    await refresh();
    f.existing.value=id;
    fillTerm();
  });
  submit(file,async f=>{
    const chosen=f.file.files[0];
    const id=f.id.value;
    const settings={restricted:f.restricted.checked,downloadable:f.downloadable.checked};
    if(chosen){
      if(chosen.size>8*1024*1024)throw new Error("Размер файла превышает 8 МБ.");
      const reader=new FileReader();
      const result=await new Promise((resolve,reject)=>{
        reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(chosen);
      });
      const mime=chosen.name.toLowerCase().endsWith(".glb")?"model/gltf-binary":chosen.type;
      Object.assign(settings,{name:chosen.name,mime,base64:result.split(",")[1]});
    }
    await request(`files/${f.material.value}/${id}`,settings);
    await loadAttachments();
    f.existing.value=id;
    fillFile();
  });
})();
