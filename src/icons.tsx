const paths = {
  books:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14 M6 9h2 M16 9h2",
  university:"M2 9l10-5 10 5-10 5L2 9Z M6 11v6q6 5 12 0v-6 M22 9v8",
  bell:"M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4Z M9 20q3 3 6 0 M12 2v1",
  stages:"M3 19v-4h5v-5h5V5h8v14H3Z M7 4h.1 M3 9h.1",
  skipped:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12h8",
  allocate:"M3 5h18v14H3Z M3 10h18 M9 10v9 M15 10v9 M7 3v4 M17 3v4",
  windowFree:"M3 5v14 M21 5v14 M7 12h10 M10 9l-3 3 3 3 M14 9l3 3-3 3",
  reserved:"M5 10h14v11H5Z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  punctual:"M12 3a9 9 0 1 0 9 9 M12 7v5l3 2 M16 5l2 2 4-5",
  reschedule:"M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5 M8 2v4 M16 2v4 M4 9h16 M4 13v6a2 2 0 0 0 2 2h4 M12 17h9 M17 13l4 4-4 4",
  logged:"M5 3h10l4 4v14H5Z M14 3v5h5 M9 12h6 M9 16h4",
  checklist:"M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9Z M8 12l1.5 1.5L12 11 M14 13h2 M8 17h8",
  interval:"M4 5v14 M20 5v14 M4 12h5 M15 12h5 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  minimum:"M4 20h16 M12 16V4 M6 10l6-6 6 6",
  maximum:"M4 4h16 M12 8v12 M6 14l6 6 6-6",
  seal:"M12 2l3 2 4 .5.5 4 2 3.5-2 3.5-.5 4-4 .5-3 2-3-2-4-.5-.5-4-2-3.5 2-3.5.5-4L9 4Z M8.5 12l2.4 2.4 4.8-5",
  repeat:"M3 11V9q0-4 4-4h13m-4-3 4 3-4 3 M21 13v2q0 4-4 4H4m4-3-4 3 4 3 M9 12h6",
  adjust:"M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  bullseye:"M21 12a9 9 0 1 1-9-9 M16.5 12a4.5 4.5 0 1 1-4.5-4.5 M12 12l5-5V4l3-2v3h3l-3 3h-3",
  blocks:"M3 13h8v8H5q-2 0-2-2Z M13 13h8v6q0 2-2 2h-6Z M8 11V5q0-2 2-2h4q2 0 2 2v6Z",
  ruler:"M3 15 15 3q1-1 2 0l4 4q1 1 0 2L9 21q-1 1-2 0l-4-4q-1-1 0-2Z M6 12l3 3 M9 9l2 2 M12 6l3 3",
  story:"M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14 M5 10h3 M5 13h2 M15 12l1.5 1.5L20 10",
  memory:"M14 4H7a4 4 0 0 0-4 4v9a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-6 M4 17l5-5 4 4 2-2 5 5 M18 2l1.3 3.7L23 7l-3.7 1.3L18 12l-1.3-3.7L13 7l3.7-1.3Z M8 8h.1",
  bookmark: "M5 20V6q0-3 3-3h8q3 0 3 3v15l-7-5-7 5Z M9 9h6",
  marked: "M5 20V6q0-3 3-3h8q3 0 3 3v15l-7-5-7 5Z M9 9l2 2 4-4",
  dawn: "M2 17h20 M6 21h12 M6 17a6 6 0 0 1 12 0 M12 3v4 M4 7l2 2 M20 7l-2 2 M2 13h1 M21 13h1",
  breeze: "M3 9h12a3 3 0 1 0-3-3 M2 13h17a2.5 2.5 0 1 0-2.5-2.5 M5 17h7a2 2 0 1 1-2 2",
  removePhoto: "M5 6h14 M10 3h4 M7 6l1 13q0 2 2 2h4q2 0 2-2l1-13 M11 10v7 M14 10v7",
  camera: "M5 7h2l1.5-2.5q.4-.5 1-.5h5q.6 0 1 .5L17 7h2q3 0 3 3v7q0 3-3 3H5q-3 0-3-3v-7q0-3 3-3Z M15.7 13a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 1 1 7.4 0 M18.6 10h.1",
  gallery: "M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5Z M4 17l4-4q1-1 2 0l2 2 3-4q1-1.5 2 0l4 5 M10.5 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z",
  edit: "M4 20l5-1L20 8q1-1 0-2l-2-2q-1-1-2 0L5 15Z M13 7l4 4 M4 20h15",
  offline: "M8 3h8q3 0 3 3v12q0 3-3 3H8q-3 0-3-3V6q0-3 3-3 M9 10l2 2 4-4 M11 17h2",
  external: "M14 4h6v6 M20 4l-9 9 M9 5H7q-3 0-3 3v9q0 3 3 3h9q3 0 3-3v-2",
  play: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M10 8l6 4-6 4Z",
  dismiss: "M6 6l12 12M18 6 6 18",
  undo: "M8 5 3 10l5 5 M4 10h10a6 6 0 0 1 6 6v2",
  orbit: "M20.7 10A9 9 0 1 1 14 3.2 M21 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M12 7v5l3 2",
  finish: "M5 21V4 M5 5h14l-3.5 4L19 13H5 M3 21h5",
  down: "m6 9 6 6 6-6",
  support: "M20.5 12.5c0 4.1-3.8 7.5-8.6 7.5-1.6 0-3.2-.3-4.4-1L3 20.5l1.5-4A7.4 7.4 0 0 1 3 12c0-4.1 3.7-7.5 8.5-7.5 M8 11h5m-5 4h3 M18 2l1.2 3.8L23 7l-3.8 1.2L18 12l-1.2-3.8L13 7l3.8-1.2Z",
  balanced: "M3 9h5m4 0h9M3 15h9m4 0h5 M12 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M16 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  warm: "M12 20 4 12C-1 6 7 0 12 6c5-6 13 0 8 6Z",
  firm: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M16 8l-2.5 5.5L8 16l2.5-5.5Z",
  tune: "M3 7h3m5 0h10 M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  device: "M8 3h8q2 0 2 2v14q0 2-2 2H8q-2 0-2-2V5q0-2 2-2 M11 17.5h2",
  moon: "M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M2 12h1m18 0h1M12 2v1m0 18v1 M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  today: "M3 16h18 M6 20h12 M6 16a6 6 0 0 1 12 0 M12 3v3 M3.5 7.5l2 2 M20.5 7.5l-2 2",
  board: "M5 3h4q1 0 1 1v8q0 1-1 1H4q-1 0-1-1V5q0-2 2-2Z M15 3h4q2 0 2 2v2q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1Z M4 17h5q1 0 1 1v2q0 1-1 1H5q-2 0-2-2v-1q0-1 1-1Z M15 12h5q1 0 1 1v6q0 2-2 2h-4q-1 0-1-1v-7q0-1 1-1Z",
  add: "M12 4v16 M4 12h16",
  calendar: "M7 3v4 M17 3v4 M3.5 10h17 M6.5 5h11Q21 5 21 9v8q0 4-4 4H7q-4 0-4-4V9q0-4 3.5-4Z M8 14h.2 M12 14h.2 M16 14h.2 M8 17.5h.2 M12 17.5h.2",
  harvest: "M12 21v-6 M12 17Q3 17 3 8q9 0 9 9Z M12 19q8 0 9-9-9 0-9 9Z M12 3q5 4 0 9-5-5 0-9Z",
  goal: "M5 21V4 M5 5C10 0 13 9 20 4l-2 5 2 4c-7 5-10-4-15 1",
  step: "M7 18H5a2 2 0 0 1 0-4h5a3 3 0 0 0 0-6H8 M5 8h.1 M14 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M17 12V3l4 2-4 2",
  clock: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 6.5V12l3.5 2",
  concealed: "m3 3 18 18 M9.5 5.3Q17 4 22 12q-1 2-3 3.7 M6 6.5Q3 9 2 12q5.5 9 14 6 M9 9a4 4 0 0 0 6 6",
  reveal: "M2 12Q12-3 22 12Q12 27 2 12Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  arrange: "M3 5q0-2 2-2h6v8H3ZM15 3h4q2 0 2 2v3h-6ZM3 15h8v6H5q-2 0-2-2ZM15 14l3-3 3 3m-3-3v10m-3-3 3 3 3-3",
  earlier: "M5 11 12 4l7 7M12 4v16",
  later: "m5 13 7 7 7-7M12 20V4",
  expandCard: "M14 4h6v6m0-6-7 7m-3 9H4v-6m0 6 7-7",
  shrinkCard: "M20 4l-7 7m0-6v6h6M4 20l7-7m0 6v-6H5",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  dream: "M12 2 22 9 12 22 2 9Z M2 9h20 M12 2 8 9l4 13 4-13Z",
  link: "m10 14 4-4 M8 10l-3 3a4.24 4.24 0 0 0 6 6l3-3 M16 14l3-3a4.24 4.24 0 0 0-6-6l-3 3",
  milestone: "m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4Z M19 2v5m-2.5-2.5h5 M20 17v4m-2-2h4",
  confirmed: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9 M8 12l3 3 5-6",
  check: "m5 12 4.5 4.5L19 7",
  arrow: "m9 6 6 6-6 6",
};

export type SymbolName = keyof typeof paths;

export function Icon({ name }: { name: SymbolName }) {
  return (
    <svg aria-hidden="true" className={"icon " + name} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function Wordmark() {
  return <div dir="ltr" className="brand">
    <svg aria-hidden="true" viewBox="0 0 40 36" fill="currentColor">
      <path d="M1 4h10q2 0 3 2l9 18-4 9q-.7 2-2 0Z" />
      <path d="M19 11 24 2q1-2 4-2h10L25 22Z" fill="var(--sea)" />
    </svg>VIMA
  </div>;
}
