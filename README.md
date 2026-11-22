# FlowControl

Circuit d'approbation des engagements de dépense (bons de commande, factures
fournisseurs, notes de frais, contrats) avec contrôle interne intégré, et un
module d'analyse de données d'audit écrit en Python et en SQL.

Deux parties :

- **L'application** (Next.js, TypeScript, Prisma, SQLite) fait circuler les
  demandes : circuits définis par montant et catégorie, étapes parallèles,
  séparation des tâches, plafonds par rôle, pièces justificatives
  obligatoires, délégations, SLA, piste d'audit chaînée par SHA-256.
- **Le module `analytics/`** (Python + SQL) fait ce que ferait un auditeur
  sur l'extraction de la base : dix tests de détection, une vérification
  indépendante de la piste d'audit et une feuille de travail Excel.

## Les contrôles analytiques

| Test | Moteur | Ce qu'il cherche |
|---|---|---|
| `SPLIT_PURCHASE` | SQL | Même demandeur, même fournisseur, plusieurs demandes en 10 jours, chacune entre 80 % et 100 % d'un seuil, ensemble au-dessus |
| `DUPLICATE_PAYMENT` | SQL | Même fournisseur, même montant, à moins de 90 jours |
| `JUST_BELOW_THRESHOLD` | SQL | Montants à moins de 2 % sous un seuil qui ajoute un approbateur |
| `OFF_HOURS_APPROVAL` | SQL | Décisions entre 21 h et 7 h ou le week-end (heure de Casablanca) |
| `FAST_APPROVAL` | SQL | Demande ≥ 50 000 MAD dont une étape est validée en moins de 10 minutes |
| `REQUESTER_SUPPLIER_AFFINITY` | SQL | Un demandeur porte ≥ 80 % des demandes d'un fournisseur |
| `WAIVED_EVIDENCE` | SQL | Pièce obligatoire remplacée par une justification |
| `BENFORD_FIRST_TWO` | Python | Loi de Benford sur les deux premiers chiffres, seuils MAD de Nigrini |
| `AMOUNT_OUTLIER` | Python | Score z modifié (médiane/MAD) sur le log du montant, par catégorie |
| `SUPPLIER_NEAR_DUPLICATE` | Python | Même fournisseur saisi sous deux orthographes (RapidFuzz) |

Les seuils ne sont pas codés en dur : les requêtes les lisent dans la
configuration des circuits (`WorkflowStage.minAmount`). Changer un circuit
dans l'administration change ce que les tests surveillent.

En plus des constats, chaque exécution produit :

- la comparaison « juste sous / juste au-dessus » de chaque seuil ;
- les tables de Benford (premier chiffre et deux premiers chiffres) ;
- le recalcul complet de la chaîne d'audit par une seconde implémentation,
  en Python, qui ne fait pas confiance à l'application ;
- une feuille de travail Excel (`analytics/out/`) avec une colonne
  « Revue / Conclusion » à remplir.

Les résultats sont stockés dans `AnalyticsRun` / `AnalyticsFinding` et
affichés dans l'écran **Contrôles analytiques** (auditeur et administrateur),
d'où l'on peut aussi relancer les tests.

### Données de démonstration

Le seed Prisma crée 8 demandes, trop peu pour une statistique.
`analytics:simulate` ajoute environ 18 mois d'historique (≈ 1 000 demandes)
qui passent par les circuits réellement configurés, puis y place des
irrégularités connues. Les tests `pytest` vérifient que chacune est retrouvée
et que le bruit reste faible. Tout ce qui est simulé porte un identifiant
`sim_` et un événement `HISTORY_IMPORTED` est ajouté à la piste d'audit.

## Démarrage

Prérequis : [Bun](https://bun.sh) 1.x et Python 3.11+.

```bash
bun install
cp .env.example .env              # DATABASE_URL et SESSION_SECRET (16 caractères minimum)
bun run db:push
bun run db:seed

pip install -r analytics/requirements.txt
bun run analytics:simulate        # historique réaliste + anomalies plantées
bun run analytics:run             # tests, résultats en base, classeur Excel

bun run dev                       # http://localhost:3000
```

Sous Windows, les scripts appellent `py` ; ailleurs `python3`. La variable
`PYTHON_BIN` permet d'imposer un autre interpréteur, y compris pour le bouton
« Lancer les tests » de l'application.

| Script | Rôle |
|---|---|
| `bun run dev` | Serveur de développement |
| `bun run typecheck` / `bun run lint` | Vérifications TypeScript et ESLint |
| `bun run db:push` / `db:seed` | Schéma et données de démonstration |
| `bun run db:sql` | Exporte le schéma en SQL (utilisé par les tests Python) |
| `bun run analytics:simulate -- --reset` | Régénère l'historique simulé |
| `bun run analytics:run` | Exécute les dix tests |
| `bun run analytics:verify` | Recalcule la chaîne d'audit |
| `bun run analytics:test` | Tests `pytest` |

## Comptes de démonstration

Mot de passe commun : `FlowDemo#2024` (données fictives).

| Email | Rôle |
|---|---|
| `admin@flowcontrol.local` | Administrateur (n'approuve rien) |
| `purchasing@flowcontrol.local` | Acheteur |
| `manager.ops@flowcontrol.local` | Responsable de département |
| `controller@flowcontrol.local` | Contrôleur financier |
| `accountant@flowcontrol.local` | Comptable |
| `treasury@flowcontrol.local` | Trésorerie |
| `director@flowcontrol.local` | Directeur général |
| `auditor@flowcontrol.local` | Auditeur interne (lecture seule, contrôles analytiques) |

## Contrôle interne dans le circuit

- **Séparation des tâches** : le créateur ne peut pas approuver sa demande ;
  une même personne ne peut pas valider deux étapes ; paires de rôles
  incompatibles configurables. Chaque tentative bloquée crée une exception
  de contrôle et un événement d'audit.
- **Plafonds** : chaque rôle a un montant maximal ; sans règle, pas
  d'approbation.
- **Version figée** : chaque approbation enregistre le SHA-256 de la version
  exacte du document examiné.
- **Concurrence** : deux approbateurs simultanés ne peuvent pas faire avancer
  la même étape deux fois (compare-and-swap, HTTP 409 pour le second).
- **Piste d'audit** : `hash = SHA-256(seq|prevHash|date|acteur|action|entité|id|détails)`.
  Une ligne modifiée ou supprimée casse la chaîne ; l'application et le
  module Python la vérifient chacun de leur côté.

Détails : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/SECURITY.md](docs/SECURITY.md), [docs/DATABASE.md](docs/DATABASE.md),
[docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Organisation du code

```
analytics/            Python : simulateur, tests, vérification de la chaîne, classeur Excel
  sql/                un fichier .sql par test, métadonnées en en-tête
  tests/              pytest
prisma/               schéma (20 modèles) et seed
src/server/           toute la logique métier (moteur de circuit, RBAC, audit, pont analytics)
src/app/api/          routes HTTP minces : authentification, permission, validation zod
src/components/flowcontrol/  écrans
```

## Limites connues

- SQLite convient à la démonstration ; le schéma est portable vers
  PostgreSQL, mais les requêtes de `analytics/sql/` utilisent des fonctions
  SQLite (`strftime`, `printf`, `json_object`) à adapter.
- Le bouton « Lancer les tests » démarre Python sur le serveur : il faut
  que l'interpréteur et les dépendances y soient installés.
- Les tests TypeScript du moteur de circuit restent à écrire ; seuls les
  contrôles analytiques ont une suite automatisée.
