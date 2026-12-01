# Sahl (سهل) : vos fichiers, simplement

Service en ligne, pensé comme un jeu, pour les personnes qui utilisent Excel sans le maîtriser : importer des fichiers (Excel, CSV, DBF, ODS), les garder dans une base de données, les **filtrer**, les **croiser**, les **nettoyer**, les **corriger** et obtenir des **statistiques**. L’interface est très simple, en **français, arabe et anglais**, pour des personnes qui ne sont pas à l’aise avec Excel ou Access.

- **Pour tout le monde, pas seulement pour un type de fichier.** Chaque table a son propre **identifiant** : NIN, matricule, code client, e-mail, téléphone… ou plusieurs colonnes ensemble (Nom + Prénom + Date de naissance). Une table peut aussi ne pas en avoir.
- **Plusieurs organisations sur le même serveur.** Chacune s’inscrit elle-même et a un espace séparé (sa propre base de données, ses fichiers, ses sauvegardes, ses utilisateurs). Aucune organisation ne voit les données d’une autre.

---

## Ce que l’application fait

| Écran | Pour quoi faire |
|---|---|
| **Atelier (le jeu)** | L’écran principal. On choisit un fichier, puis on **joue des cartes** : 73 actions (nettoyer, trouver, ranger, colonnes, calculer, combiner avec un autre fichier, résumer, découper). Les cartes s’enchaînent en **combos** ; l’aperçu change à chaque carte ; l’application repère les problèmes du fichier (« missions ») et pré-remplit les cartes avec les bonnes colonnes. La carte **Formule magique** accepte des formules comme dans Excel (SI, ARRONDI, GAUCHE, ANNEE, AGE…), en français ou en anglais. Un combo réussi peut être **sauvé comme nouvelle carte** pour toute l’équipe, et rejoué sur d’autres fichiers. Niveaux, points d’expérience, cartes à découvrir et trophées. Le résultat est un fichier Excel/CSV téléchargeable, ou un tableau. |
| **Inscription** | Une organisation crée son espace (nom, e-mail, mot de passe), confirme son adresse par e-mail, puis invite ses collègues. |
| **Importer** | Glisser un fichier, choisir la feuille et **l’identifiant** : l’application propose la bonne colonne (matricule, NIN, e-mail…) et la manière de comparer (texte, chiffres, NIN, téléphone, e-mail). Créer une table, ou ajouter / remplacer les lignes d’une table : chaque colonne du fichier doit alors être placée, rien n’est créé en silence. Les dates mois/jour sont détectées. Chaque import peut être **annulé**. |
| **Mes tables** | Rechercher, ajouter des conditions écrites en phrases, trier, modifier / ajouter / supprimer une ligne, exporter. |
| **Croiser** | Deux tables comparées sur **leurs identifiants** ou sur **des colonnes choisies sur le moment** (ex. « Email » ↔ « E-mail », ou Nom + Date de naissance des deux côtés). Résultat : *dans les deux*, *seulement dans A*, *seulement dans B*, et *informations différentes*. Majuscules, accents, espaces et tirets ne gênent pas la comparaison. |
| **Nettoyer** | Doublons, espaces, écriture des identifiants, dates, majuscules, valeurs vides, remplacements ; toujours un aperçu avant d’appliquer. Fusionner plusieurs tables. |
| **Statistiques** | Analyse automatique : identifiants vides, en double ou mal écrits (selon leur type), identifiants abîmés par Excel (1,09E+17), même personne sous plusieurs identifiants, dates impossibles, montants anormaux, colonnes peu remplies, valeurs écrites de plusieurs façons, répartitions. Chaque constat a un bouton pour voir les lignes ou corriger. |
| **Recherche globale** | Barre en haut : tapez un identifiant ou un nom pour voir dans quelles tables la ligne apparaît, où elle est absente et ce qui diffère. |
| **Fichiers** | Bibliothèque de tous les fichiers envoyés, et outils sans créer de table : convertir, fusionner, découper, choisir les colonnes, trier, enlever les doublons. |
| **Colonnes** | Ajouter, renommer, réordonner, supprimer, diviser, joindre, colonnes calculées ; **changer l’identifiant** de la table. |
| **Modifier comme Excel** | Cases modifiables, copier-coller avec Excel, remplir vers le bas, rechercher / remplacer, **Ctrl+Z**. |
| **Corbeille, historique** | Rien n’est supprimé pour de bon pendant 30 jours ; chaque modification peut être annulée. |
| **Utilisateurs** | Invitations par e-mail. Rôles : **Administrateur**, **Agent** (importer, modifier), **Lecteur** (consulter, exporter). |
| **Mon organisation** | Nom, langue, utilisation (lignes, stockage) par rapport aux limites, suppression de l’espace. |
| **Plateforme** | Réservé à l’exploitant : liste des organisations, utilisation, limites, suspension, suppression. |

