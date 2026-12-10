// Branchement aux IA (serveur MCP, sans état) : relaie les outils vers le programme Google de Kalisud.
// Le lien secret (?k=...) identifie un administrateur ; le programme vérifie tout à chaque appel.
// Fonctionne avec Claude (connecteur personnalisé), ChatGPT (mode développeur) et Gemini (Connected Apps › custom app).
const fs = require('fs');
const path = require('path');

/** Adresse du programme Google : lue dans config.js (version test sur la branche « test ») */
function adresseProgramme() {
  const txt = fs.readFileSync(path.join(process.cwd(), 'config.js'), 'utf8');
  const test = process.env.VERCEL_GIT_COMMIT_REF === 'test';
  const m = new RegExp((test ? 'TEST' : 'REEL') + "\\s*=\\s*'([^']+)'").exec(txt);
  if (!m) throw new Error('Adresse du programme introuvable dans config.js');
  return m[1];
}

const STATUTS = ['a_traiter', 'planifie', 'fait', 'refuse'];
const ETAPES = ['devis_a_faire', 'devis_envoye', 'commande', 'materiel', 'planifie', 'en_cours', 'termine', 'facture', 'refuse', 'ignore'];
const LIRE = { readOnlyHint: true };
const ECRIRE = { readOnlyHint: false, destructiveHint: false };

const OUTILS = [
  { name: 'situation', title: 'Point de situation',
    description: "Point de situation de l'entreprise : nombre de dossiers par étape, devis à relancer, chantiers en cours avec leur avancement, SAV à traiter, travaux supplémentaires en attente.",
    inputSchema: { type: 'object', properties: {} }, annotations: LIRE },
  { name: 'chercher_dossiers', title: 'Chercher des dossiers',
    description: "Cherche des dossiers (devis, commandes, chantiers) par mot (client, chantier, commune, n° de devis ou de commande) et/ou par étape. Renvoie au plus 25 dossiers avec leur identifiant.",
    inputSchema: { type: 'object', properties: { texte: { type: 'string', description: 'Mot à chercher' }, etape: { type: 'string', enum: ETAPES } } }, annotations: LIRE },
  { name: 'lire_dossier', title: 'Lire un dossier',
    description: "Détail d'un dossier : dates, avancement, temps prévu et heures déclarées, derniers commentaires, historique, SAV, reste à faire, travaux supplémentaires. Utiliser l'identifiant donné par chercher_dossiers.",
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, annotations: LIRE },
  { name: 'lister_sav', title: 'Lister les SAV',
    description: 'Liste des demandes SAV avec leur statut, leur urgence et les heures passées.',
    inputSchema: { type: 'object', properties: { statut: { type: 'string', enum: STATUTS } } }, annotations: LIRE },
  { name: 'noter_avancement', title: "Noter l'avancement d'un chantier",
    description: "Met à jour le pourcentage d'avancement d'un chantier (0 à 100). Modifie les données de l'appli.",
    inputSchema: { type: 'object', properties: { dossierId: { type: 'string' }, pct: { type: 'integer', minimum: 0, maximum: 100 } }, required: ['dossierId', 'pct'] }, annotations: ECRIRE },
  { name: 'changer_etape', title: "Changer l'étape d'un dossier",
    description: "Fait passer un dossier à l'étape : commande, materiel, planifie, en_cours, termine ou facture. Modifie les données de l'appli.",
    inputSchema: { type: 'object', properties: { dossierId: { type: 'string' }, etape: { type: 'string', enum: ['commande', 'materiel', 'planifie', 'en_cours', 'termine', 'facture'] }, note: { type: 'string' } }, required: ['dossierId', 'etape'] }, annotations: ECRIRE },
  { name: 'ajouter_note', title: 'Ajouter un compte rendu au dossier',
    description: "Enregistre un texte (compte rendu de chantier ou de rendez-vous) dans les commentaires du dossier.",
    inputSchema: { type: 'object', properties: { dossierId: { type: 'string' }, texte: { type: 'string' } }, required: ['dossierId', 'texte'] }, annotations: ECRIRE },
  { name: 'ajouter_reste_a_faire', title: 'Ajouter au reste à faire',
    description: "Ajoute des choses au « reste à faire » d'un chantier (une ligne par élément).",
    inputSchema: { type: 'object', properties: { dossierId: { type: 'string' }, lignes: { type: 'string' } }, required: ['dossierId', 'lignes'] }, annotations: ECRIRE },
  { name: 'creer_sav', title: 'Créer une demande SAV',
    description: "Crée une demande SAV. Donner le dossier s'il est connu, sinon le nom du client. Prévient les administrateurs par mail.",
    inputSchema: { type: 'object', properties: { dossierId: { type: 'string' }, clientNom: { type: 'string' }, description: { type: 'string' }, urgence: { type: 'string', enum: ['bloquant', 'genant', 'cosmetique'] } }, required: ['description'] }, annotations: ECRIRE },
  { name: 'modifier_sav', title: 'Modifier une demande SAV',
    description: "Modifie une demande SAV : statut (a_traiter, planifie, fait, refuse), urgence, date d'intervention prévue (AAAA-MM-JJ), note de fin. Utiliser l'identifiant donné par lister_sav.",
    inputSchema: { type: 'object', properties: { savId: { type: 'string' }, statut: { type: 'string', enum: STATUTS }, urgence: { type: 'string', enum: ['bloquant', 'genant', 'cosmetique'] }, datePrevue: { type: 'string' }, noteFin: { type: 'string' } }, required: ['savId'] }, annotations: ECRIRE },
  { name: 'ajouter_heures_sav', title: 'Ajouter des heures à un SAV',
    description: "Ajoute des heures passées sur une demande SAV (de 0,25 à 24 h par ligne).",
    inputSchema: { type: 'object', properties: { savId: { type: 'string' }, heures: { type: 'number' }, libelle: { type: 'string' }, date: { type: 'string', description: "AAAA-MM-JJ, sinon aujourd'hui" } }, required: ['savId', 'heures'] }, annotations: ECRIRE }
];

