// Ajouté au service worker d'Echo : afficher un rappel reçu, et ouvrir Echo quand on le touche.
// d.ouvrir (« cuisine/semaine ») : l'endroit d'Echo où mène le rappel, toujours « module/partie » en lettres
// (la même forme que dans src/lib/ouverture.ts).
const endroit = (x) => (typeof x === "string" && /^[a-z]{1,20}\/[a-z]{1,20}$/.test(x) ? x : "");
// Le message arrive au format « déclaratif » (notification : title, body, navigate), que l'iPhone récent affiche sans passer
// par ici, avec les anciens champs (titre, texte, tag, ouvrir) en plus : ce code ne sert qu'aux téléphones plus anciens.
const depuisAdresse = (url) => { try { return endroit(new URL(url).hash.slice(1)); } catch { return ""; } };
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* message vide */ }
  const n = d && typeof d.notification === "object" && d.notification ? d.notification : {};
  const titre = d.titre || n.title || "Echo", texte = d.texte || n.body || "", tag = d.tag || n.tag;
  const ouvrir = endroit(d.ouvrir) || depuisAdresse(n.navigate);
  e.waitUntil(self.registration.showNotification(titre, { body: texte, tag, icon: "icon-192.png", badge: "icon-192.png", data: { ouvrir } }));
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
