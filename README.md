# PlayZone

Marketplace professionnelle de réservation de terrains de sport au Maroc.
PlayZone réunit trois espaces : le catalogue public pour les joueurs, un portail
complet pour les gérants d'établissements et une administration de plateforme.

L'interface est en français par défaut, les montants sont en **MAD** et les
données de démonstration sont clairement signalées.

---

## Fonctionnalités

### Espace client

- Accueil, recherche par ville, sport, date, prix et équipements.
- Catalogue `/fields`, fiches terrain `/fields/[slug]`, pages ville `/cities/[slug]`.
- Disponibilités et tarifs calculés côté serveur (heures creuses / pointe,
  semaine / week-end, durée du créneau).
- Réservation avec code promo, acompte ou paiement sur place, référence unique,
  page de confirmation.
- Compte client : `/my-bookings`, `/profile`, `/favorites`.
- Inscription / connexion, favoris, notifications in-app, e-mails
  transactionnels (SMTP optionnel).

### Espace gérant (`/owner`)

Tableau de bord, terrains (création / édition), calendrier, réservations,
tarifs, disponibilités et fermetures, clients, encaissements, rapports et
réglages. Les données sont strictement isolées par établissement : un gérant ne
voit que ses propres terrains, réservations et paiements. Les membres du
personnel (`STAFF`) partagent le périmètre du gérant auquel ils sont rattachés.

### Administration (`/admin`)

Vue d'ensemble, clients, vérification des gérants, établissements, réservations,
paiements et commissions, remboursements, promotions, rapports et journal
d'audit, réglages de la plateforme. Les exports CSV sont disponibles pour les
réservations, paiements, clients, gérants et journaux d'audit.

### Moteur de réservation

- Créneaux générés depuis les horaires d'ouverture et les règles de tarification.
- Vérification serveur des conflits, fermetures exceptionnelles et délais de
  réservation.
- Anti-chevauchement à trois niveaux :
  1. verrou consultatif PostgreSQL (`pg_advisory_xact_lock`) par terrain ;
  2. transaction unique pour la création de la réservation, du hold et du
     paiement ;
  3. trigger PL/pgSQL `playzone_prevent_booking_overlap` + contraintes `CHECK`
     dans la migration.
- Holds avec expiration, libération automatique des créneaux non payés.
- Calcul monétaire en centimes entiers, stockage `Decimal(10,2)` avec devise
  explicite.
- Webhooks de paiement vérifiés et idempotents (contrainte unique
  `provider + eventId`).
- Règles d'annulation, remboursements et commissions calculées côté serveur.

---

## Stack technique

| Domaine        | Choix                                                          |
| -------------- | -------------------------------------------------------------- |
| Framework      | Next.js 15.5 (App Router), React 19, TypeScript strict         |
| Style          | Tailwind CSS 4, composants inspirés de shadcn/ui, Radix UI     |
| Base de données| PostgreSQL en production, PGlite embarqué pour la démo locale  |
| ORM            | Prisma 6 avec adaptateur PGlite en local                       |
| Authentification | Auth.js v5 (sessions JWT, provider credentials, bcrypt)      |
| Validation     | Zod + React Hook Form                                          |
| Paiements      | Abstraction `PaymentAdapter` : Simulated / Stripe              |
| E-mails        | Nodemailer (SMTP) avec journalisation de repli                 |
| Tests          | Vitest (unitaire + intégration), Playwright (e2e)              |

---

## Démarrage rapide (démo locale, sans PostgreSQL)

Prérequis : **Node.js 20+**, npm. Aucun serveur de base de données n'est requis.

```bash
npm install
cp .env.example .env        # Windows : copy .env.example .env
```

Dans `.env`, activez la base embarquée PGlite :

```dotenv
PGLITE_DATA_DIR=".data/playzone"
```

Puis initialisez la base et lancez l'application :

```bash
npm run db:init     # applique le schéma + les données de démonstration
npm run dev         # http://localhost:3000
```

> `PGLITE_DATA_DIR` est un mode démonstration mono-processus. Arrêtez le serveur
> (`npm run dev`) avant `db:init`, `db:seed` ou `db:reset`, sinon le verrou du
> répertoire PGlite empêchera l'opération.

### Comptes de démonstration

Mot de passe commun : **`PlayZone123!`**

| Rôle        | Adresse e-mail        | Accès                    |
| ----------- | --------------------- | ------------------------ |
| Super admin | `admin@playzone.ma`   | `/admin`                 |
| Gérant      | `owner@playzone.ma`   | `/owner`                 |
| Gérant      | `owner2@playzone.ma`  | `/owner`                 |
| Gérant en attente | `owner3@playzone.ma` | `/owner` (vérification requise) |
| Personnel   | `staff@playzone.ma`   | `/owner`                 |
| Client      | `client@playzone.ma`  | `/`, `/my-bookings`      |
| Client      | `client2@playzone.ma` | `/`, `/my-bookings`      |
| Client      | `client3@playzone.ma` | `/`, `/my-bookings`      |

