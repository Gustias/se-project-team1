export function isInvitationToken(token) {
  return typeof token === "string" && /^[a-fA-F0-9]{64}$/.test(token);
}

export function invitationPath(token) {
  return isInvitationToken(token)
    ? `/book-clubs/invitations/accept#${token}`
    : null;
}
