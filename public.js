"use strict";
const $=id=>document.getElementById(id);
const node=(tag,text,className)=>{const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;return element;};
const symbols={earth:"🜃",fire:"🜂",water:"🜄",air:"🜁"};
const names={cost:"Cost",power:"Power",life:"Life",earth:"Earth",fire:"Fire",water:"Water",air:"Air"};
const known=value=>value!==null&&value!==undefined&&value!=="";
const title=card=>card.fields.name||"Unnamed card";
const catalogs={current:{cards:[]},archive:{cards:[]}};
let catalog=null,catalogRequest=null,catalogSignature=null;
const removedFields=new Set(["category","collector_number","copyright","copyright_year","attack","defense","rarity","subtype","subtypes","flavor","flavor_text","artist","other_text","source","timestamp"]);
const removedLabels=new Set([...removedFields].map(key=>key.replaceAll("_","")));
const isRemovedField=key=>removedLabels.has(key.toLowerCase().replace(/[\s_-]+/g,""));
function stripRemovedFields(fields){return Object.fromEntries(Object.entries(fields).filter(([key])=>!isRemovedField(key)).map(([key,value])=>[key,key==="back"?stripRemovedFields(value):key==="additional_fields"?Object.fromEntries(Object.entries(value).filter(([label])=>!isRemovedField(label))):value]));}
let view=document.body.dataset.view==="archive"?"archive":"current",layout="grid",visibleCards=[],imageMap={},selectedCard=null,imageIndex=0,readerCards=[];
let previousFocus=null,previousScroll=0,routeClosing=false,openedWithPush=false,toastTimer;
const expandedSets=new Set();
const filterState={search:"",set:"",type:"",sort:"name"};
const initialPagePath=location.pathname;
const siteRoot=new URL('.',document.currentScript.src);

