// Ajouté au service worker d'Echo : afficher un rappel reçu, et ouvrir Echo quand on le touche.
// d.ouvrir (« cuisine/semaine ») : l'endroit d'Echo où mène le rappel, toujours « module/partie » en lettres
// (la même forme que dans src/lib/ouverture.ts).
const endroit = (x) => (typeof x === "string" && /^[a-z]{1,20}\/[a-z]{1,20}$/.test(x) ? x : "");
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* message vide */ }
  e.waitUntil(self.registration.showNotification(d.titre || "Echo", { body: d.texte || "", tag: d.tag, icon: "icon-192.png", badge: "icon-192.png", data: { ouvrir: endroit(d.ouvrir) } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const ouvrir = endroit(e.notification.data && e.notification.data.ouvrir);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
    // Echo est déjà ouvert : on le montre et on lui dit où aller. Sinon il s'ouvre à cette adresse.
    if (!l.length) return self.clients.openWindow(self.registration.scope + (ouvrir ? "#" + ouvrir : ""));
    if (ouvrir) l[0].postMessage({ echo: "ouvrir", ouvrir });
    return l[0].focus();
  }));
});