Codes promotionnels de démonstration : `WELCOME10`, `PADEL50`, `WEEKEND15`.

Les établissements, terrains, avis et réservations du seed sont fictifs
(`isDemo = true`) et doivent rester identifiés comme tels.

### Réinitialiser la démo

```bash
# Serveur arrêté au préalable
npm run db:reset
```

Cette commande supprime le répertoire PGlite, rejoue la migration et recharge le
seed.

---

## Production PostgreSQL

1. Créez une base PostgreSQL et renseignez `DATABASE_URL`.
2. **Supprimez** `PGLITE_DATA_DIR` de l'environnement (ou commentez-la dans
   `.env`).
3. Appliquez les migrations :

```bash
npx prisma migrate deploy
# ou
npm run db:deploy
```

4. Construisez et démarrez :

```bash
npm run build
npm run start
```

5. Facultatif : chargez les données de démonstration avec `npm run db:seed`.
   Ne le faites pas sur une base de production réelle.

La migration crée le trigger et les contraintes d'intégrité. Elle doit être
appliquée par un rôle disposant des droits de création de fonctions et de
triggers.

### Variables d'environnement

Le fichier `.env.example` documente toutes les variables. Les principales :

| Variable | Requis | Description |
| -------- | ------ | ----------- |
| `DATABASE_URL` | Oui (PostgreSQL) | URL de connexion utilisée par Prisma CLI et en production. |
| `PGLITE_DATA_DIR` | Non | Chemin de la base embarquée de démo. À retirer en production. |
| `AUTH_SECRET` | Oui | Secret de signature des sessions Auth.js. |
| `AUTH_TRUST_HOST` | Recommandé | Nécessaire derrière un proxy / en production. |
| `NEXT_PUBLIC_APP_URL` | Oui | URL publique, utilisée dans les liens de paiement et d'e-mail. |
| `DEFAULT_CURRENCY` | Non | Devise par défaut (`MAD`). |
| `DEFAULT_TIMEZONE` | Non | Fuseau par défaut (`Africa/Casablanca`). |
| `PAYMENT_PROVIDER` | Oui | `simulated` ou `stripe`. |
| `PAYMENT_WEBHOOK_SECRET` | Oui en prod | Secret HMAC du prestataire simulé. |
| `STRIPE_SECRET_KEY` | Stripe | Clé secrète Stripe (`sk_...`). |
| `STRIPE_WEBHOOK_SECRET` | Stripe | Secret de signature des webhooks Stripe. |
| `SMTP_HOST` … `SMTP_FROM` | Non | Envoi réel des e-mails. Sans hôte, les messages sont journalisés. |
| `CRON_SECRET` | Oui en prod | Protège `/api/cron/expire-holds`. |
| `UPLOAD_DIR` | Non | Répertoire des images téléversées (démo / serveur unique). |

Générez les secrets avec `npx auth secret`, `openssl rand -hex 32` ou un
gestionnaire de secrets.

---

## Paiements et e-mails : simulation vs production

### Paiement simulé (par défaut)

Avec `PAYMENT_PROVIDER="simulated"` et sans clé Stripe :

- aucun argent réel n'est débité ;
- les paiements carte sont marqués **simulés** dans l'interface et les
  journaux d'audit ;
- les webhooks sont signés en HMAC SHA-256 avec `PAYMENT_WEBHOOK_SECRET` ;
- l'URL de webhook est `POST /api/payments/webhook` et traite l'événement
  `payment.paid`, `payment.failed` ou `refund.processed`.

Exemple de signature :

```bash
# corps JSON exact envoyé dans la requête
signature="sha256=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$PAYMENT_WEBHOOK_SECRET" -r | cut -d' ' -f1)"
```

### Stripe (intégration réelle, non testée sans clés)

Avec `PAYMENT_PROVIDER="stripe"`, `STRIPE_SECRET_KEY` et
`STRIPE_WEBHOOK_SECRET` :

- création de sessions Stripe Checkout ;
- vérification de la signature `Stripe-Signature` ;
- remboursements via l'API Stripe.

L'adaptateur Stripe est implémenté mais **n'a pas été exécuté contre un compte
Stripe réel** dans cet environnement. Il nécessite des clés de test et une URL
de webhook publique (par exemple via `stripe listen --forward-to
localhost:3000/api/payments/webhook`).

### E-mails

- Sans `SMTP_HOST`, aucun e-mail n'est réellement envoyé : le contenu est
  enregistré dans les notifications et les échecs sont journalisés.
- Avec SMTP, la confirmation de réservation, l'annulation et les notifications
  gérant sont envoyées via Nodemailer.

---

## Tâches planifiées

`POST /api/cron/expire-holds` libère les holds expirés. Protégez l'appel :

