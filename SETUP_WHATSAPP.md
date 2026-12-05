# Configuration WhatsApp Cloud API

Ce guide connecte MARYLINE CRM à l’API officielle WhatsApp Cloud API de Meta. Il faut un compte Meta développeur, un projet Supabase et le domaine Vercel du CRM. Les clés restent dans les variables d’environnement : ne les colle jamais dans une conversation, un ticket ou le code.

## Montrer la démo avant de configurer WhatsApp

1. Sur un déploiement Vercel de production sans configuration complète Meta et Supabase pour WhatsApp, `/whatsapp` affiche automatiquement la démo au lieu du message « WhatsApp n’est pas encore configuré ». Aucun réglage WhatsApp ou Supabase dédié à WhatsApp n’est requis pour montrer cet écran.
2. Pour l’activer explicitement sur un environnement (par exemple l’aperçu d’une branche), règle `WHATSAPP_DEMO_MODE=true`. `WHATSAPP_DEMO_MODE=false` désactive la démo automatique.
3. La démo fournit deux clients fictifs : une fenêtre de réponse ouverte et une fenêtre fermée. Tu peux simuler un message entrant, envoyer un texte ou enregistrer un vocal, créer/modifier une commande et programmer/annuler un message. Le bouton de test du planificateur simule l’heure d’exécution.
4. Les interactions de démonstration (textes, enregistrements vocaux, commandes, rappels et programmations) restent dans la mémoire de la page ouverte et ne contactent jamais Meta ni les tables WhatsApp de Supabase. Elles disparaissent au rechargement. Le quota initial et le vocal d’exemple sont fictifs. La connexion habituelle au CRM reste obligatoire.

La démo permet de présenter l’interface, mais ne teste ni le webhook réel, ni la connexion Supabase, ni l’acceptation des formats audio par Meta. Une fois les identifiants Meta configurés, l’intégration réelle prend automatiquement le relais, sauf si `WHATSAPP_DEMO_MODE=true` est explicitement conservé.

## 1. Préparer WhatsApp chez Meta

