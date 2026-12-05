import common from "./common";
import buying from "./buying";
import events from "./events";
import people from "./people";
import gate from "./gate";

/**
 * French typography, applied here so the entries stay easy to type: the space before : ? ! ; and inside
 * « » does not break onto a new line, and apostrophes are curved.
 */
const typeset = (text) =>
  text.replace(/ ([:?!;»])/g, " $1").replace(/« /g, "« ").replace(/'/g, "’");

const all = { ...common, ...buying, ...events, ...people, ...gate };

export default Object.fromEntries(
  Object.entries(all).map(([english, french]) => [english, Array.isArray(french) ? french.map(typeset) : typeset(french)]),
);
