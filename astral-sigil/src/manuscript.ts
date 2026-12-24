// Five ink studies of the right hand, shared by the folio and the calibration page.
export function sketch(k: number) {
  const wrist = "M34 95 Q35 82 26 71 L10 53 Q9 46 15 47 Q19 47 26 54 ";
  const fist =
    "M33 94 L32 82 Q20 71 19 53 L21 36 Q24 27 33 31 Q36 24 45 28 Q51 23 59 29 Q67 27 72 35 L75 52 Q77 66 61 79 L63 94 M22 39 Q30 32 39 43 L50 52 Q53 59 45 60 L33 53 L28 56 M34 32 L34 39 M46 29 L46 42 L54 49 Q59 52 62 46 L58 30 M62 46 Q70 51 73 44 M51 49 L42 43 M28 61 Q41 56 49 73";
  const pinch =
    "M34 94 L32 81 Q13 68 17 51 L23 35 Q24 31 29 34 L34 44 Q36 50 43 48 Q51 46 44 37 L30 33 Q26 28 31 25 Q41 22 51 28 L55 31 L57 10 Q62 3 66 12 L65 36 L75 17 Q81 12 83 20 L76 43 L88 32 Q94 30 93 39 L78 63 Q73 74 63 81 L64 94 M24 44 Q25 55 38 58 M45 75 Q45 63 58 52 L54 36 M70 52 L78 43";
  const finger = "L23 16 Q27 9 31 15 L39 41 ";
  const open =
    "L40 7 Q44 1 48 7 L51 40 L60 13 Q66 7 68 16 L64 45 L79 28 Q86 24 86 33 L73 62 ";
  const v =
    "L55 9 Q60 3 63 11 L54 44 Q60 39 66 47 Q72 45 75 53 L73 62 M54 44 L51 56 Q56 63 62 56 L66 47 M62 56 Q69 65 73 57 M73 62 ";
  const one =
    "Q44 34 51 41 Q57 37 64 44 Q74 42 73 53 L73 62 M39 41 L39 52 Q44 60 50 54 L51 41 M50 54 Q56 61 62 55 L64 44 M62 55 Q67 62 73 56 M73 62 ";
  const outline =
    k === 4
      ? fist
      : k === 5
        ? pinch
        : wrist +
          finger +
          [one, v, open][k - 1] +
          "Q71 75 62 80 L63 94 M26 54 Q39 55 44 73 M32 52 L32 47 M45 75 L56 64 M30 26 L26 27";
  return (
    '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="2" d="' +
    outline +
    '"/><path d="M35 83 L61 83 M36 87 L61 87 M43 82 L48 77 L53 82 L48 87 Z M55 76 L64 66 M57 77 L65 69 M59 78 L64 73 M34 70 L39 75 M33 66 L40 73"/><circle stroke-width=".6" stroke-dasharray="2 5" cx="48" cy="50" r="44"/></g></svg>'
  );
}
