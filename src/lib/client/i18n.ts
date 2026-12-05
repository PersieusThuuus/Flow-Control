// ============================================================================
// FlowControl — Translation catalogue
//
// French is the source of truth: the application is used in a French-speaking
// finance function, the documentation is French, and amounts are in MAD. The
// English catalogue is typed against the French one, so leaving a key out of
// `en` is a compile error rather than a blank label discovered in production.
//
// Keys are flat and dotted. Placeholders are written {likeThis} and filled by
// `translate`.
// ============================================================================

export type Locale = 'fr' | 'en'

export const LOCALES: Locale[] = ['fr', 'en']
export const DEFAULT_LOCALE: Locale = 'fr'

/** BCP 47 tags handed to Intl for dates, numbers and currency. */
export const INTL_LOCALE: Record<Locale, string> = {
  fr: 'fr-MA',
  en: 'en-GB',
}

const fr = {
  // ------------------------------------------------------------------ common
  'common.actions': 'Actions',
  'common.all': 'Tous',
  'common.back': 'Retour',
  'common.cancel': 'Annuler',
  'common.close': 'Fermer',
  'common.confirm': 'Confirmer',
  'common.error.generic': "L'opération a échoué.",
  'common.error.network': 'Le serveur est injoignable. Réessayez dans un instant.',
  'common.export': 'Exporter',
  'common.filter': 'Filtrer',
  'common.language': 'Langue',
  'common.loading': 'Chargement…',
  'common.none': 'Aucun',
  'common.open': 'Ouvrir',
  'common.refresh': 'Actualiser',
  'common.reset': 'Réinitialiser',
  'common.retry': 'Réessayer',
  'common.save': 'Enregistrer',
  'common.search': 'Rechercher',
  'common.signOut': 'Se déconnecter',
  'common.theme.dark': 'Thème sombre',
  'common.theme.light': 'Thème clair',
  'common.view': 'Consulter',

  // --------------------------------------------------------------- navigation
  'nav.dashboard': 'Tableau de bord',
  'nav.myRequests': 'Mes demandes',
  'nav.approvals': 'À approuver',
  'nav.approvalHistory': 'Mes décisions',
  'nav.delegations': 'Délégations',
  'nav.notifications': 'Notifications',
  'nav.audit': 'Audit interne',
  'nav.analytics': 'Contrôles analytiques',
  'nav.reports': 'Rapports',
  'nav.admin': 'Administration',
  'nav.group.work': 'Activité',
  'nav.group.control': 'Contrôle',
  'nav.group.system': 'Paramétrage',

  // -------------------------------------------------------------------- shell
  'shell.tagline': 'Engagements · approbations · audit',
  'shell.signedInAs': 'Session ouverte',
  'shell.openMenu': 'Ouvrir le menu de navigation',
  'shell.navigation': 'Navigation principale',
  'shell.account': 'Menu du compte',
  'shell.notifications.unreadCount': '{count} non lues',
  'shell.notifications.empty': 'Aucune notification.',
  'shell.notifications.viewAll': 'Voir toutes les notifications',
  'shell.footer.left': 'FlowControl · contrôle des engagements',
  'shell.footer.right': 'Usage interne. Chaque décision est enregistrée.',
  'shell.commandHint': 'Rechercher',

  // ------------------------------------------------------------ command menu
  'cmd.placeholder': 'Rechercher un écran ou une demande…',
  'cmd.empty': 'Aucun résultat.',
  'cmd.group.navigation': 'Aller à',
  'cmd.group.requests': 'Demandes',
  'cmd.group.preferences': 'Préférences',
  'cmd.searching': 'Recherche…',
  'cmd.hint.navigate': 'naviguer',
  'cmd.hint.select': 'ouvrir',
  'cmd.hint.close': 'fermer',

  // -------------------------------------------------------------------- login
  'login.title': 'Connexion',
  'login.subtitle':
    'Utilisez votre compte professionnel. Après plusieurs échecs, le compte est bloqué 15 minutes.',
  'login.email': 'Adresse e-mail',
  'login.password': 'Mot de passe',
  'login.submit': 'Se connecter',
  'login.brand.pitch':
    "Chaque engagement de dépense suit un circuit défini : le justificatif, l'approbateur et la trace d'audit restent attachés à la demande.",
  'login.brand.feature1': 'Les droits suivent les responsabilités de chaque rôle',
  'login.brand.feature2': 'Plafonds et séparation des tâches appliqués côté serveur',
  'login.brand.feature3': "Chaque décision est scellée dans la piste d'audit",
  'login.brand.disclaimer':
    "Les approbations servent la traçabilité interne. Ce ne sont pas des signatures électroniques qualifiées.",
  'login.demo.title': 'Comptes de démonstration',
  'login.demo.description': 'Choisissez un rôle pour pré-remplir le formulaire.',
  'login.demo.password': 'Mot de passe commun',
  'login.footer.note': 'Les tentatives de connexion sont journalisées.',

  // ---------------------------------------------------------------- dashboard
  'dash.welcome': 'Bonjour {name}',
  'dash.scope.global': "Vue d'ensemble — tous les départements.",
  'dash.scope.scoped': 'Les demandes qui relèvent de votre périmètre.',
  'dash.unavailable': 'Tableau de bord indisponible',
  'dash.kpi.total': 'Demandes',
  'dash.kpi.total.hint': '{amount} cumulés',
  'dash.kpi.inReview': 'En cours de revue',
  'dash.kpi.inReview.hint': '{count} en attente de votre décision',
  'dash.kpi.approved': 'Approuvées',
  'dash.kpi.approved.hint': "Taux d'approbation {rate}",
  'dash.kpi.rejected': 'Rejetées',
  'dash.kpi.rejected.hint': 'Taux de rejet {rate}',
  'dash.kpi.overdue': 'Hors délai',
  'dash.kpi.overdue.hint': 'Étapes au-delà du délai cible',
  'dash.kpi.avgTime': 'Délai moyen',
  'dash.kpi.avgTime.hint': "Du dépôt à l'approbation finale",
  'dash.kpi.returned': 'Retournées',
  'dash.kpi.returned.hint': 'En attente de correction',
  'dash.kpi.drafts': 'Brouillons',
  'dash.kpi.drafts.hint': 'Pas encore soumis',
  'dash.pending.title': 'En attente de votre décision',
  'dash.pending.description': "Demandes dont l'étape courante vous est assignée.",
  'dash.pending.meta': 'Étape {stage} · en attente depuis {since}',
  'dash.pending.badge': 'À traiter',
  'dash.chart.byDept.title': 'Demandes par département',
  'dash.chart.byDept.description': 'Volume des demandes visibles, par département émetteur.',
  'dash.chart.monthly.title': 'Volume mensuel',
  'dash.chart.monthly.description': 'Dépôts et approbations sur les six derniers mois.',
  'dash.chart.total': 'Déposées',
  'dash.chart.approved': 'Approuvées',
  'dash.bottleneck.title': 'Goulots du circuit',
  'dash.bottleneck.description': "Temps d'attente moyen par étape, la plus lente en tête.",
  'dash.bottleneck.empty': 'Pas encore de données par étape',
  'dash.bottleneck.emptyHint': 'Les temps apparaissent dès que les approbations circulent.',
  'dash.activity.title': 'Activité récente',
  'dash.activity.description': "Derniers événements enregistrés dans la piste d'audit.",
  'dash.activity.restricted': "Piste d'audit non accessible",
  'dash.activity.restrictedHint': "Votre rôle suit l'activité depuis les listes de demandes.",
  'dash.activity.by': 'par {name}',
  'dash.activity.system': '(système)',
  'dash.activity.hash': 'empreinte {hash}',

  // ---------------------------------------------------------- document status
  'status.doc.DRAFT': 'Brouillon',
  'status.doc.IN_REVIEW': 'En revue',
  'status.doc.APPROVED': 'Approuvée',
  'status.doc.REJECTED': 'Rejetée',
  'status.doc.RETURNED': 'Retournée',
  'status.doc.CANCELLED': 'Annulée',

  'status.instance.IN_PROGRESS': 'En cours',
  'status.instance.APPROVED': 'Approuvée',
  'status.instance.REJECTED': 'Rejetée',
  'status.instance.RETURNED_FOR_CORRECTION': 'Retournée pour correction',
  'status.instance.CANCELLED': 'Annulée',
  'status.instance.SUSPENDED': 'Suspendue',

  'severity.LOW': 'Faible',
  'severity.MEDIUM': 'Moyenne',
  'severity.HIGH': 'Élevée',
  'severity.CRITICAL': 'Critique',

  'action.APPROVE': 'Approuvée',
  'action.REJECT': 'Rejetée',
  'action.RETURN_FOR_CORRECTION': 'Retournée',
  'action.COMMENT': 'Commentaire',

  // ------------------------------------------------------------------- roles
  'role.SUPER_ADMIN': 'Administrateur',
  'role.PURCHASING': 'Achats',
  'role.DEPT_MANAGER': 'Responsable de département',
  'role.FIN_CONTROLLER': 'Contrôleur financier',
  'role.ACCOUNTANT': 'Comptable',
  'role.TREASURY': 'Trésorerie',
  'role.GENERAL_DIRECTOR': 'Directeur général',
  'role.INTERNAL_AUDITOR': 'Auditeur interne',

  // -------------------------------------------------------- control exceptions
  'exception.SOD_SELF_APPROVAL': 'Séparation des tâches — auto-approbation',
  'exception.SOD_ROLE_PAIR': 'Séparation des tâches — rôles incompatibles',
  'exception.SOD_MULTI_STAGE': 'Séparation des tâches — deux étapes par la même personne',
  'exception.THRESHOLD_BREACH': "Plafond d'approbation dépassé",
  'exception.OVERDUE_STAGE': "Étape d'approbation hors délai",
  'exception.REPEATED_RETURN': 'Retours répétés',
  'exception.REPEATED_REJECTION': 'Rejets répétés',
  'exception.FAST_TRACK_SEQUENCE': 'Approbation anormalement rapide',
  'exception.MISSING_EVIDENCE': 'Pièce justificative manquante',
  'exception.UNAUTHORIZED_ACCESS': 'Tentative d’accès non autorisée',

  // ---------------------------------------------------------------- time ago
  'time.justNow': "à l'instant",
  'time.minutes': 'il y a {count} min',
  'time.hours': 'il y a {count} h',
  'time.days': 'il y a {count} j',
} as const

