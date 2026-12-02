# Combo 1.1 : vos fichiers Excel, comme un jeu de cartes

Application web pour importer des fichiers (Excel, CSV, DBF), les garder dans une base de données, les **filtrer**, les **croiser par NIN**, les **nettoyer**, les **corriger** et obtenir des **statistiques intelligentes**, avec une interface très simple en **français et en arabe**.

Pensée pour des personnes qui utilisent Excel sans le maîtriser : on choisit un fichier, on joue des cartes (nettoyer, trouver, calculer, combiner, résumer), on enchaîne des combos, et on récupère un fichier propre.

---

## Ce que l’application fait

| Écran | Pour quoi faire |
|---|---|
| **Importer** | Glisser un fichier .xls / .xlsx / .csv / .dbf / .ods, choisir la feuille et la colonne NIN. Créer une table, ou ajouter / remplacer les lignes d’une table existante. |
| **Mes tables** | Rechercher n’importe quel mot, ajouter des conditions écrites en phrases (« Commune contient Aflou », « Date de naissance : âge plus de 70 »), trier, modifier / ajouter / supprimer une ligne, exporter. |
| **Croiser** | Deux tables comparées par NIN : *dans les deux*, *seulement dans A*, *seulement dans B*, et *informations différentes* (même NIN mais nom, date ou commune différents, en rouge). Enregistrer le résultat comme nouvelle table. |
| **Nettoyer** | Supprimer les doublons de NIN ou les lignes identiques, enlever les espaces, corriger l’écriture des NIN, uniformiser les dates, majuscules/minuscules, remplir les vides, remplacer une valeur. Toujours « Vérifier » (aperçu) avant « Appliquer ». Fusionner plusieurs tables. |
| **Statistiques** | Analyse automatique avec un bouton « Voir ces lignes » sur chaque constat : NIN abîmés par Excel (1,09E+17), NIN invalides ou en double, **même personne sous plusieurs NIN** (même nom + prénom + date de naissance), plus de 105 ans, dates dans le futur, montants anormaux, colonnes peu remplies, valeurs écrites de plusieurs façons (« LAGHOUAT / Laghouat / laghouat ») avec unification en un clic, répartition par âge et par commune. |
| **Recherches** | Toute recherche ou tout croisement peut être enregistré et relancé en un clic par n’importe quel agent. |
| **Export** | .xlsx (en-têtes et conflits en couleur), .xls (97-2003), .csv. Option « une feuille par commune » (ou par n’importe quelle colonne). |
| **Utilisateurs** | Rôles : **Administrateur** (tout), **Agent** (importer, modifier, nettoyer), **Lecteur** (consulter et exporter). |
| **Journal** | Qui a fait quoi et quand : connexions, imports, exports, chaque modification de ligne avec l’ancienne et la nouvelle valeur. |

---

## Essayer sur un PC (Windows, Linux ou Mac)

1. Installer **Node.js 22** ou plus récent : https://nodejs.org
2. Dans le dossier `sahl` :
   ```
   npm install
   npm start
   ```
3. Ouvrir **http://localhost:3000** et créer le compte administrateur.

Les données sont dans le dossier `data/` (fichier `sahl.db`).

---

## Mettre en ligne sur un serveur (Internet)

### Ce qu’il faut
- Un serveur Linux (Ubuntu 22.04 ou 24.04), **2 processeurs, 4 Go de mémoire, 40 Go de disque** au minimum.
- Un **nom de domaine** (par ex. `sahl.votre-domaine.dz`) qui pointe vers l’adresse IP du serveur.
- Les ports **80** et **443** ouverts.

### Installation
```bash
# 1. Installer Docker
curl -fsSL https://get.docker.com | sh

# 2. Copier le dossier sahl sur le serveur, puis :
cd sahl
cp .env.example .env
nano .env            # mettre votre domaine : DOMAIN=sahl.votre-domaine.dz

# 3. Démarrer
docker compose up -d --build
```
Ouvrez **https://sahl.votre-domaine.dz** : le certificat HTTPS est obtenu automatiquement. La première personne qui ouvre le site crée le compte administrateur, **faites-le tout de suite**.

### Pare-feu
```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
```

### Sauvegardes (à faire absolument)
Copie de la base chaque nuit à 2 h, 30 copies conservées :
```bash
crontab -e
# ajouter cette ligne :
0 2 * * * cd /chemin/vers/sahl && docker compose exec -T app node server/backup.js
```
Les copies sont dans le volume `sahl-data`, dossier `backups/`.

