/* Beam Duel's own icons, drawn on a 24 by 24 grid with cut corners to match the logo. */
const PATHS = {
  play: '<path class="f" d="M7 4l13 8-13 8z"/>',
  globe: '<path d="M12 3a9 9 0 100 18 9 9 0 000-18zM3.5 9.5h17M3.5 14.5h17M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 017 0V11M12 14.5v2.5"/>',
  duel: '<path d="M4 6h7l2 3h7M4 6v3l3 1v3M20 18h-7l-2-3H4M20 18v-3l-3-1v-3"/>',
  drone: '<path d="M9 10h6l2 3-3 3h-4l-3-3zM9 10L5 7M15 10l4-3M2.5 6h5M16.5 6h5M12 13v.01M9 19l1-3M15 19l-1-3"/>',
  armory: '<path d="M3 8h15l3 2v3h-8l-2 2H8l-1 4H4l1.5-6H3zM11 13v2"/>',
  person: '<path d="M12 3l3.5 2v4L12 11 8.5 9V5zM5 21v-4l4-3h6l4 3v4M9.5 7h5"/>',
  people: '<path d="M8 4l3 1.5V9L8 11 5 9V5.5zM2.5 19v-3L6 13.5h4l3.5 2.5v3M16 6l2.5 1.2v3L16 11.5M16 14h2l3.5 2v3"/>',
  robot: '<path d="M6 8h12v9l-2 2H8l-2-2zM12 8V4.5M10.5 4h3M9.5 12v1.5M14.5 12v1.5M10 16h4M3.5 11v4M20.5 11v4"/>',
  shop: '<path d="M4 9l1.5-5h13L20 9M4 9v2l2.5 1.5L9 11l3 1.5L15 11l2.5 1.5L20 11V9zM5.5 12.5V20h13v-7.5M10 20v-4.5h4V20"/>',
  gear: '<path d="M10 3h4l.6 2.8 2.4 1.4 2.8-.9 2 3.4-2.2 1.9v2.8l2.2 1.9-2 3.4-2.8-.9-2.4 1.4L14 21h-4l-.6-2.8L7 16.8l-2.8.9-2-3.4 2.2-1.9V9.6L2.2 7.7l2-3.4 2.8.9 2.4-1.4zM12 9a3 3 0 100 6 3 3 0 000-6z" transform="translate(1.2 1.2) scale(.9)"/>',
  back: '<path d="M14.5 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', next: '<path d="M9.5 5l7 7-7 7"/>',
  bomb: '<path d="M11 8.5a6 6 0 100 12 6 6 0 000-12zM13 8.6l1.5-3L17 7l2-3M8 13.5a3.5 3.5 0 012.5-2"/>',
  jump: '<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>', shield: '<path d="M12 3l7 2.5V12c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V5.5zM12 7v10"/>',
  boost: '<path class="f" d="M13.5 2L5 13.5h5.5L9 22l9.5-12.5H13z"/>', reload: '<path d="M19 12a7 7 0 11-2.3-5.2M19.5 3v4.5H15"/>',
  aim: '<path d="M12 6a6 6 0 100 12 6 6 0 000-12zM12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5"/>', flash: '<path d="M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.800 1.800M6.800 17.200L5 19"/>',
  motion: '<path d="M8.5 4h7v16h-7zM4.500 8.500L2.500 12l2 3.500M19.500 8.500l2 3.500-2 3.500M11 17.500h2"/>',
  map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  share: '<path d="M12 15V4M8 7.500L12 3.500l4 4M6 11H4.500v9.500h15V11H18"/>', copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>', crown: '<path d="M4 18h16M4 15L3 7l5 3.500L12 5l4 5.500L21 7l-1 8z"/>',
  star: '<path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200-5.600-3.200L6.400 20l1.300-6.200L3 9.500l6.300-.7z"/>', eye: '<path d="M2.500 12L7 7h10l4.500 5L17 17H7zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h16"/>', clock: '<path d="M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3.500 2"/>', trophy: '<path d="M7 4h10v6l-3 4h-4l-3-4zM7 6H3.500v2.500L7 11M17 6h3.500v2.500L17 11M12 14v4M8 20h8"/>',
  controls: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5"/>', sound: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11"/>', screen: '<path d="M3 5h18v12H3zM9 20.500h6M12 17v3.500"/>', move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  gift: '<path d="M4 9h16v4H4zM5.5 13v7.500h13V13M12 9v11.500M12 9C9 9 7 7.500 8 5.500S11.500 5 12 9c.5-4 3-5.500 4-3.500S15 9 12 9"/>', pen: '<path d="M4 20l1-4.500L15.500 5l3.500 3.500L8.500 19zM13 7.500l3.500 3.500"/>', mail: '<path d="M3 6h18v12H3zM3.500 6.500L12 13l8.500-6.500"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', out: '<path d="M10 4H4v16h6M9 12h11M16 8l4 4-4 4"/>', link: '<path d="M10 14l4-4M8.500 11L6 13.500a3.200 3.200 0 004.500 4.500L13 15.500M15.500 13l2.500-2.500A3.200 3.200 0 0013.500 6L11 8.500"/>',
  ghost: '<path d="M5.500 20.500V10.500a6.500 6.500 0 0113 0v10l-3.200-2.300L12 20.500l-3.300-2.300zM9.500 10.500v1.500M14.500 10.500v1.500"/>', snow: '<path d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200L3.800 16.800M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>', orbit: '<path d="M12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM4 14.500c-3-4 5-10 10.500-8.500M20 9.500c3 4-5 10-10.500 8.500"/>', heart: '<path d="M12 20L4 12.500V8l3.500-3.500L12 8l4.500-3.500L20 8v4.500zM12 11v4M10 13h4"/>', drive: '<path d="M4 5l7 7-7 7M11.500 5l7 7-7 7"/>',
  tap: '<path d="M10 11V5.500a1.700 1.700 0 013.400 0V11l5 1.200-.9 5.800-1.500 3h-5.500L7 16l1.500-1.500 1.500 1"/>', kick: '<path d="M12 3l3 2v4l-3 2-3-2V5zM4 20v-3l4-3M15 15l5 5M20 15l-5 5"/>',
};
export const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
export function drawIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    if (el.dataset.drawn === el.dataset.icon) continue;
    el.querySelector(':scope > .ic')?.remove();
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
    el.dataset.drawn = el.dataset.icon;
  }
}