export type TranslationKey = keyof typeof fr

const en: Record<TranslationKey, string> = {
  'common.actions': 'Actions',
  'common.all': 'All',
  'common.back': 'Back',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.confirm': 'Confirm',
  'common.error.generic': 'The operation failed.',
  'common.error.network': 'The server is unreachable. Please try again.',
  'common.export': 'Export',
  'common.filter': 'Filter',
  'common.language': 'Language',
  'common.loading': 'Loading…',
  'common.none': 'None',
  'common.open': 'Open',
  'common.refresh': 'Refresh',
  'common.reset': 'Reset',
  'common.retry': 'Retry',
  'common.save': 'Save',
  'common.search': 'Search',
  'common.signOut': 'Sign out',
  'common.theme.dark': 'Dark theme',
  'common.theme.light': 'Light theme',
  'common.view': 'View',

  'nav.dashboard': 'Dashboard',
  'nav.myRequests': 'My requests',
  'nav.approvals': 'To approve',
  'nav.approvalHistory': 'My decisions',
  'nav.delegations': 'Delegations',
  'nav.notifications': 'Notifications',
  'nav.audit': 'Internal audit',
  'nav.analytics': 'Control analytics',
  'nav.reports': 'Reports',
  'nav.admin': 'Administration',
  'nav.group.work': 'Activity',
  'nav.group.control': 'Control',
  'nav.group.system': 'Configuration',

  'shell.tagline': 'Commitments · approvals · audit',
  'shell.signedInAs': 'Signed in',
  'shell.openMenu': 'Open navigation menu',
  'shell.navigation': 'Main navigation',
  'shell.account': 'Account menu',
  'shell.notifications.unreadCount': '{count} unread',
  'shell.notifications.empty': 'No notifications.',
  'shell.notifications.viewAll': 'View all notifications',
  'shell.footer.left': 'FlowControl · commitment control',
  'shell.footer.right': 'Internal use. Every decision is recorded.',
  'shell.commandHint': 'Search',

  'cmd.placeholder': 'Search a screen or a request…',
  'cmd.empty': 'No results.',
  'cmd.group.navigation': 'Go to',
  'cmd.group.requests': 'Requests',
  'cmd.group.preferences': 'Preferences',
  'cmd.searching': 'Searching…',
  'cmd.hint.navigate': 'navigate',
  'cmd.hint.select': 'open',
  'cmd.hint.close': 'close',

  'login.title': 'Sign in',
  'login.subtitle': 'Use your corporate account. Repeated failures lock the account for 15 minutes.',
  'login.email': 'Email address',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.brand.pitch':
    'Every spending commitment follows a defined route: the evidence, the approver and the audit record stay attached to the request.',
  'login.brand.feature1': 'Access follows each role’s responsibilities',
  'login.brand.feature2': 'Limits and separation of duties enforced server-side',
  'login.brand.feature3': 'Every decision is sealed into the audit trail',
  'login.brand.disclaimer':
    'Approvals support internal traceability. They are not qualified electronic signatures.',
  'login.demo.title': 'Demo accounts',
  'login.demo.description': 'Pick a role to pre-fill the form.',
  'login.demo.password': 'Shared password',
  'login.footer.note': 'Sign-in attempts are logged.',

  'dash.welcome': 'Hello {name}',
  'dash.scope.global': 'Organisation-wide overview — every department.',
  'dash.scope.scoped': 'The requests within your scope.',
  'dash.unavailable': 'Dashboard unavailable',
  'dash.kpi.total': 'Requests',
  'dash.kpi.total.hint': '{amount} cumulative',
  'dash.kpi.inReview': 'In review',
  'dash.kpi.inReview.hint': '{count} awaiting your decision',
  'dash.kpi.approved': 'Approved',
  'dash.kpi.approved.hint': 'Approval rate {rate}',
  'dash.kpi.rejected': 'Rejected',
  'dash.kpi.rejected.hint': 'Rejection rate {rate}',
  'dash.kpi.overdue': 'Overdue',
  'dash.kpi.overdue.hint': 'Stages past their target time',
  'dash.kpi.avgTime': 'Average time',
  'dash.kpi.avgTime.hint': 'Submission to final approval',
  'dash.kpi.returned': 'Returned',
  'dash.kpi.returned.hint': 'Awaiting correction',
  'dash.kpi.drafts': 'Drafts',
  'dash.kpi.drafts.hint': 'Not yet submitted',
  'dash.pending.title': 'Awaiting your decision',
  'dash.pending.description': 'Requests whose current stage is assigned to you.',
  'dash.pending.meta': 'Stage {stage} · waiting since {since}',
  'dash.pending.badge': 'Open',
  'dash.chart.byDept.title': 'Requests by department',
  'dash.chart.byDept.description': 'Volume of visible requests per submitting department.',
  'dash.chart.monthly.title': 'Monthly volume',
  'dash.chart.monthly.description': 'Submissions and approvals over the last six months.',
  'dash.chart.total': 'Submitted',
  'dash.chart.approved': 'Approved',
  'dash.bottleneck.title': 'Workflow bottlenecks',
  'dash.bottleneck.description': 'Average dwell time per stage, slowest first.',
  'dash.bottleneck.empty': 'No stage data yet',
  'dash.bottleneck.emptyHint': 'Dwell times appear once approvals start flowing.',
  'dash.activity.title': 'Recent activity',
  'dash.activity.description': 'Latest events recorded in the audit trail.',
  'dash.activity.restricted': 'Audit trail not accessible',
  'dash.activity.restrictedHint': 'Your role follows activity from the request lists.',
  'dash.activity.by': 'by {name}',
  'dash.activity.system': '(system)',
  'dash.activity.hash': 'hash {hash}',

  'status.doc.DRAFT': 'Draft',
  'status.doc.IN_REVIEW': 'In review',
  'status.doc.APPROVED': 'Approved',
  'status.doc.REJECTED': 'Rejected',
  'status.doc.RETURNED': 'Returned',
  'status.doc.CANCELLED': 'Cancelled',

  'status.instance.IN_PROGRESS': 'In progress',
  'status.instance.APPROVED': 'Approved',
  'status.instance.REJECTED': 'Rejected',
  'status.instance.RETURNED_FOR_CORRECTION': 'Returned for correction',
  'status.instance.CANCELLED': 'Cancelled',
  'status.instance.SUSPENDED': 'Suspended',

  'severity.LOW': 'Low',
  'severity.MEDIUM': 'Medium',
  'severity.HIGH': 'High',
  'severity.CRITICAL': 'Critical',

  'action.APPROVE': 'Approved',
  'action.REJECT': 'Rejected',
  'action.RETURN_FOR_CORRECTION': 'Returned',
  'action.COMMENT': 'Comment',

  'role.SUPER_ADMIN': 'Administrator',
  'role.PURCHASING': 'Purchasing',
  'role.DEPT_MANAGER': 'Department manager',
  'role.FIN_CONTROLLER': 'Financial controller',
  'role.ACCOUNTANT': 'Accountant',
  'role.TREASURY': 'Treasury',
  'role.GENERAL_DIRECTOR': 'General director',
  'role.INTERNAL_AUDITOR': 'Internal auditor',

  'exception.SOD_SELF_APPROVAL': 'Separation of duties — self-approval',
  'exception.SOD_ROLE_PAIR': 'Separation of duties — conflicting roles',
  'exception.SOD_MULTI_STAGE': 'Separation of duties — two stages by one person',
  'exception.THRESHOLD_BREACH': 'Approval limit exceeded',
  'exception.OVERDUE_STAGE': 'Approval stage overdue',
  'exception.REPEATED_RETURN': 'Repeated returns',
  'exception.REPEATED_REJECTION': 'Repeated rejections',
  'exception.FAST_TRACK_SEQUENCE': 'Unusually fast approval',
  'exception.MISSING_EVIDENCE': 'Missing supporting evidence',
  'exception.UNAUTHORIZED_ACCESS': 'Unauthorised access attempt',

  'time.justNow': 'just now',
  'time.minutes': '{count} min ago',
  'time.hours': '{count} h ago',
  'time.days': '{count} d ago',
}

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = { fr, en }

export type TranslateVars = Record<string, string | number>

/**
 * Resolves a key for a locale and fills its {placeholders}.
 *
 * Falls back to French, then to the key itself. A visible key is a better
 * failure than an empty label: it says exactly what is missing.
 */
export function translate(locale: Locale, key: TranslationKey, vars?: TranslateVars): string {
  const template = DICTIONARIES[locale]?.[key] ?? fr[key] ?? key

  if (!vars) return template

  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  )
}

export function isLocale(value: unknown): value is Locale {
  return value === 'fr' || value === 'en'
}
