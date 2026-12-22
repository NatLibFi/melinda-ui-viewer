import {authGetBaseToken, authLogin} from '/scripts/callRest.mjs';
import {addToggleAccordionEventListeners, getAllAccordions} from '/shared/scripts/accordion.js';
import {addPasswordVisibilityEventListeners, hidePassword} from '/shared/scripts/form.js';
import {
  addTabsEventListeners, clearAllTabSelections, hideAllPanelContents,
  inactivateAllTabs, selectTab
} from '/shared/scripts/panelTabs.js';
import {startProcess, stopProcess} from '/shared/scripts/progressbar.js';
import {eventHandled} from '/shared/scripts/uiUtils.js';
import {showSnackbar} from '/shared/scripts/snackbar.js';

window.initialize = function () {
  console.log('Initializing viewer login');
  addSubmitLoginFormEventListener();
  addLoginPageEventListeners();
};

// Tabs (Kirjaudu sisään, Lue ohjeet), instruction accordions and the password visibility button of the
// Login page template (melinda-ui-design scripts/templates/loginpage.mjs). Not the commons loginpage.js: it belongs
// to the deprecated loginpage.hbs and shows the tab contents as flex rows.
function addLoginPageEventListeners() {
  const loginForm = document.getElementById('loginForm');
  const formContent = document.getElementById('panelContentForm');
  const instructionsContent = document.getElementById('panelContentInstructions');

  addPasswordVisibilityEventListeners(document.getElementById('passwordFormField'));
  addToggleAccordionEventListeners(getAllAccordions(instructionsContent));

  addTabsEventListeners(activateTab);
  clearAllTabSelections();

  const fillFormTab = document.getElementById('panelTabFillForm');
  selectTab(fillFormTab);
  activateTab(fillFormTab);

  function activateTab(tab) {
    inactivateAllTabs(() => hideAllPanelContents());

    if (tab.id === 'panelTabFillForm') {
      formContent.style.display = '';
    }

    if (tab.id === 'panelTabReadInstructions') {
      instructionsContent.style.display = '';
      loginForm.reset();
    }
  }
}

function addSubmitLoginFormEventListener() {
  const loginForm = document.getElementById('loginForm');
  loginForm.addEventListener('submit', loginEvent);
}

async function loginEvent(event) {
  console.log('Login submit event');
  eventHandled(event);

  const passwordFormField = document.getElementById('passwordFormField');
  hidePassword(passwordFormField);

  const cookiesAndPrivacyNoticeConsent = document.getElementById('acceptTerms').checked;
  if (!cookiesAndPrivacyNoticeConsent) {
    console.log('User has to accept the terms (cookies and privacy notice) before logging into Melinda application');
    showSnackbar({style: 'info', text: 'Tietosuojaselosteen ja evästeiden käytön hyväksyminen vaaditaan'});
    return;
  }

  startProcess();

  const loginForm = document.getElementById('loginForm');
  const loginFormData = new FormData(loginForm);
  try {
    const {token} = await authGetBaseToken({
      username: loginFormData.get('loginUsername'),
      password: loginFormData.get('loginPassword')
    });
    await authLogin(token);
    location.reload();
  } catch (error) {
    console.log(error);
    showSnackbar({style: 'error', text: 'Käyttäjätunnus tai salasana on väärin'});
  } finally {
    stopProcess();
  }
}
