// @ts-check
/**
 * Point focal (tête) des illustrations de Légende, en fraction de la carte entière
 * [x, y] — relevé à l'œil sur les impressions de base et contrôlé visuellement
 * (planche des 58 Légendes au format .jp-pp, 18/12/2026).
 * Utilisé par les portraits rognés de l'Arène (--fx / --fy, voir arena-pages.css).
 */
import { getCardImageUrl } from './cardMatcher.js';

const FOCUS = {
  'sfd-187': [0.35, 0.29],
  'unl-183': [0.45, 0.29],
  'ogn-247': [0.4, 0.25],
  'unl-189': [0.45, 0.32],
  'unl-197': [0.5, 0.23],
  'ogn-269': [0.4, 0.26],
  'rad-149': [0.55, 0.23],
  'rad-153': [0.6, 0.29],
  'sfd-189': [0.55, 0.34],
  'sfd-195': [0.45, 0.29],
  'sfd-197': [0.5, 0.34],
  'unl-193': [0.55, 0.45],
  'unl-199': [0.45, 0.26],
  'unl-201': [0.5, 0.4],
  'ven-139': [0.55, 0.34],
  'ven-145': [0.55, 0.27],
  'ven-149': [0.35, 0.23],
  'ven-155': [0.45, 0.25],
  'ven-192': [0.5, 0.32],
  'ogn-249': [0.45, 0.32],
  'ogn-251': [0.45, 0.29],
  'ogn-253': [0.5, 0.26],
  'ogn-255': [0.45, 0.29],
  'ogn-257': [0.55, 0.26],
  'ogn-259': [0.45, 0.32],
  'ogn-261': [0.5, 0.32],
  'ogn-263': [0.45, 0.37],
  'ogn-265': [0.45, 0.32],
  'ogn-267': [0.5, 0.32],
  'ogs-017': [0.4, 0.29],
  'unl-191': [0.5, 0.29],
  'ogs-021': [0.6, 0.26],
  'ogs-023': [0.35, 0.22],
  'rad-139': [0.4, 0.26],
  'rad-141': [0.55, 0.37],
  'rad-143': [0.45, 0.26],
  'rad-145': [0.5, 0.23],
  'rad-147': [0.5, 0.3],
  'rad-151': [0.5, 0.26],
  'rad-155': [0.55, 0.26],
  'sfd-181': [0.4, 0.43],
  'sfd-183': [0.45, 0.26],
  'sfd-185': [0.4, 0.29],
  'sfd-193': [0.5, 0.22],
  'sfd-199': [0.45, 0.32],
  'sfd-201': [0.5, 0.32],
  'sfd-203': [0.55, 0.29],
  'sfd-205': [0.55, 0.29],
  'unl-181': [0.55, 0.26],
  'unl-185': [0.45, 0.29],
  'unl-187': [0.35, 0.29],
  'unl-195': [0.5, 0.37],
  'unl-203': [0.45, 0.42],
  'ven-141': [0.5, 0.26],
  'ven-143': [0.5, 0.29],
  'ven-147': [0.55, 0.32],
  'ven-151': [0.45, 0.29],
  'ven-153': [0.45, 0.29],
};

const DEFAULT = [0.5, 0.3];
const keyOf = id => String(id || '').split('-').slice(0, 2).join('-');

export function legendFocus(id) {
  return FOCUS[keyOf(id)] || DEFAULT;
}

/** Variables CSS d'un portrait : --art/--a (image) et --fx/--fy (point focal). */
export function artVars(id) {
  const art = id ? `url(${getCardImageUrl(id)})` : 'none';
  const [fx, fy] = legendFocus(id);
  return { '--art': art, '--a': art, '--fx': fx, '--fy': fy };
}
