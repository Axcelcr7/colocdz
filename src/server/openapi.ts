export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ColocDZ API',
    version: '1.0.0',
    description:
      'API RESTful de gestion de dépenses partagées multi-devises (DZD) et de simplification optimale des dettes pour colocataires et groupes étudiants.',
  },
  servers: [{ url: '/', description: 'Serveur courant' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Système'],
        summary: 'Vérification de santé (gestion cold start)',
        responses: { '200': { description: 'Serveur opérationnel' } },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Authentification'],
        summary: 'Inscription d’un nouvel utilisateur',
        responses: {
          '201': { description: 'Compte créé avec token JWT' },
          '409': { description: 'Email déjà utilisé' },
          '422': { description: 'Validation échouée' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Authentification'],
        summary: 'Connexion et génération de JWT (24h)',
        responses: {
          '200': { description: 'Authentifié' },
          '401': { description: 'Identifiants invalides' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Authentification'],
        security: [{ bearerAuth: [] }],
        summary: 'Profil de l’utilisateur connecté',
        responses: { '200': { description: 'Profil retourné' }, '401': { description: 'Non authentifié' } },
      },
    },
    '/api/rates/convert': {
      get: {
        tags: ['Taux de change'],
        security: [{ bearerAuth: [] }],
        summary: 'Convertir une devise vers le DZD via Frankfurter v2 (avec cache SQLite)',
        parameters: [
          { name: 'from', in: 'query', required: true, schema: { type: 'string', example: 'EUR' } },
          { name: 'amount', in: 'query', required: false, schema: { type: 'string', example: '24.00' } },
        ],
        responses: { '200': { description: 'Taux et montant exact en DZD centimes' } },
      },
    },
    '/api/groups': {
      get: {
        tags: ['Groupes'],
        security: [{ bearerAuth: [] }],
        summary: 'Lister les groupes de l’utilisateur connecté',
        responses: { '200': { description: 'Liste des groupes' } },
      },
      post: {
        tags: ['Groupes'],
        security: [{ bearerAuth: [] }],
        summary: 'Créer un nouveau groupe de dépenses',
        responses: { '201': { description: 'Groupe créé' } },
      },
    },
    '/api/groups/{groupId}': {
      get: {
        tags: ['Groupes'],
        security: [{ bearerAuth: [] }],
        summary: 'Détail complet d’un groupe (membres, dépenses, règlements, graphe simplifié)',
        parameters: [{ name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          '200': { description: 'Détail complet' },
          '403': { description: 'Accès refusé (non-membre)' },
          '404': { description: 'Groupe introuvable' },
        },
      },
    },
    '/api/groups/{groupId}/members': {
      post: {
        tags: ['Membres'],
        security: [{ bearerAuth: [] }],
        summary: 'Ajouter un membre au groupe par email',
        parameters: [{ name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '201': { description: 'Membre ajouté' }, '409': { description: 'Déjà membre' } },
      },
    },
    '/api/groups/{groupId}/expenses': {
      post: {
        tags: ['Dépenses'],
        security: [{ bearerAuth: [] }],
        summary: 'Enregistrer une dépense avec arithmétique exacte et conversion devise',
        parameters: [{ name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '201': { description: 'Dépense créée' }, '422': { description: 'Somme des parts invalide' } },
      },
    },
    '/api/groups/{groupId}/expenses/{expenseId}': {
      delete: {
        tags: ['Dépenses'],
        security: [{ bearerAuth: [] }],
        summary: 'Supprimer une dépense (payeur, créateur ou propriétaire du groupe)',
        parameters: [
          { name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'expenseId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Supprimée' }, '403': { description: 'Non autorisé' } },
      },
    },
    '/api/groups/{groupId}/settlements': {
      post: {
        tags: ['Règlements'],
        security: [{ bearerAuth: [] }],
        summary: 'Proposer un règlement (état initial PROPOSE)',
        parameters: [{ name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '201': { description: 'Règlement proposé' } },
      },
    },
    '/api/groups/{groupId}/settlements/{settlementId}/transition': {
      patch: {
        tags: ['Règlements'],
        security: [{ bearerAuth: [] }],
        summary: 'Faire transiter un règlement (PROPOSE -> CONFIRME | ANNULE)',
        parameters: [
          { name: 'groupId', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'settlementId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: {
          '200': { description: 'Transition validée' },
          '403': { description: 'Acteur non autorisé' },
          '409': { description: 'Transition illégale' },
        },
      },
    },
  },
};

export function renderSwaggerHtml(): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <title>ColocDZ — Documentation API (/docs)</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
    <style>
      body { margin: 0; background: #f8fafc; font-family: system-ui, sans-serif; }
      .topbar-banner { background: #0f172a; color: #f8fafc; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
      .topbar-banner a { color: #5eead4; text-decoration: none; font-size: 14px; font-weight: 600; }
    </style>
  </head>
  <body>
    <div class="topbar-banner">
      <strong>ColocDZ API RESTful — Documentation Interactive OpenAPI 3.0</strong>
      <a href="/">← Retour à l'application</a>
    </div>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = () => {
        window.ui = SwaggerUIBundle({
          url: '/api/openapi.json',
          dom_id: '#swagger-ui',
        });
      };
    </script>
  </body>
</html>`;
}
