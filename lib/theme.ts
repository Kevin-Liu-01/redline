/** Applies the saved theme before first paint, so pages never flash the wrong one. Same key as the viewer. */
export const THEME_SCRIPT =
  'try{var t=JSON.parse(localStorage.getItem("rl:theme"));if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}';

/** The reviewer's skin (plain, comic or mono), from ?skin= or the saved choice, before first paint. Same key as the viewer. */
export const SKIN_SCRIPT =
  'try{var k=new URLSearchParams(location.search).get("skin")||JSON.parse(localStorage.getItem("rl:skin"));if(k==="comic"||k==="mono")document.documentElement.dataset.skin=k}catch(e){}';