**Copie hors du serveur (fortement conseillé)** : montez un second disque ou un partage NAS et indiquez-le dans `BACKUP_COPY_DIR`. Chaque sauvegarde (nocturne, manuelle, avant suppression ou remplacement d’une table) y est aussi copiée, avec la même rotation. Exemple dans `docker-compose.yml` :
```yaml
    environment:
      - BACKUP_COPY_DIR=/backup-copy
    volumes:
      - sahl-data:/data
      - /mnt/nas/combo:/backup-copy      # second disque ou NAS monté sur l’hôte
```
Un échec de copie est écrit dans le journal du conteneur (`docker compose logs app`) sans bloquer la sauvegarde principale.

Restaurer une copie :
```bash
docker compose stop app
docker compose cp ./sahl-AAAAMMJJ-HHMM.db app:/data/sahl.db
docker compose start app
```

### Mot de passe administrateur perdu
```bash
docker compose exec app node server/reset-password.js admin NouveauMotDePasse2026
```

### Mettre à jour l’application
Remplacer les fichiers, puis : `docker compose up -d --build`. Les données sont conservées.

---

## Sécurité et données personnelles (Loi 18-07)

Les fichiers contiennent des NIN, noms et dates de naissance : ce sont des **données personnelles** protégées par la **loi n° 18-07** du 10 juin 2018. Avant de mettre en ligne :

- [ ] **Déclaration / autorisation** du traitement auprès de l’**ANPDP** (Autorité nationale de protection des données à caractère personnel), avec votre hiérarchie.
- [ ] **Hébergement en Algérie** de préférence (le transfert de données personnelles vers l’étranger est encadré par la loi).
- [ ] **HTTPS obligatoire** : fourni automatiquement par Caddy.
- [ ] Comptes **nominatifs** (un compte par agent, jamais de compte partagé), avec le rôle le plus faible suffisant (Lecteur par défaut).
- [ ] Désactiver le compte d’un agent qui quitte le service (écran Utilisateurs).
- [ ] **Sauvegardes chiffrées** et testées.
- [ ] Consulter le **Journal** régulièrement.

Protections déjà intégrées :
- Mots de passe stockés chiffrés (scrypt), 10 caractères minimum avec lettres et chiffres.
- Compte bloqué 15 minutes après 5 mauvais mots de passe ; blocage par adresse IP après 20 essais.
- Session de 10 heures, cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS.
- Protection contre les requêtes falsifiées (en-tête obligatoire + cookie SameSite).
- En-têtes de sécurité (CSP stricte, anti-iframe, HSTS en HTTPS).
- Toutes les requêtes SQL sont paramétrées ; les noms de colonnes viennent uniquement de la base.
- Journal de chaque action sensible. Chaque **export** et chaque **table créée** depuis l’Atelier note qui, quand, depuis quel fichier, combien de lignes et **quelles colonnes** sont sorties : c’est la trace demandée en cas de contrôle.

Pour aller plus loin : limiter l’accès au site aux adresses IP de l’agence (règle dans le `Caddyfile`), ou utiliser un VPN.

---

## Réglages (variables d’environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | 3000 | Port de l’application |
| `DATA_DIR` | `./data` | Dossier de la base de données |
| `MAX_UPLOAD_MB` | 300 | Taille maximale d’un fichier importé |
| `SESSION_HOURS` | 10 | Durée de connexion |
| `COOKIE_SECURE` | – | `1` pour n’envoyer le cookie qu’en HTTPS |
| `TRUST_PROXY` | loopback | `1` derrière Caddy / un proxy |
| `BACKUP_KEEP` | 30 | Nombre de sauvegardes conservées |
| `BACKUP_COPY_DIR` | – | Second dossier (autre disque, NAS) où chaque sauvegarde est copiée |

## Technique
Node.js 22 (Express) + SQLite intégré à Node (aucune base externe à installer). Une table SQLite par fichier importé. Lecture des fichiers dans un processus séparé pour ne pas bloquer les autres utilisateurs. Interface en HTML/CSS/JS sans framework, fonctionne sur PC, tablette et téléphone.

Volumes testés : 150 000 lignes par fichier sans difficulté. Au-delà de quelques millions de lignes ou de 30 utilisateurs simultanés, prévoir un passage à PostgreSQL.

## Nouveautés (v1.1)

- **Corbeille** — une ligne supprimée n'est plus perdue : elle part dans la corbeille et se
  restaure en un clic (page *Corbeille*). Le nettoyage (doublons, remplacements) y dépose
  aussi ce qu'il retire.
- **Import sans risque** — « Remplacer le contenu » écrit d'abord dans une table temporaire ;
  l'ancienne table n'est écrasée qu'à la fin, quand toutes les lignes sont lues. Si l'import
  échoue, la table reste intacte.
