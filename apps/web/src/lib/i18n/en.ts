import type { TranslationDictionary } from "@/lib/i18n/types";

export const EN_DICTIONARY: TranslationDictionary = {
  brandName: "CareOS Saathi",
  tagline: "Elderly Care & Public Benefits Assistance",
  languageLabel: "Preferred language",
  common: {
    home: "Home",
    openMenu: "Open menu",
    closeMenu: "Close navigation menu",
    skipToContent: "Skip to main content",
    backToOverview: "Back to Overview",
    backToDashboard: "Return to Dashboard",
    loadingWorkspace: "Loading CareOS Saathi workspace",
    unexpectedErrorTitle: "Something went wrong",
    unexpectedErrorBody:
      "We encountered an unexpected issue loading this view. Your information remains safe.",
    tryAgain: "Try again",
    notFoundTitle: "Page not found",
    notFoundBody: "The page you requested does not exist or has not been enabled in this phase.",
    saveChanges: "Save profile changes",
    saving: "Saving...",
    approve: "Approve",
    revoke: "Revoke",
    refresh: "Refresh",
    phase1Badge: "Phase 1 Identity",
    phase1SidebarNote:
      "Identity, consent, and family/caretaker access control are active. Clinical modules follow in Phase 2.",
  },
  nav: {
    product: "Product",
    howItWorks: "How it works",
    forFamilies: "For families",
    about: "About",
    signIn: "Sign in",
    getStarted: "Get started",
    dashboard: "Dashboard",
    signOut: "Sign out",
    overview: "Overview",
    elderWorkspace: "Elder Workspace",
    familyWorkspace: "Family Workspace",
    caretakerWorkspace: "Caretaker Workspace",
    myCare: "My Care",
    medications: "Medications",
    documents: "Documents",
    schemes: "Government Schemes",
    applications: "Applications",
    careCircleInfo: "Care Circle Info",
  },
  hero: {
    eyebrow: "Art Nouveau Florido · Multilingual Care & Benefits",
    headline: "Care that grows with you.",
    supporting:
      "Healthcare support, government benefits and family coordination, thoughtfully brought together.",
    primaryCta: "Get started",
    secondaryCta: "Discover how it works",
    phaseNote:
      "Phase 1 establishes your secure identity, family circle, and caretaker access control. Clinical and scheme modules roll out next.",
  },
  landing: {
    problemsEyebrow: "Why CareOS Saathi exists",
    problemsTitle: "Caring for an elder shouldn't mean chasing five disconnected systems",
    problemsDescription:
      "Elders and their families carry fragmented medical routines alongside complex public-welfare paperwork.",
    challenges: [
      {
        title: "Complex daily medicine schedules",
        description:
          "Multiple prescriptions, changing dosages, and missed doses place quiet stress on elders and distant family members.",
      },
      {
        title: "Scattered healthcare follow-ups",
        description:
          "Clinic visits, lab renewals, and post-discharge checkups often live across paper slips and separate phone messages.",
      },
      {
        title: "Fragile paper documents",
        description:
          "Identity, age, income, and medical certificates are hard to locate when urgent hospital or welfare paperwork is needed.",
      },
      {
        title: "Opaque government schemes",
        description:
          "Central and state senior-citizen benefits carry shifting criteria, making it unclear which schemes actually apply.",
      },
      {
        title: "Unclear application requirements",
        description:
          "Missing supporting documents or missed renewal windows delay rightful pensions and health coverage.",
      },
    ],
    workflowEyebrow: "How it works",
    workflowTitle: "A steady five-step journey from circle setup to ongoing care",
    workflowDescription:
      "Identity, consent, and family/caretaker access are live in Phase 1; document, care, and benefits workflows follow in Phases 2 and 3.",
    workflowSteps: [
      {
        step: "01",
        title: "Create an elder profile",
        status: "Available in Phase 1",
        description:
          "Set up an elder profile directly or on behalf of a parent, with preferred language and explicit consent.",
      },
      {
        step: "02",
        title: "Organize important documents",
        status: "Upcoming (Phase 2)",
        description:
          "Keep identity and supporting records structured in private storage so missing paperwork is easy to spot.",
      },
      {
        step: "03",
        title: "Discover relevant support",
        status: "Upcoming (Phase 3)",
        description:
          "Review transparent eligibility criteria for central and state welfare programs in plain language.",
      },
      {
        step: "04",
        title: "Track care and applications",
        status: "Upcoming (Phase 2–3)",
        description:
          "Follow medicine routines, appointments, and benefit application milestones in one calm timeline.",
      },
      {
        step: "05",
        title: "Stay connected with family",
        status: "Available in Phase 1",
        description:
          "Invite trusted family members and caretakers with clear permission levels and instant revocation.",
      },
    ],
    featuresEyebrow: "Platform capabilities",
    featuresTitle: "Built step by step, with honest release boundaries",
    featuresDescription:
      "Each module below indicates whether it is active today in Phase 1 or scheduled as an upcoming capability.",
    features: [
      {
        title: "Elderly care management",
        badge: "Upcoming · Phase 2",
        description:
          "Structured medicine schedules, clinic follow-ups, and calm daily check-ins designed for low-friction use.",
      },
      {
        title: "Government scheme discovery",
        badge: "Upcoming · Phase 3",
        description:
          "Explainable eligibility rules showing why a scheme matches and which supporting documents are still missing.",
      },
      {
        title: "Document assistance",
        badge: "Upcoming · Phase 2",
        description:
          "Private encrypted document vault with guided extraction to reduce repetitive form filling.",
      },
      {
        title: "Family coordination",
        badge: "Active · Phase 1",
        description:
          "Role-separated elder, family, and caretaker workspaces backed by invitation tokens and PostgreSQL RLS.",
      },
      {
        title: "Multilingual voice support",
        badge: "UI Ready · Voice Phase 2+",
        description:
          "Interface foundation prepared for English, Hindi, and Marathi, with voice-first flows arriving in upcoming phases.",
      },
    ],
    audiencesEyebrow: "For whom",
    audiencesTitle: "Designed for elders, families, and caretakers",
    audiencesDescription:
      "A registered account and an elder care profile are modeled separately so an elder can participate directly or be supported by family.",
    audiences: [
      {
        title: "Elders",
        subtitle: "Dignified, unhurried clarity",
        points: [
          "Large, readable typography and calm high-contrast surfaces",
          "Full control over who joins your care circle and what consent is active",
          "Works whether you sign in yourself or let trusted family assist",
        ],
      },
      {
        title: "Families",
        subtitle: "Peace of mind across distances",
        points: [
          "Manage one or multiple elder profiles under explicit guardian permissions",
          "Invite relatives or caretakers using single-use, expiring invitations",
          "Prepare cleanly for upcoming medicine, document, and scheme workflows",
        ],
      },
      {
        title: "Caretakers",
        subtitle: "Scoped access, clear responsibility",
        points: [
          "View only the elders explicitly assigned to you",
          "Respect least-privilege boundaries with zero unauthorized profile creation",
          "Immediate access revocation when an assignment concludes",
        ],
      },
    ],
    trustEyebrow: "Trust & privacy",
    trustTitle: "Consent, controlled access, and transparent limits",
    trustDescription:
      "Healthcare and welfare records demand strict technical boundaries—not marketing claims.",
    eligibilityNoticeTitle: "Eligibility Notice",
    trustCards: [
      {
        title: "Explicit user consent",
        description:
          "Onboarding and relationship grants create auditable consent records that can be reviewed and revoked.",
      },
      {
        title: "Controlled access & RLS",
        description:
          "Server-side JWT verification, relationship permissions, and PostgreSQL Row Level Security isolate every elder's data.",
      },
      {
        title: "Secure document handling",
        description:
          "Planned private storage buckets and signed access ensure sensitive records never sit on public links.",
      },
      {
        title: "Transparent eligibility explanations",
        description:
          "Upcoming scheme tools explain rule criteria plainly without pretending to issue official government approvals.",
      },
    ],
    footerDescription:
      "Thoughtfully crafted elderly care, family coordination, and public-benefits readiness for elders, families, and caretakers across English, Hindi, and Marathi.",
    footerContact: "Contact placeholder: care-support@careos-saathi.example",
    footerProductTitle: "Product",
    footerGovernanceTitle: "Governance",
    footerPrivacy: "Privacy policy",
    footerTerms: "Terms of service",
    footerAccessibility: "Accessibility statement",
  },
  auth: {
    loginTitle: "Welcome back",
    loginSubtitle: "Sign in to access your CareOS Saathi care circle and profile.",
    registerTitle: "Create your account",
    registerSubtitle:
      "Register first, verify your email, and choose how you participate in CareOS Saathi.",
    forgotTitle: "Reset your password",
    forgotSubtitle: "Enter your registered email address and we will send a recovery link.",
    resetTitle: "Choose a new password",
    resetSubtitle:
      "Create a strong password with at least 8 characters including letters and numbers.",
    verifyTitle: "Verify your email",
    verifySubtitle: "Confirm your email address so your care circle stays protected.",
    emailLabel: "Email address",
    passwordLabel: "Password",
    newPasswordLabel: "New password",
    confirmPasswordLabel: "Confirm password",
    fullNameLabel: "Full name",
    forgotPasswordLink: "Forgot password?",
    signInButton: "Sign in",
    signingInButton: "Signing in...",
    createAccountButton: "Create account",
    creatingAccountButton: "Creating account...",
    sendResetButton: "Send reset link",
    sendingResetButton: "Sending reset link...",
    updatePasswordButton: "Update password",
    updatingPasswordButton: "Updating password...",
    newHerePrompt: "New to CareOS Saathi?",
    createAccountLink: "Create an account",
    alreadyRegisteredPrompt: "Already have an account?",
    rememberedPasswordPrompt: "Remembered your password?",
    backToSignIn: "Back to sign in",
    resetSentMessage:
      "If an account exists for that email address, a password reset link has been sent. Please check your inbox.",
    passwordUpdatedMessage: "Your password has been updated. Redirecting to your workspace...",
    verifySentTitle: "Verification link sent",
    verifyResendButton: "Resend verification email",
    verifySendingButton: "Sending...",
    continueToSignIn: "Continue to sign in",
    invalidCallbackError:
      "Your verification or sign-in link is invalid or has expired. Please sign in or request a new link.",
    invalidCredentialsError:
      "Invalid email or password. Please check your credentials and try again.",
    emailNotConfirmedError: "Please verify your email address before signing in.",
    authServiceUnavailableError: "Unable to connect to the authentication service right now.",
    validation: {
      fullNameRequired: "Please enter your full name (at least 2 characters).",
      emailInvalid: "Please enter a valid email address.",
      passwordMin: "Password must be at least 8 characters.",
      passwordLetter: "Password must include at least one letter.",
      passwordNumber: "Password must include at least one number.",
      confirmMin: "Please confirm your password.",
      passwordMismatch: "Passwords do not match.",
      termsRequired: "You must accept the terms of service and privacy notice to continue.",
    },
  },
  onboarding: {
    welcomeTitle: "Welcome to CareOS Saathi",
    stepLabel: "Account setup",
    roleHeading: "How will you use CareOS Saathi?",
    roleSubheading:
      "Select the role that best describes you. Permissions are always enforced on the server.",
    roles: {
      ELDER: {
        label: "I am an elder",
        description:
          "Create your own elder profile, manage consent, and invite trusted family or caretakers.",
      },
      FAMILY: {
        label: "I am a family member",
        description:
          "Coordinate care for one or more elders by creating an elder profile or accepting an invitation.",
      },
      CARETAKER: {
        label: "I am a caretaker",
        description:
          "Support elders through explicit invitations without arbitrary access to other profiles.",
      },
    },
    profileHeading: "Your profile & language",
    fullNameLabel: "Full name",
    phoneLabel: "Phone number (optional)",
    languageLabel: "Preferred language",
    elderOptionalHeading: "Optional elder profile details",
    elderOptionalBody: "Share only what is helpful now. You can update or complete this later.",
    dobLabel: "Date of birth (optional)",
    genderLabel: "Gender (optional)",
    addressLabel: "City / Address (optional)",
    familyConnectHeading: "Connect with an elder",
    createElderNowOption: "Create an elder profile now",
    acceptLaterOption: "I have an invitation token / connect later",
    elderFullNameLabel: "Elder's full name",
    relationshipLabel: "Your relationship",
    invitationTokenOptionalLabel:
      "Invitation token (optional — you can also enter this from your dashboard)",
    caretakerHeading: "Caretaker assignment",
    caretakerBody:
      "Caretakers receive access only through an explicit invitation from an elder or authorized family guardian.",
    reviewHeading: "Confirm & record consent",
    continueButton: "Continue",
    backButton: "Back",
    reviewConsentButton: "Review & consent",
    completeButton: "Complete onboarding",
    savingButton: "Saving...",
    consentRequiredError: "Please confirm your consent to complete onboarding.",
    nameMinError: "Please enter your full name (at least 2 characters).",
    elderNameMinError: "Please enter the elder's full name or choose to link via invitation later.",
  },
  dashboards: {
    elderTitle: "Elder Care Workspace",
    elderBadge: "Elder Account",
    elderWelcomePrefix: "Welcome",
    elderIntro:
      "You remain in control of your profile, your active consent records, and which family members or caretakers can view your information.",
    elderProfileEyebrow: "Personal Profile",
    elderProfileHeading: "Your Elder Profile",
    elderProfileDescription: "Review or update your contact details and preferred language.",
    elderProfileSaved: "Your elder profile was updated.",
    consentHeading: "Active Consent Records",
    consentEmpty: "No consent records found.",
    familyTitle: "Family Coordination Workspace",
    familyBadge: "Family Coordinator",
    familyIntro:
      "Manage connected elder profiles, request family links, accept invitations, and assign trusted caretakers with granular permissions.",
    connectedEldersHeading: "Connected Elders",
    connectedEldersEmpty:
      "You are not connected to any elder profiles yet. Create one below, accept an invitation token, or request to connect with an existing elder account.",
    createElderHeading: "Create Elder Profile",
    acceptInviteHeading: "Accept Invitation Token",
    acceptInviteButton: "Accept invitation",
    requestConnectionHeading: "Request Elder Connection",
    requestConnectionButton: "Send request",
    caretakerTitle: "Caretaker Assignment Workspace",
    caretakerBadge: "Caretaker",
    caretakerIntro:
      "You can view only the elders explicitly assigned to you through verified invitations.",
    assignedEldersHeading: "Assigned Elders",
    assignedEldersEmpty:
      "No active elder assignments yet. Enter an invitation token provided by an elder or family guardian to begin.",
    acceptAssignmentHeading: "Accept Assignment Invitation",
    acceptAssignmentButton: "Accept assignment",
    relationshipHeading: "Family & Caretaker Circle",
    relationshipDescription:
      "Explicit relationships and single-use invitations controlling access to this elder profile.",
    familyMembershipsTitle: "Family Memberships",
    familyMembershipsEmpty: "No family memberships recorded yet.",
    caretakerAssignmentsTitle: "Caretaker Assignments",
    caretakerAssignmentsEmpty: "No caretakers assigned yet.",
    sendInvitationTitle: "Send Invitation",
    inviteeEmailLabel: "Invitee email",
    inviteRoleLabel: "Role",
    permissionLevelLabel: "Permission level",
    createInvitationButton: "Create invitation",
    creatingInvitationButton: "Creating invitation...",
    recentInvitationsTitle: "Recent Invitations",
    upcomingModules: "Upcoming Care & Benefits Modules",
    upcomingSubtitle: "Scheduled for Phases 2–3; placeholders remain inactive in Phase 1.",
    viewModuleStatus: "View module status",
    selectWorkspaceTitle: "Select Workspace",
    selectWorkspaceBody: "Your account holds multiple roles. Choose which workspace to open:",
    placeholderBannerTitle: "Upcoming Module Placeholder",
    placeholderBannerBody:
      "This module is intentionally inactive in Phase 1. No clinical, personal, or benefit eligibility records are stored or simulated here yet.",
    plannedScopeTitle: "Planned Scope",
  },
  legalNote:
    "CareOS Saathi provides informational guidance and organization tools. Final eligibility decisions for government benefits are made solely by the relevant government authorities.",
  consentCheckboxLegal:
    "I consent to CareOS Saathi storing my profile and relationship permissions for care coordination, and I understand that consent can be reviewed or revoked at any time.",
  registerTermsLegal: "I accept the Terms of Service and Privacy Policy.",
};
