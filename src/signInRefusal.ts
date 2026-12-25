/** Why the server turned a Steam sign-in away; it puts the reason in the address. */
export function signInRefusal(search: string): "blocked" | "closed" | null {
  const reason = new URLSearchParams(search).get("signin");
  return reason === "blocked" || reason === "closed" ? reason : null;
}