- **Colonnes inconnues** — si un fichier contient des colonnes qui n'existent pas dans la
  table cible, l'application le dit et demande où va chaque colonne (nouvelle, existante,
  ignorée) au lieu d'inventer des colonnes dans le silence.
- **Recherche par personne** — un NIN ou un nom, cherché dans toutes les tables à la fois,
  depuis l'accueil ou le menu *Personne*.
- **Sauvegardes** — sauvegarde automatique quotidienne + bouton « Sauvegarder maintenant »,
  et un avertissement sur l'accueil quand la dernière sauvegarde date de plus de 48 h.
- **Sessions** — jetons stockés hachés (un vol de base ne donne pas de sessions), liste des
  sessions ouvertes et bouton pour fermer les autres.
- **Statistiques** — détecte les NIN qui ne diffèrent que d'un chiffre pour la même personne
  (faute de frappe probable) et les dates où jour/mois sont inversables.
- **Migrations** — schéma versionné (`pragma user_version`), la base se met à jour toute seule
  au démarrage.

## v1.2 — impression, quotas, journal

- **Imprimer / PDF** — bouton *Imprimer* sur une table : il ouvre une page propre
  (A4 paysage, en-têtes répétés, filtres rappelés, NIN en monospace) que le navigateur
  enregistre en PDF. Aucun logiciel à installer sur le poste.
- **Quotas** — `MAX_ROWS` (total) et `MAX_TABLE_ROWS` (par table) refusent l'import AVANT
  d'écrire quoi que ce soit, avec un message clair, au lieu de remplir le disque.
- **Journal** — purge automatique des entrées de plus de `AUDIT_KEEP_DAYS` (365 par défaut)
  une fois par jour, plus un bouton *Purger le journal* dans la page Journal.

## v1.3 — structure du NIN, quotas par utilisateur

- **Structure du NIN** — le NIN algérien (18 chiffres) est découpé selon le décret exécutif
  n° 10-210 (2010) : sexe + mention de l'acte, année d'inscription au registre, code commune,
  numéro d'acte, série, clé de contrôle. Les statistiques signalent les NIN dont l'année
  d'inscription précède l'année de naissance (impossible : NIN mal saisi ou date fausse).
  À noter : **le NIN ne contient pas la date de naissance** — seulement l'année d'inscription,
  un contrôle croisé NIN/date de naissance au-delà de ça n'a donc aucun fondement.
- **Quota par utilisateur** — un administrateur fixe, sur la page Utilisateurs, le nombre total
  de lignes qu'un agent peut importer (0 = illimité). Le dépassement est refusé avant écriture,
  en plus du quota global `MAX_ROWS`.

## v2.0 — l’Atelier : le fichier est le niveau, les cartes sont les coups

L’application s’ouvre maintenant sur l’**Atelier**.

- **Un seul moteur, deux vitesses.** `public/shared/cards.js` est chargé tel quel par le
  navigateur (aperçu instantané sur les 2 000 premières lignes) et par le serveur
  (`require()`), qui l’exécute sur le fichier entier. Une carte ne peut donc pas se
  comporter différemment à l’aperçu et au résultat.
- **73 cartes en 8 groupes** : Nettoyer, Trouver, Ordonner, Colonnes, Calculer, Combiner,
  Résumer, Sortie. On clique une carte : elle rejoint le combo. On peut réordonner par
  glisser-déposer, mettre en pause, retirer, et annuler avec Ctrl+Z.
- **Aperçu vivant** : chaque carte change la table immédiatement ; les colonnes nouvelles
  sont surlignées, les compteurs bougent.
- **L’app suggère** : espaces en trop, doublons, dates écrites de plusieurs façons, nombres
  stockés en texte — chaque défaut devient une carte prête à jouer. Les cartes se pré-remplissent
  avec la colonne la plus probable (la carte « Âge » prend la colonne de date de naissance).
  Pour « Combiner », la colonne commune est devinée en comparant les valeurs.
- **Formule magique** : formules de style Excel en français ou en anglais (SI/IF, ARRONDI/ROUND,
  GAUCHE/LEFT, DROITE/RIGHT, ANNEE/YEAR, MOIS, AGE, CONCAT, NBCAR, MAJUSCULE, MINUSCULE),
  avec des boutons pour insérer les noms de colonnes et les fonctions.
- **Carte personnalisée** : un combo peut être enregistré comme nouvelle carte ; toute
  l’équipe peut la réutiliser sur d’autres fichiers.
