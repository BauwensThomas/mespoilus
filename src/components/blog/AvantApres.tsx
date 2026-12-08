'use client';

import { useEffect } from 'react';

/**
 * Curseur avant/après dans le texte d'un article (08/12/2026). Le texte contient
 * <figure class="avant-apres"><div class="aa-zone"><img avant><img après></div><figcaption>...</figcaption></figure>.
 * Sans JavaScript, les deux images restent côte à côte ; ici on les superpose avec une barre à faire glisser.
 */
export default function AvantApres() {
  useEffect(() => {
    document.querySelectorAll<HTMLElement>('.avant-apres .aa-zone:not(.aa-pret)').forEach(zone => {
      zone.removeAttribute('style');
      zone.querySelectorAll('img').forEach(img => img.removeAttribute('style'));
      zone.classList.add('aa-pret');
      const add = (tag: string, cls: string, text = '') => {
        const el = document.createElement(tag);
        el.className = cls;
        el.textContent = text;
        zone.appendChild(el);
        return el;
      };
      add('span', 'aa-etiquette aa-gauche', 'Photo');
      add('span', 'aa-etiquette aa-droite', 'Portrait');
      const range = add('input', 'aa-range') as HTMLInputElement;
      range.type = 'range';
      range.min = '0';
      range.max = '100';
      range.value = '50';
      range.setAttribute('aria-label', 'Faire glisser pour comparer la photo et le portrait');
      range.addEventListener('input', () => zone.style.setProperty('--pos', `${range.value}%`));
      add('span', 'aa-barre');
    });
  }, []);
  return null;
}
