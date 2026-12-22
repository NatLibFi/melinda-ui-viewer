//-----------------------------------------------------------------------------------------
// Commons component scripts that commons main.js does not import
//-----------------------------------------------------------------------------------------

/* Shared imports */
import {initializeMenus} from '/shared/scripts/menu.js';

document.addEventListener('DOMContentLoaded', () => {
  // Header dropdowns (menu.js): [data-menu-toggle] and [data-menu-expand] buttons
  initializeMenus();
});