- **Sur le fichier entier** : le combo s’exécute côté serveur et rend un Excel (nombres réels,
  donc les SOMME fonctionnent), ou crée une table. Une carte peut découper le résultat en
  plusieurs feuilles — ou plusieurs fichiers (zip).
- **Jeu** : niveaux (Débutant → Légende), XP, « COMBO ×3 », cartes marquées NOUVEAU tant
  qu’elles n’ont pas été jouées, 15 trophées. Progression enregistrée par utilisateur.
- **Menu simplifié** : Atelier, Fichiers, Mes tables en tête ; le reste (Accueil, Personne,
  Croiser, Nettoyer, Statistiques, Corbeille, Utilisateurs, Journal) sous « Plus ».
- **NIN n’est plus l’identifiant par défaut** : c’est un type d’identifiant parmi d’autres
  (matricule, code client, e-mail, téléphone).

Limites à connaître : l’aperçu porte sur les 2 000 premières lignes ; les cartes qui dépendent
de l’ensemble du fichier (doublons, regroupements) donnent leur chiffre définitif au lancement
sur le fichier entier. Un compte en lecture seule peut jouer mais pas enregistrer.

Migration 3 ajoute `game_files`, `game_saves`, `game_progress` — les tables et la bibliothèque
existantes ne sont pas touchées.

---

## Combo 1.1 — le jeu, en plus clair

- **Nom** : l’application s’appelle désormais **Combo** (version 1.1).
- **Onglet « ⚡ Pour toi »** ouvert par défaut : les corrections dont ce fichier a besoin, puis les 14 cartes les plus utiles pour débuter.
- **Missions** guidées (🎯, 6 étapes : nettoyer, doublons, calcul, résumé, combiner deux fichiers, jouer sur le fichier entier), chacune rapporte 25 XP.
- **Rejouer ma dernière recette** : un bouton rejoue le dernier combo exécuté sur le nouveau fichier du mois.
- **Toucher une étape** du combo affiche le fichier juste après cette carte (avant / après).
- **Une carte qui ne s’applique pas** est marquée en rouge avec la raison (« Colonne « Montant » introuvable à cette étape ») et ignorée dans l’aperçu, au lieu d’un message technique.
- **Plusieurs trophées d’un coup** : un seul message au lieu d’une pile.
- **Téléphone** : les cartes viennent juste après le fichier ; une barre en bas garde le combo et le bouton ▶ à portée de pouce.
- **Sauvegarde hors serveur** (`BACKUP_COPY_DIR`) et **journal des exports** détaillé (fichier source, colonnes).
- L’aperçu dans la fiche d’une carte part désormais du résultat du combo en cours (et non du fichier brut).

### Combo 1.1 — 100 cartes et 25 combos prêts

- **27 nouvelles cartes** (fichier `public/shared/cards-plus.js`, chargé après le moteur, dans le navigateur et sur le serveur) :
  recopier vers le bas, téléphones algériens, compléter avec des zéros, traduire des valeurs, e-mails propres,
  plus grand / plus petit que, après / avant une date, âge plus de…, finit par, tirage au sort, les N plus grands,
  doublons : garder le plus récent, classement, colonnes en lignes, ligne des titres, comparer deux colonnes,
  si… alors…, tranches, cumul, total de plusieurs colonnes, combien de fois la valeur revient, longueur,
  total du groupe sur chaque ligne, total / moyenne par groupe, tableau croisé.
- **25 combos prêts** (onglet 🧩) : grand ménage, un seul par personne, garder le plus récent, doublons, téléphones,
  e-mails, dates, pyramide des âges, résumé par catégorie, tableau croisé, top 10, liste à imprimer, une feuille
  ou un fichier par catégorie, cases vides, échantillon, nombre par année, séparer nom et prénom, codes,
  montants et total, total du groupe, bilan du fichier, qui manque dans l’autre fichier, ramener des infos.
  Les colonnes sont devinées (identifiant, nom, date, montant, catégorie, téléphone, e-mail) et peuvent être changées avant de jouer.
- Filtre par valeurs comme dans Excel (menu d’une colonne), croisement dans l’Atelier, cartes personnelles modifiables.
- Test des nouvelles cartes : `node test-cards-plus.js` (113 vérifications).

### Combo 1.1 — page « Croiser » (plusieurs fichiers, en glisser-déposer)

- Menu **Croiser** : un tableau où l’on pose ses fichiers (glisser depuis la liste, ou toucher pour ajouter, jusqu’à 10).
- On **tire une colonne vers une colonne** d’un autre fichier (ou on touche l’une puis l’autre) : un lien apparaît avec le
  nombre de lignes en commun. Deux fichiers qui partagent une colonne évidente sont reliés tout seuls (🔗 relie automatiquement).