```bash
curl -X POST https://votre-domaine/api/cron/expire-holds \
  -H "Authorization: Bearer $CRON_SECRET"
```

Un en-tête `x-cron-secret` est également accepté. En développement sans
`CRON_SECRET`, l'appel est autorisé ; en production, l'absence de secret
renvoie `503`.

---

## Scripts

| Commande | Description |
| -------- | ----------- |
| `npm run dev` | Serveur de développement Next.js. |
| `npm run build` | `prisma generate` puis build de production. |
| `npm run start` | Serveur de production. |
| `npm run typecheck` | Vérification TypeScript stricte. |
| `npm run lint` | ESLint (zéro avertissement attendu). |
| `npm test` | Tests Vitest unitaires et d'intégration. |
| `npm run test:e2e` | Tests Playwright (installez d'abord les navigateurs). |
| `npm run db:init` | Applique le schéma et le seed (PGlite ou PostgreSQL). |
| `npm run db:seed` | Recharge les données de démonstration. |
| `npm run db:reset` | Supprime la base PGlite puis réinitialise et re-seed. |
| `npm run db:deploy` | `prisma migrate deploy` pour PostgreSQL. |
| `npm run db:studio` | Ouvre Prisma Studio. |

### Tests end-to-end

```bash
npx playwright install chromium
npm run test:e2e
```

Playwright démarre automatiquement `npm run dev` sur le port 3000 (sauf si
`PLAYWRIGHT_BASE_URL` / `PLAYWRIGHT_SKIP_SERVER` sont définis). La base doit être
initialisée et seedée au préalable : les scénarios couvrent le catalogue
public, la connexion client avec un compte de démonstration et la navigation
mobile.

---

## Structure du projet

```
prisma/
  schema.prisma              modèles, enums et index
  migrations/0001_init/      SQL, trigger anti-chevauchement, contraintes CHECK
  seed.ts                    données de démonstration
scripts/
  db-init.ts                 migration + seed (PGlite ou PostgreSQL)
  db-reset.ts                remise à zéro locale
src/
  actions/                   Server Actions (auth, client, gérant, admin)
  app/
    (site)/                  catalogue, réservation, espace client
    (auth)/                  connexion, inscription
    owner/                   portail gérant
    admin/                   administration
    api/                     availability, quote, bookings, webhooks, export, cron
  components/                UI, catalogue, réservation, tableaux de bord
  lib/
    booking/                 disponibilités, tarifs, holds, service transactionnel
    payments/                adaptateurs et traitement des webhooks
    auth.ts / guards.ts      Auth.js et autorisations serveur
    db.ts / db-factory.ts    client Prisma (PGlite ou PostgreSQL)
tests/
  unit/                      tarifs, coupons, disponibilités, paiements
  integration/               intégrité transactionnelle sur PGlite
  e2e/                       parcours publics Playwright
```

Les routes `/owner` et `/admin` vérifient le rôle côté serveur à chaque requête.
Un utilisateur non autorisé est redirigé ou reçoit une réponse `403` ; les
identifiants de ressources sont toujours recoupés avec le périmètre du gérant.

---

## Hydratation et extensions navigateur

Si la console affiche un avertissement du type « A tree hydrated but some
attributes of the server rendered HTML didn't match », vérifiez d'abord les
attributs cités :

- `bis_skin_checked` — injecté par les protections web Bitdefender / Avast / AVG ;
- `__processed_<uuid>__` — injecté par certains gestionnaires de mots de passe et
  extensions de confidentialité.

Ces attributs sont ajoutés au DOM **après** l'envoi du HTML serveur mais **avant**
l'hydratation React : ce n'est pas un bug de l'application. Le layout racine
(`src/app/layout.tsx`) les déclare via
`<meta name="react-dom-ignore-attribute">` et active `suppressHydrationWarning`
sur `<body>` pour éviter le bruit, tout en continuant à signaler les vraies
divergences (dates, valeurs aléatoires, formatage de locale).

Pour confirmer la cause, testez en navigation privée avec les extensions
désactivées : l'avertissement disparaît.

---

## Limites connues

- **PGlite** est un mode démonstration local mono-processus ; la production doit
  utiliser PostgreSQL.
- **Stripe** n'est pas validé sans clés et endpoint public.
- **SMTP** n'est pas validé sans serveur de messagerie ; le mode journalisation
  est utilisé par défaut.
- Les téléversements d'images utilisent le système de fichiers local
  (`UPLOAD_DIR`) ; un stockage objet est recommandé pour un déploiement
  multi-instances.
- Les données du seed sont fictives et ne doivent pas être présentées comme de
  vrais établissements.
- L'internationalisation est structurée (dictionnaires français, anglais et
  arabe avec direction RTL) mais seuls les textes de navigation et du hero sont
  traduits ; le reste de l'interface est en français.
