/* So that shaders are compiled behind the loading screen and never again.

     retire(material, ...)     instead of material.dispose() for something that will be built anew: the last one of each kind is kept, and with it the
                               compiled program, which the graphics library throws away when nobody uses it any more
     lightUp(comp, scene)      before everything is drawn once: one picture without any mesh. The first picture of all is prepared before the lights
                               have been counted, and shadow materials would be compiled for a scene without light, and again later */
const kept = new Map();
export function retire(...L) { for (const m of L) { if (!m) continue; const k = m.type + m.customProgramCacheKey(), old = kept.get(k); kept.set(k, m); if (old && old !== m) old.dispose(); } }
export function lightUp(comp, scene) { const L = []; scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) { L.push(o); o.visible = false; } }); try { comp.render(); } finally { for (const o of L) o.visible = true; } }
