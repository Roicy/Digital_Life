const strokes = {
  float: 'M9 19H3V5h18v5M12 13h9v6h-9z',
  chat: 'M20 15a4 4 0 0 1-4 4H9l-6 3 1-6a4 4 0 0 1-1-3V8a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4z M8 10h8M8 14h5',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M6 9h2M6 12h2',
  edit: 'm15 5 4 4M4 20l5-1L21 7l-4-4L5 15l-1 5Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  settings: 'M9.6 2h4.8l.6 2.5 2.4 1.4 2.5-.7 2.3 4.1-1.8 1.8v2.7l1.5 1.8-2.3 3.7-2.4-.9-2.3 1.2-.5 2.4H9.6l-.5-2.4-2.3-1.2-2.4.9-2.3-3.7 1.5-1.8v-2.7L1.8 9.3l2.3-4.1 2.5.7L9 4.5Z M15.7 12a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 1 1 7.4 0',
  close: 'M6 6l12 12m0-12L6 18',
  plus: 'M4 12h16M12 4v16',
  mic: 'M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0V6ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
  send: 'M12 20V4M5 11l7-7 7 7',
  stop: 'M5 5h14v14H5z',
  sound: 'M4 9h4l5-5v16l-5-5H4zM17 8q4 4 0 8M20 5q6 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 6 0 1 1 16 0',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  graph: 'M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10 9l-3 6M14 9l3 6M8 18h8',
  camera: 'M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  chevron: 'M9 6l6 6-6 6',
  coffee: 'M3 9h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 9h1a3 3 0 0 1 0 6h-1M6 3v2M10 3v2M14 3v2',
  sparkle: 'M10 4c-1 7-2 8-8 9 6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-9ZM19 2v6m3-3h-6',
  check: 'M4 12l5 5L20 6',
  smile: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8.5 10v.5m7-.5v.5M8 14q4 5 8 0',
  refresh: 'M20 9a8 8 0 1 0-.5 7M20 3v6h-6',
  frame: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6M12 9v6M9 12h6',
}

export function Icon({ name, size = 19 }: { name: keyof typeof strokes, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={strokes[name]} />
  </svg>
}