- Le fichier **⭐** est le point de départ ; on choisit sur chaque lien : garder ceux qui sont dans les deux, garder tout le
  monde + ajouter les infos, garder ceux qui manquent, ajouter une colonne OUI / NON. Les liens s’enchaînent (A ↔ B ↔ C).
- Résultat en direct (colonnes colorées selon leur fichier d’origine), puis **Télécharger Excel**, **Créer une table** ou
  **Continuer dans l’Atelier**. Le calcul final se fait sur les fichiers entiers (`POST /api/flow/run`, même moteur
  `public/shared/crossflow.js` que l’aperçu) et chaque export est noté au journal (fichiers, lignes, colonnes).
- Le tableau est gardé dans le navigateur.

#### Barre de progression et bouton « Télécharger »

- « Jouer sur le fichier entier », « Créer une table » (Atelier) et Télécharger / Créer une table / Ajouter à une table
  (Croiser) tournent en **tâche de fond** : une fenêtre montre la barre de progression, l’étape en cours (lecture de chaque
  fichier, carte n / N, croisement, écriture du fichier Excel ou de la table) et le temps écoulé. « Continuer en
  arrière-plan » la réduit en une pastille dans le coin, qui devient « Prêt · Télécharger » à la fin.
- Quand c’est fini : un gros bouton **⬇ Télécharger** (le fichier reste disponible 30 minutes), ou « Ouvrir la table » /
  « Continuer dans l’Atelier ». L’aperçu de l’Atelier a aussi son bouton Télécharger.
- API : `POST /api/job` (`kind: 'game' | 'flow'` + le même corps que `/api/game/run` ou `/api/flow/run`), `GET /api/job/:id`
  (étape, %, résultat), `GET /api/job/:id/file`. Les anciennes routes directes restent inchangées. Fichiers dans
  `DATA_DIR/jobs`, effacés après 30 minutes et au redémarrage ; 3 tâches en cours au plus par personne.

#### Requêtes « comme Microsoft Access »

- **Ruban** : type de requête *Sélection*, *Totaux* (Σ), *Analyse croisée*, *Doublons*, *Union* ; *Valeurs distinctes* ;
  *Renvoyer* (Top 5/10/25/100/500, 5 %, 25 %) ; *Nouvelle requête*, *Enregistrer*, *Mes requêtes* (gardées dans le navigateur).
- **Propriétés de la jointure** (toucher le lien) : jointure interne, gauche, droite, complète, non-correspondance dans un
  sens ou dans l’autre, présence OUI / NON — chaque option montre son dessin (Venn) et son nombre de lignes. *Intervertir*
  les tables, et **clé composée** : plusieurs champs reliés (tirer une 2ᵉ colonne entre les mêmes fichiers l’ajoute au lien).
  Toutes les correspondances sont gardées (un-à-plusieurs), avec un plafond de sécurité.
- **Grille** : Champ, Table, Opération (Regroupement, Somme, Moyenne, Min, Max, Compte, Premier, Dernier, Où), Analyse
  (en-tête de ligne / colonne / valeur), Comparer (doublons), Tri, Afficher, **Critères**, **Ou**, Renommer ; déplacer ◀ ▶.
  Ajouter un champ : double-toucher une colonne, son bouton ＋, « ＊ Tous les champs », ou la liste. **Champ calculé** :
  `Annuel: [Salaire]*12`, `SI(...)` / `IIf(...)`, `[table].[colonne]`.
- **Critères** comme dans Access (français ou anglais) : `Alger`, `<>suspendu`, `>5000`, `<=31/12/2020`, `Entre 10 Et 20`,
  `Comme "Ben*"`, `*ali*`, `Dans (Alger;Oran)`, `Est Null`, `Est Pas Null`, `Pas …`, `>Date()-30`, `… Et …`, `… Ou …`.
  Sur Totaux, un critère sur un total filtre après le calcul (HAVING).
- **Résultat** : feuille de données ou **vue SQL** (lecture seule, syntaxe Access : jointures, WHERE, GROUP BY, HAVING,
  TRANSFORM … PIVOT, UNION). Sorties : Excel, *Créer une table* (requête création), **Ajouter à une table** (requête ajout :
  colonnes versées par nom, quotas `MAX_ROWS` / `MAX_TABLE_ROWS` / quota personnel respectés), Atelier.
- Moteur : `query()` et `sql()` dans `public/shared/crossflow.js` (l’ancien `run()` reste pour les anciens appels) ;
  `POST /api/flow/run` accepte `query` et `appendTo`. Test : `node test-crossflow.js` (47 vérifications).
