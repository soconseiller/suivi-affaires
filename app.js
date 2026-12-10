/* Kalisud (suivi des affaires) — écrans
 * Application sans outil de construction : du HTML, du CSS et ce fichier.
 * Toutes les données passent par le programme Google (voir config.js).
 */
(function () {
  'use strict';

  const CFG = window.SUIVI_CONFIG || {};
  const $ = (s, el) => (el || document).querySelector(s);
  const S = { token: null, data: null, dossier: null };
  /** Module allumé dans Réglages > Modules (sans réglage : tout est allumé) */
  const modActif = (cle) => !S.data || !S.data.modulesActifs || S.data.modulesActifs.indexOf(cle) >= 0;

  /* ================================================================
   * OUTILS
   * ================================================================ */
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => (S.data && S.data.aujourdhui) || isoLocal(new Date());
  function isoLocal(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addDays(iso, n) {
    if (!iso) return '';
    const p = String(iso).slice(0, 10).split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2], 12);
    d.setDate(d.getDate() + Number(n || 0));
    return isoLocal(d);
  }
  function daysBetween(a, b) {
    const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((new Date(pb[0], pb[1] - 1, pb[2], 12) - new Date(pa[0], pa[1] - 1, pa[2], 12)) / 864e5);
  }
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  function fr(iso, avecJour) {
    if (!iso) return '';
    const s = String(iso);
    const p = s.slice(0, 10).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return esc(s);
    const d = new Date(p[0], p[1] - 1, p[2], 12);
    const base = p[2] + ' ' + MOIS[p[1] - 1] + (p[0] !== new Date().getFullYear() ? ' ' + p[0] : '');
    const heure = s.length > 10 ? ' à ' + s.slice(11, 16).replace(':', 'h') : '';
    return (avecJour ? JOURS[d.getDay()] + ' ' : '') + base + heure;
  }
  function relatif(iso) {
    if (!iso) return '';
    const n = daysBetween(today(), iso.slice(0, 10));
    if (n === 0) return "aujourd'hui";
    if (n === 1) return 'demain';
    if (n === -1) return 'hier';
    return n > 0 ? 'dans ' + n + ' jours' : 'il y a ' + (-n) + ' jours';
  }
  const ETAPES = () => (S.data && S.data.etapes) || {};
  const mailCfg = (cle) => (S.data.mails || []).find((m) => m.cle === cle) || {};
  const delai = (cle) => Number(mailCfg(cle).delaiJours || 0);
  // Chantier par tranches : le nom de la tranche suit le nom du client partout (listes, fiches, fenêtres)
  const nomClient = (d) => (d.client || d.titreRdv || 'Sans nom') + (d.trancheNom ? ' – ' + d.trancheNom : '');
  const nomChantier = (d) => d.chantier || nomClient(d);
  const parId = (id) => S.data.dossiers.find((d) => d.id === id);
  const estAdmin = () => S.data && S.data.user.role === 'admin';
  const ouvert = (d) => d && ['facture', 'refuse', 'ignore'].indexOf(d.etape) < 0;
  const nomUser = (email) => {
    const u = (S.data.users || []).find((x) => x.email === email);
    return u ? (u.nom || u.email) : email;
  };

  /** Étape précédente (mêmes règles que le programme Google) */
  function etapePrec(d) {
    const aDesCommandes = S.data.commandes.some((c) => c.dossierId === d.id);
    return {
      devis_envoye: 'devis_a_faire', commande: 'devis_envoye', materiel: 'commande',
      planifie: aDesCommandes ? 'materiel' : 'commande', en_cours: 'planifie', termine: 'en_cours',
      facture: 'termine', refuse: 'devis_envoye', ignore: 'devis_a_faire'
    }[d.etape] || null;
  }
  const btnRetour = (d) => etapePrec(d)
    ? '<button class="btn ghost" data-act="retour" data-id="' + d.id + '" title="Revenir à « ' + esc(ETAPES()[etapePrec(d)]) + ' »">↩ Étape précédente</button>' : '';

  /* Interventions planifiées */
  const LIB_CRENEAU = { journee: 'Journée', matin: 'Matin', apres_midi: 'Après-midi' };
  const interventionsDe = (id) => (S.data.interventions || []).filter((x) => x.dossierId === id)
    .sort((a, b) => (a.date + (a.creneau === 'apres_midi' ? 2 : 1) < b.date + (b.creneau === 'apres_midi' ? 2 : 1) ? -1 : 1));
  /** Jours d'une période : premier et dernier jour avec leur créneau, journées entières entre les deux */
  function joursPeriode(x) {
    const fin = x.dateFin && x.dateFin >= x.date ? x.dateFin : x.date;
    const out = [];
    for (let j = x.date, n = 0; j <= fin && n < 90; j = addDays(j, 1), n++) {
      out.push({ date: j, creneau: j === x.date ? (x.creneau || 'journee') : j === fin ? (x.creneauFin || 'journee') : 'journee' });
    }
    return out;
  }
  const minus = (c) => LIB_CRENEAU[c].toLowerCase();
  function libellePeriode(x) {
    const j = joursPeriode(x);
    if (j.length === 1) return fr(x.date, true) + ' (' + minus(j[0].creneau) + ')';
    return 'du ' + fr(x.date, true) + ' (' + minus(j[0].creneau) + ') au ' + fr(j[j.length - 1].date, true) + ' (' + minus(j[j.length - 1].creneau) + ')';
  }
  /** Résumé des périodes ; à défaut, les dates de début et de fin */
  function datesChantier(d) {
    const its = interventionsDe(d.id);
    if (its.length) return its.map(libellePeriode).join(' · ');
    return d.dateDebut ? fr(d.dateDebut, true) + (d.dateFin && d.dateFin !== d.dateDebut ? ' → ' + fr(d.dateFin, true) : '') : '';
  }
  function listeInterventions(its) {
    return '<ul class="mini-list interv">' + its.map((x) => {
      const j = joursPeriode(x);
      const fin = j[j.length - 1].date;
      return '<li style="display:block"><div><strong>' + libellePeriode(x).replace(/^du /, 'Du ') + '</strong>' +
        (j.length > 1 ? ' <span class="pill grey">' + j.length + ' jours</span>' : '') +
        (fin < today() ? ' <span class="muted small">passée</span>' : '') + '</div>' +
        (x.travaux ? '<div class="small" style="margin-top:4px;white-space:pre-line">' + esc(x.travaux) + '</div>' : '<div class="small muted">Travaux non précisés</div>') +
        '</li>';
    }).join('') + '</ul>';
  }
  /** Ce qui n'est pas encore validé avant de planifier */
  function etapesManquantes(d) {
    const manque = [];
    if (['devis_a_faire', 'devis_envoye', 'refuse', 'ignore'].indexOf(d.etape) >= 0) manque.push('Le devis n\'est pas validé par le client.');
    const cmds = S.data.commandes.filter((c) => c.dossierId === d.id);
    if (!cmds.length) manque.push('Le matériel n\'est pas commandé.');
    cmds.filter((c) => c.arcControle !== 'oui').forEach((c) => manque.push((c.arcControle === 'nc' ? 'ARC non conforme : ' : 'ARC non contrôlé : ') + c.fournisseur + '.'));
    cmds.filter((c) => c.receptionStatut !== 'conforme').forEach((c) => manque.push('Réception non validée conforme : ' + c.fournisseur + '.'));
    return manque;
  }

  function pillEtape(d) {
    const cls = { devis_a_faire: 'amber', termine: 'amber', facture: 'green', refuse: 'red', ignore: 'grey' }[d.etape] || '';
    return '<span class="pill ' + cls + '">' + esc(ETAPES()[d.etape] || d.etape) + '</span>';
  }

  /* Retards (mêmes règles que les mails) */
  /* Réception du matériel (une par commande fournisseur) */
  const LIB_RECEP = { '': 'À réceptionner', conforme: 'Reçu conforme', non_conforme: 'Non conforme', partielle: 'Reçu en partie' };
  const recepOuverte = (c) => c.receptionStatut !== 'conforme';
  function pillRecep(c) {
    const st = c.receptionStatut || '';
    const cls = { conforme: 'green', non_conforme: 'red', partielle: 'amber' }[st] || (c.dateLivraison && c.dateLivraison <= today() ? 'amber' : 'grey');
    return '<span class="pill ' + cls + '">' + LIB_RECEP[st] + '</span>';
  }
  /* Contrôle de l'ARC : à contrôler, conforme, non conforme, corrigé à recontrôler */
  function pillArc(c) {
    if (c.arcControle === 'oui') return '<span class="pill green">ARC conforme</span>';
    if (c.arcControle === 'nc') return '<span class="pill red">ARC non conforme</span>';
    if (c.arcMotif) return '<span class="pill amber">ARC corrigé à recontrôler</span>';
    return '<span class="pill grey">ARC à contrôler</span>';
  }
  const detailArcNc = (c) => c.arcControle === 'nc'
    ? 'Motif : ' + esc(c.arcMotif) + ' · correction demandée le ' + fr(c.arcDemande) : '';
  const btnArc = (c, cls) => c.arcControle === 'oui' ? '' : '<button class="btn ' + (cls || 'primary') + '" data-act="ctrlArc" data-id="' + c.id + '">Contrôler l\'ARC</button>';
  const btnPdfArc = (c, dossierId) => '<label class="btn ghost">' + (c.arcControle === 'nc' ? 'Joindre l\'ARC corrigé' : c.arcFichier ? 'Remplacer le PDF' : 'Joindre le PDF') +
    '<input type="file" accept="application/pdf,image/*" hidden data-upload="arc" data-cmd="' + c.id + '" data-dossier="' + dossierId + '"></label>';
  const btnRecep = (c, cls) => '<button class="btn ' + (cls || 'primary') + '" data-act="reception" data-id="' + c.id + '">' +
    (c.receptionStatut === 'non_conforme' || c.receptionStatut === 'partielle' ? 'Nouvelle réception' : 'Valider la réception') + '</button>';

  const enRetard = {
    devis: (d) => d.etape === 'devis_a_faire' && (d.reviserDue ? d.reviserDue <= today() : d.dateRdv && addDays(d.dateRdv, delai('devis_a_faire')) <= today()),
    relance: (d) => d.etape === 'devis_envoye' && d.prochaineRelance && d.prochaineRelance <= today(),
    materiel: (d) => d.etape === 'commande' && d.dateValidation && addDays(d.dateValidation, delai('commande_materiel')) <= today(),
    arc: (c) => c.arcControle === 'nc' ? !!c.arcDemande && addDays(c.arcDemande, delai('arc_nc_relance')) <= today()
      : c.arcControle !== 'oui' && c.dateCommande && addDays(c.dateCommande, delai('arc')) <= today(),
    reception: (c) => recepOuverte(c) && c.dateLivraison && addDays(c.dateLivraison, delai('reception')) <= today()
  };

  /* ================================================================
   * DIALOGUE AVEC LE PROGRAMME GOOGLE
   * ================================================================ */
  let enCours = 0;
  function chargement(on) {
    enCours += on ? 1 : -1;
    $('#loader').hidden = enCours <= 0;
  }

  async function api(action, data) {
    chargement(true);
    try {
      const res = await fetch(CFG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: S.token, action: action, data: data || {} }),
        redirect: 'follow'
      });
      const out = await res.json();
      if (!out.ok) {
        if (out.code === 'NON_CONNECTE' || out.code === 'ACCES_REFUSE') {
          deconnecter(out.error);
        }
        if (out.code === 'HORS_HORAIRES') montrerFerme(out.error);
        const e = new Error(out.error || 'Erreur inconnue');
        e.code = out.code;
        e.serveur = true;
        throw e;
      }
      return out.data;
    } catch (e) {
      if (!e.code && !e.serveur) e.message = "Le programme Google ne répond pas. Vérifiez votre connexion internet. (" + e.message + ')';
      throw e;
    } finally {
      chargement(false);
    }
  }

  /** Action qui modifie les données : renvoie l'état à jour */
  async function agir(action, data, message) {
    const d = await api(action, data);
    if (d && d.dossiers) S.data = d;
    if (message) toast(message);
    return d;
  }

  /* ================================================================
   * CONNEXION GOOGLE
   * ================================================================ */
  function lireJeton(t) {
    try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; }
  }
  function jetonValide(t) {
    const p = t && lireJeton(t);
    return p && p.exp * 1000 > Date.now() + 60000;
  }
  function stocker(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { /* stockage indisponible */ } }
  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function initGoogle() {
    if (!window.google || !google.accounts || !google.accounts.id) { setTimeout(initGoogle, 200); return; }
    google.accounts.id.initialize({
      client_id: CFG.CLIENT_ID,
      callback: (r) => { S.token = r.credential; stocker('sa_token', r.credential); demarrer(); },
      auto_select: true,
      cancel_on_tap_outside: false
    });
    google.accounts.id.renderButton($('#gbtn'), { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'fr' });
    google.accounts.id.prompt();
  }

  function montrerConnexion(msg) {
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#login-msg').textContent = msg || '';
    initGoogle();
  }

  /** Écran « appli fermée » : hors des horaires de travail de la personne */
  function montrerFerme(msg) {
    $('#app').hidden = true;
    $('#login').hidden = true;
    $('#ferme').hidden = false;
    $('#ferme-msg').textContent = msg || 'L\'appli est fermée en dehors des horaires de travail.';
    $('#ferme-retry').onclick = () => { $('#ferme').hidden = true; demarrer(); };
    $('#ferme-out').onclick = () => { $('#ferme').hidden = true; deconnecter(); };
  }

  function deconnecter(msg) {
    S.token = null;
    stocker('sa_token', null);
    if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
    montrerConnexion(msg);
  }

  async function demarrer() {
    $('#login').hidden = true;
    try {
      S.data = await api('boot');
      $('#app').hidden = false;
      enregistrerSW().then(rafraichirJeton).catch(() => {});
      if (!location.hash || location.hash === '#') {
        location.hash = '#/';
      } else {
        afficher();
      }
    } catch (e) {
      if (e.code !== 'NON_CONNECTE' && e.code !== 'ACCES_REFUSE' && e.code !== 'HORS_HORAIRES') montrerConnexion(e.message);
    }
  }

  /* ================================================================
   * NAVIGATION
   * ================================================================ */
  function compteurs() {
    const ds = S.data.dossiers, cs = S.data.commandes, fs = S.data.factures;
    const dOuverts = ds.filter(ouvert);
    const arcs = cs.filter((c) => c.arcControle !== 'oui' && ouvert(parId(c.dossierId)));
    return {
      devis: ds.filter((d) => d.etape === 'devis_a_faire').length,
      devisRetard: ds.filter(enRetard.devis).length,
      relances: ds.filter((d) => d.etape === 'devis_envoye').length,
      relancesDues: ds.filter(enRetard.relance).length,
      materiel: ds.filter((d) => d.etape === 'commande').length,
      materielRetard: ds.filter(enRetard.materiel).length,
      arc: arcs.length,
      arcRetard: arcs.filter(enRetard.arc).length,
      receptions: S.data.commandes.filter((c2) => ouvert(parId(c2.dossierId)) && recepOuverte(c2) && c2.dateLivraison && c2.dateLivraison <= today()).length,
      receptionsRetard: S.data.commandes.filter((c2) => ouvert(parId(c2.dossierId)) && (enRetard.reception(c2) || c2.receptionStatut === 'non_conforme')).length,
      aPlanifier: dOuverts.filter((d) => ['commande', 'materiel'].indexOf(d.etape) >= 0 && !d.dateDebut).length,
      enCours: ds.filter((d) => d.etape === 'en_cours' && (Number(d.avancement) || 0) < 100).length,
      planifies: dOuverts.filter((d) => ['planifie', 'en_cours'].indexOf(d.etape) >= 0 || (d.dateDebut && ['commande', 'materiel'].indexOf(d.etape) >= 0)).length,
      factures: fs.filter((f) => f.faite !== 'oui' && parId(f.dossierId)).length,
      conges: (S.data.conges || []).filter((x) => x.statut === 'demande').length,
      jourNonDeclare: !(S.data.pointages || []).some((p) => p.email === S.data.user.email && p.date === today()) && jourTravaille(today()) &&
        !congeDuJour(S.data.user.email, today())
    };
  }

  function dessinerMenu(route) {
    const c = compteurs();
    const MOD_LIEN = { '#/devis': 'devis', '#/relances': 'devis', '#/valides': 'devis', '#/commandes': 'commandes', '#/planning': 'chantiers', '#/facturer': 'chantiers', '#/terrain': 'chantiers',
      '#/journee': 'equipe', '#/equipe': 'equipe', '#/conges': 'equipe', '#/trajets': 'equipe', '#/telephone': 'notifs' };
    const lien = (href, label, n, late) => (MOD_LIEN[href] && !modActif(MOD_LIEN[href])) ? '' :
      '<a href="' + href + '" class="' + (route === href ? 'active' : '') + '">' + label +
      (n ? '<span class="badge' + (late ? ' late' : '') + '">' + n + '</span>' : '') + '</a>';
    const u = S.data.user;
    const savATraiter = (S.data.sav || []).filter((x) => x.statut === 'a_traiter');
    const lienSav = modActif('sav') ? lien('#/sav', 'SAV', savATraiter.length, savATraiter.some((x) => x.urgence === 'bloquant')) : '';
    $('#nav').innerHTML =
      '<div class="nav-brand"><img src="logo-kalisud.svg" alt="Kalisud – menuiserie alu &amp; pvc"><span>Suivi des affaires</span></div>' +
      (!estAdmin()
        ? lien('#/', 'Tableau de bord') + lien('#/journee', 'Ma journée', c.jourNonDeclare ? '!' : '', true) + lien('#/conges', 'Mes absences') +
          lien('#/terrain', 'Infos chantiers') + lienSav + lien('#/trajets', 'Mes trajets (PDF)') + lien('#/telephone', 'Mon téléphone') +
          '<div class="nav-user">' + esc(u.nom || u.email) + '<br><button type="button" data-act="logout">Se déconnecter</button>' + choixTheme() +
          '<div style="margin-top:10px;font-size:11px;opacity:.6">par So Conseiller</div></div>'
        : '') + (!estAdmin() ? '' :
      lien('#/', 'Tableau de bord') +
      lien('#/devis', 'Devis à faire', c.devis, c.devisRetard) +
      lien('#/relances', 'Relances clients', c.relancesDues || '', c.relancesDues) +
      lien('#/valides', 'Devis validés') +
      lien('#/commandes', 'Commandes', c.materiel + (modActif('arc') ? c.arc : 0) + c.receptions, c.materielRetard + (modActif('arc') ? c.arcRetard : 0) + c.receptionsRetard) +
      lien('#/planning', 'Planning', c.aPlanifier, false) +
      lien('#/facturer', 'À facturer', c.factures, c.factures) +
      lien('#/archives', 'Archives') +
      lienSav +
      '<div class="nav-sep"></div>' +
      lien('#/terrain', 'Infos chantiers') +
      (faitChantiers((S.data.users || []).find((x) => x.email === u.email) || u) ? lien('#/journee', 'Ma journée', c.jourNonDeclare ? '!' : '', true) : '') +
      lien('#/equipe', 'Équipe et présences') +
      lien('#/conges', 'Congés et absences', c.conges, c.conges) +
      lien('#/trajets', 'Trajets (PDF)') +
      lien('#/assistant', '🎙️ Assistant IA') +
      lien('#/telephone', 'Mon téléphone') +
      lien('#/reglages', 'Réglages') +
      '<div class="nav-user">' + esc(u.nom || u.email) + '<br><button type="button" data-act="logout">Se déconnecter</button>' + choixTheme() +
      '<div style="margin-top:10px;font-size:11px;opacity:.6">par So Conseiller</div></div>');
  }

  /** Clair, sombre ou comme le téléphone (gardé sur cet appareil) */
  function choixTheme() {
    const t = self.KALISUD_THEME ? self.KALISUD_THEME.choix() : 'clair';
    return '<div class="theme-choix" role="group" aria-label="Thème de l\'appli">' +
      [['clair', '☀️ Clair'], ['sombre', '🌙 Sombre'], ['auto', 'Auto']].map((x) => '<button type="button" data-act="theme" data-t="' + x[0] + '" aria-pressed="' + (t === x[0]) + '"' + (x[0] === 'auto' ? ' title="Comme le réglage du téléphone"' : '') + '>' + x[1] + '</button>').join('') + '</div>' +
      '<div style="margin-top:8px;font-size:11px;opacity:.7"><a href="/conditions" style="color:inherit">Conditions</a> · <a href="/confidentialite" style="color:inherit">Confidentialité</a></div>';
  }

  function fermerMenu() {
    $('#nav').classList.remove('open');
    $('#nav-scrim').classList.remove('open');
    $('#menu-btn').setAttribute('aria-expanded', 'false');
  }

  async function afficher() {
    if (!S.data) return;
    fermerMenu();
    const h = location.hash.replace(/^#/, '') || '/';
    const parts = h.split('/').filter(Boolean);
    const route = '#/' + (parts[0] || '');
    dessinerMenu(route);
    const main = $('#main');
    try {
      let html;
      const MOD_PAGE = { devis: 'devis', relances: 'devis', valides: 'devis', commandes: 'commandes', planning: 'chantiers', facturer: 'chantiers', terrain: 'chantiers',
        journee: 'equipe', equipe: 'equipe', conges: 'equipe', trajets: 'equipe', telephone: 'notifs', sav: 'sav' };
      const modPage = MOD_PAGE[parts[0]];
      if (modPage && !modActif(modPage)) html = '<div class="empty">Cette partie de l\'appli est éteinte. <a href="#/">Retour au tableau de bord</a>' + (estAdmin() ? ' · <a href="#/reglages">Réglages › Modules</a>' : '') + '</div>';
      else switch (parts[0] || '') {
        case '': html = estAdmin() ? vueAccueil() : vueTableauTech(); break;
        case 'journee': html = vueJournee(parts[1], parts[2] ? decodeURIComponent(parts[2]) : ''); break;
        case 'conges': html = vueConges(); break;
        case 'trajets': html = vueTrajets(); break;
        case 'equipe': html = estAdmin() ? vueEquipe(parts[1]) : '<div class="empty">Réservé aux administrateurs.</div>'; break;
        case 'devis': html = vueDevis(); break;
        case 'relances': html = vueRelances(); break;
        case 'commandes': html = vueCommandes(); break;
        case 'planning': html = vuePlanning(); break;
        case 'facturer': html = vueFacturer(); break;
        case 'archives': html = vueArchives(); break;
        case 'valides': html = estAdmin() ? vueValides() : '<div class="empty">Réservé aux administrateurs.</div>'; break;
        case 'reglages': html = estAdmin() ? vueReglages() : '<div class="empty">Réservé aux administrateurs.</div>'; break;
        case 'telephone': html = vueTelephone(); break;
        case 'assistant': html = estAdmin() ? vueAssistant() : '<div class="empty">Réservé aux administrateurs.</div>'; break;
        case 'sav': html = !modActif('sav') ? '<div class="empty">Le SAV n\'est pas activé (Réglages &gt; Modules).</div>' : parts[1] ? vueSavFiche(parts[1]) : vueSav(); break;
        case 'terrain':
          if (parts[1]) { await chargerDossier(parts[1]); html = vueTerrainChantier(); } else html = vueTerrain();
          break;
        case 'dossier':
          await chargerDossier(parts[1]); html = vueDossier(); break;
        default: html = '<div class="empty">Page introuvable. <a href="#/">Retour au tableau de bord</a></div>';
      }
      const banniere = S.data.reglages.modeTest === 'oui'
        ? '<div class="test-banner"><strong>Mode test.</strong> Tous les mails partent vers ' + esc(S.data.reglages.emailTest || 'l\'adresse de test') +
          ' et l\'agenda n\'est pas lu automatiquement. ' + (estAdmin() ? '<a href="#/reglages">Changer dans les réglages</a>' : '') + '</div>'
        : '';
      main.innerHTML = banniere + html;
      apresAffichage(parts[0] || '');
    } catch (e) {
      main.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
    }
  }

  async function chargerDossier(id) {
    S.dossier = await api('dossier', { id: id });
  }

  async function rafraichir(msg) {
    S.data = await api('boot');
    await afficher();
    if (msg) toast(msg);
  }

  /* ================================================================
   * MON TÉLÉPHONE : installation de l'appli et notifications (Firebase)
   * ================================================================ */
  const FB = window.SUIVI_FIREBASE || {};
  const fbPret = () => FB.config && FB.config.apiKey && FB.config.apiKey !== 'A_REMPLIR' && FB.vapidKey && FB.vapidKey !== 'A_REMPLIR';
  const estIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const estInstallee = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitationInstall = e; });

  let swEnreg = null;
  async function enregistrerSW() {
    if (!('serviceWorker' in navigator)) return null;
    if (swEnreg) return swEnreg;
    const url = '/firebase-messaging-sw.js' + (fbPret() ? '?cfg=' + encodeURIComponent(JSON.stringify(FB.config)) : '');
    swEnreg = await navigator.serviceWorker.register(url, { scope: '/' });
    return swEnreg;
  }
  function chargerScript(src) {
    return new Promise((ok, ko) => {
      if (document.querySelector('script[src="' + src + '"]')) { ok(); return; }
      const sc = document.createElement('script');
      sc.src = src; sc.onload = ok; sc.onerror = () => ko(new Error('Chargement impossible : ' + src));
      document.head.appendChild(sc);
    });
  }
  let messagerie = null;
  async function firebaseMessagerie() {
    if (messagerie) return messagerie;
    await chargerScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
    await chargerScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    if (!(await firebase.messaging.isSupported())) throw new Error('Ce navigateur ne peut pas recevoir de notifications.' + (estIOS() ? ' Sur iPhone, installez d\'abord l\'appli sur l\'écran d\'accueil (iOS 16.4 ou plus récent).' : ''));
    if (!firebase.apps.length) firebase.initializeApp(FB.config);
    messagerie = firebase.messaging();
    // Appli ouverte : la notification s'affiche quand même, en bas de l'écran et dans le téléphone
    messagerie.onMessage((p) => {
      const d = p.data || {};
      const titre = (p.notification && p.notification.title) || d.titre || 'Kalisud';
      const texte = (p.notification && p.notification.body) || d.texte || '';
      toast(titre + (texte ? ' — ' + texte : ''));
      if (swEnreg && Notification.permission === 'granted') {
        swEnreg.showNotification(titre, { body: texte, icon: '/icon-192.png', data: { lien: d.lien || '/' } });
      }
    });
    return messagerie;
  }
  const nomAppareil = () => {
    const ua = navigator.userAgent;
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'PC Windows' : 'Appareil';
    return os + (estInstallee() ? ' (appli)' : ' (navigateur)');
  };
  const monJeton = () => lire('sa_push_token');

  async function activerNotifications() {
    if (!fbPret()) throw new Error('Les notifications ne sont pas encore configurées (fichier firebase-config.js).');
    if (estIOS() && !estInstallee()) throw new Error('Sur iPhone, installez d\'abord l\'appli sur l\'écran d\'accueil, puis ouvrez-la depuis son icône.');
    if (!('Notification' in window)) throw new Error('Ce navigateur ne peut pas recevoir de notifications.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Les notifications ont été refusées. Autorisez-les dans les réglages du téléphone, rubrique Notifications, puis réessayez.');
    const reg = await enregistrerSW();
    const m = await firebaseMessagerie();
    const token = await m.getToken({ vapidKey: FB.vapidKey, serviceWorkerRegistration: reg });
    if (!token) throw new Error('Firebase n\'a pas fourni d\'identifiant pour cet appareil.');
    await agir('enregistrerAppareil', { token, appareil: nomAppareil() }, 'Notifications activées sur cet appareil');
    stocker('sa_push_token', token);
  }
  async function desactiverNotifications() {
    const t = monJeton();
    if (t) {
      try { const m = await firebaseMessagerie(); await m.deleteToken(); } catch (e) { /* déjà retiré */ }
      await agir('retirerAppareil', { token: t }, 'Notifications désactivées sur cet appareil');
    }
    stocker('sa_push_token', null);
  }
  /** Au démarrage : si les notifications sont actives ici, on garde l'identifiant à jour */
  async function rafraichirJeton() {
    try {
      if (!fbPret() || !monJeton() || !('Notification' in window) || Notification.permission !== 'granted') return;
      const reg = await enregistrerSW();
      const m = await firebaseMessagerie();
      const token = await m.getToken({ vapidKey: FB.vapidKey, serviceWorkerRegistration: reg });
      if (token && (token !== monJeton() || !(S.data.mesAppareils || []).some((a) => a.token === token))) {
        await api('enregistrerAppareil', { token, appareil: nomAppareil() });
        stocker('sa_push_token', token);
      }
    } catch (e) { /* silencieux : la page « Mon téléphone » affichera l'état */ }
  }

  function vueTelephone() {
    const u = S.data.user;
    const canal = u.canal || 'mail';
    const actifIci = !!monJeton() && ('Notification' in window) && Notification.permission === 'granted';
    const refuse = ('Notification' in window) && Notification.permission === 'denied';
    let install;
    if (estInstallee()) install = '<p><span class="pill green">Installée</span> L\'appli est installée sur cet appareil.</p>';
    else if (estIOS()) {
      install = '<ol class="etapes-tel"><li>Ouvrez cette page dans <strong>Safari</strong>.</li>' +
        '<li>Touchez le bouton <strong>Partager</strong> (le carré avec une flèche vers le haut).</li>' +
        '<li>Choisissez <strong>« Sur l\'écran d\'accueil »</strong>, puis <strong>Ajouter</strong>.</li>' +
        '<li>Ouvrez l\'appli <strong>depuis sa nouvelle icône</strong>, puis revenez sur « Mon téléphone ».</li></ol>' +
        '<p class="muted small">Il faut iOS 16.4 ou plus récent pour recevoir les notifications.</p>';
    } else {
      install = (invitationInstall ? '<button class="btn primary" data-act="installer">Installer l\'appli</button>' :
        '<ol class="etapes-tel"><li>Dans <strong>Chrome</strong>, touchez le menu <strong>⋮</strong> en haut à droite.</li>' +
        '<li>Choisissez <strong>« Installer l\'application »</strong> (ou « Ajouter à l\'écran d\'accueil »).</li>' +
        '<li>Ouvrez l\'appli depuis sa nouvelle icône.</li></ol>');
    }
    let notif;
    if (!fbPret()) notif = '<p class="muted">Les notifications ne sont pas encore configurées par l\'administrateur.</p>';
    else if (!S.data.pushPret) notif = '<p class="muted">Presque prêt : la clé Firebase n\'est pas encore enregistrée dans le programme Google (voir le guide).</p>';
    else if (actifIci) {
      notif = '<p><span class="pill green">Activées</span> Cet appareil reçoit les notifications.</p>' +
        '<div class="actions"><button class="btn primary" data-act="notifTest">M\'envoyer une notification d\'essai</button>' +
        '<button class="btn" data-act="notifOff">Désactiver sur cet appareil</button></div>';
    } else if (refuse) {
      notif = '<p><span class="pill red">Bloquées</span> Les notifications sont bloquées pour cette appli. Autorisez-les dans les réglages du téléphone (Notifications → Kalisud), puis revenez ici.</p>';
    } else {
      notif = '<p class="muted">Cet appareil ne reçoit pas encore les notifications.</p>' +
        '<button class="btn primary big" data-act="notifOn"' + (estIOS() && !estInstallee() ? ' disabled' : '') + '>Activer les notifications sur cet appareil</button>' +
        (estIOS() && !estInstallee() ? '<p class="muted small">Installez d\'abord l\'appli (étape 1).</p>' : '');
    }
    const appareils = S.data.mesAppareils || [];
    return '<div class="page-head"><div><h1>Mon téléphone</h1><p>Installez l\'appli et recevez vos rappels en notification.</p></div></div>' +
      '<div class="card"><h2>1. Installer l\'appli sur ce téléphone</h2>' + install + '</div>' +
      '<div class="card"><h2>2. Notifications sur cet appareil</h2>' + notif + '</div>' +
      '<div class="card"><h2>3. Comment je reçois mes rappels</h2>' +
      '<div class="choices" role="radiogroup" aria-label="Canal">' + [['mail', 'Mail'], ['tel', 'Téléphone'], ['both', 'Les deux']].map((c) =>
        '<label><input type="radio" name="canal" value="' + c[0] + '"' + (canal === c[0] ? ' checked' : '') + ' data-canal><span>' + c[1] + '</span></label>').join('') + '</div>' +
      '<p class="muted small" style="margin:0">Si aucun appareil n\'a les notifications activées, vous recevez toujours le mail. Le récapitulatif de la semaine arrive toujours par mail.</p></div>' +
      (appareils.length ? '<div class="card"><h2>Mes appareils</h2><ul class="mini-list">' + appareils.map((a) =>
        '<li><span>' + esc(a.appareil || 'Appareil') + (a.token === monJeton() ? ' <span class="pill">cet appareil</span>' : '') + '</span><span class="muted small">depuis le ' + fr(a.date) + '</span></li>').join('') + '</ul></div>' : '');
  }

  /* ================================================================
   * TABLEAU DE BORD
   * ================================================================ */
  function vueAccueil() {
    const c = compteurs();
    const ds = S.data.dossiers;
    const t = today();
    const u = S.data.user;
    const stat = (href, n, label, late, lateLabel) =>
      '<a class="stat" href="' + href + '"><div class="n">' + n + '</div><div class="l">' + label + '</div>' +
      (late ? '<div class="late">' + late + ' ' + lateLabel + '</div>' : '<div class="ok">à jour</div>') + '</a>';

    // Ce qui est en retard
    const retards = [];
    ds.filter(enRetard.devis).forEach((d) => retards.push({ d, txt: 'Devis à faire', date: d.dateRdv, quand: 'rdv ' + fr(d.dateRdv) }));
    ds.filter(enRetard.relance).forEach((d) => retards.push({ d, txt: 'Client à relancer', date: d.prochaineRelance, quand: 'prévu ' + fr(d.prochaineRelance) }));
    ds.filter(enRetard.materiel).forEach((d) => retards.push({ d, txt: 'Matériel à commander', date: d.dateValidation, quand: 'validé ' + fr(d.dateValidation) }));
    S.data.commandes.filter((c2) => enRetard.arc(c2) && ouvert(parId(c2.dossierId))).forEach((c2) =>
      retards.push({ d: parId(c2.dossierId), txt: 'ARC à contrôler (' + c2.fournisseur + ')', date: c2.dateCommande, quand: 'commandé ' + fr(c2.dateCommande) }));
    S.data.commandes.filter((c2) => ouvert(parId(c2.dossierId)) && (enRetard.reception(c2) || c2.receptionStatut === 'non_conforme')).forEach((c2) =>
      retards.push({ d: parId(c2.dossierId), txt: (c2.receptionStatut === 'non_conforme' ? 'Réception non conforme (' : 'Réception à valider (') + c2.fournisseur + ')', date: c2.dateLivraison, quand: 'attendu ' + fr(c2.dateLivraison) }));
    S.data.factures.filter((f) => f.faite !== 'oui' && parId(f.dossierId)).forEach((f) =>
      retards.push({ d: parId(f.dossierId), txt: f.type === 'finale' ? 'Facture finale à faire' : 'Facture intermédiaire ' + f.pourcentage + ' %', date: f.dateDemande, quand: 'demandée ' + fr(f.dateDemande) }));
    retards.sort((a, b) => (a.date < b.date ? -1 : 1));

    // Cette semaine
    const fin = addDays(t, 7);
    const semaine = [];
    S.data.commandes.forEach((c2) => {
      const d = parId(c2.dossierId);
      if (ouvert(d) && recepOuverte(c2) && c2.dateLivraison >= t && c2.dateLivraison <= fin) semaine.push({ date: c2.dateLivraison, d, txt: 'Livraison ' + c2.fournisseur });
    });
    ds.filter(ouvert).forEach((d) => {
      const its = interventionsDe(d.id);
      if (its.length) its.forEach((x) => joursPeriode(x).filter((j) => j.date >= t && j.date <= fin)
        .forEach((j) => semaine.push({ date: j.date, d, txt: 'Intervention (' + minus(j.creneau) + ')' })));
      else if (d.dateDebut && d.dateDebut >= t && d.dateDebut <= fin) semaine.push({ date: d.dateDebut, d, txt: 'Début de chantier' });
    });
    semaine.sort((a, b) => (a.date < b.date ? -1 : 1));

    // Taux de signature
    const taux = (debut) => {
      const envoyes = ds.filter((d) => d.dateDevis && d.dateDevis >= debut && d.etape !== 'ignore');
      const valides = envoyes.filter((d) => ['devis_a_faire', 'devis_envoye', 'refuse', 'ignore'].indexOf(d.etape) < 0);
      return { n: envoyes.length, v: valides.length, pct: envoyes.length ? Math.round((100 * valides.length) / envoyes.length) : null };
    };
    const tm = taux(t.slice(0, 8) + '01'), ta = taux(t.slice(0, 4) + '-01-01');

    // Motifs de refus
    const motifs = {};
    ds.filter((d) => d.etape === 'refuse').forEach((d) => { const m = d.motifRefus || 'Non précisé'; motifs[m] = (motifs[m] || 0) + 1; });
    const maxM = Math.max(1, ...Object.values(motifs));
    const motifsHtml = Object.keys(motifs).length
      ? '<div class="bars">' + Object.keys(motifs).sort((a, b) => motifs[b] - motifs[a]).map((m) =>
        '<div class="bar-row"><span>' + esc(m) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round((100 * motifs[m]) / maxM) + '%"></div></div><span class="v">' + motifs[m] + '</span></div>').join('') + '</div>'
      : '<p class="muted small">Aucun devis refusé pour l\'instant.</p>';

    // Un chantier à 100 % compte comme terminé : il n'est plus dans la liste
    const chantiers = ds.filter((d) => (d.etape === 'en_cours' || d.etape === 'planifie') && (Number(d.avancement) || 0) < 100).sort((a, b) => ((a.dateDebut || 'z') < (b.dateDebut || 'z') ? -1 : 1));

    const h = new Date().getHours();
    return '<div class="page-head"><div><h1>' + (h < 18 ? 'Bonjour' : 'Bonsoir') + ' ' + esc((u.nom || '').split(' ')[0]) + '</h1>' +
      '<p>' + fr(t, true) + ' · ' + ds.filter(ouvert).length + ' dossiers ouverts</p></div>' +
      '<div class="actions">' + boutonSav() + '<button class="btn" data-act="nouveau">+ Nouveau dossier</button><button class="btn" data-act="scan">Lire l\'agenda maintenant</button></div></div>' +
      '<div class="loupe"><svg class="loupe-ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input type="search" id="loupe" placeholder="Rechercher un dossier : client, chantier, n° de devis ou de commande, document…" autocomplete="off" aria-label="Rechercher un dossier">' +
      '<div id="loupe-res" class="loupe-res" hidden></div></div>' +
      '<div class="stats">' +
      stat('#/devis', c.devis, 'Devis à faire', c.devisRetard, 'en retard') +
      stat('#/relances', c.relances, 'Devis en attente', c.relancesDues, 'à relancer') +
      stat('#/commandes', c.materiel, 'Matériel à commander', c.materielRetard, 'en retard') +
      stat('#/commandes', c.arc, 'ARC à contrôler', c.arcRetard, 'en retard') +
      stat('#/planning', c.enCours, 'Chantiers en cours', c.aPlanifier, 'à planifier') +
      stat('#/facturer', c.factures, 'Factures à faire', c.factures, 'en attente') +
      '</div>' +
      '<div class="grid two">' +
      '<div class="card"><h2>À traiter <span class="pill ' + (retards.length ? 'red' : 'green') + '">' + retards.length + '</span></h2>' +
      (retards.length ? '<ul class="mini-list">' + retards.slice(0, 12).map((r) =>
        '<li><span><a href="#/dossier/' + r.d.id + '">' + esc(nomClient(r.d)) + '</a> · ' + esc(r.txt) + '</span><span class="muted">' + esc(r.quand) + '</span></li>').join('') + '</ul>' +
        (retards.length > 12 ? '<p class="muted small">… et ' + (retards.length - 12) + ' autres.</p>' : '')
        : '<p class="muted">Rien en retard. Tout est à jour.</p>') + '</div>' +
      '<div class="card"><h2>Les 7 prochains jours</h2>' +
      (semaine.length ? '<ul class="mini-list">' + semaine.map((s) =>
        '<li><span><a href="#/dossier/' + s.d.id + '">' + esc(nomChantier(s.d)) + '</a> · ' + esc(s.txt) + '</span><span class="muted">' + fr(s.date, true) + '</span></li>').join('') + '</ul>'
        : '<p class="muted">Aucune livraison ni début de chantier prévu.</p>') + '</div>' +
      '</div>' +
      '<div class="grid three" style="margin-top:16px">' +
      '<div class="card"><h2>Taux de signature</h2><div class="big-rate">' +
      '<div><div class="n">' + (tm.pct === null ? '–' : tm.pct + ' %') + '</div><div class="l">ce mois-ci<br>' + tm.v + ' sur ' + tm.n + ' devis</div></div>' +
      '<div><div class="n">' + (ta.pct === null ? '–' : ta.pct + ' %') + '</div><div class="l">depuis janvier<br>' + ta.v + ' sur ' + ta.n + ' devis</div></div>' +
      '</div></div>' +
      '<div class="card"><h2>Motifs de refus</h2>' + motifsHtml + '</div>' +
      '<div class="card"><h2>Chantiers</h2>' +
      (chantiers.length ? '<div class="loupe loupe-petite" style="margin-bottom:8px"><svg class="loupe-ico" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '<input type="search" id="chantiers-q" placeholder="Rechercher un chantier…" autocomplete="off" aria-label="Rechercher un chantier"></div>' +
        '<ul class="mini-list" id="chantiers-liste" style="max-height:420px;overflow-y:auto">' + chantiers.map((d) =>
        '<li style="display:block" data-cherche="' + esc(sansAccent([nomChantier(d), nomClient(d), d.lieu, d.chantier, d.numDevis].join(' '))) + '"><a href="#/dossier/' + d.id + '">' + esc(nomChantier(d)) + '</a>' +
        '<div class="progress-line"><div class="progress"><span style="width:' + (Number(d.avancement) || 0) + '%"></span></div>' + (Number(d.avancement) || 0) + ' %</div></li>').join('') + '</ul>' +
        '<p class="muted small" id="chantiers-vide" hidden>Aucun chantier ne correspond.</p>'
        : '<p class="muted small">Aucun chantier planifié.</p>') + '</div>' +
      '</div>' +
      '<div style="margin-top:16px">' + carteEquipeJour() + '</div>';
  }

  /* ================================================================
   * LISTES PAR ÉTAPE
   * ================================================================ */
  function ligne(d, opts) {
    return '<div class="item' + (opts.late ? ' late' : '') + '"><div class="item-main">' +
      '<a class="item-title" href="#/dossier/' + d.id + '">' + esc(opts.titre || nomClient(d)) + '</a>' +
      (opts.late ? ' <span class="pill red">' + esc(opts.lateLabel || 'en retard') + '</span>' : '') +
      '<div class="item-meta">' + (opts.meta || []).filter(Boolean).map((m) => '<span>' + m + '</span>').join('') + '</div>' +
      (opts.note ? '<div class="item-note">' + esc(opts.note) + '</div>' : '') +
      (opts.extra || '') +
      '</div>' + (opts.actions || opts.retour ? '<div class="actions">' + (opts.actions || '') + (opts.retour ? btnRetour(d) : '') + '</div>' : '') + '</div>';
  }
  const vide = (txt) => '<div class="empty">' + txt + '</div>';

  function vueDevis() {
    const ds = S.data.dossiers.filter((d) => d.etape === 'devis_a_faire').sort((a, b) => (a.dateRdv < b.dateRdv ? -1 : 1));
    return '<div class="page-head"><div><h1>Devis à faire</h1><p>Rendez-vous repérés dans l\'agenda avec le mot « ' + esc(S.data.reglages.motsCles) + ' ».</p></div>' +
      '<div class="actions"><button class="btn" data-act="nouveau">+ Nouveau dossier</button><button class="btn primary" data-act="scan">Lire l\'agenda maintenant</button></div></div>' +
      (ds.length ? '<div class="list">' + ds.map((d) => ligne(d, {
        late: enRetard.devis(d),
        lateLabel: d.reviserDue ? 'à réviser' : 'en retard',
        meta: [d.reviserDue ? '<span class="pill amber">Devis à réviser</span>' : '', 'Rdv ' + fr(d.dateRdv, true) + (d.heureRdv ? ' à ' + d.heureRdv.replace(':', 'h') : ''), d.lieu && esc(d.lieu), d.client && d.titreRdv !== d.client && esc(d.titreRdv)],
        note: d.descriptionRdv ? d.descriptionRdv.slice(0, 200) : '',
        actions: '<button class="btn primary" data-act="devisFait" data-id="' + d.id + '">Devis fait</button>' +
          '<button class="btn" data-act="ignorer" data-id="' + d.id + '">Ignorer</button>'
      })).join('') + '</div>' : vide('Aucun devis à faire. Les nouveaux rendez-vous apparaîtront ici.'));
  }

  function vueRelances() {
    const ds = S.data.dossiers.filter((d) => d.etape === 'devis_envoye').sort((a, b) => ((a.prochaineRelance || 'z') < (b.prochaineRelance || 'z') ? -1 : 1));
    return '<div class="page-head"><div><h1>Relances clients</h1><p>Devis envoyés en attente de réponse. Délai par défaut : ' + delai('relance_client') + ' jours.</p></div></div>' +
      (ds.length ? '<div class="list">' + ds.map((d) => {
        const late = enRetard.relance(d);
        return ligne(d, {
          late: late, lateLabel: 'à relancer',
          meta: ['Devis <strong>' + esc(d.numDevis) + '</strong> du ' + fr(d.dateDevis), 'Relance ' + fr(d.prochaineRelance, true) + ' (' + relatif(d.prochaineRelance) + ')',
            Number(d.nbRelances) ? '<span class="pill">relancé ' + Number(d.nbRelances) + ' fois</span>' : ''],
          note: d.notesRelance,
          actions: '<button class="btn primary" data-act="reponse" data-id="' + d.id + '">Réponse du client</button>' +
            '<button class="btn ghost" data-act="reviser" data-id="' + d.id + '">À réviser</button>', retour: true
        });
      }).join('') + '</div>' : vide('Aucun devis en attente de réponse.'));
  }

  function vueCommandes() {
    const ds = S.data.dossiers;
    const aCommander = ds.filter((d) => d.etape === 'commande').sort((a, b) => (a.dateValidation < b.dateValidation ? -1 : 1));
    const cmds = S.data.commandes.filter((c) => ouvert(parId(c.dossierId))).sort((a, b) => (a.dateLivraison < b.dateLivraison ? -1 : 1));
    const arcs = cmds.filter((c) => c.arcControle !== 'oui');
    const receptions = cmds.filter((c) => c.receptionStatut === 'non_conforme' || (recepOuverte(c) && c.dateLivraison <= today()));
    const livraisons = cmds.filter((c) => recepOuverte(c) && c.receptionStatut !== 'non_conforme' && c.dateLivraison > today());
    const cmdLigne = (c, mode) => {
      const d = parId(c.dossierId);
      const nc = c.receptionStatut === 'non_conforme';
      return ligne(d, {
        titre: nomChantier(d) + ' · ' + c.fournisseur,
        late: mode === 'arc' ? enRetard.arc(c) : mode === 'recep' ? (nc || enRetard.reception(c)) : false,
        lateLabel: mode === 'arc' ? (c.arcControle === 'nc' ? 'ARC corrigé en retard' : 'ARC en retard') : nc ? 'à traiter' : 'réception en retard',
        meta: ['Commandé le ' + fr(c.dateCommande), 'Livraison ' + fr(c.dateLivraison, true) + ' (' + relatif(c.dateLivraison) + ')',
          mode === 'arc' ? pillArc(c) : pillRecep(c),
          c.arcFichier ? '<a href="https://drive.google.com/file/d/' + esc(c.arcFichier) + '/view" target="_blank" rel="noopener">PDF de l\'ARC</a>' : ''],
        note: (mode === 'arc' && c.arcControle === 'nc' ? 'ARC non conforme : ' + c.arcMotif + ' (correction demandée le ' + fr(c.arcDemande) + ')\n' : '') +
          (mode !== 'arc' && c.receptionCommentaire && c.receptionStatut ? 'Réception : ' + c.receptionCommentaire + '\n' : '') + (c.commentaire || ''),
        actions: (mode === 'arc' ? btnArc(c, 'primary') + btnPdfArc(c, c.dossierId)
          : btnRecep(c, mode === 'recep' ? 'primary' : '')) +
          '<button class="btn ghost" data-act="modifCommande" data-id="' + c.id + '">Modifier</button>'
      });
    };
    return '<div class="page-head"><div><h1>Commandes</h1><p>Matériel à commander, ARC à contrôler ou non conformes, réceptions et livraisons à venir.</p></div></div>' +
      '<h2 class="section-title">Matériel à commander (' + aCommander.length + ')</h2>' +
      (aCommander.length ? '<div class="list">' + aCommander.map((d) => ligne(d, {
        late: enRetard.materiel(d),
        meta: ['Devis ' + esc(d.numDevis), 'Validé le ' + fr(d.dateValidation), d.numCommande ? 'Commande ' + esc(d.numCommande) : '<span class="pill amber">N° de commande à saisir</span>'],
        actions: '<button class="btn primary" data-act="commande" data-id="' + d.id + '">Commande passée</button>', retour: true
      })).join('') + '</div>' : vide('Rien à commander.')) +
      '<h2 class="section-title">ARC à contrôler (' + arcs.length + ')</h2>' +
      (arcs.length ? '<div class="list">' + arcs.map((c) => cmdLigne(c, 'arc')).join('') + '</div>' : vide('Tous les ARC sont contrôlés.')) +
      '<h2 class="section-title">Réceptions à valider (' + receptions.length + ')</h2>' +
      (receptions.length ? '<div class="list">' + receptions.map((c) => cmdLigne(c, 'recep')).join('') + '</div>' : vide('Aucune réception en attente.')) +
      '<h2 class="section-title">Livraisons à venir (' + livraisons.length + ')</h2>' +
      (livraisons.length ? '<div class="list">' + livraisons.map((c) => cmdLigne(c, 'avenir')).join('') + '</div>' : vide('Aucune livraison prévue.'));
  }

  function vuePlanning() {
    const ds = S.data.dossiers.filter(ouvert);
    const aPlanifier = ds.filter((d) => ['commande', 'materiel'].indexOf(d.etape) >= 0 && !d.dateDebut);
    const planifies = ds.filter((d) => d.dateDebut && ['commande', 'materiel', 'planifie', 'en_cours'].indexOf(d.etape) >= 0)
      .sort((a, b) => (a.dateDebut < b.dateDebut ? -1 : 1));
    const livraisonsDe = (d) => S.data.commandes.filter((c) => c.dossierId === d.id);
    return '<div class="page-head"><div><h1>Planning des chantiers</h1><p>Du plus proche au plus lointain.</p></div></div>' +
      '<h2 class="section-title">À planifier (' + aPlanifier.length + ')</h2>' +
      (aPlanifier.length ? '<div class="list">' + aPlanifier.map((d) => ligne(d, {
        titre: nomChantier(d),
        meta: [esc(nomClient(d)), livraisonsDe(d).length ? livraisonsDe(d).map((c) => esc(c.fournisseur) + ' ' + fr(c.dateLivraison) + ' ' + pillRecep(c)).join(' · ') : 'matériel pas encore commandé'],
        actions: '<button class="btn primary" data-act="planifier" data-id="' + d.id + '">Planifier</button>', retour: true
      })).join('') + '</div>' : vide('Aucun chantier à planifier.')) +
      '<h2 class="section-title">Chantiers planifiés (' + planifies.length + ')</h2>' +
      (planifies.length ? '<div class="list">' + planifies.map((d) => ligne(d, {
        titre: nomChantier(d),
        meta: [datesChantier(d), esc(nomClient(d)),
          d.techniciens ? esc(d.techniciens.split(',').map(nomUser).join(', ')) : 'technicien à choisir', pillEtape(d),
          livraisonsDe(d).length ? (livraisonsDe(d).every((c) => !recepOuverte(c)) ? '<span class="pill green">Matériel reçu</span>'
            : '<span class="pill amber">' + livraisonsDe(d).filter(recepOuverte).length + ' réception(s) en attente</span>') : ''],
        extra: '<div class="progress-line" style="margin-top:8px;max-width:320px"><div class="progress"><span style="width:' + (Number(d.avancement) || 0) + '%"></span></div>' + (Number(d.avancement) || 0) + ' %</div>',
        actions: '<a class="btn" href="#/terrain/' + d.id + '">Infos chantier</a><button class="btn" data-act="planifier" data-id="' + d.id + '">Modifier</button>', retour: true
      })).join('') + '</div>' : vide('Aucun chantier planifié.'));
  }

  function vueFacturer() {
    const fs = S.data.factures.filter((f) => f.faite !== 'oui' && parId(f.dossierId)).sort((a, b) => (a.dateDemande < b.dateDemande ? -1 : 1));
    return '<div class="page-head"><div><h1>À facturer</h1><p>Factures intermédiaires demandées et chantiers terminés.</p></div></div>' +
      (fs.length ? '<div class="list">' + fs.map((f) => {
        const d = parId(f.dossierId);
        return ligne(d, {
          titre: nomChantier(d),
          meta: [f.type === 'finale' ? '<span class="pill amber">Facture finale</span>' : '<span class="pill">Intermédiaire ' + esc(f.pourcentage) + ' %</span>',
            esc(nomClient(d)), 'Demandée le ' + fr(f.dateDemande) + ' par ' + esc(f.demandePar), d.numCommande ? 'Commande ' + esc(d.numCommande) : '',
            f.type === 'finale' ? pillPV(d) : '',
            f.type === 'finale' ? (S.data.documents || []).filter((x) => x.dossierId === d.id && x.type === 'pv')
              .map((x, i) => '<a href="' + lienDrive(x.fichier) + '" target="_blank" rel="noopener">Voir le PV' + (i ? ' (' + (i + 1) + ')' : '') + '</a>').join(' · ') : ''],
          note: f.type === 'finale' && d.pvStatut === 'avec_reserves' && d.pvReserves ? 'Réserves : ' + d.pvReserves : f.commentaire,
          actions: '<button class="btn green" data-act="factureFaite" data-id="' + f.id + '">Facture faite</button>' +
            (f.type === 'finale' ? btnRetour(d) : '<button class="btn ghost" data-act="modifFacture" data-id="' + f.id + '">Modifier</button>')
        });
      }).join('') + '</div>' : vide('Aucune facture à faire.'));
  }

  /* ================================================================
   * DEVIS VALIDÉS : liste des devis signés, par période, avec le taux d'acceptation
   * ================================================================ */
  const PERIODES_DV = [['mois', 'Ce mois-ci'], ['trimestre', '3 derniers mois'], ['annee', 'Cette année'], ['tout', 'Tout']];
  function debutPeriode(p) {
    const t = today();
    if (p === 'mois') return t.slice(0, 8) + '01';
    if (p === 'trimestre') return addDays(t, -91);
    if (p === 'annee') return t.slice(0, 5) + '01-01';
    return '';
  }
  function vueValides() {
    const p = S.dvPeriode || 'annee';
    return '<div class="page-head"><div><h1>Devis validés</h1><p>Les devis signés par les clients, du plus récent au plus ancien.</p></div></div>' +
      '<div class="actions" style="margin-bottom:12px">' + PERIODES_DV.map((x) => '<button type="button" class="btn small' + (x[0] === p ? ' primary' : '') + '" data-act="dvPeriode" data-p="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      '<div class="card" style="margin-bottom:16px"><label class="field" style="margin:0"><span>Rechercher</span>' +
      '<input type="text" id="dv-q" placeholder="Client, chantier, numéro de devis…" autocomplete="off"></label></div>' +
      '<div id="dv-res"></div>';
  }
  function resultatsValides(q) {
    const n = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const qq = n(q).trim();
    const debut = debutPeriode(S.dvPeriode || 'annee');
    const dansPeriode = (date) => date && (!debut || date >= debut);
    const ds = S.data.dossiers.filter((d) => dansPeriode(d.dateValidation) && d.etape !== 'refuse' && d.etape !== 'ignore')
      .filter((d) => !qq || n([d.client, d.titreRdv, d.numDevis, d.numCommande, d.chantier, d.lieu].join(' ')).indexOf(qq) >= 0)
      .sort((a, b) => (a.dateValidation < b.dateValidation ? 1 : -1));
    // Taux : devis envoyés sur la période, et combien ont été validés
    const envoyes = S.data.dossiers.filter((d) => dansPeriode(d.dateDevis) && d.source !== 'tranche');
    const acceptes = envoyes.filter((d) => d.dateValidation && d.etape !== 'refuse' && d.etape !== 'ignore');
    const refuses = envoyes.filter((d) => d.etape === 'refuse');
    const attente = envoyes.filter((d) => d.etape === 'devis_envoye');
    const taux = envoyes.length ? Math.round((100 * acceptes.length) / envoyes.length) : null;
    $('#dv-res').innerHTML =
      '<div class="card" style="margin-bottom:16px"><div class="sav-chiffres">' +
      '<div><strong>' + ds.length + '</strong><span>devis validé' + (ds.length > 1 ? 's' : '') + '</span></div>' +
      '<div><strong>' + (taux === null ? '–' : taux + ' %') + '</strong><span>des devis envoyés sur la période sont acceptés</span></div>' +
      '<div><strong>' + attente.length + '</strong><span>en attente de réponse</span></div>' +
      '<div><strong>' + refuses.length + '</strong><span>refusé' + (refuses.length > 1 ? 's' : '') + '</span></div>' +
      '</div></div>' +
      (ds.length ? '<div class="list">' + ds.map((d) => ligne(d, {
        meta: [pillEtape(d), 'Validé le ' + fr(d.dateValidation), d.numDevis && 'Devis ' + esc(d.numDevis), d.dateDevis && 'envoyé le ' + fr(d.dateDevis),
          Number(d.nbRelances) ? 'après ' + Number(d.nbRelances) + ' relance' + (Number(d.nbRelances) > 1 ? 's' : '') : '', d.chantier && esc(d.chantier)]
      })).join('') + '</div>' : vide(qq ? 'Aucun devis validé ne correspond.' : 'Aucun devis validé sur cette période.'));
  }

  function vueArchives() {
    return '<div class="page-head"><div><h1>Archives</h1><p>Dossiers facturés, devis refusés et rendez-vous ignorés.</p></div></div>' +
      '<div class="card" style="margin-bottom:16px"><label class="field" style="margin:0"><span>Rechercher</span>' +
      '<input type="text" id="search" placeholder="Client, numéro de devis, numéro de commande, chantier, nom de document…" autocomplete="off"></label></div>' +
      '<div id="search-results"></div>';
  }
  function resultatsRecherche(q) {
    const n = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const qq = n(q).trim();
    let ds = S.data.dossiers.slice();
    const docsDe = (d) => (S.data.documents || []).filter((x) => x.dossierId === d.id);
    if (qq) ds = ds.filter((d) => n([d.client, d.titreRdv, d.numDevis, d.numCommande, d.chantier, d.lieu].concat(docsDe(d).map((x) => x.nom)).join(' ')).indexOf(qq) >= 0);
    else ds = ds.filter((d) => !ouvert(d));
    ds.sort((a, b) => ((b.dateCloture || b.majLe || '') > (a.dateCloture || a.majLe || '') ? 1 : -1));
    $('#search-results').innerHTML = ds.length
      ? '<div class="list">' + ds.slice(0, 100).map((d) => ligne(d, {
        meta: [pillEtape(d), d.numDevis && 'Devis ' + esc(d.numDevis), d.numCommande && 'Commande ' + esc(d.numCommande), d.chantier && esc(d.chantier),
          d.motifRefus && 'Motif : ' + esc(d.motifRefus), d.dateCloture && 'Clos le ' + fr(d.dateCloture),
          qq ? docsDe(d).filter((x) => n(x.nom).indexOf(qq) >= 0).map((x) => '<a href="' + lienDrive(x.fichier) + '" target="_blank" rel="noopener">📄 ' + esc(x.nom) + '</a>').join(' · ') : ''],
        retour: !ouvert(d)
      })).join('') + '</div>'
      : vide(qq ? 'Aucun dossier ne correspond.' : 'Aucun dossier archivé.');
  }

  /* ================================================================
   * FICHE DOSSIER
   * ================================================================ */
  const PARCOURS = ['devis_a_faire', 'devis_envoye', 'commande', 'materiel', 'planifie', 'en_cours', 'termine', 'facture'];

  /** Heures déclarées dans « Ma journée » sur ce chantier, au total et par personne */
  function heuresChantier(id) {
    const parPersonne = {};
    let total = 0, jours = 0;
    (S.data.pointages || []).forEach((p) => {
      if (p.statut !== 'present') return;
      let compte = false;
      lieuxDe(p).forEach((l) => {
        if (l.dossierId !== id) return;
        const h = Number(l.heures) || 0;
        total += h; parPersonne[p.email] = (parPersonne[p.email] || 0) + h; compte = true;
      });
      if (compte) jours++;
    });
    return { total: Math.round(total * 100) / 100, jours, parPersonne };
  }
  function blocHeures(d) {
    const h = heuresChantier(d.id);
    if (!h.total) return '';
    return '<div class="small muted" style="margin:14px 0 4px">Heures déclarées (Ma journée)</div>' +
      '<p style="margin:0"><strong>' + nb(h.total) + ' h</strong> <span class="muted small">sur ' + h.jours + ' journée(s)</span></p>' +
      '<ul class="mini-list" style="margin-top:6px">' + Object.keys(h.parPersonne).sort((a, b) => h.parPersonne[b] - h.parPersonne[a])
        .map((e) => '<li><span>' + esc(nomUser(e)) + '</span><strong>' + nb(Math.round(h.parPersonne[e] * 100) / 100) + ' h</strong></li>').join('') + '</ul>';
  }

  function vueDossier() {
    const { dossier: d, commandes, factures, commentaires, historique } = S.dossier;
    const idx = PARCOURS.indexOf(d.etape);
    // L'étape « matériel » est détaillée en 3 : commandé, ARC contrôlé, réception conforme
    const cmds = commandes;
    const sousEtapes = [
      { lib: 'Matériel commandé', ok: cmds.length > 0 },
      { lib: 'ARC contrôlé', ok: cmds.length > 0 && cmds.every((c) => c.arcControle === 'oui'), nc: cmds.some((c) => c.arcControle === 'nc') },
      { lib: 'Réception conforme', ok: cmds.length > 0 && cmds.every((c) => c.receptionStatut === 'conforme') }
    ];
    const iMat = PARCOURS.indexOf('materiel');
    let courantVu = false;
    let posCourant = -1;
    const ACQUISES = ['devis_envoye', 'planifie', 'facture'];
    const etapes = [];
    PARCOURS.forEach((e, i) => {
      if (e === 'commande') {
        // Réponse du client : en attente tant que le devis est envoyé, complétée dès qu'il est validé ou refusé
        etapes.push(d.etape === 'refuse'
          ? { lib: 'Refusé', cls: 'refus', titre: 'Devis refusé' + (d.motifRefus ? ' : ' + d.motifRefus : '') }
          : idx >= i ? { lib: 'Accepté', cls: 'done' } : { lib: 'En attente de réponse', cls: '' });
        // Commande client : validée dès que le devis est accepté (le matériel se suit dans les 3 étapes suivantes)
        etapes.push({ lib: 'Commande', cls: idx >= i ? 'done' : '' });
        return;
      }
      if (e !== 'materiel') {
        // « Devis envoyé », « Chantier planifié » et « Facturé » sont des étapes accomplies : elles passent au vert,
        // et c'est l'étape suivante qui devient l'étape en cours.
        if (i === idx) posCourant = etapes.length;
        const refuseAvant = d.etape === 'refuse' && i <= PARCOURS.indexOf('devis_envoye');
        etapes.push({ lib: ETAPES()[e], cls: refuseAvant ? 'done' : idx < 0 ? '' : i < idx ? 'done' : i === idx ? (ACQUISES.indexOf(e) >= 0 ? 'done' : 'current') : '' });
        return;
      }
      sousEtapes.forEach((se) => {
        let cls = '';
        if (se.nc) { etapes.push({ lib: 'ARC non conforme', cls: 'refus', titre: 'Un ARC est non conforme' }); courantVu = true; return; }
        if (se.ok) cls = 'done';
        else if ((idx === iMat || idx === iMat - 1) && !courantVu) { cls = 'current'; courantVu = true; }
        else if (idx > iMat) cls = 'manque';
        etapes.push({ lib: se.lib, cls, titre: cls === 'manque' ? 'Étape non validée' : '' });
      });
    });
    if (ACQUISES.indexOf(d.etape) >= 0 && posCourant >= 0 && !etapes.some((x) => x.cls === 'current')) {
      const suivante = etapes.findIndex((x, k) => k > posCourant && !x.cls);
      if (suivante >= 0) etapes[suivante].cls = 'current';
    }
    const steps = '<div class="steps" aria-label="Avancement du dossier">' + etapes.map((x) =>
      '<div class="step ' + x.cls + '"' + (x.titre ? ' title="' + x.titre + '"' : '') + '><div class="dot">' + (x.cls === 'done' ? '✓' : x.cls === 'manque' ? '!' : x.cls === 'refus' ? '✕' : '') + '</div>' + esc(x.lib) + '</div>').join('') + '</div>';

    const kv = (pairs) => '<dl class="kv">' + pairs.filter((p) => p[1]).map((p) => '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>').join('') + '</dl>';

    let actions = '';
    switch (d.etape) {
      case 'devis_a_faire': actions = '<button class="btn primary" data-act="devisFait" data-id="' + d.id + '">Devis fait</button><button class="btn" data-act="ignorer" data-id="' + d.id + '">Ignorer</button>'; break;
      case 'devis_envoye': actions = '<button class="btn primary" data-act="reponse" data-id="' + d.id + '">Réponse du client</button><button class="btn" data-act="reviser" data-id="' + d.id + '">À réviser</button>'; break;
      case 'refuse': actions = '<button class="btn" data-act="reviser" data-id="' + d.id + '">Refaire un devis (à réviser)</button>'; break;
      case 'commande': actions = '<button class="btn primary" data-act="commande" data-id="' + d.id + '">Commande matériel passée</button><button class="btn" data-act="planifier" data-id="' + d.id + '">Planifier</button>'; break;
      case 'materiel': actions = '<button class="btn primary" data-act="planifier" data-id="' + d.id + '">Planifier le chantier</button><button class="btn" data-act="commande" data-id="' + d.id + '">Autre commande</button>'; break;
      case 'planifie': case 'en_cours': actions = '<a class="btn primary" href="#/terrain/' + d.id + '">Infos chantier</a><button class="btn" data-act="commande" data-id="' + d.id + '">Autre commande</button>'; break;
      case 'termine': {
        const ff = factures.find((f) => f.type === 'finale' && f.faite !== 'oui');
        if (ff) actions = '<button class="btn green" data-act="factureFaite" data-id="' + ff.id + '">Facture finale faite</button>';
        break;
      }
      default: break;
    }

    const delaiTxt = d.delaiRelance ? d.delaiRelance + ' jours (propre à ce devis)' : delai('relance_client') + ' jours (par défaut)';

    const retour = { devis_a_faire: ['#/devis', 'Devis à faire'], devis_envoye: ['#/relances', 'Relances clients'], commande: ['#/commandes', 'Commandes'], materiel: ['#/planning', 'Planning'], planifie: ['#/planning', 'Planning'], en_cours: ['#/planning', 'Planning'], termine: ['#/facturer', 'À facturer'] }[d.etape] || ['#/archives', 'Archives'];
    return '<a class="back" href="' + retour[0] + '">← ' + retour[1] + '</a>' +
      '<div class="page-head"><div><h1>' + esc(nomClient(d)) + '</h1><p>' + pillEtape(d) + (d.chantier ? ' · ' + esc(d.chantier) : '') + (d.demo === 'oui' ? ' · <span class="pill grey">démo</span>' : '') + '</p></div>' +
      '<div class="actions">' + actions + '<button class="btn" data-act="modifier" data-id="' + d.id + '">Modifier</button>' + btnRetour(d) + '</div></div>' +
      steps +
      '<div class="grid two">' +
      '<div>' +
      '<div class="card"><h2>Rendez-vous</h2>' + kv([
        ['Date', fr(d.dateRdv, true) + (d.heureRdv ? ' à ' + d.heureRdv.replace(':', 'h') : '')],
        ['Titre', esc(d.titreRdv)], ['Lieu', esc(d.lieu)], ['Notes', esc(d.descriptionRdv)]
      ]) + '</div>' +
      '<div class="card"><h2>Devis</h2>' + (d.numDevis ? kv([
        ['Numéro', '<strong>' + esc(d.numDevis) + '</strong>'], ['Envoyé le', fr(d.dateDevis)], ['Commentaire', esc(d.commentaireDevis)],
        ['Délai de relance', delaiTxt],
        ['Prochaine relance', d.etape === 'devis_envoye' ? fr(d.prochaineRelance, true) + ' (' + relatif(d.prochaineRelance) + ')' : ''],
        ['Notes de relance', esc(d.notesRelance)],
        ['Refus', d.motifRefus ? esc(d.motifRefus) + (d.commentaireRefus ? ' – ' + esc(d.commentaireRefus) : '') : '']
      ]) : '<p class="muted">Pas encore fait.</p>') +
      blocDocsDevis(d, (S.dossier.documents || []).filter((x) => x.type === 'devis')) + '</div>' +
      '<div class="card"><h2>Commande client</h2>' + (d.dateValidation ? kv([
        ['Validé le', fr(d.dateValidation)],
        ['N° de commande', d.numCommande ? esc(d.numCommande) : '<span class="pill amber">à saisir</span>'],
        ['Chantier', esc(d.chantier)]
      ]) : '<p class="muted">Devis pas encore validé.</p>') +
      (d.dateValidation && !d.groupeId && ouvert(d) && estAdmin() ? '<div style="margin-top:10px"><button class="btn small" data-act="tranches" data-id="' + d.id + '">Découper en tranches</button></div>' : '') + '</div>' +
      blocTranches(d) +
      '<div class="card"><h2>Matériel <span>' + (d.dateValidation && ouvert(d) ? '<button class="btn ghost" data-act="commande" data-id="' + d.id + '">+ Ajouter</button>' : '') + '</span></h2>' +
      (commandes.length ? '<div class="stack">' + commandes.map((c) =>
        '<div style="border:1px solid var(--line);border-radius:8px;padding:12px">' +
        '<strong>' + esc(c.fournisseur) + '</strong> <span class="muted small">commandé le ' + fr(c.dateCommande) + '</span>' +
        '<div class="small" style="margin:4px 0 8px">Livraison ' + fr(c.dateLivraison, true) + '</div>' +
        (c.commentaire ? '<div class="small muted" style="margin-bottom:8px">' + esc(c.commentaire) + '</div>' : '') +
        blocReception(c) +
        '<div style="background:var(--bg);border-radius:8px;padding:10px 12px;margin:0 0 10px">' +
        '<div class="actions" style="align-items:center;justify-content:space-between"><span><strong class="small">ARC</strong> ' + pillArc(c) +
        (c.arcFichier ? ' <a class="small" href="https://drive.google.com/file/d/' + esc(c.arcFichier) + '/view" target="_blank" rel="noopener">Voir le PDF</a>' : '') + '</span>' +
        '<span class="actions">' + btnArc(c, c.arcControle === 'nc' ? 'ghost' : '') +
        (c.arcControle === 'oui' ? '<button class="btn ghost" data-act="arcRecontroler" data-id="' + c.id + '">Remettre à contrôler</button>' : '') + '</span></div>' +
        (c.arcControle === 'nc' ? '<div class="small" style="margin-top:6px">' + detailArcNc(c) + '</div>' : '') + '</div>' +
        '<div class="actions" style="align-items:center">' + btnPdfArc(c, d.id) +
        '<button class="btn ghost" data-act="modifCommande" data-id="' + c.id + '">Modifier</button>' +
        '<button class="btn ghost danger" data-act="supprCommande" data-id="' + c.id + '">Supprimer</button></div></div>').join('') + '</div>'
        : '<p class="muted">Aucune commande de matériel.</p>') + '</div>' +
      '</div>' +
      '<div>' +
      '<div class="card"><h2>Chantier' + (d.dateValidation && ouvert(d) ? ' <button class="btn ghost" data-act="planifier" data-id="' + d.id + '">' + (d.dateDebut ? 'Modifier' : 'Planifier') + '</button>' : '') + '</h2>' +
      (d.dateDebut ? kv([
        ['Technicien(s)', esc((d.techniciens || '').split(',').filter(Boolean).map(nomUser).join(', '))],
        ['Terminé le', fr(d.dateFinChantier)]
      ]) + '<div class="progress-line" style="margin:12px 0 4px"><div class="progress"><span style="width:' + (Number(d.avancement) || 0) + '%"></span></div><strong>' + (Number(d.avancement) || 0) + ' %</strong></div>' +
        (interventionsDe(d.id).length ? '<div class="small muted" style="margin:14px 0 4px">Interventions</div>' + listeInterventions(interventionsDe(d.id))
          : '<p class="small muted">Dates : ' + datesChantier(d) + '</p>')
        : '<p class="muted">Pas encore planifié.</p>') + blocHeures(d) +
        (d.dateValidation ? '<div class="small muted" style="margin:14px 0 4px">Temps prévu et temps passé</div>' + blocTempsChantier(d, false) : '') + '</div>' +
        (d.dateValidation ? '<div class="card"><h2>Reste à faire</h2>' + blocRAF(d) + '</div><div class="card"><h2>Travaux supplémentaires</h2>' + blocTS(d) + '</div>' : '') +
      (['en_cours', 'termine', 'facture'].indexOf(d.etape) >= 0 || d.pvStatut || (S.dossier.documents || []).some((x) => x.type !== 'devis' && x.type !== 'sav')
        ? '<div class="card"><h2>PV de réception</h2>' + blocPV(d, S.dossier.documents || []) + '</div>' : '') +
      '<div class="card"><h2>Factures</h2>' + (factures.length ? '<ul class="mini-list">' + factures.map((f) =>
        '<li><span>' + (f.type === 'finale' ? 'Facture finale' : 'Intermédiaire ' + esc(f.pourcentage) + ' %') + '<br><span class="muted small">demandée le ' + fr(f.dateDemande) + (f.commentaire ? ' · ' + esc(f.commentaire) : '') + '</span></span>' +
        '<span class="actions" style="justify-content:flex-end">' +
        (f.faite === 'oui'
          ? '<span class="pill green">faite le ' + fr(f.dateFaite) + '</span><button class="btn ghost" data-act="annulerFacture" data-id="' + f.id + '">Annuler</button>'
          : '<button class="btn green" data-act="factureFaite" data-id="' + f.id + '">Facture faite</button>' +
            (f.type === 'intermediaire' ? '<button class="btn ghost" data-act="modifFacture" data-id="' + f.id + '">Modifier</button><button class="btn ghost danger" data-act="supprFacture" data-id="' + f.id + '">Supprimer</button>' : '')) +
        '</span></li>').join('') + '</ul>'
        : '<p class="muted">Aucune facture demandée.</p>') + '</div>' +
      blocSavDossier(d) +
      '<div class="card"><h2>Documents</h2>' + blocDocuments(d, (S.dossier.documents || []).filter((x) => x.type !== 'sav')) + '</div>' +
      '<div class="card"><h2>Commentaires et photos du chantier</h2>' + blocCommentaires(commentaires) + '</div>' +
      '<div class="card"><h2>Historique</h2><ul class="history">' + historique.map((h) =>
        '<li><span class="when">' + fr(h.date) + '</span><span><strong>' + esc(h.action) + '</strong>' + (h.note ? ' – ' + esc(h.note) : '') + ' <span class="muted">· ' + esc(h.qui) + '</span></span></li>').join('') + '</ul></div>' +
      '<div class="card"><h2>Statut du dossier</h2><p class="muted small" style="margin-top:0">En cas d\'erreur, revenez à l\'étape précédente ou supprimez le dossier. Chaque changement est noté dans l\'historique avec son motif.</p>' +
      '<div class="actions">' + (btnRetour(d) ? btnRetour(d).replace('btn ghost', 'btn') : '<span class="muted small">Première étape : pas de retour possible.</span>') +
      '<button class="btn danger" data-act="supprDossier" data-id="' + d.id + '">Supprimer le dossier</button></div></div>' +
      '</div></div>';
  }

  /* PV de réception du chantier */
  const LIB_PV = { sans_reserves: 'Sans réserves', avec_reserves: 'Avec réserves' };
  function pillPV(d) {
    if (!d.pvStatut) return '<span class="pill grey">Pas encore de PV</span>';
    return '<span class="pill ' + (d.pvStatut === 'avec_reserves' ? 'amber' : 'green') + '">PV ' + LIB_PV[d.pvStatut].toLowerCase() + '</span>';
  }
  const lienDrive = (id) => 'https://drive.google.com/file/d/' + esc(id) + '/view';
  const estImage = (doc) => /^image\//.test(doc.mime || '') || /\.(jpe?g|png|heic|webp)$/i.test(doc.nom || '');

  /** Libellé court du type de fichier : PDF, DOC, XLS… */
  function typeDoc(x) {
    const m = (x.nom || '').match(/\.([a-z0-9]{2,4})$/i);
    if (m) return m[1].toUpperCase();
    const mime = x.mime || '';
    if (/pdf/.test(mime)) return 'PDF';
    if (/word|document/.test(mime)) return 'DOC';
    if (/sheet|excel/.test(mime)) return 'XLS';
    if (/^image\//.test(mime)) return 'Photo';
    return 'Fichier';
  }
  const vignette = (x) => '<div class="doc" data-nom="' + esc(sansAccent(x.nom)) + '">' +
      '<a href="' + lienDrive(x.fichier) + '" target="_blank" rel="noopener">' +
      (estImage(x) ? '<img src="https://drive.google.com/thumbnail?id=' + esc(x.fichier) + '&sz=w320" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=doc-ico>Photo</span>\'">' : '<span class="doc-ico">' + esc(typeDoc(x)) + '</span>') +
      '<span class="doc-nom">' + esc(x.nom || 'Document') + '</span></a>' +
      '<span class="doc-liens"><button class="link" data-act="renommerDoc" data-id="' + x.id + '">renommer</button>' +
      '<button class="link danger" data-act="supprDoc" data-id="' + x.id + '">retirer</button></span></div>';
  const sansAccent = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const LIB_TYPE_DOC = { devis: 'Devis', pv: 'PV', reserve: 'Réserve', divers: 'Document' };

  /** Tous les documents du dossier, avec recherche par nom */
  function blocDocuments(d, docs) {
    const autres = docs.filter((x) => x.type === 'divers');
    const lies = docs.filter((x) => x.type !== 'divers');
    return (docs.length > 1 ? '<input type="text" class="doc-search" data-docsearch placeholder="Rechercher un document par son nom…" autocomplete="off" style="margin-bottom:12px">' : '') +
      (autres.length ? '<div class="docs">' + autres.map(vignette).join('') + '</div>' : '<p class="muted small" style="margin-top:0">Aucun document déposé.</p>') +
      (lies.length ? '<div class="small muted" style="margin:14px 0 6px">Aussi dans ce dossier (devis, PV)</div><div class="docs">' +
        lies.map((x) => vignette(Object.assign({}, x, { nom: x.nom }))
          .replace('<span class="doc-nom">', '<span class="doc-nom"><span class="doc-type">' + LIB_TYPE_DOC[x.type] + '</span> ')).join('') + '</div>' : '') +
      '<p class="muted small doc-vide" hidden>Aucun document ne correspond.</p>' +
      '<div class="actions" style="margin-top:12px"><button class="btn" data-act="deposer" data-id="' + d.id + '">+ Déposer des documents ou photos</button></div>';
  }

  /** Documents joints au devis (devis signé, annexes, plans…) */
  function blocDocsDevis(d, docs) {
    return (docs.length ? '<div class="small muted" style="margin:14px 0 6px">Documents du devis</div><div class="docs">' + docs.map(vignette).join('') + '</div>' : '') +
      '<div class="actions" style="margin-top:12px"><button class="btn" data-act="docDevis" data-id="' + d.id + '">' + (docs.length ? '+ Ajouter un document' : 'Joindre le devis') + '</button></div>';
  }

  function blocPV(d, docs) {
    const pv = docs.filter((x) => x.type === 'pv');
    const res = docs.filter((x) => x.type === 'reserve');
    return '<div class="actions" style="align-items:center;margin-bottom:10px">' + pillPV(d) +
      (d.pvDate ? '<span class="muted small">le ' + fr(d.pvDate) + '</span>' : '') + '</div>' +
      (d.pvStatut === 'avec_reserves' && d.pvReserves ? '<div class="help" style="white-space:pre-line"><strong>Réserves :</strong> ' + esc(d.pvReserves) + '</div>' : '') +
      (pv.length ? '<div class="docs">' + pv.map(vignette).join('') + '</div>' : '') +
      (res.length ? '<div class="small muted" style="margin:10px 0 6px">Photos des réserves</div><div class="docs">' + res.map(vignette).join('') + '</div>' : '') +
      '<div class="actions" style="margin-top:10px"><button class="btn" data-act="pv" data-id="' + d.id + '">' + (d.pvStatut || pv.length || res.length ? 'Compléter le PV' : 'Joindre le PV') + '</button></div>';
  }

  /** Réception d'une commande, dans la fiche et sur l'écran chantier */
  function blocReception(c) {
    const st = c.receptionStatut || '';
    const details = st ? [
      c.dateReception ? 'le ' + fr(c.dateReception) : '', c.receptionPar ? 'par ' + esc(c.receptionPar) : '',
      c.numBL ? 'BL ' + esc(c.numBL) : ''
    ].filter(Boolean).join(' · ') : '';
    return '<div style="background:var(--bg);border-radius:8px;padding:10px 12px;margin:0 0 10px">' +
      '<div class="actions" style="align-items:center;justify-content:space-between"><span><strong class="small">Réception</strong> ' + pillRecep(c) +
      (details ? ' <span class="muted small">' + details + '</span>' : '') + '</span>' +
      '<span class="actions">' + (st !== 'conforme' ? btnRecep(c, st ? 'primary' : '') : '') +
      (st ? '<button class="btn ghost" data-act="annulerReception" data-id="' + c.id + '">Annuler</button>' : '') + '</span></div>' +
      (c.receptionCommentaire && st ? '<div class="small" style="margin-top:6px;white-space:pre-line">' + esc(c.receptionCommentaire) + '</div>' : '') +
      (c.receptionPhoto ? '<a class="small" href="https://drive.google.com/file/d/' + esc(c.receptionPhoto) + '/view" target="_blank" rel="noopener">Voir la photo de réception</a>' : '') +
      '</div>';
  }

  function blocCommentaires(list) {
    if (!list.length) return '<p class="muted">Aucun commentaire pour l\'instant.</p>';
    return list.map((c) =>
      '<div class="comment"><div class="who">' + esc(c.auteur) + ' · ' + fr(c.date, true) +
      ' · <button class="link" data-act="modifCom" data-id="' + c.id + '">modifier</button> · <button class="link danger" data-act="supprCom" data-id="' + c.id + '">supprimer</button></div>' +
      (c.texte ? '<p>' + esc(c.texte) + '</p>' : '') +
      (c.photo ? '<a class="photo" href="https://drive.google.com/file/d/' + esc(c.photo) + '/view" target="_blank" rel="noopener">' +
        '<img src="https://drive.google.com/thumbnail?id=' + esc(c.photo) + '&sz=w480" alt="Photo du chantier" loading="lazy" onerror="this.outerHTML=\'<span class=alt>Voir la photo</span>\'"></a>' : '') +
      '</div>').join('');
  }

  /* ================================================================
   * ÉCRAN CHANTIER (TECHNICIEN, TÉLÉPHONE)
   * ================================================================ */
  /* ---------- Aides reprises de l'appli de base (recherche, filtres) ---------- */
  const motsDe = (q) => sansAccent(q).split(/[\s,;]+/).filter(Boolean);
  const mod = (k) => k !== 'discussion' && k !== 'materiel';
  const moi = () => S.data.user.email;
  const passee = (c) => c.statut !== 'demandee';
  const nb = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  /** Administrateur qui travaille aussi sur les chantiers : il déclare ses heures dans « Ma journée » (sans trajets ni zones) */
  const faitChantiers = (u) => !!u && (u.role === 'technicien' || (u.role === 'admin' && u.chantiers === 'oui'));
  const techniciens = () => (S.data.users || []).filter((u) => u.role === 'technicien' && u.actif !== 'non');
  const pillMessages = () => '';
  const totalNonLus = () => 0;
  const carteMessages = () => '';
  const carteNotifs = () => '';
  const prenom = (email) => String(nomUser(email) || '').split(' ')[0];
  function pillZone(z, km) {
    if (!z) return '';
    return '<span class="zone' + (z === 'GD' ? ' gd' : '') + '">' + (z === 'GD' ? 'Grand déplacement' : 'Zone ' + esc(z)) + '</span>' +
      (km !== undefined && km !== '' ? ' <span class="muted small">' + String(km).replace('.', ',') + ' km</span>' : '');
  }
  /** Zones du réglage « 1A:5,1B:10,2:20… » → [{ nom, min, max }] (même lecture que le programme Google) */
  function zonesTrajet() {
    const out = [];
    String(S.data.reglages.zones || '1A:5,1B:10,2:20,3:30,4:40,5:50').split(',').forEach((x, i) => {
      const p = String(x).trim().split(':');
      if (!p[0]) return;
      out.push({ nom: p.length > 1 ? p[0].trim().toUpperCase() : String(i + 1), min: out.length ? out[out.length - 1].max : 0, max: Number(String(p.length > 1 ? p[1] : p[0]).trim().replace(',', '.')) });
    });
    return out;
  }
  function libZone(z) {
    const zs = zonesTrajet();
    if (z === 'GD') return 'Grand déplacement (plus de ' + (zs.length ? zs[zs.length - 1].max : 0) + ' km)';
    const t = zs.find((x) => x.nom === z);
    return t ? 'Zone ' + t.nom + ' (' + nb(t.min) + ' à ' + nb(t.max) + ' km)' : 'Zone ' + z;
  }
  /** Lien WhatsApp avec un message déjà écrit (envoi par la personne, gratuit) */
  function lienWhatsApp(tel, texte) {
    let n = String(tel || '').replace(/[^\d+]/g, '');
    if (!n) return '';
    if (n.indexOf('+') === 0) n = n.slice(1); else if (n.indexOf('00') === 0) n = n.slice(2); else if (n.indexOf('0') === 0) n = '33' + n.slice(1);
    return 'https://wa.me/' + n + (texte ? '?text=' + encodeURIComponent(texte) : '');
  }
  const btnWhatsApp = (email, texte) => {
    const u = (S.data.users || []).find((x) => x.email === email);
    const l = u && lienWhatsApp(u.telephone, texte);
    return l ? '<a class="btn ghost small wa" href="' + l + '" target="_blank" rel="noopener" title="Écrire à ' + esc(u.nom || u.email) + ' sur WhatsApp">WhatsApp</a>' : '';
  };

  /** Jours fériés en France (même calcul que le programme Google) */
  const FERIES = {};
  function feries(an) {
    if (FERIES[an]) return FERIES[an];
    const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    const paques = an + '-' + String(mois).padStart(2, '0') + '-' + String(jour).padStart(2, '0');
    const out = {};
    ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].forEach((md) => { out[an + '-' + md] = true; });
    [1, 39, 50].forEach((n) => { out[addDays(paques, n)] = true; });
    return (FERIES[an] = out);
  }
  function jourTravaille(iso) {
    const js = new Date(iso + 'T12:00:00').getDay();
    if (joursOuvresListe().indexOf(js) < 0 || feries(Number(iso.slice(0, 4)))[iso]) return false;
    return !String(S.data.reglages.joursNonTravailles || '').split(',').map((x) => x.trim()).filter(Boolean)
      .some((x) => { const p = x.split('/'); return iso >= p[0].trim() && iso <= (p[1] || p[0]).trim(); });
  }

  /* ================================================================
   * ÉQUIPE : PRÉSENCES, TRAJETS, CONGÉS (repris de l'appli de base)
   * ================================================================ */
  const motifsAbsence = () => String(S.data.reglages.motifsAbsence || '').split(',').map((x) => x.trim()).filter(Boolean);
  const LIB_STATUT_CONGE = { demande: ['En attente', 'amber'], accepte: ['Validée', 'green'], refuse: ['Refusée', 'red'] };
  const pillConge = (c) => '<span class="pill ' + LIB_STATUT_CONGE[c.statut][1] + '">' + LIB_STATUT_CONGE[c.statut][0] + '</span>';
  function periodeConge(c) {
    const cr = (x) => (x && x !== 'journee' ? ' (' + LIB_CRENEAU[x].toLowerCase() + ')' : '');
    if (c.dateDebut === c.dateFin) return 'le ' + fr(c.dateDebut, true) + cr(c.creneauDebut);
    return 'du ' + fr(c.dateDebut, true) + cr(c.creneauDebut) + ' au ' + fr(c.dateFin, true) + cr(c.creneauFin);
  }
  /** Congé validé ce jour-là (journée entière ou demi-journée) */
  const congeDuJour = (email, date) => (S.data.conges || []).find((c) => c.email === email && c.statut === 'accepte' && c.dateDebut <= date && c.dateFin >= date);
  const pointageDe = (email, date) => (S.data.pointages || []).find((p) => p.email === email && p.date === date);
  const lieuxDe = (p) => { try { return JSON.parse(p.lieux || '[]'); } catch (e) { return []; } };
  function resumePointage(p) {
    if (!p) return '';
    if (p.statut === 'absent') return '<span class="pill grey">Absent</span> ' + esc(p.motif || '');
    return '<span class="ok-dot">✓</span> ' + lieuxDe(p).map((l) => esc(l.libelle || '') + (l.heures ? ' <span class="muted small">' + nb(Number(l.heures)) + ' h</span>' : '')).join(', ') + ' ' + pillZone(p.zone);
  }
  /** Chantiers prévus ce jour-là pour cette personne (planning) */
  function chantiersPrevus(email, date) {
    return S.data.dossiers.filter((d) => interventionsDe(d.id).some((x) =>
      String(x.techniciens || d.techniciens || '').split(',').indexOf(email) >= 0 && joursPeriode(x).some((j) => j.date === date)));
  }
  function lundiDe(iso) {
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2], 12);
    const n = (d.getDay() + 6) % 7;
    return addDays(iso, -n);
  }

  function carteEquipeJour() {
    const t = today();
    const techs = techniciens();
    if (!techs.length) return '<div class="card"><h2>Équipe aujourd\'hui</h2><p class="muted small">Ajoutez les techniciens dans les réglages.</p></div>';
    const conges = mod('conges') ? (S.data.conges || []).filter((c) => c.statut === 'demande').length : 0;
    if (!mod('presences')) return conges ? '<div class="card"><h2>Absences</h2><p style="margin:0"><a href="#/conges">' + conges + ' demande(s) d\'absence à valider</a></p></div>' : '';
    return '<div class="card"><h2>Équipe aujourd\'hui <span><a class="btn ghost" href="#/equipe">Voir la semaine</a></span></h2><ul class="mini-list">' +
      techs.map((u) => {
        const p = pointageDe(u.email, t);
        const cg = congeDuJour(u.email, t);
        const prevus = chantiersPrevus(u.email, t);
        const etat = p ? resumePointage(p) : cg ? '<span class="pill grey">' + esc(cg.motif) + '</span>'
          : '<span class="muted">Pas encore déclaré</span>' + (prevus.length ? ' <span class="muted small">· prévu : ' + prevus.map((d) => esc(nomChantier(d))).join(', ') + '</span>' : '');
        return '<li><span><strong>' + esc(u.nom || u.email) + '</strong></span><span style="text-align:right">' + etat + '</span></li>';
      }).join('') + '</ul>' +
      (conges ? '<p style="margin:10px 0 0"><a href="#/conges">' + conges + ' demande(s) d\'absence à valider</a></p>' : '') + '</div>';
  }


  /* ---------- Recherche avec suggestions : on tape, les chantiers qui correspondent s'affichent dessous, un clic choisit ----------
   * opts.items() → [{ titre, sous, texte, groupe, toujours }] ; opts.choisir(item) ; opts.toutAuFocus : liste complète sans rien taper */
  function suggestions(input, opts) {
    const box = document.createElement('div');
    box.className = 'loupe-res';
    box.setAttribute('role', 'listbox');
    box.hidden = true;
    input.parentElement.appendChild(box);
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    let liste = [], actif = -1;
    const fermer = () => { box.hidden = true; actif = -1; input.setAttribute('aria-expanded', 'false'); };
    const surligner = () => box.querySelectorAll('[data-i]').forEach((el) => {
      el.classList.toggle('actif', Number(el.dataset.i) === actif);
      if (Number(el.dataset.i) === actif) el.scrollIntoView({ block: 'nearest' });
    });
    const montrer = () => {
      const mots = motsDe(opts.requete ? opts.requete() : input.value);
      if (!mots.length && !opts.toutAuFocus) { fermer(); return; }
      liste = opts.items().filter((it) => it.toujours || mots.every((m) => it.texte.indexOf(m) >= 0));
      const vrais = liste.filter((it) => !it.toujours).length;
      let groupe = null;
      box.innerHTML = (vrais ? '' : '<div class="loupe-vide">Aucun chantier ne correspond.</div>') +
        liste.slice(0, opts.max || 60).map((it, i) => {
          const titre = it.groupe && it.groupe !== groupe ? '<div class="loupe-groupe">' + esc(it.groupe) + '</div>' : '';
          groupe = it.groupe || groupe;
          return titre + '<div class="loupe-item" role="option" data-i="' + i + '"><span><strong>' + esc(it.titre) + '</strong>' +
            (it.sous ? '<small>' + esc(it.sous) + '</small>' : '') + '</span>' + (it.fin || '') + '</div>';
        }).join('') + (vrais > (opts.max || 60) ? '<div class="loupe-vide">… et ' + (vrais - (opts.max || 60)) + ' autres : précisez la recherche.</div>' : '');
      actif = mots.length && vrais ? 0 : -1;
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      surligner();
    };
    const choisir = (i) => { const it = liste[i]; if (!it) return; fermer(); opts.choisir(it); };
    input.addEventListener('input', montrer);
    input.addEventListener('focus', () => { if (opts.toutAuFocus || input.value) montrer(); });
    input.addEventListener('blur', () => setTimeout(fermer, 150));
    input.addEventListener('keydown', (ev) => {
      if (box.hidden) { if (ev.key === 'ArrowDown') montrer(); return; }
      const n = Math.min(liste.length, opts.max || 60);
      if (ev.key === 'ArrowDown') { actif = Math.min(n - 1, actif + 1); surligner(); ev.preventDefault(); }
      else if (ev.key === 'ArrowUp') { actif = Math.max(0, actif - 1); surligner(); ev.preventDefault(); }
      else if (ev.key === 'Enter') { if (actif >= 0) { choisir(actif); ev.preventDefault(); } }
      else if (ev.key === 'Escape') fermer();
    });
    // mousedown : garder le champ actif pendant le clic (sinon la liste se ferme avant)
    box.addEventListener('mousedown', (ev) => ev.preventDefault());
    box.addEventListener('click', (ev) => { const el = ev.target.closest('[data-i]'); if (el) choisir(Number(el.dataset.i)); });
  }
  /** Suggestions tirées des cartes d'une liste de chantiers : un clic ouvre le chantier */
  function suggestionsCartes(input, selecteur) {
    suggestions(input, {
      items: () => Array.from(document.querySelectorAll(selecteur)).map((c) => ({
        titre: (c.querySelector('.t') || c.querySelector('a') || c).textContent.trim(),
        sous: Array.from(c.querySelectorAll('.when')).map((x) => x.textContent.trim()).join(' · '),
        texte: c.dataset.texte || c.dataset.cherche || '',
        lien: c.getAttribute('href') || (c.querySelector('a') || {}).getAttribute && c.querySelector('a').getAttribute('href'),
        fin: '<span class="muted small">' + ((c.querySelector('.progress-line strong') || {}).textContent || '') + '</span>'
      })),
      choisir: (it) => { if (it.lien) location.hash = it.lien; }
    });
  }

  /* ---------- Filtres et tri des listes de chantiers (écran admin « Chantiers » et écran technicien) ----------
   * Chaque carte porte ses infos dans des attributs data-f… ; les filtres se cumulent et sont gardés
   * pendant la connexion (S.filtres), puis repartent à zéro au prochain chargement de l'appli. */
  const FILTRES = ['periode', 'commune', 'zone', 'client', 'tech', 'etat', 'av', 'alerte'];
  const communeDe = (d) => { const m = String(d.lieu || '').match(/\b\d{5}\s+([^,]+?)\s*$/); return m ? m[1].trim() : ''; };
  /** Premier et dernier jour du chantier (interventions, sinon dates du dossier) */
  function bornesChantier(d) {
    const its = interventionsDe(d.id);
    if (its.length) {
      const jours = its.flatMap(joursPeriode).map((j) => j.date).sort();
      return [jours[0], jours[jours.length - 1]];
    }
    const deb = d.dateDebut || '';
    return [deb, d.dateFin && d.dateFin >= deb ? d.dateFin : deb];
  }
  /** Attributs de filtre d'une carte */
  function attrsFiltre(d, fini) {
    const b = bornesChantier(d);
    const techs = (d.techniciens || '').split(',').filter(Boolean);
    const av = Number(d.avancement) || 0;
    const etat = d.etape === 'facture' ? 'facture' : d.etape === 'termine' ? 'termine' : d.etape === 'en_cours' ? 'en_cours' : 'planifie';
    const alertes = [mod('discussion') && (S.data.nonLus || {})[d.id] ? 'messages' : '',
      mod('materiel') && S.data.commandes.some((c) => c.dossierId === d.id && !passee(c)) ? 'materiel' : '',
      !b[0] ? 'sansdate' : '', !techs.length ? 'sanstech' : ''].filter(Boolean).join(' ');
    const a = { debut: b[0], fin: b[1], commune: sansAccent(communeDe(d)), zone: d.zone || '', client: sansAccent(nomClient(d)),
      techs: techs.join(','), etat, av: av >= 100 ? '100' : av > 0 ? 'encours' : '0', alertes, avn: av, fini: fini ? '1' : '' };
    return Object.keys(a).map((k) => ' data-f' + k + '="' + esc(a[k]) + '"').join('');
  }
  /** Bandeau de filtres (listes construites à partir des chantiers de l'écran) */
  function barreFiltres(cle, dossiers) {
    const f = (S.filtres = S.filtres || {})[cle] = S.filtres[cle] || {};
    const uniques = (fn) => Array.from(new Map(dossiers.map((d) => [sansAccent(fn(d)), fn(d)]).filter((x) => x[0])).entries())
      .sort((a, b) => a[0].localeCompare(b[0])).map((x) => [x[0], x[1]]);
    const zones = Array.from(new Set(dossiers.map((d) => d.zone).filter(Boolean))).sort().map((z) => [z, z === 'GD' ? 'Grand déplacement' : 'Zone ' + z]);
    const sel = (nom, lib, opts) => '<label class="field filtre"><span>' + lib + '</span><select data-filtre="' + nom + '"><option value="">Tous</option>' +
      opts.map((o) => '<option value="' + esc(o[0]) + '"' + (f[nom] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    const actifs = FILTRES.filter((k) => f[k]).length;
    return '<details class="card filtres" id="' + cle + '-filtrage"' + (actifs || f.ouvert ? ' open' : '') + '><summary>Filtres et tri' +
      ' <span class="pill' + (actifs ? ' orange' : '') + '" data-filtres-nb>' + (actifs ? actifs + ' actif' + (actifs > 1 ? 's' : '') : 'aucun') + '</span>' +
      ' <span class="muted small" data-filtres-compte></span></summary>' +
      '<div class="filtres-grille">' +
      sel('periode', 'Période', [['semaine', 'Cette semaine'], ['mois', 'Ce mois-ci'], ['moisprochain', 'Le mois prochain'], ['avenir', 'À venir'], ['passes', 'Passés'], ['perso', 'Dates au choix…']]) +
      '<label class="field filtre" data-perso' + (f.periode === 'perso' ? '' : ' hidden') + '><span>Du</span><input type="date" data-filtre="du" value="' + esc(f.du || '') + '"></label>' +
      '<label class="field filtre" data-perso' + (f.periode === 'perso' ? '' : ' hidden') + '><span>Au</span><input type="date" data-filtre="au" value="' + esc(f.au || '') + '"></label>' +
      sel('commune', 'Commune', uniques(communeDe)) +
      (dossiers.some((d) => d.zone) ? sel('zone', 'Zone de trajet', zones) : '') +
      sel('client', 'Client', uniques(nomClient)) +
      sel('tech', 'Technicien', techniciens().map((u) => [u.email, u.nom || u.email]).concat([['aucun', 'Sans technicien']])) +
      sel('etat', 'État', [['planifie', 'Planifié'], ['en_cours', 'En cours'], ['termine', 'Terminé (à facturer)'], ['facture', 'Facturé']]) +
      sel('av', 'Avancement', [['0', 'Pas commencé (0 %)'], ['encours', 'En cours (1 à 99 %)'], ['100', 'Fini (100 %)']]) +
      sel('alerte', 'À surveiller', [mod('discussion') ? ['messages', 'Messages non lus'] : null, mod('materiel') ? ['materiel', 'Matériel demandé'] : null,
        ['sansdate', 'Sans date'], ['sanstech', 'Sans technicien']].filter(Boolean)) +
      '<label class="field filtre"><span>Trier par</span><select data-filtre="tri">' +
      [['', 'Ordre habituel'], ['date', 'Date : la plus proche d\'abord'], ['date-desc', 'Date : la plus récente d\'abord'], ['commune', 'Commune (A → Z)'],
        ['client', 'Client (A → Z)'], ['av', 'Avancement : le moins avancé d\'abord'], ['av-desc', 'Avancement : le plus avancé d\'abord']]
        .map((o) => '<option value="' + o[0] + '"' + ((f.tri || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' +
      '</div><div class="actions" style="margin-top:4px"><button type="button" class="btn small" data-filtres-effacer>Effacer les filtres</button></div></details>';
  }
  const filtresDe = (cle) => ((S.filtres || {})[cle]) || {};
  /** Un filtre qui vise les chantiers terminés les fait apparaître, même masqués */
  const filtresElargissent = (f) => f.etat === 'termine' || f.etat === 'facture' || f.av === '100';
  /** Bornes de la période choisie (dates ISO), ou null */
  function periodeDe(f) {
    const t = today();
    const lundi = lundiDe(t);
    const debMois = t.slice(0, 8) + '01';
    const moisSuiv = (iso) => { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() + 1, 1); return isoLocal(d); };
    switch (f.periode) {
      case 'semaine': return [lundi, addDays(lundi, 6)];
      case 'mois': return [debMois, addDays(moisSuiv(debMois), -1)];
      case 'moisprochain': { const m = moisSuiv(debMois); return [m, addDays(moisSuiv(m), -1)]; }
      case 'avenir': return [addDays(t, 1), '9999-12-31'];
      case 'passes': return ['0000-01-01', addDays(t, -1)];
      case 'perso': return f.du || f.au ? [f.du || '0000-01-01', f.au || '9999-12-31'] : null;
      default: return null;
    }
  }
  /** La carte passe-t-elle les filtres ? */
  function passeFiltres(c, f) {
    const x = c.dataset;
    const per = periodeDe(f);
    if (per) {
      if (!x.fdebut) return false;
      // « À venir » : commence après aujourd'hui ; « Passés » : fini avant aujourd'hui ; sinon le chantier chevauche la période
      if (f.periode === 'avenir' ? x.fdebut < per[0] : f.periode === 'passes' ? x.ffin > per[1] : (x.fdebut > per[1] || x.ffin < per[0])) return false;
    }
    if (f.commune && x.fcommune !== f.commune) return false;
    if (f.zone && x.fzone !== f.zone) return false;
    if (f.client && x.fclient !== f.client) return false;
    if (f.tech && (f.tech === 'aucun' ? x.ftechs !== '' : x.ftechs.split(',').indexOf(f.tech) < 0)) return false;
    if (f.etat && x.fetat !== f.etat) return false;
    if (f.av && x.fav !== f.av) return false;
    if (f.alerte && x.falertes.split(' ').indexOf(f.alerte) < 0) return false;
    return true;
  }
  /** Trie les cartes de chaque groupe ; « Ordre habituel » remet l'ordre d'origine */
  function trierCartes(conteneurs, tri) {
    const cleTri = {
      date: (c) => c.dataset.fdebut || '9999', 'date-desc': (c) => c.dataset.ffin || '',
      commune: (c) => c.dataset.fcommune || '~', client: (c) => c.dataset.fclient || '~',
      av: (c) => Number(c.dataset.favn), 'av-desc': (c) => Number(c.dataset.favn)
    }[tri];
    conteneurs.forEach((g) => {
      const cartes = Array.from(g.querySelectorAll(':scope > .terrain-card'));
      cartes.forEach((c, i) => { if (c.dataset.ordre === undefined) c.dataset.ordre = i; });
      cartes.sort((a, b) => {
        if (!cleTri) return a.dataset.ordre - b.dataset.ordre;
        const ka = cleTri(a), kb = cleTri(b);
        const r = ka < kb ? -1 : ka > kb ? 1 : a.dataset.ordre - b.dataset.ordre;
        return tri === 'date-desc' || tri === 'av-desc' ? -r : r;
      }).forEach((c) => g.appendChild(c));
    });
  }
  /** Met à jour le bandeau (nombre de filtres actifs, chantiers trouvés) */
  function majBandeau(cle, n) {
    const b = $('#' + cle + '-filtrage');
    if (!b) return;
    const actifs = FILTRES.filter((k) => filtresDe(cle)[k]).length;
    const nb = b.querySelector('[data-filtres-nb]');
    nb.textContent = actifs ? actifs + ' actif' + (actifs > 1 ? 's' : '') : 'aucun';
    nb.classList.toggle('orange', !!actifs);
    b.querySelector('[data-filtres-compte]').textContent = '· ' + n + ' chantier' + (n > 1 ? 's' : '');
  }
  function brancherFiltres(cle, refiltrer) {
    const b = $('#' + cle + '-filtrage');
    if (!b) return;
    const f = S.filtres[cle];
    b.ontoggle = () => { f.ouvert = b.open; };
    b.querySelectorAll('[data-filtre]').forEach((el) => {
      el.onchange = () => {
        f[el.dataset.filtre] = el.value;
        if (el.dataset.filtre === 'periode') b.querySelectorAll('[data-perso]').forEach((x) => { x.hidden = el.value !== 'perso'; });
        refiltrer();
      };
    });
    b.querySelector('[data-filtres-effacer]').onclick = () => {
      FILTRES.concat(['du', 'au', 'tri']).forEach((k) => { delete f[k]; });
      b.querySelectorAll('[data-filtre]').forEach((el) => { el.value = ''; });
      b.querySelectorAll('[data-perso]').forEach((x) => { x.hidden = true; });
      refiltrer();
    };
  }

  function vueTerrain() {
    // Un chantier à 100 % compte comme terminé dans cette liste, même s'il n'est pas encore passé « À facturer »
    const a100 = (d) => (Number(d.avancement) || 0) >= 100;
    const enCours = S.data.dossiers.filter((d) => ouvert(d) && !a100(d) && (['planifie', 'en_cours'].indexOf(d.etape) >= 0 || (d.dateDebut && ['commande', 'materiel'].indexOf(d.etape) >= 0)))
      .sort((a, b) => ((a.dateDebut || 'z') < (b.dateDebut || 'z') ? -1 : 1));
    // Chantiers terminés (à 100 %, à facturer ou facturés) : masqués par défaut, du plus récent au plus ancien
    const finDe = (d) => d.dateFinChantier || d.dateCloture || d.dateFin || '';
    const termines = S.data.dossiers.filter((d) => ((d.etape === 'termine' || d.etape === 'facture') && (d.dateDebut || d.dateFinChantier)) ||
      (a100(d) && ['planifie', 'en_cours', 'commande', 'materiel'].indexOf(d.etape) >= 0 && ouvert(d)))
      .sort((a, b) => (finDe(a) > finDe(b) ? -1 : 1));
    const miens = enCours.filter((d) => (d.techniciens || '').split(',').indexOf(moi()) >= 0);
    const autres = enCours.filter((d) => miens.indexOf(d) < 0);
    const carte = (d) => {
      const fini = d.etape === 'termine' || d.etape === 'facture' || a100(d);
      const dem = mod('materiel') ? S.data.commandes.filter((c) => c.dossierId === d.id && !passee(c)).length : 0;
      const texte = sansAccent([nomChantier(d), nomClient(d), d.lieu, d.chantier, d.numCommande, d.numDevis,
        (d.techniciens || '').split(',').filter(Boolean).map(nomUser).join(' ')].join(' '));
      return '<a class="terrain-card" href="#/terrain/' + d.id + '" data-texte="' + esc(texte) + '"' + attrsFiltre(d, fini) + '><div class="t">' + esc(nomChantier(d)) + '</div>' +
        '<div class="when">' + (fini ? (d.etape === 'facture' ? 'Facturé' : d.etape === 'termine' ? 'Terminé' : 'À 100 %') + (finDe(d) ? ' le ' + fr(finDe(d)) : '') : (datesChantier(d) || 'date à définir')) + (d.lieu ? ' · ' + esc(d.lieu) : '') + '</div>' +
        (d.zone || dem || (S.data.nonLus || {})[d.id] || fini ? '<div style="margin:-4px 0 10px">' + (fini ? pillEtape(d) + ' ' : '') + pillMessages(d.id) + ' ' + pillZone(d.zone, d.distanceKm) + (dem ? ' <span class="pill orange">' + dem + ' demande(s) de matériel</span>' : '') + '</div>' : '') +
        '<div class="progress-line"><div class="progress"><span style="width:' + (Number(d.avancement) || 0) + '%"></span></div><strong>' + (Number(d.avancement) || 0) + ' %</strong></div></a>';
    };
    const voir = !!S.terrainTermines;
    return '<div class="page-head"><div><h1>Infos chantiers</h1><p>Touchez un chantier pour noter l\'avancement.</p></div>' +
      (termines.length ? '<div class="actions"><button type="button" class="btn' + (voir ? ' primary' : '') + '" id="terrain-termines" aria-pressed="' + voir + '">' +
        (voir ? 'Masquer' : 'Afficher') + ' les chantiers terminés (' + termines.length + ')</button></div>' : '') + '</div>' +
      '<div class="loupe" style="margin-bottom:16px"><svg class="loupe-ico" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input type="search" id="terrain-q" placeholder="Rechercher un chantier : client, commune, technicien, n° de devis…" aria-label="Rechercher un chantier" autocomplete="off" value="' + esc(S.terrainQ || '') + '"></div>' +
      barreFiltres('terrain', enCours.concat(termines)) +
      '<div id="terrain-liste">' +
      (miens.length ? '<div class="terrain-groupe"><h2 class="section-title" style="margin-top:0">Mes chantiers</h2>' + miens.map(carte).join('') + '</div>' : '') +
      (autres.length ? '<div class="terrain-groupe"><h2 class="section-title"' + (miens.length ? '' : ' style="margin-top:0"') + '>' + (miens.length ? 'Autres chantiers' : 'Chantiers en cours et planifiés') + '</h2>' + autres.map(carte).join('') + '</div>' : '') +
      (termines.length ? '<div class="terrain-groupe" data-groupe="termines"><h2 class="section-title">Chantiers terminés</h2>' + termines.map(carte).join('') + '</div>' : '') +
      '</div>' +
      '<p class="muted small" id="terrain-vide" hidden>' + (enCours.length || termines.length ? 'Aucun chantier ne correspond.' : 'Aucun chantier planifié pour l\'instant.') + '</p>';
  }
  /** Liste des chantiers : recherche à plusieurs mots ; les terminés n'apparaissent que sur demande (la recherche les inclut) */
  function filtrerTerrain() {
    const mots = motsDe(S.terrainQ || '');
    const f = filtresDe('terrain');
    const voirFinis = S.terrainTermines || mots.length || filtresElargissent(f);
    const groupes = Array.from(document.querySelectorAll('#terrain-liste .terrain-groupe'));
    trierCartes(groupes, f.tri);
    let n = 0;
    groupes.forEach((g) => {
      let vus = 0;
      g.querySelectorAll('.terrain-card').forEach((c) => {
        const ok = (!c.dataset.ffini || voirFinis) && mots.every((m) => c.dataset.texte.indexOf(m) >= 0) && passeFiltres(c, f);
        c.hidden = !ok;
        if (ok) vus++;
      });
      g.hidden = !vus;
      n += vus;
    });
    majBandeau('terrain', n);
    const v = $('#terrain-vide');
    if (v) v.hidden = n > 0;
  }

  function vueTableauTech() {
    const t = today();
    // Comme sur l'écran « Chantiers » : un chantier à 100 % compte comme terminé
    const fini = (d) => d.etape === 'termine' || (Number(d.avancement) || 0) >= 100;
    const enCours = S.data.dossiers.filter((d) => ouvert(d) && !fini(d) && (['planifie', 'en_cours'].indexOf(d.etape) >= 0 || (d.dateDebut && ['commande', 'materiel'].indexOf(d.etape) >= 0)));
    const termines = S.data.dossiers.filter((d) => ouvert(d) && fini(d) && (d.etape === 'termine' || ['planifie', 'en_cours', 'commande', 'materiel'].indexOf(d.etape) >= 0));
    const aLui = (d) => (d.techniciens || '').split(',').indexOf(moi()) >= 0;
    const auJour = (d) => interventionsDe(d.id).some((x) => joursPeriode(x).some((j) => j.date === t));
    const tri = (a, b) => (auJour(b) - auJour(a)) || (aLui(b) - aLui(a)) || ((a.dateDebut || 'z') < (b.dateDebut || 'z') ? -1 : 1);
    const ajd = enCours.filter((d) => auJour(d) && aLui(d));
    const nonLus = totalNonLus();
    const demandes = S.data.commandes.filter((c) => !passee(c) && c.demandePar === (S.data.user.nom || S.data.user.email)).length;
    const p = pointageDe(moi(), t);
    const carte = (d) => {
      const techs = (d.techniciens || '').split(',').filter(Boolean);
      const texte = sansAccent([nomChantier(d), nomClient(d), d.lieu, d.numCommande, d.numDevis, techs.map(nomUser).join(' ')].join(' '));
      const filtres = [aLui(d) ? 'miens' : '', auJour(d) ? 'jour' : '', (S.data.nonLus || {})[d.id] ? 'messages' : '', fini(d) ? 'termines' : 'encours'].join(' ');
      return '<a class="terrain-card" href="#/terrain/' + d.id + '" data-texte="' + esc(texte) + '" data-filtres="' + filtres + '"' + attrsFiltre(d, fini(d)) + '>' +
        '<div class="t">' + esc(nomChantier(d)) + (auJour(d) ? ' <span class="pill orange">Aujourd\'hui</span>' : '') + '</div>' +
        '<div class="when">' + esc(nomClient(d)) + (d.lieu ? ' · ' + esc(d.lieu) : '') + '</div>' +
        '<div class="when">' + (d.etape === 'termine' ? 'Terminé ' + fr(d.dateFinChantier) : fini(d) ? 'À 100 %' : (datesChantier(d) || 'date à définir')) +
        (techs.length ? ' · ' + techs.map((e) => esc(prenom(e))).join(', ') : '') + '</div>' +
        '<div style="margin:-4px 0 10px">' + pillMessages(d.id) + ' ' + pillZone(d.zone, d.distanceKm) + '</div>' +
        '<div class="progress-line"><div class="progress"><span style="width:' + (Number(d.avancement) || 0) + '%"></span></div><strong>' + (Number(d.avancement) || 0) + ' %</strong></div></a>';
    };
    const tuile = (n, lib, filtre, alerte) => (filtre ? '<button type="button" data-techfiltre="' + filtre + '"' : '<div') + ' class="stat' + (alerte && n ? ' alert' : '') + '">' +
      '<div class="n">' + n + '</div><div class="l">' + lib + '</div>' + (filtre ? '</button>' : '</div>');
    return '<div class="page-head"><div><h1>Bonjour ' + esc(prenom(moi())) + '</h1><p>' + fr(t, true) + '</p></div>' + (modActif('sav') ? '<div class="actions">' + boutonSav() + '</div>' : '') + '</div>' +
      (mod('presences') && !p && jourTravaille(t) && !congeDuJour(moi(), t) ? '<a class="note-orange" href="#/journee" style="display:block;text-decoration:none">📋 Ta journée n\'est pas encore déclarée. <strong>La remplir</strong></a>' : '') +
      carteNotifs() + carteMessages() + '<div style="height:16px"></div>' +
      '<div class="loupe" style="margin-bottom:16px"><input type="search" id="tech-q" placeholder="Rechercher un chantier : client, commune, n° de commande…" aria-label="Rechercher un chantier" autocomplete="off" value="' + esc(S.techQ || '') + '"></div>' +
      '<div class="stats tech" id="tech-tuiles" style="margin-bottom:16px">' +
      tuile(ajd.length, 'chantier(s) pour moi aujourd\'hui', 'jour', false) +
      tuile(enCours.filter(aLui).length, 'mes chantiers en cours', 'miens', false) +
      (mod('discussion') ? tuile(nonLus, 'message(s) non lu(s)', 'messages', true) : '') +
      (mod('materiel') ? tuile(demandes, 'demande(s) de matériel en attente', '', false) : '') + '</div>' +
      '<div class="actions" role="group" aria-label="Filtrer les chantiers" style="margin-bottom:12px" id="tech-filtres">' +
      [['encours', 'En cours (' + enCours.length + ')'], ['miens', 'Les miens'], ['jour', 'Aujourd\'hui'], ['messages', 'Messages non lus'], ['termines', 'Terminés (' + termines.length + ')']]
        .filter((f) => f[0] !== 'messages' || mod('discussion')).map((f) => '<button type="button" class="btn small' + ((S.techFiltre || 'encours') === f[0] ? ' primary' : '') + '" data-techfiltre="' + f[0] + '">' + f[1] + '</button>').join('') + '</div>' +
      barreFiltres('tech', enCours.concat(termines)) +
      '<div id="tech-liste">' + enCours.slice().sort(tri).map(carte).join('') + termines.map(carte).join('') + '</div>' +
      '<p class="muted small" id="tech-vide" hidden>Aucun chantier ne correspond.</p>';
  }
  function filtrerTech() {
    const mots = motsDe(S.techQ || '');
    const f = S.techFiltre || 'encours';
    const ff = filtresDe('tech');
    trierCartes([$('#tech-liste')].filter(Boolean), ff.tri);
    let n = 0;
    document.querySelectorAll('#tech-liste .terrain-card').forEach((c) => {
      const tags = c.dataset.filtres.split(' ');
      // La recherche (et un filtre sur les chantiers terminés) porte sur tous les chantiers, terminés compris
      const okFiltre = mots.length || filtresElargissent(ff) ? true : f === 'termines' ? tags.indexOf('termines') >= 0
        : f === 'messages' ? tags.indexOf('messages') >= 0 : tags.indexOf('encours') >= 0 && (f === 'encours' || tags.indexOf(f) >= 0);
      const ok = okFiltre && mots.every((m) => c.dataset.texte.indexOf(m) >= 0) && passeFiltres(c, ff);
      c.hidden = !ok;
      if (ok) n++;
    });
    majBandeau('tech', n);
    const v = $('#tech-vide');
    if (v) v.hidden = n > 0;
  }


  function vueJournee(dateParam, emailParam) {
    const t = today();
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= t ? dateParam : t;
    const email = estAdmin() && emailParam ? emailParam : moi();
    const pourAutre = email !== moi();
    const p = pointageDe(email, date);
    const cg = congeDuJour(email, date);
    const prevus = chantiersPrevus(email, date);
    // Chantiers proposés : ni terminés ni à 100 % (sauf s'ils sont déjà choisis dans la journée enregistrée)
    const dejaChoisis = p && p.statut === 'present' ? lieuxDe(p).map((l) => l.dossierId).filter(Boolean) : [];
    const chantiers = S.data.dossiers.filter((d) => dejaChoisis.indexOf(d.id) >= 0 ||
      (ouvert(d) && d.etape !== 'termine' && (Number(d.avancement) || 0) < 100 && (['planifie', 'en_cours'].indexOf(d.etape) >= 0 || d.dateDebut)))
      .sort((a, b) => (nomChantier(a) < nomChantier(b) ? -1 : 1));
    const texteDe = (d) => sansAccent([nomChantier(d), nomClient(d), d.lieu, d.chantier, d.numDevis, d.numCommande].join(' '));
    // En tête : les chantiers inscrits dans l'agenda ce jour-là (les siens d'abord), puis ses autres chantiers, puis le reste
    const auJour = (d) => interventionsDe(d.id).some((x) => joursPeriode(x).some((j) => j.date === date));
    const aLui = (d) => (d.techniciens || '').split(',').indexOf(email) >= 0;
    const groupeAgenda = chantiers.filter(auJour).sort((a, b) => aLui(b) - aLui(a));
    const groupeMiens = chantiers.filter((d) => !auJour(d) && aLui(d));
    const groupeAutres = chantiers.filter((d) => !auJour(d) && !aLui(d));
    let lieux = p && p.statut === 'present' ? lieuxDe(p) : prevus.map((d) => ({ dossierId: d.id }));
    if (!lieux.length) lieux = [{ dossierId: '' }];
    const opt = (d, sel) => '<option value="' + d.id + '"' + (sel === d.id ? ' selected' : '') + '>' + esc(nomChantier(d)) + (d.lieu ? ' – ' + esc(d.lieu) : '') + '</option>';
    // Avec une recherche, seuls les chantiers qui contiennent tous les mots restent (le chantier déjà choisi reste toujours)
    const groupe = (lib, liste, sel, mots) => {
      const l = liste.filter((d) => d.id === sel || (mots || []).every((m) => texteDe(d).indexOf(m) >= 0));
      return l.length ? '<optgroup label="' + esc(lib) + '">' + l.map((d) => opt(d, sel)).join('') + '</optgroup>' : '';
    };
    const optionsChantier = (sel, mots) => {
      const corps = groupe('Dans l\'agenda le ' + fr(date), groupeAgenda, sel, mots) +
        groupe(estAdmin() && email !== moi() ? 'Ses autres chantiers' : 'Mes autres chantiers', groupeMiens, sel, mots) +
        groupe('Autres chantiers', groupeAutres, sel, mots);
      return '<option value="">' + (mots && mots.length ? (corps ? 'Choisir parmi les chantiers trouvés…' : 'Aucun chantier trouvé') : 'Choisir un chantier…') + '</option>' + corps +
        '<option value="__autre"' + (sel === '__autre' ? ' selected' : '') + '>Autre lieu (dépôt, fournisseur…)</option>';
    };
    S.optionsJournee = optionsChantier;
    // Pour la recherche à suggestions : chantiers dans l'ordre des groupes, puis « Autre lieu »
    const enItem = (g) => (d) => ({ id: d.id, titre: nomChantier(d), sous: [nomClient(d) !== nomChantier(d) ? nomClient(d) : '', d.lieu].filter(Boolean).join(' · '), texte: texteDe(d), groupe: g });
    S.itemsJournee = [].concat(
      groupeAgenda.map(enItem('Dans l\'agenda le ' + fr(date))),
      groupeMiens.map(enItem(estAdmin() && email !== moi() ? 'Ses autres chantiers' : 'Mes autres chantiers')),
      groupeAutres.map(enItem('Autres chantiers')),
      [{ id: '__autre', titre: 'Autre lieu (dépôt, fournisseur…)', sous: 'Taper l\'adresse ensuite', texte: '', toujours: true }]);
    const nomDe = (id) => { const d = id && id !== '__autre' && parId(id); return d ? nomChantier(d) : id === '__autre' ? 'Autre lieu (dépôt, fournisseur…)' : ''; };
    const ligneLieu = (l) => '<div class="lieu-ligne" data-lieu' + (l.lat && !l.dossierId ? ' data-lat="' + esc(l.lat) + '" data-lng="' + esc(l.lng) + '"' : '') + '>' +
      '<div><div class="loupe loupe-petite"><svg class="loupe-ico" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input type="search" name="lieu_q" placeholder="Taper le client, la commune… ou toucher pour la liste" aria-label="Chantier" autocomplete="off" value="' + esc(nomDe(l.dossierId || (l.libelle ? '__autre' : ''))) + '"></div>' +
      '<select name="lieu_chantier" aria-label="Chantier" hidden>' + optionsChantier(l.dossierId || (l.libelle ? '__autre' : '')) + '</select>' +
      '<input type="text" name="lieu_adresse" placeholder="Adresse ou commune du lieu" value="' + esc(!l.dossierId ? (l.libelle || '') : '') + '" style="margin-top:6px"' + (l.dossierId || !l.libelle ? ' hidden' : '') + '>' +
      '<div class="lieu-temps"><select name="lieu_temps" aria-label="Temps passé">' +
      [['journee', 'Toute la journée'], ['matin', 'Le matin'], ['apres_midi', 'L\'après-midi'], ['heures', 'Nombre d\'heures…']]
        .map((o) => '<option value="' + o[0] + '"' + ((l.temps || 'journee') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
      '<input type="number" name="lieu_heures" min="0.5" max="14" step="0.5" inputmode="decimal" placeholder="Heures" value="' + esc(l.temps === 'heures' ? l.heures : '') + '"' + (l.temps === 'heures' ? '' : ' hidden') + ' aria-label="Nombre d\'heures"></div></div>' +
      '<button type="button" class="btn ghost danger" data-retirer-lieu aria-label="Retirer ce lieu">✕</button></div>';
    const hist = [];
    for (let i = 0; i < 14; i++) {
      const j = addDays(t, -i);
      const pj = pointageDe(email, j);
      const cj = congeDuJour(email, j);
      const js = new Date(j + 'T12:00:00').getDay();
      if (!pj && !cj && (js === 0 || js === 6)) continue;
      hist.push('<li><span>' + fr(j, true) + '</span><span style="text-align:right">' +
        (pj ? resumePointage(pj) : cj ? '<span class="pill grey">' + esc(cj.motif) + '</span>' : '<span class="ko-dot">Non déclaré</span>') +
        (j !== date ? ' <a class="btn ghost small" href="#/journee/' + j + (pourAutre ? '/' + encodeURIComponent(email) : '') + '">' + (pj ? 'Modifier' : 'Remplir') + '</a>' : '') + '</span></li>');
    }
    return (pourAutre ? '<a class="back" href="#/equipe">← Équipe</a>' : '') +
      '<div class="page-head"><div><h1>' + (pourAutre ? 'Journée de ' + esc(nomUser(email)) : 'Ma journée') + '</h1><p>' + fr(date, true) + (date === t ? ' · aujourd\'hui' : '') + '</p></div>' +
      '<div class="actions"><input type="date" id="j-date" value="' + date + '" max="' + t + '" aria-label="Choisir le jour"></div></div>' +
      (cg ? '<div class="note-orange">Absence validée ' + periodeConge(cg) + ' : ' + esc(cg.motif) + '.</div>' : '') +
      (p ? '<div class="card" style="margin-bottom:16px"><div class="recap-jour"><strong>Déjà enregistré :</strong> ' + resumePointage(p) +
        (p.distanceKm ? ' <span class="muted small">(' + String(p.distanceKm).replace('.', ',') + ' km à vol d\'oiseau)</span>' : '') + '</div></div>' : '') +
      '<form class="card" id="f-journee" data-date="' + date + '" data-email="' + esc(email) + '">' +
      '<div class="choix-jour" role="radiogroup" aria-label="Présence">' +
      '<label><input type="radio" name="statut" value="present"' + (!p || p.statut === 'present' ? ' checked' : '') + '><span>J\'étais présent</span></label>' +
      '<label><input type="radio" name="statut" value="absent"' + (p && p.statut === 'absent' ? ' checked' : '') + '><span>J\'étais absent</span></label></div>' +
      '<div data-pane="present"><div class="field"><span>Où es-tu intervenu ?</span>' +
      (prevus.length && !p ? '<small style="margin:-2px 0 8px">D\'après le planning : ' + prevus.map((d) => esc(nomChantier(d))).join(', ') + '.</small>' : '') +
      '<div class="lieux" data-lieux>' + lieux.map(ligneLieu).join('') + '</div>' +
      '<div class="actions"><button type="button" class="btn small" data-ajout-lieu>+ Un autre chantier</button>' +
      '<button type="button" class="btn small" data-ma-position>📍 Utiliser ma position actuelle</button></div>' +
      '<small style="margin-top:8px">Pour chaque lieu, indique le temps passé : ça sert à compter les heures de l\'équipe sur chaque chantier.</small></div></div>' +
      '<div data-pane="absent" hidden>' + champ('Motif', '<select name="motif">' + motifsAbsence().map((m) => '<option' + (p && p.motif === m ? ' selected' : '') + '>' + esc(m) + '</option>').join('') + '</select>',
        'Pour des congés à venir, faites plutôt une <a href="#/conges">demande d\'absence</a>.') + '</div>' +
      champ('Commentaire (facultatif)', '<textarea name="commentaire" rows="2" placeholder="Une précision sur la journée…">' + esc(p ? p.commentaire : '') + '</textarea>') +
      '<template id="tpl-lieu">' + ligneLieu({ dossierId: '' }) + '</template>' +
      '<button class="btn primary big" type="submit">Enregistrer ma journée</button>' +
      '<p class="muted small" style="margin:10px 0 0">La distance est calculée à vol d\'oiseau depuis ' + esc(S.data.reglages.departNom || 'le point de départ') + '. Si tu passes sur plusieurs chantiers, la zone retenue est celle du plus éloigné.</p></form>' +
      '<div class="card"><h2>Mes 2 dernières semaines</h2><ul class="mini-list jours-liste">' + hist.join('') + '</ul></div>';
  }

  function brancherJournee() {
    const f = $('#f-journee');
    if (!f) return;
    $('#j-date').onchange = (ev) => {
      const v = ev.target.value;
      if (v) location.hash = '#/journee/' + v + (f.dataset.email !== moi() ? '/' + encodeURIComponent(f.dataset.email) : '');
    };
    const maj = () => {
      const st = f.querySelector('input[name=statut]:checked').value;
      f.querySelectorAll('[data-pane]').forEach((x) => { x.hidden = x.dataset.pane !== st; });
    };
    f.querySelectorAll('input[name=statut]').forEach((r) => { r.onchange = maj; });
    maj();
    const zone = f.querySelector('[data-lieux]');
    zone.onchange = (ev) => {
      if (ev.target.name === 'lieu_temps') {
        const h = ev.target.closest('[data-lieu]').querySelector('[name=lieu_heures]');
        h.hidden = ev.target.value !== 'heures';
        if (!h.hidden) h.focus();
        return;
      }
      if (ev.target.name !== 'lieu_chantier') return;
      const l = ev.target.closest('[data-lieu]');
      const adr = l.querySelector('[name=lieu_adresse]');
      adr.hidden = ev.target.value !== '__autre';
      if (!adr.hidden) adr.focus();
      delete l.dataset.lat; delete l.dataset.lng;
    };
    // Chaque ligne : on tape, les chantiers qui correspondent s'affichent dessous, un toucher choisit
    const brancherLigne = (l) => {
      const q = l.querySelector('[name=lieu_q]');
      if (!q || q.dataset.branche) return;
      q.dataset.branche = '1';
      q.dataset.choisi = q.value;
      const sel = l.querySelector('[name=lieu_chantier]');
      suggestions(q, {
        toutAuFocus: true, max: 80,
        items: () => S.itemsJournee || [],
        // Tant que le champ montre le chantier choisi, on propose toute la liste
        requete: () => (q.value === q.dataset.choisi ? '' : q.value),
        choisir: (it) => {
          if (!sel.querySelector('option[value="' + it.id + '"]')) sel.innerHTML = S.optionsJournee(it.id);
          sel.value = it.id;
          q.value = q.dataset.choisi = it.titre;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          q.blur();
        }
      });
      // Champ vidé : plus de chantier choisi
      q.addEventListener('input', () => { if (!q.value.trim() && sel.value) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); } });
      // On sélectionne tout le texte au toucher, pour retaper facilement
      q.addEventListener('focus', () => { if (sel.value) q.select(); });
    };
    zone.querySelectorAll('[data-lieu]').forEach(brancherLigne);
    new MutationObserver(() => zone.querySelectorAll('[data-lieu]').forEach(brancherLigne)).observe(zone, { childList: true });
    zone.onclick = (ev) => {
      const b = ev.target.closest('[data-retirer-lieu]');
      if (b) { b.closest('[data-lieu]').remove(); if (!zone.children.length) zone.insertAdjacentHTML('beforeend', $('#tpl-lieu').innerHTML); }
    };
    // Deuxième lieu : on propose matin pour le premier et après-midi pour le second (modifiable)
    const ajouterLieu = () => {
      const avant = zone.querySelectorAll('[data-lieu]');
      zone.insertAdjacentHTML('beforeend', $('#tpl-lieu').innerHTML);
      if (avant.length === 1 && avant[0].querySelector('[name=lieu_temps]').value === 'journee') {
        avant[0].querySelector('[name=lieu_temps]').value = 'matin';
        zone.lastElementChild.querySelector('[name=lieu_temps]').value = 'apres_midi';
      }
      return zone.lastElementChild;
    };
    f.querySelector('[data-ajout-lieu]').onclick = () => ajouterLieu();
    f.querySelector('[data-ma-position]').onclick = () => essayer(async () => {
      const pos = await maPosition();
      const l = ajouterLieu();
      l.dataset.lat = pos.lat; l.dataset.lng = pos.lng;
      l.querySelector('[name=lieu_chantier]').value = '__autre';
      const lq = l.querySelector('[name=lieu_q]');
      if (lq) lq.value = lq.dataset.choisi = 'Autre lieu (dépôt, fournisseur…)';
      const adr = l.querySelector('[name=lieu_adresse]');
      adr.hidden = false; adr.value = 'Position du téléphone (' + new Date().toTimeString().slice(0, 5) + ')';
      toast('Position ajoutée');
    });
    f.onsubmit = (ev) => {
      ev.preventDefault();
      essayer(async () => {
        const st = f.querySelector('input[name=statut]:checked').value;
        const lieux = Array.from(zone.querySelectorAll('[data-lieu]')).map((l) => {
          const v = l.querySelector('[name=lieu_chantier]').value;
          const adr = l.querySelector('[name=lieu_adresse]').value.trim();
          const t = { temps: l.querySelector('[name=lieu_temps]').value, heures: l.querySelector('[name=lieu_heures]').value };
          if (t.temps === 'heures' && !(Number(String(t.heures).replace(',', '.')) > 0)) throw new Error('Indique le nombre d\'heures passées.');
          if (v && v !== '__autre') return Object.assign({ dossierId: v }, t);
          if (l.dataset.lat) return Object.assign({ libelle: adr || 'Position du téléphone', lat: l.dataset.lat, lng: l.dataset.lng }, t);
          if (adr) return Object.assign({ libelle: adr, adresse: adr }, t);
          return null;
        }).filter(Boolean);
        if (st === 'present' && !lieux.length) throw new Error('Choisis au moins un chantier ou indique un lieu.');
        const r = await agir('enregistrerPointage', {
          date: f.dataset.date, email: f.dataset.email, statut: st, lieux,
          motif: f.querySelector('[name=motif]').value, commentaire: f.querySelector('[name=commentaire]').value.trim()
        });
        const z = r && r.resultat;
        toast('Journée enregistrée' + (z && z.zone ? ' · ' + (z.zone === 'GD' ? 'grand déplacement' : 'zone ' + z.zone) : ''));
        await afficher();
      });
    };
  }

  /** Position du téléphone */
  function maPosition() {
    return new Promise((ok, ko) => {
      if (!navigator.geolocation) { ko(new Error('Ce téléphone ne donne pas sa position.')); return; }
      toast('Recherche de la position…');
      navigator.geolocation.getCurrentPosition(
        (p) => ok({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6, precision: Math.round(p.coords.accuracy) }),
        (e) => ko(new Error(e.code === 1 ? 'Autorisez la localisation pour ce site dans les réglages du téléphone.' : 'Position introuvable. Réessayez dehors ou saisissez l\'adresse.')),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    });
  }

  /** Congés et absences */
  function vueConges() {
    const admin = estAdmin();
    const tous = (S.data.conges || []).slice().sort((a, b) => (a.dateDebut < b.dateDebut ? 1 : -1));
    const attente = tous.filter((c) => c.statut === 'demande').sort((a, b) => (a.dateDebut < b.dateDebut ? -1 : 1));
    const aVenir = tous.filter((c) => c.statut === 'accepte' && c.dateFin >= today()).sort((a, b) => (a.dateDebut < b.dateDebut ? -1 : 1));
    const ligneC = (c, actions) => '<div class="item"><div class="item-main"><span class="item-title">' + (admin ? esc(nomUser(c.email)) + ' · ' : '') + esc(c.motif) + '</span> ' + pillConge(c) +
      '<div class="item-meta"><span>' + periodeConge(c) + '</span><span>demandé le ' + fr(c.dateDemande) + '</span>' + (c.decidePar ? '<span>par ' + esc(c.decidePar) + '</span>' : '') + '</div>' +
      (c.commentaire ? '<div class="item-note">' + esc(c.commentaire) + '</div>' : '') +
      (c.reponse ? '<div class="item-note"><strong>Réponse :</strong> ' + esc(c.reponse) + '</div>' : '') + '</div>' +
      (actions ? '<div class="actions">' + actions + '</div>' : '') + '</div>';
    const phrase = S.data.reglages.phraseConges ? '<div class="note-orange">' + esc(S.data.reglages.phraseConges) + '</div>' : '';
    if (!admin) {
      return '<div class="page-head"><div><h1>Mes absences</h1><p>Congés, école, récupération… La demande part à l\'administrateur.</p></div>' +
        '<div class="actions"><button class="btn primary" data-act="demandeConge">+ Demander une absence</button></div></div>' + phrase +
        (tous.length ? '<div class="list">' + tous.map((c) => ligneC(c, c.statut === 'demande' ? '<button class="btn ghost danger" data-act="annulerConge" data-id="' + c.id + '">Retirer</button>' : '')).join('') + '</div>'
          : vide('Aucune demande pour l\'instant.'));
    }
    return '<div class="page-head"><div><h1>Congés et absences</h1><p>Demandes des techniciens et absences prévues.</p></div>' +
      '<div class="actions"><button class="btn" data-act="demandeConge" data-direct="1">+ Saisir une absence validée</button></div></div>' +
      '<h2 class="section-title" style="margin-top:0">À valider (' + attente.length + ')</h2>' +
      (attente.length ? '<div class="list">' + attente.map((c) => ligneC(c, '<button class="btn green" data-act="deciderConge" data-id="' + c.id + '" data-v="accepte">Accepter</button>' +
        '<button class="btn" data-act="deciderConge" data-id="' + c.id + '" data-v="refuse">Refuser</button>' + btnWhatsApp(c.email, 'Au sujet de ta demande d\'absence ' + periodeConge(c) + ' : '))).join('') + '</div>' : vide('Aucune demande en attente.')) +
      '<h2 class="section-title">Absences à venir (' + aVenir.length + ')</h2>' +
      (aVenir.length ? '<div class="list">' + aVenir.map((c) => ligneC(c, '<button class="btn ghost danger" data-act="annulerConge" data-id="' + c.id + '">Supprimer</button>')).join('') + '</div>' : vide('Aucune absence prévue.')) +
      '<h2 class="section-title">Historique</h2>' +
      (tous.filter((c) => aVenir.indexOf(c) < 0 && attente.indexOf(c) < 0).slice(0, 40).map((c) => ligneC(c, '')).join('') || vide('Rien pour l\'instant.'));
  }

  /** Trajets : relevé PDF par technicien et par période */
  function vueTrajets() {
    const t = today();
    const debutMois = t.slice(0, 8) + '01';
    const finMoisDernier = addDays(debutMois, -1);
    const debutMoisDernier = finMoisDernier.slice(0, 8) + '01';
    const admin = estAdmin();
    const moisCourant = (S.data.pointages || []).filter((p) => p.date >= debutMois && (admin || p.email === moi()));
    const parZone = {};
    moisCourant.forEach((p) => { if (p.statut === 'present' && p.zone) parZone[p.zone] = (parZone[p.zone] || 0) + 1; });
    const ordre = zonesTrajet().map((z) => z.nom).concat(['GD']);
    const zones = Object.keys(parZone).sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));
    return '<div class="page-head"><div><h1>' + (admin ? 'Trajets' : 'Mes trajets') + '</h1><p>Relevé jour par jour, avec la distance à vol d\'oiseau depuis ' + esc(S.data.reglages.departNom || 'le point de départ') + ' et la zone.</p></div></div>' +
      '<form class="card" id="f-trajets">' +
      (admin ? champ('Technicien', '<select name="email"><option value="">Toute l\'équipe (un PDF, une page par personne)</option>' +
        techniciens().map((u) => '<option value="' + esc(u.email) + '">' + esc(u.nom || u.email) + '</option>').join('') + '</select>') : '') +
      '<div class="row2">' + champ('Du', input('du', debutMoisDernier, 'date')) + champ('Au', input('au', finMoisDernier, 'date', 'max="' + t + '"')) + '</div>' +
      '<div class="actions" style="margin-bottom:14px"><button type="button" class="btn small" data-periode="' + debutMoisDernier + '|' + finMoisDernier + '">Mois dernier</button>' +
      '<button type="button" class="btn small" data-periode="' + debutMois + '|' + t + '">Ce mois-ci</button>' +
      '<button type="button" class="btn small" data-periode="' + addDays(lundiDe(t), -7) + '|' + addDays(lundiDe(t), -1) + '">Semaine dernière</button></div>' +
      '<button class="btn primary" type="submit">Télécharger le PDF</button>' +
      '<p class="muted small" style="margin:10px 0 0">Le PDF peut être fait à tout moment. ' + (admin ? 'Une copie est rangée dans Google Drive, dossier « Trajets ».' : '') + '</p></form>' +
      '<div class="card"><h2>Ce mois-ci' + (admin ? ' (toute l\'équipe)' : '') + '</h2>' +
      (zones.length ? '<ul class="mini-list">' + zones.map((z) => '<li><span>' + esc(libZone(z)) + '</span><strong>' + parZone[z] + ' jour(s)</strong></li>').join('') + '</ul>'
        : '<p class="muted small" style="margin:0">Aucune journée déclarée ce mois-ci.</p>') + '</div>';
  }

  /** Équipe : présences de la semaine, technicien par technicien */
  function vueEquipe(semaine) {
    const t = today();
    const lundi = lundiDe(semaine && /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? semaine : t);
    const jours = [0, 1, 2, 3, 4].map((i) => addDays(lundi, i));
    const techs = techniciens();
    const cell = (u, j) => {
      const p = pointageDe(u.email, j);
      const cg = congeDuJour(u.email, j);
      const lien = j <= t ? '<a class="small" href="#/journee/' + j + '/' + encodeURIComponent(u.email) + '">' + (p ? 'modifier' : 'remplir') + '</a>' : '';
      let html;
      if (p) html = resumePointage(p);
      else if (cg) html = '<span class="pill grey">' + esc(cg.motif) + '</span>';
      else if (j > t) html = chantiersPrevus(u.email, j).map((d) => '<span class="muted">' + esc(nomChantier(d)) + '</span>').join('<br>') || '';
      else html = '<span class="ko-dot">Non déclaré</span>';
      return '<td class="jour">' + html + (lien ? '<br>' + lien : '') + '</td>';
    };
    return '<div class="page-head"><div><h1>Équipe et présences</h1><p>Semaine du ' + fr(lundi, true) + '</p></div>' +
      '<div class="actions"><a class="btn" href="#/equipe/' + addDays(lundi, -7) + '">← Semaine précédente</a>' +
      (lundi < lundiDe(t) ? '<a class="btn" href="#/equipe/' + addDays(lundi, 7) + '">Semaine suivante →</a>' : '') +
      '<a class="btn" href="#/trajets">Trajets (PDF)</a></div></div>' +
      (techs.length ? '<div class="card" style="overflow-x:auto"><table class="equipe"><thead><tr><th>Technicien</th>' +
        jours.map((j) => '<th>' + fr(j, true) + '</th>').join('') + '</tr></thead><tbody>' +
        techs.map((u) => '<tr><td><strong>' + esc(u.nom || u.email) + '</strong><br>' + btnWhatsApp(u.email, 'Bonjour ' + prenom(u.email) + ', ') +
          (u.telephone ? '<a class="btn ghost small" href="tel:' + esc(u.telephone) + '">Appeler</a>' : '') + '</td>' + jours.map((j) => cell(u, j)).join('') + '</tr>').join('') +
        '</tbody></table></div>' : vide('Aucun technicien. Ajoutez-les dans les réglages, avec le rôle « Technicien ».')) +
      '<p class="muted small">Le rappel « présence » part chaque jour ouvré à ' + esc((mailCfg('presence').heure || '15')) + ' h aux techniciens qui n\'ont pas encore rempli leur journée (sauf s\'ils sont en congé).</p>';
  }

  /* ================================================================
   * ÉCRAN CHANTIER : localisation, temps prévu / passé, travaux supplémentaires, reste à faire
   * (repris de l'appli CSD)
   * ================================================================ */
  const LIB_UNITE = { jour: 'jour(s)', demi: 'demi-journée(s)', heure: 'heure(s)' };
  const champTemps = (valeur, unite) => '<div class="row2">' +
    champ('Temps prévu pour le chantier', input('tempsValeur', valeur || '', 'number', 'min="0" step="0.5" inputmode="decimal" placeholder="Ex. : 3"'), 'Vide = pas de temps prévu') +
    champ('Unité', '<select name="tempsUnite">' + Object.keys(LIB_UNITE).map((u) => '<option value="' + u + '"' + ((unite || 'jour') === u ? ' selected' : '') + '>' + LIB_UNITE[u] + '</option>').join('') + '</select>') + '</div>';
  /** Heures déclarées par toute l'équipe sur ce chantier (calculées par le programme) */
  const heuresPassees = (id) => Number((S.data.heuresParChantier || {})[id]) || 0;

  /** Temps prévu comparé aux heures déclarées, avec une proposition d'avancement */
  function blocTempsChantier(d, avecProposition) {
    const prevu = Number(d.tempsPrevu) || 0, passe = heuresPassees(d.id);
    if (!prevu && !passe) return estAdmin() ? '<p class="muted small" style="margin:10px 0 0">Aucun temps prévu. <button type="button" class="link" data-act="modifier" data-id="' + d.id + '">Indiquer le temps prévu</button></p>' : '';
    const pctTemps = prevu ? Math.round((passe / prevu) * 100) : 0;
    const depasse = prevu && passe > prevu;
    let html = '<div class="temps-chantier">' +
      '<div class="temps-ligne"><span>Prévu</span><strong>' + (prevu ? nb(prevu) + ' h' + (d.tempsValeur ? ' <span class="muted small">(' + nb(Number(d.tempsValeur)) + ' ' + LIB_UNITE[d.tempsUnite || 'jour'] + ')</span>' : '') : '<span class="muted">non indiqué</span>') + '</strong></div>' +
      '<div class="temps-ligne"><span>Déclaré dans « Ma journée »</span><strong>' + nb(passe) + ' h</strong></div>' +
      (prevu ? '<div class="progress' + (depasse ? ' depasse' : '') + '" style="margin-top:6px"><span style="width:' + Math.min(100, pctTemps) + '%"></span></div>' +
        '<div class="small ' + (depasse ? 'txt-red' : 'muted') + '" style="margin-top:4px">' + (depasse ? 'Dépassement : ' + nb(Math.round((passe - prevu) * 100) / 100) + ' h de plus que prévu' : pctTemps + ' % du temps prévu utilisé') + '</div>' : '') +
      '</div>';
    const pct = Number(d.avancement) || 0;
    const fini = d.etape === 'termine' || d.etape === 'facture';
    if (avecProposition && prevu > 0 && passe > 0 && !fini) {
      const sugg = Math.min(95, Math.max(0, Math.round((passe / prevu) * 100 / 5) * 5));
      html += '<div class="note-orange" style="margin-top:10px"><strong>D\'après les heures :</strong> environ <strong>' + sugg + ' %</strong>.' +
        (sugg === pct ? ' <span class="muted">C\'est le chiffre actuel.</span>' : ' <button type="button" class="btn small" data-act="pctHeures" data-id="' + d.id + '" data-pct="' + sugg + '">Utiliser ' + sugg + ' %</button>') +
        '<div class="muted small">Vous pouvez toujours régler le curseur à la main.</div></div>';
    }
    return html;
  }

  function blocLocalisation(d) {
    const pos = d.lat && d.lng ? d.lat + ',' + d.lng : '';
    const carte = pos ? 'https://www.google.com/maps/search/?api=1&query=' + pos : (d.lieu ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.lieu) : '');
    const waze = pos ? 'https://waze.com/ul?ll=' + pos + '&navigate=yes' : (d.lieu ? 'https://waze.com/ul?q=' + encodeURIComponent(d.lieu) + '&navigate=yes' : '');
    return '<div class="adr" style="font-weight:600">' + (d.lieu ? esc(d.lieu) : '<span class="muted">Adresse non renseignée</span>') + '</div>' +
      (d.zone ? '<div style="margin-top:6px">' + pillZone(d.zone, d.distanceKm) + '</div>' : (d.lieu && !pos ? '<div class="muted small" style="margin-top:4px">Pas encore placé sur la carte.</div>' : '')) +
      '<div class="actions" style="margin-top:10px">' +
      (carte ? '<a class="btn small" href="' + carte + '" target="_blank" rel="noopener">🗺️ Google Maps</a>' : '') +
      (waze ? '<a class="btn small" href="' + waze + '" target="_blank" rel="noopener">🚗 Waze</a>' : '') +
      '<button type="button" class="btn small" data-act="chantierAdresse" data-id="' + d.id + '">' + (d.lieu ? 'Modifier l\'adresse' : 'Saisir l\'adresse') + '</button>' +
      '<button type="button" class="btn small" data-act="chantierPosition" data-id="' + d.id + '">📍 Je suis sur place : enregistrer la position</button></div>';
  }

  const LIB_TS = { demande: ['En attente', 'amber'], accepte: ['Acceptés', 'green'], refuse: ['Refusés', 'red'] };
  function blocTS(d) {
    const l = (S.data.travauxSupp || []).filter((x) => x.dossierId === d.id).sort((a, b) => ((a.creeLe || '') < (b.creeLe || '') ? 1 : -1));
    return (l.length ? '<ul class="ts-liste">' + l.map((x) => {
      const lib = LIB_TS[x.statut] || LIB_TS.demande;
      return '<li class="ts-item"><div class="actions" style="align-items:center;justify-content:space-between"><span class="pill ' + lib[1] + '">' + lib[0] + '</span>' +
        '<span class="muted small">' + fr(x.dateDemande) + ' · noté par ' + esc(x.demandePar) + '</span></div>' +
        (x.demandeur ? '<div class="small" style="margin-top:6px"><strong>Demandé par :</strong> ' + esc(x.demandeur) + '</div>' : '') +
        '<div style="white-space:pre-line;margin:6px 0">' + esc(x.description) + '</div>' +
        (x.estimation ? '<div class="small"><strong>Estimation :</strong> ' + euros(Number(x.estimation)) + ' HT</div>' : '') +
        (x.statut !== 'demande' ? '<div class="small muted" style="margin-top:4px">' + (x.statut === 'accepte' ? 'Accepté' : 'Refusé') + ' par ' + esc(x.decisionPar) + ' le ' + fr(x.dateDecision) + (x.motif ? ' · ' + esc(x.motif) : '') + '</div>' : '') +
        (x.statut === 'demande' && estAdmin() ? '<div class="actions" style="margin-top:8px"><button class="btn green small" data-act="tsDecider" data-id="' + x.id + '" data-decision="accepte">Accepter</button>' +
          '<button class="btn small" data-act="tsDecider" data-id="' + x.id + '" data-decision="refuse">Refuser</button></div>' : '') + '</li>';
    }).join('') + '</ul>' : '<p class="muted small" style="margin-top:0">Aucune demande pour ce chantier.</p>') +
      '<div class="actions" style="margin-top:10px"><button class="btn" data-act="tsNouveau" data-id="' + d.id + '">+ Signaler des travaux supplémentaires</button></div>';
  }

  function blocRAF(d) {
    const l = (S.data.resteAFaire || []).filter((x) => x.dossierId === d.id).sort((a, b) => ((a.creeLe || '') < (b.creeLe || '') ? -1 : 1));
    const ouverts = l.filter((x) => x.fait !== 'oui').length;
    const dd = parId(d.id) || d;
    const moiNom = S.data.user.nom || S.data.user.email;
    return '<div class="raf" data-dos="' + d.id + '">' +
      (l.length ? '<div class="actions" style="align-items:center;margin-bottom:8px"><span class="pill ' + (ouverts ? 'amber' : 'green') + '">' + (ouverts ? ouverts + ' à faire' : 'Tout est fait') + '</span>' +
        (dd.rafValide === 'oui' ? '<span class="pill green">Fin de chantier validée le ' + fr(dd.rafValideLe) + '</span>' : '') + '</div>' +
        '<ul class="mini-list raf-liste">' + l.map((x) => '<li class="' + (x.fait === 'oui' ? 'raf-fait' : '') + '"><label class="check" style="margin:0"><input type="checkbox" data-rafcoche data-id="' + x.id + '"' + (x.fait === 'oui' ? ' checked' : '') + '> <span>' + esc(x.libelle) +
          (x.source === 'pv' ? ' <span class="pill">réserve du PV</span>' : '') + '</span></label>' +
          '<span class="actions" style="justify-content:flex-end"><span class="muted small">' + (x.fait === 'oui' && x.faitPar ? esc(x.faitPar) + ' · ' + fr(x.faitLe) : '') + '</span>' +
          (estAdmin() || x.creePar === moiNom ? '<button type="button" class="link danger" data-act="rafSuppr" data-id="' + x.id + '">retirer</button>' : '') + '</span></li>').join('') + '</ul>'
        : '<p class="muted small" style="margin-top:0">Rien dans la liste. Notez ce qui reste à faire avant la fin du chantier (les réserves d\'un PV s\'ajoutent ici toutes seules).</p>') +
      '<label class="field" style="margin-top:8px"><span class="muted small" style="font-weight:400">Une ligne par chose à faire. Pour dicter, touchez le micro du clavier.</span>' +
      '<textarea id="raf-txt" rows="2" placeholder="Ex. : poser le joint de la porte d\'entrée"></textarea></label>' +
      '<div class="actions"><button class="btn" data-act="rafAjout" data-id="' + d.id + '">Ajouter</button>' +
      (estAdmin() && l.length && !ouverts && dd.rafValide !== 'oui' ? '<button class="btn green" data-act="rafValider" data-id="' + d.id + '">Valider la fin du chantier</button>' : '') + '</div>' +
      '</div>';
  }

  /* ================================================================
   * ASSISTANT IA (Claude, ChatGPT ou Gemini au choix) : réservé aux administrateurs
   * ================================================================ */
  const assistantEtat = () => (S.assistant = S.assistant || { msgs: [], attente: false, voix: lire('kalisud_voix') !== 'non' });
  const SUGGESTIONS = ['Fais-moi le point', 'Quels devis dois-je relancer ?', 'Où en sont les chantiers en cours ?', 'Quels SAV sont à traiter ?'];
  const iaInfo = () => S.data.ia || { actif: false, fournisseurs: [] };
  const nomIa = () => { const i = iaInfo(); const f = (i.fournisseurs || []).find((x) => x.cle === i.fournisseur); return f ? f.nom.split(' (')[0] : 'l\'IA'; };

  function lignesMessage(m, i) {
    const copie = m.role === 'assistant' ? '<button type="button" class="link" data-act="iaCopier" data-m="' + i + '">copier</button>' : '';
    const props = (m.props || []).map((p, j) => '<div class="chat-prop ' + p.etat + '"><strong>' + esc(p.resume) + '</strong>' +
      (p.apercu ? '<p class="muted small" style="white-space:pre-line;margin:6px 0 0">' + esc(p.apercu) + '</p>' : '') +
      (p.etat === 'attente'
        ? '<div class="actions" style="margin-top:8px"><button class="btn small green" data-act="iaValider" data-m="' + i + '" data-p="' + j + '">Valider</button>' +
          '<button class="btn small" data-act="iaRefuser" data-m="' + i + '" data-p="' + j + '">Refuser</button></div>'
        : '<p class="muted small" style="margin:6px 0 0">' + (p.etat === 'ok' ? '✔ Fait' : '✖ Refusé') + '</p>') + '</div>').join('');
    return '<div class="chat-msg ' + m.role + '"><div class="chat-bulle">' + esc(m.content) + '</div>' + props + (copie ? '<div class="chat-outils">' + copie + '</div>' : '') + '</div>';
  }
  function fenetreChat() {
    const st = assistantEtat();
    if (!st.msgs.length) return '<p class="muted" style="margin:0 0 10px">Parlez ou écrivez. Je peux faire le point, chercher un dossier, rédiger un mail ou un compte rendu, noter un avancement ou créer un SAV. Vous validez toujours avant que quelque chose change.</p>' +
      '<div class="chat-idees">' + SUGGESTIONS.map((s) => '<button type="button" class="btn small" data-act="iaIdee" data-t="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>';
    return st.msgs.map(lignesMessage).join('') + (st.attente ? '<div class="chat-msg assistant"><div class="chat-bulle muted">Je regarde…</div></div>' : '');
  }
  function majChat() {
    const fil = $('#chat-fil');
    if (!fil) return;
    fil.innerHTML = fenetreChat();
    fil.scrollTop = fil.scrollHeight;
    const b = $('#chat-envoyer'); if (b) b.disabled = assistantEtat().attente;
  }

  function vueAssistant() {
    const st = assistantEtat();
    const i = iaInfo();
    if (!i.actif) {
      return '<div class="page-head"><div><h1>Assistant IA</h1><p>Parlez-lui : il lit vos dossiers et prépare le travail.</p></div></div>' +
        '<div class="card"><h2>Il reste à l\'activer</h2>' +
        '<p style="margin-top:0">Choisissez l\'IA que vous voulez utiliser : Claude, ChatGPT ou Gemini. Elles font toutes le même travail ici. Il faut un compte « développeur » chez celle que vous choisissez :</p>' +
        '<ol class="ia-etapes">' +
        '<li>Créez un compte sur la console de l\'IA choisie (' + (i.fournisseurs || []).map((f) => '<strong>' + esc(f.console) + '</strong> pour ' + esc(f.nom.split(' (')[0])).join(', ') + ').</li>' +
        '<li>Ajoutez quelques euros de crédit si on vous le demande (5 € suffisent pour longtemps), puis créez une « clé API ».</li>' +
        '<li>Copiez la clé et collez-la ici. Elle est vérifiée tout de suite.</li></ol>' +
        '<div class="actions" style="margin:12px 0"><button class="btn primary" data-act="iaCle">Choisir l\'IA et coller la clé</button></div>' +
        '<p class="muted small">Ce que vous écrivez à l\'assistant, et les informations des dossiers qu\'il consulte (clients, adresses, avancement), sont envoyés à l\'IA choisie pour obtenir la réponse. La clé est gardée dans le programme Google : elle n\'est jamais affichée ni renvoyée dans les écrans.</p></div>' + blocConnecteur();
    }
    return '<div class="page-head"><div><h1>Assistant IA</h1><p>Avec ' + esc(nomIa()) + '. Il lit vos dossiers, rédige et propose : rien ne change sans votre clic.</p></div>' +
      '<div class="actions"><label class="check"><input type="checkbox" id="chat-voix"' + (st.voix ? ' checked' : '') + '> Lire les réponses à voix haute</label>' +
      (st.msgs.length ? '<button class="btn small" data-act="iaNouveau">Nouvelle discussion</button>' : '') +
      '<button class="btn small" data-act="iaCle">Changer d\'IA ou de clé</button></div></div>' +
      '<div class="card chat"><div id="chat-fil" class="chat-fil">' + fenetreChat() + '</div>' +
      '<div class="chat-saisie"><textarea id="chat-texte" rows="2" placeholder="Écrivez, ou touchez « Parler »…" aria-label="Votre message"></textarea>' +
      '<div class="chat-boutons"><button type="button" class="btn" id="chat-micro" data-act="iaParler">🎙️ Parler</button>' +
      '<button type="button" class="btn primary" id="chat-envoyer" data-act="iaEnvoyer">Envoyer</button></div></div></div>' + blocConnecteur();
  }

  /** Brancher Claude ou ChatGPT (abonnement de l'utilisateur) sur l'appli : un lien secret par administrateur */
  function blocConnecteur() {
    return '<div class="card" style="margin-top:16px"><h2>Utiliser l\'appli depuis Claude, ChatGPT ou Gemini</h2>' +
      '<p class="muted small" style="margin-top:0">Si vous utilisez Claude, ChatGPT ou Gemini, vous pouvez leur parler directement, sur l\'ordinateur ou le téléphone : ils lisent et mettent à jour cette appli. Créez un lien, puis collez-le :</p>' +
      '<ul class="ia-etapes"><li><strong>Claude</strong> : Paramètres › Connecteurs › Ajouter un connecteur personnalisé.</li>' +
      '<li><strong>ChatGPT</strong> : Paramètres › Applications et connecteurs › Paramètres avancés › Mode développeur, puis « Créer » un connecteur (sans authentification).</li>' +
      '<li><strong>Gemini</strong> : sur l\'ordinateur, ouvrez gemini.google.com › Paramètres › Connected Apps › « Add a custom app », collez le lien puis validez. Le branchement apparaît ensuite aussi dans l\'appli Gemini du téléphone. ' +
      '<span class="muted">Conditions : compte Google personnel (pas professionnel), langue de Gemini en anglais et « Activité Gemini / Keep » activée pour l\'instant.</span></li></ul>' +
      '<p class="muted small">Le lien donne accès à vos données : ne le partagez pas. Vous pouvez le retirer ici à tout moment. Les menus de ces applis changent souvent : si le chemin a bougé, cherchez « connecteur » ou « custom app » dans leurs paramètres.</p>' +
      '<div id="mcp-liste" class="muted small">Chargement des liens…</div>' +
      '<div class="actions" style="margin-top:10px"><button class="btn" data-act="mcpCreer">Créer un lien</button></div></div>';
  }
  async function chargerLiensMcp() {
    if (!$('#mcp-liste')) return;
    try {
      const liens = await api('mcpListe', {});
      const z = $('#mcp-liste'); if (!z) return;
      z.innerHTML = liens.length ? '<ul class="mini-list">' + liens.map((l) => '<li><span>' + esc(l.nom) + ' · ' + esc(nomUser(l.email)) + '<br><span class="muted small">créé le ' + fr(String(l.cree).slice(0, 10)) + '</span></span>' +
        '<span class="actions" style="justify-content:flex-end"><button class="link danger" data-act="mcpRetirer" data-id="' + esc(l.id) + '">retirer</button></span></li>').join('') + '</ul>' : 'Aucun lien pour le moment.';
    } catch (e) { const z = $('#mcp-liste'); if (z) z.textContent = 'Liste indisponible : ' + e.message; }
  }

  function dire(texte) {
    if (!window.speechSynthesis || !assistantEtat().voix) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(texte).replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').slice(0, 1500));
      u.lang = 'fr-FR';
      speechSynthesis.speak(u);
    } catch (e) { /* lecture vocale indisponible */ }
  }
  /** Envoie le message ; la discussion (texte seulement) repart au programme à chaque tour */
  async function iaEnvoyer(texte) {
    const st = assistantEtat();
    texte = String(texte || '').trim();
    if (!texte || st.attente) return;
    st.msgs.push({ role: 'user', content: texte });
    st.attente = true;
    const c = $('#chat-texte'); if (c) c.value = '';
    majChat();
    try {
      const historique = st.msgs.map((m) => ({
        role: m.role,
        content: m.content + (m.props && m.props.length ? '\n[Propositions : ' + m.props.map((p) => p.resume + ' — ' + (p.etat === 'ok' ? 'VALIDÉE ET FAITE' : p.etat === 'non' ? 'refusée' : 'en attente de validation')).join(' ; ') + ']' : '')
      }));
      const r = await api('iaDiscuter', { messages: historique });
      st.msgs.push({ role: 'assistant', content: r.texte, props: (r.propositions || []).map((p) => Object.assign(p, { etat: 'attente' })) });
      dire(r.texte);
    } catch (e) {
      st.msgs.push({ role: 'assistant', content: 'Je n\'ai pas pu répondre : ' + e.message });
    } finally {
      st.attente = false;
      majChat();
    }
  }
  function iaMicro() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const b = $('#chat-micro');
    if (!SR) { toast('La dictée n\'est pas disponible ici : utilisez le micro du clavier.', true); const t = $('#chat-texte'); if (t) t.focus(); return; }
    if (S.reco) { try { S.reco.stop(); } catch (e) { /* déjà arrêtée */ } return; }
    try { speechSynthesis.cancel(); } catch (e) { /* rien à couper */ }
    const r = new SR();
    S.reco = r;
    r.lang = 'fr-FR'; r.interimResults = true; r.continuous = false;
    let final = '';
    r.onresult = (e) => { final = Array.from(e.results).map((x) => x[0].transcript).join(' '); const c = $('#chat-texte'); if (c) c.value = final; };
    r.onerror = (e) => { toast(e.error === 'not-allowed' ? 'Micro refusé : autorisez-le dans le navigateur.' : 'Je n\'ai pas bien entendu, réessayez.', true); };
    r.onend = () => { S.reco = null; const bb = $('#chat-micro'); if (bb) bb.textContent = '🎙️ Parler'; if (final.trim()) iaEnvoyer(final); };
    r.start();
    if (b) b.textContent = '⏹ J\'écoute…';
  }

  /* ================================================================
   * CHANTIERS PAR TRANCHES (repris de CSD)
   * ================================================================ */
  /** Lignes de saisie des tranches (nb lignes au départ, numéro de la première, étiquette de la première ligne) */
  function brancherTranches(form, nb, premierNum, etiquettePremiere) {
    const liste = form.querySelector('[data-tr-liste]');
    const majTotal = () => {
      const mts = Array.from(liste.querySelectorAll('.tr-montant')).map((i) => Number(String(i.value).replace(',', '.'))).filter((n) => isFinite(n) && n > 0);
      form.querySelector('[data-tr-total]').textContent = mts.length ? 'Total des tranches : ' + euros(mts.reduce((a, b) => a + b, 0)) : '';
    };
    const ligne = () => {
      const rang = liste.children.length;
      const li = document.createElement('div');
      li.className = 'tr-ligne';
      li.innerHTML = (rang === 0 && etiquettePremiere ? '<div class="small" style="font-weight:700;margin-bottom:4px">' + esc(etiquettePremiere) + '</div>' : '') +
        '<div class="row2">' + champ('Nom de la tranche', '<input type="text" class="tr-nom" value="Tranche ' + (premierNum + rang) + '">') +
        champ('Montant (€ HT)', '<input class="tr-montant" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Facultatif">') + '</div>' +
        '<div class="row2">' + champ('Date prévue', '<input class="tr-date" type="date">') +
        champ('Travaux de cette tranche', '<input type="text" class="tr-desc" placeholder="Ex. : étage, façade nord…">') + '</div>' +
        '<button type="button" class="link tr-retirer">Retirer cette tranche</button>';
      li.querySelector('.tr-retirer').onclick = () => { li.remove(); majTotal(); };
      li.querySelector('.tr-montant').oninput = majTotal;
      liste.appendChild(li);
    };
    for (let i = 0; i < nb; i++) ligne();
    form.querySelector('[data-tr-ajout]').onclick = ligne;
  }
  function lireTranches(form) {
    return Array.from(form.querySelectorAll('.tr-ligne')).map((li) => ({
      nom: li.querySelector('.tr-nom').value.trim(), montant: li.querySelector('.tr-montant').value,
      date: li.querySelector('.tr-date').value, desc: li.querySelector('.tr-desc').value.trim()
    })).filter((t) => t.nom);
  }
  /** La tranche en cours et les autres tranches du même devis */
  function blocTranches(d) {
    if (!d.groupeId) return '';
    const soeurs = ((S.data && S.data.dossiers) || []).filter((x) => x.groupeId === d.groupeId)
      .sort((a, b) => Number(a.trancheNum || 0) - Number(b.trancheNum || 0));
    if (soeurs.length < 2) return '';
    const total = soeurs.reduce((t, x) => t + (Number(x.trancheMontant) || 0), 0);
    const lignes = soeurs.map((x) => '<li' + (x.id === d.id ? ' style="font-weight:700"' : '') + '>' +
      (x.id === d.id ? esc(x.trancheNom || 'Tranche ' + x.trancheNum) : '<a href="#/dossier/' + esc(x.id) + '">' + esc(x.trancheNom || 'Tranche ' + x.trancheNum) + '</a>') +
      (x.trancheDesc ? ' <span class="muted small">· ' + esc(x.trancheDesc) + '</span>' : '') +
      (x.trancheMontant ? ' <span class="muted small">· ' + euros(Number(x.trancheMontant)) + '</span>' : '') +
      (x.trancheDate ? ' <span class="muted small">· prévue le ' + fr(x.trancheDate) + '</span>' : '') +
      ' ' + pillEtape(x) + '</li>').join('');
    const premier = soeurs[0] && soeurs[0].id === d.id;
    return '<div class="card"><h2>Tranches du devis ' + esc(d.numDevis || '') + '</h2><ul class="tr-liste">' + lignes + '</ul>' +
      (total && estAdmin() ? '<p class="muted small" style="margin-bottom:0">Total des tranches : ' + euros(total) + '</p>' : '') +
      (estAdmin() ? '<div class="actions" style="margin-top:10px"><button class="btn small" data-act="tranches" data-id="' + d.id + '">+ Ajouter une tranche</button>' +
        (d.etape === 'commande' && !d.dateDebut && !premier ? '<button class="btn small danger" data-act="retirerTranche" data-id="' + d.id + '">Retirer cette tranche</button>' : '') + '</div>' : '') + '</div>';
  }

  function vueTerrainChantier() {
    const { dossier: d, commentaires, factures, commandes } = S.dossier;
    const pct = Number(d.avancement) || 0;
    const fini = d.etape === 'termine' || d.etape === 'facture';
    const inter = factures.filter((f) => f.type === 'intermediaire');
    return '<a class="back" href="#/terrain">← Infos chantiers</a>' +
      '<div class="page-head"><div><h1>' + esc(nomChantier(d)) + '</h1><p>' + esc(nomClient(d)) +
      (d.lieu ? ' · <a href="https://maps.google.com/?q=' + encodeURIComponent(d.lieu) + '" target="_blank" rel="noopener">' + esc(d.lieu) + '</a>' : '') +
      '</p></div></div>' +
      (interventionsDe(d.id).length ? '<div class="card"><h2>Interventions prévues</h2>' + listeInterventions(interventionsDe(d.id)) + '</div>' : '') +
      '<div class="card"><h2>Localisation</h2>' + blocLocalisation(d) + '</div>' +
      '<div class="card"><h2>Avancement</h2><div class="slider-box"><div class="pct" id="pct-val">' + pct + ' %</div>' +
      '<input type="range" min="0" max="100" step="5" value="' + pct + '" id="pct" aria-label="Avancement du chantier en pourcentage"' + (fini ? ' disabled' : '') + '></div>' +
      '<p class="muted small" style="text-align:center;margin:4px 0 0">Glissez puis relâchez : c\'est enregistré tout seul.</p>' +
      blocTempsChantier(d, true) + '</div>' +
      (commandes && commandes.length ? '<div class="card"><h2>Matériel</h2>' + commandes.map((c) =>
        '<div style="margin-bottom:6px"><strong>' + esc(c.fournisseur) + '</strong> <span class="muted small">livraison ' + fr(c.dateLivraison, true) + '</span></div>' +
        blocReception(c)).join('') + '</div>' : '') +
      '<div class="card"><h2>Reste à faire</h2>' + blocRAF(d) + '</div>' +
      '<div class="card"><h2>Travaux supplémentaires</h2>' + blocTS(d) + '</div>' +
      '<div class="card"><h2>Ajouter un commentaire</h2>' +
      '<label class="field"><span class="muted small" style="font-weight:400">Pour dicter, touchez le micro du clavier.</span>' +
      '<textarea id="com-txt" rows="4" placeholder="Ce qui a été fait, ce qui manque, un souci…"></textarea></label>' +
      '<div class="stack"><button class="btn primary big" data-act="ajoutCom" data-id="' + d.id + '">Enregistrer le commentaire</button>' +
      '<label class="btn big">Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-upload="photo" data-dossier="' + d.id + '"></label></div></div>' +
      (!fini ? '<div class="card"><h2>Facturation</h2><div class="stack">' +
        '<button class="btn big" data-act="factInter" data-id="' + d.id + '">Demander une facture intermédiaire</button>' +
        '<button class="btn green big" data-act="termine" data-id="' + d.id + '">Chantier terminé</button></div>' +
        (inter.length ? '<p class="muted small" style="margin-bottom:0">Déjà demandé : ' + inter.map((f) => esc(f.pourcentage) + ' %' + (f.faite === 'oui' ? ' (facturé)' : '')).join(', ') + '</p>' : '') + '</div>'
        : '<div class="card"><p style="margin:0"><span class="pill green">Chantier terminé</span> ' + (d.dateFinChantier ? 'le ' + fr(d.dateFinChantier) : '') + '</p></div>') +
      '<div class="card"><h2>PV de réception</h2>' + blocPV(d, S.dossier.documents || []) + '</div>' +
      '<div class="card"><h2>Documents</h2>' + blocDocuments(d, (S.dossier.documents || []).filter((x) => x.type !== 'sav')) + '</div>' +
      '<div class="card"><h2>Historique du chantier</h2>' + blocCommentaires(commentaires) + '</div>';
  }

  /* ================================================================
   * RÉGLAGES
   * ================================================================ */
  const LIB_DELAI = {
    livraison: 'Prévenir combien de jours avant la livraison (0 = le jour même)',
    reception: 'Premier rappel, en jours après la date de livraison prévue (0 = le jour même)',
    devis_a_faire: 'Premier rappel, en jours après le rendez-vous',
    relance_client: 'Délai par défaut, en jours après l\'envoi du devis',
    commande_materiel: 'Premier rappel, en jours après la validation du devis',
    arc: 'Premier rappel, en jours après la commande',
    arc_nc_relance: 'Premier rappel, en jours après la demande de correction au fournisseur',
    facture_inter: 'Premier rappel, en jours après la demande (0 = le jour même)',
    a_facturer: 'Premier rappel, en jours après la fin du chantier (0 = le jour même)'
  };
  const AIDE_MAIL = {
    reception: 'Envoyé quand la réception n\'est pas validée à la date de livraison prévue, puis selon le rythme, tant qu\'elle n\'est pas « conforme ».',
    reception_nc: 'Envoyé tout de suite quand une livraison est déclarée non conforme.',
    arc_nc: 'Envoyé tout de suite quand un ARC est déclaré non conforme. Variables : {motif}, {date_demande}, {qui}.',
    arc_nc_relance: 'Envoyé selon le rythme tant que l\'ARC corrigé n\'a pas été déposé dans l\'appli.',
    planning_tech: 'Envoyé tout de suite aux techniciens choisis sur le chantier, quand on les planifie ou qu\'on modifie le planning. Le champ « Envoyer à » n\'est pas utilisé pour ce message.',
    pv_reserves: 'Envoyé tout de suite quand un PV avec réserves est enregistré. Le PV et les photos sont joints.',
    a_facturer: 'Envoyé tout de suite quand le chantier est terminé, puis relancé selon le rythme. Les documents du PV sont joints.',
    nouvelle_commande: 'Envoyé tout de suite quand un devis est validé.',
    livraison: 'Envoyé une seule fois par livraison, le nombre de jours choisi avant la date prévue.',
    recap: 'Un seul mail qui liste tout ce qui reste à faire.',
    facture_inter: 'Envoyé tout de suite à la demande du technicien, puis relancé selon le rythme.'
  };
  const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  function joursOuvresListe() {
    const t = (S.data.reglages || {}).joursOuvres;
    return String(t === undefined || t === '' ? '1,2,3,4' : t).split(',').map((x) => Number(x.trim())).filter((n) => n >= 0 && n <= 6);
  }

  /** Réglages > Horaires d'accès : qui peut ouvrir l'appli, et quand */
  function blocHoraires() {
    const r = S.data.reglages || {};
    const actif = r.accesHorairesActif === 'oui';
    const gens = (S.data.users || []).filter((u) => u.role !== 'admin' && u.actif !== 'non');
    const jours = [[1, 'Lundi'], [2, 'Mardi'], [3, 'Mercredi'], [4, 'Jeudi'], [5, 'Vendredi'], [6, 'Samedi'], [0, 'Dimanche']];
    const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const bloc = (u) => {
      const h = u.horairesLus || {};
      const limite = u.limiter !== 'non';
      const lignes = jours.map((j) => {
        const p = h[j[0]];
        return '<tr data-jour="' + j[0] + '"><td><label class="check"><input type="checkbox" name="on"' + (p ? ' checked' : '') + '> ' + j[1] + '</label></td>' +
          '<td><input type="time" name="deb" value="' + (p ? hm(p[0]) : '08:00') + '"></td>' +
          '<td><input type="time" name="fin" value="' + (p ? hm(p[1]) : '17:00') + '"></td></tr>';
      }).join('');
      const etat = !actif || !limite ? '' : (u.accesMaintenant === 'oui'
        ? '<span class="pill green">Ouvert en ce moment</span>' : '<span class="pill">Fermé en ce moment</span>');
      return '<div data-horaires-user="' + esc(u.email) + '" style="border-top:1px solid var(--line);padding:12px 0">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">' +
        '<strong>' + esc(u.nom || u.email) + '</strong> <span class="muted small">Technicien</span> ' + etat + '</div>' +
        '<label class="check" style="margin:8px 0"><input type="checkbox" name="limiter"' + (limite ? ' checked' : '') + '> Limiter l\'accès de cette personne à ses horaires</label>' +
        '<div style="overflow-x:auto"><table class="users"><thead><tr><th>Jour travaillé</th><th>De</th><th>À</th></tr></thead><tbody>' + lignes + '</tbody></table></div>' +
        '<div class="actions" style="margin-top:8px">' +
        '<button type="button" class="btn" data-act="deroger" data-email="' + esc(u.email) + '" data-ouvrir="' + (u.deroge ? 'non' : 'oui') + '">' +
        (u.deroge ? 'Rétablir les horaires' : 'Ouvrir l\'accès aujourd\'hui') + '</button>' +
        '<button type="button" class="btn ghost" data-act="copyHoraires" data-email="' + esc(u.email) + '">Copier ces horaires aux autres</button></div>' +
        (u.deroge ? '<p class="muted small" style="margin:6px 0 0">Accès ouvert pour toute la journée. Il se referme tout seul à minuit.</p>' : '') +
        '</div>';
    };
    return '<div class="card" id="f-horaires"><h2>Horaires d\'accès</h2>' +
      '<p class="muted small" style="margin-top:0">Quand c\'est activé, les techniciens n\'ouvrent l\'appli que pendant leurs horaires. ' +
      'Elle reste fermée les jours fériés et les jours non travaillés de l\'entreprise (réglage « Jours non travaillés »). ' +
      'Les administrateurs ne sont jamais limités.</p>' +
      '<div class="row2"><label class="field"><span>Limiter l\'accès aux horaires</span><select name="acces-actif"><option value="non"' + (actif ? '' : ' selected') + '>Désactivé : accès à toute heure</option>' +
      '<option value="oui"' + (actif ? ' selected' : '') + '>Activé</option></select></label>' +
      '<label class="field"><span>Marge avant et après (minutes)</span><input type="number" name="acces-marge" min="0" max="180" step="5" value="' + esc(r.accesMarge || '30') + '">' +
      '<small>Pour pouvoir consulter la veille au soir ou un peu avant la prise de poste.</small></label></div>' +
      '<label class="field"><span>Notifications sur téléphone hors horaires</span><select name="acces-notifs"><option value="oui"' + (r.accesCoupeNotifs !== 'non' ? ' selected' : '') + '>Coupées : rien n\'est envoyé tant que l\'appli est fermée</option>' +
      '<option value="non"' + (r.accesCoupeNotifs === 'non' ? ' selected' : '') + '>Activées : elles arrivent à toute heure</option></select>' +
      '<small>Une notification coupée n\'est pas renvoyée plus tard. Les mails, eux, partent normalement.</small></label>' +
      (gens.length ? gens.map(bloc).join('') : '<p class="muted">Aucun technicien actif : ajoutez-les dans « Utilisateurs » plus bas.</p>') +
      '<div class="actions" style="margin-top:12px"><button class="btn primary" data-act="saveHoraires">Enregistrer les horaires</button></div></div>';
  }

  function vueReglages() {
    const r = S.data.reglages;
    const opt = (v, cur, label) => '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + label + '</option>';
    const heures = (cur) => Array.from({ length: 24 }, (_, h) => opt(h, cur, h + ' h')).join('');

    const modDuMail = (cle) => (S.data.modules || []).find((x) => (x.mails || []).indexOf(cle) >= 0);
    const mailsCaches = S.data.mails.filter((m) => { const md = modDuMail(m.cle); return md && !modActif(md.cle); });
    const mails = S.data.mails.filter((m) => mailsCaches.indexOf(m) < 0).map((m) => {
      const jours = String(m.jours || '').split(',');
      const k = m.cle;
      const avecDelai = !!LIB_DELAI[k];
      const avecRythme = ['nouvelle_commande', 'livraison', 'recap', 'reception_nc', 'pv_reserves', 'planning_tech', 'arc_nc', 'presence', 'conge_demande', 'conge_reponse'].indexOf(k) < 0;
      const avecHoraire = ['nouvelle_commande', 'reception_nc', 'pv_reserves', 'planning_tech', 'arc_nc', 'conge_demande', 'conge_reponse'].indexOf(k) < 0;
      const avecCopie = ['pv_reserves', 'reception_nc', 'a_facturer', 'facture_inter'].indexOf(k) >= 0;
      const resume = m.active === 'oui'
        ? (avecHoraire ? jours.filter(Boolean).map((j) => LETTRES[Number(j) - 1]).join(' ') + ' à ' + m.heure + ' h' : 'immédiat')
        : 'désactivé';
      return '<details class="mail" data-mail="' + k + '"><summary>' + esc(m.nom) + '<span class="sum-info">' + esc(resume) + '</span></summary><div class="mail-body">' +
        (AIDE_MAIL[k] ? '<p class="muted small">' + AIDE_MAIL[k] + '</p>' : '') +
        '<label class="check" style="margin:8px 0 14px"><input type="checkbox" name="active"' + (m.active === 'oui' ? ' checked' : '') + '> Relance active</label>' +
        '<label class="field"><span>Envoyer à</span><input type="text" name="destinataires" value="' + esc(m.destinataires) + '" placeholder="' + esc(r.emailContact || '') + '">' +
        '<small>Une ou plusieurs adresses séparées par une virgule. Vide = adresse contact.</small></label>' +
        (avecDelai || avecRythme ? '<div class="row2">' +
          (avecDelai ? '<label class="field"><span>' + LIB_DELAI[k] + '</span><input type="number" min="0" name="delaiJours" value="' + esc(m.delaiJours) + '"></label>' : '<div></div>') +
          (avecRythme ? '<label class="field"><span>Puis tous les … jours, tant que rien n\'est fait</span><input type="number" min="1" name="rythmeJours" value="' + esc(m.rythmeJours) + '"></label>' : '') +
          '</div>' : '') +
        (avecHoraire ? '<div class="row2"><div class="field"><span>Jours d\'envoi</span><div class="days">' + LETTRES.map((l, i) =>
          '<label><input type="checkbox" name="jour" value="' + (i + 1) + '"' + (jours.indexOf(String(i + 1)) >= 0 ? ' checked' : '') + '><span>' + l + '</span></label>').join('') + '</div></div>' +
          '<label class="field"><span>Heure d\'envoi</span><select name="heure">' + heures(m.heure) + '</select><small>Le mail part dans l\'heure choisie.</small></label></div>' : '') +
        '<label class="field"><span>Objet du mail</span><input type="text" name="objet" value="' + esc(m.objet) + '"></label>' +
        '<label class="field"><span>Texte du mail</span><textarea name="texte" rows="5">' + esc(m.texte) + '</textarea></label>' +
        (avecCopie ? '<label class="check" style="margin:-4px 0 14px"><input type="checkbox" name="copieTechniciens"' + (m.copieTechniciens === 'oui' ? ' checked' : '') + '> Envoyer aussi aux techniciens du chantier</label>' : '') +
        '<button type="button" class="btn" data-act="mailTest" data-cle="' + k + '">M\'envoyer un essai</button>' +
        '</div></details>';
    }).join('');

    const users = S.data.users.map((u, i) => ligneUser(u, i)).join('');

    return '<div class="page-head"><div><h1>Réglages</h1><p>Tout ce que l\'entreprise peut adapter sans toucher au code.</p></div></div>' +
      blocModules() +
      '<form class="card" id="f-reglages"><h2>Entreprise et agenda</h2>' +
      '<div class="row2"><label class="field"><span>Nom de l\'entreprise</span><input type="text" name="entreprise" value="' + esc(r.entreprise) + '"></label>' +
      '<label class="field"><span>Adresse contact</span><input type="email" name="emailContact" value="' + esc(r.emailContact) + '"><small>Reçoit les mails quand aucune adresse n\'est précisée.</small></label></div>' +
      '<label class="field"><span>Mots-clés à repérer dans l\'agenda</span><input type="text" name="motsCles" value="' + esc(r.motsCles) + '">' +
      '<small>Séparés par une virgule. Cherchés dans le titre et les notes du rendez-vous, sans tenir compte des majuscules ni des accents.</small></label>' +
      '<label class="field"><span>Motifs de refus proposés</span><input type="text" name="motifsRefus" value="' + esc(r.motifsRefus) + '"><small>Séparés par une virgule.</small></label>' +
      '<div class="row3"><label class="field"><span>Lecture automatique de l\'agenda</span><select name="agendaActif">' + opt('oui', r.agendaActif, 'Oui, toutes les heures') + opt('non', r.agendaActif, 'Non') + '</select></label>' +
      '<label class="field"><span>Regarder en arrière (jours)</span><input type="number" min="1" name="joursAgendaPasse" value="' + esc(r.joursAgendaPasse) + '"></label>' +
      '<label class="field"><span>Regarder en avant (jours)</span><input type="number" min="1" name="joursAgendaFutur" value="' + esc(r.joursAgendaFutur) + '"></label></div>' +
      '<div class="field"><span>Jours travaillés par l\'entreprise</span><div class="choices" id="jours-ouvres" style="flex-wrap:wrap;gap:6px 14px">' +
      [[1, 'Lundi'], [2, 'Mardi'], [3, 'Mercredi'], [4, 'Jeudi'], [5, 'Vendredi'], [6, 'Samedi'], [0, 'Dimanche']].map((j) =>
        '<label><input type="checkbox" name="jourOuvre" value="' + j[0] + '"' + (joursOuvresListe().indexOf(j[0]) >= 0 ? ' checked' : '') + '><span>' + j[1] + '</span></label>').join('') +
      '</div><small>Les autres jours, ainsi que les jours fériés, ferment l\'appli aux techniciens (si les horaires d\'accès sont activés).</small></div>' +
      '<div class="field"><span>Heures d\'ouverture de l\'entreprise (aussi utilisées pour les interventions écrites dans l\'agenda)</span><div class="row2">' +
      '<label class="field"><span class="small muted" style="font-weight:400">Matin</span><div class="actions"><input type="time" name="matinDebut" value="' + esc(r.matinDebut || '08:00') + '"> à <input type="time" name="matinFin" value="' + esc(r.matinFin || '12:00') + '"></div></label>' +
      '<label class="field"><span class="small muted" style="font-weight:400">Après-midi</span><div class="actions"><input type="time" name="apremDebut" value="' + esc(r.apremDebut || '13:30') + '"> à <input type="time" name="apremFin" value="' + esc(r.apremFin || '17:30') + '"></div></label>' +
      '</div><small>Une journée va du début du matin à la fin de l\'après-midi.</small></div>' +
      '<label class="field"><span>Jours non travaillés</span><input type="text" name="joursNonTravailles" value="' + esc(r.joursNonTravailles || '') + '" placeholder="Ex. : 2026-12-24/2027-01-02, 2027-05-07">' +
      '<small>En plus des jours fériés (comptés automatiquement). Dates au format AAAA-MM-JJ, ou périodes AAAA-MM-JJ/AAAA-MM-JJ, séparées par une virgule.</small></label>' +
      '<label class="field"><span>Identifiant de l\'agenda</span><input type="text" name="agendaId" value="' + esc(r.agendaId) + '" placeholder="Vide = agenda principal du compte contact"></label>' +
      '<h2 style="margin-top:8px">Trajets</h2>' +
      '<div class="row2"><label class="field"><span>Nom du point de départ</span><input type="text" name="departNom" value="' + esc(r.departNom || '') + '" placeholder="Ex. : Dépôt Kalisud"><small>Affiché dans l\'appli et sur les PDF.</small></label>' +
      '<label class="field"><span>Adresse du point de départ</span><input type="text" name="departAdresse" value="' + esc(r.departAdresse || '') + '" placeholder="N°, rue, code postal, commune">' +
      '<small>' + (r.departLat ? 'Position actuelle : ' + esc(r.departLat) + ', ' + esc(r.departLng) + ' (retrouvée à partir de l\'adresse).' : 'La position est retrouvée à partir de l\'adresse à l\'enregistrement.') + '</small></label></div>' +
      '<label class="field"><span>Zones de trajet</span><input type="text" name="zones" value="' + esc(r.zones || '1A:5,1B:10,2:20,3:30,4:40,5:50') + '">' +
      '<small>Sous la forme nom:km maximum, séparés par des virgules (distance à vol d\'oiseau depuis le point de départ). Exemple : 1A:5,1B:10,2:20. Au-delà de la dernière : grand déplacement.</small></label>' +
      '<h2 style="margin-top:8px">Congés et absences</h2>' +
      '<label class="field"><span>Motifs d\'absence</span><input type="text" name="motifsAbsence" value="' + esc(r.motifsAbsence || '') + '"><small>Séparés par une virgule.</small></label>' +
      '<label class="field"><span>Phrase de rappel</span><input type="text" name="phraseConges" value="' + esc(r.phraseConges || '') + '"><small>Affichée aux techniciens quand ils font une demande, et ajoutée au mail de réponse.</small></label>' +
      '<label class="field"><span>Absences validées dans l\'agenda</span><select name="congesAgenda">' + opt('oui', r.congesAgenda || 'oui', 'Oui, en événement « journée entière »') + opt('non', r.congesAgenda || 'oui', 'Non') + '</select></label>' +
      '<h2 style="margin-top:8px">Mode test</h2>' +
      '<div class="row2"><label class="field"><span>Mode test</span><select name="modeTest">' + opt('oui', r.modeTest, 'Activé') + opt('non', r.modeTest, 'Désactivé (utilisation réelle)') + '</select>' +
      '<small>En mode test, tous les mails vont à l\'adresse de test et l\'agenda n\'est pas lu automatiquement.</small></label>' +
      '<label class="field"><span>Adresse de test</span><input type="email" name="emailTest" value="' + esc(r.emailTest) + '"></label></div>' +
      '<button class="btn primary" type="submit">Enregistrer</button></form>' +

      '<div class="card"><h2>Mails de rappel</h2>' +
      '<div class="help">Dans l\'objet et le texte, ces mots entre accolades sont remplacés automatiquement : ' +
      ['client', 'numero_devis', 'date_rdv', 'numero_commande', 'date_validation', 'chantier', 'fournisseur', 'date_livraison', 'quand', 'reception', 'receptionne_par', 'numero_bl', 'pv', 'reserves', 'periodes', 'action', 'lieu', 'avancement', 'pourcentage', 'commentaire', 'prochaine_relance', 'entreprise']
        .map((x) => '<code>{' + x + '}</code>').join(' ') + '. Un bouton « Ouvrir le dossier » est ajouté en bas de chaque mail.</div>' +
      mails + (mailsCaches.length ? '<p class="muted small">' + mailsCaches.length + ' mail(s) masqué(s) : ils dépendent d\'un module éteint et ne partent pas.</p>' : '') +
      '<button class="btn primary" data-act="saveMails" style="margin-top:6px">Enregistrer les mails</button></div>' +

      blocHoraires() +
      '<div class="card"><h2>Utilisateurs</h2><p class="muted small" style="margin-top:0">Seules ces adresses Google peuvent se connecter. Elles ont aussi accès aux PDF et photos dans Google Drive. « Téléphone » demande que la personne ait activé les notifications dans « Mon téléphone » ; sinon, elle reçoit le mail.</p>' +
      '<div style="overflow-x:auto"><table class="users"><thead><tr><th>Adresse Gmail</th><th>Nom</th><th>Rôle</th><th>Reçoit les rappels par</th><th title="Pour un administrateur qui travaille aussi sur les chantiers : il déclare ses heures dans « Ma journée »">Aussi sur les chantiers</th><th>Actif</th><th></th></tr></thead><tbody id="users-body">' + users + '</tbody></table></div>' +
      '<div class="actions" style="margin-top:12px"><button class="btn" data-act="addUser">+ Ajouter une personne</button><button class="btn primary" data-act="saveUsers">Enregistrer les utilisateurs</button></div></div>' +

      '<div class="card"><h2>Données de démonstration</h2><p class="muted small" style="margin-top:0">Neuf dossiers fictifs à toutes les étapes, pour essayer l\'appli. Ils sont marqués « démo » et se suppriment d\'un clic sans toucher aux vrais dossiers.</p>' +
      '<div class="actions"><button class="btn" data-act="demoCharger">Charger la démo</button><button class="btn danger" data-act="demoSupprimer">Supprimer la démo</button></div></div>';
  }

  /** Réglages › Modules : allumer ou éteindre les grandes parties de l'appli */
  function blocModules() {
    const defs = S.data.modules || [];
    if (!defs.length) return '';
    return '<form class="card" id="f-modules"><h2>Modules</h2>' +
      '<p class="muted small" style="margin-top:0">Allumez ou éteignez les parties de l\'appli. Une partie éteinte disparaît du menu et n\'envoie plus aucun mail. Rien n\'est effacé : vous pouvez la rallumer quand vous voulez.</p>' +
      defs.map((m) => '<label class="check module-ligne"><input type="checkbox" name="mod_' + esc(m.cle) + '"' + (modActif(m.cle) ? ' checked' : '') + '>' +
        '<span><strong>' + esc(m.nom) + '</strong><br><span class="muted small">' + esc(m.desc) + '</span></span></label>').join('') +
      '<div class="actions" style="margin-top:12px"><button class="btn primary" type="submit">Enregistrer les modules</button></div></form>';
  }

  function ligneUser(u, i) {
    return '<tr data-user="' + i + '"><td><input type="email" name="email" value="' + esc(u.email) + '" placeholder="prenom@gmail.com"></td>' +
      '<td><input type="text" name="nom" value="' + esc(u.nom) + '" placeholder="Prénom Nom"></td>' +
      '<td><select name="role"><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>Administration</option><option value="technicien"' + (u.role === 'technicien' ? ' selected' : '') + '>Technicien</option></select></td>' +
      '<td><select name="canal">' + [['mail', 'Mail'], ['tel', 'Téléphone'], ['both', 'Les deux']].map((c) =>
        '<option value="' + c[0] + '"' + ((u.canal || 'mail') === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select></td>' +
      '<td><input type="checkbox" name="chantiers"' + (u.chantiers === 'oui' ? ' checked' : '') + ' aria-label="Travaille aussi sur les chantiers" title="Pour un administrateur : il déclare ses heures dans « Ma journée »"></td>' +
      '<td><input type="checkbox" name="actif"' + (u.actif !== 'non' ? ' checked' : '') + ' aria-label="Actif"></td>' +
      '<td><button class="btn ghost" data-act="delUser" aria-label="Retirer">✕</button></td></tr>';
  }

  /* ================================================================
   * SAV : demandes après chantier (voix ou clavier, photos, heures, matériel)
   * (repris de l'appli CSD)
   * ================================================================ */
  const SAV_STATUT = { a_traiter: 'À traiter', planifie: 'Planifié', fait: 'Fait', refuse: 'Refusé / hors garantie' };
  const SAV_URGENCE = { bloquant: 'Urgent', genant: 'Gênant', cosmetique: 'Détail' };
  const SAV_COULEUR = { a_traiter: 'red', planifie: 'amber', fait: 'green', refuse: 'grey' };
  /** Lignes « libellé : valeur » d'une fiche (les valeurs vides ne s'affichent pas ; les valeurs sont déjà protégées par l'appelant) */
  const kvSav = (lignes) => {
    const vues = lignes.filter((l) => l[1] !== '' && l[1] != null);
    return vues.length ? '<dl class="sav-kv">' + vues.map((l) => '<div><dt>' + l[0] + '</dt><dd>' + l[1] + '</dd></div>').join('') + '</dl>' : '<p class="muted small" style="margin:0">Rien à afficher pour le moment.</p>';
  };
  async function copierLien(url, message) {
    try { await navigator.clipboard.writeText(url); toast(message); }
    catch (e) { window.prompt('Copiez ce lien :', url); }
  }
  const nbSav = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  const boutonSav = () => (S.data && modActif('sav') ? '<button class="btn primary" data-act="savNouveau">🎙️ Signaler un SAV</button>' : '');
  const savChantier = (id) => (S.data.savChantiers || []).find((c) => c.id === id);
  const savTitre = (s) => { const c = s.dossierId && savChantier(s.dossierId); return c ? c.nom : (s.clientNom || 'Sans nom'); };
  const savLignes = (id, genre) => (S.data.savLignes || []).filter((l) => l.savId === id && (!genre || l.genre === genre));
  const savHeures = (id) => savLignes(id, 'temps').reduce((t, l) => t + (Number(l.heures) || 0), 0);
  const savMontant = (id) => savLignes(id, 'materiel').reduce((t, l) => t + (Number(l.montant) || 0), 0);
  const euros = (x) => (Math.round(x * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const savDocsDe = (id) => (S.data.savDocs || []).filter((x) => x.element === id);
  const pillSav = (s) => '<span class="pill ' + SAV_COULEUR[s.statut] + '">' + esc(SAV_STATUT[s.statut] || s.statut) + '</span>' +
    (s.urgence === 'bloquant' ? ' <span class="pill red">Urgent</span>' : s.urgence === 'cosmetique' ? ' <span class="pill grey">Détail</span>' : '') +
    (s.facturation === 'a_facturer' ? ' <span class="pill amber">À facturer</span>' : s.facturation === 'facture' ? ' <span class="pill green">Facturé</span>' : '');

  function vueSav() {
    const liste = (S.data.sav || []).slice();
    const filtre = S.savFiltre || 'a_traiter';
    const correspond = (s, k) => (k === 'a_facturer' ? s.facturation === 'a_facturer' : s.statut === k);
    const cnt = (st) => liste.filter((s) => correspond(s, st)).length;
    const vus = liste.filter((s) => filtre === 'tous' || correspond(s, filtre))
      .sort((a, b) => ((a.urgence === 'bloquant' ? 0 : 1) - (b.urgence === 'bloquant' ? 0 : 1)) || (a.creeLe < b.creeLe ? 1 : -1));
    const onglet = (k, lib) => '<button type="button" class="btn small' + (filtre === k ? ' primary' : '') + '" data-act="savFiltre" data-f="' + k + '">' + lib + (k === 'tous' ? '' : ' (' + cnt(k) + ')') + '</button>';
    const carte = (s) => '<a class="card sav-item" href="#/sav/' + s.id + '">' +
      '<div class="sav-tete"><strong>' + esc(savTitre(s)) + '</strong><span>' + pillSav(s) + '</span></div>' +
      '<p class="sav-texte">' + esc(String(s.description || '').slice(0, 220)) + (String(s.description || '').length > 220 ? '…' : '') + '</p>' +
      '<div class="muted small">' + fr(String(s.creeLe).slice(0, 10)) + ' · ' + esc(s.creePar || '') + (s.source === 'client' ? ' · <strong>signalé par le client</strong>' : '') +
      (savHeures(s.id) ? ' · ' + nbSav(savHeures(s.id)) + ' h' : '') + (savDocsDe(s.id).length ? ' · ' + savDocsDe(s.id).length + ' fichier(s)' : '') + '</div></a>';

    // Ce que coûte le SAV : heures et matériel, chantier par chantier
    const par = {};
    liste.forEach((s) => {
      const k = savTitre(s);
      par[k] = par[k] || { n: 0, h: 0, m: 0 };
      par[k].n += 1; par[k].h += savHeures(s.id); par[k].m += savMontant(s.id);
    });
    const lignes = Object.keys(par).sort((a, b) => par[b].n - par[a].n || par[b].h - par[a].h).slice(0, 8);
    const totH = liste.reduce((t, s) => t + savHeures(s.id), 0);
    const totM = liste.reduce((t, s) => t + savMontant(s.id), 0);
    const synthese = liste.length ? '<div class="card"><h2>Ce que coûte le SAV</h2>' +
      '<div class="sav-chiffres"><div><strong>' + liste.length + '</strong><span>demande(s)</span></div><div><strong>' + nbSav(totH) + ' h</strong><span>passées</span></div>' +
      (estAdmin() ? '<div><strong>' + euros(totM) + '</strong><span>de matériel (montants saisis)</span></div>' : '') + '</div>' +
      '<div style="overflow-x:auto"><table class="users"><thead><tr><th>Chantier ou client</th><th>SAV</th><th>Heures</th>' + (estAdmin() ? '<th>Matériel</th>' : '') + '</tr></thead><tbody>' +
      lignes.map((k) => '<tr><td>' + esc(k) + '</td><td>' + par[k].n + '</td><td>' + nbSav(par[k].h) + ' h</td>' + (estAdmin() ? '<td>' + euros(par[k].m) + '</td>' : '') + '</tr>').join('') +
      '</tbody></table></div></div>' : '';
    const lienClient = estAdmin() ? '<div class="card"><h2>Le client signale lui-même</h2>' +
      '<p class="muted small" style="margin-top:0">Chaque chantier a son propre lien (bouton « Lien SAV pour le client » dans la fiche du chantier) : la demande arrive déjà rattachée au bon chantier. ' +
      'Ce lien unique sert aux autres cas : le client indique alors son nom et l\'adresse.</p>' +
      '<div class="actions"><button class="btn" data-act="savLienUnique">Copier le lien unique</button></div></div>' : '';
    return '<div class="page-head"><div><h1>SAV</h1><p>Demandes après chantier : à traiter, planifiées, faites.</p></div><div class="actions">' + boutonSav() + '</div></div>' +
      '<div class="actions" style="margin-bottom:14px">' + onglet('a_traiter', 'À traiter') + onglet('planifie', 'Planifiés') + onglet('fait', 'Faits') + (estAdmin() ? onglet('a_facturer', 'À facturer') : '') + onglet('refuse', 'Refusés') + onglet('tous', 'Tous') + '</div>' +
      (vus.length ? '<div class="stack">' + vus.map(carte).join('') + '</div>' : '<div class="empty">Aucune demande ici.</div>') +
      '<div style="height:16px"></div>' + synthese + lienClient;
  }

  function vueSavFiche(id) {
    const s = (S.data.sav || []).find((x) => x.id === id);
    if (!s) return '<a class="back" href="#/sav">← SAV</a><div class="empty">Cette demande n\'existe plus.</div>';
    const admin = estAdmin();
    const docs = savDocsDe(id);
    const estImg = (x) => /^image\//.test(x.mime || '');
    const bloc = docs.length ? '<div class="docs">' + docs.map((x) => '<div class="doc">' +
      (/^audio\//.test(x.mime || '') ? '<a href="' + lienDrive(x.fichier) + '" target="_blank" rel="noopener"><span class="doc-ico">🎧</span><span class="doc-nom">Message vocal</span></a>'
        : '<a href="' + lienDrive(x.fichier) + '" target="_blank" rel="noopener">' + (estImg(x) ? '<img src="https://drive.google.com/thumbnail?id=' + esc(x.fichier) + '&sz=w320" alt="" loading="lazy">' : '<span class="doc-ico">' + esc(typeDoc(x)) + '</span>') + '<span class="doc-nom">' + esc(x.nom || 'Fichier') + '</span></a>') +
      (admin ? '<span class="doc-liens"><button class="link danger" data-act="supprDoc" data-id="' + x.id + '">retirer</button></span>' : '') + '</div>').join('') + '</div>' : '<p class="muted small" style="margin-top:0">Aucune photo ni vocal.</p>';
    const moiEmail = S.data.user.email;
    const temps = savLignes(id, 'temps').sort((a, b) => (a.date < b.date ? 1 : -1));
    const mat = savLignes(id, 'materiel');
    const retirer = (l) => (admin || l.email === moiEmail ? '<button class="link danger" data-act="savLigneSuppr" data-id="' + l.id + '">retirer</button>' : '');
    const lienDos = s.dossierId && admin && parId(s.dossierId) ? ' · <a href="#/dossier/' + s.dossierId + '">voir le chantier</a>' : '';
    const statutBtn = (st, lib, cls) => s.statut !== st ? '<button class="btn small ' + (cls || '') + '" data-act="savStatut" data-id="' + s.id + '" data-statut="' + st + '">' + lib + '</button>' : '';
    const respNom = s.responsable ? nomUser(s.responsable) : '';
    return '<a class="back" href="#/sav">← SAV</a>' +
      '<div class="page-head"><div><h1>' + esc(savTitre(s)) + '</h1><p>' + pillSav(s) + lienDos + '</p></div>' +
      '<div class="actions">' + statutBtn('planifie', 'Planifié') + statutBtn('fait', 'Marquer fait', 'green') + statutBtn('a_traiter', 'Rouvrir') +
      (admin ? statutBtn('refuse', 'Refuser') +
        (s.facturation === 'a_facturer' ? '<button class="btn small green" data-act="savFact" data-id="' + s.id + '" data-v="facture">Marquer facturé</button>'
          : s.facturation === 'facture' ? '' : '<button class="btn small" data-act="savFact" data-id="' + s.id + '" data-v="a_facturer">À facturer</button>') +
        '<button class="btn small" data-act="savModifier" data-id="' + s.id + '">Modifier</button>' : '') + '</div></div>' +
      '<div class="grid two"><div>' +
      '<div class="card"><h2>Demande</h2><p style="white-space:pre-line;margin-top:0">' + esc(s.description) + '</p>' +
      kvSav([
        ['Enregistrée', fr(String(s.creeLe).slice(0, 10)) + ' par ' + esc(s.creePar || '') + (s.source === 'client' ? ' (formulaire client)' : '')],
        ['Urgence', esc(SAV_URGENCE[s.urgence] || '')],
        ['Client', esc(s.clientNom || '')],
        ['Téléphone', s.clientTel ? '<a href="tel:' + esc(s.clientTel) + '">' + esc(s.clientTel) + '</a>' : ''],
        ['Mail', s.clientEmail ? '<a href="mailto:' + esc(s.clientEmail) + '">' + esc(s.clientEmail) + '</a>' : ''],
        ['Adresse', s.clientAdresse ? '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.clientAdresse) + '" target="_blank" rel="noopener">' + esc(s.clientAdresse) + '</a>' : '']
      ]) + '</div>' +
      '<div class="card"><h2>Photos et vocaux</h2>' + bloc +
      '<div class="actions" style="margin-top:12px"><label class="btn small">📷 Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-savfichier data-id="' + s.id + '"></label>' +
      '<label class="btn small">🖼️ Galerie<input type="file" accept="image/*,audio/*" hidden multiple data-savfichier data-id="' + s.id + '"></label></div></div>' +
      '</div><div>' +
      '<div class="card"><h2>Suivi</h2>' + kvSav([
        ['Statut', esc(SAV_STATUT[s.statut])],
        ['Garantie', s.garantie === 'oui' ? 'Sous garantie' : s.garantie === 'non' ? 'Facturable' : 'À voir'],
        ['Responsable', esc(respNom)],
        ['Intervention prévue', s.datePrevue ? fr(s.datePrevue, true) : ''],
        ['Fait le', s.dateFait ? fr(s.dateFait) : ''],
        ['Facturation', s.facturation === 'a_facturer' ? 'À facturer' : s.facturation === 'facture' ? 'Facturé' : ''],
        ['Note', esc(s.noteFin || '')]
      ]) + '</div>' +
      '<div class="card"><h2>Heures passées <span class="pill grey">' + nbSav(savHeures(id)) + ' h</span></h2>' +
      (temps.length ? '<ul class="mini-list">' + temps.map((l) => '<li><span>' + fr(l.date) + ' · ' + esc(l.qui || '') + (l.libelle ? '<br><span class="muted small">' + esc(l.libelle) + '</span>' : '') + '</span><span class="actions" style="justify-content:flex-end"><strong>' + nbSav(Number(l.heures)) + ' h</strong>' + retirer(l) + '</span></li>').join('') + '</ul>' : '<p class="muted small" style="margin-top:0">Aucune heure saisie.</p>') +
      '<div class="actions" style="margin-top:10px"><button class="btn small" data-act="savHeures" data-id="' + s.id + '">+ Heures</button></div></div>' +
      '<div class="card"><h2>Matériel utilisé' + (admin ? ' <span class="pill grey">' + euros(savMontant(id)) + '</span>' : '') + '</h2>' +
      (mat.length ? '<ul class="mini-list">' + mat.map((l) => '<li><span>' + esc(l.libelle) + ' <span class="muted small">× ' + esc(l.quantite || '1') + ' · ' + esc(l.qui || '') + '</span></span><span class="actions" style="justify-content:flex-end">' + (admin && l.montant !== '' ? '<strong>' + euros(Number(l.montant)) + '</strong>' : '') + retirer(l) + '</span></li>').join('') + '</ul>' : '<p class="muted small" style="margin-top:0">Aucun matériel noté.</p>') +
      '<div class="actions" style="margin-top:10px"><button class="btn small" data-act="savMateriel" data-id="' + s.id + '">+ Matériel</button></div></div>' +
      (admin ? '<div class="actions" style="margin-top:16px"><button class="btn ghost danger" data-act="savSuppr" data-id="' + s.id + '">Supprimer cette demande</button></div>' : '') +
      '</div></div>';
  }

  /** Fenêtre « Signaler un SAV » : chantier, description dictée ou écrite, vocal, photos */
  function formSav(dossierIdInit) {
    const chantiers = (S.data.savChantiers || []).slice();
    const option = (c) => '<option value="' + esc(c.id) + '"' + (c.id === dossierIdInit ? ' selected' : '') + '>' + esc(c.nom + (c.client && c.client !== c.nom ? ' – ' + c.client : '') + (c.lieu ? ' · ' + c.lieu : '')) + '</option>';
    fenetre({
      titre: 'Signaler un SAV', sousTitre: 'Parlez ou écrivez : les administrateurs sont prévenus tout de suite.',
      corps: '<div class="sav-voix"><button type="button" class="btn primary" data-savparler>🎙️ Parler</button>' +
        '<button type="button" class="btn" data-savvocal>⏺ Enregistrer un vocal</button><span class="muted small" data-savetat></span></div>' +
        champ('Le problème *', '<textarea name="description" rows="5" placeholder="Ex. : la porte de la cuisine frotte en bas, le client demande un passage."></textarea>',
          '« Parler » écrit ce que vous dites (relisez et corrigez). « Enregistrer un vocal » joint votre voix telle quelle.') +
        champ('Chantier concerné *', '<input type="search" data-savq placeholder="Chercher : client, chantier, commune…" autocomplete="off">' +
          '<select name="dossierId" size="5" data-savliste><option value="">— Chantier pas dans la liste —</option>' + chantiers.map(option).join('') + '</select>') +
        '<div data-savlibre hidden>' + champ('Nom du client *', input('clientNom', '')) + champ('Téléphone', input('clientTel', '', 'tel')) + champ('Adresse', input('clientAdresse', '') + '<div class="actions" style="margin-top:6px"><button type="button" class="btn small" data-geo-adresse>Je suis sur place : enregistrer ma position</button></div>') + '</div>' +
        '<div class="field"><span>Urgence</span><div class="choices" role="radiogroup">' +
        '<label><input type="radio" name="urgence" value="bloquant"><span>Urgent</span></label>' +
        '<label><input type="radio" name="urgence" value="genant" checked><span>Gênant</span></label>' +
        '<label><input type="radio" name="urgence" value="cosmetique"><span>Détail</span></label></div></div>' +
        champ('Photos (facultatif)', '<input type="file" name="savPhotos" accept="image/*" multiple>'),
      bouton: 'Envoyer le SAV',
      apres: (form) => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        const ta = form.querySelector('textarea[name=description]');
        const etat = form.querySelector('[data-savetat]');
        const btnP = form.querySelector('[data-savparler]');
        const btnV = form.querySelector('[data-savvocal]');
        const sel = form.querySelector('[data-savliste]');
        const libre = form.querySelector('[data-savlibre]');
        const geo = form.querySelector('[data-geo-adresse]');
        geo.onclick = async () => {
          geo.disabled = true;
          try {
            const p = await maPosition();
            const r = await api('adresseGps', { lat: p.lat, lng: p.lng });
            form.querySelector('[name=clientAdresse]').value = r.adresse || (p.lat + ', ' + p.lng);
            toast(r.adresse ? 'Adresse trouvée' : 'Adresse introuvable : position GPS inscrite');
          } catch (e) { toast(e.message || 'Position introuvable'); }
          geo.disabled = false;
        };
        let rec = null, mr = null, flux = null, morceaux = [], vocal = null;
        form._vocal = () => vocal;
        const arreter = () => {
          if (rec) { const r = rec; rec = null; try { r.stop(); } catch (e) { /* déjà arrêtée */ } }
          if (mr && mr.state === 'recording') mr.stop();
          btnP.textContent = '🎙️ Parler';
        };
        $('#modal').addEventListener('close', arreter, { once: true });
        btnP.onclick = () => {
          if (rec) { arreter(); return; }
          if (!SR) { etat.textContent = 'La dictée n\'est pas disponible ici : touchez le micro du clavier.'; ta.focus(); return; }
          if (mr && mr.state === 'recording') mr.stop();
          const base = ta.value.trim() ? ta.value.trim() + ' ' : '';
          rec = new SR();
          rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = true;
          rec.onresult = (e) => { ta.value = base + Array.from(e.results).map((r) => r[0].transcript).join(' '); };
          rec.onerror = (e) => { etat.textContent = e.error === 'not-allowed' ? 'Micro refusé : autorisez-le dans le navigateur.' : 'La dictée s\'est arrêtée.'; rec = null; btnP.textContent = '🎙️ Parler'; };
          rec.onend = () => { if (rec) { rec = null; btnP.textContent = '🎙️ Parler'; etat.textContent = 'Relisez et corrigez si besoin.'; } };
          rec.start();
          btnP.textContent = '⏹ Arrêter'; etat.textContent = 'Je vous écoute…';
        };
        btnV.onclick = async () => {
          if (mr && mr.state === 'recording') { mr.stop(); return; }
          arreter();
          if (!navigator.mediaDevices || !window.MediaRecorder) { etat.textContent = 'L\'enregistrement vocal n\'est pas disponible sur ce navigateur.'; return; }
          try {
            flux = await navigator.mediaDevices.getUserMedia({ audio: true });
            morceaux = []; vocal = null;
            mr = new MediaRecorder(flux);
            mr.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
            mr.onstop = () => {
              flux.getTracks().forEach((t) => t.stop());
              vocal = new Blob(morceaux, { type: mr.mimeType || 'audio/webm' });
              btnV.textContent = '⏺ Refaire le vocal';
              etat.textContent = 'Vocal enregistré, il sera joint à la demande.';
            };
            mr.start();
            btnV.textContent = '⏹ Arrêter le vocal'; etat.textContent = 'Enregistrement en cours…';
          } catch (e) { etat.textContent = 'Micro refusé ou indisponible.'; }
        };
        // Choix du chantier : filtre à la frappe, et champs « client » si le chantier n'est pas dans la liste
        const q = form.querySelector('[data-savq]');
        const majLibre = () => { libre.hidden = !!sel.value; };
        q.oninput = () => {
          const mots = sansAccent(q.value).split(/\s+/).filter(Boolean);
          const vus = chantiers.filter((c) => { const t = sansAccent([c.nom, c.client, c.lieu].join(' ')); return mots.every((m) => t.indexOf(m) >= 0); });
          sel.innerHTML = '<option value="">— Chantier pas dans la liste —</option>' + vus.slice(0, 80).map(option).join('');
          majLibre();
        };
        q.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
        sel.onchange = majLibre;
        majLibre();
      },
      valider: async (v, form) => {
        const vocal = form._vocal && form._vocal();
        if (!v.description && !vocal) throw new Error('Décrivez le problème : à la voix ou au clavier.');
        const sansChantier = !v.dossierId;
        if (sansChantier && !v.clientNom) throw new Error('Choisissez le chantier, ou indiquez le nom du client.');
        const r = await agir('savCreer', {
          dossierId: v.dossierId || '', description: v.description || '(Message vocal)', urgence: v.urgence || 'genant',
          clientNom: sansChantier ? v.clientNom : '', clientTel: sansChantier ? (v.clientTel || '') : '', clientAdresse: sansChantier ? (v.clientAdresse || '') : ''
        });
        const id = r && r.resultat && r.resultat.savId;
        try {
          if (vocal) {
            const ext = /mp4|aac/.test(vocal.type) ? '.m4a' : /ogg/.test(vocal.type) ? '.ogg' : '.webm';
            await televerser(new File([vocal], 'Message vocal' + ext, { type: vocal.type }), 'sav', v.dossierId || '', '', null, { savId: id });
          }
          const photos = Array.from(form.querySelector('input[name=savPhotos]').files || []);
          for (let i = 0; i < photos.length; i++) await televerser(photos[i], 'sav', v.dossierId || '', '', null, { savId: id });
        } catch (e) { toast('La demande est enregistrée, mais un fichier n\'a pas pu être envoyé : ' + e.message, true); }
        toast('SAV enregistré : les administrateurs sont prévenus');
        if (id) location.hash = '#/sav/' + id;
      }
    });
  }


  /** Bloc SAV de la fiche d'un dossier (après la validation du devis) */
  function blocSavDossier(d) {
    if (!modActif('sav') || !d.dateValidation) return '';
    const liste = (S.data.sav || []).filter((x) => x.dossierId === d.id).sort((a, b) => (a.creeLe < b.creeLe ? 1 : -1));
    return '<div class="card"><h2>SAV</h2>' +
      (liste.length ? '<ul class="mini-list">' + liste.map((x) => '<li><a href="#/sav/' + x.id + '">' + esc(String(x.description || '').slice(0, 80)) + '</a><span>' + pillSav(x) + '</span></li>').join('') + '</ul>'
        : '<p class="muted small" style="margin-top:0">Aucune demande de SAV sur ce chantier.</p>') +
      '<div class="actions" style="margin-top:10px"><button class="btn" data-act="savNouveau" data-id="' + d.id + '">🎙️ Signaler un SAV</button>' +
      (estAdmin() ? '<button class="btn ghost" data-act="savLienDossier" data-id="' + d.id + '">Lien SAV pour le client</button>' : '') + '</div></div>';
  }
  /* ================================================================
   * FENÊTRES (FORMULAIRES)
   * ================================================================ */
  function fenetre(opts) {
    const dlg = $('#modal');
    dlg.innerHTML = '<form method="dialog" novalidate><header><h2>' + esc(opts.titre) + '</h2>' + (opts.sousTitre ? '<p>' + opts.sousTitre + '</p>' : '') + '</header>' +
      '<div class="body"><p class="err" hidden></p>' + opts.corps + '</div>' +
      '<footer><button type="button" class="btn" data-close>' + esc(opts.annuler || 'Annuler') + '</button><button type="submit" class="btn ' + (opts.classe || 'primary') + '">' + esc(opts.bouton || 'Enregistrer') + '</button></footer></form>';
    const form = $('form', dlg);
    $('[data-close]', dlg).onclick = () => dlg.close();
    if (opts.apres) opts.apres(form);
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      const v = {};
      fd.forEach((val, key) => { v[key] = typeof val === 'string' ? val.trim() : val; });
      const btn = $('button[type=submit]', form);
      const err = $('.err', form);
      err.hidden = true;
      btn.disabled = true;
      try {
        await opts.valider(v, form);
        dlg.close();
        await afficher();
      } catch (e) {
        err.textContent = e.message;
        err.hidden = false;
      } finally {
        btn.disabled = false;
      }
    };
    dlg.showModal();
    const first = $('.body input:not([type=hidden]):not([type=radio]), .body textarea, .body select', dlg);
    if (first && window.innerWidth > 860) first.focus();
  }

  const champ = (label, html, aide) => '<label class="field"><span>' + label + '</span>' + html + (aide ? '<small>' + aide + '</small>' : '') + '</label>';
  const input = (name, value, type, attrs) => '<input type="' + (type || 'text') + '" name="' + name + '" value="' + esc(value || '') + '" ' + (attrs || '') + '>';

  /* Champs communs du PV : choix sans / avec réserves, fichiers, détail des réserves */
  function champsPV(avecAucun, d) {
    const st = (d && d.pvStatut) || '';
    const radio = (val, label) => '<label><input type="radio" name="pvStatut" value="' + val + '"' + (st === val || (!st && !val) ? ' checked' : '') + '><span>' + label + '</span></label>';
    return '<div class="choices" role="radiogroup" aria-label="PV de réception">' +
      (avecAucun ? radio('', 'Pas de PV') : '') + radio('sans_reserves', 'Sans réserves') + radio('avec_reserves', 'Avec réserves') + '</div>' +
      '<div data-pv="fichiers"' + (avecAucun ? ' hidden' : '') + '>' +
      champ('PV signé (photos ou fichiers)', '<input type="file" name="pvFichiers" accept="image/*,application/pdf" multiple>', 'Vous pouvez en choisir plusieurs : par exemple le recto et le verso.') + '</div>' +
      '<div data-pv="reserves"' + (st === 'avec_reserves' ? '' : ' hidden') + '>' +
      champ('Détail des réserves', '<textarea name="reserves" rows="3" placeholder="Ce que le client a noté…">' + esc((d && d.pvReserves) || '') + '</textarea>') +
      champ('Photos des réserves', '<input type="file" name="reserveFichiers" accept="image/*" multiple>') +
      '<p class="muted small">Un mail part tout de suite, avec le PV et les photos.</p></div>';
  }
  function brancherPV(form) {
    const maj = () => {
      const r = form.querySelector('input[name=pvStatut]:checked');
      const t = r ? r.value : '';
      form.querySelector('[data-pv=fichiers]').hidden = !t;
      form.querySelector('[data-pv=reserves]').hidden = t !== 'avec_reserves';
    };
    form.querySelectorAll('input[name=pvStatut]').forEach((r) => { r.onchange = maj; });
    maj();
  }
  function lirePV(v, form, facultatif) {
    const statut = v.pvStatut || '';
    if (!facultatif && !statut) throw new Error('Indiquez si le PV est sans réserves ou avec réserves.');
    const pv = Array.from(form.querySelector('input[name=pvFichiers]').files || []);
    const res = statut === 'avec_reserves' ? Array.from(form.querySelector('input[name=reserveFichiers]').files || []) : [];
    return { statut, reserves: statut === 'avec_reserves' ? (v.reserves || '') : '', pv: statut ? pv : [], res };
  }
  async function envoyerDocs(dossierId, type, fichiers) {
    for (let i = 0; i < fichiers.length; i++) {
      toast('Envoi du document ' + (i + 1) + ' sur ' + fichiers.length + '…');
      await televerser(fichiers[i], type, dossierId);
    }
  }
  async function envoyerFichiersPV(dossierId, pv) {
    const tous = pv.pv.map((f) => ['pv', f]).concat(pv.res.map((f) => ['reserve', f]));
    for (let i = 0; i < tous.length; i++) {
      toast('Envoi du document ' + (i + 1) + ' sur ' + tous.length + '…');
      await televerser(tous[i][1], tous[i][0], dossierId);
    }
  }

  const FORMS = {
    devisFait(id) {
      const d = parId(id);
      fenetre({
        titre: 'Devis fait', sousTitre: esc(d.titreRdv) + ' · rdv du ' + fr(d.dateRdv),
        corps: champ('Numéro de devis *', input('numDevis', '', 'text', 'required')) +
          champ('Nom du client *', input('client', d.client, 'text', 'required')) +
          champ('Commentaire', '<textarea name="commentaire" rows="3"></textarea>') +
          champ('Document(s) du devis', '<input type="file" name="devisFichiers" accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx" multiple>', 'Facultatif. Vous pouvez en choisir plusieurs.') +
          '<p class="muted small">Une coche verte ✅ sera ajoutée au rendez-vous dans l\'agenda.</p>',
        valider: async (v, form) => {
          if (!v.numDevis) throw new Error('Le numéro de devis est obligatoire.');
          if (!v.client) throw new Error('Le nom du client est obligatoire.');
          const fichiers = Array.from(form.querySelector('input[name=devisFichiers]').files || []);
          await agir('devisFait', { id, numDevis: v.numDevis, client: v.client, commentaire: v.commentaire }, 'Devis enregistré');
          await envoyerDocs(id, 'devis', fichiers);
        }
      });
    },
    deposer(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'Déposer des documents ou photos', sousTitre: esc(nomChantier(d)),
        corps: champ('Fichiers *', '<input type="file" name="fichiers" multiple>', 'Photos, PDF, Word, Excel… Vous pouvez en choisir plusieurs.') +
          '<div data-noms></div>',
        bouton: 'Déposer',
        apres: (form) => {
          const inp = form.querySelector('input[name=fichiers]');
          inp.onchange = () => {
            form.querySelector('[data-noms]').innerHTML = Array.from(inp.files).map((f, i) =>
              champ('Nom du document ' + (Array.from(inp.files).length > 1 ? (i + 1) + ' ' : '') + '<span class="muted small" style="font-weight:400">(' + esc(f.name) + ')</span>',
                '<input type="text" name="nom_' + i + '" value="' + esc(f.name.replace(/\.[a-z0-9]{2,5}$/i, '')) + '">')).join('');
            const premier = form.querySelector('[data-noms] input');
            if (premier) { premier.focus(); premier.select(); }
          };
        },
        valider: async (v, form) => {
          const fichiers = Array.from(form.querySelector('input[name=fichiers]').files || []);
          if (!fichiers.length) throw new Error('Choisissez au moins un fichier.');
          for (let i = 0; i < fichiers.length; i++) {
            if (!v['nom_' + i]) throw new Error('Donnez un nom au document ' + (i + 1) + '.');
          }
          for (let i = 0; i < fichiers.length; i++) {
            toast('Envoi du document ' + (i + 1) + ' sur ' + fichiers.length + '…');
            await televerser(fichiers[i], 'divers', d.id, '', v['nom_' + i]);
          }
        }
      });
    },
    renommerDoc(id) {
      const doc = ((S.dossier && S.dossier.documents) || S.data.documents || []).find((x) => x.id === id);
      fenetre({
        titre: 'Renommer le document',
        corps: champ('Nouveau nom', input('nom', (doc.nom || '').replace(/\.[a-z0-9]{2,5}$/i, ''))),
        bouton: 'Renommer',
        valider: (v) => {
          if (!v.nom) throw new Error('Indiquez un nom.');
          return agir('renommerDocument', { id, nom: v.nom }, 'Document renommé');
        }
      });
    },
    docDevis(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'Documents du devis', sousTitre: esc(nomClient(d)) + (d.numDevis ? ' · devis ' + esc(d.numDevis) : ''),
        corps: champ('Document(s) à joindre *', '<input type="file" name="devisFichiers" accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx" multiple>', 'Vous pouvez en choisir plusieurs.'),
        bouton: 'Joindre',
        valider: async (v, form) => {
          const fichiers = Array.from(form.querySelector('input[name=devisFichiers]').files || []);
          if (!fichiers.length) throw new Error('Choisissez au moins un document.');
          await envoyerDocs(d.id, 'devis', fichiers);
        }
      });
    },
    /** Découper en tranches un devis déjà validé, ou ajouter des tranches à un chantier déjà découpé */
    tranches(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      const deja = !!d.groupeId;
      fenetre({
        titre: deja ? 'Ajouter des tranches' : 'Découper en tranches', sousTitre: esc(nomClient(d)) + (d.numDevis ? ' · devis ' + esc(d.numDevis) : ''),
        corps: '<p class="muted small" style="margin-top:0">' + (deja
          ? 'Les nouvelles tranches ont chacune leur fiche et repartent à « Matériel à commander ».'
          : 'La première tranche est ce dossier : il garde son avancement actuel. Les autres tranches ont chacune leur fiche et repartent à « Matériel à commander ».') + '</p>' +
          '<div data-tr-liste></div><button type="button" class="link" data-tr-ajout>+ Ajouter une tranche</button><p class="muted small" data-tr-total></p>',
        bouton: deja ? 'Ajouter' : 'Découper',
        apres: (form) => {
          const freres = ((S.data && S.data.dossiers) || []).filter((x) => x.groupeId && x.groupeId === d.groupeId);
          const dernier = freres.reduce((m, x) => Math.max(m, Number(x.trancheNum || 0)), 0);
          brancherTranches(form, deja ? 1 : 2, deja ? dernier + 1 : 1, deja ? '' : 'Ce dossier');
        },
        valider: async (v, form) => {
          const tranches = lireTranches(form);
          if (tranches.length < (deja ? 1 : 2)) throw new Error(deja ? 'Indiquez au moins une tranche.' : 'Indiquez au moins 2 tranches.');
          await agir('ajouterTranches', { id, tranches }, deja ? 'Tranche(s) ajoutée(s)' : 'Devis découpé en ' + tranches.length + ' tranches');
          if (S.dossier && S.dossier.dossier.id === id) await chargerDossier(id);
        }
      });
    },
    /** Retirer une tranche qui n'a pas encore démarré */
    retirerTranche(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      const autre = ((S.data && S.data.dossiers) || []).find((x) => x.groupeId && x.groupeId === d.groupeId && x.id !== id);
      fenetre({
        titre: 'Retirer cette tranche', sousTitre: esc(d.trancheNom || nomChantier(d)),
        corps: '<p>La fiche de cette tranche sera <strong>supprimée</strong> (avec ses commentaires et documents). Les autres tranches seront renumérotées. ' +
          'S\'il ne reste qu\'une tranche, le devis redevient un chantier normal.</p>' +
          champ('Motif *', '<textarea name="motif" rows="2" placeholder="Ex. : tranche annulée, créée par erreur…"></textarea>'),
        bouton: 'Retirer la tranche', classe: 'danger',
        valider: async (v) => {
          if (!v.motif) throw new Error('Indiquez le motif.');
          await agir('retirerTranche', { id, motif: v.motif }, 'Tranche retirée');
          location.hash = autre ? '#/dossier/' + autre.id : '#/commandes';
        }
      });
    },
    reponse(id) {
      const d = parId(id);
      const motifs = String(S.data.reglages.motifsRefus || '').split(',').map((s) => s.trim()).filter(Boolean);
      const proposition = addDays(today(), 7);
      fenetre({
        titre: 'Réponse du client', sousTitre: esc(nomClient(d)) + ' · devis ' + esc(d.numDevis),
        corps: '<div class="choices" role="radiogroup" aria-label="Réponse">' +
          '<label><input type="radio" name="type" value="report" checked><span>Report</span></label>' +
          '<label><input type="radio" name="type" value="refuse"><span>Refusé</span></label>' +
          '<label><input type="radio" name="type" value="valide"><span>Validé</span></label></div>' +
          '<div data-pane="report">' + champ('Relancer de nouveau le', input('date', proposition, 'date')) +
          champ('Notes', '<textarea name="notes" rows="3" placeholder="Ce que le client a dit…"></textarea>') + '</div>' +
          '<div data-pane="refuse" hidden>' + champ('Motif du refus', '<select name="motif">' + motifs.map((m) => '<option>' + esc(m) + '</option>').join('') + '</select>') +
          champ('Commentaire', '<textarea name="commentaire" rows="3"></textarea>') + '</div>' +
          '<div data-pane="valide" hidden>' + champ('Numéro de commande', input('numCommande', ''), 'Celui d\'Hercule Pro. Vous pourrez le saisir plus tard si vous ne l\'avez pas encore.') +
          '<div data-sans-tranche>' + champTemps('', 'jour') + '</div>' +
          '<label class="check" style="margin:10px 0"><input type="checkbox" name="parTranches"> <span>Ce chantier se fait en plusieurs tranches</span></label>' +
          '<div data-tranches hidden>' +
          '<p class="muted small" style="margin-top:0">Chaque tranche aura sa propre fiche et suivra tout le circuit : commande du matériel, planification, chantier, facturation.</p>' +
          '<div data-tr-liste></div><button type="button" class="link" data-tr-ajout>+ Ajouter une tranche</button><p class="muted small" data-tr-total></p></div>' +
          '<p class="muted small">Un mail « Nouvelle commande » sera envoyé.</p></div>',
        apres: (form) => {
          brancherTranches(form, 2, 1);
          form.querySelector('[name=parTranches]').onchange = (e) => {
            form.querySelector('[data-tranches]').hidden = !e.target.checked;
            form.querySelector('[data-sans-tranche]').hidden = e.target.checked;
          };
          const maj = () => {
            const t = form.querySelector('input[name=type]:checked').value;
            form.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t; });
            $('button[type=submit]', form).textContent = { report: 'Reporter', refuse: 'Classer en refus', valide: 'Valider le devis' }[t];
          };
          form.querySelectorAll('input[name=type]').forEach((r) => { r.onchange = maj; });
          maj();
        },
        valider: (v, form) => {
          if (v.type === 'report' && !v.date) throw new Error('Choisissez la date de la prochaine relance.');
          let tranches = [];
          if (v.type === 'valide' && form.querySelector('[name=parTranches]').checked) {
            tranches = lireTranches(form);
            if (tranches.length < 2) throw new Error('Indiquez au moins 2 tranches, ou décochez la case.');
          }
          delete v.parTranches;
          const msg = { report: 'Relance reportée au ' + fr(v.date), refuse: 'Devis classé en refus', valide: tranches.length ? 'Devis validé : ' + tranches.length + ' tranches créées' : 'Devis validé, commande créée' }[v.type];
          return agir('reponseClient', Object.assign({ id }, v, { tranches }), msg);
        }
      });
    },
    commande(id) {
      const d = parId(id);
      fenetre({
        titre: 'Commande de matériel passée', sousTitre: esc(nomClient(d)) + (d.numCommande ? ' · commande ' + esc(d.numCommande) : ''),
        corps: champ('Nom du chantier *', input('chantier', d.chantier || nomClient(d), 'text', d.chantier ? 'readonly' : ''), d.chantier ? 'Déjà défini pour ce dossier (modifiable depuis la fiche).' : '') +
          champ('Fournisseur *', input('fournisseur', '')) +
          '<div class="row2">' + champ('Commandé le', input('dateCommande', today(), 'date')) + champ('Livraison prévue le *', input('dateLivraison', '', 'date')) + '</div>' +
          champ('Commentaire', '<textarea name="commentaire" rows="2"></textarea>'),
        valider: (v) => {
          if (!v.chantier || !v.fournisseur || !v.dateLivraison) throw new Error('Chantier, fournisseur et date de livraison sont obligatoires.');
          return agir('ajouterCommande', Object.assign({ dossierId: id }, v), 'Commande enregistrée');
        }
      });
    },
    modifCommande(id) {
      const c = S.data.commandes.find((x) => x.id === id);
      fenetre({
        titre: 'Modifier la commande',
        corps: champ('Fournisseur', input('fournisseur', c.fournisseur)) +
          '<div class="row2">' + champ('Commandé le', input('dateCommande', c.dateCommande, 'date')) + champ('Livraison prévue le', input('dateLivraison', c.dateLivraison, 'date')) + '</div>' +
          champ('Commentaire', '<textarea name="commentaire" rows="2">' + esc(c.commentaire) + '</textarea>'),
        valider: async (v) => { await agir('modifierCommande', Object.assign({ id }, v), 'Commande modifiée'); }
      });
    },
    /** Avant de planifier : alerte si des étapes précédentes ne sont pas validées */
    planifier(id) {
      const d = parId(id);
      const manque = interventionsDe(id).length || d.dateDebut ? [] : etapesManquantes(d);
      if (!manque.length) { FORMS.planning(id); return; }
      fenetre({
        titre: 'Des étapes ne sont pas validées', sousTitre: esc(nomClient(d)),
        corps: '<ul class="manques">' + manque.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>',
        bouton: 'Planifier quand même', annuler: 'Ne pas planifier',
        valider: () => { setTimeout(() => FORMS.planning(id), 60); }
      });
    },
    planning(id) {
      const d = parId(id);
      const techs = S.data.users.filter((u) => u.actif !== 'non');
      const choisis = (d.techniciens || '').split(',');
      let its = interventionsDe(id).map((x) => ({ id: x.id, date: x.date, creneau: x.creneau, dateFin: x.dateFin || x.date, creneauFin: x.creneauFin || x.creneau, travaux: x.travaux }));
      // ancien planning (dates de début et de fin) : une seule période
      if (!its.length && d.dateDebut) its.push({ date: d.dateDebut, creneau: 'journee', dateFin: d.dateFin || d.dateDebut, creneauFin: 'journee', travaux: '' });
      if (!its.length) its = [{ date: '', creneau: 'journee', dateFin: '', creneauFin: 'journee', travaux: '' }];
      const choixCreneau = (name, val) => '<select name="' + name + '" aria-label="Créneau">' + Object.keys(LIB_CRENEAU).map((k) =>
        '<option value="' + k + '"' + (val === k ? ' selected' : '') + '>' + LIB_CRENEAU[k] + '</option>').join('') + '</select>';
      const ligneIt = (x) => '<div class="interv-ligne" data-it="' + esc(x.id || '') + '">' +
        '<div class="interv-haut"><span class="interv-lib">Du</span>' + input('it_date', x.date, 'date', 'aria-label="Date de début"') + choixCreneau('it_creneau', x.creneau) +
        '<button type="button" class="btn ghost danger" data-retirer-it aria-label="Retirer cette période">✕</button></div>' +
        '<div class="interv-haut"><span class="interv-lib">Au</span>' + input('it_fin', x.dateFin && x.dateFin !== x.date ? x.dateFin : '', 'date', 'aria-label="Date de fin"') +
        '<span data-fin-creneau' + (x.dateFin && x.dateFin !== x.date ? '' : ' hidden') + '>' + choixCreneau('it_creneau_fin', x.creneauFin || 'journee') + '</span><span></span></div>' +
        '<div class="small muted interv-aide" data-aide></div>' +
        '<textarea name="it_travaux" rows="2" placeholder="Travaux à faire sur cette période…">' + esc(x.travaux || '') + '</textarea></div>';
      const majLigne = (el) => {
        const deb = el.querySelector('[name=it_date]').value;
        const fin = el.querySelector('[name=it_fin]').value;
        const plusieurs = deb && fin && fin > deb;
        el.querySelector('[data-fin-creneau]').hidden = !plusieurs;
        const aide = el.querySelector('[data-aide]');
        if (fin && deb && fin < deb) aide.textContent = 'La date de fin est avant la date de début.';
        else if (plusieurs) {
          const j = joursPeriode({ date: deb, dateFin: fin, creneau: 'journee', creneauFin: 'journee' }).length;
          aide.textContent = j + ' jours, un rendez-vous par jour.' + (j > 2 ? ' Les jours entre le premier et le dernier sont des journées entières.' : '');
        } else aide.textContent = 'Laissez « Au » vide pour une seule journée.';
      };
      const r = S.data.reglages;
      fenetre({
        titre: d.dateDebut ? 'Modifier le planning' : 'Planifier le chantier', sousTitre: esc(nomClient(d)),
        corps: champ('Nom du chantier', input('chantier', d.chantier || nomClient(d))) +
          '<div class="field"><span>Périodes d\'intervention *</span><div data-its>' + its.map(ligneIt).join('') + '</div>' +
          '<button type="button" class="btn" data-ajout-it>+ Ajouter une période</button>' +
          '<small>Journée : ' + esc(r.matinDebut || '08:00') + '–' + esc(r.apremFin || '17:30') + ' · Matin : ' + esc(r.matinDebut || '08:00') + '–' + esc(r.matinFin || '12:00') +
          ' · Après-midi : ' + esc(r.apremDebut || '13:30') + '–' + esc(r.apremFin || '17:30') + '. Un rendez-vous par jour dans l\'agenda, avec les travaux dans les notes.</small></div>' +
          '<div class="field"><span>Technicien(s)</span><div class="stack">' + techs.map((u) =>
            '<label class="check"><input type="checkbox" name="tech_' + esc(u.email) + '"' + (choisis.indexOf(u.email) >= 0 ? ' checked' : '') + '> ' + esc(u.nom || u.email) +
            (u.role === 'admin' ? ' <span class="muted small">(administration)</span>' : '') + '</label>').join('') + '</div></div>',
        apres: (form) => {
          const zone = form.querySelector('[data-its]');
          zone.querySelectorAll('.interv-ligne').forEach(majLigne);
          zone.oninput = (ev) => { const l = ev.target.closest('.interv-ligne'); if (l) majLigne(l); };
          form.querySelector('[data-ajout-it]').onclick = () => {
            const lignes = zone.querySelectorAll('.interv-ligne');
            const der = lignes.length ? (lignes[lignes.length - 1].querySelector('[name=it_fin]').value || lignes[lignes.length - 1].querySelector('[name=it_date]').value) : '';
            zone.insertAdjacentHTML('beforeend', ligneIt({ date: der ? addDays(der, 1) : '', creneau: 'journee', dateFin: '', creneauFin: 'journee', travaux: '' }));
            majLigne(zone.lastElementChild);
          };
          zone.onclick = (ev) => {
            const b = ev.target.closest('[data-retirer-it]');
            if (b) b.closest('.interv-ligne').remove();
          };
        },
        valider: (v, form) => {
          const lignes = Array.from(form.querySelectorAll('.interv-ligne')).map((el) => ({
            id: el.dataset.it || '',
            date: el.querySelector('[name=it_date]').value,
            creneau: el.querySelector('[name=it_creneau]').value,
            dateFin: el.querySelector('[name=it_fin]').value || el.querySelector('[name=it_date]').value,
            creneauFin: el.querySelector('[name=it_creneau_fin]').value,
            travaux: el.querySelector('[name=it_travaux]').value.trim()
          }));
          if (!lignes.length) throw new Error('Ajoutez au moins une période d\'intervention.');
          if (lignes.some((x) => !x.date)) throw new Error('Indiquez la date de début de chaque période (ou retirez la ligne vide).');
          if (lignes.some((x) => x.dateFin < x.date)) throw new Error('Une période se termine avant de commencer.');
          lignes.forEach((x) => { if (x.dateFin === x.date) x.creneauFin = x.creneau; });
          const t = Object.keys(v).filter((k) => k.indexOf('tech_') === 0).map((k) => k.slice(5));
          return agir('planifier', { id, chantier: v.chantier, interventions: lignes, techniciens: t.join(',') }, 'Chantier planifié et inscrit dans l\'agenda');
        }
      });
    },
    modifier(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'Modifier le dossier', sousTitre: esc(nomClient(d)),
        corps: champ('Nom du client', input('client', d.client)) + champ('Lieu', input('lieu', d.lieu)) +
          '<div class="row2">' + champ('Numéro de devis', input('numDevis', d.numDevis)) + champ('N° de commande (Hercule Pro)', input('numCommande', d.numCommande)) + '</div>' +
          champ('Commentaire sur le devis', '<textarea name="commentaireDevis" rows="2">' + esc(d.commentaireDevis) + '</textarea>') +
          '<div class="row2">' + champ('Délai de relance de ce devis (jours)', input('delaiRelance', d.delaiRelance, 'number', 'min="1" placeholder="' + delai('relance_client') + ' par défaut"'), 'Vide = délai général') +
          champ('Prochaine relance', input('prochaineRelance', d.prochaineRelance, 'date')) + '</div>' +
          champ('Nom du chantier', input('chantier', d.chantier)) +
          (d.dateValidation ? champTemps(d.tempsValeur, d.tempsUnite) : ''),
        valider: async (v) => {
          await agir('modifierDossier', { id, champs: v }, 'Dossier modifié');
        }
      });
    },
    factInter(id) {
      const d = S.dossier ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'Facture intermédiaire', sousTitre: esc(nomChantier(d)),
        corps: champ('Pourcentage à facturer *', input('pct', d.avancement && Number(d.avancement) < 100 ? d.avancement : '', 'number', 'min="1" max="99" inputmode="numeric"'), 'Par exemple 30 pour 30 %.') +
          champ('Commentaire', '<textarea name="commentaire" rows="3" placeholder="Ce qui justifie cette facture…"></textarea>') +
          '<p class="muted small">Un mail part tout de suite à l\'administration.</p>',
        bouton: 'Envoyer la demande',
        valider: async (v) => {
          const p = Number(v.pct);
          if (!(p > 0 && p < 100)) throw new Error('Indiquez un pourcentage entre 1 et 99.');
          await agir('demandeFactureInter', { id, pct: p, commentaire: v.commentaire }, 'Demande envoyée');
        }
      });
    },
    termine(id) {
      const d = S.dossier ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'Chantier terminé ?', sousTitre: esc(nomChantier(d)),
        corps: '<p>L\'avancement passera à 100 % et un mail préviendra qu\'il faut facturer.</p>' +
          champ('Commentaire de fin (facultatif)', '<textarea name="commentaire" rows="3"></textarea>') +
          '<h3 style="font-size:15px;margin:18px 0 10px;color:var(--navy)">PV de réception (facultatif)</h3>' + champsPV(true),
        bouton: 'Oui, chantier terminé', classe: 'green',
        apres: brancherPV,
        valider: async (v, form) => {
          const pv = lirePV(v, form, true);
          await envoyerFichiersPV(d.id, pv);
          await agir('chantierTermine', { id, commentaire: v.commentaire, pvStatut: pv.statut, reserves: pv.reserves },
            pv.statut === 'avec_reserves' ? 'Chantier terminé, réserves signalées par mail' : 'Chantier terminé, facturation prévenue');
        }
      });
    },
    pv(id) {
      const d = S.dossier && S.dossier.dossier.id === id ? S.dossier.dossier : parId(id);
      fenetre({
        titre: 'PV de réception', sousTitre: esc(nomChantier(d)) + ' · vous pouvez ajouter des documents à ceux déjà joints',
        corps: champsPV(false, d),
        bouton: 'Enregistrer le PV',
        apres: brancherPV,
        valider: async (v, form) => {
          const pv = lirePV(v, form, false);
          await envoyerFichiersPV(d.id, pv);
          await agir('enregistrerPV', { id, pvStatut: pv.statut, reserves: pv.reserves },
            pv.statut === 'avec_reserves' ? 'PV enregistré, réserves signalées par mail' : 'PV enregistré');
        }
      });
    },
    demandeConge(direct) {
      const admin = estAdmin();
      const motifs = motifsAbsence();
      const cren = (name) => '<select name="' + name + '" aria-label="Créneau"><option value="journee">Journée</option><option value="matin">Matin</option><option value="apres_midi">Après-midi</option></select>';
      fenetre({
        titre: direct ? 'Saisir une absence validée' : 'Demande d\'absence',
        sousTitre: direct ? 'Elle est validée tout de suite (par exemple le calendrier école d\'un apprenti).' : esc(S.data.reglages.phraseConges || ''),
        corps: (direct ? champ('Technicien *', '<select name="email">' + techniciens().map((u) => '<option value="' + esc(u.email) + '">' + esc(u.nom || u.email) + '</option>').join('') + '</select>') : '') +
          champ('Motif *', '<select name="motif">' + motifs.map((m) => '<option>' + esc(m) + '</option>').join('') + '</select>') +
          '<div class="row2">' + champ('Du *', input('dateDebut', '', 'date')) + champ('Créneau', cren('creneauDebut')) + '</div>' +
          '<div class="row2">' + champ('Au', input('dateFin', '', 'date'), 'Vide = un seul jour.') + champ('Créneau', cren('creneauFin')) + '</div>' +
          champ('Commentaire', '<textarea name="commentaire" rows="2"></textarea>'),
        bouton: direct ? 'Enregistrer' : 'Envoyer la demande',
        valider: async (v) => {
          if (!v.dateDebut) throw new Error('Indiquez la date de début.');
          if (v.dateFin && v.dateFin < v.dateDebut) throw new Error('La date de fin est avant la date de début.');
          await agir('demanderConge', Object.assign({}, v, { dateFin: v.dateFin || v.dateDebut, valider: !!(direct && admin) }),
            direct ? 'Absence enregistrée' : 'Demande envoyée');
        }
      });
    },
    deciderConge(id, decision) {
      const c = (S.data.conges || []).find((x) => x.id === id);
      fenetre({
        titre: decision === 'accepte' ? 'Accepter la demande' : 'Refuser la demande',
        sousTitre: esc(nomUser(c.email)) + ' · ' + esc(c.motif) + ' ' + periodeConge(c),
        corps: champ('Message pour ' + esc(prenom(c.email)) + ' (facultatif)', '<textarea name="reponse" rows="3"></textarea>', 'Il part par mail avec la réponse.'),
        bouton: decision === 'accepte' ? 'Accepter' : 'Refuser', classe: decision === 'accepte' ? 'green' : 'danger',
        valider: (v) => agir('deciderConge', { id, decision, reponse: v.reponse }, decision === 'accepte' ? 'Absence acceptée' : 'Absence refusée')
      });
    },
    confirmer(titre, texte, bouton, fn, classe) {
      fenetre({ titre, corps: '<p>' + texte + '</p>', bouton, classe: classe || 'primary', valider: fn });
    },
    /** Confirmation avec motif obligatoire, gardé dans l'historique */
    avecMotif(titre, texte, bouton, fn, classe) {
      fenetre({
        titre, corps: '<p>' + texte + '</p>' + champ('Motif *', '<textarea name="motif" rows="2" placeholder="Pourquoi ce changement ?"></textarea>', 'Il sera noté dans l\'historique du dossier.'),
        bouton, classe: classe || 'primary',
        valider: (v) => { if (!v.motif) throw new Error('Indiquez le motif.'); return fn(v.motif); }
      });
    },
    retour(id) {
      const d = parId(id);
      const cible = etapePrec(d);
      const notes = {
        devis_envoye: 'La relance client repartira d\'aujourd\'hui.',
        commande: 'Le rappel « commander le matériel » repartira d\'aujourd\'hui. Les dates de chantier seront effacées si le chantier était planifié.',
        materiel: 'Les dates de chantier seront effacées.',
        planifie: 'L\'avancement repassera à 0 %.',
        en_cours: 'La facture finale pas encore faite sera retirée.',
        termine: 'La facture finale redevient « à faire » et le rappel « À facturer » repartira d\'aujourd\'hui.',
        devis_a_faire: 'Le rappel « Devis à faire » repartira d\'aujourd\'hui.'
      };
      FORMS.avecMotif('Revenir à l\'étape précédente',
        '<strong>' + esc(nomClient(d)) + '</strong> passe de « ' + esc(ETAPES()[d.etape]) + ' » à « ' + esc(ETAPES()[cible]) + ' ». ' + (notes[cible] || ''),
        'Revenir en arrière', (motif) => agir('etapePrecedente', { id, motif }, 'Dossier revenu à « ' + ETAPES()[cible] + ' »'));
    },
    nouveau() {
      fenetre({
        titre: 'Nouveau dossier', sousTitre: 'Pour un client qui n\'a pas de rendez-vous dans l\'agenda.',
        corps: champ('Nom du client *', input('client', '')) +
          '<div class="row2">' + champ('Date du contact', input('dateRdv', today(), 'date')) + champ('Lieu', input('lieu', '')) + '</div>' +
          champ('Notes', '<textarea name="notes" rows="3" placeholder="Ce que veut le client…"></textarea>') +
          champ('Numéro de devis', input('numDevis', ''), 'Seulement si le devis est déjà envoyé. Le dossier passera alors directement en « Devis envoyé ».'),
        bouton: 'Créer le dossier',
        valider: async (v) => {
          if (!v.client) throw new Error('Le nom du client est obligatoire.');
          const r = await agir('creerDossier', v, 'Dossier créé');
          if (r && r.resultat) location.hash = '#/dossier/' + r.resultat;
        }
      });
    },
    reception(id) {
      const c = S.data.commandes.find((x) => x.id === id);
      const d = parId(c.dossierId);
      fenetre({
        titre: 'Réception du matériel', sousTitre: esc(nomChantier(d)) + ' · ' + esc(c.fournisseur) + ' · attendu le ' + fr(c.dateLivraison),
        corps: '<div class="choices" role="radiogroup" aria-label="État de la livraison">' +
          '<label><input type="radio" name="statut" value="conforme"><span>Conforme</span></label>' +
          '<label><input type="radio" name="statut" value="non_conforme"><span>Non conforme</span></label>' +
          '<label><input type="radio" name="statut" value="partielle"><span>Partielle</span></label></div>' +
          '<div data-pane="partielle" hidden>' + champ('Le reste arrive le *', input('nouvelleDate', '', 'date')) + '</div>' +
          '<div data-pane="non_conforme" hidden><p class="help">La commande reste ouverte, en attente de traitement, et un mail prévient l\'administration.</p></div>' +
          '<div class="row2">' + champ('Reçu le', input('dateReception', today(), 'date')) + champ('Réceptionné par', input('receptionPar', S.data.user.nom || '')) + '</div>' +
          champ('N° du bon de livraison', input('numBL', '')) +
          champ('Commentaire', '<textarea name="commentaire" rows="3" placeholder="Manquant, abîmé, erreur de référence…"></textarea>') +
          champ('Photo (bon de livraison ou matériel)', '<input type="file" name="photo" accept="image/*,application/pdf">'),
        bouton: 'Enregistrer la réception',
        apres: (form) => {
          form.querySelectorAll('input[name=statut]').forEach((r) => {
            r.onchange = () => {
              const t = form.querySelector('input[name=statut]:checked').value;
              form.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t; });
            };
          });
        },
        valider: async (v) => {
          if (!v.statut) throw new Error('Indiquez si la livraison est conforme, non conforme ou partielle.');
          if (v.statut === 'partielle' && !v.nouvelleDate) throw new Error('Indiquez quand arrive le reste.');
          const photo = v.photo && v.photo.size ? v.photo : null;
          await agir('receptionCommande', {
            id, statut: v.statut, nouvelleDate: v.nouvelleDate, dateReception: v.dateReception,
            receptionPar: v.receptionPar, numBL: v.numBL, commentaire: v.commentaire
          }, { conforme: 'Réception conforme enregistrée', non_conforme: 'Non conformité enregistrée, mail envoyé', partielle: 'Livraison partielle enregistrée' }[v.statut]);
          if (photo) await televerser(photo, 'reception', c.dossierId, c.id);
        }
      });
    },
    arc(id) {
      const c = S.data.commandes.find((x) => x.id === id);
      const d = parId(c.dossierId);
      fenetre({
        titre: 'Contrôle de l\'ARC', sousTitre: esc(nomChantier(d)) + ' · ' + esc(c.fournisseur) + ' · commandé le ' + fr(c.dateCommande),
        corps: '<div class="choices" role="radiogroup" aria-label="Résultat du contrôle">' +
          '<label><input type="radio" name="statut" value="oui"><span>Conforme</span></label>' +
          '<label><input type="radio" name="statut" value="nc"><span>Non conforme</span></label></div>' +
          '<div data-pane="nc" hidden>' +
          champ('Motif *', '<textarea name="motif" rows="3" placeholder="Mauvaise cote, mauvais coloris, délai trop long…">' + esc(c.arcControle === 'nc' ? c.arcMotif : '') + '</textarea>') +
          champ('Correction demandée au fournisseur le *', input('dateDemande', c.arcDemande || today(), 'date')) +
          '<p class="help">Un mail prévient tout de suite, puis une relance part tant que l\'ARC corrigé n\'est pas déposé dans l\'appli.</p></div>',
        bouton: 'Enregistrer',
        apres: (form) => {
          form.querySelectorAll('input[name=statut]').forEach((r) => {
            r.onchange = () => {
              const t = form.querySelector('input[name=statut]:checked').value;
              form.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t; });
            };
          });
        },
        valider: async (v) => {
          if (!v.statut) throw new Error('Indiquez si l\'ARC est conforme ou non conforme.');
          if (v.statut === 'oui') return agir('modifierCommande', { id, arcControle: 'oui' }, 'ARC conforme');
          if (!String(v.motif || '').trim()) throw new Error('Le motif est obligatoire.');
          if (!v.dateDemande) throw new Error('Indiquez la date de demande de correction.');
          return agir('arcNonConforme', { id, motif: v.motif, dateDemande: v.dateDemande }, 'ARC non conforme enregistré, mail envoyé');
        }
      });
    },
    modifFacture(id) {
      const f = S.data.factures.find((x) => x.id === id);
      fenetre({
        titre: 'Modifier la facture intermédiaire',
        corps: champ('Pourcentage', input('pourcentage', f.pourcentage, 'number', 'min="1" max="99" inputmode="numeric"')) +
          champ('Commentaire', '<textarea name="commentaire" rows="3">' + esc(f.commentaire) + '</textarea>'),
        valider: (v) => agir('modifierFacture', { id, pourcentage: v.pourcentage, commentaire: v.commentaire }, 'Facture modifiée')
      });
    },
    modifCom(id) {
      const c = (S.dossier.commentaires || []).find((x) => x.id === id);
      fenetre({
        titre: 'Modifier le commentaire',
        corps: champ('Commentaire', '<textarea name="texte" rows="5">' + esc(c.texte) + '</textarea>'),
        valider: (v) => agir('modifierCommentaire', { id, texte: v.texte }, 'Commentaire modifié')
      });
    }
  };

  /* ================================================================
   * FICHIERS (PDF, PHOTOS)
   * ================================================================ */
  function lireBase64(file) {
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1]);
      r.onerror = ko;
      r.readAsDataURL(file);
    });
  }
  function reduirePhoto(file, max) {
    return new Promise((ok) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
      };
      img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
      img.src = url;
    });
  }
  /** Envoie un fichier (PDF ou photo) au programme Google */
  async function televerser(file, type, dossierId, commandeId, nomChoisi, extra) {
    if (file.size > 20 * 1024 * 1024) throw new Error('Fichier trop lourd (20 Mo maximum).');
    let b64, mime = file.type, nom = file.name;
    const ext = (file.name.match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
    if (file.type.indexOf('image/') === 0) {
      b64 = await reduirePhoto(file, 1600);
      mime = 'image/jpeg';
      if (!b64) mime = file.type;
      nom = ({ arc: 'ARC ', reception: 'Réception ', pv: 'PV ', reserve: 'Réserve ', devis: 'Devis ' }[type] || 'Photo ') + new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', 'h') + '.jpg';
    }
    if (!b64) b64 = await lireBase64(file);
    let nomFichier = nom;
    if (nomChoisi) {
      nom = nomChoisi;
      nomFichier = nomChoisi + (mime === 'image/jpeg' && file.type !== 'image/jpeg' ? '.jpg' : ext);
    }
    toast('Envoi en cours…');
    await agir('envoyerFichier', Object.assign({ dossierId, commandeId: commandeId || '', type, base64: b64, mime, nom, nomFichier }, extra || {}),
      { arc: 'PDF de l\'ARC enregistré', reception: 'Photo de réception enregistrée', pv: 'Document du PV enregistré', reserve: 'Photo de réserve enregistrée', devis: 'Document du devis enregistré', divers: 'Document enregistré' }[type] || 'Photo enregistrée');
  }

  async function envoyerFichier(inp) {
    const file = inp.files && inp.files[0];
    if (!file) return;
    try {
      await televerser(file, inp.dataset.upload, inp.dataset.dossier, inp.dataset.cmd);
      await afficher();
    } catch (e) {
      toast(e.message, true);
    } finally {
      inp.value = '';
    }
  }

  /* ================================================================
   * ACTIONS DES BOUTONS
   * ================================================================ */
  async function essayer(fn) {
    try { await fn(); } catch (e) { toast(e.message, true); }
  }

  const ACTIONS = {
    logout: () => deconnecter(),
    demandeConge: (el) => FORMS.demandeConge(!!el.dataset.direct),
    deciderConge: (el) => FORMS.deciderConge(el.dataset.id, el.dataset.v),
    annulerConge: (el) => FORMS.confirmer('Retirer cette absence ?', 'Elle sera supprimée' + (estAdmin() ? ' (et retirée de l\'agenda si elle y était).' : '.'), 'Retirer',
      () => agir('annulerConge', { id: el.dataset.id }, 'Absence retirée'), 'danger'),
    installer: async () => {
      if (!invitationInstall) return;
      invitationInstall.prompt();
      try { await invitationInstall.userChoice; } catch (e) { /* ignore */ }
      invitationInstall = null;
      afficher();
    },
    notifOn: (el) => essayer(async () => { el.disabled = true; try { await activerNotifications(); } finally { el.disabled = false; } await afficher(); }),
    notifOff: () => essayer(async () => { await desactiverNotifications(); await afficher(); }),
    notifTest: () => essayer(async () => { await api('notifTest'); toast('Notification envoyée : elle doit arriver dans quelques secondes.'); }),
    refresh: () => essayer(() => rafraichir('Données à jour')),
    scan: () => essayer(async () => {
      const avant = S.data.dossiers.length;
      await agir('scannerAgenda');
      const n = S.data.dossiers.length - avant;
      toast(n ? n + ' nouveau' + (n > 1 ? 'x' : '') + ' rendez-vous repéré' + (n > 1 ? 's' : '') : 'Aucun nouveau rendez-vous');
      await afficher();
    }),
    devisFait: (el) => FORMS.devisFait(el.dataset.id),
    savNouveau: (el) => formSav(el && el.dataset ? (el.dataset.id || '') : ''),
    savFact: (el) => essayer(async () => { await agir('savModifier', { id: el.dataset.id, facturation: el.dataset.v }, el.dataset.v === 'facture' ? 'Marqué facturé' : 'Marqué à facturer'); await afficher(); }),
    savFiltre: (el) => { S.savFiltre = el.dataset.f; afficher(); },
    savStatut: (el) => essayer(async () => { await agir('savModifier', { id: el.dataset.id, statut: el.dataset.statut }, 'Statut mis à jour'); await afficher(); }),
    savLienUnique: () => essayer(async () => { const r = await api('savLien', {}); await copierLien(r.url, 'Lien unique copié : envoyez-le au client'); }),
    savLienDossier: (el) => essayer(async () => { const r = await api('savLien', { dossierId: el.dataset.id }); await copierLien(r.url, 'Lien copié : le client signale son SAV sur ce chantier'); }),
    savSuppr: (el) => FORMS.confirmer('Supprimer cette demande ?', 'La demande, ses heures, son matériel et ses photos seront effacés.', 'Supprimer',
      () => agir('savSupprimer', { id: el.dataset.id }, 'SAV supprimé').then(() => { location.hash = '#/sav'; }), 'danger'),
    savLigneSuppr: (el) => essayer(async () => { await agir('savLigneSupprimer', { id: el.dataset.id }, 'Ligne retirée'); await afficher(); }),
    savHeures: (el) => {
      const id = el.dataset.id;
      fenetre({
        titre: 'Heures passées en SAV',
        corps: champ('Date', input('date', today(), 'date')) + champ('Heures *', input('heures', '', 'number', 'min="0.25" max="24" step="0.25" inputmode="decimal" placeholder="Ex. : 1,5"')) +
          champ('Ce qui a été fait (facultatif)', input('libelle', '', 'text', 'placeholder="Ex. : réglage de la porte"')),
        valider: async (v) => { await agir('savLigne', { savId: id, genre: 'temps', date: v.date, heures: v.heures, libelle: v.libelle }, 'Heures enregistrées'); }
      });
    },
    savMateriel: (el) => {
      const id = el.dataset.id;
      fenetre({
        titre: 'Matériel utilisé en SAV',
        corps: champ('Matériel *', input('libelle', '', 'text', 'placeholder="Ex. : charnière, vis, joint"')) + champ('Quantité', input('quantite', '1')) +
          (estAdmin() ? champ('Montant en € (facultatif)', input('montant', '', 'number', 'min="0" step="0.01" inputmode="decimal"')) : ''),
        valider: async (v) => { await agir('savLigne', { savId: id, genre: 'materiel', libelle: v.libelle, quantite: v.quantite, montant: v.montant }, 'Matériel enregistré'); }
      });
    },
    savModifier: (el) => {
      const s = (S.data.sav || []).find((x) => x.id === el.dataset.id);
      const techs = (S.data.users || []).filter((u) => u.actif !== 'non');
      const o = (v, cur, lib) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + lib + '</option>';
      fenetre({
        titre: 'Modifier le SAV', sousTitre: esc(savTitre(s)),
        corps: champ('Statut', '<select name="statut">' + Object.keys(SAV_STATUT).map((k) => o(k, s.statut, SAV_STATUT[k])).join('') + '</select>') +
          champ('Urgence', '<select name="urgence">' + Object.keys(SAV_URGENCE).map((k) => o(k, s.urgence, SAV_URGENCE[k])).join('') + '</select>') +
          champ('Garantie', '<select name="garantie">' + o('', s.garantie, 'À voir') + o('oui', s.garantie, 'Sous garantie') + o('non', s.garantie, 'Facturable') + '</select>') +
          champ('Responsable', '<select name="responsable">' + o('', s.responsable, '—') + techs.map((u) => o(u.email, s.responsable, esc(u.nom || u.email))).join('') + '</select>') +
          champ('Intervention prévue le', input('datePrevue', s.datePrevue || '', 'date')) +
          champ('Facturation', '<select name="facturation">' + o('', s.facturation || '', 'Rien à facturer') + o('a_facturer', s.facturation, 'À facturer') + o('facture', s.facturation, 'Facturé') + '</select>') +
          champ('Note', '<textarea name="noteFin" rows="3">' + esc(s.noteFin || '') + '</textarea>') +
          champ('Description', '<textarea name="description" rows="4">' + esc(s.description || '') + '</textarea>'),
        valider: async (v) => { await agir('savModifier', Object.assign({ id: s.id }, v), 'SAV mis à jour'); }
      });
    },    ignorer: (el) => FORMS.confirmer('Ignorer ce rendez-vous ?', 'Il ne sera plus proposé dans les devis à faire. Vous le retrouverez dans les archives.', 'Ignorer',
      () => agir('ignorer', { id: el.dataset.id }, 'Rendez-vous ignoré')),
    reponse: (el) => FORMS.reponse(el.dataset.id),
    tranches: (el) => FORMS.tranches(el.dataset.id),
    retirerTranche: (el) => FORMS.retirerTranche(el.dataset.id),
    theme: (el) => { if (self.KALISUD_THEME) self.KALISUD_THEME.changer(el.dataset.t); dessinerMenu('#/' + (location.hash.replace(/^#\/?/, '').split('/')[0] || '')); },
    dvPeriode: (el) => { S.dvPeriode = el.dataset.p; afficher(); },
    reviser: (el) => FORMS.confirmer('Devis à réviser ?', 'Le devis revient dans « Devis à faire » demain, et le compteur de relances repart à zéro.', 'À réviser',
      () => agir('reviserDevis', { id: el.dataset.id }, 'Devis remis à faire')),
    commande: (el) => FORMS.commande(el.dataset.id),
    modifCommande: (el) => FORMS.modifCommande(el.dataset.id),
    arc: (el) => essayer(async () => { await agir('modifierCommande', { id: el.dataset.id, arcControle: el.dataset.v }, 'ARC conforme'); await afficher(); }),
    ctrlArc: (el) => FORMS.arc(el.dataset.id),
    arcRecontroler: (el) => essayer(async () => { await agir('modifierCommande', { id: el.dataset.id, arcControle: 'non' }, 'ARC à recontrôler'); await afficher(); }),
    planifier: (el) => FORMS.planifier(el.dataset.id),
    modifier: (el) => FORMS.modifier(el.dataset.id),
    factureFaite: (el) => FORMS.confirmer('Facture faite ?', 'Confirmez que la facture a bien été faite.', 'Oui, facture faite',
      async () => {
        await agir('factureFaite', { factureId: el.dataset.id }, 'Facture enregistrée');
      }, 'green'),
    iaCle: () => {
      const i = iaInfo();
      const fs = i.fournisseurs || [];
      const cur = i.fournisseur || 'claude';
      fenetre({
        titre: 'Assistant IA', sousTitre: 'Choisissez l\'IA et collez sa clé',
        corps: '<div class="field"><span>Quelle IA ?</span><div class="choices">' + fs.map((f) => '<label><input type="radio" name="fournisseur" value="' + f.cle + '"' + (f.cle === cur ? ' checked' : '') + '><span>' + esc(f.nom) + '</span></label>').join('') + '</div></div>' +
          champ('Clé API', '<input type="password" name="cle" autocomplete="off" spellcheck="false" placeholder="' + (i.actif ? 'Laisser vide pour garder la clé actuelle' : 'Collez la clé ici') + '">',
            'Elle se crée sur la console de l\'IA (' + fs.map((f) => esc(f.console)).join(', ') + '). Elle reste dans le programme Google et n\'est jamais réaffichée.') +
          '<details style="margin-bottom:12px"><summary class="small">Réglage avancé : modèle</summary>' +
          champ('Modèle', input('modele', i.actif ? i.modele : '', 'text', 'placeholder="Vide = modèle conseillé"'), 'Modèles conseillés : ' + fs.map((f) => esc(f.nom.split(' (')[0]) + ' → ' + esc(f.modele)).join(' · ') + '.') + '</details>' +
          (i.actif ? '<p class="muted small"><button type="button" class="link danger" data-act="iaCleRetirer">Retirer la clé (l\'assistant s\'arrête)</button></p>' : ''),
        bouton: 'Vérifier et enregistrer',
        valider: async (v) => {
          if (!v.fournisseur) throw new Error('Choisissez une IA.');
          const modele = v.fournisseur === i.fournisseur ? v.modele : (v.modele && v.modele !== i.modele ? v.modele : '');
          await agir('iaCle', { fournisseur: v.fournisseur, cle: v.cle, modele }, 'C\'est bon : l\'assistant est prêt');
        }
      });
    },
    iaCleRetirer: () => FORMS.confirmer('Retirer la clé ?', 'L\'assistant ne répondra plus tant qu\'une clé n\'est pas remise.', 'Retirer',
      () => agir('iaCle', { retirer: true }, 'Clé retirée'), 'danger'),
    iaEnvoyer: () => { const c = $('#chat-texte'); iaEnvoyer(c ? c.value : ''); },
    iaParler: () => iaMicro(),
    iaIdee: (el) => iaEnvoyer(el.dataset.t),
    iaNouveau: () => { S.assistant = null; try { speechSynthesis.cancel(); } catch (e) { /* rien */ } afficher(); },
    iaCopier: (el) => { const m = assistantEtat().msgs[Number(el.dataset.m)]; if (m) copierLien(m.content, 'Texte copié'); },
    iaRefuser: (el) => { const p = assistantEtat().msgs[Number(el.dataset.m)].props[Number(el.dataset.p)]; p.etat = 'non'; majChat(); },
    iaValider: (el) => essayer(async () => {
      const p = assistantEtat().msgs[Number(el.dataset.m)].props[Number(el.dataset.p)];
      if (p.etat !== 'attente') return;
      p.etat = 'ok';
      majChat();
      try { await agir('iaAppliquer', { type: p.type, args: p.args }, 'Fait'); dessinerMenu('#/assistant'); }
      catch (e) { p.etat = 'attente'; majChat(); throw e; }
    }),
    mcpCreer: () => fenetre({
      titre: 'Créer un lien', sousTitre: 'Pour Claude, ChatGPT ou Gemini',
      corps: champ('Pour quelle IA ?', '<select name="nom"><option>Claude</option><option>ChatGPT</option><option>Gemini</option></select>'),
      bouton: 'Créer le lien',
      valider: async (v) => {
        const r = await api('mcpCreer', { nom: v.nom });
        setTimeout(() => fenetre({
          titre: 'Votre lien pour ' + esc(v.nom),
          corps: '<p>Copiez ce lien et collez-le dans ' + esc(v.nom) + '. Il ne sera plus affiché ensuite.</p><textarea readonly rows="3" style="width:100%" onclick="this.select()">' + esc(r.url) + '</textarea>',
          bouton: 'Copier le lien', valider: async () => { await copierLien(r.url, 'Lien copié'); }
        }), 50);
      }
    }),
    mcpRetirer: (el) => FORMS.confirmer('Retirer ce lien ?', 'L\'IA branchée avec ce lien n\'aura plus accès à l\'appli.', 'Retirer',
      () => api('mcpRetirer', { id: el.dataset.id }).then(() => { toast('Lien retiré'); }), 'danger'),
    pctHeures: (el) => essayer(async () => {
      await agir('avancement', { id: el.dataset.id, pct: Number(el.dataset.pct) }, 'Avancement : ' + el.dataset.pct + ' %');
      if (S.dossier && S.dossier.dossier.id === el.dataset.id) S.dossier.dossier.avancement = el.dataset.pct;
      await afficher();
    }),
    chantierAdresse: (el) => {
      const d = S.dossier && S.dossier.dossier.id === el.dataset.id ? S.dossier.dossier : parId(el.dataset.id);
      fenetre({
        titre: 'Adresse du chantier', sousTitre: esc(nomChantier(d)),
        corps: champ('Adresse complète', input('lieu', d.lieu || '', 'text', 'placeholder="N°, rue, code postal, commune"'), 'Elle est placée sur la carte et sert au calcul des trajets.'),
        bouton: 'Enregistrer',
        valider: async (v) => {
          const r = await agir('adresseChantier', { id: d.id, lieu: v.lieu });
          toast(r && r.resultat && r.resultat.trouve ? 'Adresse enregistrée' : 'Adresse enregistrée, mais introuvable sur la carte', !(r && r.resultat && r.resultat.trouve));
          if (S.dossier && S.dossier.dossier.id === d.id) await chargerDossier(d.id);
        }
      });
    },
    chantierPosition: (el) => essayer(async () => {
      const p = await maPosition();
      await agir('positionChantier', { id: el.dataset.id, lat: p.lat, lng: p.lng }, 'Position du chantier enregistrée' + (p.precision > 100 ? ' (précision ' + p.precision + ' m)' : ''));
      if (S.dossier && S.dossier.dossier.id === el.dataset.id) await chargerDossier(el.dataset.id);
      await afficher();
    }),
    tsNouveau: (el) => {
      const d = S.dossier && S.dossier.dossier.id === el.dataset.id ? S.dossier.dossier : parId(el.dataset.id);
      fenetre({
        titre: 'Travaux supplémentaires', sousTitre: esc(nomChantier(d)),
        corps: '<p class="muted small" style="margin-top:0">Un mail part tout de suite à l\'administrateur, qui accepte ou refuse.</p>' +
          champ('Qui les demande ? *', input('demandeur', d.client || '', 'text', 'placeholder="Nom du client ou de la personne"')) +
          champ('Travaux demandés *', '<textarea name="description" rows="4" placeholder="Ex. : ajouter une plinthe sous la baie du salon"></textarea>', 'Pour dicter, touchez le micro du clavier.') +
          champ('Estimation (€ HT, facultatif)', input('estimation', '', 'number', 'min="0" step="0.01" inputmode="decimal"')),
        bouton: 'Envoyer la demande',
        valider: async (v) => {
          if (!v.demandeur) throw new Error('Indiquez qui demande ces travaux.');
          if (!v.description) throw new Error('Décrivez les travaux supplémentaires.');
          await agir('tsCreer', { dossierId: d.id, description: v.description, estimation: v.estimation, demandeur: v.demandeur }, 'Demande envoyée à l\'administrateur');
        }
      });
    },
    tsDecider: (el) => {
      const ts = (S.data.travauxSupp || []).find((x) => x.id === el.dataset.id);
      if (!ts) return;
      const ok = el.dataset.decision === 'accepte';
      fenetre({
        titre: ok ? 'Accepter les travaux supplémentaires' : 'Refuser les travaux supplémentaires', sousTitre: esc(ts.demandeur || ts.demandePar || ''),
        corps: '<p style="white-space:pre-line">' + esc(ts.description) + '</p>' + (ts.estimation ? '<p><strong>Estimation :</strong> ' + euros(Number(ts.estimation)) + ' HT</p>' : '') +
          champ(ok ? 'Commentaire (facultatif)' : 'Motif du refus *', '<textarea name="motif" rows="2"></textarea>', 'Il apparaît dans l\'historique du chantier.'),
        bouton: ok ? 'Accepter' : 'Refuser', classe: ok ? 'green' : 'danger',
        valider: async (v) => {
          if (!ok && !v.motif) throw new Error('Indiquez le motif du refus.');
          await agir('tsDecider', { id: ts.id, decision: el.dataset.decision, motif: v.motif }, ok ? 'Travaux acceptés' : 'Travaux refusés');
          if (S.dossier && S.dossier.dossier.id === ts.dossierId) await chargerDossier(ts.dossierId);
        }
      });
    },
    rafAjout: (el) => essayer(async () => {
      const t = $('#raf-txt');
      if (!t || !t.value.trim()) { toast('Écrivez ce qui reste à faire.', true); return; }
      await agir('rafAjouter', { dossierId: el.dataset.id, libelle: t.value }, 'Ajouté au reste à faire');
      await afficher();
    }),
    rafSuppr: (el) => essayer(async () => { await agir('rafSupprimer', { id: el.dataset.id }, 'Retiré'); await afficher(); }),
    rafValider: (el) => essayer(async () => { await agir('rafValider', { dossierId: el.dataset.id }, 'Fin de chantier validée'); await afficher(); }),
    ajoutCom: (el) => essayer(async () => {
      const t = $('#com-txt').value.trim();
      if (!t) { toast('Écrivez ou dictez un commentaire.', true); return; }
      await agir('commentaire', { id: el.dataset.id, texte: t }, 'Commentaire enregistré');
      await afficher();
    }),
    factInter: (el) => FORMS.factInter(el.dataset.id),
    retour: (el) => FORMS.retour(el.dataset.id),
    nouveau: () => FORMS.nouveau(),
    supprDossier: (el) => {
      const d = parId(el.dataset.id);
      FORMS.avecMotif('Supprimer ce dossier ?', 'Le dossier <strong>' + esc(nomClient(d)) + '</strong> sera supprimé avec ses commandes, factures et commentaires. Les fichiers déjà rangés dans Google Drive sont conservés. <strong>Cette action est définitive.</strong>',
        'Supprimer définitivement', async (motif) => { await agir('supprimerDossier', { id: d.id, motif }, 'Dossier supprimé'); location.hash = '#/'; }, 'danger');
    },
    supprCommande: (el) => {
      const c = S.data.commandes.find((x) => x.id === el.dataset.id);
      FORMS.avecMotif('Supprimer cette commande ?', 'Commande <strong>' + esc(c.fournisseur) + '</strong>, livraison le ' + fr(c.dateLivraison) + '.', 'Supprimer',
        (motif) => agir('supprimerCommande', { id: c.id, motif }, 'Commande supprimée'), 'danger');
    },
    modifFacture: (el) => FORMS.modifFacture(el.dataset.id),
    reception: (el) => FORMS.reception(el.dataset.id),
    annulerReception: (el) => FORMS.avecMotif('Annuler cette réception ?', 'La commande redevient « à réceptionner ».', 'Annuler la réception',
      (motif) => agir('annulerReception', { id: el.dataset.id, motif }, 'Réception annulée')),
    supprFacture: (el) => FORMS.avecMotif('Supprimer cette demande de facture ?', 'La demande de facture intermédiaire sera retirée.', 'Supprimer',
      (motif) => agir('supprimerFacture', { id: el.dataset.id, motif }, 'Demande supprimée'), 'danger'),
    annulerFacture: (el) => FORMS.avecMotif('Annuler « facture faite » ?', 'La facture redevient « à faire » et le rappel repartira d\'aujourd\'hui. Si c\'est la facture finale, le dossier revient en « À facturer ».', 'Annuler la facture',
      (motif) => agir('annulerFacture', { id: el.dataset.id, motif }, 'Facture remise à faire')),
    modifCom: (el) => FORMS.modifCom(el.dataset.id),
    supprCom: (el) => FORMS.confirmer('Supprimer ce commentaire ?', 'Le commentaire (et la photo, s\'il y en a une) ne sera plus affiché. La photo reste dans Google Drive.', 'Supprimer',
      () => agir('supprimerCommentaire', { id: el.dataset.id }, 'Commentaire supprimé'), 'danger'),
    termine: (el) => FORMS.termine(el.dataset.id),
    pv: (el) => FORMS.pv(el.dataset.id),
    docDevis: (el) => FORMS.docDevis(el.dataset.id),
    deposer: (el) => FORMS.deposer(el.dataset.id),
    renommerDoc: (el) => FORMS.renommerDoc(el.dataset.id),
    supprDoc: (el) => FORMS.confirmer('Retirer ce document ?', 'Il ne sera plus affiché dans le dossier. Le fichier part dans la corbeille Google Drive, où il reste récupérable pendant 30 jours.', 'Retirer',
      () => agir('supprimerDocument', { id: el.dataset.id }, 'Document retiré'), 'danger'),
    saveMails: () => essayer(async () => {
      const mails = Array.from(document.querySelectorAll('details.mail')).map((box) => {
        const g = (n) => box.querySelector('[name=' + n + ']');
        const m = { cle: box.dataset.mail, active: g('active').checked ? 'oui' : 'non', destinataires: g('destinataires').value.trim(), objet: g('objet').value, texte: g('texte').value };
        if (g('copieTechniciens')) m.copieTechniciens = g('copieTechniciens').checked ? 'oui' : 'non';
        if (g('delaiJours')) m.delaiJours = g('delaiJours').value || '0';
        if (g('rythmeJours')) m.rythmeJours = g('rythmeJours').value || '1';
        if (g('heure')) {
          m.heure = g('heure').value;
          m.jours = Array.from(box.querySelectorAll('[name=jour]:checked')).map((x) => x.value).join(',');
        }
        return m;
      });
      await agir('enregistrerMails', { mails }, 'Mails enregistrés');
      await afficher();
    }),
    mailTest: (el) => essayer(async () => {
      await api('mailTest', { cle: el.dataset.cle });
      toast('Mail d\'essai envoyé');
    }),
    addUser: () => {
      const tb = $('#users-body');
      tb.insertAdjacentHTML('beforeend', ligneUser({ email: '', nom: '', role: 'technicien', actif: 'oui' }, tb.children.length));
      tb.lastElementChild.querySelector('input').focus();
    },
    delUser: (el) => el.closest('tr').remove(),
    saveHoraires: () => essayer(async () => {
      const users = Array.from(document.querySelectorAll('#f-horaires [data-horaires-user]')).map((bloc) => {
        const horaires = {};
        bloc.querySelectorAll('tr[data-jour]').forEach((tr) => {
          if (tr.querySelector('[name=on]').checked) horaires[tr.dataset.jour] = [tr.querySelector('[name=deb]').value, tr.querySelector('[name=fin]').value];
        });
        return { email: bloc.dataset.horairesUser, limiter: bloc.querySelector('[name=limiter]').checked ? 'oui' : 'non', horaires };
      });
      await agir('enregistrerHoraires', {
        actif: document.querySelector('#f-horaires [name=acces-actif]').value,
        marge: document.querySelector('#f-horaires [name=acces-marge]').value,
        coupeNotifs: document.querySelector('#f-horaires [name=acces-notifs]').value,
        users
      }, 'Horaires d\'accès enregistrés');
      await afficher();
    }),
    deroger: (el) => essayer(async () => {
      const ouvrir = el.dataset.ouvrir === 'oui';
      await agir('deroger', { email: el.dataset.email, ouvrir }, ouvrir ? 'Accès ouvert pour aujourd\'hui' : 'Horaires rétablis');
      await afficher();
    }),
    copyHoraires: (el) => {
      const source = el.closest('[data-horaires-user]');
      document.querySelectorAll('#f-horaires [data-horaires-user]').forEach((bloc) => {
        if (bloc === source) return;
        source.querySelectorAll('tr[data-jour]').forEach((tr) => {
          const cible = bloc.querySelector('tr[data-jour="' + tr.dataset.jour + '"]');
          cible.querySelector('[name=on]').checked = tr.querySelector('[name=on]').checked;
          cible.querySelector('[name=deb]').value = tr.querySelector('[name=deb]').value;
          cible.querySelector('[name=fin]').value = tr.querySelector('[name=fin]').value;
        });
      });
      toast('Horaires copiés. Pensez à enregistrer.');
    },
    saveUsers: () => essayer(async () => {
      const users = Array.from(document.querySelectorAll('#users-body tr')).map((tr) => ({
        email: tr.querySelector('[name=email]').value.trim().toLowerCase(),
        nom: tr.querySelector('[name=nom]').value.trim(),
        role: tr.querySelector('[name=role]').value,
        actif: tr.querySelector('[name=actif]').checked ? 'oui' : 'non',
        chantiers: tr.querySelector('[name=chantiers]') && tr.querySelector('[name=chantiers]').checked ? 'oui' : 'non',
        canal: tr.querySelector('[name=canal]').value
      })).filter((u) => u.email);
      await agir('enregistrerUtilisateurs', { users }, 'Utilisateurs enregistrés');
      await afficher();
    }),
    demoCharger: () => FORMS.confirmer('Charger la démonstration ?', 'Neuf dossiers fictifs vont être ajoutés. Les vrais dossiers ne sont pas touchés.', 'Charger',
      () => agir('demoCharger', {}, 'Démonstration chargée')),
    demoSupprimer: () => FORMS.confirmer('Supprimer la démonstration ?', 'Les dossiers marqués « démo » seront supprimés. Les vrais dossiers ne sont pas touchés.', 'Supprimer',
      () => agir('demoSupprimer', {}, 'Démonstration supprimée'), 'danger')
  };

  function apresAffichage(page) {
    if (page === 'journee' || (page === '' && $('#f-journee'))) brancherJournee();
    if (page === '' && $('#tech-q')) {
      const q = $('#tech-q');
      q.oninput = () => { S.techQ = q.value; filtrerTech(); };
      suggestionsCartes(q, '#tech-liste .terrain-card');
      const choisir = (ev) => {
        const b = ev.target.closest('[data-techfiltre]');
        if (!b) return;
        S.techFiltre = b.dataset.techfiltre;
        document.querySelectorAll('#tech-filtres [data-techfiltre]').forEach((x) => x.classList.toggle('primary', x.dataset.techfiltre === S.techFiltre));
        filtrerTech();
        if (b.closest('#tech-tuiles')) $('#tech-filtres').scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      $('#tech-filtres').onclick = choisir;
      $('#tech-tuiles').onclick = choisir;
      brancherFiltres('tech', filtrerTech);
      filtrerTech();
    }
    if (page === 'trajets' && $('#f-trajets')) {
      const f = $('#f-trajets');
      f.onclick = (ev) => {
        const b = ev.target.closest('[data-periode]');
        if (!b) return;
        const p = b.dataset.periode.split('|');
        f.du.value = p[0]; f.au.value = p[1];
      };
      f.onsubmit = (ev) => {
        ev.preventDefault();
        essayer(async () => {
          const v = Object.fromEntries(new FormData(f));
          if (!v.du || !v.au || v.au < v.du) throw new Error('Choisissez une période valide.');
          toast('Préparation du PDF…');
          const r = await api('trajetsPdf', v);
          const bin = atob(r.base64);
          const octets = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
          const url = URL.createObjectURL(new Blob([octets], { type: 'application/pdf' }));
          const a = document.createElement('a');
          a.href = url; a.download = r.nom; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
          toast('PDF téléchargé');
        });
      };
    }
    if (page === '' && $('#chantiers-q')) {
      $('#chantiers-q').oninput = (ev) => {
        const mots = motsDe(ev.target.value);
        let n = 0;
        document.querySelectorAll('#chantiers-liste li').forEach((li) => {
          li.hidden = !mots.every((m) => li.dataset.cherche.indexOf(m) >= 0);
          if (!li.hidden) n++;
        });
        $('#chantiers-vide').hidden = n > 0;
      };
      suggestionsCartes($('#chantiers-q'), '#chantiers-liste li');
    }
    if (page === 'terrain' && $('#terrain-q')) {
      const q = $('#terrain-q');
      q.oninput = () => { S.terrainQ = q.value; filtrerTerrain(); };
      suggestionsCartes(q, '#terrain-liste .terrain-card');
      const b = $('#terrain-termines');
      if (b) b.onclick = () => {
        S.terrainTermines = !S.terrainTermines;
        b.classList.toggle('primary', S.terrainTermines);
        b.setAttribute('aria-pressed', String(S.terrainTermines));
        b.textContent = (S.terrainTermines ? 'Masquer' : 'Afficher') + b.textContent.replace(/^(Masquer|Afficher)/, '');
        filtrerTerrain();
      };
      brancherFiltres('terrain', filtrerTerrain);
      filtrerTerrain();
    }
    if (page === '' && $('#loupe')) {
      const inp = $('#loupe');
      const box = $('#loupe-res');
      const chercher = () => {
        const q = sansAccent(inp.value).trim();
        if (!q) { box.hidden = true; box.innerHTML = ''; return; }
        const docsDe = (d) => (S.data.documents || []).filter((x) => x.dossierId === d.id);
        const res = S.data.dossiers.filter((d) => sansAccent([d.client, d.titreRdv, d.chantier, d.numDevis, d.numCommande, d.lieu]
          .concat(docsDe(d).map((x) => x.nom)).join(' ')).indexOf(q) >= 0)
          .sort((a, b) => (ouvert(b) - ouvert(a)) || ((b.majLe || '') > (a.majLe || '') ? 1 : -1)).slice(0, 12);
        box.innerHTML = res.length ? res.map((d) => {
          const doc = docsDe(d).find((x) => sansAccent(x.nom).indexOf(q) >= 0);
          return '<a class="loupe-item" href="#/dossier/' + d.id + '"><span><strong>' + esc(nomClient(d)) + '</strong>' +
            (d.chantier && d.chantier !== nomClient(d) ? ' · ' + esc(d.chantier) : '') +
            '<span class="muted small">' + [d.numDevis && 'Devis ' + esc(d.numDevis), d.numCommande && 'Commande ' + esc(d.numCommande), d.lieu && esc(d.lieu),
              doc ? 'document « ' + esc(doc.nom) + ' »' : ''].filter(Boolean).map((x) => ' · ' + x).join('') + '</span></span>' + pillEtape(d) + '</a>';
        }).join('') : '<div class="loupe-vide">Aucun dossier ne correspond.</div>';
        box.hidden = false;
      };
      inp.oninput = chercher;
      inp.onkeydown = (ev) => {
        if (ev.key === 'Enter') { const a = box.querySelector('a'); if (a) location.hash = a.getAttribute('href'); }
        if (ev.key === 'Escape') { inp.value = ''; chercher(); }
      };
    }
    if (page === 'assistant') {
      chargerLiensMcp();
      const t = $('#chat-texte'), v = $('#chat-voix'), fil = $('#chat-fil');
      if (fil) fil.scrollTop = fil.scrollHeight;
      if (t) t.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); iaEnvoyer(t.value); } };
      if (v) v.onchange = () => { assistantEtat().voix = v.checked; try { localStorage.setItem('kalisud_voix', v.checked ? 'oui' : 'non'); } catch (e) { /* rien */ } if (!v.checked) { try { speechSynthesis.cancel(); } catch (e) { /* rien */ } } };
    }
    if (page === 'valides' && $('#dv-q')) {
      const q = $('#dv-q');
      resultatsValides('');
      q.oninput = () => resultatsValides(q.value);
    }
    if (page === 'archives') {
      const s = $('#search');
      resultatsRecherche('');
      s.oninput = () => resultatsRecherche(s.value);
    }
    if (page === 'terrain') {
      const r = $('#pct');
      if (r) {
        r.oninput = () => { $('#pct-val').textContent = r.value + ' %'; };
        r.onchange = () => essayer(async () => {
          await agir('avancement', { id: S.dossier.dossier.id, pct: Number(r.value) }, 'Avancement : ' + r.value + ' %');
          S.dossier.dossier.avancement = r.value;
        });
      }
    }
    if (page === 'reglages' && $('#f-modules')) {
      $('#f-modules').onsubmit = (ev) => {
        ev.preventDefault();
        const liste = (S.data.modules || []).filter((m) => ev.target.elements['mod_' + m.cle].checked).map((m) => m.cle).join(',');
        essayer(async () => { await agir('enregistrerReglages', { modules: liste }, 'Modules enregistrés'); await afficher(); });
      };
    }
    if (page === 'reglages') {
      $('#f-reglages').onsubmit = (ev) => {
        ev.preventDefault();
        const v = {};
        new FormData(ev.target).forEach((val, k) => { v[k] = String(val).trim(); });
        delete v.jourOuvre;
        const jo = Array.from(ev.target.querySelectorAll('input[name=jourOuvre]:checked')).map((c) => c.value);
        if (!jo.length) { toast('Cochez au moins un jour travaillé.'); return; }
        v.joursOuvres = [1, 2, 3, 4, 5, 6, 0].filter((n) => jo.indexOf(String(n)) >= 0).join(',');
        essayer(async () => { await agir('enregistrerReglages', v, 'Réglages enregistrés'); await afficher(); });
      };
    }
    window.scrollTo(0, 0);
  }

  /* ================================================================
   * MESSAGES
   * ================================================================ */
  let toastTimer;
  function toast(msg, erreur) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (erreur ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, erreur ? 6000 : 2800);
  }

  /* ================================================================
   * DÉMARRAGE
   * ================================================================ */
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || !ACTIONS[el.dataset.act]) return;
    ev.preventDefault();
    ACTIONS[el.dataset.act](el);
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.matches('input[data-rafcoche]')) {
      const cible = t.checked;
      essayer(async () => {
        try { await agir('rafCocher', { id: t.dataset.id, fait: cible ? 'oui' : 'non' }); } catch (e) { t.checked = !cible; throw e; }
        await afficher();
      });
    }
    if (t.matches('input[type=file][data-savfichier]')) {
      const fichiers = Array.from(t.files || []);
      const sid = t.dataset.id;
      const sav = (S.data.sav || []).find((x) => x.id === sid);
      if (fichiers.length && sav) {
        essayer(async () => {
          try {
            for (let i = 0; i < fichiers.length; i++) await televerser(fichiers[i], 'sav', sav.dossierId || '', '', null, { savId: sid });
            await afficher();
          } finally { t.value = ''; }
        });
      }
      return;
    }
    if (t.matches('input[type=file][data-upload]')) envoyerFichier(t);
    if (t.matches('input[data-canal]')) {
      essayer(async () => { await agir('monCanal', { canal: t.value }, 'Choix enregistré'); });
    }
    if (t.matches('input[data-arc]')) {
      essayer(async () => {
        await agir('modifierCommande', { id: t.dataset.arc, arcControle: t.checked ? 'oui' : 'non' }, t.checked ? 'ARC contrôlé' : 'ARC à recontrôler');
        await afficher();
      });
    }
  });
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!t.matches('[data-docsearch]')) return;
    const q = sansAccent(t.value).trim();
    const carte = t.closest('.card');
    let n = 0;
    carte.querySelectorAll('.doc').forEach((el) => {
      const ok = !q || (el.dataset.nom || '').indexOf(q) >= 0;
      el.hidden = !ok;
      if (ok) n++;
    });
    carte.querySelectorAll('.docs').forEach((g) => {
      const titre = g.previousElementSibling;
      const visible = Array.from(g.children).some((x) => !x.hidden);
      g.hidden = !visible;
      if (titre && titre.classList.contains('muted') && titre.tagName === 'DIV') titre.hidden = !visible;
    });
    carte.querySelector('.doc-vide').hidden = n > 0;
  });
  window.addEventListener('hashchange', afficher);
  $('#menu-btn').onclick = () => {
    const open = !$('#nav').classList.contains('open');
    $('#nav').classList.toggle('open', open);
    $('#nav-scrim').classList.toggle('open', open);
    $('#menu-btn').setAttribute('aria-expanded', String(open));
  };
  $('#nav-scrim').onclick = fermerMenu;

  if (!CFG.API_URL || CFG.API_URL.indexOf('A_REMPLIR') >= 0) {
    montrerConnexion('L\'appli n\'est pas encore reliée au programme Google : remplissez le fichier config.js.');
    return;
  }
  const t = lire('sa_token');
  if (jetonValide(t)) { S.token = t; demarrer(); } else montrerConnexion();
})();
