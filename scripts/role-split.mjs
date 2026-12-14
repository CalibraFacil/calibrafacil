export function splitDatabaseRoles(text) {
  if (/^DATABASE_OWNER_URL=/m.test(text)) return { status: "current" };
  const match = text.match(/^DATABASE_URL=(.*)$/m);
  if (!match) return { status: "current" };
  const owner = match[1].trim();
  let application;
  try {
    const url = new URL(owner);
    if (url.username !== "calibra") return { status: "manual" };
    url.username = "calibra_app";
    url.password = "calibra_app";
    application = url.toString();
  } catch {
    return { status: "manual" };
  }
  return {
    status: "upgraded",
    text: text.replace(
      match[0],
      () => `DATABASE_URL=${application}\nDATABASE_OWNER_URL=${owner}`,
    ),
  };
}
