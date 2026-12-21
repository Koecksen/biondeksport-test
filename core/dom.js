"use strict";
// WLAN-HTTP liefert getRandomValues, aber häufig kein randomUUID.
// Bereits der erste leere Hallenplan benötigt eine UUID vor dem App-Start.
if (typeof crypto.randomUUID !== "function") {
  crypto.randomUUID = function randomUUID() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2,"0")).join("");
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
  };
}

const $ = id => document.getElementById(id);
function node(tag,text,cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

let localPopover;
function closeLocalPopover(restoreFocus=true) {
  if (!localPopover) return;
  const {panel,anchor}=localPopover;
  localPopover=null;
  panel.hidePopover?.();
  panel.hidden=true;
  anchor.setAttribute("aria-expanded","false");
  if (restoreFocus && anchor.isConnected) anchor.focus({preventScroll:true});
}

function positionLocalPopover() {
  if (!localPopover) return;
  const {panel,anchor}=localPopover;
  const viewport=window.visualViewport;
  const left=viewport?.offsetLeft ?? 0, top=viewport?.offsetTop ?? 0;
  const right=left+(viewport?.width ?? document.documentElement.clientWidth);
  const bottom=top+(viewport?.height ?? document.documentElement.clientHeight);
  const bounds=anchor.getBoundingClientRect();
  const clip=anchor.closest("#dayScroller")?.getBoundingClientRect();
  if (!anchor.isConnected || !bounds.width || bounds.bottom<=Math.max(top,clip?.top ?? top)
      || bounds.top>=Math.min(bottom,clip?.bottom ?? bottom)) {
    closeLocalPopover(false);
    return;
  }
  const gutter=8, gap=4;
  panel.style.maxWidth=Math.max(0,right-left-2*gutter)+"px";
  const height=panel.scrollHeight+panel.offsetHeight-panel.clientHeight;
  const below=bottom-bounds.bottom-gap-gutter, above=bounds.top-top-gap-gutter;
  const placeAbove=height>below && above>below;
  panel.style.maxHeight=Math.max(0,placeAbove ? above : below)+"px";
  panel.style.left=Math.max(left+gutter,Math.min(right-gutter-panel.offsetWidth,bounds.right-panel.offsetWidth))+"px";
  panel.style.top=(placeAbove ? bounds.top-gap-panel.offsetHeight : bounds.bottom+gap)+"px";
}

function showLocalPopover(panel,anchor) {
  closeLocalPopover(false);
  localPopover={panel,anchor};
  anchor.setAttribute("aria-expanded","true");
  panel.hidden=false;
  panel.showPopover?.();
  positionLocalPopover();
  panel.focus({preventScroll:true});
}

function setupLocalPopovers() {
  document.addEventListener("pointerdown",event=>{
    if (localPopover && !localPopover.panel.contains(event.target) && !localPopover.anchor.contains(event.target)) {
      closeLocalPopover(false);
    }
  });
  document.addEventListener("keydown",event=>{
    if (event.key==="Escape" && localPopover) {event.preventDefault();closeLocalPopover();}
  });
  window.addEventListener("scroll",event=>{
    if(localPopover?.panel.contains(event.target))return;
    positionLocalPopover();
  },{capture:true,passive:true});
  window.addEventListener("resize",positionLocalPopover);
  window.visualViewport?.addEventListener("resize",positionLocalPopover);
  window.visualViewport?.addEventListener("scroll",positionLocalPopover);
}
