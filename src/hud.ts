// These elements are shared by every circuit. Compare against the live DOM
// so a track switch or restart never reuses another drive's cached value.
export function setText(node:Element,value:string){
  if(node.textContent!==value)node.textContent=value
}

export function setClass(node:HTMLElement,value:string){
  if(node.className!==value)node.className=value
}

export function setHidden(node:HTMLElement,value:boolean){
  if(node.hidden!==value)node.hidden=value
}
