// Entry point: registers the card and its editor with Home Assistant.

import { RoutePlayerCard } from './card.js';
import { CARD_TYPE, CARD_VERSION, EDITOR_TYPE, REPO_URL } from './constants.js';
import { RoutePlayerCardEditor } from './editor.js';
import { createLocalizer } from './localize.js';

if (!customElements.get(EDITOR_TYPE)) customElements.define(EDITOR_TYPE, RoutePlayerCardEditor);

if (!customElements.get(CARD_TYPE)) {
  customElements.define(CARD_TYPE, RoutePlayerCard);
  const { t } = createLocalizer(document.documentElement.lang);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: CARD_TYPE,
    name: t('card_name'),
    description: t('card_description'),
    preview: false,
    documentationURL: REPO_URL,
  });
  console.info(`%c ROUTE-PLAYER-CARD %c ${CARD_VERSION} `, 'background:#2f7de1;color:#fff', 'background:#ddd;color:#000');
}
