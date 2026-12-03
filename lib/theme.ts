/** Applies the saved theme before first paint, so pages never flash the wrong one. Same key as the viewer. */
export const THEME_SCRIPT =
  'try{var t=JSON.parse(localStorage.getItem("rl:theme"));if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}';
