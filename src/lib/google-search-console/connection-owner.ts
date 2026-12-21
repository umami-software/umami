export interface GscWebsiteOwner {
  userId: string | null;
  teamId: string | null;
}

export interface GscConnectionOwner {
  userId: string | null;
  teamId: string | null;
}

/** A website may only use a Google connection owned by its current user or team. */
export function isGscConnectionOwnedByWebsite(
  connection: GscConnectionOwner,
  website: GscWebsiteOwner,
): boolean {
  if (website.teamId) {
    return connection.teamId === website.teamId && connection.userId === null;
  }

  if (website.userId) {
    return connection.userId === website.userId && connection.teamId === null;
  }

  return false;
}
