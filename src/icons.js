const paths = {
  split: 'M3 4h18v16H3zM12 4v16M6 12h3m6 0h3',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l4 2',
  play: 'M6 4L19 12 6 20Z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  prev: 'M19 5v14L8 12zM5 5v14',
  next: 'M5 5v14l11-7zM19 5v14',
  full: 'M8 3H3v5M3 16v5h5M16 3h5v5M16 21h5v-5',
  loop: 'M16 2l4 4-4 4M20 6H8a5 5 0 0 0-5 5M8 22l-4-4 4-4M4 18h12a5 5 0 0 0 5-5',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8.5 12l2.5 2.5 5-5',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  git: 'M9 21v-3.8c-3.1.9-4.7-.2-5.4-1.9-.3-.8-.8-1.2-1.6-1.5M15 21v-3.8q0-1.6-.8-2.2 6.6-.6 6.6-6a5 5 0 0 0-1.7-3.8 5.8 5.8 0 0 0-.2-3.2q-1.6 0-3.8 1.5a12 12 0 0 0-6.2 0Q6.7 2 5.1 2a5.8 5.8 0 0 0-.2 3.2A5 5 0 0 0 3.2 9q0 5.4 6.6 6-.8.7-.8 2.2',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  pose: 'M10 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 8l9 2 9-2M12 10v5m-5 7 5-7 5 7',
  trail: 'M4 18a2 2 0 1 0 0-.01M20 5a2 2 0 1 0 0-.01M6 18h8a3 3 0 0 0 0-6H9a3.5 3.5 0 0 1 0-7h7',
  wave: 'M2 13h4l3-9 5 16 3-10 2 3h3',
  plus: 'M4 12h16M12 4v16',
  focus:
    'M9 3H5q-2 0-2 2v4m12-6h4q2 0 2 2v4M3 15v4q0 2 2 2h4m6 0h4q2 0 2-2v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M6 18 18 6',
  locate: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M2 12h4m12 0h4M12 2v4m0 12v4M11 12h2',
  open: 'M6 18 18 6M7 6h11v11',
  info: 'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M12 11v5m0-9v.4',
  bolt: 'M14 2 4 14h7l-1 8L20 9h-7z',
  check: 'M5 12l5 5L20 6',
  flag: 'M5 22V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
};
export const icon = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="' +
  (['play', 'pause', 'prev', 'next'].includes(name) ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>';
