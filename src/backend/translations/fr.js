export default {
    PRIVACY_POLICY: 'politique de confidentialité',
    COPYRIGHT_TEXT: 'Tous droits réservés',
    EMAIL_SALUTATION_TEXT: `Cordialement,`,
    EMAIL_SIGNATURE_TEXT: `L'équipe {{brandName}}.`,
    SUPPORT: 'soutien',
    UNSUBSCRIBE: 'se désabonner',
    EMAIL_FOOTER_INFO: 'Vous recevez ce message car vous possédez un compte auprès de',
    WELCOME_EMAIL_SUBJECT: `{{brandName}} Inscription réussie — Vérifiez votre adresse e-mail`,
    WELCOME_EMAIL_TEXT: `
        <h4>Bienvenue sur {{brandName}}, {{firstName}}</h4>
        <p>Merci d'avoir créé un compte. Nous sommes ravis de vous aider à gérer vos finances.</p>
        <p>Pour finaliser votre inscription, saisissez le code de vérification à six chiffres ci-dessous.</p>
        <p>Ce code expire dans {{expiryMinutes}} minutes.</p>
        <p>Si vous n'avez pas créé ce compte, veuillez ignorer cet e-mail.</p>
    `,
    EMAIL_VERIFICATION_CODE_TEXT: "Code de vérification",
    VERIFY_EMAIL_BUTTON_TEXT: "Vérifier l'adresse e-mail",
    RESET_PASSWORD_VERIFICATION_CODE_TEXT: "Code de vérification",
    EMAIL_VERIFIED_SUCCESS: `
        <h1>Félicitations, {{firstName}}</h1>
        <p>Votre adresse e-mail a été vérifiée avec succès. Vous avez désormais un accès complet à votre compte {{brandName}}.</p>
        <p>Voici ce que vous pouvez faire ensuite :</p>
        <ul>
            <li>Configurez vos catégories de revenus et dépenses</li>
            <li>Ajoutez votre première transaction</li>
            <li>Créez un budget mensuel</li>
        </ul>
        <p>Si vous avez des questions, n'hésitez pas à contacter notre équipe d'assistance.</p>
    `,
    VERIFICATION_COMPLETE_EMAIL_SUBJECT: `{{brandName}} — E-mail vérifié avec succès`,
    RESEND_VERIFICATION_EMAIL_SUBJECT: `{{brandName}} — Vérifiez votre adresse e-mail`,
    RESET_PASSWORD_EMAIL_SUBJECT: `{{brandName}} Compte : Demande de réinitialisation de mot de passe reçue`,
    RESEND_VERIFICATION_EMAIL_TEXT: `
    <h1>Bonjour {{firstName}}</h1>
    <p>Nous avons reçu une demande de renvoi du code de vérification pour votre compte {{brandName}}.</p>
    <p>Saisissez le code de vérification à six chiffres ci-dessous pour vérifier votre adresse e-mail et activer votre compte.</p>
    <p>Ce code expire dans {{expiryMinutes}} minutes. Si vous n'avez pas fait cette demande, veuillez ignorer cet e-mail.</p>
    `,
    RESET_PASSWORD_EMAIL_TEXT: `
    <h1>Bonjour {{firstName}}</h1>
    <p>Nous avons reçu une demande de réinitialisation du mot de passe de votre compte {{brandName}}.</p>
    <p>Si vous êtes à l'origine de cette demande, utilisez le code de vérification ci-dessous pour réinitialiser votre mot de passe.</p>
    <p>Ce code expirera dans {{expiryMinutes}} minutes. Si vous n'avez pas demandé de réinitialisation, veuillez ignorer cet e-mail.</p>
    `,
    RESPONSE_MSG_EMAIL_VERIFIED: 'E-mail vérifié avec succès',
    RESPONSE_MSG_USER_CREATED: 'Utilisateur créé avec succès',
    RESPONSE_EMAIL_VERIFICATION_LINK_SENT: 'Code de vérification envoyé. Veuillez consulter votre boîte mail.',
    RESPONSE_PASSWORD_RESET_CODE_SENT: 'Le code de vérification de réinitialisation du mot de passe a été envoyé',
    RESPONSE_PASSWORD_CHANGED: 'Votre mot de passe a été mis à jour.',
    RESPONSE_LOGIN_SUCCESSFUL: 'Connexion réussie',
    RESPONSE_LOGOUT_SUCCESSFUL: 'Déconnexion réussie',
    RESPONSE_SESSIONS_LISTED: 'Sessions récupérées avec succès',
    RESPONSE_SESSION_REVOKED: 'Session révoquée avec succès',
    RESPONSE_ALL_SESSIONS_REVOKED: 'Toutes les sessions ont été révoquées avec succès',
    ERROR_INVALID_RESET_TOKEN: 'Mot de passe à usage unique invalide ou expiré. Veuillez en demander un nouveau.',
    ERROR_EXPIRED_RESET_TOKEN: 'Mot de passe à usage unique expiré, veuillez en demander un nouveau.',
    ERROR_INVALID_USER: 'Adresse e-mail ou mot de passe invalide',
    ERROR_ACCOUNT_DEACTIVATED: 'Votre compte a été désactivé. Veuillez contacter l\'assistance.',
    ERROR_SESSION_NOT_FOUND: 'Session introuvable',
    RESOURCE_NOT_FOUND: 'Enregistrement introuvable',
    NOT_FOUND: 'Ressource introuvable',
    UNIQUE_CONSTRAINT_VIOLATION: '{{field}} existe déjà',
    TOKEN_INVALID: 'Jeton invalide ou expiré',
    TOKEN_EXPIRED: 'Jeton expiré',
    VALIDATION_ERROR: 'Échec de la validation',
    VALIDATION_REQUIRED: 'Ce champ est requis',
    VALIDATION_EMPTY: 'Ce champ ne peut pas être vide',
    VALIDATION_INVALID_TYPE: 'Type de valeur invalide',
    VALIDATION_INVALID_VALUE: 'Valeur invalide',
    VALIDATION_INVALID_FORMAT: 'Format invalide',
    VALIDATION_TOO_SHORT: 'Doit contenir au moins {{limit}} caractères',
    VALIDATION_TOO_LONG: 'Doit contenir au plus {{limit}} caractères',
    VALIDATION_TOO_SMALL: 'Doit être au moins {{limit}}',
    VALIDATION_TOO_LARGE: 'Doit être au plus {{limit}}',
    VALIDATION_NOT_ALLOWED: 'Valeur non autorisée',
    AUTH_INVALID_CREDENTIALS: 'Adresse e-mail ou mot de passe invalide',
    AUTH_ACCOUNT_DEACTIVATED: 'Votre compte a été désactivé. Veuillez contacter l\'assistance.',
    ACCOUNT_ALREADY_EXISTS: 'Un compte avec cet e-mail ou ce nom d\'utilisateur existe déjà',
    USERNAME_ALREADY_EXISTS: 'Ce nom d\'utilisateur existe déjà',
    TOKEN_MISSING: 'Accès refusé. Aucun jeton fourni.',
    FORBIDDEN: 'Accès refusé. Permissions insuffisantes.',
    REFRESH_TOKEN_MISSING: 'Le jeton de rafraîchissement est requis',
    REFRESH_TOKEN_INVALID: 'Jeton de rafraîchissement invalide',
    REFRESH_TOKEN_EXPIRED: 'Jeton de rafraîchissement expiré',
    SESSION_NOT_FOUND: 'Session introuvable',
    VERIFICATION_TOKEN_INVALID: 'Code de vérification invalide ou expiré',
    VERIFICATION_TOKEN_EXPIRED: 'Le code de vérification a expiré',
    RESET_TOKEN_INVALID: 'Mot de passe à usage unique invalide ou expiré. Veuillez en demander un nouveau.',
    RESET_TOKEN_EXPIRED: 'Mot de passe à usage unique expiré, veuillez en demander un nouveau.',
    PASSWORD_INCORRECT: 'Le mot de passe actuel est incorrect',
    PASSWORD_SAME_AS_CURRENT: 'Le nouveau mot de passe doit être différent du mot de passe actuel',
    PASSWORD_PREVIOUSLY_USED: 'Le nouveau mot de passe a déjà été utilisé',
    TRANSACTION_NOT_FOUND: 'Transaction introuvable',
    BUDGET_NOT_FOUND: 'Budget introuvable',
    CATEGORY_NOT_FOUND: 'Catégorie introuvable',
    BUDGET_ALREADY_EXISTS: 'Un budget existe déjà pour cette catégorie et cette période',
    CATEGORY_ALREADY_EXISTS: 'La catégorie existe déjà',
    CATEGORY_IN_USE: 'Catégorie utilisée par {{budgetCount}} budgets et {{transactionCount}} transactions',
    BUDGET_LIMIT_EXCEEDED: 'Limite de budget dépassée',
    BUDGET_INACTIVE: "Ce budget n'est plus actif",
    BUDGET_CATEGORY_MISMATCH: "Ce budget n'appartient pas à la catégorie sélectionnée",
    BUDGET_TYPE_MISMATCH: 'Seules les dépenses peuvent être affectées à un budget',
    BUDGET_CURRENCY_MISMATCH: 'Ce budget utilise une devise différente de la transaction',
    INVALID_DATE: 'Format de date invalide',
    AVATAR_REQUIRED: 'Une image d\'avatar est requise',
    AVATAR_INVALID: 'Image non prise en charge ou invalide',
    AVATAR_TOO_LARGE: 'Les dimensions de l\'image sont trop grandes',
    AVATAR_STORAGE_UNAVAILABLE: 'Le stockage des avatars n\'est pas configuré',
    UNSUPPORTED_MEDIA_TYPE: 'Type de média non pris en charge',
    DELETION_REQUEST_NOT_FOUND: 'Demande de suppression introuvable',
    DELETION_ALREADY_IN_PROGRESS: 'Une demande de suppression est déjà en cours',
    DELETION_NOT_CANCELLABLE: 'La suppression ne peut plus être annulée',
    DELETION_INVALID_RETENTION: 'Décision de conservation invalide',

}
