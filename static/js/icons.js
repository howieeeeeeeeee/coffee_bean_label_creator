const paths = {
  beans: '<path d="M19 4C10-2-3 14 5 20s21-10 14-16ZM5 20c2-9 12-6 14-16"/>',
  label: '<path d="M3 3h9l9 9a2 2 0 0 1 0 2.8l-6.2 6.1a2 2 0 0 1-2.8 0l-9-9Z"/><circle cx="8" cy="8" r="1.3"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',
  menu: '<rect x="5" y="4" width="15" height="18" rx="2"/><path d="M9 4V2m7 2V2M9 10h7m-7 4h7m-7 4h4"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><path d="M3 12h18"/>',
  db: '<ellipse cx="12" cy="5.5" rx="8.5" ry="3.5"/><path d="M3.5 5.5v13c0 4.6 17 4.6 17 0v-13m-17 6.5c0 4.6 17 4.6 17 0"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1Zm10-10 5 5"/>',
  search: '<circle cx="10.4" cy="10.4" r="6.8"/><path d="m16 16 5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  rotate: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  share: '<path d="M12 15V2M7 7l5-5 5 5M7 10H4v11h16V10h-3"/>',
  save: '<path d="M5 4a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 19 4v18l-7-5-7 5Z"/>',
  next: '<path d="m9 5 7 7-7 7"/>', prev: '<path d="m15 5-7 7 7 7"/>',
  check: '<path d="m4 13 5 5L20 6"/>', trash: '<path d="M3 6h18m-16 0 1 15h12l1-15M9 6V3h6v3m-8 4v7m6-7v7"/>',
  history: '<path d="M3.4 10a9 9 0 1 1 1.5 7M3 4v6h6m3-3v5l4 2"/>',
  arrow: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  sort: '<path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/>',
  grip: '<path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1" stroke-width="3"/>',
  filter: '<path d="M3 7h6m4 0h8M3 17h11m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
}
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}
