<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Maryline CRM

CRM commercial pour le suivi des prospects, des commandes et de l’équipe, avec un assistant IA Gemini.

## Base de données et déploiement Vercel

Le CRM utilise Supabase (PostgreSQL) lorsqu’il est déployé sur Vercel. Il ne démarre pas en mode stockage local sur Vercel : les données de démonstration locales ne sont pas importées automatiquement.

1. Crée un projet Supabase.
2. Dans Supabase, ouvre **SQL Editor**, exécute [`supabase/schema.sql`](./supabase/schema.sql), puis copie l’URL du projet et la clé `service_role` depuis les paramètres API.
3. Dans Vercel, ouvre **Project Settings → Environment Variables** et ajoute `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` et `GEMINI_API_KEY`. Ajoute aussi `N8N_WEBHOOK_SECRET` si le webhook n8n est utilisé. Ces secrets doivent rester côté serveur ; ne les ajoute jamais au dépôt GitHub ni au code client.
4. Redéploie le projet Vercel. Ouvre `/setup` pour créer l’espace propriétaire. Si l’espace contient encore les données de démonstration, le formulaire demande une confirmation avant de les remplacer par un espace vide. Cette configuration publique est disponible une seule fois ; après sa validation, le propriétaire et les employés se connectent avec leur prénom et leur PIN. N’ouvre le lien `/setup` qu’au rendez-vous : tant que la première configuration n’est pas faite, quelqu’un d’autre qui trouve ce lien pourrait créer l’espace à sa place.

Avec Supabase, les nouveaux messages vocaux sont enregistrés comme fichiers privés dans le bucket Storage `maryline-team-audio`, créé automatiquement au premier envoi. Les fichiers ne sont pas intégrés en base64 dans l’état JSON du CRM ; la lecture passe par une route serveur protégée par la session du collaborateur.

Sur un poste local, le CRM conserve son mode fichier existant. Copie `.env.example` vers `marylin-crm/.env.local` pour activer Gemini et Supabase en local ; sans configuration Supabase, les données restent dans `marylin-crm/.data/crm-store.json`.

Pour connecter le canal officiel WhatsApp Cloud API, suis le [guide de configuration WhatsApp](./SETUP_WHATSAPP.md). Les variables WhatsApp et les clés Supabase serveur ne doivent jamais être exposées dans le navigateur.

## Développement local

Prérequis : Node.js. Installe les dépendances à la racine avec `npm install`, puis lance `npm run dev`. L’application sera disponible sur http://localhost:3000.