1. Connecte-toi à [Meta for Developers](https://developers.facebook.com/) et crée une application de type **Business**.
2. Ajoute le produit **WhatsApp**, puis ouvre **API Setup**.
3. Pour commencer, utilise le numéro de test Meta et ajoute ton numéro personnel à la liste des destinataires de test. Meta fournit un jeton temporaire et un **Phone Number ID**. Le jeton de test peut expirer ; pour une utilisation durable, configure un jeton de production dans Business Manager avec les permissions WhatsApp nécessaires.
4. Dans les paramètres de base de l’application Meta, récupère **App Secret**. Dans **WhatsApp → Configuration → Webhooks**, configure :
   - URL de rappel : `https://TON-DOMAINE-VERCEL/api/whatsapp`
   - Jeton de vérification : choisis toi-même une valeur longue et aléatoire ; ce sera `WHATSAPP_VERIFY_TOKEN`.
5. Termine la vérification du webhook, puis abonne l’application au champ **messages**. Meta enverra alors à cette adresse les messages entrants et les mises à jour de statut.

## 2. Ajouter les variables locales et Vercel

Pour le développement local, copie `.env.example` vers `marylin-crm/.env.local`. Dans Vercel, ouvre **Project → Settings → Environment Variables** et ajoute les mêmes variables pour les environnements utilisés, puis redéploie.

| Variable | Où la trouver / comment la créer |
|---|---|
| `WHATSAPP_ACCESS_TOKEN` | Jeton d’accès donné par Meta pour l’API Cloud. |
| `WHATSAPP_PHONE_NUMBER_ID` | **Phone Number ID** affiché dans **WhatsApp → API Setup** (pas le numéro de téléphone lui-même). |
| `WHATSAPP_API_VERSION` | Version Graph API prise en charge par l’application Meta, par exemple la valeur par défaut indiquée dans `.env.example`. |
| `WHATSAPP_APP_SECRET` | **App Secret** dans les paramètres de base de l’application Meta ; sert à vérifier la signature des webhooks. |
| `WHATSAPP_VERIFY_TOKEN` | La valeur aléatoire choisie à l’étape précédente ; elle doit être identique dans Meta et Vercel. |
| `SUPABASE_URL` | URL du projet, dans **Supabase → Project Settings → API**. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé serveur `service_role` du même projet. **Ne la préfixe pas avec `NEXT_PUBLIC_` et ne l’expose jamais au navigateur.** |
| `SUPABASE_ANON_KEY` | Clé publique `anon` du projet, utilisée par le client Realtime avec des règles RLS. |
| `SUPABASE_JWT_SECRET` | Secret JWT HS256 historique du projet Supabase. Ce CRM signe un jeton Realtime restreint côté serveur ; les clés de signature qui ne partagent pas ce secret ne sont pas prises en charge par cette implémentation. |
| `WHATSAPP_CRON_SECRET` | Valeur longue et aléatoire pour authentifier l’appel du planificateur Supabase décrit à l’étape 5. |

Conserve aussi les variables déjà utilisées par le CRM (`GEMINI_API_KEY`, `N8N_WEBHOOK_SECRET`) si ces fonctions sont activées. Ne copie pas `.env.local` dans Git.

## 3. Créer les tables et activer les protections

Dans **Supabase → SQL Editor**, exécute d’abord `supabase/schema.sql` si le projet Supabase est neuf, puis exécute les migrations WhatsApp dans cet ordre :

1. `supabase/migrations/202612030001_whatsapp_crm.sql`
2. `supabase/migrations/202612030002_whatsapp_realtime_opt_in.sql`
3. `supabase/migrations/202612030003_whatsapp_played_status.sql`
4. `supabase/migrations/202612030004_reclaim_stale_whatsapp_jobs.sql`
5. `supabase/migrations/202612030005_whatsapp_team_reminders.sql`

Elles créent les tables clients, messages, commandes, programmations, compteur mensuel et rappels internes ; activent RLS et Realtime ; et créent le bucket privé des vocaux. Les rappels internes apparaissent dans **Relances & tâches** à l’heure prévue et ne contactent pas le client. Les accès de lecture Realtime sont réservés aux jetons de membres du CRM. Les clés serveur ne doivent jamais être copiées dans le navigateur.

## 4. Vérifier la connexion

1. Redéploie après avoir enregistré les variables.
2. Ouvre `/integrations` sur ton domaine. WhatsApp doit afficher **Configuration prête**. Cet indicateur confirme uniquement que les variables requises sont présentes : il ne valide pas à lui seul le jeton Meta, le numéro ni le webhook.
3. Dans les réglages Meta du webhook, vérifie que l’URL est `https://TON-DOMAINE-VERCEL/api/whatsapp`, que le jeton de vérification est identique à `WHATSAPP_VERIFY_TOKEN` et que le champ **messages** est abonné.
4. Ouvre `/whatsapp`, puis envoie un message depuis ton téléphone autorisé vers le numéro de test Meta. Le contact et son message doivent apparaître dans le CRM. L’abonnement Realtime doit indiquer **En direct**.
5. Réponds dans le CRM. L’envoi libre est permis pendant les 24 heures suivant le dernier message du client. Une fois cette fenêtre fermée, le CRM bloque l’envoi : aucun modèle payant n’est utilisé.
6. Vérifie le compteur mensuel dans l’écran WhatsApp. Le CRM avertit à l’approche du seuil et bloque à 1 000 messages sortants pendant le mois.

Les messages envoyés par le CRM aux destinataires de test Meta doivent utiliser un numéro ajouté dans la liste des destinataires de test. Pour tester la réception, écris depuis ce téléphone au numéro de test Meta, pas depuis le CRM.

## 5. Activer les messages programmés (optionnel)

Les programmations nécessitent `WHATSAPP_CRON_SECRET`, Supabase **pg_cron** et **pg_net**, ainsi que l’accès Vault Supabase. Dans SQL Editor, remplace les deux valeurs de remplacement par l’URL Vercel du CRM et la même valeur que `WHATSAPP_CRON_SECRET`, puis exécute :

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(
  'https://TON-DOMAINE-VERCEL',
  'maryline_vercel_base_url',
  'URL du CRM pour le worker WhatsApp'
);

select vault.create_secret(
  'REMPLACER_PAR_WHATSAPP_CRON_SECRET',
  'maryline_whatsapp_cron_secret',
  'Secret d’authentification du worker WhatsApp'
);

select cron.unschedule(jobid)
from cron.job
where jobname = 'maryline-whatsapp-every-minute';

select cron.schedule(
  'maryline-whatsapp-every-minute',
  '* * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'maryline_vercel_base_url'
      ) || '/api/whatsapp/cron',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'maryline_whatsapp_cron_secret'
        ),
        'Content-Type', 'application/json'
      ),
      body := '{}'::jsonb
    );
  $job$
);
```

Ce worker vérifie la fenêtre de 24 h à nouveau au moment de l’envoi : un message qui arrive trop tard échoue au lieu d’être envoyé hors fenêtre. Pour modifier l’URL ou le secret conservé dans Vault, remplace les secrets existants dans **Supabase → Vault** puis redéploie si la variable Vercel a changé.

## Vocaux

Le navigateur enregistre en OGG/Opus lorsqu’il le prend en charge : Meta peut alors envoyer le vocal comme note vocale. Sans ce format, le CRM ne convertit pas l’audio et tente de l’envoyer comme document audio. Meta peut refuser certains formats de document ; dans ce cas, utilise un navigateur qui sait enregistrer en OGG/Opus. Les vocaux reçus sont téléchargés depuis Meta puis archivés dans le bucket Supabase privé.

## Limites à connaître

- Les vrais essais nécessitent un jeton Meta valide, le numéro de test configuré et les migrations SQL exécutées. Cette intégration n’est pas opérationnelle simplement parce que le code est déployé.
- Le jeton temporaire Meta est adapté aux essais et peut expirer.
- La limite de 1 000 est appliquée par le CRM au compteur mensuel associé au Phone Number ID. Le compteur ne remplace pas le tableau de bord de facturation Meta.
- Les envois dont l’issue réseau est inconnue gardent leur réservation de quota afin d’éviter de dépasser la limite.
- Si Supabase met le projet en pause ou si Meta/Vercel est indisponible, le webhook ou le planificateur ne peut pas traiter les événements pendant cette période.