---

## Essayer sur un PC

1. Installer **Node.js 22** ou plus récent : https://nodejs.org
2. Dans le dossier `sahl` :
   ```
   npm install
   npm start
   ```
3. Ouvrir **http://localhost:3000**, cliquer « Créer un espace ».

Sans serveur e-mail configuré, les e-mails (confirmation, invitation, mot de passe oublié) sont écrits dans `data/outbox/` et leur lien s’affiche dans la console : ouvrez ce lien pour confirmer le compte.

Tests automatiques : `npm test`.

---

## Mettre le service en ligne

### Ce qu’il faut
- Un serveur Linux (2 Go de mémoire minimum, 4 Go conseillés ; disque selon le volume de fichiers).
- Un **nom de domaine** pointant vers le serveur (le certificat HTTPS est obtenu automatiquement).
- Un compte **SMTP** pour envoyer les e-mails (fournisseur e-mail, ou serveur de l’organisation).

### Installation
```
# 1. Installer Docker
curl -fsSL https://get.docker.com | sh

# 2. Copier le dossier sahl sur le serveur, puis :
cd sahl
cp .env.example .env
nano .env          # domaine, SMTP, PLATFORM_ADMINS…

# 3. Démarrer
docker compose up -d --build
```
Ouvrez `https://votre-domaine`, créez votre propre organisation avec l’e-mail indiqué dans `PLATFORM_ADMINS` : vous verrez la page **Plateforme**.

Avant d’ouvrir au public, complétez les modèles **`public/legal/terms.html`** et **`public/legal/privacy.html`** (nom de l’exploitant, contact, pays d’hébergement). Ils sont liés depuis la page d’inscription.

### Pare-feu
Seuls les ports 80 et 443 doivent être ouverts (plus SSH pour l’administration).

### Sauvegardes
- Chaque nuit, chaque organisation reçoit une copie de sa base (visible et téléchargeable dans **Sauvegardes**) ; la base de la plateforme (comptes) est aussi copiée.
- Copie complète de tout le serveur, application en marche :
  ```
  docker compose exec app node server/backup.js
  ```
  Elle va dans `/data/manual-backups/<date>/`. Copiez régulièrement le volume `sahl-data` **hors du serveur** (autre machine, stockage externe).

### Mot de passe perdu
Normalement : lien « Mot de passe oublié » sur la page de connexion. En secours, depuis le serveur :
```
docker compose exec app node server/reset-password.js email@exemple.dz NouveauMotDePasse2026
```

### Mettre à jour
```
docker compose up -d --build
```
Les bases sont mises à niveau automatiquement au démarrage. Une ancienne installation à une seule organisation (fichier `data/sahl.db`) devient l’organisation n° 1 ; ses utilisateurs se connectent avec `nomutilisateur@local.invalid` (changez ensuite leur e-mail dans **Mon compte**).

### Surveillance
- `GET /healthz` répond `{"ok":1}` quand le service fonctionne.
- Un journal d’accès JSON (une ligne par requête, sans données personnelles) sort sur la console : `docker compose logs -f app`.