function cardHash(card=null,index=0){
  const parameters=new URLSearchParams({view});
  if(card){parameters.set("card",card.id);if(index>0)parameters.set("image",String(index+1));}
  return "#"+parameters.toString();
}
function cardURL(card,index=0){
  const url=card?.share_url?new URL(card.share_url,siteRoot):card?new URL(location.href):new URL(view==='archive'?'archive.html':'./',siteRoot);
  url.hash=card?.share_url?(index>0?new URLSearchParams({image:String(index+1)}).toString():''):cardHash(card,index);
  return url;
}
function setCardURL(card,index,push){
  const url=cardURL(card,index);
  history[push?"pushState":"replaceState"](push?{reader:true}:history.state,"",url);
}
function tell(message){clearTimeout(toastTimer);($("reader").open?$("reader"):document.body).append($("toast"));$("toast").textContent=message;$("toast").hidden=false;toastTimer=setTimeout(()=>{$("toast").hidden=true;},2800);}
function fit(frame){
  const image=frame.querySelector("img");if(!image?.naturalWidth||!frame.clientWidth||!frame.clientHeight)return;
  const rotation=Number(frame.dataset.rotation||0),sideways=rotation%180!==0;
  const width=sideways?image.naturalHeight:image.naturalWidth,height=sideways?image.naturalWidth:image.naturalHeight;
  const scale=Math.min((frame.clientWidth-12)/width,(frame.clientHeight-12)/height);
  image.style.width=`${image.naturalWidth*scale}px`;image.style.height=`${image.naturalHeight*scale}px`;
  image.style.transform=`translate(-50%,-50%) rotate(${rotation}deg)`;
}
function fitAll(){document.querySelectorAll(".image-frame").forEach(fit);}
function photo(card,id,{lazy=true,full=false}={}){
  const frame=node("span",undefined,"image-frame");frame.dataset.rotation=String(card.image_rotations?.[id]||0);
  const asset=imageMap[id];
  if(asset){
    const image=node("img");image.alt=title(card);image.src=new URL(full?asset.url:(asset.thumbnail_url||asset.url),siteRoot).href;image.loading=lazy?"lazy":"eager";image.decoding="async";
    image.addEventListener("load",()=>fit(frame));image.addEventListener("error",()=>{frame.replaceChildren(node("span","Image unavailable","unavailable"));});frame.append(image);
  }else frame.append(node("span","No image","unavailable"));
  return frame;
}
function stats(fields){
  const group=node("div",undefined,"card-stats");
  for(const key of ["cost","power","life","earth","fire","water","air"]){
    if(!known(fields[key]))continue;
    const stat=node("span",undefined,`stat ${key}`);stat.setAttribute("aria-label",`${names[key]} ${fields[key]}`);
    if(symbols[key]){const symbol=node("span",symbols[key],"symbol");symbol.setAttribute("aria-hidden","true");stat.append(symbol);}
    stat.append(node("span",names[key],"stat-label"),node("strong",fields[key]));group.append(stat);
  }
  return group;
}
function discussion(card,className="card-discussion"){
  if(!/^https:\/\/discord\.com\/channels\/[1-9]\d{0,19}\/[1-9]\d{0,19}$/.test(card.discussion_url||""))return null;
  const link=node("a","Forum discussion",className);link.href=card.discussion_url;link.target="_blank";link.rel="noopener noreferrer";return link;
}
function cardLink(card,className){
  const link=node("a",undefined,className);link.href=cardURL(card).href;link.dataset.cardId=card.id;link.setAttribute("aria-label",`View ${title(card)}`);
  link.addEventListener("click",event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();openCard(card,{push:true});});
  return link;
}
function tile(card){
  const article=node("article",undefined,"card"),link=cardLink(card,"card-open"),figure=node("div",undefined,"card-photo");
  figure.append(photo(card,card.image_ids[0]));
  const content=node("div",undefined,"card-content"),set=node("p",card.fields.set||"","card-set");set.title=card.fields.set||"";
  content.append(node("h2",title(card),"card-title"),set);
  if(layout==="reading"){
    if(card.fields.type)content.append(node("p",card.fields.type,"card-type"));
    content.append(stats(card.fields),node("p",card.fields.rules||"Text unavailable",card.fields.rules?"card-rules":"card-rules unavailable"));
    if(card.fields.damage_grids?.length)content.append(window.DamageGrids.render(card.fields.damage_grids,{compact:true}));
  }
  link.append(figure,content);article.append(link);
  const forum=discussion(card);if(forum)article.append(forum);
  return article;
}
function archiveRow(card){
  const row=node("li",undefined,"archive-row"),link=cardLink(card,"row-open"),thumb=node("span",undefined,"archive-thumb"),heading=node("div",undefined,"row-heading");
  thumb.append(photo(card,card.image_ids[0]));heading.append(node("p",title(card),"row-name"));
  const parts=[card.fields.type,card.image_ids.length>1?`${card.image_ids.length} images`:null].filter(Boolean);
  if(parts.length)heading.append(node("p",parts.join(" · "),"row-subtitle"));
  const metrics=node("div",undefined,"row-metrics");metrics.append(stats(card.fields));link.append(thumb,heading,metrics);row.append(link);
  const forum=discussion(card);if(forum)row.append(forum);return row;
}
function hasFilters(){return Boolean($("search").value.trim()||$("set").value||$("type").value);}
function sorted(cards){
  // The public projection arrives in real card-creation order, newest first.
  if($("sort").value==="newest")return [...cards];
  return [...cards].sort((a,b)=>Number(!a.fields.name)-Number(!b.fields.name)||title(a).localeCompare(title(b),undefined,{sensitivity:"base",numeric:true}));
}
function populateFilters(){
  for(const key of ["set","type"]){
    const previous=filterState[key];$(key).replaceChildren(new Option(`All ${key==="set"?"sets":"types"}`,""));
    for(const value of [...new Set(catalogs[view].cards.map(card=>card.fields[key]).filter(Boolean))].sort())$(key).add(new Option(value,value));
    if([...$(key).options].some(option=>option.value===previous))$(key).value=previous;else filterState[key]="";
  }
}
function render(){
  if(!catalog)return;
  const query=$("search").value.trim().toLowerCase(),set=$("set").value,type=$("type").value;
  visibleCards=sorted(catalogs[view].cards.filter(card=>(!query||`${title(card)} ${JSON.stringify(card.fields)}`.toLowerCase().includes(query))&&(!set||card.fields.set===set)&&(!type||card.fields.type===type)));
  const container=$("cards");container.replaceChildren();container.className=view==="archive"?"archive-groups":layout==="grid"?"cards-grid":"cards-grid cards-reading";
  $("archive-note").hidden=view!=="archive";$("empty").hidden=visibleCards.length>0;
  const count=visibleCards.length,sets=new Set(visibleCards.map(card=>card.fields.set)).size;
  $("result-count").textContent=`${count} ${view==="archive"?count===1?"card":"cards":count===1?"spoiler":"spoilers"} · ${sets} ${sets===1?"set":"sets"}`;
  $("grid-view").setAttribute("aria-pressed",String(layout==="grid"));$("reading-view").setAttribute("aria-pressed",String(layout==="reading"));
  document.querySelector(".view-switch").hidden=view==="archive";
  for(const [id,name]of [["current-link","current"],["archive-link","archive"]]){if(view===name)$(id).setAttribute("aria-current","page");else $(id).removeAttribute("aria-current");}
  const filters=[Boolean(set),Boolean(type)].filter(Boolean).length;$("filters-toggle").textContent=`Filters${filters?` (${filters})`:""}`;
  if(view==="current")for(const card of visibleCards)container.append(tile(card));
  else{
    const groups=new Map();for(const card of visibleCards){const name=card.fields.set||"Unnamed set";if(!groups.has(name))groups.set(name,[]);groups.get(name).push(card);}
    for(const [name,cards]of [...groups].sort(([a],[b])=>a.localeCompare(b))){
      const section=node("details",undefined,"set-section"),summary=node("summary"),rows=node("ul",undefined,"archive-rows");
      summary.append(node("span",name),node("span",`${cards.length} cards`,"set-total"));section.append(summary,rows);
      section.open=hasFilters()||expandedSets.has(name);
      section.addEventListener("toggle",()=>{if(!hasFilters()){if(section.open)expandedSets.add(name);else expandedSets.delete(name);}});
      for(const card of cards)rows.append(archiveRow(card));container.append(section);
    }
  }
  requestAnimationFrame(fitAll);
}
function renderFields(){
  const fields=$("reader-fields"),card=selectedCard;fields.replaceChildren();
  function face(data,reverse=false){
    if(reverse)fields.append(node("h3",data.name||"Reverse face"));
    if(data.type)fields.append(node("p",data.type,"reader-type"));
    fields.append(stats(data),node("p",data.rules||"Text unavailable",data.rules?"reader-rules":"reader-rules unavailable"));
    if(data.damage_grids?.length)fields.append(window.DamageGrids.render(data.damage_grids));
    if(data.typeline)fields.append(node("p",data.typeline,"typeline"));
    if(data.additional_fields){const list=node("dl",undefined,"additional-fields");for(const [key,value]of Object.entries(data.additional_fields)){if(!known(value))continue;const row=node("div");row.append(node("dt",key),node("dd",value));list.append(row);}if(list.childNodes.length)fields.append(list);}
  }
  face(card.fields);if(card.fields.back)face(card.fields.back,true);
  const forum=discussion(card);if(forum)fields.append(forum);
}
function renderImages(){
  const card=selectedCard,total=card.image_ids.length,id=card.image_ids[imageIndex],asset=imageMap[id],stage=$("large-photo");
  stage.replaceChildren(photo(card,id,{lazy:false,full:true}));
  $("large-original").href=asset?new URL(asset.url,siteRoot).href:'#';$("original-link").href=asset?new URL(asset.url,siteRoot).href:'#';$("original-link").hidden=!asset;
  $("image-position").textContent=total?`${imageIndex+1} / ${total} ${total===1?"image":"images"}`:"No image";
  $("previous-image").disabled=imageIndex===0;$("next-image").disabled=imageIndex>=total-1;
  $("previous-image").hidden=total<=1;$("next-image").hidden=total<=1;
  const thumbnails=$("image-thumbnails");thumbnails.replaceChildren();thumbnails.hidden=total<=1;
  card.image_ids.forEach((imageId,index)=>{
    const button=node("button",undefined,"image-thumbnail");button.type="button";button.setAttribute("aria-label",`View image ${index+1}`);button.setAttribute("aria-pressed",String(index===imageIndex));button.append(photo(card,imageId,{lazy:false}));
    button.addEventListener("click",()=>selectImage(index));thumbnails.append(button);
  });
  requestAnimationFrame(()=>{fitAll();const selected=thumbnails.querySelector('[aria-pressed="true"]');if(selected){const delta=selected.offsetLeft-thumbnails.offsetLeft;thumbnails.scrollLeft=Math.max(0,delta-thumbnails.clientWidth/2+selected.clientWidth/2);}});
}
function selectImage(index){
  if(!selectedCard)return;const restoreThumbnailFocus=document.activeElement?.classList.contains("image-thumbnail");
  imageIndex=Math.max(0,Math.min(index,selectedCard.image_ids.length-1));renderImages();setCardURL(selectedCard,imageIndex,false);
  if(restoreThumbnailFocus)$("image-thumbnails").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function openCard(card,{push=false,index=0,fromRoute=false}={}){
  const reader=$("reader"),wasOpen=reader.open;
  if(!wasOpen){previousFocus=document.activeElement;previousScroll=window.scrollY;document.body.classList.add("reader-open");document.body.style.top=`-${previousScroll}px`;openedWithPush=push||Boolean(history.state?.reader);}
  selectedCard=card;imageIndex=Number.isFinite(index)?Math.max(0,Math.min(Math.floor(index),Math.max(0,card.image_ids.length-1))):0;
  readerCards=visibleCards.some(item=>item.id===card.id)?[...visibleCards]:sorted(catalogs[view].cards);
  $("reader-title").textContent=title(card);$("reader-set").textContent=card.fields.set||"";document.title=`${title(card)} — Sorcery Spoilers`;
  renderFields();renderImages();
  const position=readerCards.findIndex(item=>item.id===card.id);$("card-position").textContent=`${position+1} of ${readerCards.length}`;
  $("previous-card").disabled=position<=0;$("next-card").disabled=position<0||position>=readerCards.length-1;
  if(!fromRoute)setCardURL(card,imageIndex,push&&!wasOpen);
  if(!wasOpen)reader.showModal();$("reader-scroll").scrollTop=0;requestAnimationFrame(fitAll);
}
function navigateCard(delta){
  if(!selectedCard)return;const position=readerCards.findIndex(card=>card.id===selectedCard.id),next=readerCards[position+delta];if(next)openCard(next);
}
function clearFilters(){for(const id of ["search","set","type"])filterState[id]=$(id).value="";render();}
function setNavigationOpen(open,restoreFocus=false){
  $("header-links").hidden=!open;
  $("navigation-toggle").setAttribute("aria-expanded",String(open));
  $("navigation-toggle").setAttribute("aria-label",open?"Close navigation menu":"Open navigation menu");
  if(restoreFocus)$("navigation-toggle").focus({preventScroll:true});
}
function restoreFilterControls(){
  let restored=false;
  for(const [key,value]of Object.entries(filterState)){if($(key).value!==value){$(key).value=value;restored=true;}}
  return restored;
}
function syncRoute(){
  if(location.hash==="#archive"){location.replace(new URL('archive.html',siteRoot).href);return;}
  setNavigationOpen(false);
  // History traversal can restore old form values after the owner has typed.
  // Keep the current filters authoritative across menu and reader navigation.
  const restoredFilters=restoreFilterControls();
  const parameters=new URLSearchParams(location.hash.slice(1));
  const pathCard=catalog?.cards.find(card=>card.share_url&&new URL(card.share_url,siteRoot).pathname===location.pathname);
  const requested=parameters.get("card")||pathCard?.id||(location.pathname===initialPagePath&&!parameters.has('view')?document.body.dataset.card:null);
  const matches=requested?catalog?.cards.filter(card=>card.id.startsWith(requested))||[]:[];
  const exact=matches.find(card=>card.id===requested);
  const id=exact?.id||(matches.length===1?matches[0].id:requested);
  const next=parameters.has('view')?(parameters.get('view')==='archive'?'archive':'current'):id?(catalogs.archive.cards.some(card=>card.id===id)?'archive':'current'):(location.pathname.endsWith('/archive.html')?'archive':'current');
  if(next!==view){view=next;populateFilters();render();if(!$("reader").open)window.scrollTo(0,0);}
  else if(restoredFilters)render();
  const card=catalogs[view].cards.find(item=>item.id===id);
  if(card){openCard(card,{index:Math.max(0,Number(parameters.get("image")||1)-1),fromRoute:true});if(card.share_url)setCardURL(card,imageIndex,false);}
  else if($("reader").open){routeClosing=true;$("reader").close();}
  else document.title=`${view==="archive"?"Archive — ":""}Sorcery Spoilers`;
  if(id&&!card)tell(matches.length>1&&!exact?'This card link is ambiguous. Use its full card ID.':"This card is no longer available.");
}
async function start(){
  // History can move this document from a card directory to the catalog root.
  for(const link of document.querySelectorAll('.site-header a[href]'))link.href=link.href;
  history.scrollRestoration="manual";
  $("navigation-toggle").addEventListener("click",()=>setNavigationOpen($("header-links").hidden));
  $("navigation-toggle").addEventListener("keydown",event=>{if(event.key==="ArrowDown"){event.preventDefault();setNavigationOpen(true);$("header-links").querySelector("a").focus();}});
  $("header-links").addEventListener("click",event=>{if(event.target.closest("a"))setNavigationOpen(false,true);});
  document.addEventListener("click",event=>{if(!$("header-links").contains(event.target)&&!$("navigation-toggle").contains(event.target))setNavigationOpen(false);});
  document.addEventListener("focusin",event=>{if(!$("header-links").contains(event.target)&&!$("navigation-toggle").contains(event.target))setNavigationOpen(false);});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("header-links").hidden){event.preventDefault();setNavigationOpen(false,true);}});
  for(const id of ["search","set","type","sort"])$(id).addEventListener("input",()=>{filterState[id]=$(id).value;render();});
  for(const id of ["clear-filters","empty-clear"])$(id).addEventListener("click",clearFilters);
  $("filters-toggle").addEventListener("click",()=>{const open=$("filters-toggle").getAttribute("aria-expanded")!=="true";$("filters-toggle").setAttribute("aria-expanded",String(open));$("filters-panel").classList.toggle("open",open);});
  $("grid-view").addEventListener("click",()=>{layout="grid";render();});$("reading-view").addEventListener("click",()=>{layout="reading";render();});
  $("close-reader").addEventListener("click",()=>$("reader").close());
  $("previous-card").addEventListener("click",()=>navigateCard(-1));$("next-card").addEventListener("click",()=>navigateCard(1));
  $("previous-image").addEventListener("click",()=>selectImage(imageIndex-1));$("next-image").addEventListener("click",()=>selectImage(imageIndex+1));
  $("copy-link").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(cardURL(selectedCard,imageIndex).href);tell("Card link copied");}catch{tell("Copy this card's link from the address bar.");}});
  $("reader").addEventListener("keydown",event=>{if(event.key==="ArrowLeft"&&imageIndex>0){event.preventDefault();selectImage(imageIndex-1);}if(event.key==="ArrowRight"&&selectedCard&&imageIndex<selectedCard.image_ids.length-1){event.preventDefault();selectImage(imageIndex+1);}});
  $("reader").addEventListener("click",event=>{if(event.target===$("reader")){const bounds=$("reader").getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)$("reader").close();}});
  $("reader").addEventListener("close",()=>{
    document.body.classList.remove("reader-open");document.body.style.top="";window.scrollTo(0,previousScroll);previousFocus?.focus({preventScroll:true});selectedCard=null;
    document.title=`${view==="archive"?"Archive — ":""}Sorcery Spoilers`;
    if(routeClosing){routeClosing=false;return;}
    if(openedWithPush)history.back();else setCardURL(null,0,false);
  });
  window.addEventListener("hashchange",syncRoute);
  window.addEventListener("popstate",()=>requestAnimationFrame(syncRoute));
  window.addEventListener("resize",()=>requestAnimationFrame(fitAll));
  new ResizeObserver(()=>{document.documentElement.style.setProperty("--topbar-height",`${$("topbar").offsetHeight}px`);requestAnimationFrame(fitAll);}).observe($("topbar"));
  await refreshCatalog();
}
async function refreshCatalog(){
  if(catalogRequest)return catalogRequest;
  catalogRequest=(async()=>{
    const response=await fetch(new URL('catalog.json',siteRoot),{cache:"no-store"});
    if(!response.ok)throw new Error("Could not load cards.");
    const next=await response.json();
    if(next.schema_version!==1||!Array.isArray(next.cards)||!Array.isArray(next.images)||!Array.isArray(next.sets))throw new Error("This catalog version is not supported.");
    next.cards=next.cards.map(card=>({...card,fields:stripRemovedFields(card.fields)}));
    const signature=JSON.stringify(next);if(signature===catalogSignature)return;
    const initial=!catalog,reader=$("reader"),wasOpen=reader.open,oldCard=selectedCard,oldImage=oldCard?.image_ids[imageIndex];
    const scroll=$("reader-scroll").scrollTop,focus=document.activeElement,focusedCard=focus?.dataset.cardId;
    const thumbnailFocus=focus?.classList.contains("image-thumbnail"),discussionFocus=reader.contains(focus)&&focus?.classList.contains("card-discussion");
    catalog=next;imageMap=Object.fromEntries(next.images.map(image=>[image.id,image]));
    const released=new Set(next.sets.filter(set=>set.released).map(set=>set.name));
    catalogs.current={cards:next.cards.filter(card=>!released.has(card.fields.set))};
    catalogs.archive={cards:next.cards.filter(card=>released.has(card.fields.set))};
    populateFilters();render();
    const trigger=id=>[...document.querySelectorAll("[data-card-id]")].find(link=>link.dataset.cardId===id);
    if(initial)syncRoute();
    else if(wasOpen){
      previousFocus=trigger(oldCard.id)||$("search");
      const updated=catalogs[view].cards.find(card=>card.id===oldCard.id);
      if(!updated){routeClosing=true;setCardURL(null,0,false);reader.close();}
      else{
        openCard(updated,{index:Math.max(0,updated.image_ids.indexOf(oldImage)),fromRoute:true});
        setCardURL(updated,imageIndex,false);
        if(thumbnailFocus)$("image-thumbnails").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        else if(discussionFocus)$("reader-fields").querySelector(".card-discussion")?.focus({preventScroll:true});
        $("reader-scroll").scrollTop=scroll;
      }
    }else if(focusedCard)trigger(focusedCard)?.focus({preventScroll:true});
    catalogSignature=signature;
  })();
  try{return await catalogRequest;}finally{catalogRequest=null;}
}
function refreshQuietly(){refreshCatalog().catch(showLoadError);}
function showLoadError(error){
  if(catalog)return;
  $("result-count").textContent=error.message;
  $("cards").replaceChildren(node("p","Cards could not be loaded. Retrying automatically.","error"));
}
window.addEventListener("focus",refreshQuietly);
window.addEventListener("pageshow",event=>{if(event.persisted)refreshQuietly();});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshQuietly();});
setInterval(()=>{if(document.visibilityState==="visible")refreshQuietly();},30000);
start().catch(showLoadError);
