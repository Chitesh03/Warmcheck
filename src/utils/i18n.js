export const TRANSLATIONS = {
  en: {
    brandSubtitle: 'Cold-Snap Check-In Across the USA',
    navHome: 'Home',
    navResident: 'Resident',
    navVolunteer: 'Volunteer',
    navShelters: 'Shelters',
    changeLocation: 'Change',
    textSizeDefault: 'Text 16px',
    textSizeLarge: 'Text 19px',
    textSizeXLarge: 'Text 22px',
    largerText: 'Larger text',
    highContrast: 'Contrast',
    darkMode: 'Dark',
    lightMode: 'Light',
    offlineBanner:
      'You are offline. Cached warming shelters stay viewable and local check-ins are saved.',
    heroHeading: 'Are you warm and safe?',
    checkInCta: 'Check in',
    findShelterCta: 'Find a warm shelter',
    helpNeighborCta: 'Help a neighbor',
    emergency911: 'Emergency: Call 911',
    dismissAlert: 'Dismiss for 4 hours',
    recommendedAction: 'Recommended action',
    footerTagline: 'WarmCheck — Community cold-snap wellness network for neighbors across the USA.',
    footerDemoNote: 'Demo mode uses local browser storage. For life-threatening emergencies, call 911.',
  },
  es: {
    brandSubtitle: 'Control de bienestar invernal en EE. UU.',
    navHome: 'Inicio',
    navResident: 'Residente',
    navVolunteer: 'Voluntariado',
    navShelters: 'Refugios',
    changeLocation: 'Cambiar',
    textSizeDefault: 'Texto 16px',
    textSizeLarge: 'Texto 19px',
    textSizeXLarge: 'Texto 22px',
    largerText: 'Texto grande',
    highContrast: 'Contraste',
    darkMode: 'Oscuro',
    lightMode: 'Claro',
    offlineBanner:
      'Sin conexión. Los refugios guardados siguen disponibles y sus registros se guardan localmente.',
    heroHeading: '¿Está abrigado(a) y seguro(a)?',
    checkInCta: 'Reportar estado',
    findShelterCta: 'Buscar refugio cálido',
    helpNeighborCta: 'Ayudar a un vecino',
    emergency911: 'Emergencia: Llame al 911',
    dismissAlert: 'Ocultar por 4 horas',
    recommendedAction: 'Acción recomendada',
    footerTagline: 'WarmCheck — Red comunitaria de apoyo ante olas de frío en EE. UU.',
    footerDemoNote: 'Modo demo usa almacenamiento local. Para emergencias graves, llame al 911.',
  },
};

export function t(lang, key) {
  const dict = TRANSLATIONS[lang === 'es' ? 'es' : 'en'] || TRANSLATIONS.en;
  return dict[key] || TRANSLATIONS.en[key] || key;
}
