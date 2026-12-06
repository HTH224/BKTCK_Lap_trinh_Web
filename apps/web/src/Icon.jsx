const iconPaths = {
  dashboard: ["M3 3h8v8H3z", "M13 3h8v5h-8z", "M13 10h8v11h-8z", "M3 13h8v8H3z"],
  rooms: ["M3 21V5l9-3 9 3v16", "M7 21v-5h10v5", "M7 8h.01", "M12 8h.01", "M17 8h.01", "M7 12h.01", "M12 12h.01", "M17 12h.01"],
  people: ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M20 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  file: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h8"],
  receipt: ["M4 2v20l4-2 4 2 4-2 4 2V2l-4 2-4-2-4 2z", "M8 9h8", "M8 13h8", "M8 17h4"],
  cash: ["M3 7h18v13H3z", "M7 7V4h14v13", "M12 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4z", "M6 12h.01", "M18 15h.01"],
  bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
  search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "m21 21-4.35-4.35"],
  plus: ["M12 5v14", "M5 12h14"],
  edit: ["M12 20h9", "M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"],
  trash: ["M3 6h18", "M8 6V4h8v2", "m19 6-1 14H6L5 6", "M10 11v5", "M14 11v5"],
  close: ["M18 6 6 18", "m6 6 12 12"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  check: ["m5 12 4 4L19 6"],
  arrow: ["M5 12h14", "m12 5 7 7-7 7"],
  building: ["M3 21h18", "M5 21V7l8-4v18", "M19 21V11l-6-4", "M9 9v.01", "M9 12v.01", "M9 15v.01", "M9 18v.01"],
  spark: ["m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z", "M19 14v4", "M17 16h4"],
  lock: ["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4", "M12 15v2"],
};

export default function Icon({ name, size = 18, strokeWidth = 1.8, ...props }) {
  const paths = iconPaths[name] || iconPaths.spark;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths.map((path) => <path d={path} key={path} />)}
    </svg>
  );
}
