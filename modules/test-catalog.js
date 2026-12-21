"use strict";

const testCatalogView=(()=>{
  let detail=null, tab="Übersicht", query="", category="", archived=false;
  const collapsed=new Set();
  const kinds=[...unitGroups.map(g=>g.name),"Punkte","Eigene Einheit"];
  const builtInUnits=unitGroups.flatMap(g=>g.units);
  const unitKind=test=>unitGroups.find(g=>g.units.some(([id])=>id===test.unit))?.name??"Eigene Einheit";
  const kindLabel=test=>test.resultKind==="points"?"Punkte":test.resultKind==="pass"?"Beurteilung":unitKind(test);
  const formatDirection=test=>lowerTestValue(test)?"Niedrigerer Wert ist besser":"Höherer Wert ist besser";
  const baseUnitLabel=test=>builtInUnits.find(([id])=>id===test.unit)?.[1]??test.unit;
  const defaultUnitLabel=test=>defaultTestEntry(test)==="direct"?baseUnitLabel(test):testEntryOptions(state,test).find(o=>o.id===defaultTestEntry(test))?.label??baseUnitLabel(test);
  const colors=["Salbei","Himmelblau","Türkis","Lavendel","Rosé","Buttergelb","Aprikose"];
  const byCategory=["timers","tests","kit","people","tests","groups","hall","tests"];
  const current=()=>testCatalog(state).find(t=>t.id===detail);
  const renderDetail=(test,page="Übersicht")=>{
    detail=test.id;tab=page;renderCatalog();$("sportTestHeading")?.focus({preventScroll:true});window.scrollTo(0,0);
  };
  function button(label,fn,cls,icon){
    const b=node("button",undefined,cls??"secondary");b.type="button";b.onclick=fn;
    if(icon)b.append(appIcon(icon));
    if(cls==="catalogIcon")b.setAttribute("aria-label",label);else b.append(node("span",label));
    return b;
  }
  function field(parent,label,input){
    const element=node("label",label);element.append(input);parent.append(element);return input;
  }
  function select(parent,label,options,value){
    const input=node("select");input.replaceChildren(...options.map(([id,text])=>new Option(text,id)));
    input.value=value;return field(parent,label,input);
  }
  function setOptions(input,options,value){
    input.replaceChildren(...options.map(([id,text])=>new Option(text,id)));
    if(options.some(([id])=>id===value))input.value=value;
  }
  function categoryIcon(name){
    const index=Math.max(0,catalogCategories(state).indexOf(name));
    const badge=node("span",undefined,"catalogCategoryIcon");badge.dataset.pastel=colors[index%colors.length];badge.append(appIcon(byCategory[index]??"tests"));return badge;
  }
  function popup(anchor,fill){
    if(localPopover?.anchor===anchor){closeLocalPopover();return;}
    $("catalogPopover")?.remove();
    const panel=node("div",undefined,"localPopover catalogPopover");panel.id="catalogPopover";panel.setAttribute("popover","manual");panel.tabIndex=-1;
    fill(panel);$("testsView").append(panel);showLocalPopover(panel,anchor);
  }
  function archive(test){
    return run(()=>commit(data=>{
      if(!testCatalog(data).some(t=>t.id===test.id))throw Error("Der Test wurde inzwischen entfernt.");
      const profiles=(data.testProfiles??={});
      profiles[test.id]={...profiles[test.id],archived:!test.deleted};
    }));
  }
  function duplicate(test){
    return run(async()=>{
      let id;
      await commit(data=>{
        const original=testCatalog(data).find(t=>t.id===test.id);
        if(!original)throw Error("Der Test wurde inzwischen entfernt.");
        id=saveCatalogTest(data,null,{...original,name:original.name.slice(0,92)+" (Kopie)",
          direction:lowerTestValue(original)?"lower":"higher",category:categoryFor(data,original),lap:lapFactor(data,original.id)});
        const norm=testNormKey(original);
        if(norm)data.testProfiles[id].normId=norm;
      });
      renderDetail(testCatalog(state).find(t=>t.id===id));
    });
  }
  function remove(test){
    if(!confirm("„"+test.name+"“ endgültig aus dem Katalog löschen?"))return;
    run(async()=>{
      await commit(data=>{
        if(!data.customTests?.some(t=>t.id===test.id)||testIsReferenced(data,test.id))throw Error("Dieser Test kann nur archiviert werden.");
        data.customTests=data.customTests.filter(t=>t.id!==test.id);
        for(const key of ["testProfiles","testCategories","lapFactors"])if(data[key])delete data[key][test.id];
      });
      if(detail===test.id){detail=null;renderCatalog();}
    });
  }
  function menu(test){
    const b=button("Aktionen · "+test.name,()=>popup(b,panel=>{
      panel.append(button("Bearbeiten",()=>{closeLocalPopover();openForm(test);}));
      if(testNormKey(test))panel.append(button("Normwerte ansehen",()=>renderDetail(test,"Normwerte")));
      panel.append(button("Duplizieren",()=>duplicate(test)),button(test.deleted?"Wiederherstellen":"Archivieren",()=>archive(test)));
      if(state.customTests?.some(t=>t.id===test.id)&&!testIsReferenced(state,test.id))panel.append(button("Löschen",()=>remove(test)));
    }),"catalogIcon","more");
    return b;
  }
  function categoriesEditor(anchor){
    popup(anchor,panel=>{
      const form=node("form");panel.append(node("strong","Kategorien verwalten"),form);
      const change=select(form,"Kategorie",[["","Neue Kategorie"],...(state.extraTestCategories??[]).map(c=>[c,c])],"");
      const name=node("input");name.required=true;name.maxLength=100;field(form,"Kategoriename",name);
      const save=node("button","Anlegen","primary");form.append(save);
      const error=node("p");error.setAttribute("role","alert");form.append(error);
      change.onchange=()=>{name.value=change.value;save.textContent=change.value?"Umbenennen":"Anlegen";};
      form.onsubmit=async e=>{
        e.preventDefault();save.disabled=true;
        const old=change.value,next=name.value.trim();
        try{
          await commit(data=>{
            if(!next||catalogCategories(data).some(c=>c!==old&&collator.compare(c.toLowerCase(),next.toLowerCase())===0))throw Error("Bitte einen eindeutigen Kategorienamen eingeben.");
            const names=(data.extraTestCategories??=[]);
            if(old){
              const index=names.indexOf(old);
              if(index<0)throw Error("Die Kategorie wurde inzwischen geändert.");
              names[index]=next;
              for(const [id,value] of Object.entries(data.testCategories??{}))if(value===old)data.testCategories[id]=next;
            }else names.push(next);
          });
          if(category===old&&old)category=next;
          renderCatalog();
        }catch(err){error.textContent=err.message;save.disabled=false;}
      };
    });
  }
  function listView(root){
    const heading=node("div",undefined,"catalogHeading");
    const title=node("h1","Leistungstests");title.id="sportTestHeading";title.tabIndex=-1;
    heading.append(title,button("Test anlegen",()=>openForm(),"primary","plus"));
    const filters=node("div",undefined,"catalogFilters");
    const search=node("input");search.type="search";search.placeholder="Leistungstest suchen …";search.setAttribute("aria-label","Leistungstest suchen");search.value=query;
    filters.append(search);
    const categoryPicker=node("select");categoryPicker.setAttribute("aria-label","Kategorienfilter");
    setOptions(categoryPicker,[["","Alle Kategorien"],...catalogCategories(state).map(c=>[c,c])],category);
    const manage=button("Kategorien verwalten",()=>categoriesEditor(manage),"catalogIcon","roundSettings");
    filters.append(categoryPicker,manage);
    const archiveToggle=node("input");archiveToggle.type="checkbox";archiveToggle.checked=archived;field(root,"Archivierte Tests anzeigen",archiveToggle).parentElement.className="catalogArchive";
    const list=node("div");root.prepend(heading,filters);root.append(list);
    function draw(){
      closeLocalPopover(false);list.replaceChildren();
      const needle=query.trim().toLocaleLowerCase("de-AT");
      const grouped=groupedTests(state,testCatalog(state).filter(t=>(archived||!t.deleted)&&t.name.toLocaleLowerCase("de-AT").includes(needle)&&(!category||categoryFor(state,t)===category)));
      for(const [name,tests] of grouped){
        const group=node("details",undefined,"catalogGroup");
        group.open=!!needle||!collapsed.has(name);
        const summary=node("summary");summary.append(categoryIcon(name),node("strong",name),node("small",tests.length+(tests.length===1?" Test":" Tests")));
        summary.onclick=()=>{if(group.open)collapsed.add(name);else collapsed.delete(name);};
        const surface=node("div",undefined,"catalogSurface");
        for(const test of tests){
          const row=node("div",undefined,"catalogTestRow"),open=button(test.name,()=>renderDetail(test),"catalogOpen");
          open.append(node("small",[kindLabel(test),test.resultKind==="pass"?null:defaultTestUnit(test),test.deleted?"Archiviert":null].filter(Boolean).join(" · ")));
          if(testNormKey(test)){const norms=node("small","Normwerte","catalogNormTag");norms.prepend(appIcon("tests"));open.append(norms);}
          row.append(open,menu(test));surface.append(row);
        }
        group.append(summary,surface);list.append(group);
      }
      if(!grouped.length)list.append(node("p","Keine Leistungstests gefunden."));
    }
    search.oninput=()=>{query=search.value;draw();};
    categoryPicker.onchange=()=>{category=categoryPicker.value;draw();};
    archiveToggle.onchange=()=>{archived=archiveToggle.checked;draw();};
    draw();
  }
  function info(parent,entries){
    const dl=node("dl",undefined,"catalogInfo catalogSurface");
    for(const [label,value] of entries){
      const row=node("div");row.append(node("dt",label),node("dd",value));dl.append(row);
    }
    parent.append(dl);
  }
  function normsView(parent,test){
    const norms=fitNorms[testNormKey(test)];
    const header=node("div",undefined,"catalogNormHeader"),sexes=node("div",undefined,"catalogSegments");
    let sex="M",age=10;
    const controls=new Map();
    for(const [id,label] of [["M","Männlich"],["W","Weiblich"]])controls.set(id,button(label,()=>{sex=id;draw();}));
    sexes.append(...controls.values());header.append(sexes,node("small","Maßeinheit · "+shortUnit(test.unit)));
    parent.append(header);
    const mobile=node("div",undefined,"catalogAge");
    const ages=select(mobile,"Alter",norms.M.map((_,i)=>[i+10,(i+10)+" Jahre"]),age);
    const values=node("dl",undefined,"catalogInfo catalogSurface");mobile.append(values);parent.append(mobile);
    const disclosure=node("details",undefined,"catalogNormTable");
    const summary=node("summary","Gesamte Normwerttabelle anzeigen"),scroll=node("div",undefined,"catalogTableScroll catalogSurface");scroll.tabIndex=0;
    scroll.setAttribute("role","region");scroll.setAttribute("aria-label","Vollständige Normwerttabelle");
    const table=node("table");scroll.append(table);disclosure.append(summary,scroll);parent.append(disclosure);
    const narrow=matchMedia("(max-width: 640px)");disclosure.open=!narrow.matches;
    const source=node("a","Quelle: Klug & Fit · Testbeschreibung und Normwerte","catalogSource");source.href=fitNormSource;source.target="_blank";source.rel="noopener";parent.append(source);
    ages.onchange=()=>{age=Number(ages.value);draw();};
    function draw(){
      for(const [key,b] of controls)b.setAttribute("aria-pressed",String(key===sex));
      const headerRow=table.createTHead();
      headerRow.replaceChildren();headerRow.insertRow().append(...["Alter",...fitLevels].map(text=>{const th=node("th",text);th.scope="col";return th;}));
      table.tBodies[0]?.remove();
      const tbody=table.createTBody();
      norms[sex].forEach((cells,i)=>{
        const row=tbody.insertRow(),th=node("th",String(i+10));th.scope="row";row.append(th);
        row.append(...cells.map((v,j)=>node("td",v,fitClass(fitLevels[j]))));
      });
      values.replaceChildren(...norms[sex][age-10].map((v,i)=>{
        const row=node("div",undefined,fitClass(fitLevels[i]));row.append(node("dt",fitLevels[i]),node("dd",v+" "+shortUnit(test.unit)));return row;
      }));
    }
    draw();
  }
  function detailView(root,test){
    root.append(button("‹ Leistungstests",()=>{detail=null;renderCatalog();$("sportTestHeading")?.focus();},"catalogBack"));
    const heading=node("div",undefined,"catalogHeading");
    const title=node("div",undefined,"catalogTitle"),name=node("h1",test.name);name.id="sportTestHeading";name.tabIndex=-1;
    title.append(categoryIcon(categoryFor(state,test)),name);
    const actions=node("div",undefined,"catalogActions");actions.append(button("Bearbeiten",()=>openForm(test)),menu(test));
    heading.append(title,actions);
    root.append(heading,node("p",categoryFor(state,test)+" · "+kindLabel(test)+(test.deleted?" · Archiviert":""),"catalogSubhead"));
    const nav=node("nav",undefined,"catalogTabs");nav.setAttribute("aria-label","Testdetails");root.append(nav);
    for(const page of ["Übersicht",...(testNormKey(test)?["Normwerte"]:[]),"Einstellungen"]){
      const b=button(page,()=>{tab=page;renderCatalog();},"catalogTab");
      if(page===tab)b.setAttribute("aria-current","page");
      nav.append(b);
    }
    if(tab==="Normwerte"&&testNormKey(test)){normsView(root,test);return;}
    if(tab==="Einstellungen"){root.append(makeForm(test,()=>renderDetail(test)));return;}
    const entries=[["Kategorie",categoryFor(state,test)],["Ergebnisart",kindLabel(test)],["Standardeinheit",defaultUnitLabel(test)],["Bewertung",formatDirection(test)]];
    if(testNormKey(test)==="kfLauf")entries.push(["Testdauer","8 Minuten"]);
    if(lapFactor(state,test.id))entries.push(["Wert pro Runde",lapFactor(state,test.id)+" "+shortUnit(test.unit)]);
    if(test.resultKind==="points")entries.push(["Punktebereich",pointRangeText(test)]);
    entries.push(["Normwerte",testNormKey(test)?"Vorhanden":"Keine"]);
    info(root,entries);
    if(testNormKey(test))root.append(button("Normwerte ansehen",()=>renderDetail(test,"Normwerte"),"secondary","tests"));
  }
  function makeForm(test,close){
    const form=node("form",undefined,"catalogForm"),general=node("div",undefined,"catalogFormGrid");
    form.append(node("h3","Allgemein"),general);
    const name=node("input");name.required=true;name.maxLength=100;name.value=test?.name??"";
    field(general,"Testname",name);
    const categoryField=select(general,"Kategorie",catalogCategories(state).map(c=>[c,c]),test?categoryFor(state,test):category||"Sonstiges");
    const settings=node("div",undefined,"catalogFormGrid");form.append(node("h3","Leistungserfassung"),settings);
    const kind=select(settings,"Ergebnisart",kinds.map(k=>[k,k]),test?kindLabel(test):"Distanz");
    const storage=select(settings,"Speichereinheit",[],"");
    const custom=node("input");custom.maxLength=100;
    field(settings,"Eigene Einheit",custom);
    const entry=select(settings,"Standardeinheit",[],"");
    const direction=select(settings,"Bewertungsrichtung",[["higher","Höherer Wert ist besser"],["lower","Niedrigerer Wert ist besser"]],test&&lowerTestValue(test)?"lower":"higher");
    const pointFields=pointSettingsFields(settings,test?.points);
    const preview=node("div",undefined,"catalogPreview");form.append(preview);
    const advanced=node("details");advanced.append(node("summary","Erweiterte Einstellungen"));form.append(advanced);
    const choices=node("fieldset",undefined,"catalogUnitChoices");
    advanced.append(choices);
    const lap=node("input");lap.type="number";lap.min="0";lap.step="any";lap.inputMode="decimal";lap.value=test?lapFactor(state,test.id)??"":"";
    const lapField=field(advanced,"Wert pro Runde",lap).parentElement;
    const hint=node("small");advanced.append(hint);
    const error=node("p");error.setAttribute("role","alert");form.append(error);
    const footer=node("div",undefined,"catalogActions");const save=node("button",test?"Speichern":"Test anlegen","primary");
    footer.append(button("Abbrechen",close),save);form.append(footer);

    const fixed=!!test&&(!state.customTests?.some(t=>t.id===test.id)||testIsReferenced(state,test.id)||!!testNormKey(test));
    const legacyPoints=fixed && test?.unit==="Punkte" && !test.resultKind &&
      state.customTests?.some(t=>t.id===test.id) && !testNormKey(test);
    if(fixed){
      if(legacyPoints)setOptions(kind,[["Anzahl","Anzahl"],["Punkte","Punkte"]],"Anzahl");
      kind.disabled=!legacyPoints;storage.disabled=true;custom.readOnly=true;
      hint.textContent=legacyPoints?"Eine Umstellung auf Punkte ist möglich, wenn alle bisherigen Werte in den neuen Bereich passen.":testHasResults(state,test.id)?"Gespeicherte Messwerte behalten ihre Speichereinheit. Die Standardeingabe kann auf eine passende Einheit umgestellt werden.":"Die Speichereinheit dieses Tests ist festgelegt.";
    }
    function definition(){
      if(kind.value==="Punkte")return {id:test?.id,unit:"Punkte",resultKind:"points",points:pointFields.read()};
      if(fixed)return {id:test.id,unit:test.unit,resultKind:test.resultKind,timeFormat:test.timeFormat};
      return {id:test?.id,unit:kind.value==="Eigene Einheit"?custom.value.trim():storage.value,
        resultKind:kind.value==="Beurteilung"?test?.resultKind??"pass":undefined,
        timeFormat:kind.value==="Zeit"&&storage.value===test?.unit?test?.timeFormat:undefined};
    }
    function storageChoices(value){
      const units=(unitGroups.find(g=>g.name===kind.value)?.units??[]).filter(([id])=>id!=="Punkte" || test?.unit==="Punkte");
      setOptions(storage,units.map(([id,text])=>[id,text]),value);
      const points=kind.value==="Punkte";
      pointFields.show(points);
      storage.parentElement.hidden=points||kind.value==="Eigene Einheit";
      entry.parentElement.hidden=points;
      custom.parentElement.hidden=kind.value!=="Eigene Einheit";
      custom.required=kind.value==="Eigene Einheit";
      direction.disabled=points||kind.value==="Beurteilung"||!!(test&&testNormKey(test));
      if(points||kind.value==="Beurteilung"&&!fixed)direction.value="higher";
      lapField.hidden=points||kind.value==="Beurteilung";
    }
    function picked(){return [...choices.querySelectorAll("input:checked")].map(b=>b.value);}
    function units(selected,preferred){
      const draft=definition(),factor=lapField.hidden||lap.value===""?null:lap.valueAsNumber;
      const options=testEntryOptions({lapFactors:{[draft.id]:factor}},draft);
      choices.replaceChildren(node("legend","Zulässige Eingabeeinheiten"));
      for(const option of options){
        const box=node("input");box.type="checkbox";box.value=option.id;box.checked=option.id==="direct"||selected==null||selected.includes(option.id);box.disabled=option.id==="direct";
        field(choices,option.label,box);
        box.onchange=()=>{setOptions(entry,options.filter(o=>picked().includes(o.id)).map(o=>[o.id,o.label]),entry.value);showPreview();};
      }
      choices.hidden=options.length<=1;
      setOptions(entry,options.filter(o=>picked().includes(o.id)).map(o=>[o.id,o.label]),preferred);
      showPreview();
    }
    function showPreview(){
      const draft=definition();
      const unit=entry.value==="direct"?shortUnit(draft.unit):entry.value==="laps"?"Runden":entry.value;
      const row=node("div");row.append(node("strong",name.value.trim()||"Leistungstest"));
      const example=node("input");
      example.readOnly=true;example.tabIndex=-1;example.setAttribute("aria-label","Beispieleingabe");
      example.value=draft.resultKind==="points"?(validPointRange(draft.points)?pointsText(draft.points.min):""):draft.resultKind==="pass"?"Bestanden":entry.value==="mm:ss"?"1:05":kind.value==="Distanz"&&unit==="cm"?"350":"12";
      row.append(example);
      if(draft.resultKind==="points" && validPointRange(draft.points))row.append(node("span","/ "+pointsText(draft.points.max)+" Pkt."));
      if(!draft.resultKind)row.append(node("span",unit));
      preview.replaceChildren(node("small","Vorschau der Leistungseingabe"),row);
    }
    custom.value=test&&kind.value==="Eigene Einheit"?test.unit:"";
    storageChoices(test?.unit??"m");
    units(test?.inputUnits,test?defaultTestEntry(test):"direct");
    kind.onchange=()=>{lap.value="";storageChoices(legacyPoints?"Punkte":kind.value==="Distanz"?"m":kind.value==="Zeit"?"s":"");direction.value=kind.value==="Zeit"?"lower":"higher";units(null,"direct");};
    storage.onchange=()=>{lap.value="";units(null,"direct");};
    lap.oninput=()=>units(choices.querySelectorAll("input").length===picked().length?null:picked(),entry.value);
    custom.oninput=()=>units(picked(),entry.value);
    pointFields.oninput(showPreview);
    name.oninput=showPreview;entry.onchange=showPreview;
    form.onsubmit=async e=>{
      e.preventDefault();save.disabled=true;error.textContent="";
      const draft={...definition(),name:name.value.trim(),category:categoryField.value,direction:direction.value,
        lap:lapField.hidden||lap.value===""?null:lap.valueAsNumber,inputUnit:entry.value,inputUnits:picked()};
      try{
        let id;
        await commit(data=>{id=saveCatalogTest(data,test?.id,draft);});
        close();
        renderDetail(testCatalog(state).find(t=>t.id===id));
      }catch(err){error.textContent=err.message;save.disabled=false;}
    };
    return form;
  }
  function openForm(test){
    const dialog=$("catalogEdit");
    const title=node("h2",test?"Leistungstest bearbeiten":"Leistungstest anlegen");title.id="catalogEditTitle";
    dialog.replaceChildren(title,makeForm(test,()=>dialog.close()));
    dialog.showModal();
  }
  function renderCatalog(){
    closeLocalPopover(false);
    const root=$("catalogList");root.replaceChildren();
    const test=current();
    if(test)detailView(root,test);else listView(root);
  }
  return {render:renderCatalog,reset(){detail=null;tab="Übersicht";}};
})();
