/** Alle Ereignisse. Aufbau siehe events.js. Texte: Deutsch (Österreich), knapp, konkret, trocken. */
import { HOUSE_EVENTS } from './events-house.js';
import { TENANT_EVENTS } from './events-tenant.js';
import { CITY_EVENTS } from './events-city.js';
import { BUSINESS_EVENTS } from './events-business.js';

export const EVENTS = [...HOUSE_EVENTS, ...TENANT_EVENTS, ...CITY_EVENTS, ...BUSINESS_EVENTS];
