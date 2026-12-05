/** The language a visitor chose, kept in a cookie so that the server renders in it too. English until they choose. */
export const LANG_COOKIE = "lang";
export const LANGUAGES = [
  { code: "en", short: "EN", name: "English" },
  { code: "fr", short: "FR", name: "Français" },
];
export const asLanguage = (value) => (value === "fr" ? "fr" : "en");

/** In the browser: the language the visitor picked with the switch, or null if they never did. */
export function chosenLanguage() {
  if (typeof document === "undefined") return null;
  const found = document.cookie.match(/(?:^|;\s*)lang=(en|fr)(?:;|$)/);
  return found ? found[1] : null;
}

export function rememberLanguage(code) {
  document.cookie = `${LANG_COOKIE}=${asLanguage(code)}; path=/; max-age=31536000; samesite=lax`;
}

/** Tells the API which language to answer in. Sent only once chosen, so that emails otherwise follow the phone. */
export const languageHeader = () => {
  const code = chosenLanguage();
  return code ? { "X-Language": code } : {};
};