---

## Sécurité et données personnelles

- **Séparation des organisations** : une base SQLite et un dossier par organisation ; chaque requête est liée à l’organisation de l’utilisateur connecté.
- Mots de passe chiffrés (scrypt), sessions stockées sous forme de hash, cookies HttpOnly + SameSite=Strict + Secure, protection CSRF, en-têtes de sécurité (CSP), limitation du nombre de requêtes, blocage après 5 mots de passe faux.
- Adresse e-mail confirmée avant tout accès aux données ; liens à usage unique et à durée limitée (confirmation, invitation, réinitialisation).
- Journal des actions par organisation, corbeille de 30 jours, annulation des modifications.
- **Loi algérienne 18-07** : chaque organisation reste responsable du traitement de ses fichiers ; l’exploitant est sous-traitant. Selon la nature des données, une déclaration ou autorisation auprès de l’**ANPDP** peut être nécessaire avant de traiter des données personnelles ; l’hébergement en Algérie est recommandé pour des données sensibles. Adaptez les pages légales en conséquence.

---

## Réglages (fichier `.env`)

| Variable | Rôle | Défaut |
|---|---|---|
| `DOMAIN` | Nom de domaine (Docker / Caddy) | — |
| `APP_URL` | Adresse publique, utilisée dans les liens des e-mails | `http://localhost:3000` |
| `APP_NAME` | Nom affiché | `Sahl` |
| `PLATFORM_ADMINS` | E-mails des exploitants (page Plateforme), séparés par des virgules | — |
| `SIGNUP_OPEN` | `1` inscription libre ; `0` plus de nouvelles organisations (les organisations existantes invitent toujours leurs collègues) | `1` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Serveur d’envoi des e-mails ; sans `SMTP_HOST`, les e-mails vont dans `data/outbox/` | — |
| `MAIL_FROM` | Expéditeur des e-mails | `SMTP_USER` |
| `DEFAULT_QUOTA_MB`, `DEFAULT_QUOTA_ROWS` | Limites d’une nouvelle organisation (modifiables ensuite) | `2048`, `3000000` |
| `MAX_UPLOAD_MB` | Taille maximale d’un fichier envoyé | `300` |
| `SESSION_HOURS` | Durée d’une connexion | `10` |
| `TRASH_DAYS` | Durée de la corbeille | `30` |
| `BACKUP_KEEP` | Nombre de sauvegardes nocturnes gardées par organisation | `30` |
| `MANUAL_BACKUP_KEEP` | Nombre de copies complètes gardées (`backup.js`) | `10` |
| `API_RATE` | Requêtes par minute et par utilisateur | `600` |
| `ACCESS_LOG` | `0` pour couper le journal d’accès | `1` |
| `MAX_OPEN_ORGS` | Bases d’organisations ouvertes en même temps | `200` |
| `TRUST_PROXY`, `COOKIE_SECURE` | Derrière HTTPS (déjà réglés dans docker-compose) | — |
| `DATA_DIR`, `PORT` | Dossier des données, port | `./data`, `3000` |

---

## Technique

Node.js 22 (SQLite intégré `node:sqlite`), Express 5, SheetJS (xlsx-js-style) pour lire et écrire les fichiers, nodemailer pour les e-mails, interface en JavaScript sans framework. Les imports et les outils sur les fichiers tournent dans des threads séparés pour que le serveur reste réactif avec de gros fichiers.

```
server/   index.js (API), auth.js (comptes, organisations), platform.js, db.js, insights.js, mailer.js, workers
public/   index.html, app.js, i18n.js (FR / AR / EN), app.css, legal/
test/     tests automatiques (npm test)
```
Taille : une organisation gère sans difficulté plusieurs millions de lignes. Au-delà de quelques centaines d’organisations actives, prévoir plusieurs serveurs ou une base PostgreSQL.