async function appelerProgramme(jeton, outil, args) {
  const rep = await fetch(adresseProgramme(), {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'mcpAppel', mcpToken: jeton, outil: outil, args: args || {} })
  });
  const texte = await rep.text();
  let out;
  try { out = JSON.parse(texte); } catch (e) { throw new Error('Le programme Google ne répond pas correctement.'); }
  if (!out.ok) throw new Error(out.error || 'Erreur');
  return out.data;
}

async function traiter(msg, jeton) {
  const id = msg.id;
  const ok = (result) => ({ jsonrpc: '2.0', id: id, result: result });
  const ko = (code, message) => ({ jsonrpc: '2.0', id: id, error: { code: code, message: message } });
  switch (msg.method) {
    case 'initialize':
      return ok({
        protocolVersion: (msg.params && msg.params.protocolVersion) || '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: 'kalisud', title: 'Kalisud – suivi des affaires', version: '1.0.0' },
        instructions: "Outils de l'appli de suivi des affaires de Kalisud (menuiserie alu et PVC). Cherche d'abord le dossier (chercher_dossiers) avant toute modification, et demande lequel si plusieurs conviennent."
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: OUTILS });
    case 'tools/call': {
      const p = msg.params || {};
      if (!OUTILS.some((o) => o.name === p.name)) return ko(-32602, 'Outil inconnu : ' + p.name);
      try {
        const data = await appelerProgramme(jeton, p.name, p.arguments);
        const erreur = data && data.erreur;
        return ok({ content: [{ type: 'text', text: JSON.stringify(data) }], isError: !!erreur });
      } catch (e) {
        return ok({ content: [{ type: 'text', text: String(e.message || e) }], isError: true });
      }
    }
    default:
      if (id === undefined || String(msg.method || '').indexOf('notifications/') === 0) return null;
      return ko(-32601, 'Méthode inconnue');
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, mcp-protocol-version, mcp-session-id, authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    return res.status(204).end();
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST seulement' }); }
  const jeton = String((req.query && req.query.k) || '');
  if (jeton.length < 32) return res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Lien de connexion manquant ou incomplet.' } });
  let corps = req.body;
  if (typeof corps === 'string') { try { corps = JSON.parse(corps); } catch (e) { corps = null; } }
  if (!corps) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON non valide' } });
  const lot = Array.isArray(corps);
  const reponses = (await Promise.all((lot ? corps : [corps]).map((m) => traiter(m, jeton)))).filter(Boolean);
  if (!reponses.length) return res.status(202).end();
  return res.status(200).json(lot ? reponses : reponses[0]);
};
