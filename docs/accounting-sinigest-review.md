# Accounting / SiniGest — revue des branches locales

Le moteur Accounting et la capacité Swiss QR sont implémentés. SiniGest conserve
son métier et ses écrans. Le lot est local, sans push ni déploiement.

## Lire les commits Registry

Branche `codex/align-accounting-sinigest-20261203`, base `8dcd51e`.

| Commit    | Changement à relire                                                             |
| --------- | ------------------------------------------------------------------------------- |
| `0f165f9` | Contrats et décisions approuvées, limites de cette livraison.                   |
| `ca43d9f` | Minutes exactes, remises, politique d’arrondi et montants émis figés.           |
| `a4b6db7` | Clients contacts avec UUID, sans compte ; reçu d’envoi composé avec token.      |
| `2106611` | Capacité Swiss QR installable, dépendances, notices et exemple showroom.        |
| `91ce01e` | Validation QR et saisie des remises décimales.                                  |
| `ff468f8` | Quantités de l’hôte conservées, refus des montants hors précision entière sûre. |
| `890b2e3` | Unités libres complètes de 64 caractères conservées.                            |

Les contrats figurent dans [Accounting](accounting.md), [Swiss QR](accounting-swiss-qr.md)
et [la spécification Plugins](../openspec/specs/plugins/spec.md). Les besoins propres
à SiniGest restent dans son adaptateur : aucun plugin Prestations, connecteur
Accounting/Customers optionnel, transport CAMT/bLink/EBICS ou sélecteur Bexio par
client n’a été ajouté.

## Reprise SiniGest

Branche `codex/sinigest-native-invoicing-20261203`, HEAD
`2ae04bb45b6757bb0daa99807b19425333a4aa14`, basée sur WORKFLOW
`991b71bda31ac3e35152f6dc69e701ce04797c63`. WORKFLOW a reçu le lot et les instructions
d’intégration. Son checkout original n’a pas été modifié par ce travail.

L’ordre des commits est `7970959`, `f6c121f`, `64caca7`, `c4d5483`, `2ae04bb`.
Le point d’entrée dans ce dépôt est `docs/recipes/2026-12-03-accounting.md`.
La source distribuée installée est le SHA Registry `890b2e37ffc588754d031f0612d5356cde7ed91f`.
La remise globale existante de WORKFLOW est réutilisée. La seule migration ajoutée
suit ses deux migrations du 3 décembre ; aucune migration réelle n’a été appliquée.

## Vérifications et limites

Registry : check complet sans avertissement ni erreur, build de production,
quatre suites de modèles, trois suites PostgreSQL, parcours Offers/Invoices et
QR sur mobile. Installation shadcn nommée et compilation TypeScript d’un vrai
consommateur jetable. Les reprises ciblées couvrent la dernière compatibilité des
unités et la saisie décimale. La construction émet les avertissements existants
sur les directives `use client` du showroom.

SiniGest : 37 cas unitaires/intégration et 16 scénarios Chromium distincts passent,
avec reprises ciblées après corrections. Build de production, PostgreSQL/MinIO
jetables et transport mail fictif. Le PDF émis de 3414.05 CHF est identique entre
SQL et S3 ; ses deux pages et son QR décodé indépendamment sont vérifiés.
Les revues de contrats et conventions ont été corrigées puis vérifiées.

L’inventaire central est préparé sur `codex/accounting-consumers-20261203` dans
Forge Specs. SiniGest est adopté localement ; Template et le site Corner inspectés
ne contiennent pas ce moteur Registry. Les consommateurs non inspectés restent
à revoir, sans prétendre à une adoption globale ou à un déploiement.

Avant usage réel : vérifier identité, IBAN et démarrage de numérotation, appliquer
la migration dans le processus de livraison autorisé, puis valider officiellement
et physiquement le QR. Aucun paiement test ne doit être envoyé. L’interface
SiniGest de ce lot ne crée ni avoir ni seconde facture sur le même projet.
