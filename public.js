"use strict";
const $ = id => document.getElementById(id);
const el = (tag,text,cls) => { const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(cls)n.className=cls; return n; };
const symbols={earth:"🜃",fire:"🜂",water:"🜄",air:"🜁"};
const removedFields=new Set(["category","collector_number","copyright","copyright_year","attack","defense","rarity","subtype","subtypes","flavor","flavor_text","artist","other_text"]);
const removedLabels=new Set([...removedFields].map(key=>key.replaceAll("_","")));
const isRemovedField=key=>removedLabels.has(key.toLowerCase().replace(/[\s_-]+/g,""));
function stripRemovedFields(fields){return Object.fromEntries(Object.entries(fields).filter(([key])=>!isRemovedField(key)).map(([key,value])=>[key,key==="back"?stripRemovedFields(value):key==="additional_fields"?Object.fromEntries(Object.entries(value).filter(([label])=>!isRemovedField(label))):value]));}
const view=document.body.dataset.view==="archive"?"archive":"current";
let catalog,images,releasedSets,selectedCard,imageIndex=0,previousScroll=0,previousFocus;
let catalogRequest=null,catalogSignature=null;
const known=v=>v!==null&&v!==undefined&&v!=="";
const label=k=>k.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
function rotationFor(card,id){return card.image_rotations?.[id] || 0;}
function fitImage(frame){
 const image=frame.querySelector("img");if(!image?.naturalWidth||!frame.clientWidth||!frame.clientHeight)return;
 const angle=Number(frame.dataset.rotation||0),sideways=angle%180!==0,w=sideways?image.naturalHeight:image.naturalWidth,h=sideways?image.naturalWidth:image.naturalHeight;
 const scale=Math.min((frame.clientWidth-16)/w,(frame.clientHeight-16)/h);
 image.style.width=`${image.naturalWidth*scale}px`;image.style.height=`${image.naturalHeight*scale}px`;image.style.transform=`translate(-50%,-50%) rotate(${angle}deg)`;
}
function fitImages(){document.querySelectorAll(".card-image").forEach(fitImage);}
window.addEventListener("resize",fitImages);
function imageNode(image,alt,rotation=0){const frame=el("span",undefined,"card-image"),node=el("img");frame.dataset.rotation=String(rotation);node.src=image.url;node.alt=alt;node.loading="lazy";node.addEventListener("load",()=>fitImage(frame));frame.append(node);return frame;}
function metrics(fields){
 const out=el("div",undefined,"card-metrics");
 for(const key of ["cost","power","earth","fire","water","air"]){if(!known(fields[key]))continue;const item=el("span",undefined,`metric ${key}`);item.setAttribute("aria-label",`${label(key)} ${fields[key]}`);if(symbols[key]){const symbol=el("span",symbols[key],"element-symbol");symbol.setAttribute("aria-hidden","true");item.append(symbol);}item.append(el("span",label(key),"metric-label"),el("strong",fields[key]));out.append(item);}
 return out;
}
function fieldsNode(fields){
 const dl=el("dl",undefined,"printed-fields"),omitted=new Set(["name","set","rules","cost","power","earth","fire","water","air","back","additional_fields","damage_grids"]);
 for(const [key,value]of Object.entries(fields)){if(omitted.has(key)||isRemovedField(key)||!known(value))continue;if(key==="timestamp"&&!fields.source)continue;const row=el("div",undefined,["typeline","source"].includes(key)?"wide":""),dd=el("dd");if(key==="source"){try{const url=new URL(value);if(!["http:","https:"].includes(url.protocol))continue;const link=el("a",value);link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";dd.append(link);}catch{continue;}}else dd.textContent=value;row.append(el("dt",key==="timestamp"?"Timestamp (seconds)":label(key)),dd);dl.append(row);}
 for(const [key,value]of Object.entries(fields.additional_fields||{})){if(!known(value)||isRemovedField(key))continue;const row=el("div");row.append(el("dt",key),el("dd",value));dl.append(row);}return dl;
}
function discussionLink(card){if(typeof card.discussion_url!=="string"||!/^https:\/\/discord\.com\/channels\/[1-9]\d{0,19}\/[1-9]\d{0,19}$/.test(card.discussion_url))return null;const link=el("a","Forum discussion","discussion-link");link.href=card.discussion_url;link.target="_blank";link.rel="noopener";return link;}
function renderGallery(){
 const card=selectedCard,title=card.fields.name||"Unnamed card",total=card.image_ids.length;
 $("detail-image").replaceChildren();$("image-thumbnails").replaceChildren();if(total)$("detail-image").append(imageNode(images[card.image_ids[imageIndex]],title,rotationFor(card,card.image_ids[imageIndex])));
 $("image-position").textContent=total?`Image ${imageIndex+1} of ${total}`:"No images";$("open-original").hidden=!total;if(total)$("open-original").href=images[card.image_ids[imageIndex]].url;
 $("image-previous").disabled=imageIndex===0;$("image-next").disabled=imageIndex>=total-1;$("image-controls").hidden=total<=1;
 if(total>1)for(const[index,id]of card.image_ids.entries()){const button=el("button",undefined,"image-thumbnail");button.type="button";button.setAttribute("aria-label",`View image ${index+1}`);button.setAttribute("aria-pressed",String(index===imageIndex));button.append(imageNode(images[id],`Image ${index+1}`,rotationFor(card,id)));button.addEventListener("click",()=>{imageIndex=index;renderGallery();});$("image-thumbnails").append(button);}requestAnimationFrame(fitImages);
}
function cardDetails(card){
 const details=el("section",undefined,"detail-fields");details.append(metrics(card.fields),el("p",card.fields.rules||"Rules not recorded","detail-rules"),window.DamageGrids.render(card.fields.damage_grids),fieldsNode(card.fields));if(card.fields.back)details.append(el("h3",card.fields.back.name||"Reverse face"),metrics(card.fields.back),el("p",card.fields.back.rules||"","detail-rules"),window.DamageGrids.render(card.fields.back.damage_grids),fieldsNode(card.fields.back));const link=discussionLink(card);if(link)details.append(link);return details;
}
function openCard(card){
 selectedCard=card;imageIndex=0;previousFocus=document.activeElement;previousScroll=window.scrollY;
 $("detail-title").textContent=card.fields.name||"Unnamed card";$("detail-set").textContent=card.fields.set||"No set";
 const gallery=el("section",undefined,"detail-gallery"),top=el("div",undefined,"gallery-heading"),count=el("strong"),original=el("a","Open original");count.id="image-position";count.setAttribute("role","status");original.id="open-original";original.target="_blank";original.rel="noopener";top.append(count,original);
 const image=el("div",undefined,"detail-images");image.id="detail-image";const controls=el("div",undefined,"image-controls");controls.id="image-controls";
 const previous=el("button","Previous"),next=el("button","Next");previous.id="image-previous";next.id="image-next";previous.addEventListener("click",()=>{if(imageIndex>0){imageIndex--;renderGallery();}});next.addEventListener("click",()=>{if(imageIndex<selectedCard.image_ids.length-1){imageIndex++;renderGallery();}});controls.append(previous,el("span","Use left and right keys"),next);
 const thumbnails=el("div",undefined,"image-thumbnails");thumbnails.id="image-thumbnails";thumbnails.setAttribute("aria-label","Card images");gallery.append(top,image,controls,thumbnails);
 $("detail-content").replaceChildren(gallery,cardDetails(card));renderGallery();document.body.style.position="fixed";document.body.style.top=`-${previousScroll}px`;document.body.style.width="100%";$("detail").showModal();$("detail").scrollTop=0;requestAnimationFrame(fitImages);
}
function inView(card){return releasedSets.has(card.fields.set)===(view==="archive");}
function updateView(){
 if(!catalog)return;const scoped=catalog.cards.filter(inView);
 for(const key of["set","type"]){const previous=$(key).value;$(key).replaceChildren(new Option(key==="set"?"All sets":"All types",""));for(const value of[...new Set(scoped.map(c=>c.fields[key]).filter(Boolean))].sort())$(key).add(new Option(value,value));if([...$(key).options].some(o=>o.value===previous))$(key).value=previous;}render();
}
function render(){
 const query=$("search").value.toLowerCase(),set=$("set").value,type=$("type").value,cards=catalog.cards.filter(c=>inView(c)&&(!set||c.fields.set===set)&&(!type||c.fields.type===type)&&`${c.fields.name||"Unnamed card"} ${JSON.stringify(c.fields)}`.toLowerCase().includes(query));
 $("cards").replaceChildren();const groups=new Map();for(const card of cards){const name=card.fields.set||"";if(!groups.has(name))groups.set(name,[]);groups.get(name).push(card);}
 for(const[setName,entries]of[...groups].sort(([a],[b])=>a.localeCompare(b))){const archived=view==="archive",group=el("section",undefined,"set-group"),grid=el(archived?"ul":"div",undefined,archived?"archive-list":"public-grid");group.append(el("h2",setName||"No set","set-heading"),grid);$("cards").append(group);
  for(const card of entries.sort((a,b)=>(a.fields.name||"Unnamed card").localeCompare(b.fields.name||"Unnamed card"))){const entry=el("article",undefined,archived?"public-card archive-card":"public-card"),button=el("button",undefined,"card-open"),face=el("div",undefined,"card-face"),title=card.fields.name||"Unnamed card";button.type="button";button.dataset.cardId=card.id;button.setAttribute("aria-label",`View ${title}`);if(card.image_ids.length)face.append(imageNode(images[card.image_ids[0]],title,rotationFor(card,card.image_ids[0])));else face.append(el("span","No image"));const meta=el("div",undefined,"card-meta");meta.append(el("h3",title),el("p",card.fields.set||"No set","card-set"),el("p",card.fields.type||"Type not recorded","card-type"));if(!archived)meta.append(metrics(card.fields),el("p",card.fields.rules||"Rules not recorded",`card-rules${card.fields.rules?"":" unknown"}`));if(!archived&&card.fields.damage_grids?.length)meta.append(window.DamageGrids.render(card.fields.damage_grids,{compact:true}));button.append(face,meta);button.addEventListener("click",()=>openCard(card));entry.append(button);const footer=el("div",undefined,"card-footer");footer.append(el("span",`${card.image_ids.length} ${card.image_ids.length===1?"image":"images"}`));const link=discussionLink(card);if(link)footer.append(link);entry.append(footer);if(archived){const li=el("li");li.append(entry);grid.append(li);}else grid.append(entry);}
 }
 $("result-count").textContent=`${cards.length} ${cards.length===1?"spoiler":"spoilers"}`;$("empty").hidden=cards.length>0;$("empty").textContent=!catalog.cards.some(inView)?view==="archive"?"No archived spoilers yet.":"No current spoilers yet.":"No spoilers match.";requestAnimationFrame(fitImages);
}
async function refreshCatalog(){
 if(catalogRequest)return catalogRequest;
 catalogRequest=(async()=>{
  const response=await fetch("catalog.json",{cache:"no-store"});if(!response.ok)throw new Error("Could not load cards.");
  const next=await response.json();if(next.schema_version!==1)throw new Error("This catalog version is not supported.");
  next.cards=next.cards.map(card=>({...card,fields:stripRemovedFields(card.fields)}));
  const signature=JSON.stringify(next);if(signature===catalogSignature)return;
  const focus=document.activeElement,focusedCard=focus?.dataset.cardId,focusWasThumbnail=focus?.classList.contains("image-thumbnail"),focusWasDiscussion=focus?.classList.contains("discussion-link");
  const open=$("detail").open,oldImage=selectedCard?.image_ids[imageIndex],dialogScroll=$("detail").scrollTop;
  catalog=next;images=Object.fromEntries(catalog.images.map(im=>[im.id,im]));releasedSets=new Set((catalog.sets||[]).filter(s=>s.released).map(s=>s.name));
  const scoped=catalog.cards.filter(inView),count=new Set(scoped.map(c=>c.fields.set)).size;$("stats").textContent=`${scoped.length} ${scoped.length===1?"spoiler":"spoilers"} · ${count} ${count===1?"set":"sets"}`;
  updateView();
  const cardButton=id=>[...document.querySelectorAll(".card-open")].find(button=>button.dataset.cardId===id);
  if(open){
   const updated=catalog.cards.find(card=>card.id===selectedCard.id);
   previousFocus=cardButton(selectedCard.id)||$("search");
   if(!updated)$("detail").close();
   else{
    selectedCard=updated;imageIndex=Math.max(0,updated.image_ids.indexOf(oldImage));
    $("detail-title").textContent=updated.fields.name||"Unnamed card";$("detail-set").textContent=updated.fields.set||"No set";
    document.querySelector(".detail-fields").replaceWith(cardDetails(updated));renderGallery();
    if(focusWasThumbnail)document.querySelectorAll(".image-thumbnail")[imageIndex]?.focus({preventScroll:true});
    else if(focusWasDiscussion)document.querySelector(".detail-fields .discussion-link")?.focus({preventScroll:true});
    $("detail").scrollTop=dialogScroll;
   }
  }else if(focusedCard)cardButton(focusedCard)?.focus({preventScroll:true});
  catalogSignature=signature;
 })();
 try{return await catalogRequest;}finally{catalogRequest=null;}
}
function refreshQuietly(){if(catalog)refreshCatalog().catch(()=>{});}
async function main(){await refreshCatalog();for(const id of["search","set","type"])$(id).addEventListener("input",render);}
window.addEventListener("focus",refreshQuietly);
window.addEventListener("pageshow",event=>{if(event.persisted)refreshQuietly();});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshQuietly();});
setInterval(()=>{if(document.visibilityState==="visible")refreshQuietly();},30000);
if(view==="current"&&location.hash==="#archive")location.replace("archive.html");window.addEventListener("hashchange",()=>{if(view==="current"&&location.hash==="#archive")location.replace("archive.html");});
$("close-detail").addEventListener("click",()=>$("detail").close());
$("detail").addEventListener("close",()=>{document.body.style.position="";document.body.style.top="";document.body.style.width="";window.scrollTo(0,previousScroll);previousFocus?.focus({preventScroll:true});});
$("detail").addEventListener("keydown",event=>{if(event.key==="ArrowLeft"&&imageIndex>0){event.preventDefault();imageIndex--;renderGallery();}if(event.key==="ArrowRight"&&imageIndex<selectedCard.image_ids.length-1){event.preventDefault();imageIndex++;renderGallery();}});
$("detail").addEventListener("click",event=>{if(event.target===$("detail")){const r=$("detail").getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$("detail").close();}});
main().catch(error=>{$("stats").textContent=error.message;$("cards").replaceChildren(el("p",error.message,"error"));});
